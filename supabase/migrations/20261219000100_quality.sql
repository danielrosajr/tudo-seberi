-- Limitar a seleção antes das junções. Calcular revisões apenas para campos
-- conferidos e as 25 linhas exibidas. Mesmo contrato, permissões e projeção.
create or replace function public.quality_page(filters jsonb default '{}', page_no int default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not review.has_access(true) then raise insufficient_privilege;end if;
 if page_no not between 1 and 10000 or octet_length(filters::text)>4096 then raise sqlstate '22023';end if;
 with selected as materialized (
 select c.ticket,c.payload,c.area,c.priority,c.state,c.conflict,c.listing_id,c.followup,c.brand from review.screen c
 where not c.redundant and c.state<>'rejeitado' and (filters->>'person' is null or c.ticket::text=filters->>'person')
 and (nullif(filters->>'priority','') is null or c.priority=filters->>'priority')
 and (nullif(filters->>'state','') is null or c.state=filters->>'state')
 and (nullif(filters->>'area','') is null or review.fold(c.area)=review.fold(filters->>'area'))
 and (nullif(filters->>'q','') is null or strpos(review.fold(c.payload->>'nome'),review.fold(filters->>'q'))>0)),
 base as materialized (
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
 from selected c left join directory.listings l on l.id=c.listing_id
 left join directory.presentation p on p.listing_id=l.id),
 assessed as materialized (select b.*, array(select distinct k from unnest(b.missing||flags.revisit) k where not k=any(flags.closed)) pending
 from base b cross join lateral (
 select coalesce(array_agg(field) filter(where verdict in ('Não existe','Não se aplica') and f.revision=v.revision and checked_at>=now()-interval '180 days'),'{}') closed,
 coalesce(array_agg(field) filter(where f.revision<>v.revision or checked_at<now()-interval '180 days' or verdict in ('Não verificada','Nova pesquisa')),'{}') revisit
 from review.field_checks f cross join lateral (select revision from review.check_versions x where x.ticket=f.candidate limit 1) v where f.candidate=b.ticket) flags),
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
