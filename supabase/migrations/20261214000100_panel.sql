begin;
-- Apenas o catálogo filtrado continua legível via security_invoker.
revoke all on all tables in schema review from anon, authenticated;
revoke all on all tables in schema directory from anon, authenticated;
grant select on all tables in schema directory to anon, authenticated;
revoke update(state,listing_id) on review.candidates from authenticated;
revoke update(resolved) on review.duplicates from authenticated;
revoke execute on function review.valid_cnpj(text) from authenticated;
alter table review.candidates add column note text, add column ticket uuid unique not null default gen_random_uuid();
alter table review.duplicates add column ticket uuid unique not null default gen_random_uuid(),
 add column resolution text check(resolution in ('mesmo','distintos')), add column note text;
alter table directory.listings add column archived boolean not null default false,
 add constraint archived_hidden check(not archived or not publicar);
-- Não revelar rascunhos mesmo a administradores por acesso direto às tabelas.
drop policy manage on directory.listings;
drop policy manage on directory.categories;
drop policy manage on directory.cities;
drop policy manage on directory.offers;

create function public.my_role() returns text language sql stable security definer set search_path='' as $$
 select coalesce((select role_name from review.roles where user_id=auth.uid()),'member')
$$;

alter function public.stage_candidates(jsonb) set schema review;
revoke all on function review.stage_candidates(jsonb) from public,anon,authenticated;
create function public.stage_candidates(records jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 if records is null or jsonb_typeof(records)<>'array' or octet_length(records::text)>5242880
 or exists(select from jsonb_array_elements(records) r where jsonb_typeof(r)<>'object'
 or length(r->>'id')>160 or length(r->>'nome')>200
 or jsonb_typeof(r->'nome') is distinct from 'string'
 or jsonb_typeof(r->'municipio') is distinct from 'string'
 or exists(select from jsonb_each(r) e where jsonb_typeof(e.value) in ('array','object'))
 or r ?| array['state','listing_id','verified','published'])
 then raise exception 'Lote inválido'; end if;
 return review.stage_candidates(records);
end $$;

-- O identificador de origem pode conter CNPJ. Revisores recebem só o protocolo.
create or replace function public.review_queue(after_id text default '',page_size integer default 50)
returns table(id text,nome text,municipio text,uf text,categoria text,prioridade text,possible_duplicate boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not review.has_access() then raise insufficient_privilege; end if;
 return query select c.ticket::text,c.payload->>'nome',c.payload->>'municipio',c.payload->>'uf',
 c.payload->>'categoria',c.payload->>'prioridade',exists(select from review.duplicates d
 where not d.resolved and c.source_id in (d.incoming_id,d.existing_id))
 from review.candidates c where c.state='pendente' and c.ticket::text>after_id
 order by c.ticket limit greatest(1,least(page_size,100));
end $$;

-- Decisão legada mantém aprovação por ID, rejeição agora exige motivo.
alter function public.decide_candidate(text,text) set schema review;
revoke all on function review.decide_candidate(text,text) from public,anon,authenticated;
create function public.decide_candidate(candidate_id text,decision text,justification text default '')
returns void language plpgsql security definer set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 if decision='rejeitado' and coalesce(length(btrim(justification)),0)<3 then raise exception 'Informe o motivo'; end if;
 perform pg_advisory_xact_lock(91387012);
 if decision='aprovado' and exists(select from review.duplicates
 where incoming_id=candidate_id and existing_id<>incoming_id and reason='nome' and resolution='mesmo')
 then raise exception 'Correspondência confirmada'; end if;
 perform review.decide_candidate(candidate_id,decision);
 if btrim(justification)<>'' then update review.candidates set note=justification where source_id=candidate_id; end if;
end $$;

create function public.panel_stats() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'Candidatos',count(*),'Pendentes',count(*) filter(where state='pendente'),
 'Aprovados',count(*) filter(where state='aprovado'),'Rejeitados',count(*) filter(where state='rejeitado'),
 'Publicados',(select count(*) from directory.listings where publicar),
 'Não publicados',(select count(*) from directory.listings where not publicar),
 'Duplicidades',(select count(*) from review.duplicates where not resolved),
 'Categorias',(select count(*) from directory.categories),
 'prioridades',(select jsonb_object_agg(p,n) from (select coalesce(nullif(payload->>'prioridade',''),'Sem prioridade') p,count(*) n from review.candidates group by 1) s))
 from review.candidates;
end $$;

create function public.panel_list(section text, filters jsonb default '{}', page_no int default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; is_admin boolean:=review.has_access(true);
 q text:=btrim(coalesce(filters->>'q',''));
begin
 if not is_admin and (not review.has_access() or section is distinct from 'fila') then raise insufficient_privilege; end if;
 -- Campos selecionados explicitamente. Nenhum payload bruto chega ao navegador.
 with items as (
 select jsonb_build_object('id',c.ticket,'nome',c.payload->>'nome','municipio',c.payload->>'municipio',
 'uf',c.payload->>'uf','categoria',c.payload->>'categoria','prioridade',c.payload->>'prioridade',
 'situacao',c.state,'conflito',exists(select from review.duplicates d where not d.resolved
 and c.source_id in (d.incoming_id,d.existing_id))) ||
 case when is_admin then jsonb_build_object('origem',c.source_id,'cnpj',c.cnpj,'lote',c.batch_id,
 'motivo',c.note,'ficha',c.listing_id) else '{}'::jsonb end obj
 from review.candidates c where section='fila' and (is_admin or c.state='pendente')
 union all
 select jsonb_build_object('id',l.id,'nome',l.nome,'municipio',m.nome,'uf',m.uf,'categoria',k.nome,
 'category_id',k.id,'endereco',l.endereco,'telefone',l.telefone,'whatsapp',l.whatsapp,'site',l.site,
 'descricao',l.descricao,'palavras_chave',l.palavras_chave,'prioridade',c.payload->>'prioridade',
 'cnpj',c.cnpj,'situacao',case when l.archived then 'arquivado' when l.publicar then 'publicado' else 'rascunho' end)
 from directory.listings l join directory.cities m on m.id=l.city_id join directory.categories k on k.id=l.category_id
 left join review.candidates c on c.listing_id=l.id where section='fichas'
 union all
 select jsonb_build_object('id',k.id,'nome',k.nome) from directory.categories k where section='categorias'
 union all
 select jsonb_build_object('id',d.ticket,'nome',d.incoming->>'nome','municipio',d.incoming->>'municipio',
 'cnpj',d.incoming->>'cnpj','entrada',d.incoming_id,'existente',d.existing_id,'anterior',c.payload->>'nome',
 'cidade_anterior',c.payload->>'municipio','cnpj_anterior',c.cnpj,'causa',d.reason,
 'situacao',coalesce(d.resolution,case when resolved then 'resolvido' else 'pendente' end),'motivo',d.note)
 from review.duplicates d join review.candidates c on c.source_id=d.existing_id where section='conflitos'
 union all
 select jsonb_build_object('id',b.id,'nome',b.total||' registros','data',b.created_at,'autor',b.created_by)
 from review.batches b where section='lotes'
 union all
 select jsonb_build_object('id',h.id,'nome',h.entity,'situacao',h.action,'autor',h.actor,'data',h.happened_at,
 'referencia',coalesce(h.after_row->>'source_id',h.after_row->>'id',h.after_row->>'ticket',h.before_row->>'id'),
 'antes',coalesce(h.before_row->>'state',h.before_row->>'publicar'),
 'depois',coalesce(h.after_row->>'state',h.after_row->>'publicar',h.after_row->>'resolution'),
 'motivo',h.after_row->>'note')
 from review.history h where section='historico'
 ), filtered as (
 select obj from items where (q='' or strpos(lower(obj->>'nome'),lower(q))>0
 or (is_admin and regexp_replace(q,'[^0-9]','','g')<>'' and strpos(obj->>'cnpj',regexp_replace(q,'[^0-9]','','g'))>0))
 and (coalesce(filters->>'id','')='' or obj->>'id'=filters->>'id')
 and not exists(select from unnest(array['municipio','categoria','prioridade','situacao']) f
 where coalesce(filters->>f,'')<>'' and lower(coalesce(obj->>f,''))<>lower(filters->>f))
 )
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce(jsonb_agg(obj),'[]'))
 into result from (select obj from filtered order by obj->>'data' desc,
 case when filters->>'ordem'='desc' then lower(obj->>'nome') end desc,lower(obj->>'nome'),obj->>'id'
 limit 15 offset (greatest(1,least(page_no,100000))-1)*15) t;
 return result;
end $$;

create function public.panel_write(operation text, entry jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare
 key_id text:=nullif(entry->>'id','');
 title text:=btrim(entry->>'nome');
 city uuid;
 category uuid;
 source text:=nullif(entry->>'origem','');
 reason text:=btrim(entry->>'motivo');
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(91387012);
 if jsonb_typeof(entry) is distinct from 'object' or octet_length(entry::text)>20000 then raise exception 'Dados inválidos'; end if;
 if operation='resolver' then
  if coalesce(length(reason),0)<3 or entry->>'resultado' is null then raise exception 'Justifique a decisão'; end if;
  update review.duplicates set resolved=true,resolution=entry->>'resultado',note=reason
  where ticket=key_id::uuid and not resolved;
 elsif operation='categoria' then
  if key_id is null then
   insert into directory.categories(nome) values(title) returning id into key_id;
  else
   update directory.categories set nome=title where id=key_id::uuid;
  end if;
 elsif operation='salvar' then
  if entry - array['id','nome','categoria','municipio','uf','descricao','telefone','whatsapp','site',
   'endereco','palavras_chave','origem'] <> '{}'::jsonb
   or exists(select from jsonb_each(entry) e where jsonb_typeof(e.value)<>'string')
   or coalesce(length(title),0) not between 2 and 150
   or coalesce(entry->>'site','') !~ '^(https://[^[:space:]]+)?$'
   or coalesce(entry->>'whatsapp','') !~ '^([0-9]{10,15})?$'
   or entry::text ~ '[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}'
   then raise exception 'Confira os campos comerciais'; end if;
  select id into category from directory.categories where id=(entry->>'categoria')::uuid;
  insert into directory.cities(nome,uf) values(btrim(entry->>'municipio'),upper(entry->>'uf'))
  on conflict(nome,uf) do nothing;
  select id into city from directory.cities where nome=btrim(entry->>'municipio') and uf=upper(entry->>'uf');
  if key_id is null then
   key_id:='local-'||gen_random_uuid();
   insert into directory.listings(id,city_id,category_id,nome) values(key_id,city,category,title);
   if source is not null then
    update review.candidates set listing_id=key_id where source_id=source and state='aprovado' and listing_id is null;
    if not found then raise exception 'Origem indisponível'; end if;
   end if;
  elsif source is not null then raise exception 'Vínculo imutável';
  end if;
  update directory.listings set nome=title,city_id=city,category_id=category,
   endereco=entry->>'endereco',descricao=entry->>'descricao',telefone=entry->>'telefone',
   whatsapp=entry->>'whatsapp',site=entry->>'site',palavras_chave=entry->>'palavras_chave',
   publicar=false,verificacao='pendente' where id=key_id and not archived;
 elsif operation='publicar' then
  if entry->'autorizado' is distinct from 'true'::jsonb then raise exception 'Confirme a autorização'; end if;
  update directory.listings set publicar=true,verificacao='verificado' where id=key_id and not archived
   and not exists(select from review.candidates c where c.listing_id=key_id and
    (c.state<>'aprovado' or exists(select from review.duplicates d where not d.resolved
     and c.source_id in (d.incoming_id,d.existing_id))));
 elsif operation in ('despublicar','arquivar','restaurar') then
  update directory.listings set publicar=false,archived=operation='arquivar'
  where id=key_id and archived=(operation='restaurar');
 else raise exception 'Operação inválida';
 end if;
 if not found then raise exception 'Registro indisponível'; end if;
 return key_id;
end $$;

revoke all on function public.my_role(),public.stage_candidates(jsonb),public.decide_candidate(text,text,text),
 public.review_queue(text,integer),public.panel_stats(),public.panel_list(text,jsonb,int),public.panel_write(text,jsonb)
 from public,anon,authenticated;
grant execute on function public.my_role(),public.stage_candidates(jsonb),public.decide_candidate(text,text,text),
 public.review_queue(text,integer),public.panel_stats(),public.panel_list(text,jsonb,int),public.panel_write(text,jsonb)
 to authenticated;
notify pgrst,'reload schema';
commit;
