begin;
create function public.app_contract() returns text language sql stable set search_path='' as $$ select '20261215000700'::text $$;
grant execute on function public.app_contract() to anon,authenticated;

create table review.receipts(
 token text primary key, actor uuid not null default auth.uid(), at_time timestamptz not null default now(),
 operation text not null, criteria jsonb not null, result jsonb not null
);
alter table review.receipts enable row level security;
revoke all on review.receipts from public,anon,authenticated;
create trigger receipt_audit after insert on review.receipts for each row execute function review.audit();
create index past_rejections on review.history((after_row->>'source_id')) where entity='review.candidates' and after_row->>'state'='rejeitado';
create index active_links on review.work(candidate,kind) where state='ativo';

create view review.screen as
select c.*, c.xmin::text revision,c.payload->>'prioridade' priority,coalesce(c.classification,c.payload->>'categoria') area,
 nullif(btrim(c.payload->>'nome_fantasia'),'') brand,
 exists(select from review.duplicates d where not d.resolved and (d.existing_id=c.source_id or d.incoming_id=c.source_id)) conflict,
 exists(select from review.history h where h.entity='review.candidates' and h.after_row->>'source_id'=c.source_id and h.after_row->>'state'='rejeitado') rejected,
 exists(select from review.work w where w.candidate=c.ticket and w.state='ativo' and w.kind='duplicado') redundant,
 exists(select from review.work w where w.candidate=c.ticket and w.state='ativo' and w.kind='contato') contact
from review.candidates c join review.batches b on b.id=c.batch_id where b.kind='real';
revoke all on review.screen from public,anon,authenticated;

-- Nunca usar razão social como nome público. Não criar categorias ou cidades ambíguas.
create function review.draft(person uuid) returns text language plpgsql set search_path='' as $$
declare r review.screen; city uuid; category uuid; key_id text:='local-'||gen_random_uuid();
begin
 select * into strict r from review.screen where ticket=person;
 if r.state<>'aprovado' or r.listing_id is not null or r.conflict or r.redundant then raise sqlstate 'TS601';end if;
 if r.brand is null or length(r.brand) not between 2 and 150 or nullif(btrim(r.area),'') is null then return null;end if;
 perform review.check_fields(jsonb_build_object('nome',r.brand,'municipio',r.payload->>'municipio','uf',r.payload->>'uf'));
 select id into city from directory.cities where uf=r.payload->>'uf' and review.fold(nome)=review.fold(r.payload->>'municipio') order by id limit 1;
 if city is null then insert into directory.cities(nome,uf) values(r.payload->>'municipio',r.payload->>'uf') returning id into city;end if;
 select id into category from directory.categories where parent_id is null and review.fold(nome)=review.fold(r.area) order by id limit 1;
 if category is null then insert into directory.categories(nome) values(r.area) returning id into category;end if;
 insert into directory.listings(id,city_id,category_id,nome) values(key_id,city,category,r.brand);
 update review.candidates set listing_id=key_id where ticket=person and listing_id is null;
 if not found then raise sqlstate 'TS601';end if;
 return key_id;
end $$;
revoke all on function review.draft(uuid) from public,anon,authenticated;

create function public.smart_batch(criteria jsonb default '{}', omitted uuid[] default '{}', page_no int default 1, confirmation text default null, only_marked boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare info jsonb; digest text; selected uuid[]; rec record; made int:=0; result jsonb; done int:=0;
 drafts boolean:=coalesce((criteria->>'drafts')::boolean,false); only_drafts boolean:=coalesce((criteria->>'approved')::boolean,false);
begin
 perform review.lock_admin();
 if only_marked is null or criteria is null or jsonb_typeof(criteria)<>'object' or octet_length(criteria::text)>2048 or
 criteria-array['priority','city','area','sub','active','valid','brand','contact','drafts','approved','previous']<>'{}'
 or exists(select from jsonb_each(criteria) e where jsonb_typeof(e.value)<>case when e.key in ('priority','city','area','sub') then 'string' else 'boolean' end)
 or omitted is null or cardinality(omitted)>2500 or array_position(omitted,null) is not null or page_no not between 1 and 200 then raise sqlstate '22023';end if;
 if confirmation is not null then
  select t.result into result from review.receipts t where token=confirmation and actor=auth.uid() and operation='triagem';
  if found then return result||'{"repeated":true}';end if;
  lock table review.candidates,review.duplicates,review.work in share row exclusive mode;
 end if;
 with assessed as materialized (
 select s.ticket,s.revision,s.priority,s.area,s.conflict,s.rejected,s.payload->>'nome' nome,
 s.brand is not null and length(s.brand) between 2 and 150 and nullif(btrim(s.area),'') is not null possible,
 case when redundant then 'Duplicado vinculado' when conflict then 'Conflito aberto'
 when state='rejeitado' or (rejected and coalesce((criteria->>'previous')::boolean,true)) then 'Rejeição anterior'
 when state<>case when only_drafts then 'aprovado' else 'pendente' end or listing_id is not null then 'Outra situação ou já vinculado'
 when only_drafts and (brand is null or length(brand) not between 2 and 150 or nullif(btrim(area),'') is null) then 'Confirmar nome comercial ou categoria'
 when nullif(criteria->>'priority','') is not null and priority is distinct from criteria->>'priority' then 'Prioridade'
 when (criteria->>'active')::boolean and payload->>'situacao_cadastral' is distinct from '02' then 'Sem situação ativa na fonte'
 when (criteria->>'valid')::boolean and review.valid_cnpj(cnpj) is not true then 'Sem CNPJ válido'
 when (criteria->>'brand')::boolean and brand is null then 'Sem nome fantasia'
 when (criteria->>'contact')::boolean and not contact then 'Sem contato comercial registrado'
 when nullif(criteria->>'city','') is not null and review.fold(payload->>'municipio') is distinct from review.fold(criteria->>'city') then 'Município'
 when nullif(criteria->>'area','') is not null and review.fold(area) is distinct from review.fold(criteria->>'area') then 'Categoria'
 when nullif(criteria->>'sub','') is not null and review.fold(payload->>'subcategoria') is distinct from review.fold(criteria->>'sub') then 'Subcategoria'
 end reason from review.screen s),
 eligible as materialized (select *,((ticket=any(omitted))=only_marked) chosen from assessed where reason is null)
 select jsonb_build_object('total',count(*),'eligible',count(*) filter(where reason is null),
 'conflicts',count(*) filter(where conflict),'rejected',count(*) filter(where rejected),
 'excluded',(select jsonb_object_agg(reason,n) from (select reason,count(*) n from assessed where reason is not null group by reason) t),
 'areas',(select jsonb_object_agg(coalesce(area,'Sem categoria'),n) from (select area,count(*) n from eligible where chosen group by area) t),
 'priorities',(select jsonb_object_agg(coalesce(priority,'Sem prioridade'),n) from (select priority,count(*) n from eligible where chosen group by priority) t),
 'drafts',(select count(*) from eligible where chosen and possible and (drafts or only_drafts)),
 'rows',coalesce((select jsonb_agg(to_jsonb(t)-'revision') from (select * from eligible order by nome,ticket limit 25 offset (page_no-1)*25)t),'[]')),
 encode(sha256(convert_to(jsonb_build_array(auth.uid(),criteria,omitted,only_marked,jsonb_agg(a order by ticket))::text,'UTF8')),'hex'),
 (select array_agg(ticket order by ticket) from eligible where chosen)
 into info,digest,selected from assessed a;
 if confirmation is null then return info||jsonb_build_object('token',digest,'selected',coalesce(cardinality(selected),0));end if;
 if confirmation<>digest or selected is null or cardinality(selected)>2000 then raise sqlstate 'TS601';end if;
 for rec in select ticket,source_id from review.candidates where ticket=any(selected) order by ticket loop
  if not only_drafts then perform public.decide_candidate(rec.source_id,'aprovado');end if;
  if (only_drafts or drafts) and review.draft(rec.ticket) is not null then made:=made+1;end if;
  done:=done+1;
 end loop;
 result:=jsonb_build_object('done',done,'drafts',made,'approved',case when only_drafts then 0 else done end,'ids',selected);
 insert into review.receipts(token,operation,criteria,result) values(digest,'triagem',criteria,result);
 return result;
end $$;
revoke all on function public.smart_batch(jsonb,uuid[],int,text,boolean) from public,anon;
grant execute on function public.smart_batch(jsonb,uuid[],int,text,boolean) to authenticated;

create function review.strength(side jsonb) returns integer language sql immutable set search_path='' as $$
select (case when review.valid_cnpj(side->>'cnpj') then 5 else 0 end)+
(case when side->>'cadastro'='02' and nullif(side->>'razao','') is not null then 2 else 0 end)+
(case when side->>'verificacao'='Verificado' then 8 else 0 end)+
(case when side->>'ficha' is not null then 6 else 0 end)+
(case when nullif(side->>'fantasia','') is not null then 2 else 0 end)+
(case when nullif(side->>'cnae','') is not null then 1 else 0 end)+
(case when jsonb_array_length(side->'dependencias')>0 then 3 else 0 end)
$$;
revoke all on function review.strength(jsonb) from public,anon,authenticated;

create function public.pair_batch(omitted uuid[] default '{}',page_no int default 1,confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d record; s jsonb; a jsonb; b jsonb; keep jsonb; other_side jsonb; strong boolean;
 allowed boolean; label text; rows_out jsonb:='[]'; total int:=0; chosen int:=0; eligible int:=0;
 plans jsonb:='[]'; item jsonb; token_value text; result jsonb; refs text[]:=array['nome','fantasia','categoria','subcategoria','cnae'];
 why text:='Mesmo CNPJ completo válido, sem divergências ou vínculos impeditivos';
begin
 perform review.lock_admin();
 if omitted is null or cardinality(omitted)>2500 or array_position(omitted,null) is not null or page_no not between 1 and 200 then raise sqlstate '22023';end if;
 if confirmation is not null then
  select t.result into result from review.receipts t where token=confirmation and actor=auth.uid() and operation='pares';
  if found then return result||'{"repeated":true}';end if;
  lock table review.candidates,review.duplicates,review.work in share row exclusive mode;
 end if;
 for d in select x.ticket,x.analyzed_at,x.investigating from review.duplicates x join review.batches t on x.batch_id=t.id
  where t.kind='real' and not x.resolved order by x.ticket loop
  total:=total+1;
  s:=public.resolve_pair(d.ticket); a:=s->'a'; b:=s->'b';
  keep:=case when review.strength(a)>review.strength(b) then a when review.strength(b)>review.strength(a) then b end;
  other_side:=case when keep=a then b else a end;
  strong:=coalesce(review.valid_cnpj(a->>'cnpj') and a->>'cnpj'=b->>'cnpj',false);
  label:=case when a->>'ticket' is null or d.analyzed_at is not null or d.investigating or jsonb_array_length(s->'outros')>0
    or a->>'revisao'<>'pendente' or b->>'revisao'<>'pendente'
    or jsonb_array_length(a->'dependencias')+jsonb_array_length(b->'dependencias')>0 then 'Revisão manual'
   when nullif(a->>'cnpj','') is not null and nullif(b->>'cnpj','') is not null and a->>'cnpj'<>b->>'cnpj' then 'Provavelmente distintos'
   when strong and (select count(*) from review.screen v where v.ticket::text in (a->>'ticket',b->>'ticket') and v.cnpj=a->>'cnpj')=2
    and keep is not null and a->>'ticket'<>b->>'ticket' and a->>'unidade'=b->>'unidade'
    and a->>'cidade'=b->>'cidade' and review.fold(a->>'razao')=review.fold(b->>'razao')
    and not exists(select from review.screen v where v.ticket::text in (a->>'ticket',b->>'ticket') and (v.rejected or v.redundant)) then 'Evidência forte'
   when review.fold(a->>'nome')=review.fold(b->>'nome') and a->>'cidade'=b->>'cidade' and a->>'categoria'=b->>'categoria' then 'Provável'
   else 'Inconclusiva' end;
  allowed:=label='Evidência forte';
  if allowed then
   eligible:=eligible+1;
   if not d.ticket=any(omitted) then
    chosen:=chosen+1;
    item:=public.resolve_pair(d.ticket,'mesmo',(keep->>'ticket')::uuid,refs,why);
    if item->>'bloqueio' is not null then raise sqlstate 'TS603';end if;
    plans:=plans||jsonb_build_array(jsonb_build_object('pair',d.ticket,'keep',keep->>'ticket','token',item->>'token'));
   end if;
  end if;
  if total between 25*(page_no-1)+1 and 25*page_no then
   rows_out:=rows_out||jsonb_build_array(jsonb_build_object('ticket',d.ticket,'a',a,'b',b,'scoreA',review.strength(a),'scoreB',review.strength(b),
    'keep',keep->>'nome','secondary',other_side->>'nome','eligible',allowed,'label',label,'evidence',s->>'evidencia',
    'related',jsonb_array_length(s->'outros'),'previous',d.analyzed_at is not null,
    'root',left(a->>'cnpj',8)=left(b->>'cnpj',8) and coalesce(a->>'cnpj','')<>'','same',strong));
  end if;
 end loop;
 token_value:=encode(sha256(convert_to(jsonb_build_array(auth.uid(),'pares',plans,omitted)::text,'UTF8')),'hex');
 if confirmation is null then return jsonb_build_object('token',token_value,'total',total,'eligible',eligible,'selected',chosen,'rows',rows_out);end if;
 if token_value<>confirmation or chosen not between 1 and 100 then raise sqlstate 'TS601';end if;
 for item in select value from jsonb_array_elements(plans) loop
  perform public.resolve_pair((item->>'pair')::uuid,'mesmo',(item->>'keep')::uuid,refs,why,item->>'token');
 end loop;
 result:=jsonb_build_object('done',chosen,'pairs',plans);
 insert into review.receipts(token,operation,criteria,result) values(token_value,'pares','{}',result);
 return result;
end $$;
revoke all on function public.pair_batch(uuid[],int,text) from public,anon;
grant execute on function public.pair_batch(uuid[],int,text) to authenticated;

-- Avaliação privada associada à versão do conteúdo observado.
create table review.field_checks(
 candidate uuid references review.candidates(ticket), field text, verdict text not null, source_note text not null,
 checked_at timestamptz not null default now(), actor uuid not null default auth.uid(), revision text not null,
 primary key(candidate,field)
);
alter table review.field_checks enable row level security;
revoke all on review.field_checks from public,anon,authenticated;
create trigger field_audit after insert or update on review.field_checks for each row execute function review.audit();

create view review.check_versions as
select c.ticket,concat_ws('/',c.xmin::text,coalesce(l.xmin::text,'-'),coalesce(p.xmin::text,'-'),
 (select string_agg(o.xmin::text,',' order by o.id) from directory.offers o where o.listing_id=l.id)) as revision
 from review.candidates c left join directory.listings l on l.id=c.listing_id
 left join directory.presentation p on p.listing_id=l.id;
revoke all on review.check_versions from public,anon,authenticated;

create function public.quality_page(filters jsonb default '{}', page_no int default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not review.has_access(true) then raise insufficient_privilege;end if;
 if page_no not between 1 and 10000 or octet_length(filters::text)>4096 then raise sqlstate '22023';end if;
 with base as materialized (
 select c.ticket,c.payload->>'nome' nome,c.area,c.priority,c.state,c.conflict,c.listing_id,l.publicar,l.archived,
 c.followup->>'etapa' stage,c.followup->>'data' checked,
 coalesce((c.followup->>'data')::timestamptz<now()-interval '180 days',false) stale,
 exists(select from review.work w where w.candidate=c.ticket and w.kind='agenda' and w.state='ativo') scheduled,
 35*(nullif(c.payload->>'nome','') is not null)::int+30*(nullif(c.area,'') is not null)::int+
 25*(nullif(c.payload->>'municipio','') is not null)::int+10*(nullif(c.payload->>'origem','') is not null)::int registry,
 array_remove(array[
 case when c.brand is null then 'Nome fantasia' end,case when l.id is null then 'Ficha' end,
 case when nullif(l.descricao,'') is null then 'Descrição' end,case when nullif(l.telefone,'') is null then 'Telefone' end,
 case when nullif(l.whatsapp,'') is null then 'WhatsApp' end,case when nullif(p.details->>'email','') is null then 'E-mail' end,
 case when nullif(l.site,'') is null then 'Site' end,case when nullif(p.details->>'instagram','') is null then 'Instagram' end,
 case when nullif(p.details->>'facebook','') is null then 'Facebook' end,case when nullif(l.endereco,'') is null then 'Endereço' end,
 case when nullif(l.cep,'') is null then 'CEP' end,
 case when not exists(select from jsonb_each_text(p.details->'horarios') h where h.value<>'') then 'Horários' end,
 case when p.photos->>'logo' is null then 'Logotipo' end,case when coalesce(p.photos-'logo','{}')='{}' then 'Fotografias' end,
 case when not exists(select from directory.offers o where o.listing_id=l.id and kind='produto') then 'Produtos' end,
 case when not exists(select from directory.offers o where o.listing_id=l.id and kind='servico') then 'Serviços' end,
 case when not exists(select from jsonb_each_text(p.details->'opcoes') h where h.value in ('Sim','Não')) then 'Atendimento' end,
 case when c.followup->>'etapa' is distinct from 'Verificado' then 'Verificação' end,
 case when c.conflict then 'Conflito' end,case when (c.followup->>'data')::timestamptz<now()-interval '180 days' then 'Desatualizado' end
 ],null) missing
 from review.screen c left join directory.listings l on l.id=c.listing_id
 left join directory.presentation p on p.listing_id=l.id
 where not c.redundant and c.state<>'rejeitado' and (filters->>'person' is null or c.ticket::text=filters->>'person')
 and (nullif(filters->>'priority','') is null or c.priority=filters->>'priority')
 and (nullif(filters->>'state','') is null or c.state=filters->>'state')
 and (nullif(filters->>'area','') is null or review.fold(c.area)=review.fold(filters->>'area'))
 and (nullif(filters->>'q','') is null or strpos(review.fold(c.payload->>'nome'),review.fold(filters->>'q'))>0)),
 scores as materialized (select *,
  case when listing_id is null then 0 else 40+35*(not missing @> array['Telefone','WhatsApp','E-mail'])::int+25*(not missing @> array['Endereço','Atendimento'])::int end commercial,
  case when listing_id is null then 0 else 50+30*('Descrição'<>all(missing))::int+20*(not missing @> array['Telefone','WhatsApp','E-mail'])::int end profile,
  case when conflict then 'Resolver duplicidades' when state='pendente' then 'Revisar aprovação'
   when archived then 'Revisar arquivo' when stale then 'Atualizar verificação' when publicar then 'Publicada'
   when listing_id is null and 'Nome fantasia'=any(missing) then 'Confirmar nome comercial'
   when listing_id is null then 'Criar ficha preliminar'
   when stage='Verificado' then 'Pronto para publicação'
   when stage='Necessita pesquisa' then 'Pesquisar estabelecimento'
   when 'Telefone'=any(missing) then 'Encontrar telefone' when 'WhatsApp'=any(missing) then 'Confirmar WhatsApp'
   when 'Endereço'=any(missing) then 'Completar endereço' when 'Horários'=any(missing) then 'Confirmar horários'
   when 'Descrição'=any(missing) then 'Adicionar descrição' when missing @> array['Produtos','Serviços'] then 'Adicionar produtos e serviços'
   when 'Fotografias'=any(missing) then 'Adicionar imagens' else 'Verificar informações' end next_action
 from base),
 subset as materialized (select * from scores where missing @> array(select jsonb_array_elements_text(filters->'missing'))
 and (nullif(filters->>'action','') is null or next_action=filters->>'action')),
 paged as materialized (select * from subset order by case when filters->>'sort'='nome' then nome end,
 case when filters->>'sort'='perfil' then profile end desc,
 case priority when 'Alta' then 1 when 'Média' then 2 else 3 end,scheduled desc,conflict,profile desc,commercial desc,nome,ticket limit 25 offset (page_no-1)*25)
 select jsonb_build_object('total',(select count(*) from subset),'rows',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('revision',v.revision,'checks',
  (select jsonb_object_agg(field,jsonb_build_object('status',case when f.revision<>v.revision or f.checked_at<now()-interval '180 days' then 'Desatualizada' else f.verdict end,'version',f.xmin::text,'date',f.checked_at,'source',f.source_note,'actor',f.actor)) from review.field_checks f where f.candidate=p.ticket)))
 from paged p cross join lateral (select revision from review.check_versions x where x.ticket=p.ticket limit 1) v),'[]'),
 'counts',(select jsonb_object_agg(k,n) from (select k,count(*) n from base cross join unnest(missing) k group by k) x),
 'groups',(select jsonb_object_agg(next_action,n) from (select next_action,count(*) n from scores group by next_action) x)) into result;
 return result;
end $$;
revoke all on function public.quality_page(jsonb,int) from public,anon;
grant execute on function public.quality_page(jsonb,int) to authenticated;
create function public.check_field(person uuid,field_name text,decision text,source_note text,revision_seen text,version_seen text)
returns boolean language plpgsql security definer set search_path='' as $$
declare rev text; prior text; absent boolean;
begin
 perform review.lock_admin();
 if field_name is null or field_name not in ('Nome fantasia','Descrição','Telefone','WhatsApp','E-mail','Site','Instagram','Facebook','Endereço','CEP','Horários','Logotipo','Fotografias','Produtos','Serviços','Atendimento')
 or decision is null or decision not in ('Confirmada','Não existe','Não se aplica','Não verificada')
 or coalesce(length(btrim(source_note)),0) not between 3 and 300 then raise sqlstate '22023';end if;
 select v.revision into rev from review.check_versions v join review.screen s using(ticket)
 where v.ticket=person and s.state<>'rejeitado';
 select f.xmin::text into prior from review.field_checks f where f.candidate=person and f.field=field_name;
 if rev is null or rev is distinct from revision_seen or prior is distinct from version_seen then raise sqlstate 'TS606';end if;
 select (public.quality_page(jsonb_build_object('person',person))->'rows'->0->'missing') ? field_name into absent;
 if absent is null or (absent and decision='Confirmada') or (not absent and decision in ('Não existe','Não se aplica')) then raise sqlstate '22023';end if;
 insert into review.field_checks(candidate,field,verdict,source_note,revision) values(person,field_name,decision,source_note,rev)
 on conflict(candidate,field) do update set verdict=excluded.verdict,source_note=excluded.source_note,revision=excluded.revision,actor=auth.uid(),checked_at=clock_timestamp();
 return true;
end $$;
revoke all on function public.check_field(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.check_field(uuid,text,text,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
