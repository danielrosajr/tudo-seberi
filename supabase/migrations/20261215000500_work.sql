begin;
create function public.save_work(entry jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare
 item review.work; previous review.work; payload jsonb:=entry->'data';
begin
 perform review.lock_admin();
 if jsonb_typeof(entry) is distinct from 'object' or octet_length(entry::text)>14000 then raise exception 'Entrada inválida'; end if;
 if entry->>'id' is not null then
  select * into previous from review.work where id=(entry->>'id')::uuid for update;
  if not found or previous.kind not in ('agenda','interacao','contato','pedido') or previous.state<>'ativo'
   or previous.updated::text is distinct from entry->>'versao' then raise exception 'Registro alterado. Atualize a lista'; end if;
 end if;
 item.kind:=coalesce(previous.kind,entry->>'tipo');
 item.candidate:=coalesce(previous.candidate,(entry->>'candidato')::uuid);
 item.listing:=coalesce(previous.listing,entry->>'ficha');
 item.state:=coalesce(entry->>'estado','ativo');
 item.owner_id:=coalesce((entry->>'responsavel')::uuid,auth.uid());
 item.at_time:=coalesce((entry->>'quando')::timestamptz,now());
 if item.kind is null or item.kind not in ('agenda','interacao','contato','pedido') or not isfinite(item.at_time)
 or not exists(select from review.roles r join auth.users u on u.id=r.user_id where r.user_id=item.owner_id and r.role_name='admin'
 and coalesce(u.banned_until<=now(),true) and u.deleted_at is null)
 or jsonb_typeof(payload) is distinct from 'object'
 or exists(select from jsonb_each(payload) f where jsonb_typeof(f.value)<>'string' or length(payload->>f.key)>1000)
 or coalesce(length(btrim(payload->>'resumo')),0)<3
 or (previous.id is null and item.state<>'ativo')
 then raise exception 'Confira resumo, responsável e dados do registro'; end if;
 if item.kind='pedido' then
  if item.candidate is not null or not exists(select from directory.listings where id=item.listing)
  or payload-array['resumo','assunto','motivo']<>'{}' or coalesce(payload->>'assunto','') not in ('Correção','Reivindicação')
  or item.state not in ('ativo','aprovado','rejeitado') or (item.state<>'ativo' and coalesce(length(btrim(payload->>'motivo')),0)<3)
  or (previous.id is not null and previous.data-'motivo'<>payload-'motivo') then raise exception 'Confira a solicitação e o parecer'; end if;
 else
  if item.listing is not null or not exists(select from review.candidates c where c.ticket=item.candidate and c.state<>'rejeitado')
   or item.state not in ('ativo','cancelado','concluido') then raise exception 'Candidato indisponível'; end if;
  if item.kind='agenda' then
   if payload-array['resumo','assunto','prioridade']<>'{}' or entry->>'quando' is null
    or coalesce(payload->>'assunto','') not in ('Retornar contato','Visitar estabelecimento','Confirmar informações','Revisar cadastro','Resolver pendências','Acompanhar solicitação','Outro')
    or coalesce(payload->>'prioridade','') not in ('Alta','Média','Baixa') then raise exception 'Confira o compromisso'; end if;
  elsif item.kind='contato' then
   if payload-array['resumo','canal','fonte','finalidade','confirmado']<>'{}'
    or coalesce(payload->>'confirmado','')<>'sim' or coalesce(length(btrim(payload->>'fonte')),0)<3
    or coalesce(length(btrim(payload->>'finalidade')),0)<3 or coalesce(payload->>'canal','') not in ('Telefone','WhatsApp','E-mail')
    then raise exception 'Confirme fonte e finalidade do contato comercial'; end if;
   perform review.check_fields(jsonb_build_object('uf','RS','nome','Contato','municipio','Local',
    case payload->>'canal' when 'E-mail' then 'email' when 'Telefone' then 'telefone' else 'whatsapp' end,payload->>'resumo'));
  elsif payload-array['resumo','canal','resultado','observacoes','proxima','retorno']<>'{}'
   or coalesce(payload->>'canal','') not in ('Ligação','WhatsApp','Visita presencial','E-mail','Pesquisa online','Contato espontâneo','Outro')
   or coalesce(payload->>'resultado','') not in ('Não contatado','Contato realizado','Sem resposta','Interessado','Não interessado','Solicitou retorno','Informações confirmadas','Cadastro concluído')
   or (coalesce(payload->>'retorno','')<>'' and not isfinite((payload->>'retorno')::timestamptz))
   then raise exception 'Confira a interação'; end if;
 end if;
 if previous.id is null then
  insert into review.work(kind,candidate,listing,owner_id,at_time,data) values(item.kind,item.candidate,item.listing,item.owner_id,item.at_time,payload) returning id into item.id;
 else
  update review.work set state=item.state,owner_id=item.owner_id,at_time=item.at_time,data=payload,updated=clock_timestamp() where id=previous.id returning id into item.id;
 end if;
 return item.id;
end $$;

create function public.work_list(section text, filters jsonb default '{}', page_no int default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare period text:=filters->>'periodo';
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 return (with items as (
  select w.id,w.kind tipo,w.state estado,w.data dados,w.candidate candidato,w.listing ficha,w.owner_id responsavel,
   w.at_time data,w.updated::text versao,u.email autor,coalesce(c.payload->>'nome',l.nome) nome,
   case when w.state='ativo' and w.at_time<now() then 'Atrasado' end aviso
  from review.work w join auth.users u on u.id=w.owner_id
  left join review.candidates c on w.candidate=c.ticket left join directory.listings l on l.id=w.listing
  where w.kind in ('agenda','interacao','contato','pedido') and
  ((section='empresa' and w.candidate=(filters->>'id')::uuid) or (section in ('agenda','pedido') and w.kind=section))
  and (coalesce(filters->>'estado','')='' or w.state=filters->>'estado')
  and (coalesce(filters->>'assunto','')='' or w.data->>'assunto'=filters->>'assunto')
  and (coalesce(period,'')='' or (w.state='ativo' and case period when 'Hoje' then
    (w.at_time at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date
    when 'Futuros' then w.at_time>=now() when 'Atrasados' then w.at_time<now() else false end))
 ), filtered as (select * from items where coalesce(filters->>'q','')='' or strpos(review.fold(nome),review.fold(filters->>'q'))>0)
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce(jsonb_agg(t),'[]')) from
 (select * from filtered order by case when section='agenda' then data end,data desc,id
 limit 15 offset (greatest(1,least(page_no,100000))-1)*15) t);
end $$;

create view review.pipeline as
 select c.*,case
 when l.publicar then 'Publicada'
 when c.state='aprovado' and c.followup->>'etapa'='Verificado' and l.id is not null and not l.archived and
 not exists(select from review.duplicates d where not d.resolved and c.source_id in (d.incoming_id,d.existing_id)) then 'Pronta para publicar'
 when last_touch.data->>'resultado' in ('Solicitou retorno','Sem resposta') or nullif(last_touch.data->>'retorno','') is not null then 'Aguardando retorno'
 when c.followup is not null or last_touch.id is not null then 'Em verificação' else 'Aguardando contato' end as fase,
 exists(select from review.work t where t.candidate=c.ticket and t.kind='interacao' and t.state='ativo'
  and t.data->>'canal'<>'Pesquisa online' and t.data->>'resultado' not in ('Não contatado','Sem resposta')) as contacted,
 exists(select from review.work t where t.kind='duplicado' and t.candidate=c.ticket and t.state='ativo') as redundant
 from review.population c left join directory.listings l on l.id=c.listing_id
 left join lateral (select id,data from review.work t where t.candidate=c.ticket and t.kind='interacao' and t.state='ativo' order by at_time desc,id limit 1) last_touch on true;
revoke all on review.pipeline from public,anon,authenticated;

create function public.work_stats() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 return (with real_rows as materialized (select * from review.pipeline where base='real'),
 live as (select * from real_rows where state<>'rejeitado')
 select jsonb_build_object(
 'Duplicidades resolvidas',(select count(*) from review.duplicates d join review.batches b on d.batch_id=b.id where kind='real' and resolved),
 'Rejeitados por duplicidade',(select count(*) from real_rows where redundant),
 'Empresas contatadas',count(*) filter(where contacted),
 'Aguardando retorno',count(*) filter(where fase='Aguardando retorno'),
 'Verificadas',count(*) filter(where followup->>'etapa'='Verificado'),
 'Prontas para publicar',count(*) filter(where fase='Pronta para publicar'),
 'Incompletas',count(*) filter(where followup->>'etapa'='Informações incompletas'),
 'Publicadas',count(*) filter(where fase='Publicada'),
 'Visitas agendadas',(select count(*) from review.work w join live on live.ticket=w.candidate where w.kind='agenda' and w.state='ativo' and w.data->>'assunto'='Visitar estabelecimento' and at_time>=now()),
 'Retornos atrasados',(select count(*) from review.work w join live on live.ticket=w.candidate where w.kind='agenda' and w.state='ativo' and w.data->>'assunto'='Retornar contato' and at_time<now()),
 'Solicitações pendentes',(select count(*) from review.work where kind='pedido' and state='ativo'),
 'progresso',(select jsonb_object_agg(area,n) from (select coalesce(classification,payload->>'categoria') area,count(*) filter(where state<>'pendente') n from real_rows group by 1) g)
 ) from live);
end $$;
revoke all on function public.work_list(text,jsonb,int),public.save_work(jsonb),public.work_stats() from public,anon;
grant execute on function public.work_list(text,jsonb,int),public.save_work(jsonb),public.work_stats() to authenticated;
create or replace function public.panel_list(section text, filters jsonb default '{}', page_no int default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; is_admin boolean:=review.has_access(true);
 n int:=case when filters->>'size' in ('25','50','100') then (filters->>'size')::int else 15 end;
 col text:=coalesce(filters->>'col',case when section in ('historico','lotes') then 'data' else 'nome' end);
 q text:=btrim(coalesce(filters->>'q',''));
begin
 if not is_admin and (not review.has_access() or section is distinct from 'fila') then raise insufficient_privilege; end if;
 -- Campos selecionados explicitamente. Nenhum payload bruto chega ao navegador.
 -- Filtrar e paginar antes de montar o JSON e consultar conflitos.
 if section='fila' then
  if not is_admin and q<>'' then raise insufficient_privilege; end if;
  with matches as materialized (
   select c.ticket,case col when 'situacao' then c.state when 'municipio' then c.payload->>'municipio'
    when 'prioridade' then c.payload->>'prioridade' when 'categoria' then coalesce(c.classification,c.payload->>'categoria')
    else c.payload->>'nome' end sort_key
   from review.pipeline c
   where (coalesce(filters->>'fase','')='' or c.fase=filters->>'fase')
   and (coalesce(filters->>'comercial','')='' or (c.state<>'rejeitado' and c.base='real'))
   and (coalesce(filters->>'contato','')='' or c.contacted)
   and (coalesce(filters->>'duplicado','')='' or c.redundant)
   and (is_admin or (c.base<>'real' and c.state='pendente'))
   and (coalesce(filters->>'base','')='' or c.base=filters->>'base')
   and (coalesce(filters->>'subcategoria','')='' or review.fold(c.payload->>'subcategoria')=review.fold(filters->>'subcategoria'))
   and (coalesce(filters->>'origem','')='' or strpos(review.fold(c.payload->>'origem'),review.fold(filters->>'origem'))>0)
   and (coalesce(filters->>'unidade','')='' or c.payload->>'matriz_filial'=filters->>'unidade')
   and (coalesce(filters->>'fantasia','')='' or (coalesce(c.payload->>'nome_fantasia','')<>'')=(filters->>'fantasia'='sim'))
   and (coalesce(filters->>'cnpj','')='' or (c.cnpj is not null)=(filters->>'cnpj'='sim'))
   and (coalesce(filters->>'vinculo','')='' or (c.listing_id is not null)=(filters->>'vinculo'='sim'))
   and (coalesce(filters->>'pendencia','')='' or strpos(review.fold(c.payload->>'pendencias'),review.fold(filters->>'pendencia'))>0)
   and (coalesce(filters->>'etapa','')='' or coalesce(c.followup->>'etapa','Aguardando revisão')=filters->>'etapa')
   and (coalesce(filters->>'conflito','')='' or (filters->>'conflito'='sim')=exists(select from review.duplicates d
     where not d.resolved and c.source_id in (d.incoming_id,d.existing_id)))
   and (coalesce(filters->>'id','')='' or c.ticket::text=filters->>'id')
   and (q='' or strpos(review.fold(concat_ws(' ',c.payload->>'nome',c.payload->>'municipio',c.classification,c.payload->>'categoria',
    c.payload->>'subcategoria',c.payload->>'nome_fantasia',c.payload->>'razao_social',c.payload->>'cnae_principal',c.payload->>'cnaes_secundarios')),review.fold(q))>0
    or (is_admin and regexp_replace(upper(q),'[^0-9A-Z]','','g')<>''
     and strpos(c.cnpj,regexp_replace(upper(q),'[^0-9A-Z]','','g'))>0))
   and (coalesce(filters->>'situacao','')='' or c.state=filters->>'situacao')
   and (coalesce(filters->>'municipio','')='' or review.fold(c.payload->>'municipio')=review.fold(filters->>'municipio'))
   and (coalesce(filters->>'categoria','')='' or review.fold(coalesce(c.classification,c.payload->>'categoria'))=review.fold(filters->>'categoria'))
   and (coalesce(filters->>'prioridade','')='' or review.fold(coalesce(nullif(c.payload->>'prioridade',''),'Sem prioridade'))=review.fold(filters->>'prioridade'))
  ), page as (
   select ticket,row_number() over (order by case when filters->>'ordem'='desc' then lower(sort_key) end desc,lower(sort_key),ticket) pos
   from matches order by pos limit n offset (greatest(1,least(page_no,100000))-1)*n
  )
  select jsonb_build_object('total',(select count(*) from matches),'rows',coalesce(jsonb_agg(
   jsonb_build_object('id',c.ticket,'nome',c.payload->>'nome','municipio',c.payload->>'municipio',
   'uf',c.payload->>'uf','categoria',coalesce(c.classification,c.payload->>'categoria'),'prioridade',c.payload->>'prioridade',
   'situacao',c.state,'conflito',exists(select from review.duplicates d where not d.resolved
   and c.source_id in (d.incoming_id,d.existing_id))) ||
   case when is_admin then jsonb_build_object('versao',(select x.xmin::text from review.candidates x where x.ticket=c.ticket),'fase',c.fase,
   'referencias',(select jsonb_agg(jsonb_build_object('fonte',w.data->>'origem','valores',w.data->'referencias','par',w.data->>'par'))
    from review.work w where w.kind='duplicado' and w.state='ativo' and w.data->>'principal'=c.ticket::text),
   'duplicado',(select w.data->>'par' from review.work w where w.candidate=c.ticket and w.kind='duplicado' and w.state='ativo'),
   'base',c.base,'origem',c.source_id,'fantasia',c.payload->>'nome_fantasia','razao',c.payload->>'razao_social',
   'cnae',c.payload->>'cnae_principal','secundarios',c.payload->>'cnaes_secundarios','abertura',c.payload->>'abertura',
   'unidade',c.payload->>'matriz_filial','cadastro',c.payload->>'situacao_cadastral','original',c.payload->>'original',
   'subcategoria',c.payload->>'subcategoria','criterio',c.payload->>'criterio','pendencias',c.payload->>'pendencias',
   'preliminar',c.payload->>'preliminar','acompanhamento',c.followup,'cnpj',c.cnpj,'lote',c.batch_id,
   'fonte',c.payload->>'origem','nota',c.internal_note,'cep',c.payload->>'cep','motivo',c.note,'ficha',c.listing_id)
   else '{}'::jsonb end order by page.pos),'[]')) into result
  from page join review.pipeline c using(ticket);
  return result;
 end if;
 if section='conflitos' then
  with matches as (
   select d.*,c.payload prior,c.cnpj previous,c.listing_id ficha,b.kind,
    case when d.investigating then 'investigar' else coalesce(d.resolution,case when d.resolved then 'resolvido' else 'pendente' end) end status,
    exists(select from directory.listings l join review.candidates v on v.listing_id=l.id where l.publicar and v.source_id in (d.existing_id,d.incoming_id)) published
   from review.duplicates d join review.candidates c on c.source_id=d.existing_id join review.batches b on b.id=d.batch_id
   where (coalesce(filters->>'evidencia','')='' or strpos(review.fold(coalesce(d.evidence,d.reason)),review.fold(filters->>'evidencia'))>0)
   and (coalesce(filters->>'base','')='' or b.kind=filters->>'base')
   and (coalesce(filters->>'ticket','')='' or exists(select from review.candidates v where v.ticket::text=filters->>'ticket' and v.source_id in (d.existing_id,d.incoming_id)))
   and (q='' or (length(regexp_replace(q,'[^0-9]','','g'))>=4 and strpos(concat(c.cnpj,' ',d.incoming->>'cnpj'),regexp_replace(q,'[^0-9]','','g'))>0) or strpos(review.fold(concat_ws(' ',d.incoming->>'nome',c.payload->>'nome',c.cnpj,d.incoming->>'cnpj')),review.fold(q))>0)
  ), filtered as (select * from matches where coalesce(filters->>'situacao','')='' or status=filters->>'situacao'
    or (filters->>'situacao'='resolvido' and resolved) or (filters->>'situacao'='aberto' and not resolved))
  select jsonb_build_object('resolvidos',(select count(*) from matches where resolved),'pares',(select count(*) from matches),'total',(select count(*) from filtered),'rows',coalesce(jsonb_agg(jsonb_build_object(
   'id',ticket,'nome',incoming->>'nome','municipio',incoming->>'municipio','cnpj',incoming->>'cnpj',
   'entrada',incoming_id,'existente',existing_id,'anterior',prior->>'nome','cidade_anterior',prior->>'municipio',
   'cnpj_anterior',previous,'causa',coalesce(evidence,reason),'situacao',status,'motivo',note,'publicada',published,
   'responsavel',investigator,'analise',analyzed_at,'unidade',incoming->>'matriz_filial','unidade_anterior',prior->>'matriz_filial',
   'razao',incoming->>'razao_social','razao_anterior',prior->>'razao_social','categoria',incoming->>'categoria','categoria_anterior',prior->>'categoria'
  )),'[]')) into result from (select * from filtered order by published desc,
   case when filters->>'ordem'='desc' then lower(incoming->>'nome') end desc,lower(incoming->>'nome'),ticket
   limit n offset (greatest(1,least(page_no,100000))-1)*n) t;
  return result;
 end if;
 return review.panel_list(section,filters,page_no);
end $$;

notify pgrst,'reload schema';
commit;
