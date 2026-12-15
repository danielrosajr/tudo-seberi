begin;
create table directory.presentation(
 listing_id text primary key references directory.listings,
 details jsonb not null default '{}', photos jsonb not null default '{}'
);
create table review.metrics(
 listing text references directory.listings, day date not null,
 event text check(event in ('Visualização','WhatsApp','Telefone','Site','Compartilhamento')),
 total bigint not null check(total>=0),primary key(listing,day,event)
);
alter table review.metrics enable row level security;
alter table directory.presentation enable row level security;
revoke all on review.metrics,directory.presentation from public,anon,authenticated;
grant select on directory.presentation to anon,authenticated;
create policy visible on directory.presentation for select to anon,authenticated using
 (exists(select from directory.listings l where l.id=listing_id));
create trigger audit_change after insert or update or delete on directory.presentation for each row execute function review.audit();

create function public.profile_edit(ficha text,changes jsonb default null, revision text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 info directory.presentation; v text; day record; period text; until_time text; link text;
begin
 perform review.lock_admin();
 if not exists(select from directory.listings where id=ficha) then raise exception 'Ficha indisponível'; end if;
 select * into info from directory.presentation where listing_id=ficha;
 select xmin::text into v from directory.presentation where listing_id=ficha;
 if changes is null then return jsonb_build_object('details',coalesce(info.details,'{}'),'photos',coalesce(info.photos,'{}'),'revision',coalesce(v,'new'));end if;
 if coalesce(v,'new') is distinct from revision then raise exception 'Dados alterados. Reabra a ficha'; end if;
 if jsonb_typeof(changes)<>'object' or octet_length(changes::text)>10000
 or changes-array['bairro','numero','complemento','email','instagram','facebook','link','pagamentos','horarios','opcoes']<>'{}'
 or exists(select from jsonb_each(changes) p where p.key not in ('horarios','opcoes') and (jsonb_typeof(p.value)<>'string' or length(p.value::text)>502))
 or jsonb_typeof(changes->'opcoes') is distinct from 'object'
 or exists(select from jsonb_each_text(changes->'opcoes') p where p.key not in ('Presencial','Online','Entrega','Retirada','Atendimento em domicílio','Acessibilidade','Estacionamento') or coalesce(p.value,'?') not in ('Sim','Não',''))
 or jsonb_typeof(changes->'horarios') is distinct from 'object'
 then raise exception 'Confira os campos do perfil';end if;
 foreach link in array array['instagram','facebook','link'] loop
  perform review.check_fields(jsonb_build_object('nome','Perfil','municipio','Local','uf','RS','email',changes->>'email','site',changes->>link));
  if link<>'link' and changes->>link<>'' and changes->>link !~* ('^https://(www[.])?'||link||'[.]com(/|$)') then raise exception 'Confira o domínio da rede social';end if;
 end loop;
 for day in select * from jsonb_each_text(changes->'horarios') loop
  if day.key not in ('Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo') or day.value is null then raise exception 'Dia inválido'; end if;
  if day.value in ('','Fechado','Agendamento') then continue;end if;
  until_time:='';
  foreach period in array string_to_array(day.value,',') loop
   if btrim(period) !~ '^([01][0-9]|2[0-3]):[0-5][0-9]-([01][0-9]|2[0-3]):[0-5][0-9]$'
    or left(btrim(period),5)>=right(btrim(period),5) or left(btrim(period),5)<until_time
   then raise exception 'Confira os períodos em ordem e sem sobreposição';end if;
   until_time:=right(btrim(period),5);
  end loop;
 end loop;
 update directory.listings set publicar=false,verificacao='pendente' where id=ficha and not archived;
 if not found then raise exception 'Ficha arquivada';end if;
 insert into directory.presentation(listing_id,details) values(ficha,changes)
 on conflict(listing_id) do update set details=excluded.details;
 return '{"ok":true}';
end $$;

-- Somente o servidor local de mídia pode associar um arquivo já normalizado.
create function review.media_commit(actor uuid,ficha text,slot text,asset uuid,previous uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare current_asset uuid;
begin
 if current_user<>'postgres' or inet_client_addr() is not null then raise insufficient_privilege; end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform review.lock_admin();
 if slot !~ '^(logo|capa|foto[1-8])$' or slot is null then raise exception 'Posição inválida';end if;
 select (photos->>slot)::uuid into current_asset from directory.presentation where listing_id=ficha;
 if current_asset is distinct from previous then raise exception 'Imagem alterada';end if;
 update directory.listings set publicar=false,verificacao='pendente' where id=ficha and not archived;
 if not found then raise exception 'Ficha indisponível'; end if;
 insert into directory.presentation(listing_id) values(ficha) on conflict do nothing;
 update directory.presentation set photos=case when asset is null then photos-slot else photos||jsonb_build_object(slot,asset) end where listing_id=ficha;
 if previous is not null then update review.work set state='remover',updated=now() where id=previous and kind='foto';end if;
 if asset is not null then
  update review.work set state='ativo',updated=now() where id=asset and kind='foto' and state='reserva' and owner_id=actor and listing=ficha;
  if not found then raise exception 'Reserva inválida';end if;
 end if;
end $$;
revoke all on function review.media_commit(uuid,text,text,uuid,uuid) from public,anon,authenticated;

create function public.photo_access(ficha text,reserve boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare key_id uuid;
begin
 perform review.lock_admin();
 if not exists(select from directory.listings where id=ficha and not archived) then raise exception 'Ficha indisponível';end if;
 if reserve then insert into review.work(kind,listing,state,data) values('foto',ficha,'reserva','{}') returning id into key_id;end if;
 return jsonb_build_object('actor',auth.uid(),'asset',key_id);
end $$;

create function public.metric_list(page_no int default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 return (select jsonb_build_object('total',(select count(*) from directory.listings),'rows',coalesce(jsonb_agg(t),'[]')) from
 (select l.id,l.nome,(select jsonb_object_agg(event,n) from (select event,sum(total) n from review.metrics where listing=l.id group by event) a) as eventos
 from directory.listings l order by l.nome,l.id limit 15 offset (greatest(1,least(page_no,100000))-1)*15)t);
end $$;
revoke all on function public.profile_edit(text,jsonb,text),public.photo_access(text,boolean),public.metric_list(int) from public,anon;
grant execute on function public.profile_edit(text,jsonb,text),public.photo_access(text,boolean),public.metric_list(int) to authenticated;
create or replace view public.businesses with (security_invoker=true,security_barrier=true) as
 select l.id,l.nome,k.nome as categoria,c.nome as municipio,c.uf,l.endereco,l.telefone,
 l.whatsapp,l.site,l.descricao,l.palavras_chave,o.produtos,o.servicos,l.publicar,l.verificacao,p.details,p.photos
 from directory.listings l join directory.cities c on c.id=l.city_id
 join directory.categories k on k.id=l.category_id left join directory.presentation p on p.listing_id=l.id
 left join lateral (
  select string_agg(nome,'|' order by nome) filter(where kind='produto') produtos,
         string_agg(nome,'|' order by nome) filter(where kind='servico') servicos
  from directory.offers where listing_id=l.id
 ) o on true
 where l.publicar and l.verificacao='verificado';
notify pgrst,'reload schema';commit;
