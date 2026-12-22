# Etapa 7.8 · Retomar e preencher um cadastro

## Continuar de onde parei

Abra **Assistente de cadastro** e procure a unidade pelo nome e município. Cada linha mostra a etapa, a última atividade no assistente e a ação recomendada. **Retomar cadastro** abre a posição salva. **Resolver pendência** aponta para um requisito anterior que mudou. Em **Fila de revisão**, **Cadastro guiado** também recupera a posição.

A posição é salva ao abrir uma etapa com conexão. Você pode trabalhar em várias unidades, sair e entrar com a mesma conta no mesmo ambiente. Aguarde a indicação **Etapa salva** antes de sair. Se a gravação falhar, confira a conexão e tente novamente. A última abertura prevalece entre abas. A posição não inclui o conteúdo de formulários incompletos. Salve ou descarte a edição antes de sair.

**Visitada** registra navegação. **Requisito atendido** considera os dados atuais. Em identidade, vale a verificação geral registrada nos últimos 180 dias. Em contatos, o indicador aponta um contato ativo, sem validar números ou permissões de publicação. A comparação considera os conflitos registrados. Um perfil ativo exige vínculo e aprovação. Para a etapa editorial, o painel considera descrição, conflitos, revisão, decisão e validade da autorização.

Nas etapas 2 e 8, **Marcar etapa como revisada** guarda uma lembrança pessoal da conferência da versão atual. Alterações na identidade ou na versão dos dados avaliados, respectivamente, invalidam a marca. Ela é opcional e nunca aprova informações. Ao mesclar, a lista reúne as visitas e aponta ao principal. As referências privadas do secundário permanecem na origem e não são transferidas.

## Criar ou localizar o perfil comercial

1. Na etapa 6, confira os rascunhos disponíveis na cidade. Para vincular um existente, confira a unidade e justifique. Se já houver vínculo, abra o perfil.
2. Se faltar um perfil, clique em **Criar perfil comercial**. Confira as sugestões locais ou digite o nome que a empresa usa, a categoria, a cidade e a UF. O nome público é independente da razão social.
3. Clique em **Salvar**. Confira a unidade e possíveis coincidências na mesma cidade por nome, endereço, telefone ou WhatsApp. Ausência de resultado não descarta duplicidade. Se houver dúvida, volte e investigue. Confirme unidades distintas apenas com evidência.
4. **Confirmar** cria e vincula o rascunho em uma transação. O vínculo é permanente no painel. Confira o resultado no assistente antes de preencher os demais dados. Se a conexão cair, consulte o cadastro antes de repetir.

## Importar ou sugerir dados

Dentro de cada formulário, abra **Importar ou sugerir dados**. As sugestões locais indicam a origem. Para texto externo, escolha a fonte e cole apenas informações comerciais da própria empresa ou de fonte com licença compatível. Use um campo por linha ou um objeto JSON. Exemplo fictício

```json
{
  "nome": "Padaria Aurora",
  "razao_social": "Aurora Exemplo Ltda.",
  "nomes_alternativos": ["Pães Aurora", "Aurora Padaria"],
  "bairro": "Centro",
  "horarios": {"Segunda": "08:00-12:00, 14:00-18:00"}
}
```

Também é possível colar um cartão vCard em texto simples. O leitor reconhece FN, ADR, TEL, X-WHATSAPP, URL, EMAIL e GEO. Use um cartão por vez, em texto sem codificação especial e com um valor por campo. Confira o nome da empresa, pois FN pode identificar uma pessoa. Não importe agenda pessoal. O limite é 16 mil caracteres.

| Onde abrir | O que comparar |
|---|---|
| Etapa 2, Revisar dados cadastrais | CNPJ, razão social e nomes alternativos |
| Etapa 6 ou Editar perfil | Nome, categoria, município, UF, endereço, CEP, telefone, WhatsApp, site e descrição |
| Endereço, links, horários, características e imagens | Bairro, número, complemento, e-mail, Instagram, Facebook, outra rede e horários por dia |
| Referências privadas de consulta | Localização informada pelo estabelecimento, inclusive coordenadas |

Cole novamente para cada destino. **Comparar sugestões** mostra os campos reconhecidos no formulário aberto. Uma categoria ambígua precisa de escolha manual. Marque os valores desejados, clique em **Aplicar ao formulário**, confira os campos e salve. O texto integral é temporário. Os valores selecionados usam os mesmos controles e a auditoria da gravação manual. A escolha de fonte no comparador não substitui evidência nem autorização. Não use a categoria para deduzir produtos ou serviços.

## Referências e serviços externos

Cada conta pode guardar um link de consulta e uma localização privada por unidade. A alteração substitui a referência pessoal. Use somente endereços HTTPS do Maps, inclusive share.google e maps.app.goo.gl. Confira o destino e evite dados pessoais. **Abrir referência original** inicia uma aba externa sem enviar o endereço do painel. O serviço externo recebe a navegação e pode redirecionar o navegador. O painel não expande nem valida o destino final de links curtos.

A [documentação de Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) permite abrir links sem chave de API. Os [termos da plataforma](https://cloud.google.com/maps-platform/terms) restringem extração e reutilização de conteúdo. Por isso não há leitura de páginas, coleta de fotos, geocodificação, busca automática ou contratação de API. Não copie informações do Maps para o importador. Uma integração futura precisa de avaliação de licença, atribuição, armazenamento, privacidade e custos.

## Operação e testes

A migração 20261223000100 acrescenta review.progress, com RLS e sem acesso direto pelos clientes, e as funções administrativas assistant_progress e assistant_profile. O contrato progress-1 obtém a conta da sessão ativa no banco local. O projeto separa ambientes. Posições e referências pessoais não integram a ficha, o catálogo ou a trilha comercial compartilhada. A prévia de criação vincula conta, candidato, versão, dados e coincidências à confirmação. Mudanças exigem nova conferência.

Antes de migrar um ambiente persistente, confirme destino, versões, autorização específica e [backup cifrado verificado](CONTINUIDADE.md). Não use reset. A migração não recupera posições perdidas de sessões antigas. A retomada começa quando a unidade é aberta na nova versão.

Execute os testes de sugestões e progresso, o fluxo de navegador e a restauração em projetos descartáveis com credenciais fictícias. Confira a navegação no laboratório editorial. Nunca use uma empresa real para testar gravações.

### Recuperação de cópia

Depois de uma restauração lógica, a versão interna de uma linha do PostgreSQL pode mudar. A posição e o histórico devem permanecer, mas só considere vigente uma autorização da mesma revisão dentro da validade. Confira novamente pendências e permissões antes de qualquer divulgação. O ensaio descartável compara a revisão recuperada com a decisão histórica e valida separadamente o retorno ao roteiro.
