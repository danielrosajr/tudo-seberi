begin;
-- Os dados chegam como texto para preservar zeros à esquerda.
create function review.valid_cnpj(value text) returns boolean
language plpgsql immutable strict set search_path='' as $$
declare
 total integer;
 digit integer;
begin
 if value !~ '^[0-9]{14}$' or value=repeat(left(value,1),14) then return false; end if;
 for n in 12..13 loop
  total:=0;
  for i in 1..n loop
   total:=total+substr(value,i,1)::integer*(2+(n-i)%8);
  end loop;
  digit:=total%11;
  if substr(value,n+1,1)::integer<>(case when digit<2 then 0 else 11-digit end) then return false; end if;
 end loop;
 return true;
end $$;
revoke all on function review.valid_cnpj(text) from public,anon,authenticated;
grant execute on function review.valid_cnpj(text) to authenticated;
alter table review.candidates add constraint valid_digits check (review.valid_cnpj(cnpj));

-- Um lote por conteúdo. Conflitos são preservados para decisão humana.
create function public.stage_candidates(records jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 fingerprint_value text;
 batch uuid;
 item jsonb;
 sid text;
 tax_id text;
 match_value text;
 hit review.candidates%rowtype;
 added integer:=0;
 conflicts integer:=0;
 skipped integer:=0;
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 if records is null or jsonb_typeof(records)<>'array' or jsonb_array_length(records) not between 1 and 5000 then
  raise exception 'Lote inválido';
 end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(records) x)<>jsonb_array_length(records)
 then raise exception 'IDs ausentes ou repetidos'; end if;
 perform pg_advisory_xact_lock(91387012);
 select encode(sha256(convert_to(jsonb_agg(x order by x->>'id')::text,'UTF8')),'hex')
 into fingerprint_value from jsonb_array_elements(records) x;
 insert into review.batches(fingerprint,total) values(fingerprint_value,jsonb_array_length(records))
 on conflict(fingerprint) do nothing returning id into batch;
 if batch is null then return jsonb_build_object('repeated',true); end if;
 for item in select value from jsonb_array_elements(records) order by value->>'id' loop
  sid:=item->>'id';
  tax_id:=nullif(item->>'cnpj','');
  match_value:=item->>'match_key';
  if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'id')<>'string' or btrim(sid)='' or sid ilike 'demo-%'
   or coalesce(btrim(item->>'nome'),'')='' or coalesce(btrim(item->>'municipio'),'')=''
   or coalesce(item->>'uf','') !~ '^[A-Z]{2}$' or coalesce(btrim(match_value),'')=''
   or not review.valid_cnpj(tax_id) or item ?| array['publicar','verificacao','demo']
  then raise exception 'Registro inválido'; end if;
  select * into hit from review.candidates where source_id=sid or cnpj=tax_id
    order by (source_id=sid) desc limit 1;
  if found then
   if hit.payload=item then skipped:=skipped+1;
   else
    insert into review.duplicates(batch_id,incoming_id,existing_id,reason,incoming)
    values(batch,sid,hit.source_id,case when sid=hit.source_id then 'id' else 'cnpj' end,item);
    conflicts:=conflicts+1;
   end if;
   continue;
  end if;
  insert into review.duplicates(batch_id,incoming_id,existing_id,reason,incoming)
   select batch,sid,source_id,'nome',item from review.candidates where match_key=match_value
   order by source_id limit 1;
  if found then conflicts:=conflicts+1; end if;
  insert into review.candidates(source_id,batch_id,payload,cnpj,match_key)
  values(sid,batch,item,tax_id,match_value);
  added:=added+1;
 end loop;
 return jsonb_build_object('added',added,'conflicts',conflicts,'skipped',skipped);
end $$;
revoke all on function public.stage_candidates(jsonb) from public,anon,authenticated;
grant execute on function public.stage_candidates(jsonb) to authenticated;
commit;
