begin;
create table review.work (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('acesso','interacao','agenda','contato','pedido','duplicado','rejeicao','foto')),
 candidate uuid references review.candidates(ticket),
 listing text references directory.listings(id),
 owner_id uuid not null default auth.uid(),
 at_time timestamptz not null default now(),
 state text not null default 'ativo',
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=16000),
 updated timestamptz not null default clock_timestamp()
);
alter table review.work enable row level security;
revoke all on review.work from public,anon,authenticated;
create index work_candidate on review.work(candidate,kind,at_time desc);
create index work_date on review.work(kind,state,at_time);
create index work_listing on review.work(listing);
create trigger audit_work after insert or update or delete on review.work for each row execute function review.audit();

create or replace function review.has_access(admin_only boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from review.roles r join auth.users u on u.id=r.user_id
 where u.id=auth.uid() and (u.banned_until is null or u.banned_until<=now()) and u.deleted_at is null
 and (r.role_name='admin' or (not admin_only and r.role_name='reviewer')))
$$;
create or replace function public.my_role() returns text language sql stable security definer set search_path='' as $$
 select case when review.has_access(true) then 'admin' when review.has_access() then 'reviewer' else 'member' end
$$;

create function review.lock_admin() returns void language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(91387012);
 if not review.has_access(true) then raise insufficient_privilege; end if;
end $$;
revoke all on function review.lock_admin() from public,anon,authenticated;

create function public.manage_accounts(action_name text default 'listar', target uuid default null, reason text default '', page_no int default 1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior text;
begin
 perform review.lock_admin();
 if action_name='listar' then
  return (select jsonb_build_object('total',(select count(*) from auth.users where deleted_at is null),'rows',coalesce(jsonb_agg(t),'[]')) from (
   select u.id,u.email,u.last_sign_in_at as acesso,coalesce(r.role_name,'member') as papel,
    coalesce(u.banned_until>now(),false) as bloqueado,u.id=auth.uid() as propria,
    coalesce(u.email ~ '^(admin|reviewer|member)-fixture-[0-9a-f-]{36}@example[.]com$',false) as indicio,
    (select count(*) from auth.sessions where user_id=u.id) as sessoes
   from auth.users u left join review.roles r on u.id=r.user_id where u.deleted_at is null order by u.email,u.id
   limit 25 offset (greatest(1,least(page_no,100000))-1)*25) t);
 end if;
 if target is null or target=auth.uid() or coalesce(length(btrim(reason)),0) not between 3 and 500
 or not exists(select from auth.users where id=target and deleted_at is null)
 then raise exception 'Escolha outra conta e justifique a alteração'; end if;
 select role_name into prior from review.roles where user_id=target;
 if prior='admin' and not exists(select from review.roles r join auth.users u on u.id=r.user_id
  where r.role_name='admin' and u.id<>target and u.deleted_at is null and coalesce(u.banned_until<=now(),true))
 then raise exception 'Mantenha um administrador ativo'; end if;
 if action_name='Revogar papel' then
  delete from review.roles where user_id=target;
  if not found then raise exception 'Papel já revogado'; end if;
 elsif action_name in ('Desativar','Reativar') then
  update auth.users set banned_until=case when action_name='Desativar' then now()+interval '100 years' else null end
   where id=target and coalesce(banned_until>now(),false)=(action_name='Reativar');
  if not found then raise exception 'Atualize a lista'; end if;
 elsif action_name is distinct from 'Encerrar sessões' then raise exception 'Ação inválida'; end if;
 delete from auth.sessions where user_id=target;
 insert into review.work(kind,data) values('acesso',jsonb_build_object('conta',target,'papel',prior,'acao',action_name,'motivo',reason));
 return '{"ok":true}';
end $$;
revoke all on function public.manage_accounts(text,uuid,text,int) from public,anon;
grant execute on function public.manage_accounts(text,uuid,text,int) to authenticated;

-- Regras contínuas, inclusive para decisões de conflito e alterações em lote.
create function review.check_visibility() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='listings' then
  if new.publicar and exists(select from review.population c where c.listing_id=new.id and
   (c.state<>'aprovado' or (c.base='real' and c.followup->>'etapa' is distinct from 'Verificado')
   or exists(select from review.duplicates d where not d.resolved and c.source_id in (d.incoming_id,d.existing_id))))
  then raise exception 'Confira aprovação, verificação e conflitos'; end if;
 elsif tg_table_name='duplicates' then
  if not new.resolved then
   update directory.listings set publicar=false,verificacao='pendente' where publicar and id in
    (select listing_id from review.candidates where source_id in (new.incoming_id,new.existing_id));
  end if;
 elsif tg_table_name='categories' then
  update directory.listings set publicar=false,verificacao='pendente' where publicar and category_id=new.id;
 elsif new.listing_id is not null and (new.followup->>'etapa' is distinct from 'Verificado'
  or new.classification is distinct from old.classification or new.state<>'aprovado') then
  update directory.listings set publicar=false,verificacao='pendente' where id=new.listing_id and publicar;
 end if;
 return new;
end $$;
revoke all on function review.check_visibility() from public,anon,authenticated;
create trigger visibility before insert or update on directory.listings for each row execute function review.check_visibility();
create trigger visibility after insert or update on review.duplicates for each row execute function review.check_visibility();
create trigger visibility after update of followup,state,classification on review.candidates for each row execute function review.check_visibility();
create trigger visibility after update of nome,parent_id on directory.categories for each row execute function review.check_visibility();
notify pgrst,'reload schema';
commit;
