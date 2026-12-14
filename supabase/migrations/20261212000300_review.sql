begin;
-- Interface mínima do futuro painel. Não expõe o payload cadastral inteiro.
create function public.review_queue(after_id text default '', page_size integer default 50)
returns table(id text,nome text,municipio text,uf text,categoria text,prioridade text,possible_duplicate boolean)
language plpgsql stable security invoker set search_path='' as $$
begin
 if not review.has_access() then raise insufficient_privilege; end if;
 return query
 select c.source_id,c.payload->>'nome',c.payload->>'municipio',c.payload->>'uf',
        c.payload->>'categoria',c.payload->>'prioridade',
        exists(select 1 from review.duplicates d where not d.resolved
           and (d.incoming_id=c.source_id or d.existing_id=c.source_id))
 from review.candidates c
 where c.state='pendente' and c.source_id>after_id order by c.source_id
 limit greatest(1,least(page_size,100));
end $$;

-- Aprovação privada nunca cria nem publica uma ficha.
create function public.decide_candidate(candidate_id text, decision text) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if not review.has_access(true) then raise insufficient_privilege; end if;
 if decision is null or decision not in ('aprovado','rejeitado') then raise exception 'Decisão inválida'; end if;
 perform pg_advisory_xact_lock(91387012);
 update review.candidates c set state=decision
 where c.source_id=candidate_id and c.state='pendente'
 and (decision='rejeitado' or not exists(select 1 from review.duplicates d where not d.resolved
  and (d.incoming_id=c.source_id or d.existing_id=c.source_id)));
 if not found then raise exception 'Candidato indisponível ou com conflito pendente'; end if;
end $$;
revoke all on function public.review_queue(text,integer),public.decide_candidate(text,text) from public,anon,authenticated;
grant execute on function public.review_queue(text,integer),public.decide_candidate(text,text) to authenticated;
commit;
