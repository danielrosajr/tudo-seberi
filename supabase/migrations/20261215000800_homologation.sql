begin;
create or replace function public.app_contract() returns text language sql stable set search_path='' as $$ select '20261215000800'::text $$;
alter table review.batches add column reference_month date check(extract(day from reference_month)=1);
-- Competência informada somente para a carga original conhecida, nunca como default.
update review.batches set reference_month=date '2026-11-01' where kind='real' and contract='local-operator/v1'
 and total=1756 and (select count(*) from review.batches where kind='real')=1;
alter table review.receipts add column batch_key uuid unique not null default gen_random_uuid();

-- Cada decisão é vinculada à prévia individual e à versão de todos os pares relacionados.
create function public.assisted_review(items jsonb, confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; plan jsonb; report jsonb:='[]'; token_value text; result jsonb; issue text;
 refs text[]:=array['nome','fantasia','categoria','subcategoria','cnae']; key_id uuid;
begin
 perform review.lock_admin();
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 50 or octet_length(items::text)>100000
 or exists(select from jsonb_array_elements(items) i where i->'confirmed' is distinct from 'true'::jsonb
 or i-array['pair','keep','reason','confirmed','token']<>'{}' or coalesce(length(i->>'token'),0)<>64
 or coalesce(length(btrim(i->>'reason')),0) not between 3 and 1000 or i->>'keep' is null or i->>'pair' is null)
 then raise sqlstate '22023';end if;
 token_value:=encode(sha256(convert_to(jsonb_build_array('assistida',auth.uid(),items)::text,'UTF8')),'hex');
 if confirmation is not null then
  if confirmation<>token_value then raise sqlstate 'TS601';end if;
  select r.result into result from review.receipts r where token=confirmation and actor=auth.uid();
  if found then return result||'{"repeated":true}';end if;
  lock table review.candidates,review.duplicates,review.work in share row exclusive mode;
 end if;
 for item in select value from jsonb_array_elements(items) loop
  issue:=null; plan:=null;
  begin
   key_id:=(item->>'pair')::uuid;
   plan:=public.resolve_pair(key_id,'mesmo',(item->>'keep')::uuid,refs,item->>'reason');
   if plan->>'token' is distinct from item->>'token' then issue:='Prévia alterada. Confira novamente.';
   elsif plan->>'bloqueio' is not null then issue:=plan->>'bloqueio';
   elsif (select count(*) from jsonb_array_elements(items) j join review.duplicates x on x.ticket=(j->>'pair')::uuid
      join review.duplicates y on y.ticket=key_id where x.incoming_id in(y.incoming_id,y.existing_id) or x.existing_id in(y.incoming_id,y.existing_id))>1
   then issue:='Candidato selecionado em mais de um par. Separe as decisões.';
   elsif confirmation is not null then
    perform public.resolve_pair(key_id,'mesmo',(item->>'keep')::uuid,refs,item->>'reason',item->>'token');
   end if;
  exception when insufficient_privilege then raise;
   when raise_exception or no_data_found then issue:='Decisão ou vínculo mudou. Reabra o par.';
   when others then issue:='Falha no par. Nada foi alterado neste par. TS-SYS-001';
  end;
  report:=report||jsonb_build_array(jsonb_build_object('pair',item->>'pair','keep',item->>'keep','reason',item->>'reason',
   'status',case when issue like 'Falha%' then 'Falha' when issue is not null then 'Bloqueado' when confirmation is null then 'Preparado' else 'Correspondência registrada' end,
   'issue',issue,'related',jsonb_array_length(plan->'outros'),'refs',plan->'referencias'));
 end loop;
 if confirmation is null then return jsonb_build_object('token',token_value,'rows',report);end if;
 result:=jsonb_build_object('rows',report,'batch',gen_random_uuid());
 insert into review.receipts(token,operation,criteria,result,batch_key) values(token_value,'assistida','{}',result,(result->>'batch')::uuid);
 return result;
end $$;

create function public.disable_selected(targets uuid[], justification text, confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare accounts jsonb; digest text; person uuid; result jsonb;
begin
 perform review.lock_admin();
 if targets is null or cardinality(targets) not between 1 and 25 or auth.uid()=any(targets) or coalesce(length(btrim(justification)),0) not between 3 and 500 then raise sqlstate '22023';end if;
 if confirmation is not null then
  select r.result into result from review.receipts r where token=confirmation and actor=auth.uid() and operation='contas';
  if found then return result||'{"repeated":true}';end if;
 end if;
 perform 1 from auth.users where id=any(targets) order by id for update;
 select jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'role',coalesce(r.role_name,'member'),'last',u.last_sign_in_at,
 'sessions',(select count(*) from auth.sessions s where s.user_id=u.id),'rev',u.xmin::text) order by u.id)
 into accounts from auth.users u left join review.roles r on r.user_id=u.id
 where u.id=any(targets) and u.deleted_at is null and coalesce(u.banned_until<=now(),true);
 if coalesce(jsonb_array_length(accounts),0)<>cardinality(targets) then raise sqlstate 'TS601';end if;
 digest:=encode(sha256(convert_to(jsonb_build_array('contas',auth.uid(),accounts,justification)::text,'UTF8')),'hex');
 if confirmation is null then return jsonb_build_object('rows',accounts,'token',digest);end if;
 if confirmation<>digest then raise sqlstate 'TS601';end if;
 foreach person in array targets loop perform public.manage_accounts('Desativar',person,justification);end loop;
 result:=jsonb_build_object('done',cardinality(targets),'ids',targets);
 insert into review.receipts(token,operation,criteria,result) values(digest,'contas','{}',result);
 return result;
end $$;

-- Sem usuário, texto livre, requisição, URL ou cabeçalhos. Diagnósticos não entram na auditoria.
create table review.diagnostics(id uuid primary key default gen_random_uuid(), happened timestamptz not null default clock_timestamp(),
 code text not null, operation text not null, http int check(http between 100 and 599), uncertain boolean not null);
alter table review.diagnostics enable row level security;
revoke all on review.diagnostics from public,anon,authenticated;
create function public.support_log(event_data jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform review.lock_admin();
 if event_data is not null then
  if event_data-array['code','operation','http','uncertain']<>'{}' or event_data->>'code' !~ '^TS-(DUP-00[123]|AUTH-00[123]|(VERSION|FORM|API|MEDIA|IMP|BATCH|EDIT|SYS)-001)$'
   or event_data->>'operation' not in ('assisted_review','disable_selected','batch_reports','undo_approval','sistema','check_field','panel_list','panel_stats','my_role','registry_stats','work_stats','work_list','metric_list','candidate_history','panel_write','decide_candidate','stage_candidates','review_batch','resolve_pair','profile_edit','manage_accounts','save_work','smart_batch','quality_page','pair_batch','login','media','catalog','version','import')
   or jsonb_typeof(event_data->'uncertain') is distinct from 'boolean' then raise sqlstate '22023';end if;
  insert into review.diagnostics(code,operation,http,uncertain) values(event_data->>'code',event_data->>'operation',(event_data->>'http')::int,(event_data->>'uncertain')::boolean);
 end if;
 delete from review.diagnostics where happened<now()-interval '7 days' or id in(select id from review.diagnostics order by happened desc offset 100);
 return (select coalesce(jsonb_agg(t order by happened desc),'[]') from review.diagnostics t);
end $$;

create function public.batch_reports(batch uuid default null, page_no int default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare data jsonb;
begin
 if not review.has_access(true) then raise insufficient_privilege;end if;
 if page_no is null or page_no not between 1 and 10000 then raise sqlstate '22023';end if;
 if batch is null then
  return (select coalesce(jsonb_agg(t),'[]') from (select batch_key id,actor,at_time,operation from review.receipts
   where operation in ('triagem','assistida','pares','recuperação') order by at_time desc,batch_key limit 25 offset (page_no-1)*25)t);
 end if;
 select coalesce(result->'rows',result->'pairs',(select jsonb_agg(jsonb_build_object('ticket',x,'status','Lote anterior')) from jsonb_array_elements_text(result->'ids') x),'[]') into data from review.receipts where batch_key=batch and operation<>'contas';
 return jsonb_build_object('total',jsonb_array_length(data),'rows',coalesce((select jsonb_agg(t.item||jsonb_build_object('name',c.payload->>'nome','other',s.payload->>'nome'))
 from (select value item from jsonb_array_elements(data) limit 25 offset (page_no-1)*25)t
 left join review.candidates c on c.ticket=coalesce(t.item->>'ticket',t.item->>'keep')::uuid
 left join review.duplicates d on d.ticket=(t.item->>'pair')::uuid
 left join review.candidates s on s.source_id=case when d.incoming_id=c.source_id then d.existing_id else d.incoming_id end),'[]'));
end $$;

create function public.undo_approval(batch uuid,person uuid,reason text,confirmation text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare v text; digest text; result jsonb;
begin
 perform review.lock_admin();
 if coalesce(length(btrim(reason)),0) not between 3 and 500 then raise sqlstate '22023';end if;
 digest:=encode(sha256(convert_to(jsonb_build_array('recuperação',auth.uid(),batch,person,reason)::text,'UTF8')),'hex');
 if confirmation is not null then
  if confirmation<>digest then raise sqlstate 'TS601';end if;
  select r.result into result from review.receipts r where token=digest;
  if found then return result||'{"repeated":true}';end if;
 end if;
 select c.xmin::text into v from review.candidates c where ticket=person and state='aprovado' and listing_id is null and followup is null
 and not exists(select from review.work w where w.candidate=person or w.data->>'principal'=person::text)
 and not exists(select from review.field_checks f where f.candidate=person)
 and not exists(select from review.duplicates d where c.source_id in(d.incoming_id,d.existing_id))
 for update;
 if v is null or not exists(select from review.receipts r cross join jsonb_array_elements(r.result->'rows') j
 where r.batch_key=batch and r.operation='triagem' and j->>'ticket'=person::text and j->>'approved'='true' and j->>'revision'=v)
 then raise sqlstate 'TS603';end if;
 if confirmation is null then return jsonb_build_object('token',digest);end if;
 update review.candidates set state='pendente' where ticket=person;
 result:=jsonb_build_object('rows',jsonb_build_array(jsonb_build_object('ticket',person,'status','Aprovação revertida','reason',reason)));
 insert into review.receipts(token,operation,criteria,result) values(digest,'recuperação',jsonb_build_object('batch',batch),result);
 return result;
end $$;

revoke all on function public.assisted_review(jsonb,text),public.disable_selected(uuid[],text,text),public.support_log(jsonb),public.batch_reports(uuid,int),public.undo_approval(uuid,uuid,text,text) from public,anon;
grant execute on function public.assisted_review(jsonb,text),public.disable_selected(uuid[],text,text),public.support_log(jsonb),public.batch_reports(uuid,int),public.undo_approval(uuid,uuid,text,text) to authenticated;
create or replace function public.smart_batch(criteria jsonb default '{}', omitted uuid[] default '{}', page_no int default 1, confirmation text default null, only_marked boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare info jsonb; details jsonb; receipt_key uuid:=gen_random_uuid(); digest text; selected uuid[]; rec record; made int:=0; result jsonb; done int:=0;
 drafts boolean:=coalesce((criteria->>'drafts')::boolean,false); only_drafts boolean:=coalesce((criteria->>'approved')::boolean,false);
begin
 perform review.lock_admin();
 if only_marked is null or criteria is null or jsonb_typeof(criteria)<>'object' or octet_length(criteria::text)>2048 or
 criteria-array['priority','city','area','sub','active','valid','brand','contact','drafts','approved','previous']<>'{}'
 or exists(select from jsonb_each(criteria) e where jsonb_typeof(e.value)<>case when e.key in ('priority','city','area','sub') then 'string' else 'boolean' end)
 or omitted is null or cardinality(omitted)>2500 or array_position(omitted,null) is not null or page_no not between 1 and 200 then raise sqlstate '22023';end if;
 if confirmation is not null then
  select t.result into result from review.receipts t where token=confirmation and actor=auth.uid() and operation='triagem';
  if found then return (result-'rows')||'{"repeated":true}';end if;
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
 ,case when confirmation is not null then jsonb_object_agg(ticket,coalesce(reason,'Desmarcado')) end
 into info,digest,selected,details from assessed a;
 info:=info||jsonb_build_object('months',(select jsonb_agg(distinct reference_month) from review.batches where kind='real' and reference_month is not null));
 if confirmation is null then return info||jsonb_build_object('token',digest,'selected',coalesce(cardinality(selected),0));end if;
 if confirmation<>digest or selected is null or cardinality(selected)>2000 then raise sqlstate 'TS601';end if;
 for rec in select ticket,source_id from review.candidates where ticket=any(selected) order by ticket loop
  if not only_drafts then perform public.decide_candidate(rec.source_id,'aprovado');end if;
  if (only_drafts or drafts) and review.draft(rec.ticket) is not null then made:=made+1;end if;
  done:=done+1;
 end loop;
 result:=jsonb_build_object('done',done,'drafts',made,'approved',case when only_drafts then 0 else done end,'ids',selected);
 select result||jsonb_build_object('batch',receipt_key,'rows',jsonb_agg(jsonb_build_object(
 'ticket',c.ticket,'revision',c.xmin::text,'approved',c.ticket=any(selected) and not only_drafts,
 'status',case when not c.ticket=any(selected) then 'Ignorado' when only_drafts then 'Ficha de aprovado' else 'Aprovado' end,
 'reason',case when not c.ticket=any(selected) then details->>c.ticket::text
 when not (drafts or only_drafts) then 'Rascunho não solicitado'
 when c.listing_id is not null then 'Rascunho criado'
 when coalesce(length(btrim(c.payload->>'nome_fantasia')),0) not between 2 and 150 then 'Sem rascunho · confirmar nome fantasia'
 else 'Sem rascunho · confirmar categoria' end) order by (c.ticket=any(selected)) desc,c.ticket)) into result
 from review.candidates c where details ? c.ticket::text;
 insert into review.receipts(token,operation,criteria,result,batch_key) values(digest,'triagem',criteria,result,receipt_key);
 result:=result-'rows';
 return result;
end $$;
create or replace function public.quality_page(filters jsonb default '{}', page_no int default 1)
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
 assessed as materialized (select b.*, array(select distinct k from unnest(b.missing||flags.revisit) k where not k=any(flags.closed)) pending
 from base b join review.check_versions v using(ticket) cross join lateral (
 select coalesce(array_agg(field) filter(where verdict in ('Não existe','Não se aplica') and f.revision=v.revision and checked_at>=now()-interval '180 days'),'{}') closed,
 coalesce(array_agg(field) filter(where f.revision<>v.revision or checked_at<now()-interval '180 days' or verdict='Não verificada'),'{}') revisit
 from review.field_checks f where f.candidate=b.ticket) flags),
 scores as materialized (select *,
  case when listing_id is null then 0 else 40+35*(not pending @> array['Telefone','WhatsApp','E-mail'])::int+25*(not pending @> array['Endereço','Atendimento'])::int end commercial,
  case when listing_id is null then 0 else 50+30*('Descrição'<>all(pending))::int+20*(not pending @> array['Telefone','WhatsApp','E-mail'])::int end profile,
  case when conflict then 'Resolver duplicidades' when state='pendente' then 'Revisar aprovação'
   when archived then 'Revisar arquivo' when stale then 'Atualizar verificação' when publicar then 'Publicada'
   when listing_id is null and 'Nome fantasia'=any(pending) then 'Confirmar nome comercial'
   when listing_id is null then 'Criar ficha preliminar'
   when stage='Verificado' and checked is not null and state='aprovado' and not archived and not publicar and not conflict and not stale then 'Pronto para publicação'
   when stage='Necessita pesquisa' then 'Pesquisar estabelecimento'
   when 'Telefone'=any(pending) then 'Encontrar telefone' when 'WhatsApp'=any(pending) then 'Confirmar WhatsApp'
   when 'Endereço'=any(pending) then 'Completar endereço' when 'Horários'=any(pending) then 'Confirmar horários'
   when 'Descrição'=any(pending) then 'Adicionar descrição' when pending @> array['Produtos','Serviços'] then 'Adicionar produtos e serviços'
   when 'Fotografias'=any(pending) then 'Adicionar imagens' else 'Verificar informações' end next_action
 from assessed),
 subset as materialized (select * from scores where (case when filters->>'mode'='raw' then missing else pending end) @> array(select jsonb_array_elements_text(filters->'missing'))
 and (nullif(filters->>'action','') is null or next_action=filters->>'action')),
 paged as materialized (select * from subset order by case when filters->>'sort'='nome' then nome end,
 case when filters->>'sort'='perfil' then profile end desc,
 case priority when 'Alta' then 1 when 'Média' then 2 else 3 end,scheduled desc,conflict,profile desc,commercial desc,nome,ticket limit 25 offset (page_no-1)*25)
 select jsonb_build_object('total',(select count(*) from subset),'rows',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('revision',v.revision,'checks',
  (select jsonb_object_agg(field,jsonb_build_object('status',case when f.revision<>v.revision or f.checked_at<now()-interval '180 days' then 'Desatualizada' else f.verdict end,'version',f.xmin::text,'date',f.checked_at,'source',f.source_note,'actor',f.actor)) from review.field_checks f where f.candidate=p.ticket)))
 from paged p cross join lateral (select revision from review.check_versions x where x.ticket=p.ticket limit 1) v),'[]'),
 'counts',(select jsonb_object_agg(k,n) from (select k,count(*) n from assessed cross join unnest(pending) k group by k) x),
 'raw',(select jsonb_object_agg(k,n) from (select k,count(*) n from base cross join unnest(missing) k group by k) x),
 'groups',(select jsonb_object_agg(next_action,n) from (select next_action,count(*) n from scores group by next_action) x)) into result;
 return result;
end $$;
notify pgrst,'reload schema';
commit;
