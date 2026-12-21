begin;
create or replace function public.work_list(section text, filters jsonb default '{}', page_no int default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare period text:=filters->>'periodo';
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 return (with items as (
  select w.id,w.kind tipo,w.state estado,w.data dados,w.candidate candidato,coalesce(c.listing_id,w.listing) ficha,w.owner_id responsavel,
   w.at_time data,w.updated::text versao,u.email autor,coalesce(c.payload->>'nome',l.nome) nome,
   case when w.kind='agenda' and w.state='ativo' and w.at_time<now() then 'Atrasado' end aviso
  from review.work w join auth.users u on u.id=w.owner_id
  left join review.candidates c on w.candidate=c.ticket left join directory.listings l on l.id=w.listing
  where w.kind in ('agenda','interacao','contato','pedido') and
  ((section='empresa' and w.candidate=(filters->>'id')::uuid) or (section in ('agenda','pedido') and w.kind=section))
  and (coalesce(filters->>'estado','')='' or w.state=filters->>'estado')
  and (coalesce(filters->>'ativas','')<>'sim' or exists(select from review.pipeline v where v.ticket=w.candidate and v.base='real' and v.state<>'rejeitado'))
  and (coalesce(filters->>'assunto','')='' or w.data->>'assunto'=filters->>'assunto')
  and (coalesce(period,'')='' or (w.kind='agenda' and w.state='ativo' and case period when 'Hoje' then
    (w.at_time at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date
    when 'Futuros' then w.at_time>=now() when 'Atrasados' then w.at_time<now() else false end))
 ), filtered as (select * from items where coalesce(filters->>'q','')='' or strpos(review.fold(nome),review.fold(filters->>'q'))>0)
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce(jsonb_agg(t),'[]')) from
 (select * from filtered order by case when section='agenda' then data end,data desc,id
 limit 15 offset (greatest(1,least(page_no,100000))-1)*15) t);
end $$;

-- O espelho importado permanece intacto. A coluna cnpj mantém a restrição UNIQUE.
alter table review.candidates add column manual_identity jsonb;
-- Só rascunhos livres e sem decisões editoriais. Nunca transferir uma ficha.
create view review.available_drafts as
select l.id,l.nome,m.nome municipio,m.uf,l.endereco,k.nome categoria,l.xmin::text revision
from directory.listings l join directory.cities m on m.id=l.city_id
join directory.categories k on k.id=l.category_id
where not l.publicar and not l.archived and l.verificacao='pendente'
 and not exists(select from review.candidates c where c.listing_id=l.id)
 and not exists(select from review.editorial_events e where e.listing=l.id);
revoke all on review.available_drafts from public,anon,authenticated;

create function public.assistant_read(person uuid, page_no int default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a review.population;
begin
 if not review.has_access(true) or review.session_level()='operator' then raise insufficient_privilege; end if;
 select * into strict a from review.population where ticket=person;
 if page_no=-1 then
  return (select coalesce(jsonb_agg(d order by d.nome,d.id),'[]') from review.available_drafts d
   where a.base='real' and a.state='aprovado' and a.listing_id is null and d.uf=a.payload->>'uf'
    and review.fold(d.municipio)=review.fold(a.payload->>'municipio'));
 end if;
 if page_no=0 then
  return jsonb_build_object('contract','cadastro-1','manual',(select manual_identity from review.candidates where ticket=person),
   'original',a.payload->>'cnpj','history',(select coalesce(jsonb_agg(h),'[]') from
    (select happened_at,after_row->'manual_identity' changes,after_row->>'cnpj' cnpj from review.history
     where entity='review.candidates' and after_row->>'source_id'=a.source_id
     and after_row->'manual_identity'->>'at' is not null and after_row->'manual_identity' is distinct from before_row->'manual_identity'
     order by happened_at desc limit 10) h));
 end if;
 if page_no not between 1 and 10000 then raise sqlstate '22023'; end if;
 return (select coalesce(jsonb_agg(p),'[]') from (
  select c.ticket,c.payload->>'nome' nome,c.payload->>'nome_fantasia' fantasia,c.payload->>'razao_social' razao,
   x.manual_identity->>'alias' alias,x.manual_identity->>'razao' legal,l.nome comercial,
   coalesce(l.endereco,c.payload->>'endereco') endereco,c.cnpj, x.xmin::text versao
  from review.population c join review.candidates x using(ticket)
  left join directory.listings l on l.id=c.listing_id
  where c.base=a.base and c.ticket<>person and c.state<>'rejeitado'
   and c.payload->>'uf'=a.payload->>'uf' and review.fold(c.payload->>'municipio')=review.fold(a.payload->>'municipio')
   and not exists(select from review.duplicates d where
    (d.incoming_id=a.source_id and d.existing_id=c.source_id) or (d.existing_id=a.source_id and d.incoming_id=c.source_id))
  order by c.ticket limit 250 offset (page_no-1)*250) p);
end $$;

create function public.assistant_write(person uuid, seen text, changes jsonb, contract text) returns text
language plpgsql security definer set search_path='' as $$
declare a review.candidates; b review.candidates; tax text; m jsonb;
begin
 perform review.lock_admin();
 if review.session_level()='operator' then raise insufficient_privilege; end if;
 if contract is distinct from 'cadastro-1' or changes is null or jsonb_typeof(changes)<>'object'
  or octet_length(changes::text)>5000 or exists(select from jsonb_each(changes) where jsonb_typeof(value)<>'string')
 then raise sqlstate '22023'; end if;
 select * into a from review.candidates where ticket=person and xmin::text=seen and state<>'rejeitado' for update;
 if not found then raise sqlstate '40001'; end if;
 if changes ? 'listing' then
  if changes-array['listing','revision','reason']<>'{}' or coalesce(length(btrim(changes->>'reason')),0) not between 3 and 300
   then raise sqlstate '22023'; end if;
  perform 1 from directory.listings where id=changes->>'listing' for update;
  if a.state<>'aprovado' or a.listing_id is not null or not exists(
    select from review.screen c join review.available_drafts d on d.id=changes->>'listing'
    where c.ticket=person and not c.redundant and not c.conflict and d.revision=changes->>'revision'
     and d.uf=a.payload->>'uf' and review.fold(d.municipio)=review.fold(a.payload->>'municipio'))
   then raise sqlstate '40001'; end if;
  update review.candidates set listing_id=changes->>'listing' where ticket=person;
  insert into review.history(entity,action,after_row) values('review.candidates','VINCULAR',
   jsonb_build_object('source_id',a.source_id,'listing_id',changes->>'listing','note',changes->>'reason'));
  return 'vinculado';
 end if;
 if changes ? 'other' then
  select * into b from review.candidates where ticket=(changes->>'other')::uuid and xmin::text=changes->>'revision'
   and ticket<>person and state<>'rejeitado' for update;
  if not found or not exists(select from review.population x join review.population y on x.base=y.base
   where x.ticket=person and y.ticket=b.ticket and x.payload->>'uf'=y.payload->>'uf'
   and review.fold(x.payload->>'municipio')=review.fold(y.payload->>'municipio'))
   or exists(select from review.duplicates d where
    (d.incoming_id=a.source_id and d.existing_id=b.source_id) or (d.existing_id=a.source_id and d.incoming_id=b.source_id))
  then raise sqlstate '40001'; end if;
  insert into review.duplicates(batch_id,incoming_id,existing_id,reason,incoming,evidence)
   values(a.batch_id,a.source_id,b.source_id,'nome',a.payload||jsonb_build_object('cnpj',a.cnpj),'Semelhança indicada para conferência manual');
  return 'aberto';
 end if;
 if changes-array['cnpj','alias','razao','source','reason']<>'{}' or not changes ?& array['cnpj','alias','razao','source','reason']
  or length(btrim(changes->>'source')) not between 3 and 300 or length(btrim(changes->>'reason')) not between 3 and 300
  or length(changes->>'alias')>150 or length(changes->>'razao')>200 then raise sqlstate '22023'; end if;
 tax:=nullif(changes->>'cnpj','');
 if tax is distinct from a.cnpj and (tax is null or review.valid_cnpj(tax) is not true or a.state<>'pendente'
  or a.listing_id is not null or exists(select from review.duplicates where a.source_id in (incoming_id,existing_id)))
 then raise sqlstate '22023'; end if;
 m:=(changes-'cnpj')||jsonb_build_object('actor',auth.uid(),'at',clock_timestamp(),'previous',a.cnpj);
 update review.candidates set manual_identity=m,cnpj=tax where ticket=person;
 return 'registrado';
end $$;
revoke all on function public.assistant_read(uuid,int), public.assistant_write(uuid,text,jsonb,text) from public,anon;
grant execute on function public.assistant_read(uuid,int), public.assistant_write(uuid,text,jsonb,text) to authenticated;

create or replace function review.side(candidate_id text, fallback jsonb default null) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object(
 'ticket',c.ticket,'nome',p->>'nome','fantasia',p->>'nome_fantasia','razao',p->>'razao_social',
 'cnpj',coalesce(c.cnpj,p->>'cnpj'),'cidade',concat_ws(' / ',p->>'municipio',p->>'uf'),'categoria',coalesce(c.classification,p->>'categoria'),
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
notify pgrst,'reload schema';
commit;
