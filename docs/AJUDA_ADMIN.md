# Como usar a ajuda do Tudo Seberi

Use **Guia rápido** para iniciar uma tarefa ou siga o [Assistente de cadastro](ASSISTENTE.md) para preparar uma unidade por vez.

Para experimentar, use o [laboratório fictício](http://127.0.0.1:5574/). Não faça ensaios em registros reais. No topo de cada módulo há um resumo, um tutorial e uma busca.

- **Como utilizar esta página?** destaca uma parte da tela por vez. Leia o motivo, a instrução e o que conferir depois. Use Voltar, Avançar, Reiniciar e Encerrar. O tutorial nunca clica, confirma ou preenche por você.
- **Entender os indicadores e termos desta tela** explica os critérios no contexto do módulo. Uma mesma palavra pode ter outro sentido em outra tela.
- **Central de ajuda** pesquisa procedimentos e termos sem trocar de página. Combine palavras e escolha um módulo para reduzir os resultados. A pesquisa aceita palavras sem acentos. Em detalhes e comparações, use **Consultar ajuda sem sair**. Escolha Todos os módulos se quiser ampliar a consulta.
- **Ajuda** junto a um campo abre um exemplo. Confira o aviso de obrigatoriedade antes de salvar. Um exemplo fictício não é um valor sugerido para o cadastro.
- Use Tab ou Shift+Tab para mover o foco e Enter para abrir. Escape fecha a central ou encerra o tutorial quando o foco está nele. Confira o texto junto às cores. Em telas pequenas, role a orientação para ler o final.
- Se o alvo não estiver disponível, confira o aviso do tutorial, seus filtros, os registros disponíveis e a permissão da conta. A orientação não concede acesso. Salve o progresso antes de trocar de módulo ou atualizar a página.

## Exemplos para praticar

| Dúvida | Pesquisa | O que conferir |
|---|---|---|
| Posso aprovar agora? | aprovar candidato | Se há conflito ou se falta conferir a origem |
| Duas padarias têm o mesmo nome | confirmar duplicidade | A unidade e os vínculos antes de escolher o principal |
| O estabelecimento não oferece serviços | inaplicável | Se há confirmação suficiente para encerrar essa pendência |
| Por que o perfil tem 100%? | perfil porcentagem | Quais pendências entram no cálculo e se a autorização existe |
| Combinei uma visita | compromisso | Responsável, horário e registro ativo na Agenda |
| A empresa retirou a permissão | autorização revogada | Decisão registrada e retirada da distribuição local |
| A conexão caiu durante a gravação | gravidade alta | Histórico da operação antes de tentar novamente |

## Manutenção e testes

A interface continua na versão em preparação 0.3.0. O contrato de dados não mudou. O tutorial é local, com textos estáticos pré-compilados e sem envio de termos pesquisados. Somente a dispensa da dica usa armazenamento local por origem, conta e página. A Central de ajuda não consulta perfis ou evidências.

Os roteiros estão em `tools/backend/admin/lessons.js`. Cada passo define seletor, objetivo, instrução e resultado ou recuperação. O componente `guide.js` integra busca, destaque e teclado. O glossário está em `terms.js` e as explicações de formulário em `hints.js`. Os módulos usam o mesmo conteúdo localmente e na busca. Confira também as regras de orientação do AGENTS.md.

| Assunto | Referência de manutenção |
|---|---|
| Origem e prioridade importada | registry/prepare.py, migrations registry e commercial |
| Indicadores comerciais e agenda | work_stats, work_list, review.pipeline e admin/work.js |
| Duplicidades e lotes | review.strength, pair_batch, resolve_pair, assisted_review, smart_batch e undo_approval |
| Qualidade e próximas ações | quality_page, versões quick e quality, e admin/intelligence.js |
| Publicação | admin/editorial.js, admin/publication.js e editorial/service.mjs |
| Diagnóstico | src/errors.js e admin/support.js |

Execute `npm test --prefix tools/backend` para validar a pré-compilação, a correspondência entre rotas e procedimentos e a busca. A suíte de integração do projeto descartável com TEST_BROWSER=1 cobre as operações com dados fictícios. Para verificar a navegação com o laboratório editorial já iniciado, Chrome e playwright-core disponíveis, rode `node tools/backend/test-help.mjs` na raiz. O teste lê apenas o acesso sintético local, percorre os roteiros por teclado, confere o destaque, pesquisa sem acentos e abre ajuda sobre uma ficha nova sem gravá-la. Não habilita coleta nem altera permissões.

## Cadastros com histórico

Em Duplicidades, abra a [Central de mesclagem](MESCLAGEM.md). Confira os vínculos antes de escolher o principal. Em caso de dúvida, mantenha o par em investigação.

## Retomada e sugestões

Consulte o [roteiro da etapa 7.8](CONTINUIDADE_CADASTRO.md). Demonstre a diferença entre abrir uma etapa e confirmar uma informação. Confira o retorno ao principal e a preservação dos campos não selecionados. Não abra links externos durante os ensaios.
