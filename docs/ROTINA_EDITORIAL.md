# Preparação privada do catálogo de Seberi

## Antes de começar

Para seguir uma empresa por vez e retomar a etapa nesta aba, use o [Assistente de cadastro](ASSISTENTE.md).

Em 19/12/2026, a operação local e a homologação chegaram a 18 migrações. A Central de Publicação está habilitada para preparação privada na operação. A migração editorial passou para `supabase/migrations` sem alteração do SQL aplicado. O comentário inicial descreve a fase de laboratório. Não reaplique o arquivo manualmente.

Se o painel estiver fechado e o Supabase local já estiver em execução, rode `npm run admin --prefix tools/backend` na raiz do projeto. Aguarde a mensagem de início e mantenha o terminal aberto. Se a central estiver indisponível ou o ambiente indicar dados fictícios, pare e confira o endereço e a versão antes de editar.

## Uma empresa de cada vez

1. Entre no [painel operacional](http://127.0.0.1:5174/). Confira o ambiente antes de preencher. Para praticar, use somente a [homologação fictícia](http://127.0.0.1:5374/) ou o [laboratório](http://127.0.0.1:5574/).
2. Abra a [fila de prioridade alta](http://127.0.0.1:5174/#/admin/fila?base=real&prioridade=Alta&situacao=pendente). Confira a cidade e selecione uma empresa. A prioridade é importada. Ela não confirma que o negócio está ativo.
3. Confira nome, unidade, município, origem, histórico e vínculos. Se houver conflito, abra **Duplicidades**. Para filiais distintas, escolha **São distintos**. Se faltar prova, escolha **Investigar**. Confirmar correspondência mantém o principal e rejeita o secundário. Confira ambos na prévia.
4. Em **Comercial**, abra a empresa e registre a conversa em **Interação**. Para visitar, crie também um **Compromisso** com dia, hora, responsável e assunto. Confira a **Agenda**. Após a visita registre o resultado e atualize a verificação manual com a fonte e os fatos confirmados. Mantenha contatos privados fora da ficha.
5. Se a identidade estiver comprovada, decida individualmente sobre a aprovação cadastral. Abra a ficha vinculada ou use **Criar ficha em branco**. Preencha apenas informações comerciais confirmadas, descrição, horários, ofertas e imagens permitidas. Use **Qualidade cadastral** e **Próximas ações** para conferir o que falta. Não use **Publicar** para preparar o catálogo estático.
6. Abra **Revisar autorização e publicação**. Confira os seis itens e a prévia. Se precisar interromper, use **Salvar progresso**. Salvar novo rascunho suspende a aprovação anterior.
7. Quando houver permissão comprovada, registre responsável, método, data, referência privada do documento e eventual vencimento. Marque somente os campos permitidos. Confirme separadamente contatos comerciais, direitos sobre a capa e indexação. Confira se a autorização cobre nome, categoria, município e UF. Sem essa permissão, pare. Não cole o documento ou a conversa no campo de referência.
8. Use **Registrar autorização**. Leia a prévia novamente antes de **Aprovar ficha**. A preparação operacional termina em **Pronta**. Geração de arquivos, exportação e envio externo permanecem bloqueados na central operacional.
9. Ao fim do dia, compare **Visão geral**, **Agenda** e os indicadores da central. Retome fichas incompletas, vencidas ou alteradas. Se a permissão for retirada, registre o motivo e revogue imediatamente. Confira o histórico. A revogação não apaga arquivos de versões anteriores.

## Ambientes e limites

| Ambiente | Painel | API e banco | Uso |
|---|---:|---|---|
| Operação | 5174 | 54321 e 54322 | Preparação privada habilitada |
| Homologação | 5374 | 56321 e 56322 | Revisão e geração de ensaio com dados fictícios |
| Laboratório | 5574 | 57321 e 57322 | Cenários fictícios e versões próprias |
| Descartável | 5274 | 55321 e 55322 | Testes de escrita, concorrência e recuperação |
| Piloto estático | 5475 | Independente | Catálogo de demonstração isolado |

A ativação da central operacional depende das migrations 20261219000100 e 20261219000200 registradas no banco local. O painel confere a disponibilidade ao iniciar. As decisões passam pelas funções privadas autenticadas e exigem papel e sessão válidos, inclusive segundo fator quando exigido. A rota HTTP de distribuição fica ausente na operação. A opção de publicação do guia dinâmico é separada e não deve ser usada durante a preparação.

## Conferência técnica

Em homologação, a extensão editorial foi aplicada após inventário e cópia protegida. A conferência manteve os registros, políticas e permissões preexistentes. Os novos eventos começaram vazios, com RLS e sem acesso direto de usuários autenticados. As definições das funções, projeção editorial, colunas e permissões foram comparadas com o projeto descartável. As consultas anônimas foram recusadas. As gravações de teste ocorreram em projetos descartáveis, preservando a homologação.

Antes de alterar a operação, verificar destino e portas, cópia autenticada recente, inventário, versões aplicadas, ausência de gravações concorrentes e compatibilidade das funções. Não aplicar versões adicionais automaticamente. Conferir cada versão registrada e os inventários após a mudança. O inventário completo ganha os objetos e permissões editoriais. Para comparar o conjunto anterior, separar somente esses novos objetos. O contrato principal continua 20261216000100 e a extensão usa editorial-1.

Em falha, interromper a liberação e identificar a última migration registrada. Não presumir que as duas foram aplicadas na mesma transação. Preservar eventos e cópias. Para regressão na consulta de qualidade, usar a definição anterior em correção revisada. Nunca apagar a extensão ou restaurar dados antigos por cima da operação para desfazer a interface. Consulte [continuidade e recuperação](CONTINUIDADE.md).
