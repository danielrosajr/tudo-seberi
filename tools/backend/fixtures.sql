-- Somente leitura. Mesmo correspondências fortes não autorizam apagar o histórico.
begin read only;
with evidence as (
 select c.ticket,c.state,c.listing_id,
  (u.email ~ '^admin-fixture-[0-9a-f-]{36}@example[.]com$'
   and exists(select from review.history h where h.actor=b.created_by and h.action='INSERT'
     and h.entity='review.candidates' and h.after_row->>'ticket'=c.ticket::text)
   and ((c.source_id ~ '^fixture-[0-9a-f-]{36}(-2)?$'
    and c.payload->>'interno'='restrito' and c.payload->>'municipio'='Fictício')
    or (c.payload->>'nome' ~ '^Teste UI [0-9a-f-]{36}$' and c.payload->>'municipio'='Teste'))
   and c.cnpj is null) as probable
 from review.candidates c join review.batches b on b.id=c.batch_id
 left join auth.users u on u.id=b.created_by
)
select case when probable then 'Indícios de teste antigo' else 'Origem não comprovada' end origem,
 count(*) candidatos,count(listing_id) vinculados,0 elegiveis_para_exclusao
from evidence group by 1;
rollback;
