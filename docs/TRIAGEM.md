# Triagem inteligente

A fila utiliza apenas lotes do contrato real. O relatório de origem informa competência novembro de 2026 para Seberi, sem verificação independente. O espelho não comprova funcionamento atual. A competência está no campo reference_month do lote original. Novos lotes precisam de referência própria. O mês não é herdado.

1. Entre como administrador e abra Triagem inteligente. A sugestão usa Alta, Seberi, situação 02, CNPJ válido e ausência de rejeição anterior. Apenas pendentes sem ficha, duplicidade impeditiva ou vínculo redundante podem ser aprovados.
2. Ajuste os critérios. Confira exclusões pelo primeiro motivo, contagens independentes de conflitos e rejeições e distribuição da seleção. Os nomes são paginados de 25 em 25. A seleção abrange todas as páginas. Para começar pequeno, desmarque todos e escolha os registros.
3. Para gerar rascunhos marque a opção de criação. Para retornar depois, use Somente aprovados sem ficha. A ficha usa exclusivamente nome fantasia utilizável, município, UF e categoria da triagem. Subcategoria permanece na origem privada. Classes e cidades ausentes podem ser criadas. Sem nome ou categoria utilizável, o candidato pode ser aprovado mas aguarda preenchimento manual. A razão social nunca substitui o nome comercial.
4. Marque a declaração de conferência e confirme. A ação é exclusivamente cadastral. Acompanhe a resposta e confira o histórico. Nada é publicado, verificado ou contatado.

Até 2.000 selecionados por transação. A prévia inclui hash da seleção, critérios, versões dos candidatos, exclusões e administrador. A execução retoma a trava administrativa, reavalia os registros e rejeita prévias divergentes. O recibo privado e a auditoria são gravados na mesma transação. Repetir o mesmo token retorna o recibo sem nova gravação. Um erro SQL desfaz o lote inteiro. Em falha de conexão verifique o histórico antes de prosseguir. Não há desfazer coletivo de aprovações.

## Resolver duplicidades elegíveis

A classificação é heurística. A revisão manual tem precedência quando faltam candidatos independentes, há análise anterior, dependência, decisão, par relacionado ou situação incompatível. CNPJs diferentes impedem a confirmação coletiva. Coincidência de nome, município e categoria pode gerar sugestão provável. Demais casos sem prova suficiente ficam inconclusivos. Raiz igual nunca comprova correspondência.

O peso de preservação considera verificação comercial (8), ficha (6), CNPJ válido (5), vínculos (3), identificação cadastral ativa com razão social (2), nome fantasia (2) e CNAE (1). Não representa probabilidade. Abertura não mede atualidade. A origem fica disponível para análise humana.

Somente dois candidatos distintos com mesmo CNPJ completo válido, mesma unidade, razão social normalizada e município compatíveis, sem impedimentos, com pontuações diferentes, podem entrar no lote. A unicidade atual de CNPJ impede esse cenário na base regular. Zero elegíveis é esperado. Nunca relaxar a chave para obter resultados. O teste positivo simula fontes independentes temporariamente apenas no PostgreSQL em memória e desfaz o cenário.

Revise os pares, desmarque exceções, confira o principal e confirme até 100 por vez. A transação reutiliza resolve_pair, preserva referências privadas, rejeita o secundário e mantém o histórico. Para corrigir, use Duplicidades, filtro resolvido e Reabrir conflito com justificativa. Dependências posteriores podem impedir a reversão.

## Revisão assistida e recuperação

Na tela Resolver duplicidades elegíveis, a revisão assistida abre por padrão. Expanda o par, compare fontes e vínculos, selecione manualmente o principal e edite o motivo. Atestar uma identidade exige evidência independente. Prepare até 50 decisões, confira o resumo e confirme. Pares que compartilham candidatos no mesmo envio ficam bloqueados. Separe-os e reavalie o restante após cada decisão. A prévia individual inclui as revisões dos pares relacionados. O servidor revalida cada decisão, preserva os originais e isola falhas por par. A aba mostra resultados e o histórico mantém o recibo. Use a comparação individual para reabrir uma decisão.

Relatórios e recuperação de aprovações mostra lotes paginados, data, identificador do responsável, registros, decisões, rascunhos e motivos. Uma aprovação nova, ainda inalterada, pode voltar a pendente após justificativa, prévia e confirmação. A recuperação é conservadora. Ficha, acompanhamento, histórico comercial, avaliação ou conflito relacionado bloqueiam a reversão. Lotes antigos sem evidência da versão não podem ser revertidos por essa ferramenta.
