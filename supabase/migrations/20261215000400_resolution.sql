begin;
create function review.side(candidate_id text, fallback jsonb default null) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object(
 'ticket',c.ticket,'nome',p->>'nome','fantasia',p->>'nome_fantasia','razao',p->>'razao_social',
 'cnpj',p->>'cnpj','cidade',concat_ws(' / ',p->>'municipio',p->>'uf'),'categoria',coalesce(c.classification,p->>'categoria'),
 'subcategoria',p->>'subcategoria','cnae',p->>'cnae_principal','secundarios',p->>'cnaes_secundarios',
 'unidade',p->>'matriz_filial','fonte',p->>'origem','prioridade',p->>'prioridade','cadastro',p->>'situacao_cadastral',
 'revisao',coalesce(c.state,'Somente entrada de lote'),'pendencias',p->>'pendencias','abertura',p->>'abertura',
 'ficha',l.nome,'publicacao',case when l.publicar then 'Publicada' when l.archived then 'Arquivada' when l.id is not null then 'Rascunho' end,
 'verificacao',c.followup->>'etapa','nota',c.internal_note,'nota_decisao',c.note,'versao',c.xmin::text,'versao_ficha',l.xmin::text,
 'dependencias',array_remove(array[
  case when c.listing_id is not null then 'Ficha vinculada' end,
  case when c.followup is not null then 'Acompanhamento comercial' end,
  case when exists(select from review.work w where (w.candidate=c.ticket or w.listing=l.id)
    and w.kind in ('pedido','contato','interacao','agenda')) then 'Histórico comercial ou solicitação' end,
  case when exists(select from review.work w where w.kind='duplicado' and w.state='ativo'
    and w.data->>'principal'=c.ticket::text) then 'Já é principal em outra decisão' end],null))
 from (values(1)) dummy(n) left join review.candidates c on c.source_id=candidate_id
 left join directory.listings l on l.id=c.listing_id
 cross join lateral (select coalesce(c.payload,fallback) p) v
$$;
revoke all on function review.side(text,jsonb) from public,anon,authenticated;

create function public.resolve_pair(pair uuid, choice text default 'consultar', keep_id uuid default null,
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
-- A RPC legada não pode aprovar o secundário nem bloquear o principal escolhido.
create or replace function public.decide_candidate(candidate_id text,decision text,justification text default '')
returns void language plpgsql security definer set search_path='' as $$
begin
 perform review.lock_admin();
 if decision='rejeitado' and coalesce(length(btrim(justification)),0) not between 3 and 1000 then raise exception 'Informe o motivo'; end if;
 if exists(select from review.work w join review.candidates c on c.ticket::text=w.data->>'principal'
   where c.source_id=candidate_id and w.kind='duplicado' and w.state='ativo' and decision='rejeitado')
 then raise exception 'Reabra a correspondência antes de rejeitar o principal'; end if;
 if decision='aprovado' and exists(select from review.duplicates d where incoming_id=candidate_id and resolution='mesmo'
   and not exists(select from review.work w where w.kind='duplicado' and w.state='ativo' and w.data->>'par'=d.ticket::text))
 then raise exception 'Revise a correspondência anterior'; end if;
 perform review.decide_candidate(candidate_id,decision);
 if btrim(justification)<>'' then update review.candidates set note=justification where source_id=candidate_id; end if;
end $$;

create function review.guard_rejection() returns trigger language plpgsql set search_path='' as $$
begin
 if new.state='rejeitado' and old.state<>'rejeitado' and exists(select from review.work w where
  (w.candidate=new.ticket and w.kind in ('agenda','interacao','pedido','contato')) or
  (w.kind='duplicado' and w.state='ativo' and w.data->>'principal'=new.ticket::text))
 then raise exception 'Existem vínculos comerciais ou uma correspondência principal'; end if;
 return new;
end $$;
revoke all on function review.guard_rejection() from public,anon,authenticated;
create trigger protect_rejection before update of state on review.candidates for each row execute function review.guard_rejection();

alter function public.panel_write(text,jsonb) rename to write_v5;
alter function public.write_v5(text,jsonb) set schema review;
revoke all on function review.write_v5(text,jsonb) from public,anon,authenticated;
create function public.panel_write(operation text,entry jsonb) returns text language plpgsql security definer set search_path='' as $$
declare c review.candidates; v text;
begin
 perform review.lock_admin();
 if operation='resolver' then raise exception 'Use a comparação com prévia'; end if;
 if operation in ('recuperar','nota','acompanhar') then
  select x.* into c from review.candidates x where x.ticket=(entry->>'id')::uuid for update;
  if not found or entry->>'versao' is distinct from (select xmin::text from review.candidates where ticket=c.ticket) then raise exception 'Cadastro alterado. Atualize a fila'; end if;
  if operation='recuperar' then
   if c.state<>'rejeitado' or c.listing_id is not null or coalesce(length(btrim(entry->>'motivo')),0) not between 3 and 1000
    or exists(select from review.work where candidate=c.ticket and kind in ('duplicado','interacao','agenda','pedido','contato') and state='ativo')
   then raise exception 'Confira o motivo e os vínculos. Para duplicados, reabra a correspondência'; end if;
   update review.candidates set state='pendente',note='Recuperado · '||(entry->>'motivo') where ticket=c.ticket;
   return c.ticket::text;
  end if;
 end if;
 return review.write_v5(operation,entry-'versao');
end $$;
revoke all on function public.resolve_pair(uuid,text,uuid,text[],text,text),public.panel_write(text,jsonb) from public,anon;
grant execute on function public.resolve_pair(uuid,text,uuid,text[],text,text),public.panel_write(text,jsonb) to authenticated;
commit;
