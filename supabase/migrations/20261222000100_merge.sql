begin;
-- 7.7. A origem é imutável. A seleção é privada e pertence à revisão do par.
alter table review.candidates add column aliases text[] not null default '{}';
alter table review.candidates add column alias_version bigint not null default 0;
create table review.merges (
 id uuid primary key default gen_random_uuid(), pair uuid not null references review.duplicates(ticket),
 main uuid not null references review.candidates(ticket), secondary uuid not null references review.candidates(ticket),
 actor uuid not null default auth.uid(), created timestamptz not null default clock_timestamp(),
 original jsonb not null, selected jsonb not null, reason text not null, applied text,
 undone timestamptz, undo_actor uuid, undo_reason text, check(main<>secondary)
);
create unique index merge_active on review.merges(secondary) where undone is null;
alter table review.merges enable row level security;
revoke all on review.merges from public,anon,authenticated;
create trigger merge_log after insert or update on review.merges for each row execute function review.audit();

create function review.require_session() returns void language plpgsql set search_path='' as $$
begin
 if not review.has_access(true) or review.session_level()='operator' then raise insufficient_privilege; end if;
end $$;

-- Apenas chaves conhecidas chegam à interface. Nunca enviar conteúdo de registros como erro.
create function review.invalid(field_name text, rule_name text) returns void language plpgsql set search_path='' as $$
begin
 raise sqlstate '22023' using message='TS-FORM-001',
  detail=jsonb_build_object('field',field_name,'rule',rule_name)::text;
end $$;

create function review.alias_list(raw text) returns text[] language plpgsql immutable set search_path='' as $$
declare names text[];
begin
 select coalesce(array_agg(btrim(v) order by i),'{}') into names
 from unnest(string_to_array(raw,E'\n')) with ordinality n(v,i) where btrim(v)<>'';
 if cardinality(names)>12 or exists(select from unnest(names) v where length(v) not between 2 and 100
  or v ~* '[<>@|[:cntrl:]]|https?:|www[.]|([0-9][ .()/-]*){8}' group by v)
  or (select count(distinct review.fold(v)) from unnest(names) v)<>cardinality(names)
 then perform review.invalid('alias','names'); end if;
 return names;
end $$;

create or replace function review.check_fields(e jsonb) returns void language plpgsql set search_path='' as $$
declare phone text;
begin
 if coalesce(e->>'uf','') !~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$'
 then perform review.invalid('uf','uf'); end if;
 if length(review.fold(e->>'municipio')) not between 2 and 100 then perform review.invalid('municipio','city'); end if;
 if length(btrim(e->>'nome')) not between 2 and 150 then perform review.invalid('nome','name'); end if;
 if length(e->>'descricao')>1000 then perform review.invalid('descricao','description'); end if;
 if length(e->>'endereco')>250 then perform review.invalid('endereco','address'); end if;
 if length(e->>'palavras_chave')>500 then perform review.invalid('palavras_chave','keywords'); end if;
 if coalesce(e->>'cep','') !~ '^([0-9]{8})?$' then perform review.invalid('cep','zip'); end if;
 if length(e->>'email')>254 or coalesce(e->>'email','') !~ '^([^[:space:]@]+@[^[:space:]@.]+([.][^[:space:]@.]+)+)?$'
 then perform review.invalid('email','email'); end if;
 foreach phone in array array[e->>'telefone',e->>'whatsapp'] loop
 if phone<>'' and phone !~ '^(55)?(1[1-9]|2[12478]|3[1-578]|4[1-69]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])([2-5][0-9]{7}|9[0-9]{8})$'
 then perform review.invalid(case when phone=e->>'telefone' then 'telefone' else 'whatsapp' end,'phone'); end if;
 end loop;
 if length(e->>'site')>500 or coalesce(e->>'site','') !~ '^($|https://([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}([/?#][^[:space:]\\]*)?)$'
 or e->>'site' ~ '%(?![a-fA-F0-9]{2})' then perform review.invalid('site','site'); end if;
end $$;

-- Compatibilidade com cadastro-1, inclusive o nome alternativo singular anterior.
alter function public.assistant_write(uuid,text,jsonb,text) rename to identity_v76;
alter function public.identity_v76(uuid,text,jsonb,text) set schema review;
revoke all on function review.identity_v76(uuid,text,jsonb,text) from public,anon,authenticated;
create function public.assistant_write(person uuid,seen text,changes jsonb,contract text) returns text
language plpgsql security definer set search_path='' as $$
declare names text[]; result text; tax text:=nullif(changes->>'cnpj',''); c review.candidates;
begin
 perform review.lock_admin(); perform review.require_session();
 if contract is distinct from 'cadastro-1' then raise sqlstate 'TS602'; end if;
 if changes ? 'alias' and not changes ?| array['other','listing'] then
  if jsonb_typeof(changes->'alias')<>'string' or octet_length(changes::text)>7000 then perform review.invalid('alias','names'); end if;
  names:=review.alias_list(changes->>'alias');
  select * into strict c from review.candidates where ticket=person;
  if not exists(select from review.candidates where ticket=person and xmin::text=seen) then raise sqlstate '40001'; end if;
  if tax is distinct from c.cnpj then
   if tax is null or review.valid_cnpj(tax) is not true then perform review.invalid('cnpj','digits'); end if;
   if exists(select from review.candidates where cnpj=tax) then perform review.invalid('cnpj','taken'); end if;
   if c.state<>'pendente' or c.listing_id is not null or exists(select from review.duplicates where c.source_id in(incoming_id,existing_id))
    then perform review.invalid('cnpj','bound'); end if;
  end if;
  if length(btrim(changes->>'source')) not between 3 and 300 then perform review.invalid('source','source'); end if;
  if length(btrim(changes->>'reason')) not between 3 and 300 then perform review.invalid('reason','reason'); end if;
  changes:=changes||jsonb_build_object('alias',coalesce(names[1],''));
 end if;
 result:=review.identity_v76(person,seen,changes,contract);
 if names is not null then update review.candidates set aliases=names,alias_version=alias_version+1 where ticket=person and aliases<>names; end if;
 return result;
end $$;

create function review.names(person uuid) returns text[] language sql stable set search_path='' as $$
 select case when cardinality(aliases)>0 then aliases else array_remove(array[nullif(manual_identity->>'alias','')],null) end
 from review.candidates where ticket=person
$$;

-- O índice privado também reconhece nomes anteriores sem expor o histórico ao catálogo.
create function review.search_names(person uuid) returns text[] language sql stable set search_path='' as $$
 select review.names(person)||array(
  select n from review.merges m cross join lateral unnest(array[
    original->'secondary'->>'name',original->'secondary'->>'fantasy',original->'secondary'->'values'->>'nome',
    original->'main'->'values'->>'nome']||review.names(m.secondary)) n
   where m.main=person and m.undone is null and n is not null)
$$;
revoke all on function review.search_names(uuid) from public,anon,authenticated;
-- Estender os filtros existentes antes de paginar. Abortar se o contrato anterior mudou.
do $patch$
declare def text; old text;
begin
 def:=pg_get_functiondef('public.panel_list(text,jsonb,integer)'::regprocedure);
 old:=$s$and (q='' or strpos(review.fold(concat_ws(' ',c.payload->>'nome'$s$;
 if strpos(def,old)=0 then raise exception 'Contrato da fila incompatível'; end if;
 def:=replace(def,$s$and (is_admin or (c.base$s$,$s$and (q='' or filters->>'duplicado'='sim' or not exists(
   select from review.merges m where m.secondary=c.ticket and m.undone is null))
   and (is_admin or (c.base$s$);
 execute replace(def,old,$s$and (q='' or (is_admin and exists(select from unnest(review.search_names(c.ticket)) alias_name
 where strpos(review.fold(alias_name),review.fold(q))>0)) or strpos(review.fold(concat_ws(' ',c.payload->>'nome'$s$);
 def:=pg_get_functiondef('public.assistant_read(uuid,integer)'::regprocedure);
 execute replace(replace(def,$s$'contract','cadastro-1'$s$,$s$'contract','cadastro-1','aliases',review.names(person),'merge_version',1$s$),
  $s$x.manual_identity->>'alias' alias$s$,$s$review.names(c.ticket) aliases,x.manual_identity->>'alias' alias$s$);
 def:=pg_get_functiondef('public.quality_page(jsonb,integer)'::regprocedure);
 execute replace(def,$s$or strpos(review.fold(c.payload->>'nome'),review.fold(filters->>'q'))>0$s$,
 $s$or exists(select from unnest(review.search_names(c.ticket)) v where strpos(review.fold(v),review.fold(filters->>'q'))>0)
 or strpos(review.fold(c.payload->>'nome'),review.fold(filters->>'q'))>0$s$);
end $patch$;

-- A revisão antiga permanece válida se não houver nomes alternativos.
create or replace view review.editorial_cards as
select l.id, c.ticket, coalesce(c.state,'aprovado') state, coalesce(c.conflict,false) conflict,
 coalesce(c.redundant,false) redundant, l.archived, l.publicar dynamic_visible,
 l.nome, k.nome categoria, m.nome municipio, m.uf, l.descricao, l.telefone, l.whatsapp,
 p.details->'horarios' horarios,p.details->>'instagram' instagram,p.details->>'facebook' facebook,
 p.photos->>'capa' cover,o.produtos,o.servicos,
 encode(sha256(convert_to(jsonb_build_array(l, m.nome, m.uf, k.nome, p.details,p.photos,o,
 c.ticket,c.state,c.conflict,c.redundant,l.xmin::text,p.xmin::text)::text ||
 case when n.alias_version>0 or cardinality(n.aliases)>0 then ':'||n.alias_version||':'||md5(to_jsonb(n.aliases)::text) else '' end,'UTF8')),'hex') revision,
 coalesce(n.aliases,'{}') palavras_chave
from directory.listings l
join directory.categories k on l.category_id=k.id join directory.cities m on m.id=l.city_id
left join review.screen c on c.listing_id=l.id
left join review.candidates n on n.ticket=c.ticket
left join directory.presentation p on p.listing_id=l.id
cross join lateral (
 select coalesce(jsonb_agg(nome order by nome) filter(where kind='produto'),'[]') produtos,
 coalesce(jsonb_agg(nome order by nome) filter(where kind='servico'),'[]') servicos
 from directory.offers where listing_id=l.id
) o;
do $patch$
declare def text:=pg_get_functiondef('public.editorial_decide(text,text,text,bigint,uuid,jsonb,text,text)'::regprocedure);
begin
 execute replace(def,'"instagram","facebook"]','"instagram","facebook","palavras_chave"]');
end $patch$;

-- Captura por origem. Os dados de trabalho nunca são copiados para a ficha.
create function review.merge_side(person uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',c.ticket,'source',c.payload->>'origem','name',c.payload->>'nome',
  'state',c.state,'note',c.note,'raw_aliases',c.aliases,'listing',c.listing_id,'public',l.publicar,'archived',l.archived,
  'city',c.payload->>'municipio','uf',c.payload->>'uf','official',c.payload->>'razao_social',
  'fantasy',c.payload->>'nome_fantasia','manual',c.manual_identity,'followup',c.followup,
  'values',jsonb_build_object('cnpj',c.cnpj,'nome',coalesce(l.nome,nullif(c.payload->>'nome_fantasia',''),c.payload->>'nome'),
    'aliases',review.names(c.ticket),'razao',coalesce(nullif(c.manual_identity->>'razao',''),c.payload->>'razao_social'),
    'categoria',coalesce(k.nome,c.classification,c.payload->>'categoria'),'endereco',coalesce(l.endereco,c.payload->>'endereco'),
    'telefone',l.telefone,'whatsapp',l.whatsapp,'site',l.site,'descricao',l.descricao,
    'instagram',p.details->>'instagram','facebook',p.details->>'facebook','imagens',p.photos,
    'verificacao',c.followup,'produtos',o.products,'servicos',o.services,
    'contato',w.contacts,'interacao',w.interactions,'agenda',w.events,'pedido',w.requests),
  'version',jsonb_build_array(c.xmin::text,l.xmin::text,p.xmin::text,k.xmin::text,
    (select max(seq) from review.editorial_events where listing=l.id),
    (select jsonb_agg(x.xmin::text order by field) from review.field_checks x where candidate=person)),
  'work',w.records,'offers',o.items,'profile',to_jsonb(p),'card',to_jsonb(l))
 from review.candidates c left join directory.listings l on l.id=c.listing_id
 left join directory.categories k on k.id=l.category_id left join directory.presentation p on p.listing_id=l.id
 cross join lateral (select jsonb_agg(to_jsonb(f) order by f.id) items,
  jsonb_agg(f.nome order by f.id) filter(where kind='produto') products,
  jsonb_agg(f.nome order by f.id) filter(where kind='servico') services from directory.offers f where listing_id=l.id) o
 cross join lateral (select jsonb_agg(to_jsonb(t)||jsonb_build_object('autor',(select actor from review.history h
    where h.entity='review.work' and h.action='INSERT' and h.after_row->>'id'=t.id::text order by happened_at limit 1)) order by t.id) records,
  count(*) filter(where kind='contato') contacts,count(*) filter(where kind='interacao') interactions,
  count(*) filter(where kind='agenda') events,count(*) filter(where kind='pedido') requests
  from review.work t where (candidate=person or listing=l.id) and kind in ('contato','interacao','agenda','pedido','foto')) w
 where c.ticket=person
$$;

-- A ficha arquivada fica reservada à reversão. As vias antigas não podem
-- apagar o marcador nem recuperar isoladamente um secundário.
create function review.protect_merge() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='duplicates' then
  if exists(select from review.merges where pair=old.ticket and undone is null) then raise sqlstate 'TS603'; end if;
 elsif tg_table_name='listings' then
  if exists(select from review.merges where original->'secondary'->>'listing'=old.id and undone is null) then raise sqlstate 'TS603'; end if;
 elsif exists(select from review.merges where secondary=old.ticket and undone is null) then raise sqlstate 'TS603'; end if;
 return new;
end $$;
create trigger merged_pair before update on review.duplicates for each row execute function review.protect_merge();
create trigger merged_archive before update on directory.listings for each row when(old.archived and not new.archived) execute function review.protect_merge();
create trigger merged_person before update on review.candidates for each row when(old.state='rejeitado') execute function review.protect_merge();

create function review.pair_snapshot(a uuid,b uuid,paired uuid,archive text default null) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('main',review.merge_side(a),'secondary',review.merge_side(b),
 'pair',(select to_jsonb(d)||jsonb_build_object('version',xmin::text) from review.duplicates d where ticket=paired),
 'archive',(select jsonb_build_array(l.xmin::text,p.xmin::text,
   (select max(seq) from review.editorial_events where listing=archive),
   (select jsonb_agg(f.xmin::text order by id) from directory.offers f where listing_id=archive),
   (select jsonb_agg(w.xmin::text order by id) from review.work w where listing=archive))
   from directory.listings l left join directory.presentation p on p.listing_id=l.id where l.id=archive),
 'related',(select jsonb_agg(jsonb_build_array(d.ticket,d.xmin::text) order by d.ticket)
 from review.duplicates d join review.candidates c on c.source_id in(d.incoming_id,d.existing_id)
 where c.ticket in(a,b) and d.ticket<>paired))
$$;

create function review.apply_fields(a jsonb,b jsonb,picks text[]) returns void
language plpgsql set search_path='' as $$
declare dest text:=a->>'listing'; src text:=b->>'listing'; f text; v jsonb; original jsonb:=a->'profile'->'photos';
begin
 if dest is null then return; end if;
 update directory.listings set publicar=false,verificacao='pendente',
  nome=case when 'nome'=any(picks) then b->'values'->>'nome' else nome end,
  category_id=case when 'categoria'=any(picks) and src is not null then (b->'card'->>'category_id')::uuid else category_id end,
  endereco=case when 'endereco'=any(picks) then b->'values'->>'endereco' else endereco end,
  telefone=case when 'telefone'=any(picks) then b->'values'->>'telefone' else telefone end,
  whatsapp=case when 'whatsapp'=any(picks) then b->'values'->>'whatsapp' else whatsapp end,
  site=case when 'site'=any(picks) then b->'values'->>'site' else site end,
  descricao=case when 'descricao'=any(picks) then b->'values'->>'descricao' else descricao end
 where id=dest;
 if src is null then return; end if;
 insert into directory.offers(listing_id,kind,nome,descricao)
 select dest,kind,nome,descricao from directory.offers where listing_id=src and
  (case kind when 'produto' then 'produtos' else 'servicos' end)=any(picks)
 on conflict do nothing;
 if picks && array['instagram','facebook','imagens'] then
  insert into directory.presentation(listing_id) values(dest) on conflict do nothing;
  foreach f in array array['instagram','facebook'] loop
   if f=any(picks) then
    v:=b->'values'->f;
    update directory.presentation set details=details||jsonb_build_object(f,v) where listing_id=dest;
   end if;
  end loop;
  if 'imagens'=any(picks) then
   -- Trocar os conjuntos sem duplicar os objetos nem acionar a remoção de mídia.
   update directory.presentation set photos=case when listing_id=dest then b->'values'->'imagens' else coalesce(original,'{}') end
    where listing_id in(dest,src);
   update review.work set listing=case when listing=src then dest else src end
    where kind='foto' and state='ativo' and listing in(src,dest);
  end if;
 end if;
end $$;

create function review.undo_fields(a jsonb,b jsonb,picks text[]) returns void
language plpgsql set search_path='' as $$
declare dest text:=a->>'listing'; src text:=b->>'listing'; l directory.listings;
begin
 if dest is null then return; end if;
 l:=jsonb_populate_record(null::directory.listings,a->'card');
 update directory.listings set nome=l.nome,category_id=l.category_id,endereco=l.endereco,telefone=l.telefone,
  whatsapp=l.whatsapp,site=l.site,descricao=l.descricao,publicar=false,verificacao='pendente' where id=dest;
 if src is null then return; end if;
 delete from directory.offers where listing_id=dest and not exists(
  select from jsonb_array_elements(nullif(a->'offers','null')) item where item->>'id'=id::text);
 if 'imagens'=any(picks) then
  update directory.presentation set photos=b->'values'->'imagens' where listing_id=src;
  update review.work set listing=case when listing=src then dest else src end
   where kind='foto' and state='ativo' and listing in(src,dest);
 end if;
 if picks && array['instagram','facebook','imagens'] then
  if a->'profile'='null' then delete from directory.presentation where listing_id=dest;
  else update directory.presentation set details=a->'profile'->'details',photos=a->'profile'->'photos' where listing_id=dest; end if;
 end if;
 update directory.listings set archived=false,publicar=false,verificacao='pendente' where id=src;
end $$;

create function public.merge_pair(pair_id uuid, principal uuid default null, picks text[] default '{}',
 note_text text default '', confirmation text default null, mode text default 'read', version_name text default 'merge-1')
returns jsonb language plpgsql security definer set search_path='' as $$
declare d review.duplicates; a uuid; b uuid; side_a jsonb; side_b jsonb; snap jsonb; m review.merges;
 main_id uuid; second_id uuid; proof text; blocked text; selected_names text[]; key_name text; chosen jsonb:='{}';
begin
 perform review.lock_admin(); perform review.require_session();
 if version_name is distinct from 'merge-1' then raise sqlstate 'TS602'; end if;
 select * into d from review.duplicates where ticket=pair_id for update;
 if not found or d.reason<>'nome' then perform review.invalid('pair','pair'); end if;
 select ticket into a from review.candidates where source_id=d.incoming_id;
 select ticket into b from review.candidates where source_id=d.existing_id;
 if a is null or b is null or a=b then perform review.invalid('pair','pair'); end if;
 perform 1 from review.candidates where ticket in(a,b) order by ticket for update;
 select * into m from review.merges where pair=pair_id and undone is null;
 if mode='read' then
  return jsonb_build_object('a',review.merge_side(a),'b',review.merge_side(b),'active',m.id,
    'original',m.original-'pair'-'related','selected',m.selected,'main',m.main,'reason',m.reason,'at',m.created,'actor',m.actor);
 end if;
 if mode is null or mode not in ('merge','undo') or (mode='undo')<>(m.id is not null) or d.resolved<>(mode='undo') then raise sqlstate '40001'; end if;
 if coalesce(length(btrim(note_text)),0) not between 12 and 500 then perform review.invalid('reason','proof'); end if;
 if mode='merge' then
  if principal is null or principal not in (a,b) then perform review.invalid('principal','principal'); end if;
  main_id:=principal; second_id:=case when principal=a then b else a end;
 else
  main_id:=m.main; second_id:=m.secondary;
  picks:=array(select jsonb_array_elements_text(m.selected->'picks'));
 end if;
 snap:=review.pair_snapshot(main_id,second_id,pair_id,m.original->'secondary'->>'listing');
 side_a:=snap->'main'; side_b:=snap->'secondary';
 if mode='merge' then
  if picks is null or coalesce(array_ndims(picks),1)<>1 or cardinality(picks)>20 or not picks <@ array['nome','aliases','razao','categoria','endereco','telefone','whatsapp','site',
    'descricao','instagram','facebook','imagens','produtos','servicos','verificacao','agenda','contato','interacao','pedido']
   then perform review.invalid('pair','field'); end if;
  foreach key_name in array picks loop
   if coalesce(side_b->'values'->>key_name,'') in ('','[]','{}') then perform review.invalid('pair','field'); end if;
   chosen:=chosen||jsonb_build_object(key_name,side_b->'values'->key_name);
  end loop;
  selected_names:=review.alias_list(array_to_string(review.names(main_id),E'\n'));
  if 'aliases'=any(picks) then
   selected_names:=review.alias_list(array_to_string(array(select distinct on(review.fold(x)) x
    from unnest(selected_names||review.names(second_id)) x order by review.fold(x),x),E'\n'));
  end if;
  blocked:=case
   when not exists(select from review.population x join review.population y on x.base=y.base
    where x.ticket=a and y.ticket=b and x.payload->>'uf'=y.payload->>'uf' and review.fold(x.payload->>'municipio')=review.fold(y.payload->>'municipio')) then 'city'
   when side_b->'values'->>'cnpj' is not null then case when side_a->'values'->>'cnpj' is null then 'owner' else 'branches' end
   when side_a->>'state'='rejeitado' or side_b->>'state'='rejeitado' then 'rejected'
   when side_a->>'public'='true' or side_b->>'public'='true' then 'published'
   when side_a->>'archived'='true' or side_b->>'archived'='true' then 'archive'
   when side_a->>'listing' is null and side_b->>'listing' is not null then 'draft'
   when exists(select from review.work where kind='duplicado' and state='ativo' and
    (candidate in(a,b) or data->>'principal' in(a::text,b::text))) then 'chain'
   when exists(select from review.duplicates x where not resolved and x.ticket<>pair_id and
    (x.incoming_id in(d.incoming_id,d.existing_id) or x.existing_id in(d.incoming_id,d.existing_id))) then 'other'
   end;
 else
  if m.applied is distinct from md5(snap::text) then blocked:='changed'; end if;
 end if;
 proof:=encode(sha256(convert_to(jsonb_build_array(auth.uid(),mode,snap,picks,note_text,blocked,m.id)::text,'UTF8')),'hex');
 if confirmation is null then return jsonb_build_object('token',proof,'blocked',blocked,'main',main_id,'secondary',second_id,
  'chosen',chosen,'snapshot',snap-'pair'-'related'); end if;
 if confirmation<>proof or blocked is not null then raise sqlstate '40001'; end if;
 if mode='merge' then
  perform review.apply_fields(side_a,side_b,picks);
  update directory.listings set archived=true,publicar=false,verificacao='pendente' where id=side_b->>'listing';
  update review.work set candidate=main_id,updated=clock_timestamp() where candidate=second_id and kind in('contato','agenda','interacao');
  update review.candidates set aliases=selected_names,alias_version=alias_version+1,
    manual_identity=case when 'razao'=any(picks) then coalesce(manual_identity,'{}')||jsonb_build_object('razao',chosen->>'razao',
       'source',side_b->>'source','actor',auth.uid(),'reason',note_text,'at',clock_timestamp()) else manual_identity end
    where ticket=main_id;
  update review.candidates set state='rejeitado',listing_id=null,note='Mesclagem assistida · '||note_text where ticket=second_id;
  insert into review.work(kind,candidate,data) values('duplicado',second_id,jsonb_build_object('par',pair_id,
    'principal',main_id,'origem',side_b->>'source','motivo',note_text,'referencias',jsonb_build_object('nome',side_b->>'name')));
  update review.duplicates set resolved=true,resolution='mesmo',investigating=false,investigator=auth.uid(),analyzed_at=now(),note=note_text where ticket=pair_id;
  insert into review.merges(pair,main,secondary,original,selected,reason,applied) values(pair_id,main_id,second_id,snap,
   jsonb_build_object('picks',picks,'values',chosen),note_text,md5(review.pair_snapshot(main_id,second_id,pair_id,side_b->>'listing')::text));
 else
  update review.merges set undone=clock_timestamp(),undo_actor=auth.uid(),undo_reason=note_text where id=m.id;
  side_a:=m.original->'main'; side_b:=m.original->'secondary';
  perform review.undo_fields(side_a,side_b,picks);
  update review.work set candidate=second_id,updated=clock_timestamp() where kind in('contato','agenda','interacao') and candidate=main_id
   and exists(select from jsonb_array_elements(nullif(side_b->'work','null')) w where w->>'id'=id::text);
  update review.work set state='reaberto',updated=clock_timestamp() where kind='duplicado' and state='ativo' and data->>'par'=pair_id::text;
  update review.candidates set state=side_b->>'state',listing_id=side_b->>'listing',note=side_b->>'note' where ticket=second_id;
  update review.candidates set alias_version=alias_version+1,aliases=array(select jsonb_array_elements_text(side_a->'raw_aliases')),
   manual_identity=nullif(side_a->'manual','null') where ticket=main_id;
  update review.duplicates set resolved=false,resolution=null,investigating=(m.original->'pair'->>'investigating')::boolean,
   investigator=auth.uid(),analyzed_at=now(),note=note_text where ticket=pair_id;
 end if;
 return jsonb_build_object('main',main_id,'secondary',second_id,'done',mode);
end $$;
create function public.merge_history(person uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform review.require_session();
 return (select coalesce(jsonb_agg(jsonb_build_object('pair',pair,'main',main,'secondary',secondary,'created',created,
 'actor',actor,'undone',undone,'reason',reason,'undo_reason',undo_reason,'selected',selected,
 'source',original->'secondary'->>'source','name',original->'secondary'->>'name',
 'work',original->'secondary'->'work','followup',original->'secondary'->'followup') order by created desc),'[]')
 from review.merges where main=person or secondary=person);
end $$;
revoke all on function review.require_session(),review.invalid(text,text),review.alias_list(text),review.names(uuid),
 review.merge_side(uuid),review.protect_merge(),review.pair_snapshot(uuid,uuid,uuid,text),
 review.apply_fields(jsonb,jsonb,text[]),review.undo_fields(jsonb,jsonb,text[]) from public,anon,authenticated;
revoke all on function public.merge_pair(uuid,uuid,text[],text,text,text,text),public.merge_history(uuid),
 public.assistant_write(uuid,text,jsonb,text) from public,anon;
grant execute on function public.merge_pair(uuid,uuid,text[],text,text,text,text),public.merge_history(uuid),
 public.assistant_write(uuid,text,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
