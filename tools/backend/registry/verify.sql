\set VERBOSITY verbose
begin;
set local statement_timeout='60s';
set local seberi.destination='local-operator';
do $$
declare operator_id uuid;
begin
 if inet_client_addr() is not null or current_database()<>'postgres' or current_user<>'postgres'
 or current_setting('port')<>'5432' then raise exception 'Destino';end if;
 select u.id into strict operator_id from auth.users u join review.roles r on r.user_id=u.id
 where r.role_name='admin' and u.email_confirmed_at is not null and u.email not like 'admin-fixture-%@example.com';
 perform set_config('request.jwt.claim.sub',operator_id::text,true);
 if auth.uid() is distinct from operator_id or not review.has_access(true)
 or has_function_privilege('anon','review.import_registry(jsonb)','execute')
 or has_function_privilege('authenticated','review.import_registry(jsonb)','execute')
 or has_function_privilege('anon','public.registry_stats()','execute')
 or has_table_privilege('authenticated','review.candidates','select')
 or has_table_privilege('anon','review.candidates','select')
 or exists(select from pg_class where relnamespace in ('directory'::regnamespace,'review'::regnamespace) and relkind='r' and not relrowsecurity)
 then raise exception 'Acesso'; end if;
 perform pg_advisory_xact_lock(91387012);
end $$;
create temp table input_line(data text) on commit drop;
copy input_line from stdin;
BUNDLE_BASE64
\.
create temp table result(summary jsonb) on commit drop;
do $$
declare bundle jsonb:=(select convert_from(decode(data,'base64'),'UTF8')::jsonb from input_line);
 first_run jsonb; second_run jsonb; batch uuid; summary jsonb; started timestamptz;
 snapshot text; snapshot_after text; old_rows int; old_events int;
begin
 select count(*) into old_rows from review.candidates;
 select count(*) into old_events from review.history;
 select md5(string_agg(concat_ws('|',u.id,u.email,u.encrypted_password,r.role_name),',' order by u.id)) into snapshot
 from auth.users u left join review.roles r on r.user_id=u.id;
 create temp table previous_data on commit drop as
  select 'candidate' k,source_id id,md5(c::text) v from review.candidates c union all
  select 'history',id::text,md5(h::text) from review.history h union all
  select 'listing',id,md5(l::text) from directory.listings l;
 started:=clock_timestamp();
 first_run:=review.import_registry(bundle);
 batch:=(first_run->>'batch')::uuid;
 summary:=jsonb_build_object('ms',round(extract(epoch from clock_timestamp()-started)*1000,1));
 second_run:=review.import_registry(bundle);
 if second_run->>'repeated' is distinct from 'true' or second_run->>'batch'<>batch::text then raise exception 'Integridade idempotência'; end if;
 select md5(string_agg(concat_ws('|',u.id,u.email,u.encrypted_password,r.role_name),',' order by u.id)) into snapshot_after
 from auth.users u left join review.roles r on r.user_id=u.id;
 if snapshot is distinct from snapshot_after or exists(
  select * from previous_data except (select 'candidate',source_id,md5(c::text) from review.candidates c union all
  select 'history',id::text,md5(h::text) from review.history h union all
  select 'listing',id,md5(l::text) from directory.listings l))
 or (select count(*) from directory.listings)<>(select count(*) from previous_data where k='listing')
 or (select count(*) from review.candidates)<>old_rows+coalesce((first_run->>'added')::int,0)
 or (select count(*) from review.candidates where batch_id=batch and state='pendente' and listing_id is null)<>1756
 or (select count(cnpj) from review.candidates where batch_id=batch)<>1693
 or (select count(*) from review.candidates where batch_id=batch and payload->>'prioridade'='Alta')<>1119
 or exists(select from review.candidates where batch_id=batch and not review.valid_cnpj(cnpj))
 or exists(select value from jsonb_array_elements(bundle->'records') except select payload from review.candidates where batch_id=batch)
 or not exists(select from review.batches b where b.id=batch and b.kind='real' and b.total=1756 and b.created_by=auth.uid()
 and b.source_hash=bundle->>'source' and b.fingerprint=encode(sha256(convert_to(bundle::text,'UTF8')),'hex'))
 or (select count(*) from review.history where entity='review.candidates' and action='INSERT' and after_row->>'batch_id'=batch::text and actor=auth.uid())<>1756
 then raise exception 'Integridade'; end if;
 insert into result values(summary||public.registry_stats()||jsonb_build_object('adicionados',coalesce((first_run->>'added')::int,0),
 'repeticao',second_run->'repeated','total_fila',(select count(*) from review.candidates),
 'publicos',(select count(*) from public.businesses),'eventos_anteriores',old_events));
end $$;
select summary from result;
