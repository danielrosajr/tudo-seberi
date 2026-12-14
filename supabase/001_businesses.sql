-- PROTÓTIPO ARQUIVADO. Não executar junto às migrations. Consulte docs/SUPABASE_SETUP.md.
-- Tabela de dados comerciais destinados à publicação, NÃO a base bruta/CRM.
create table public.businesses (
 id text primary key, nome text not null, categoria text not null default 'Outros',
 municipio text not null, uf text not null check (length(uf)=2), endereco text, telefone text,
 whatsapp text, site text, descricao text, palavras_chave text, produtos text, servicos text,
 publicar boolean not null default false, verificacao text not null default 'pendente' check (verificacao in ('pendente','verificado','rejeitado')),
 created_at timestamptz not null default now(),
 constraint approval check (not publicar or verificacao='verificado')
);
create index businesses_city_idx on public.businesses(municipio,uf);
alter table public.businesses enable row level security;
revoke all on public.businesses from anon, authenticated;
grant select on public.businesses to anon, authenticated;
create policy "Read approved businesses" on public.businesses for select to anon, authenticated using (publicar and verificacao='verificado');
-- Sem políticas de insert/update/delete para clientes. Gestão via painel SQL autorizado.
