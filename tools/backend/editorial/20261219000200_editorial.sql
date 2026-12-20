-- Instalação opcional, somente no laboratório editorial e em testes isolados.
begin;
create table review.editorial_events (
 seq bigint generated always as identity primary key,
 listing text not null references directory.listings(id),
 actor uuid not null default auth.uid(),
 at_time timestamptz not null default clock_timestamp(),
 action text not null check(action in ('rascunho','autorizar','aprovar','revogar')),
 revision text not null,
 form jsonb not null,
 request_id uuid not null unique,
 reason text not null default ''
);
alter table review.editorial_events enable row level security;
revoke all on review.editorial_events from public,anon,authenticated;
create index editorial_listing on review.editorial_events(listing,seq desc);

-- Projeção administrativa. A decisão não altera o indicador do catálogo dinâmico.
create view review.editorial_cards as
select l.id, c.ticket, coalesce(c.state,'aprovado') state, coalesce(c.conflict,false) conflict,
 coalesce(c.redundant,false) redundant, l.archived, l.publicar dynamic_visible,
 l.nome, k.nome categoria, m.nome municipio, m.uf, l.descricao, l.telefone, l.whatsapp,
 p.details->'horarios' horarios,p.details->>'instagram' instagram,p.details->>'facebook' facebook,
 p.photos->>'capa' cover,o.produtos,o.servicos,
 encode(sha256(convert_to(jsonb_build_array(l, m.nome, m.uf, k.nome, p.details,p.photos,o,
 c.ticket,c.state,c.conflict,c.redundant,l.xmin::text,p.xmin::text)::text,'UTF8')),'hex') revision
from directory.listings l
join directory.categories k on l.category_id=k.id join directory.cities m on m.id=l.city_id
left join review.screen c on c.listing_id=l.id
left join directory.presentation p on p.listing_id=l.id
cross join lateral (
 select coalesce(jsonb_agg(nome order by nome) filter(where kind='produto'),'[]') produtos,
 coalesce(jsonb_agg(nome order by nome) filter(where kind='servico'),'[]') servicos
 from directory.offers where listing_id=l.id
) o;
revoke all on review.editorial_cards from public,anon,authenticated;

create function public.editorial_read() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not review.has_access(true) or review.session_level()='operator' then raise insufficient_privilege; end if;
 return jsonb_build_object('contract','editorial-1','actor',auth.uid(),
 'today',(now() at time zone 'America/Sao_Paulo')::date,
 'cards',coalesce((select jsonb_agg(to_jsonb(l)||jsonb_build_object('event',to_jsonb(e)) order by l.nome,l.id)
 from review.editorial_cards l left join lateral (
 select seq,action,revision,form,at_time,reason from review.editorial_events where listing=l.id order by seq desc limit 1
 ) e on true),'[]'),
 'queue',coalesce((select jsonb_agg(jsonb_build_object('ticket',c.ticket,'nome',c.payload->>'nome',
 'conflict',c.conflict,'state',c.state) order by c.ticket) from review.screen c
 where c.listing_id is null and c.state<>'rejeitado' and not c.redundant),'[]'));
end $$;

create function public.editorial_history(target text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not review.has_access(true) or review.session_level()='operator' then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(to_jsonb(e)-'request_id' order by seq desc),'[]')
 from review.editorial_events e where listing=target);
end $$;

create function public.editorial_decide(target text, operation text, seen text, prior bigint, request_id uuid,
 payload jsonb, reason text default '', version_name text default '') returns bigint
language plpgsql security definer set search_path='' as $$
declare r review.editorial_cards; last_event review.editorial_events; repeated review.editorial_events;
 today date:=(now() at time zone 'America/Sao_Paulo')::date; result bigint;
begin
 perform review.lock_admin();
 if review.session_level()='operator' then raise insufficient_privilege; end if;
 if version_name is distinct from 'editorial-1' or public.app_contract()<>'20261216000100' then raise sqlstate 'TS602';end if;
 if operation is null or operation not in ('rascunho','autorizar','aprovar','revogar')
 or request_id is null or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>4096
 or reason is null or length(reason)>240 then raise sqlstate '22023'; end if;
 select * into repeated from review.editorial_events e where e.request_id=editorial_decide.request_id;
 if found then
  if repeated.listing=target and repeated.actor=auth.uid() and repeated.action=operation and repeated.form=payload
   and repeated.revision=seen and repeated.reason=editorial_decide.reason then return repeated.seq; end if;
  raise sqlstate 'TS606';
 end if;
 select * into r from review.editorial_cards where id=target;
 if not found or seen is distinct from r.revision then raise sqlstate 'TS606'; end if;
 select * into last_event from review.editorial_events where listing=target order by seq desc limit 1;
 if prior is distinct from coalesce(last_event.seq,0) then raise sqlstate 'TS606'; end if;
 if operation='revogar' then
  if last_event.seq is null or last_event.action='revogar' or length(btrim(reason))<5 or payload<>'{}' then raise sqlstate '22023';end if;
 else
  if payload-array['owner','method','date','evidence','expires','fields','checks','contacts','rights','index','imageHash']<>'{}'
   or jsonb_typeof(payload->'fields') is distinct from 'array' or jsonb_typeof(payload->'checks') is distinct from 'array'
   or not (payload->'fields' <@ '["nome","municipio","uf","categoria","descricao","telefone","whatsapp","horarios","produtos","servicos","instagram","facebook"]')
   or not (payload->'checks' <@ '["cadastro","duplicidade","ofertas","perfil","imagens","publico"]')
   or exists(select from jsonb_each(payload) e where
    (key in ('contacts','rights','index') and jsonb_typeof(value)<>'boolean') or
    (key in ('owner','method','date','evidence','expires','imageHash') and jsonb_typeof(value)<>'string'))
   then raise sqlstate '22023';end if;
  if operation in ('autorizar','aprovar') then
   if r.archived or r.redundant or r.conflict or r.state<>'aprovado' or nullif(btrim(r.descricao),'') is null
    or not (payload->'checks' @> '["cadastro","duplicidade","ofertas","perfil","imagens","publico"]')
    or not (payload->'fields' @> '["nome","municipio","uf","categoria"]')
    or not (payload ?& array['owner','method','date','expires','evidence','index','rights','contacts'])
    or length(btrim(payload->>'owner')) not between 3 and 100 or length(btrim(payload->>'evidence')) not between 4 and 240
    or payload->>'method' not in ('Presencial','WhatsApp','E-mail','Documento')
    or payload->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (payload->>'date')::date>today
    or (payload->>'expires'<>'' and ((payload->>'expires')::date<today or payload->>'expires' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))
    or (payload->'fields' ?| array['telefone','whatsapp'] and payload->'contacts'<>'true')
    or (payload->'rights'='true' and (r.cover is null or coalesce(payload->>'imageHash','') !~ '^[a-f0-9]{64}$'))
    then raise sqlstate '22023';end if;
   if operation='aprovar' and (last_event.action is distinct from 'autorizar' or last_event.form is distinct from payload
     or last_event.revision is distinct from seen) then raise sqlstate 'TS606';end if;
  end if;
 end if;
 insert into review.editorial_events(listing,action,revision,form,request_id,reason)
 values(target,operation,seen,payload,request_id,reason) returning seq into result;
 return result;
end $$;
revoke all on function public.editorial_read(),public.editorial_history(text),public.editorial_decide(text,text,text,bigint,uuid,jsonb,text,text) from public,anon;
grant execute on function public.editorial_read(),public.editorial_history(text),public.editorial_decide(text,text,text,bigint,uuid,jsonb,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
