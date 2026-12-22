# Preparar um estabelecimento pelo assistente

Na [Fila de revisão](http://127.0.0.1:5174/#/admin/fila), procure a empresa. Confira o município na linha e escolha **Cadastro guiado**. Use **Guia rápido** para ver a primeira ação de uma página ou **Central de ajuda** para pesquisar.

**Avançar** muda a posição no roteiro. Os registros só mudam nas confirmações de cada formulário. Salve antes de sair. Para voltar, abra **Assistente de cadastro → Retomar nesta aba**. O painel consulta os dados atuais e recupera a última empresa e etapa da conta nesta aba. A posição pode se perder se você fechar a aba ou bloquear o armazenamento da sessão. Edições sem salvar não sobrevivem à recarga. Se a sessão expirar durante a edição, entre novamente com a mesma conta em até 15 minutos na mesma aba.

## Roteiro

1. **Identidade.** Em Conferir e registrar verificação, compare fonte, nome e unidade. Se só tiver indícios, registre o que falta e a próxima ação.
2. **CNPJ.** Confira o espelho histórico. A falta de CNPJ não impede continuar. Para corrigir, indique fonte e motivo. A razão social revisada e o nome alternativo são privados. O número atual deve ser válido e único. Só pode mudar em um pendente sem ficha ou pares anteriores. Se já houver vínculo, pare e investigue.
3. **Duplicidades.** Use Procurar nomes semelhantes. Confira as evidências e as filiais. Abrir um conflito pode retirar uma ficha do guia e suspender aprovações. Não confirme se não tiver certeza. No comparador, use Investigar se faltar prova. Confira a prévia antes de decidir. Uma correspondência pode rejeitar o secundário.
4. **Contatos.** No histórico, registre apenas contatos autorizados para uso comercial. Se aguarda resposta, marque um compromisso de retorno. A data do contato não gera atraso. Abrir WhatsApp abre a conversa sem enviar mensagem.
5. **Aprovação cadastral.** Resolva os conflitos e confira a unidade antes de confirmar. O resultado permite preparar uma ficha privada.
6. **Vínculo.** Abra a ficha já vinculada. Se não houver, verifique se existe um rascunho livre da mesma unidade. A vinculação exige justificativa, é exclusiva e não pode ser desfeita pelo painel. Na dúvida, pare. Quando não existir ficha, crie uma em branco pelo candidato. Salvar cria o vínculo.
7. **Ficha.** Em Editar, informe nome, cidade, UF e categoria. Complete os demais dados confirmados, perfil e ofertas. Feche a ficha para voltar ao roteiro.
8. **Pendências.** Avalie cada falta com sua fonte. Use Não existe ou Não se aplica somente para ausências comprovadas. Não verificada mantém a necessidade de conferir.
9. **Autorização.** Sem prova, salve o progresso e pare. Um novo rascunho suspende a aprovação anterior. Quando houver permissão, confira campos e validade antes de registrar.
10. **Prévia.** Compare a ficha com a autorização. Aprove somente a revisão conferida. A preparação termina na aprovação privada. Se houver retirada de permissão, revogue na central.

Para trabalhar com poucos itens, use [Próximas ações](http://127.0.0.1:5174/#/admin/acoes) e **O que fazer agora?**. Os grupos de até três seguem a ordenação e os filtros da página. Um compromisso pode ser futuro. Confira a data antes de retornar contato.

## Contratos e validação

O painel 7.6 mantém o contrato geral 20261216000100. A migração local 20261221000100 acrescenta o contrato administrativo cadastro-1. Antes de aplicá-la em qualquer instalação persistente, confirme autorização específica, destino, versões, janela sem gravações e [cópia protegida verificada](CONTINUIDADE.md). Não use reset. Sem a extensão, o assistente usa a verificação manual e os conflitos existentes. Correções estruturadas, busca ampliada e vinculação de rascunhos livres dependem da extensão. A interface também filtra avisos incorretos de atraso em bancos anteriores.

A busca compara, sob demanda, candidatos não rejeitados da mesma base, município e UF. Ignora pares existentes nos dois sentidos. Compara nomes de origem, fantasia, razão social, nomes revisados e ficha. Normaliza acentos, pontuação, plurais simples e abreviações conhecidas. Tolera uma edição ou transposição em palavras de pelo menos quatro letras. A razão entre o dobro dos termos correspondentes e o total das duas listas orienta o grau apresentado. Consulte Confiança de semelhança na ajuda. Não é uma probabilidade. Endereço igual com número reforça a indicação. Raiz comum pode significar filiais. A busca não cobre todos os apelidos ou erros possíveis.

Use a suíte em memória e o [ensaio descartável com navegador](CONTINUIDADE.md). Com Playwright disponível no NODE_PATH, `TEST_ASSISTANT_ONLY=1 npm run test:local --prefix tools/backend` restringe o ensaio ao cadastro guiado. Não combine esse modo com recuperação. O laboratório editorial persistente é usado para navegação sem aplicar a migração.

## Cadastros com histórico

Em Duplicidades, abra a [Central de mesclagem](MESCLAGEM.md). Confira os vínculos antes de escolher o principal. Em caso de dúvida, mantenha o par em investigação.
