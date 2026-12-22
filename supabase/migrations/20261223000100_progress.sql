begin;
-- Preferência privada. Visitar uma etapa nunca escreve no cadastro ou na auditoria comercial.
create table review.progress (
 actor uuid not null, person uuid not null references review.candidates(ticket),
 step integer not null check(step between 1 and 10), visited integer[] not null,
 touched timestamptz not null default clock_timestamp(), reference text not null default '',
 location text not null default '', identity_seen text, quality_seen text, primary key(actor,person)
);
alter table review.progress enable row level security;
revoke all on review.progress from public,anon,authenticated;

-- A marca pessoal perde validade quando a informação consultada muda.
create function review.progress_revision(target uuid, phase int) returns text
language sql stable set search_path='' as $$
 select case when phase=2 then md5(jsonb_build_array(c.cnpj,c.manual_identity,c.alias_version,c.payload->>'razao_social')::text)
 when phase=8 and c.listing_id is not null then md5(jsonb_build_array(
  (select revision from review.check_versions where ticket=target),
  (select jsonb_agg(xmin::text order by field) from review.field_checks where candidate=target))::text) end
 from review.candidates c where c.ticket=target
$$;
revoke all on function review.progress_revision(uuid,int) from public,anon,authenticated;

create function public.assistant_progress(target uuid default null, position_no integer default null,
 consultation jsonb default null, contract text default 'progress-1')
returns jsonb language plpgsql security definer set search_path='' as $$
declare dest uuid; pos integer; link text; geo text; result jsonb;
begin
 perform review.require_session();
 if contract is distinct from 'progress-1' then raise sqlstate 'TS602'; end if;
 if target is not null then
  select coalesce((select (data->>'principal')::uuid from review.work
    where candidate=target and kind='duplicado' and state='ativo' and data->>'principal' is not null limit 1),ticket)
    into strict dest from review.candidates where ticket=target;
  select coalesce(position_no,p.step,1) into pos from (values(1)) v(x)
   left join lateral (select step from review.progress where actor=auth.uid() and person in(dest,target)
                      order by touched desc limit 1) p on true;
  if pos not between 1 and 10 then raise sqlstate '22023'; end if;
  if consultation ? 'reviewed' then
   if dest<>target or pos not in (2,8) or (consultation->>'reviewed') is null
    or review.progress_revision(dest,pos) is distinct from consultation->>'reviewed'
    then raise sqlstate '40001'; end if;
   update review.progress set identity_seen=case when pos=2 then consultation->>'reviewed' else identity_seen end,
    quality_seen=case when pos=8 then consultation->>'reviewed' else quality_seen end,touched=clock_timestamp()
   where actor=auth.uid() and person=dest and step=pos and touched=(consultation->>'seen')::timestamptz;
   if not found then raise sqlstate '40001'; end if;
  elsif consultation is not null then
   if target<>dest then raise sqlstate '40001'; end if;
   link:=consultation->>'reference'; geo:=consultation->>'location';
   if link is null or geo is null or length(link)>1500 or length(geo)>200 or geo ~ '[<>[:cntrl:]]'
    or (link<>'' and (link !~ '^https://((share[.]google|maps[.]app[.]goo[.]gl|maps[.]google[.]com([.]br)?)/|(www[.])?google[.]com([.]br)?/maps(/|[?]|$)|goo[.]gl/maps/)' or link ~ '[[:space:][:cntrl:]<>\\]'))
   then perform review.invalid('reference','maps'); end if;
   update review.progress set reference=link,location=geo,touched=clock_timestamp()
    where actor=auth.uid() and person=dest and touched=(consultation->>'seen')::timestamptz;
   if not found then raise sqlstate '40001'; end if;
  else
   insert into review.progress as p(actor,person,step,visited) values(auth.uid(),dest,pos,array[pos])
   on conflict(actor,person) do update set step=excluded.step,touched=clock_timestamp(),
    visited=case when pos=any(p.visited) then p.visited else array_append(p.visited,pos) end;
  end if;
 elsif position_no is not null or consultation is not null then raise sqlstate '22023';
 end if;
 with mine as (
  select p.*,coalesce((select (data->>'principal')::uuid from review.work
   where candidate=p.person and kind='duplicado' and state='ativo' and data->>'principal' is not null limit 1),p.person) principal
  from review.progress p where p.actor=auth.uid()
 ), latest as (
  select distinct on(principal) * from mine where dest is null or principal=dest order by principal,touched desc
 ), live as (
 select p.principal id,p.step,p.touched,
 array(select distinct n from mine h cross join lateral unnest(h.visited) n where h.principal=p.principal order by n) visited,
 case when dest=p.person then review.progress_revision(p.person,p.step) end review_token,
 p.person=p.principal and p.identity_seen=review.progress_revision(p.person,2) identity_done,
 p.person=p.principal and p.quality_seen=review.progress_revision(p.person,8) quality_done,c.payload->>'nome' nome,c.payload->>'municipio' municipio,
 c.state,c.listing_id ficha,s.conflict,s.contact,l.archived,nullif(btrim(l.descricao),'') is not null described,
 c.followup->>'etapa'='Verificado' and (c.followup->>'data')::timestamptz>=now()-interval '180 days' checked,
 e.action,coalesce(e.revision=l.revision and e.action in ('autorizar','aprovar')
 and coalesce(nullif(e.form->>'expires','')::date >= (now() at time zone 'America/Sao_Paulo')::date,true),false) authorized,
 case when dest=p.person then p.reference end reference,case when dest=p.person then p.location end location
 from latest p join review.candidates c on c.ticket=p.principal
 left join review.screen s on s.ticket=c.ticket
 left join review.editorial_cards l on l.id=c.listing_id
 left join lateral (select * from review.editorial_events where listing=l.id order by seq desc limit 1) e on true
 )
 select coalesce(jsonb_agg(live order by touched desc),'[]') into result from live;
 return result;
end $$;
revoke all on function public.assistant_progress(uuid,integer,jsonb,text) from public,anon;
grant execute on function public.assistant_progress(uuid,integer,jsonb,text) to authenticated;
-- Prévia e confirmação usam a mesma conferência dentro do bloqueio administrativo.
create function public.assistant_profile(target uuid, seen text, entry jsonb, confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c review.candidates; matches jsonb; proof text;
begin
 perform review.require_session(); perform review.lock_admin();
 select * into strict c from review.candidates where ticket=target and xmin::text=seen for update;
 if c.state<>'aprovado' or c.listing_id is not null or entry ? 'id' or entry->>'origem' is distinct from c.source_id
 or exists(select from review.duplicates where not resolved and c.source_id in (incoming_id,existing_id))
 then raise sqlstate '40001'; end if;
 perform review.check_fields(entry);
 select coalesce(jsonb_agg(row_data order by id),'[]') into matches from (
  select l.id,l.nome,l.endereco,l.archived,l.xmin::text revision,
   exists(select from review.available_drafts d where d.id=l.id) available
  from directory.listings l join directory.cities m on m.id=l.city_id
  where m.uf=entry->>'uf' and review.fold(m.nome)=review.fold(entry->>'municipio') and
   (review.fold(l.nome) in(review.fold(entry->>'nome'),review.fold(c.payload->>'nome'),review.fold(c.payload->>'nome_fantasia'))
   or (nullif(entry->>'endereco','') is not null and review.fold(l.endereco)=review.fold(entry->>'endereco'))
   or (nullif(entry->>'telefone','') is not null and l.telefone=entry->>'telefone')
   or (nullif(entry->>'whatsapp','') is not null and l.whatsapp=entry->>'whatsapp'))
 ) row_data;
 proof:=encode(sha256(convert_to(jsonb_build_array(auth.uid(),target,seen,entry,matches)::text,'UTF8')),'hex');
 if confirmation is null then return jsonb_build_object('token',proof,'matches',matches); end if;
 if confirmation<>proof then raise sqlstate '40001'; end if;
 return jsonb_build_object('id',public.panel_write('salvar',entry));
exception when no_data_found then raise sqlstate '40001';
end $$;
revoke all on function public.assistant_profile(uuid,text,jsonb,text) from public,anon;
grant execute on function public.assistant_profile(uuid,text,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
