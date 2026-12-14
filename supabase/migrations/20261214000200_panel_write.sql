create or replace function public.panel_write(operation text, entry jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare
 key_id text:=nullif(entry->>'id','');
 title text:=btrim(entry->>'nome');
 city uuid;
 category uuid;
 source text:=nullif(entry->>'origem','');
 decision_note text:=btrim(entry->>'motivo');
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(91387012);
 if jsonb_typeof(entry) is distinct from 'object' or octet_length(entry::text)>20000 then raise exception 'Dados inválidos'; end if;
 if operation='resolver' then
  if coalesce(length(decision_note),0)<3 or entry->>'resultado' is null then raise exception 'Justifique a decisão'; end if;
  update review.duplicates set resolved=true,resolution=entry->>'resultado',note=decision_note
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
