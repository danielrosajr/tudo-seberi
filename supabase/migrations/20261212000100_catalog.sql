-- Projeto novo, PostgreSQL 15+. Falhar se o protótipo antigo já existir.
begin;
create schema directory;
create schema review;
revoke all on schema directory, review from public, anon, authenticated;
grant usage on schema directory to anon, authenticated;
grant usage on schema review to authenticated;

create table review.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check (btrim(display_name) <> '')
);
create table review.roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role_name text not null check (role_name in ('admin','reviewer')),
 assigned_at timestamptz not null default now()
);

create table directory.cities (
 id uuid primary key default gen_random_uuid(),
 nome text not null check (btrim(nome) <> ''),
 uf text not null check (uf ~ '^[A-Z]{2}$'),
 unique (nome,uf)
);
create table directory.categories (
 id uuid primary key default gen_random_uuid(),
 nome text not null check (btrim(nome) <> ''),
 parent_id uuid references directory.categories,
 check (parent_id is distinct from id),
 unique nulls not distinct (parent_id,nome)
);
create table directory.listings (
 id text primary key check (btrim(id) <> '' and id not ilike 'demo-%'),
 city_id uuid not null references directory.cities,
 category_id uuid not null references directory.categories,
 nome text not null check (btrim(nome) <> ''),
 endereco text, telefone text, whatsapp text, site text, descricao text, palavras_chave text,
 publicar boolean not null default false,
 verificacao text not null default 'pendente' check (verificacao in ('pendente','verificado','rejeitado')),
 check (not publicar or verificacao='verificado')
);
create index listings_city on directory.listings(city_id);
create index listings_category on directory.listings(category_id);
create table directory.offers (
 listing_id text references directory.listings on delete cascade,
 kind text check (kind in ('produto','servico')),
 nome text check (btrim(nome) <> ''),
 primary key (listing_id,kind,nome)
);

create table review.batches (
 id uuid primary key default gen_random_uuid(),
 fingerprint text unique not null,
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 total integer not null check(total>0)
);
create table review.candidates (
 source_id text primary key check (btrim(source_id) <> '' and source_id not ilike 'demo-%'),
 batch_id uuid not null references review.batches,
 payload jsonb not null check (jsonb_typeof(payload)='object'),
 cnpj text unique check(cnpj ~ '^[0-9]{14}$'),
 match_key text not null,
 state text not null default 'pendente' check(state in ('pendente','aprovado','rejeitado')),
 listing_id text unique references directory.listings,
 check (listing_id is null or state='aprovado')
);
create index candidates_match on review.candidates(match_key);
create table review.duplicates (
 batch_id uuid references review.batches,
 incoming_id text,
 existing_id text references review.candidates,
 reason text check (reason in ('nome','cnpj','id')),
 incoming jsonb not null,
 resolved boolean not null default false,
 primary key(batch_id,incoming_id,existing_id,reason)
);
create table review.history (
 id uuid primary key default gen_random_uuid(),
 happened_at timestamptz not null default clock_timestamp(),
 actor uuid default auth.uid(),
 entity text not null, action text not null,
 before_row jsonb, after_row jsonb
);

-- Sem acesso herdado por clientes, inclusive nas tabelas de papéis e auditoria.
do $$
declare t regclass;
begin
 foreach t in array array['review.profiles'::regclass,'review.roles','review.batches','review.candidates',
 'review.duplicates','review.history','directory.listings','directory.cities','directory.categories','directory.offers']
 loop
  execute format('alter table %s enable row level security',t);
  execute format('revoke all on %s from public, anon, authenticated',t);
 end loop;
end $$;

create function review.has_access(admin_only boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from review.roles where user_id=auth.uid()
  and (role_name='admin' or (not admin_only and role_name='reviewer')))
$$;
revoke all on function review.has_access(boolean) from public, anon, authenticated;
grant execute on function review.has_access(boolean) to authenticated;

create function review.audit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into review.history(entity,action,before_row,after_row)
 values(tg_table_schema||'.'||tg_table_name,tg_op,to_jsonb(old),to_jsonb(new));
 return null;
end $$;
revoke all on function review.audit() from public, anon, authenticated;
do $$
declare t regclass;
begin
 foreach t in array array['review.profiles'::regclass,'review.roles','review.batches','review.candidates',
 'review.duplicates','directory.listings','directory.cities','directory.categories','directory.offers']
 loop
  execute format('create trigger audit_change after insert or update or delete on %s for each row execute function review.audit()',t);
 end loop;
end $$;

grant select on review.profiles, review.history, review.batches, review.candidates, review.duplicates to authenticated;
create policy profiles_read on review.profiles for select to authenticated
 using(user_id=(select auth.uid()) or (select review.has_access(true)));
create policy audit_read on review.history for select to authenticated using((select review.has_access(true)));
create policy batches_read on review.batches for select to authenticated using((select review.has_access()));
create policy candidates_read on review.candidates for select to authenticated using((select review.has_access()));
create policy duplicates_read on review.duplicates for select to authenticated using((select review.has_access()));

grant insert on review.batches,review.candidates,review.duplicates to authenticated;
grant update(state,listing_id) on review.candidates to authenticated;
grant update(resolved) on review.duplicates to authenticated;
create policy batch_create on review.batches for insert to authenticated
 with check((select review.has_access(true)) and created_by=(select auth.uid()));
create policy candidate_create on review.candidates for insert to authenticated with check((select review.has_access(true)));
create policy duplicate_create on review.duplicates for insert to authenticated with check((select review.has_access(true)));
create policy decide on review.candidates for update to authenticated
 using((select review.has_access(true))) with check((select review.has_access(true)));
create policy resolve on review.duplicates for update to authenticated
 using((select review.has_access(true))) with check((select review.has_access(true)));

grant select on all tables in schema directory to anon, authenticated;
grant insert,update,delete on all tables in schema directory to authenticated;
create policy visible on directory.listings for select to anon,authenticated
 using(publicar and verificacao='verificado');
create policy visible on directory.offers for select to anon,authenticated
 using(exists(select 1 from directory.listings l where l.id=listing_id));
create policy visible on directory.cities for select to anon,authenticated
 using(exists(select 1 from directory.listings l where l.city_id=cities.id));
create policy visible on directory.categories for select to anon,authenticated
 using(exists(select 1 from directory.listings l where l.category_id=categories.id));
do $$
declare t regclass;
begin
 foreach t in array array['directory.listings'::regclass,'directory.cities','directory.categories','directory.offers']
 loop
  execute format('create policy manage on %s for all to authenticated using ((select review.has_access(true))) with check ((select review.has_access(true)))',t);
 end loop;
end $$;

-- Contrato somente de leitura do adaptador REST existente.
create view public.businesses with (security_invoker=true,security_barrier=true) as
 select l.id,l.nome,k.nome as categoria,c.nome as municipio,c.uf,l.endereco,l.telefone,
 l.whatsapp,l.site,l.descricao,l.palavras_chave,o.produtos,o.servicos,l.publicar,l.verificacao
 from directory.listings l join directory.cities c on c.id=l.city_id
 join directory.categories k on k.id=l.category_id
 left join lateral (
  select string_agg(nome,'|' order by nome) filter(where kind='produto') produtos,
         string_agg(nome,'|' order by nome) filter(where kind='servico') servicos
  from directory.offers where listing_id=l.id
 ) o on true
 where l.publicar and l.verificacao='verificado';
revoke all on public.businesses from public, anon, authenticated;
grant select on public.businesses to anon, authenticated;
commit;
