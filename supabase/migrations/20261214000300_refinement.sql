begin;
-- Os dados chegam como texto para preservar zeros à esquerda.
create or replace function review.valid_cnpj(value text) returns boolean
language plpgsql immutable strict set search_path='' as $$
declare
 total integer;
 digit integer;
begin
 if value !~ '^[A-Z0-9]{12}[0-9]{2}$' or value=repeat(left(value,1),14) then return false; end if;
 for n in 12..13 loop
  total:=0;
  for i in 1..n loop
   total:=total+(ascii(substr(value,i,1))-48)*(2+(n-i)%8);
  end loop;
  digit:=total%11;
  if substr(value,n+1,1)::integer<>(case when digit<2 then 0 else 11-digit end) then return false; end if;
 end loop;
 return true;
end $$;

alter table review.candidates drop constraint candidates_cnpj_check;
alter table review.candidates add column internal_note text, add column classification text;
alter table directory.offers add column id uuid unique not null default gen_random_uuid(),
 add column descricao text;
alter table directory.listings add column cep text;
create index pending_incoming on review.duplicates(incoming_id) where not resolved;
create index pending_existing on review.duplicates(existing_id) where not resolved;
create index history_date on review.history(happened_at desc,id);
create function review.fold(v text) returns text language sql immutable strict set search_path='' as $$
 select translate(lower(btrim(regexp_replace(v,'[[:space:]]+',' ','g'))),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc')
$$;
create function review.check_fields(e jsonb) returns void language plpgsql set search_path='' as $$
declare phone text;
begin
 if coalesce(e->>'uf','') !~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$'
 or length(review.fold(e->>'municipio')) not between 2 and 100
 or length(btrim(e->>'nome')) not between 2 and 150
 or length(e->>'descricao')>1000 or length(e->>'endereco')>250 or length(e->>'palavras_chave')>500
 or coalesce(e->>'cep','') !~ '^([0-9]{8})?$'
 or coalesce(e->>'email','') !~ '^([^[:space:]@]+@[^[:space:]@.]+(\.[^[:space:]@.]+)+)?$'
 or length(e->>'email')>254 then raise exception 'Confira identificação, UF, CEP, e-mail e limites de texto'; end if;
 foreach phone in array array[e->>'telefone',e->>'whatsapp'] loop
 if phone<>'' and phone !~ '^(55)?(1[1-9]|2[12478]|3[1-578]|4[1-69]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])([2-5][0-9]{7}|9[0-9]{8})$'
 then raise exception 'Confira o telefone e o DDD'; end if;
 end loop;
 if length(e->>'site')>500 or coalesce(e->>'site','') !~ '^($|https://([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}([/?#][^[:space:]\\]*)?)$'
 or e->>'site' ~ '%(?![a-fA-F0-9]{2})' then raise exception 'Site HTTPS inválido'; end if;
end $$;
revoke all on function review.check_fields(jsonb),review.fold(text) from public,anon,authenticated;
create or replace function public.stage_candidates(records jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 if records is null or jsonb_typeof(records)<>'array' or octet_length(records::text)>5242880
 or exists(select from jsonb_array_elements(records) r where jsonb_typeof(r)<>'object'
 or length(r->>'id')>160 or (r ? 'cnpj' and jsonb_typeof(r->'cnpj') not in ('string','null'))
 or jsonb_typeof(r->'nome') is distinct from 'string'
 or jsonb_typeof(r->'municipio') is distinct from 'string'
 or exists(select from jsonb_each(r) e where jsonb_typeof(e.value) in ('array','object'))
 or (coalesce(r->>'categoria','')<>'' and not exists(select from directory.categories where nome=r->>'categoria'))
 or r ?| array['telefone_cadastral','email_cadastral','state','listing_id','verified','published'])
 then raise exception 'Lote inválido'; end if;
 perform review.check_fields(r) from jsonb_array_elements(records) r;
 return review.stage_candidates(records);
end $$;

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
   from review.candidates c
   where (is_admin or c.state='pendente')
   and (coalesce(filters->>'id','')='' or c.ticket::text=filters->>'id')
   and (q='' or strpos(review.fold(c.payload->>'nome'),review.fold(q))>0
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
   case when is_admin then jsonb_build_object('origem',c.source_id,'cnpj',c.cnpj,'lote',c.batch_id,
   'fonte',c.payload->>'origem','nota',c.internal_note,'cep',c.payload->>'cep','motivo',c.note,'ficha',c.listing_id)
   else '{}'::jsonb end order by page.pos),'[]')) into result
  from page join review.candidates c using(ticket);
  return result;
 end if;
 with items(obj) as (
 select jsonb_build_object('id',l.id,'nome',l.nome,'municipio',m.nome,'uf',m.uf,'categoria',k.nome,
 'cep',l.cep,'category_id',k.id,'endereco',l.endereco,'telefone',l.telefone,'whatsapp',l.whatsapp,'site',l.site,
 'descricao',l.descricao,'palavras_chave',l.palavras_chave,'prioridade',c.payload->>'prioridade',
 'cnpj',c.cnpj,'situacao',case when l.archived then 'arquivado' when l.publicar then 'publicado' else 'rascunho' end)
 from directory.listings l join directory.cities m on m.id=l.city_id join directory.categories k on k.id=l.category_id
 left join review.candidates c on c.listing_id=l.id where section='fichas'
 union all
 select jsonb_build_object('id',k.id,'nome',k.nome,'parent_id',k.parent_id,'superior',(select nome from directory.categories where id=k.parent_id)) from directory.categories k where section='categorias'
 union all
 select jsonb_build_object('id',m.id,'nome',m.nome,'uf',m.uf) from directory.cities m where section='cidades'
 union all
 select jsonb_build_object('id',o.id,'nome',o.nome,'kind',o.kind,'descricao',o.descricao,'listing_id',o.listing_id)
 from directory.offers o where section='ofertas' and o.listing_id=filters->>'listing_id'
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
 select obj from items where (q='' or strpos(review.fold(obj->>'nome'),review.fold(q))>0
 or (is_admin and regexp_replace(upper(q),'[^0-9A-Z]','','g')<>'' and strpos(obj->>'cnpj',regexp_replace(upper(q),'[^0-9A-Z]','','g'))>0))
 and (coalesce(filters->>'id','')='' or obj->>'id'=filters->>'id')
 and (filters->>'situacao' is distinct from 'oculto' or obj->>'situacao'<>'publicado')
 and not exists(select from unnest(array['municipio','categoria','prioridade','situacao']) f
 where coalesce(filters->>f,'')<>'' and not (f='situacao' and filters->>f='oculto')
 and review.fold(coalesce(nullif(obj->>f,''),case when f='prioridade' then 'Sem prioridade' else '' end)) is distinct from review.fold(filters->>f))
 )
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce(jsonb_agg(obj),'[]'))
 into result from (select obj from filtered order by
 case when coalesce(filters->>'ordem',case when col='data' then 'desc' else '' end)='desc' then lower(obj->>col) end desc,lower(obj->>col),obj->>'id'
 limit n offset (greatest(1,least(page_no,100000))-1)*n) t;
 return result;
end $$;

create or replace function public.panel_write(operation text, entry jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare
 key_id text:=nullif(entry->>'id','');
 title text:=btrim(regexp_replace(entry->>'nome','[[:space:]]+',' ','g'));
 city uuid;
 category uuid;
 source text:=nullif(entry->>'origem','');
 decision_note text:=btrim(entry->>'motivo');
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(91387012);
 if jsonb_typeof(entry) is distinct from 'object' or octet_length(entry::text)>20000 then raise exception 'Dados inválidos'; end if;
 if operation in ('categoria','oferta') and (jsonb_typeof(entry->'nome') is distinct from 'string'
  or entry::text ~ '[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}') then raise exception 'Nome inválido'; end if;
 if operation='nota' then
  if length(entry->>'nota')>1000 then raise exception 'Nota muito longa'; end if;
  update review.candidates set internal_note=entry->>'nota' where ticket=key_id::uuid;
 elsif operation in ('oferta','remover') then
  update directory.listings set publicar=false,verificacao='pendente' where id=entry->>'listing_id' and not archived;
  if not found then raise exception 'Ficha indisponível'; end if;
  if operation='remover' then
   delete from directory.offers where id=key_id::uuid and listing_id=entry->>'listing_id';
  else
   if length(title) not between 2 and 150 or title like '%|%' or length(entry->>'descricao')>1000
    or entry::text ~ '[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}' then raise exception 'Confira a oferta'; end if;
   if key_id is null then
    insert into directory.offers(listing_id,kind,nome,descricao) values(entry->>'listing_id',entry->>'kind',title,entry->>'descricao') returning id into key_id;
   else
    update directory.offers set nome=title,kind=entry->>'kind',descricao=entry->>'descricao' where id=key_id::uuid and listing_id=entry->>'listing_id';
   end if;
  end if;
 elsif operation='resolver' then
  if coalesce(length(decision_note),0)<3 or entry->>'resultado' is null then raise exception 'Justifique a decisão'; end if;
  update review.duplicates set resolved=true,resolution=entry->>'resultado',note=decision_note
  where ticket=key_id::uuid and not resolved;
 elsif operation='categoria' then
  if length(title) not between 2 and 150 or title like '%|%' then raise exception 'Nome de categoria inválido'; end if;
  category:=nullif(entry->>'parent_id','')::uuid;
  if category is not null and (category=key_id::uuid or not exists(select from directory.categories where id=category and parent_id is null)
   or exists(select from directory.categories where parent_id=key_id::uuid)) then raise exception 'Selecione uma categoria raiz sem criar ciclos'; end if;
  if key_id is null then
   insert into directory.categories(nome,parent_id) values(title,category) returning id into key_id;
  else
   update directory.categories set nome=title,parent_id=category where id=key_id::uuid;
  end if;
 elsif operation='salvar' then
  perform review.check_fields(entry);
  if entry - array['cep','id','nome','categoria','municipio','uf','descricao','telefone','whatsapp','site',
   'endereco','palavras_chave','origem'] <> '{}'::jsonb
   or exists(select from jsonb_each(entry) e where jsonb_typeof(e.value)<>'string')
   or coalesce(length(title),0) not between 2 and 150
   or coalesce(entry->>'site','') !~ '^(https://[^[:space:]]+)?$'
   or coalesce(entry->>'whatsapp','') !~ '^([0-9]{10,15})?$'
   or entry::text ~ '[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}'
   then raise exception 'Confira os campos comerciais'; end if;
  select id into category from directory.categories where id=(entry->>'categoria')::uuid;
  if category is null then raise exception 'Categoria inválida'; end if;
  select id into city from directory.cities where review.fold(nome)=review.fold(entry->>'municipio') and uf=entry->>'uf' order by id limit 1;
  if not found then
   insert into directory.cities(nome,uf) values(btrim(entry->>'municipio'),entry->>'uf') returning id into city;
  end if;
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
   cep=entry->>'cep',endereco=entry->>'endereco',descricao=entry->>'descricao',telefone=entry->>'telefone',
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

-- A confirmação se refere ao conjunto exato revisado, inclusive à versão das linhas.
create function public.review_batch(tickets uuid[], action_name text, detail text, confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare snapshot jsonb; digest text; category_name text;
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(91387012);
 if coalesce(cardinality(tickets),0) not between 1 and 100 then raise exception 'Selecione de 1 a 100 candidatos'; end if;
 if action_name='classificar' then
  select nome into category_name from directory.categories where id=detail::uuid;
  if not found then raise exception 'Categoria inválida'; end if;
 elsif action_name is distinct from 'rejeitar' or coalesce(length(btrim(detail)),0) not between 3 and 500 then
  raise exception 'Informe uma ação e justificativa válidas';
 end if;
 select jsonb_agg(jsonb_build_object('id',ticket,'nome',payload->>'nome','cidade',payload->>'municipio',
  'categoria',coalesce(classification,payload->>'categoria'),'versao',xmin::text) order by ticket)
 into snapshot from review.candidates where ticket=any(tickets) and state='pendente' and listing_id is null;
 if coalesce(jsonb_array_length(snapshot),0)<>cardinality(tickets) then raise exception 'Seleção desatualizada'; end if;
 digest:=encode(sha256(convert_to(jsonb_build_array(auth.uid(),snapshot,action_name,detail,category_name)::text,'UTF8')),'hex');
 if confirmation is null then return jsonb_build_object('rows',snapshot,'token',digest,'destino',coalesce(category_name,detail)); end if;
 if confirmation<>digest then raise exception 'Refaça a prévia'; end if;
 if action_name='rejeitar' then
  update review.candidates set state='rejeitado',note=btrim(detail) where ticket=any(tickets);
 else
  update review.candidates set classification=category_name where ticket=any(tickets);
 end if;
 return jsonb_build_object('total',cardinality(tickets));
end $$;
revoke all on function public.review_batch(uuid[],text,text,text) from public,anon,authenticated;
grant execute on function public.review_batch(uuid[],text,text,text) to authenticated;

notify pgrst,'reload schema';
commit;
