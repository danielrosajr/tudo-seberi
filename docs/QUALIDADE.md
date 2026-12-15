# Qualidade cadastral e próximas ações

A população considera candidatos reais não rejeitados e exclui redundantes. Os cartões e grupos contam o conjunto filtrado por nome, categoria, prioridade e situação. A tabela combina as pendências escolhidas e o grupo de ação com paginação de 25. Clique novamente no indicador para remover o filtro. Para revisar, siga o atalho da ação até o candidato ou par.

Os indicadores medem presença de valores. Ausência de registro não prova inexistência. Em Escolher colunas, habilite o dado e clique na célula para registrar uma avaliação privada com fonte, responsável e data. Confirmação exige valor presente. Não existe e Não se aplica exigem valor ausente. A revisão fica desatualizada após 180 dias ou mudança de versão do candidato, ficha, complemento ou ofertas. Essa avaliação não publica nem modifica o perfil. Use o seletor Indicadores para alternar entre ausência bruta e pendências efetivas. A primeira mede conteúdo ausente mesmo quando houve justificativa. A segunda desconta “Não existe” e “Não se aplica” válidos e inclui avaliações vencidas ou explicitamente não verificadas. A coluna mantém o estado registrado. Verificação e conflitos continuam independentes.

| Indicador | Pesos |
|---|---|
| Cadastro | Nome de origem 35, categoria 30, município 25, origem 10 |
| Comercial | Ficha 40, ao menos um contato 35, endereço ou atendimento 25 |
| Perfil | Ficha 50, descrição 30, ao menos um contato 20 |

Sem ficha os dois últimos indicadores valem zero. CNPJ, redes sociais, site e imagens são opcionais. Os pesos estão centralizados em quality_page e devem ser alterados por migration. Uma pontuação de 100% mede preenchimento. A verificação comercial e sua atualidade são independentes. Sem data significa atualidade desconhecida.

A fila prioriza alta prioridade, agenda ativa, ausência de conflito e completude. A próxima ação é uma sugestão. Verifique sempre a autorização para divulgar antes de publicar. A pesquisa externa exige ação explícita e usa apenas o nome fantasia e o tema solicitado. Registre fonte e evidências no acompanhamento privado.

Desde a etapa 6.2, os pontos comerciais e de perfil consideram pendências efetivas. Encerrar uma pendência por inaplicabilidade não cria dados comerciais. A fila só sugere publicação para candidato aprovado, ficha existente e não arquivada nem publicada, sem conflito, com verificação comercial datada e não vencida. A autorização de divulgação continua obrigatória ao publicar.

## Edição rápida

Nome fantasia é o dado de origem. Nome comercial é o nome editável na ficha. A edição rápida exige candidato aprovado com rascunho ativo. Para incluir fotos ou ofertas, abra a seção da ficha pelo campo correspondente. Alterações em perfis publicados seguem o fluxo da ficha.

A função quick_edit bloqueia a ficha, compara a revisão, usa panel_write ou profile_edit e registra check_field na mesma transação. Erros desfazem ambas as etapas. Preencher mantém a avaliação inicial “Não verificada”. Solicitar nova pesquisa mantém a pendência na fila, sem criar compromisso. Uma nova revisão da ficha pode tornar avaliações de outros campos desatualizadas. Consulte a fonte antes de reconfirmar.
