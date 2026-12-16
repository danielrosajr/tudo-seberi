begin;
create or replace function public.app_contract() returns text language sql stable set search_path='' as $$ select '20261216000100'::text $$;

-- Alterável apenas pelo operador do banco. Nenhum papel da API recebe acesso.
create table review.security_settings(
 singleton boolean primary key default true check(singleton),
 require_mfa boolean not null default false
);
insert into review.security_settings default values;
alter table review.security_settings enable row level security;
revoke all on review.security_settings from public,anon,authenticated;

create function review.session_level() returns text language plpgsql stable security definer set search_path='' as $$
declare
 claims jsonb:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
 actor uuid:=auth.uid();
 enrolled boolean;
 elevated boolean;
begin
 if not exists(select from review.roles r join auth.users u on u.id=r.user_id
 where u.id=actor and (u.banned_until is null or u.banned_until<=now()) and u.deleted_at is null
 and r.role_name in ('admin','reviewer')) then return 'member'; end if;
 -- Apenas conexão SQL de manutenção, nunca PostgREST. Não há opção de bypass no JWT.
 if claims is null and session_user in ('postgres','supabase_admin') and inet_client_addr() is null then
  return 'operator';
 end if;
 select claims->>'aal'='aal2' and s.aal::text='aal2' and exists(
   select from auth.mfa_factors f where f.user_id=actor and f.id=s.factor_id and f.status='verified' and f.factor_type='totp')
 into elevated from auth.sessions s where s.user_id=actor and s.id::text=claims->>'session_id'
 and (s.not_after is null or s.not_after>now());
 if not found then return 'member';end if;
 if elevated then return 'aal2'; end if;
 select exists(select from auth.mfa_factors where user_id=actor and status='verified') into enrolled;
 if enrolled then return 'challenge'; end if;
 if coalesce((select require_mfa from review.security_settings),true) then return 'enroll';end if;
 return 'aal1';
end $$;
revoke all on function review.session_level() from public,anon,authenticated;

create or replace function review.has_access(admin_only boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select review.session_level() in ('operator','aal1','aal2')
 and exists(select from review.roles where user_id=auth.uid() and
 (role_name='admin' or (not admin_only and role_name='reviewer')))
$$;
create or replace function public.my_role() returns text language plpgsql stable security definer set search_path='' as $$
declare level_name text:=review.session_level();
begin
 if level_name in ('member','challenge','enroll') then return level_name; end if;
 return (select role_name from review.roles where user_id=auth.uid());
end $$;

-- Só confirmar após cadastrar e testar pelo menos dois administradores.
create function review.enforce_mfa(confirmation text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if current_user<>'postgres' or confirmation is distinct from 'EXIGIR MFA NESTA INSTANCIA'
 or (select count(distinct r.user_id) from review.roles r join auth.mfa_factors f on r.user_id=f.user_id
 join auth.users u on u.id=r.user_id where r.role_name='admin' and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now()) and f.factor_type='totp' and f.status='verified')<2
 then raise insufficient_privilege;end if;
 update review.security_settings set require_mfa=true;
end $$;
revoke all on function review.enforce_mfa(text) from public,anon,authenticated;

-- Expurgo independente de acesso ao painel.
create function review.purge_diagnostics() returns void language sql security invoker set search_path='' as $$
 delete from review.diagnostics where happened<now()-interval '7 days'
 or id in(select id from review.diagnostics order by happened desc,id offset 100)
$$;
revoke all on function review.purge_diagnostics() from public,anon,authenticated;
create or replace function public.photo_access(ficha text,reserve boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare key_id uuid;
begin
 perform review.lock_admin();
 if not exists(select from directory.listings where id=ficha and not archived) then raise exception 'Ficha indisponível';end if;
 if reserve then insert into review.work(kind,listing,state,data) values('foto',ficha,'reserva','{}') returning id into key_id;end if;
 return jsonb_build_object('actor',auth.uid(),'asset',key_id,
 'session_id',current_setting('request.jwt.claims',true)::jsonb->>'session_id',
 'aal',current_setting('request.jwt.claims',true)::jsonb->>'aal');
end $$;

notify pgrst,'reload schema';
commit;
