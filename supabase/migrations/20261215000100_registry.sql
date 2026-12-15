begin;
alter table review.batches add column kind text not null default 'legado'
 check(kind in ('legado','real','sintetico')), add column source_hash text, add column contract text;
alter table review.batches alter column kind set default 'sintetico';
alter table review.candidates add column followup jsonb;
alter table review.duplicates add column evidence text, add column investigator uuid,
 add column analyzed_at timestamptz, add column investigating boolean not null default false;
create index candidates_batch on review.candidates(batch_id);
create index history_candidate on review.history((after_row->>'source_id'),happened_at desc);
create index duplicates_existing on review.duplicates(existing_id);
create index duplicates_incoming on review.duplicates(incoming_id);

-- Não reescrever linhas históricas. A indicação de teste depende de evidência cruzada.
create view review.population as
select c.*,case when b.kind<>'legado' then b.kind
 when c.cnpj is null and
 ((c.source_id ~ '^fixture-[0-9a-f-]{36}(-2)?$' and c.payload->>'interno'='restrito' and c.payload->>'municipio'='Fictício')
 or (c.payload->>'nome' ~ '^Teste UI [0-9a-f-]{36}$' and c.payload->>'municipio'='Teste'))
 and exists(select from auth.users u where u.id=b.created_by and to_jsonb(u)->>'email' ~ '^admin-fixture-[0-9a-f-]{36}@example[.]com$')
 and exists(select from review.history h where h.actor=b.created_by and h.action='INSERT'
 and h.entity='review.candidates' and h.after_row->>'ticket'=c.ticket::text)
 then 'provavel' else 'desconhecido' end as base
from review.candidates c join review.batches b on b.id=c.batch_id;
revoke all on review.population from public,anon,authenticated;

-- Entrada real apenas pelo operador do banco local. Não há RPC para esta função.
create function review.import_registry(bundle jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 rows_in jsonb:=bundle->'records'; links jsonb:=bundle->'edges';
 fields text[]:=string_to_array('id cnpj cnae_principal cnaes_secundarios matriz_filial municipio uf prioridade origem nome nome_fantasia razao_social preliminar original situacao_cadastral abertura categoria subcategoria criterio pendencias',' ');
 fingerprint_value text; batch uuid; total_rows int; inserted int;
begin
 if current_user<>'postgres' or (inet_client_addr() is not null and inet_client_addr() not in ('127.0.0.1'::inet,'::1'::inet))
 or current_setting('seberi.destination',true) is distinct from 'local-operator'
 or not review.has_access(true) then raise insufficient_privilege; end if;
 if jsonb_typeof(bundle) is distinct from 'object' or bundle-array['records','edges','source']<>'{}'
 or jsonb_typeof(bundle->'source') is distinct from 'string' or bundle->>'source' !~ '^[0-9a-f]{64}$'
 or jsonb_typeof(rows_in) is distinct from 'array' or jsonb_typeof(links) is distinct from 'array'
 or octet_length(bundle::text)>5242880 then raise exception 'Contrato inválido'; end if;
 total_rows:=jsonb_array_length(rows_in);
 if total_rows not between 1 and 5000 or jsonb_array_length(links)>10000 then raise exception 'Tamanho inválido'; end if;
 if exists(select from jsonb_array_elements(rows_in) r where jsonb_typeof(r)<>'object'
 or r-fields<>'{}' or not r ?& fields or exists(select from jsonb_each(r) e where jsonb_typeof(e.value)<>'string'
 or length(r->>e.key)>case when e.key='cnaes_secundarios' then 1200 when e.key='pendencias' then 300 else 150 end
 or (e.key not in ('cnpj','id','cnaes_secundarios','abertura') and
 (r->>e.key ~ '[[:cntrl:]]|[0-9]{8}|@[[:alnum:].-]+\.|://|[0-9]{4}-[0-9]{4}')))
 or exists(select from unnest(array['nome','municipio','categoria','original','criterio','origem','pendencias']) k where btrim(r->>k)='')
 or r->>'prioridade' not in ('Alta','Média','Baixa','Revisar')
 or r->>'preliminar' !~ '^(TS-[0-9]{4})?$'
 or r->>'cnaes_secundarios' !~ '^([0-9]{7}(,[0-9]{7})*)?$'
 or case when r->>'cnpj'<>'' then
  not review.valid_cnpj(r->>'cnpj') or r->>'id'<>'rfb-'||(r->>'cnpj') or btrim(r->>'razao_social')=''
  or r->>'matriz_filial' not in ('Matriz','Filial') or r->>'situacao_cadastral'<>'02'
  or r->>'cnae_principal' !~ '^[0-9]{7}$' or r->>'abertura' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  or (r->>'abertura')::date>current_date
 else r->>'preliminar'='' or r->>'id'<>'pre-'||(r->>'preliminar') or
  concat(r->>'razao_social',r->>'cnae_principal',r->>'cnaes_secundarios',r->>'abertura',r->>'matriz_filial',r->>'situacao_cadastral')<>''
 end) then raise exception 'Cadastro fora do contrato'; end if;
 perform review.check_fields(r) from jsonb_array_elements(rows_in) r;
 if exists(select from jsonb_array_elements(links) e where e-array['a','b','evidencia']<>'{}'
 or not e ?& array['a','b','evidencia'] or exists(select from jsonb_each(e) f where jsonb_typeof(f.value)<>'string')
 or e->>'a'>=e->>'b' or length(e->>'evidencia') not between 3 and 250
 or e->>'evidencia' !~ '^[[:alpha:] ·,]+$') then raise exception 'Pares inválidos'; end if;
 perform pg_advisory_xact_lock(91387012);
 fingerprint_value:=encode(sha256(convert_to(bundle::text,'UTF8')),'hex');
 select id into batch from review.batches where fingerprint=fingerprint_value and kind='real';
 if found then return jsonb_build_object('repeated',true,'batch',batch); end if;
 insert into review.batches(fingerprint,total,kind,source_hash,contract)
 values(fingerprint_value,total_rows,'real',bundle->>'source','local-operator/v1') returning id into batch;
 -- Uma colisão de chave ou CNPJ interrompe a transação inteira.
 insert into review.candidates(source_id,batch_id,payload,cnpj,match_key)
 select r->>'id',batch,r,nullif(r->>'cnpj',''),concat_ws('|',r->>'uf',review.fold(r->>'municipio'),review.fold(r->>'nome'))
 from jsonb_array_elements(rows_in) r;
 insert into review.duplicates(batch_id,incoming_id,existing_id,reason,incoming,evidence)
 select batch,a.source_id,b.source_id,'nome',a.payload,e->>'evidencia'
 from jsonb_array_elements(links) e join review.candidates a on a.source_id=e->>'a'
 join review.candidates b on b.source_id=e->>'b' where a.batch_id=batch and b.batch_id=batch;
 get diagnostics inserted=row_count;
 if inserted<>jsonb_array_length(links) then raise exception 'Par sem cadastro'; end if;
 insert into review.duplicates(batch_id,incoming_id,existing_id,reason,incoming,evidence)
 select batch,a.source_id,b.source_id,'nome',a.payload,'Nome igual em lote anterior'
 from review.candidates a join review.candidates b on a.batch_id=batch and b.batch_id<>batch
 and review.fold(a.payload->>'nome')=review.fold(b.payload->>'nome') and a.payload->>'uf'=b.payload->>'uf'
 and review.fold(a.payload->>'municipio')=review.fold(b.payload->>'municipio');
 return jsonb_build_object('added',total_rows,'batch',batch,'conflicts',(select count(*) from review.duplicates where batch_id=batch));
end $$;
revoke all on function review.import_registry(jsonb) from public,anon,authenticated;

-- Preservar o contrato já validado, restringindo as chaves da importação sintética.
alter function public.stage_candidates(jsonb) rename to stage_synthetic;
alter function public.stage_synthetic(jsonb) set schema review;
revoke all on function review.stage_synthetic(jsonb) from public,anon,authenticated;
create function public.stage_candidates(records jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 if exists(select from jsonb_array_elements(records) r
 where r-array['id','nome','municipio','uf','match_key','cnpj','categoria','prioridade','origem']<>'{}'
 or r->>'id' ~* '^(rfb-|pre-TS-)' or exists(select from jsonb_each(r) e where jsonb_typeof(e.value)<>'string' or length(r->>e.key)>500))
 then raise exception 'Campos não permitidos no lote sintético'; end if;
 return review.stage_synthetic(records);
end $$;
revoke all on function public.stage_candidates(jsonb) from public,anon;
grant execute on function public.stage_candidates(jsonb) to authenticated;

-- Não mostrar o cadastro real ao revisor nem pelo leitor legado.
create or replace function public.review_queue(after_id text default '',page_size integer default 50)
returns table(id text,nome text,municipio text,uf text,categoria text,prioridade text,possible_duplicate boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not review.has_access() then raise insufficient_privilege; end if;
 return query select c.ticket::text,c.payload->>'nome',c.payload->>'municipio',c.payload->>'uf',
 coalesce(c.classification,c.payload->>'categoria'),c.payload->>'prioridade',exists(select from review.duplicates d
 where not d.resolved and c.source_id in (d.incoming_id,d.existing_id))
 from review.population c where c.state='pendente' and c.ticket::text>after_id
 and (c.base<>'real' or review.has_access(true))
 order by c.ticket limit greatest(1,least(page_size,100));
end $$;
commit;
