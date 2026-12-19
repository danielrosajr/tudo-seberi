-- Resumos de continuidade em área protegida. Confrontar o conteúdo de cada tabela.
select format('select %L,count(*),encode(sha256(convert_to(coalesce(string_agg(h,'''' order by h),''''),''UTF8'')),''hex'') from (select md5(to_jsonb(t)::text) h from %I.%I t) x;',schemaname||'.'||tablename,schemaname,tablename)
 from pg_tables where schemaname in ('review','directory') or
 (schemaname='auth' and tablename in ('users','identities','mfa_factors')) order by schemaname,tablename
\gexec
select count(*) from public.businesses;
select count(*) from pg_policies where schemaname in ('review','directory');
