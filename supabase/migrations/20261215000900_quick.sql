begin;
create or replace function public.app_contract() returns text language sql stable set search_path='' as $$ select '20261215000900'::text $$;

create or replace function public.work_list(section text, filters jsonb default '{}', page_no int default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare period text:=filters->>'periodo';
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 return (with items as (
  select w.id,w.kind tipo,w.state estado,w.data dados,w.candidate candidato,coalesce(c.listing_id,w.listing) ficha,w.owner_id responsavel,
   w.at_time data,w.updated::text versao,u.email autor,coalesce(c.payload->>'nome',l.nome) nome,
   case when w.state='ativo' and w.at_time<now() then 'Atrasado' end aviso
  from review.work w join auth.users u on u.id=w.owner_id
  left join review.candidates c on w.candidate=c.ticket left join directory.listings l on l.id=w.listing
  where w.kind in ('agenda','interacao','contato','pedido') and
  ((section='empresa' and w.candidate=(filters->>'id')::uuid) or (section in ('agenda','pedido') and w.kind=section))
  and (coalesce(filters->>'estado','')='' or w.state=filters->>'estado')
  and (coalesce(filters->>'ativas','')<>'sim' or exists(select from review.pipeline v where v.ticket=w.candidate and v.base='real' and v.state<>'rejeitado'))
  and (coalesce(filters->>'assunto','')='' or w.data->>'assunto'=filters->>'assunto')
  and (coalesce(period,'')='' or (w.state='ativo' and case period when 'Hoje' then
    (w.at_time at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date
    when 'Futuros' then w.at_time>=now() when 'Atrasados' then w.at_time<now() else false end))
 ), filtered as (select * from items where coalesce(filters->>'q','')='' or strpos(review.fold(nome),review.fold(filters->>'q'))>0)
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce(jsonb_agg(t),'[]')) from
 (select * from filtered order by case when section='agenda' then data end,data desc,id
 limit 15 offset (greatest(1,least(page_no,100000))-1)*15) t);
end $$;

create or replace function public.resolve_pair(pair uuid, choice text default 'consultar', keep_id uuid default null,
 fields text[] default '{}', reason text default '', confirmation text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d review.duplicates; a jsonb; b jsonb; kept jsonb; secondary jsonb; snapshot jsonb;
 related jsonb; revision text; links jsonb; prior review.work; warning text;
begin
 perform review.lock_admin();
 select * into strict d from review.duplicates where ticket=pair for update;
 a:=review.side(case when d.reason='nome' then d.incoming_id end,d.incoming);
 b:=review.side(d.existing_id);
 select coalesce(jsonb_agg(jsonb_build_object('nome',r.incoming->>'nome','outro',c.payload->>'nome',
 'resolvido',r.resolved,'versao',r.xmin::text) order by r.ticket),'[]') into related
 from review.duplicates r join review.candidates c on c.source_id=r.existing_id
 where r.ticket<>pair and (r.existing_id in (d.existing_id,d.incoming_id) or r.incoming_id in (d.existing_id,d.incoming_id));
 select * into prior from review.work where kind='duplicado' and data->>'par'=pair::text and state='ativo';
 snapshot:=jsonb_build_object('a',a,'b',b,'outros',related,'evidencia',coalesce(d.evidence,
 case d.reason when 'id' then 'Identificador repetido' when 'cnpj' then 'CNPJ coincidente' else 'Nome semelhante' end),
 'resolvido',d.resolved,'decisao',d.resolution,'motivo',d.note,'data',d.analyzed_at,'principal',prior.data->>'principal',
 'revisao',(select xmin::text from review.duplicates where ticket=pair));
 if choice='consultar' then return snapshot; end if;
 if choice is null or choice not in ('mesmo','distintos','investigar','reabrir') or (choice='reabrir')<>d.resolved
 then raise exception 'Decisão desatualizada. Reabra a comparação'; end if;
 if coalesce(length(btrim(reason)),0) not between 3 and 1000 or fields is null or cardinality(fields)>5
 or not fields <@ array['fantasia','nome','categoria','subcategoria','cnae'] then raise exception 'Confira os campos e a justificativa'; end if;
 if choice='mesmo' then
  if keep_id is null or a->>'ticket' is null or keep_id::text not in (a->>'ticket',b->>'ticket') then
   raise exception 'É necessário escolher entre dois candidatos independentes'; end if;
  if nullif(a->>'cnpj','') is not null and nullif(b->>'cnpj','') is not null and a->>'cnpj'<>b->>'cnpj'
    and reason !~ 'Evidência dos CNPJs: .{12,}' then
    raise exception 'Documente a evidência específica para os CNPJs diferentes';
  end if;
  kept:=case when a->>'ticket'=keep_id::text then a else b end;
  secondary:=case when a->>'ticket'=keep_id::text then b else a end;
  if kept->>'revisao'='rejeitado' or secondary->>'revisao'<>'pendente'
   or jsonb_array_length(secondary->'dependencias')>0 then
   warning:='O secundário precisa estar pendente e sem vínculos. O principal não pode estar rejeitado.';
  end if;
  select coalesce(jsonb_object_agg(k,secondary->k),'{}') into links from unnest(fields) k where coalesce(secondary->>k,'')<>'';
 elsif choice='reabrir' and prior.id is not null then
  if exists(select from review.candidates c where c.ticket in (prior.candidate,(prior.data->>'principal')::uuid)
    and (c.xmin::text is distinct from prior.data->'versoes'->>c.ticket::text or c.listing_id is not null
      or exists(select from review.work w where w.candidate=c.ticket and w.kind in ('agenda','contato','interacao','pedido'))))
   then warning:='Há alterações posteriores ou vínculos. Revise as dependências antes de desfazer.'; end if;
 end if;
 if choice='reabrir' and (a->>'publicacao'='Publicada' or b->>'publicacao'='Publicada') then
  warning:='Despublique a ficha antes de reabrir.'; end if;
 revision:=encode(sha256(convert_to(jsonb_build_array(snapshot,auth.uid(),choice,keep_id,fields,reason)::text,'UTF8')),'hex');
 if confirmation is null then
  return snapshot||jsonb_build_object('token',revision,'bloqueio',warning,'referencias',links,'recuperar',prior.candidate);
 end if;
 if revision<>confirmation or warning is not null then raise exception 'A prévia mudou ou há dependências. Atualize o conflito'; end if;
 if choice='mesmo' then
  update review.candidates set state='rejeitado',note='Cadastro duplicado · '||reason
   where ticket=(secondary->>'ticket')::uuid and state='pendente' and listing_id is null;
  if not found then raise exception 'Cadastro secundário indisponível'; end if;
  insert into review.work(kind,candidate,data) values('duplicado',(secondary->>'ticket')::uuid,
    jsonb_build_object('par',pair,'principal',keep_id,'origem',secondary->>'fonte','referencias',links,
     'motivo',reason,'anterior',secondary->>'nota','nota_decisao',secondary->>'nota_decisao',
     'versoes',(select jsonb_object_agg(c.ticket,c.xmin::text) from review.candidates c where c.ticket in (keep_id,(secondary->>'ticket')::uuid))));
 elsif choice='reabrir' and prior.id is not null then
  update review.candidates set state='pendente',note=prior.data->>'nota_decisao' where ticket=prior.candidate and state='rejeitado' and listing_id is null;
  if not found then raise exception 'Vínculo alterado'; end if;
  update review.work set state='reaberto',updated=clock_timestamp(),data=data||jsonb_build_object('reabertura',reason) where id=prior.id;
 end if;
 update review.duplicates set resolved=choice in ('mesmo','distintos'),
  resolution=case when choice in ('mesmo','distintos') then choice end,investigating=choice='investigar',
  investigator=auth.uid(),analyzed_at=now(),note=btrim(resolve_pair.reason) where ticket=pair;
 return '{"ok":true}';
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
 case when c.brand is null then 'Nome fantasia' end,case when nullif(l.nome,'') is null then 'Nome comercial' end,case when l.id is null then 'Ficha' end,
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
 coalesce(array_agg(field) filter(where f.revision<>v.revision or checked_at<now()-interval '180 days' or verdict in ('Não verificada','Nova pesquisa')),'{}') revisit
 from review.field_checks f where f.candidate=b.ticket) flags),
 scores as materialized (select *,
  case when listing_id is null then 0 else 40+35*(not pending @> array['Telefone','WhatsApp','E-mail'])::int+25*(not pending @> array['Endereço','Atendimento'])::int end commercial,
  case when listing_id is null then 0 else 50+30*('Descrição'<>all(pending))::int+20*(not pending @> array['Telefone','WhatsApp','E-mail'])::int end profile,
  case when conflict then 'Resolver duplicidades' when state='pendente' then 'Revisar aprovação'
   when archived then 'Revisar arquivo' when stale then 'Atualizar verificação' when publicar then 'Publicada'
   when listing_id is null and 'Nome fantasia'=any(pending) then 'Confirmar nome comercial'
   when listing_id is null then 'Criar ficha preliminar'
   when exists(select from review.field_checks f where f.candidate=assessed.ticket and verdict='Nova pesquisa') then 'Pesquisar estabelecimento'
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
 select jsonb_build_object('total',(select count(*) from subset),'rows',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('values',(
 select jsonb_build_object('nome',l.nome,'descricao',l.descricao,'telefone',l.telefone,'whatsapp',l.whatsapp,
 'endereco',l.endereco,'cep',l.cep,'site',l.site,'email',d.details->>'email','instagram',d.details->>'instagram',
 'facebook',d.details->>'facebook','horarios',d.details->'horarios')
 from directory.listings l left join directory.presentation d on d.listing_id=l.id where l.id=p.listing_id),
 'fantasia',(select c.payload->>'nome_fantasia' from review.candidates c where c.ticket=p.ticket))||jsonb_build_object('revision',v.revision,'checks',
  (select jsonb_object_agg(field,jsonb_build_object('status',case when f.revision<>v.revision or f.checked_at<now()-interval '180 days' then 'Desatualizada' else f.verdict end,'version',f.xmin::text,'date',f.checked_at,'source',f.source_note,'actor',f.actor)) from review.field_checks f where f.candidate=p.ticket)))
 from paged p cross join lateral (select revision from review.check_versions x where x.ticket=p.ticket limit 1) v),'[]'),
 'counts',(select jsonb_object_agg(k,n) from (select k,count(*) n from assessed cross join unnest(pending) k group by k) x),
 'raw',(select jsonb_object_agg(k,n) from (select k,count(*) n from base cross join unnest(missing) k group by k) x),
 'groups',(select jsonb_object_agg(next_action,n) from (select next_action,count(*) n from scores group by next_action) x)) into result;
 return result;
end $$;

create or replace function public.check_field(person uuid,field_name text,decision text,source_note text,revision_seen text,version_seen text)
returns boolean language plpgsql security definer set search_path='' as $$
declare rev text; prior text; absent boolean;
begin
 perform review.lock_admin();
 if field_name is null or field_name not in ('Nome comercial','Nome fantasia','Descrição','Telefone','WhatsApp','E-mail','Site','Instagram','Facebook','Endereço','CEP','Horários','Logotipo','Fotografias','Produtos','Serviços','Atendimento')
 or decision is null or decision not in ('Nova pesquisa','Confirmada','Não existe','Não se aplica','Não verificada')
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

-- Apenas um campo por chamada. A avaliação usa a revisão posterior à edição.
create function public.quick_edit(person uuid,field_name text,new_value jsonb,decision text,source_note text,revision_seen text,version_seen text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 k text:=jsonb_build_object('Nome comercial','nome','Descrição','descricao','Telefone','telefone','WhatsApp','whatsapp',
 'Site','site','Endereço','endereco','CEP','cep','E-mail','email','Instagram','instagram','Facebook','facebook','Horários','horarios')->>field_name;
 ficha text; entry jsonb; rev text;
begin
 perform review.lock_admin();
 if k is null or decision not in ('Confirmada','Não verificada','Nova pesquisa')
 or jsonb_typeof(new_value) is distinct from (case when k='horarios' then 'object' else 'string' end)
 or new_value in ('""','{}') or (k<>'horarios' and btrim(new_value#>>'{}')='') then raise sqlstate '22023';end if;
 if k='horarios' and (not exists(select from jsonb_each_text(new_value) h where h.value<>'')
 or exists(select from jsonb_each(new_value) h where jsonb_typeof(h.value)<>'string')) then raise sqlstate '22023';end if;
 select l.id into ficha from review.candidates c join directory.listings l on c.listing_id=l.id
 where c.ticket=person and c.state='aprovado' and not l.archived and not l.publicar for update of c,l;
 if not found then raise sqlstate 'TS606';end if;
 perform 1 from directory.presentation where listing_id=ficha for update;
 select revision into rev from review.check_versions where ticket=person;
 if rev is distinct from revision_seen then raise sqlstate 'TS606';end if;
 if k in ('email','instagram','facebook','horarios') then
  entry:=public.profile_edit(ficha);
  perform public.profile_edit(ficha,'{"horarios":{},"opcoes":{}}'::jsonb||(entry->'details')||jsonb_build_object(k,new_value),entry->>'revision');
 else
  select jsonb_strip_nulls(jsonb_build_object('id',l.id,'nome',l.nome,'categoria',l.category_id,'municipio',m.nome,'uf',m.uf,
   'cep',l.cep,'endereco',l.endereco,'descricao',l.descricao,'telefone',l.telefone,'whatsapp',l.whatsapp,
   'site',l.site,'palavras_chave',l.palavras_chave)) into entry
  from directory.listings l join directory.cities m on m.id=l.city_id where l.id=ficha;
  perform public.panel_write('salvar',entry||jsonb_build_object(k,new_value));
 end if;
 select revision into rev from review.check_versions where ticket=person;
 return public.check_field(person,field_name,decision,source_note,rev,version_seen);
end $$;
revoke all on function public.quick_edit(uuid,text,jsonb,text,text,text,text) from public,anon;
grant execute on function public.quick_edit(uuid,text,jsonb,text,text,text,text) to authenticated;
create or replace function public.support_log(event_data jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform review.lock_admin();
 if event_data is not null then
  if event_data-array['code','operation','http','uncertain']<>'{}' or event_data->>'code' !~ '^TS-(DUP-00[123]|AUTH-00[123]|(VERSION|FORM|API|MEDIA|IMP|BATCH|EDIT|SYS)-001)$'
   or event_data->>'operation' not in ('assisted_review','disable_selected','batch_reports','undo_approval','sistema','quick_edit','check_field','panel_list','panel_stats','my_role','registry_stats','work_stats','work_list','metric_list','candidate_history','panel_write','decide_candidate','stage_candidates','review_batch','resolve_pair','profile_edit','manage_accounts','save_work','smart_batch','quality_page','pair_batch','login','media','catalog','version','import')
   or jsonb_typeof(event_data->'uncertain') is distinct from 'boolean' then raise sqlstate '22023';end if;
  insert into review.diagnostics(code,operation,http,uncertain) values(event_data->>'code',event_data->>'operation',(event_data->>'http')::int,(event_data->>'uncertain')::boolean);
 end if;
 delete from review.diagnostics where happened<now()-interval '7 days' or id in(select id from review.diagnostics order by happened desc offset 100);
 return (select coalesce(jsonb_agg(t order by happened desc),'[]') from review.diagnostics t);
end $$;

notify pgrst,'reload schema';
commit;
