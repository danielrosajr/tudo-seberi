-- Uso local com psql -XqAt -v ON_ERROR_STOP=1. Manter resumos em área protegida.
begin isolation level repeatable read read only;
\i tools/backend/recovery-check.sql
select 'reais',count(*) from review.candidates c join review.batches b on b.id=c.batch_id where b.kind='real';
select 'storage',count(*),md5(string_agg(name||metadata::text,'' order by name)) from storage.objects;
select 'policies',count(*),md5(string_agg(to_jsonb(p)::text,'' order by schemaname,tablename,policyname))
from pg_policies p where schemaname in ('directory','public','review','storage');
select 'grants',count(*),md5(string_agg(to_jsonb(g)::text,'' order by to_jsonb(g)::text))
from (
 select nspname,relname,relacl::text,relrowsecurity from pg_class join pg_namespace n on n.oid=relnamespace
 union all
 select nspname,proname||oidvectortypes(proargtypes),proacl::text,prosecdef from pg_proc join pg_namespace n on n.oid=pronamespace
) g where nspname in ('directory','public','review','storage');
commit;
