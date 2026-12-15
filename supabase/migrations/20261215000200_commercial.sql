begin;
alter function public.panel_list(text,jsonb,int) set schema review;
revoke all on function review.panel_list(text,jsonb,int) from public,anon,authenticated;
create or replace function public.panel_list(section text, filters jsonb default '{}', page_no int default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; is_admin boolean:=review.has_access(true);
 n int:=case when filters->>'size' in ('25','50','100') then (filters->>'size')::int else 15 end;
 col text:=coalesce(filters->>'col',case when section in ('historico','lotes') then 'data' else 'nome' end);
 q text:=btrim(coalesce(filters->>'q',''));
begin
 if not is_admin and (not review.has_access() or section is distinct from 'fila') then raise insufficient_privilege; end if;
 -- Campos selecionados explicitamente. Nenhum payload bruto chega ao navegador.
 -- Filtrar e paginar antes de montar o JSON e consultar conflitos.
 if section='fila' then
  if not is_admin and q<>'' then raise insufficient_privilege; end if;
  with matches as materialized (
   select c.ticket,case col when 'situacao' then c.state when 'municipio' then c.payload->>'municipio'
    when 'prioridade' then c.payload->>'prioridade' when 'categoria' then coalesce(c.classification,c.payload->>'categoria')
    else c.payload->>'nome' end sort_key
   from review.population c
   where (is_admin or (c.base<>'real' and c.state='pendente'))
   and (coalesce(filters->>'base','')='' or c.base=filters->>'base')
   and (coalesce(filters->>'subcategoria','')='' or review.fold(c.payload->>'subcategoria')=review.fold(filters->>'subcategoria'))
   and (coalesce(filters->>'origem','')='' or strpos(review.fold(c.payload->>'origem'),review.fold(filters->>'origem'))>0)
   and (coalesce(filters->>'unidade','')='' or c.payload->>'matriz_filial'=filters->>'unidade')
   and (coalesce(filters->>'fantasia','')='' or (coalesce(c.payload->>'nome_fantasia','')<>'')=(filters->>'fantasia'='sim'))
   and (coalesce(filters->>'cnpj','')='' or (c.cnpj is not null)=(filters->>'cnpj'='sim'))
   and (coalesce(filters->>'vinculo','')='' or (c.listing_id is not null)=(filters->>'vinculo'='sim'))
   and (coalesce(filters->>'pendencia','')='' or strpos(review.fold(c.payload->>'pendencias'),review.fold(filters->>'pendencia'))>0)
   and (coalesce(filters->>'etapa','')='' or coalesce(c.followup->>'etapa','Aguardando revisão')=filters->>'etapa')
   and (coalesce(filters->>'conflito','')='' or (filters->>'conflito'='sim')=exists(select from review.duplicates d
     where not d.resolved and c.source_id in (d.incoming_id,d.existing_id)))
   and (coalesce(filters->>'id','')='' or c.ticket::text=filters->>'id')
   and (q='' or strpos(review.fold(concat_ws(' ',c.payload->>'nome',c.payload->>'municipio',c.classification,c.payload->>'categoria',
    c.payload->>'subcategoria',c.payload->>'nome_fantasia',c.payload->>'razao_social',c.payload->>'cnae_principal',c.payload->>'cnaes_secundarios')),review.fold(q))>0
    or (is_admin and regexp_replace(upper(q),'[^0-9A-Z]','','g')<>''
     and strpos(c.cnpj,regexp_replace(upper(q),'[^0-9A-Z]','','g'))>0))
   and (coalesce(filters->>'situacao','')='' or c.state=filters->>'situacao')
   and (coalesce(filters->>'municipio','')='' or review.fold(c.payload->>'municipio')=review.fold(filters->>'municipio'))
   and (coalesce(filters->>'categoria','')='' or review.fold(coalesce(c.classification,c.payload->>'categoria'))=review.fold(filters->>'categoria'))
   and (coalesce(filters->>'prioridade','')='' or review.fold(coalesce(nullif(c.payload->>'prioridade',''),'Sem prioridade'))=review.fold(filters->>'prioridade'))
  ), page as (
   select ticket,row_number() over (order by case when filters->>'ordem'='desc' then lower(sort_key) end desc,lower(sort_key),ticket) pos
   from matches order by pos limit n offset (greatest(1,least(page_no,100000))-1)*n
  )
  select jsonb_build_object('total',(select count(*) from matches),'rows',coalesce(jsonb_agg(
   jsonb_build_object('id',c.ticket,'nome',c.payload->>'nome','municipio',c.payload->>'municipio',
   'uf',c.payload->>'uf','categoria',coalesce(c.classification,c.payload->>'categoria'),'prioridade',c.payload->>'prioridade',
   'situacao',c.state,'conflito',exists(select from review.duplicates d where not d.resolved
   and c.source_id in (d.incoming_id,d.existing_id))) ||
   case when is_admin then jsonb_build_object('base',c.base,'origem',c.source_id,'fantasia',c.payload->>'nome_fantasia','razao',c.payload->>'razao_social',
   'cnae',c.payload->>'cnae_principal','secundarios',c.payload->>'cnaes_secundarios','abertura',c.payload->>'abertura',
   'unidade',c.payload->>'matriz_filial','cadastro',c.payload->>'situacao_cadastral','original',c.payload->>'original',
   'subcategoria',c.payload->>'subcategoria','criterio',c.payload->>'criterio','pendencias',c.payload->>'pendencias',
   'preliminar',c.payload->>'preliminar','acompanhamento',c.followup,'cnpj',c.cnpj,'lote',c.batch_id,
   'fonte',c.payload->>'origem','nota',c.internal_note,'cep',c.payload->>'cep','motivo',c.note,'ficha',c.listing_id)
   else '{}'::jsonb end order by page.pos),'[]')) into result
  from page join review.population c using(ticket);
  return result;
 end if;
 if section='conflitos' then
  with matches as (
   select d.*,c.payload prior,c.cnpj previous,c.listing_id ficha,b.kind,
    case when d.investigating then 'investigar' else coalesce(d.resolution,case when d.resolved then 'resolvido' else 'pendente' end) end status,
    exists(select from directory.listings l join review.candidates v on v.listing_id=l.id where l.publicar and v.source_id in (d.existing_id,d.incoming_id)) published
   from review.duplicates d join review.candidates c on c.source_id=d.existing_id join review.batches b on b.id=d.batch_id
   where (coalesce(filters->>'base','')='' or b.kind=filters->>'base')
   and (coalesce(filters->>'ticket','')='' or exists(select from review.candidates v where v.ticket::text=filters->>'ticket' and v.source_id in (d.existing_id,d.incoming_id)))
   and (q='' or strpos(review.fold(concat_ws(' ',d.incoming->>'nome',c.payload->>'nome',c.cnpj,d.incoming->>'cnpj')),review.fold(q))>0)
  ), filtered as (select * from matches where coalesce(filters->>'situacao','')='' or status=filters->>'situacao'
    or (filters->>'situacao'='pendente' and not resolved))
  select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce(jsonb_agg(jsonb_build_object(
   'id',ticket,'nome',incoming->>'nome','municipio',incoming->>'municipio','cnpj',incoming->>'cnpj',
   'entrada',incoming_id,'existente',existing_id,'anterior',prior->>'nome','cidade_anterior',prior->>'municipio',
   'cnpj_anterior',previous,'causa',coalesce(evidence,reason),'situacao',status,'motivo',note,'publicada',published,
   'responsavel',investigator,'analise',analyzed_at,'unidade',incoming->>'matriz_filial','unidade_anterior',prior->>'matriz_filial',
   'razao',incoming->>'razao_social','razao_anterior',prior->>'razao_social','categoria',incoming->>'categoria','categoria_anterior',prior->>'categoria'
  )),'[]')) into result from (select * from filtered order by published desc,
   case when filters->>'ordem'='desc' then lower(incoming->>'nome') end desc,lower(incoming->>'nome'),ticket
   limit n offset (greatest(1,least(page_no,100000))-1)*n) t;
  return result;
 end if;
 return review.panel_list(section,filters,page_no);
end $$;

create function public.registry_stats() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 return (with all_rows as materialized (select * from review.population),
 real_rows as (select * from all_rows where base='real')
 select jsonb_build_object(
 'Candidatos',count(*),'Pendentes',count(*) filter(where state='pendente'),
 'Aprovados',count(*) filter(where state='aprovado'),'Rejeitados',count(*) filter(where state='rejeitado'),
 'Com CNPJ',count(cnpj),'Sem CNPJ',count(*)-count(cnpj),'Com fantasia',count(*) filter(where payload->>'nome_fantasia'<>''),
 'Sem fantasia',count(*) filter(where payload->>'nome_fantasia'=''),'Fichas vinculadas',count(listing_id),
 'Publicados',(select count(*) from directory.listings where publicar and id in (select listing_id from real_rows)),
 'Duplicidades',(select count(*) from review.duplicates d join review.batches b on b.id=d.batch_id where b.kind='real' and not d.resolved),
 'Sintéticos',(select count(*) from all_rows where base='sintetico'),
 'Prováveis testes',(select count(*) from all_rows where base='provavel'),
 'Desconhecidos',(select count(*) from all_rows where base='desconhecido'),
 'prioridades',(select jsonb_object_agg(k,num) from (select payload->>'prioridade' k,count(*) num from real_rows group by 1) t),
 'areas',(select jsonb_object_agg(k,num) from (select coalesce(classification,payload->>'categoria') k,count(*) num from real_rows group by 1) t)
 ) from real_rows);
end $$;

create function public.candidate_history(candidate uuid,page_no int default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare sid text;
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 select source_id into sid from review.candidates where ticket=candidate;
 return (select coalesce(jsonb_agg(x),'[]') from (
 select happened_at as data,actor as autor,action as acao,entity as entidade,after_row->>'state' as decisao,
 after_row->'followup' as verificacao,after_row->>'internal_note' as nota,after_row->>'classification' as classe,
 after_row->>'resolution' as resultado,after_row->>'note' as motivo
 from review.history where after_row->>'source_id'=sid or after_row->>'existing_id'=sid or after_row->>'incoming_id'=sid
 order by happened_at desc,id limit 15 offset (greatest(1,least(page_no,100000))-1)*15
 ) x);
end $$;

alter function public.panel_write(text,jsonb) set schema review;
revoke all on function review.panel_write(text,jsonb) from public,anon,authenticated;
create function public.panel_write(operation text,entry jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare key_id text:=entry->>'id';
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(91387012);
 if operation='acompanhar' then
  if entry-array['id','etapa','fonte','confirmado','observacoes','proxima']<>'{}'
  or exists(select from jsonb_each(entry) f where jsonb_typeof(f.value)<>'string' or length(entry->>f.key)>1000)
  or coalesce(entry->>'etapa','') not in ('Aguardando revisão','Necessita pesquisa','Informações incompletas','Possível duplicidade',
   'Aguardando confirmação','Verificado','Rejeitado')
  or (entry->>'etapa'='Verificado' and (coalesce(length(btrim(entry->>'fonte')),0)<3 or coalesce(length(btrim(entry->>'confirmado')),0)<3))
  then raise exception 'Confira etapa, fonte, confirmação e limite de 1.000 caracteres'; end if;
  update review.candidates set followup=(entry-'id')||jsonb_build_object('autor',auth.uid(),'data',now()) where ticket=key_id::uuid;
  if not found then raise exception 'Candidato indisponível'; end if;
  return key_id;
 elsif operation='resolver' then
  if coalesce(length(btrim(entry->>'motivo')),0) not between 3 and 1000 or coalesce(entry->>'resultado','') not in ('mesmo','distintos','investigar')
  then raise exception 'Justifique a decisão'; end if;
  update review.duplicates set resolved=entry->>'resultado'<>'investigar',resolution=nullif(entry->>'resultado','investigar'),
   investigating=entry->>'resultado'='investigar',note=entry->>'motivo',investigator=auth.uid(),analyzed_at=now()
   where ticket=key_id::uuid and not resolved;
  if not found then raise exception 'Conflito indisponível'; end if;
  return key_id;
 elsif operation='publicar' and exists(select from review.population c where c.listing_id=key_id and c.base='real'
   and c.followup->>'etapa' is distinct from 'Verificado') then raise exception 'Registre a verificação comercial antes de publicar';
 end if;
 return review.panel_write(operation,entry);
end $$;
revoke all on function public.panel_list(text,jsonb,int),public.panel_write(text,jsonb),public.registry_stats(),public.candidate_history(uuid,int) from public,anon;
grant execute on function public.panel_list(text,jsonb,int),public.panel_write(text,jsonb),public.registry_stats(),public.candidate_history(uuid,int) to authenticated;
notify pgrst,'reload schema';
commit;
