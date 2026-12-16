# Supabase local · preparação da v0.3.0

O site continua na v0.2.0 em modo demo. As ferramentas abaixo são independentes do build e não alteram o Pages. A suíte em memória simula Auth. A suíte local usa Auth e PostgREST reais em Docker, sem projeto remoto. O [painel administrativo](http://127.0.0.1:5174/#/admin) roda em servidor separado, exclusivamente local.

## 1. Testar sem serviço externo

Na raiz, com Node 22+ para as ferramentas (preferencialmente 24), execute:

```bash
npm ci --prefix tools/backend --ignore-scripts
npm test
npm test --prefix tools/backend
npm run build
```

O segundo conjunto usa PGlite em memória e cria usuários sintéticos, papéis anon e authenticated e um substituto de auth.uid(). As migrations são executadas em ordem num banco descartável. Os testes verificam visibilidade, alteração de permissões, idempotência, rollback, conflitos, auditoria e separação entre aprovação e publicação. Nenhum CSV privado é necessário.

## 2. Criar um Supabase local isolado

Use [Docker](https://docs.docker.com/engine/install/ubuntu/) e a [CLI do Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started) instalada pelo npm no passo 1. O acesso ao socket do Docker equivale a privilégios administrativos. No Ubuntu com Docker de sistema, se necessário, o administrador pode conceder acesso temporário com `sudo setfacl -m "u:$(id -un):rw" /run/docker.sock`. A ACL deixa de valer quando o socket é recriado. Evite liberar acesso para todos.

Execute na raiz, em máquina de confiança. Crie a rede antes do primeiro start. Se ela já existir, confira a opção de [publicação em loopback](https://docs.docker.com/engine/network/port-publishing/) com docker network inspect. Interrompa se a rede não estiver restrita a 127.0.0.1. Repita essa conferência após cada stop, pois a CLI pode remover a rede.

```bash
export PATH="$PWD/tools/backend/node_modules/.bin:$PATH"
docker network create --driver bridge --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 supabase_network_tudo-seberi
supabase start -x realtime,imgproxy,edge-runtime,logflare,vector,supavisor
docker ps --format '{{.Names}} {{.Ports}}'
supabase migration list --local
npm run test:local --prefix tools/backend
```

Confira API em http://127.0.0.1:54321, PostgreSQL em 127.0.0.1:54322 e [Studio local](http://127.0.0.1:54323). Nenhuma porta publicada deve aparecer em 0.0.0.0 ou [::]. A CLI 3.6.0 avisa que --local é redundante. Verifique o destino local. O primeiro start aplica as treze migrations sem seed. Para pendências use `supabase migration up --local`. Nunca vincule um projeto remoto, use db push ou compartilhe a saída de start com credenciais.

### Validação local de 14/12/2026

Docker 29.1.3, CLI 3.6.0, SDK 2.120.0, Node 26.15.0 e npm 11.21.3. A suíte anterior criava três contas sintéticas por execução com senhas aleatórias em memória. A credencial privilegiada do Auth serve apenas para criar contas. O script atribui papéis por UUID confirmado via psql no contêiner. As chamadas de negócio usam a chave publicável e as sessões individuais. Na etapa 4, o comando test:local cria e descarta sua própria instância. Dados anteriores permanecem no volume operacional. A publicação temporária é revertida ao fim do teste.

Passaram login, leitura anônima, controle de escrita, bloqueio de autopromoção por metadados, permissões de RPC, fila sem payload, lote repetido, auditoria com autor e publicação independente. A API local sem chave retornou 200 para o catálogo filtrado, 401 para a fila e 404 para roles. A view recusou UPDATE com SQLSTATE 55000. O teste também confere privilégios, RLS nas dez tabelas, opções da view, search_path vazio nas funções SECURITY DEFINER e exposição exclusiva de public. Esses resultados valem para a configuração local.

| Ordem | Arquivo em supabase/migrations | Responsabilidade |
| --- | --- | --- |
| 1 | 20261212000100_catalog.sql | Catálogo, revisão, perfis, papéis, RLS, auditoria e view |
| 2 | 20261212000200_import.sql | Validação de CNPJ, lotes e conflitos |
| 3 | 20261212000300_review.sql | Fila paginada e decisões privadas |
| 4 | 20261214000100_panel.sql | Revogação de acesso direto e RPCs do painel |
| 5 | 20261214000200_panel_write.sql | Corrige ambiguidade SQL na justificativa de duplicidade |
| 6 | 20261214000300_refinement.sql | Validação, ofertas, notas, classificação, revisão em lote e paginação |
| 7 | 20261215000100_registry.sql | Contratos, integridade, proveniência e privacidade da fila |
| 8 | 20261215000200_commercial.sql | Projeção administrativa, acompanhamento e decisões de conflitos |

Exige PostgreSQL 15 ou superior. O SQL antigo supabase/001_businesses.sql criava uma tabela com o mesmo nome da nova view. Ele fica fora das migrations. Se já existir uma tabela public.businesses, interrompa a instalação e planeje a migração dos dados em cópia isolada. A nova migration falha nesse caso sem remover a tabela.

## 3. Abrir o painel e testar

Para atualizar uma instalação anterior, execute `supabase stop` sem descartar volumes e reinicie conforme a seção 2. O Auth precisa reler a URL da porta 5174 e o bloqueio de cadastro. Aplique as migrations pendentes com `supabase migration up --local`. Não use reset. Confira o Mailpit em http://127.0.0.1:54324 e execute na raiz do projeto

```bash
npm run admin --prefix tools/backend
```

Mantenha esse processo ativo. Acesse http://127.0.0.1:5174/#/admin com o endereço IP exato. A versão UMD do SDK oficial já instalado e o Vue local dispensam outro build. O servidor lê o status da CLI, entrega apenas a URL de loopback e a chave publicável e serve arquivos permitidos. O navegador persiste a sessão e o SDK renova tokens. A autorização depende de auth.uid() consultado no banco a cada RPC. Desde a etapa 7.1 o servidor pré-compila os templates estáticos e entrega o runtime Vue com CSP sem unsafe-eval.

Para testar com Chrome instalado, em outro terminal execute

```bash
npm install --prefix /tmp/seberi-ui playwright-core
NODE_PATH=/tmp/seberi-ui/node_modules TEST_BROWSER=1 npm run test:local --prefix tools/backend
```

A suíte cobre desktop, celular, login, persistência, negação de acesso, aprovação, edição, importação e recuperação via Mailpit. A expiração visual usa uma resposta 401 simulada no Playwright. A recusa da renovação após logout usa Auth real. Capturas vão para diretório temporário com o identificador de sessão oculto. O script usa uma base descartável sintética.

### Opcional · testar o leitor de linha de comando

O painel não exige arquivo .env. Para usar check-local.mjs separadamente, siga estes passos.


Copie `tools/backend/.env.example` para `tools/backend/.env.local` sem sobrescrever configuração existente. Use somente a URL http://127.0.0.1:54321 e a [chave publicável](https://supabase.com/docs/guides/getting-started/api-keys) local com prefixo sb_publishable_. Confira os valores no ambiente local da CLI. Se a versão instalada fornecer apenas chaves legadas, atualize-a antes de testar. Nunca use chaves privilegiadas, token administrativo do projeto ou senha do banco no cliente, no Git, em config.js ou em comandos salvos no histórico.

```bash
chmod 600 tools/backend/.env.local
node --env-file=tools/backend/.env.local tools/backend/check-local.mjs
```

O SDK oficial é carregado somente pelas ferramentas. A verificação lê uma amostra anônima e aceita uma base vazia. Ela não testa login. As ferramentas recusam outras URLs e redirecionamentos. O navegador da demonstração não lê esse arquivo. O guia integrado consulta uma rota local de leitura anônima. O painel usa a sessão do usuário no SDK.

## 4. Conta permanente do proprietário local

1. No [Studio local](http://127.0.0.1:54323), abra Authentication → Users → Add user → Create new user. Use um endereço reservado ao ambiente local, por exemplo `proprietario@example.test`. Defina uma senha exclusiva em um gerenciador, marque Auto Confirm User e crie a conta. Não use convite nem reutilize contas com prefixo de teste. Copie o UUID exibido.
2. No SQL Editor do mesmo Studio, substitua o marcador pelo UUID copiado. Se escolheu outro e-mail, ajuste também o valor na consulta. Execute uma vez como proprietário do banco.

```sql
insert into review.roles (user_id, role_name)
select id, 'admin'
from auth.users
where id = '<UUID_CONFIRMADO>'::uuid
  and email = 'proprietario@example.test'
  and email_confirmed_at is not null
on conflict (user_id) do nothing
returning user_id, role_name;
```

3. Confira o retorno de uma linha com o UUID correto e admin. Se vier vazio, confira UUID, e-mail, confirmação e papel existente. O comando não altera papéis anteriores. Os administradores gerados pela suíte têm UUIDs próprios e senhas descartadas. A conta permanente permanece no volume local entre reinicializações normais.
4. Entre no [painel](http://127.0.0.1:5174/#/admin). Para redefinir a senha, escolha Esqueci minha senha, informe o e-mail e abra o link capturado no [Mailpit](http://127.0.0.1:54324) no mesmo navegador e perfil (PKCE). Volte a entrar após a troca. O Mailpit não deve encaminhar mensagens externas. Proteja o computador, pois qualquer pessoa com acesso ao Studio ou ao Mailpit local pode comprometer o ambiente.

## 5. Permissões e fluxo

Somente public está exposto ao PostgREST. RLS continua ativa nas dez tabelas. Após a quarta migration, anon e authenticated não leem tabelas privadas nem escrevem diretamente nos dois schemas. A view security_invoker precisa de SELECT nas tabelas de directory, filtrado por RLS. As funções SECURITY DEFINER usam search_path vazio e verificam a autorização antes de consultar ou escrever. A função my_role lê somente o próprio papel. As funções internas de importação e decisão ficam em review, sem execução para clientes. O histórico bruto, com dados privados, continua restrito ao proprietário.

| Perfil | Acesso |
| --- | --- |
| Visitante e conta comum | Catálogo filtrado. Apenas autenticados consultam o próprio papel |
| Revisor | Fila pendente com protocolo, sem ID de origem, payload bruto ou coluna CNPJ |
| Administrador | Dashboard, fila, decisões, categorias, fichas, lotes, conflitos e histórico resumido |
| Proprietário do banco | Provisionamento controlado de papéis por UUID |

- O cadastro público está desabilitado em auth.enable_signup. Antes de habilitar, implemente a tela pública, confirmação, controles de abuso e revisão de privacidade. Contas sem papel têm acesso comum.
- panel_list aceita seção, filtros, ID individual e páginas de 15, 25, 50 ou 100. A busca administrativa por CNPJ depende de candidato vinculado. Os filtros de cidade, prioridade e categoria ignoram caixa e acentos portugueses. panel_stats conta fichas arquivadas como não publicadas.
- Em Duplicidades, compare entrada e registro existente e justifique a decisão. Nenhuma fusão é automática. Quando ID ou CNPJ colide, a entrada permanece no conflito. Para manter duas empresas distintas, corrija a identificação antes de reimportar. Correspondências por nome confirmadas bloqueiam a aprovação do novo candidato redundante. Rejeite com justificativa.
- Aprovar não publica. Cadastre uma categoria e crie uma ficha em branco a partir do candidato aprovado ou manualmente. Preencha apenas dados comerciais autorizados. Edições retiram a ficha do catálogo. Publicar exige confirmação. Arquivar oculta a ficha e restaurar devolve um rascunho. Não há exclusão definitiva no painel.
- Não há detecção infalível de dados pessoais em texto livre. A revisão humana é indispensável. Use exclusivamente registros fictícios. Antes de dados reais, definir base legal, retenção do histórico e backups, MFA, limites de abuso e ciclo de vida das contas de teste. Ofertas são editáveis em Estabelecimentos.

## 6. Prévia e importação

O comando de diagnóstico apenas lê o arquivo e imprime um relatório JSON com contagens, posições de registros (a partir de 1, sem cabeçalho) e códigos de alerta ou erro. Para armazenar o relatório, redirecione a saída a um arquivo novo dentro de private/. Use CSV UTF-8 com vírgulas ou JSON em lista de objetos planos. Forneça IDs e CNPJs como texto. Use id, nome, municipio e uf. Nome fantasia ou razão social podem suprir nome. Sem id, um CNPJ válido gera ID estável. CNPJ é opcional quando há ID. A validação aceita os formatos numérico e alfanumérico. Códigos municipais da Receita exigem mapeamento confirmado na variável CITY_MAP_JSON, objeto cujas chaves são UF:código e valores são nomes oficiais. Não adivinhe o município.

```bash
node tools/backend/import.mjs private/estabelecimentos_consolidados.csv
```

Prefira uma única fonte canônica. A lista de relevantes é um recorte e o staging reutiliza seus IDs com campos diferentes. Não some seus totais nem importe os três em sequência. O arquivo de ativos tem layout da Receita. categorias.json é um objeto de taxonomia e regras, não uma lista de cadastros. Pendências e cruzamentos são auxiliares e requerem reconciliação específica antes de qualquer carga. Não importe esses três como fichas.

A prévia não consulta o banco. O arquivo e o JSON normalizado no servidor têm limite de 5 MiB cada. O lote aceita até 5.000 entradas e exige zero erros para gravar. Objetos idênticos com o mesmo ID são reduzidos a um. IDs conflitantes no mesmo arquivo bloqueiam a gravação. O importador remove sinalizadores de publicação e rejeita demonstrações. O banco calcula SHA-256 do conteúdo ordenado por ID. Repetir o lote não cria outra cópia. Entre lotes, ID ou CNPJ conflitante preserva o cadastro anterior e separa a entrada para revisão. Nomes normalizados iguais na mesma cidade geram alertas sem fusão. Cada entrada aponta para um candidato anterior, sem comparação fonética. A operação é transacional.

**Teste opcional de linha de comando somente com dados sintéticos.** Crie um arquivo local privado de teste com objetos fictícios, sem contatos, com IDs exclusivos como fixture-1. Obtenha o access token temporário de uma sessão de usuário administrador local via Supabase Auth. Use entrada oculta no terminal Bash e descarte o token ao terminar. Não grave esse token em arquivos ou no histórico.

```bash
node tools/backend/import.mjs private/fixture.json
read -rs -p 'Token de sessão local: ' LOCAL_USER_ACCESS_TOKEN
export LOCAL_USER_ACCESS_TOKEN
SEBERI_CONFIRM_IMPORT=sintetico-local node --env-file=tools/backend/.env.local tools/backend/import.mjs private/fixture.json --apply-local
unset LOCAL_USER_ACCESS_TOKEN
```

Repita o teste com a mesma fixture e confira repeated=true. Valide a fila e a decisão no SDK e confira que o candidato aprovado não aparece na view pública. Não carregue dados reais antes de revisar privacidade, retenção, permissões e testes de integração. Encerre os serviços locais com `supabase stop`.

## 7. Etapa 4

### Atualizar e recuperar

Na raiz, com Docker local ativo, execute o backup **antes** da atualização. O script usa o contêiner local do projeto. O segundo comando só é necessário para conferir novamente uma cópia existente.

```bash
bash tools/backend/backup.sh
bash tools/backend/backup.sh verify private/backups/DIRETORIO
tools/backend/node_modules/.bin/supabase migration list --local
tools/backend/node_modules/.bin/supabase migration up --local
```

O arquivo lógico em formato custom inclui estrutura, privilégios, usuários e sessões Auth, papéis da aplicação, lotes, carga privada, histórico, diretório, funções públicas e metadados das migrations. Não inclui papéis globais do cluster, objetos de Storage, arquivos privados externos, configurações, chaves da instância ou mensagens do Mailpit. O diretório privado tem modo 700 e os arquivos 600. O conteúdo é sensível e não é criptografado pelo script. Use disco criptografado e defina retenção, acesso e cópia externa protegida antes de uso real.

A verificação confere SHA-256, lista o arquivo e restaura com parada no primeiro erro em **outro banco**, criado de template0 no mesmo cluster, com acesso público revogado. Remove o schema public vazio apenas ali, restaura e consulta administradores, fila, auditoria e catálogo. Depois descarta somente esse banco temporário. A verificação não testa login nem recuperação de uma máquina inteira. Para recuperação permanente, provisione separadamente uma instância compatível com as mesmas roles e extensões, mantenha a API desligada e restaure com pg_restore -e em banco novo vazio sem schema public. Valide contagens, permissões, funções, login e rotação de sessões antes de qualquer troca manual. Nunca direcione a restauração ao banco em uso.

### Operação local

Abra em terminais separados, na raiz.

```bash
npm run admin --prefix tools/backend
npm run catalog --prefix tools/backend
```

Use [painel](http://127.0.0.1:5174/#/admin) e [guia](http://127.0.0.1:5175/#/buscar). O servidor do guia lê anonimamente businesses em páginas de 500, sem sessão do painel e sem fallback. O navegador atualiza ao recuperar foco, a cada 15 segundos em primeiro plano ou pelo botão Atualizar. Os filtros e a busca rodam no navegador, com lotes visuais de 12. Para expansão regional, mover a busca para o servidor e medir tráfego em conexão lenta. Falhas de conexão ocultam resultados. O Pages continua com o CSV demonstrativo.

O formulário aceita endereço rural livre e CEP opcional. Município aceita nova grafia e sugere cidades cadastradas. A gravação reutiliza o município na mesma UF com caixa e acentos normalizados. Não há validação contra cadastro oficial municipal nem consulta de existência de site. Sites aceitam domínios ASCII HTTPS sem porta ou credenciais. O CNPJ fica na área de revisão, calculado conforme o [manual da Receita](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj/manual-dv-cnpj.pdf). O perfil comercial permanece separado. Categoria aceita um nível de subcategorias. Alterar ofertas devolve a ficha a rascunho. Apenas os nomes das ofertas alimentam a busca pública.

Somente administradores pesquisam nomes e CNPJs na fila. Revisores têm leitura de pendências com projeção limitada. Selecione até 100 pendentes na página, escolha classificação ou rejeição, confira todos na prévia e confirme. A RPC valida administrador, versão das linhas, ação, categoria ou motivo e seleção antes de gravar em uma transação auditada. Classificação mantém o payload original e registra o nome escolhido como retrato da decisão. Rejeição não resolve conflitos automaticamente. Publicação é exclusivamente individual.

### Prévia e reconciliação

```bash
umask 077
relatorio=$(mktemp private/analise-XXXXXX)
node tools/backend/analyze.mjs private/estabelecimentos_consolidados.csv private/categorias.json > "$relatorio"
```

O analisador não se conecta ao banco. Aceita opcionalmente um terceiro arquivo JSON privado, por exemplo `{"columns":{"fonte":"origem"},"categories":{"Exemplo antigo":"Exemplo novo"}}`. Usa o cabeçalho canônico do consolidado, rejeita colisões de colunas e indica linhas com divergências. Sugestões por acentuação precisam de revisão. O código de saída 1 sinaliza pendências ou falha. Confira também alertas de nome e regras fora da taxonomia. O relatório não contém linhas cadastrais. Nunca o versione. Não deduza produtos, serviços ou consentimento pelas regras de CNAE.

A importação de arquivos com colunas de contato cadastral está bloqueada na interface, CLI e RPC. Arquivos sintéticos podem omitir a categoria, mas se fornecida deve existir no banco. A prévia no painel permite percorrer os registros e conferir fonte, prioridade e identificação. Para o lote autorizado da etapa 5, consulte a seção 8. O importador existente registra lotes idempotentes e separa conflitos durante a gravação. Não há mesclagem automática.

### Dados de teste e segurança

```bash
docker exec -i supabase_db_tudo-seberi psql -U postgres -X -v ON_ERROR_STOP=1 -d postgres < tools/backend/fixtures.sql
NODE_PATH=/tmp/seberi-ui/node_modules TEST_BROWSER=1 npm run test:local --prefix tools/backend
```

A primeira operação apenas conta indícios cruzando lote, usuário de teste, auditoria de inclusão e campos conhecidos. Não há marcador confiável nas cargas antigas. Nenhuma exclusão de linhas ou contas operacionais é elegível. O segundo comando cria projeto com ID aleatório, rede em loopback, API 55321, banco 55322, Mailpit 55324, painel 5274 e guia 5275. Os testes usam somente migrations e fixtures geradas. A saída normal ou por erro descarta exclusivamente esse projeto. Não execute test-local.mjs diretamente. Após interrupção abrupta confira o ID aleatório e o diretório temporário antes de limpar recursos. A CI da branch executa testes sem Docker e build, sem job de deploy.

Pendências para produção incluem base legal e transparência, minimização, prazos de retenção e descarte inclusive de histórico e backups, atendimento a titulares, MFA, limitação de tentativas, monitoramento, revisão de dependências e validação da CSP no host definitivo. Logs de erros de integração são resumidos. Nunca compartilhe dumps, sessões, saídas de status com chaves ou capturas da instância operacional.

### Medição local de 14/12/2026

Uma execução com Chrome e Supabase local descartável, via SDK e PostgREST, acrescentou 2.000 candidatos sintéticos à pequena amostra dos testes. Tempos de uma chamada por operação, incluindo a ida e volta em loopback. Sem concorrência ou percentis. O tempo de importação exclui a criação dos objetos em JavaScript.

| Operação | ms |
| --- | ---: |
| Importar e detectar 20 conflitos | 656,4 |
| Repetir lote sem inserir | 137,1 |
| Indicadores do painel | 5,0 |
| Pesquisa por nome | 21,1 |
| Filtros combinados com 1.000 resultados | 42,0 |
| Página 19 com 100 registros | 12,1 |
| Listar duplicidades | 5,8 |
| Histórico | 22,5 |
| Criar produto | 6,1 |
| Alterar para serviço | 5,3 |
| Buscar oferta | 5,2 |
| Remover oferta | 5,2 |

Na primeira execução, a busca levou 79,6 ms, os filtros 138,2 ms e a página 19 levou 40,1 ms. A consulta da fila passou a paginar antes de montar JSON e verificar conflitos. O maior custo medido permanece na carga transacional. A busca parcial ainda percorre candidatos. Medir com uma base regional antes de decidir por índices de trigramas. O teste não simula 2.000 perfis públicos nem 2.000 acessos simultâneos.

## 8. Etapa 5

### Contratos e operação

O upload no painel e a opção de escrita de import.mjs são apenas para arquivos sintéticos. Use id, nome, municipio e uf. Opcionalmente informe cnpj, categoria, prioridade e origem. O preparador calcula match_key. Campos extras, instruções de publicação e IDs reservados da carga privada não são aceitos em gravações. A importação geral permanece desabilitada para o material cadastral bruto.

A ferramenta Python 3.10+ é específica do consolidado autorizado da etapa 5. Use somente na máquina de confiança, na raiz. Não substitua os originais. Proteja private com modo 700. Faça e verifique um backup conforme a seção 7. Confira os serviços, migrations locais atualizadas, API restrita a public e existência de um único administrador confirmado fora do padrão das contas de teste. Não use em projetos vinculados ou remotos.

```bash
python3 -B tools/backend/registry/prepare.py
python3 -B -m tools.backend.registry.local --check
```

O primeiro comando gera a prévia e a taxonomia em private/etapa5, com hashes das fontes e critérios do mapeamento. O segundo valida os arquivos e executa a transação inteira com rollback. O CSV consolidado é a única fonte de linhas. Os recortes de prioridade, ativos, pendências, correspondências, fontes preliminares e regras entram em conferências ou enriquecimento. Os controles de contagem são específicos desse lote e não alimentam o dashboard. Uma inconsistência interrompe a carga inteira. Para uma nova competência, revisar primeiro regras, versão, origem, autorização e limiares.

O lote original já foi gravado. A opção de gravação é `SEBERI_CONFIRM_IMPORT=tudo-seberi python3 -B -m tools.backend.registry.local --apply-local`. Não é necessário repetir. Não há URL de destino configurável nem RPC pública para a operação. O transporte usa o socket Docker local, contêiner fixo, conexão UNIX de postgres e COPY pela entrada padrão. Base64 protege a delimitação do COPY, sem criptografia. A função interna invocadora exige postgres, conexão local, marcador de destino e administrador. O operador usa como autor de auditoria o UUID do único administrador confirmado fora do padrão sintético, sob autorização expressa. O contrato local-operator/v1 distingue esse ato de um login interativo. Nenhuma senha é lida pelo cliente nem redefinida.

A transação confere permissões, RLS, contagens, dados de cada candidato, preservação das contas, papéis, histórico, fichas, repetição do lote e SHA-256. A prova de repetição é feita antes do commit. Colisão de ID ou CNPJ com outro lote exige análise separada. A verificação de primeira carga pressupõe que o lote inteiro continua pendente. Após o início da revisão manual, o verificador inicial pode interromper por divergência e não deve ser usado para forçar reimportação. Guarde relatório e backup posterior somente no armazenamento privado.

### Interpretação e revisão

- A situação 02 é a situação informada pelo espelho na competência de origem. Não há confirmação de atendimento, licença, endereço ou existência comercial atual. Sem fantasia, o nome cadastral serve para triagem. Sequências longas de dígitos são mascaradas nos nomes de trabalho. Telefones, e-mails, endereços, URLs e observações brutas não entram no lote. As pendências são descrições controladas geradas com base nos indicadores das fontes.
- A taxonomia é de triagem privada e não cria categorias públicas. A regra de óticas é mantida como especialidade sem atribuição automática. Rótulos amplos demandam confirmação. A classificação manual não modifica o payload original.
- A análise reúne pares por igualdade normalizada, raiz de CNPJ, cruzamento e sugestões anteriores. A semelhança usa Dice de trigramas a partir de dez caracteres, prefixo comum de três e limiar de 0,90. Uma dupla pode ter vários motivos. A orientação do par não define qual ficha manter. Identidade comum de matriz e filial não comprova duplicidade comercial.
- Em **Duplicidades**, investigar mantém o bloqueio. Justificativa, autor e data ficam no histórico. Confirmar correspondência não mescla linhas. Decida manualmente qual candidato rejeitar. Conflitos envolvendo publicação são sinalizados, sem retirada automática de perfil anterior. Uma nova publicação vinculada exige ausência de conflitos em aberto.
- Acesse a fila filtrada pelo dashboard. As métricas comerciais consideram apenas lotes reais. Indicadores separados mostram sintéticos, prováveis testes e desconhecidos. A fila sem filtros inclui todos. A ficha reúne fontes, histórico, acompanhamento e perfil vinculado. A pesquisa externa exige clique e confirmação e transmite somente o nome fantasia ao buscador escolhido pela interface. Verifique o conteúdo antes de confirmar.
- Registre fonte, informações confirmadas e próxima ação. O horário e autor são gerados pelo banco. A etapa Verificado exige fonte e confirmação. Aprovar permite criar uma ficha em branco. A publicação ainda exige revisão comercial explícita. Uma mudança no acompanhamento por si só não aprova, rejeita ou despublica.
- Mantenha os testes em ambiente isolado. O teste de contrato usa registros inventados e valida também permissões, rollback, separação entre revisão e publicação e acesso anônimo. Os arquivos privados não são necessários para CI.

### Antes da produção

Definir base legal e finalidade por fonte, licenças, política de retenção inclusive de cópias e auditoria, processo de atendimento a pedidos de acesso, correção e exclusão e evidência da autorização comercial. Revisar contas privilegiadas antigas e adotar MFA, acesso mínimo, gestão de segredos, backups externos criptografados e exercícios de recuperação integral. Planejar hospedagem isolada, HTTPS, limites de abuso, CSP sem compilação dinâmica, atualização de dependências, monitoramento com dados minimizados, alertas, revogação de sessões e resposta a incidentes. O processo de operador local não deve ser exposto como serviço de produção.

## 9. Etapa 6

As migrations locais terminadas em access, resolution, work e profiles adicionam os controles administrativos, decisões de identidade, agenda e apresentação comercial. Antes da atualização, interrompa edições e valide o backup da versão anterior. Use a rede limitada a loopback da seção inicial e habilite storage-api. Para reiniciar a pilha preservando volumes, use a parada normal da CLI, sem descartar backups. Aplique somente no destino local e reinicie os servidores do painel e do catálogo. Nunca use reset no banco de trabalho.

### Operação

- Em Usuários, confira o papel e o último acesso. O padrão de e-mail de teste é apenas um indício. Investigue antes de revogar. Desativar bloqueia as funções administrativas e aplica banimento longo no Auth. Encerrar sessões isoladamente corta a renovação, mas o token atual pode durar até expirar. Não há promoção pelo painel.
- Em Duplicidades, confira os dois registros e os demais pares. Escolha São distintos ou Investigar quando couber. Para o mesmo estabelecimento, use Confirmar correspondência, marque A ou B como principal e selecione referências privadas. Confira a prévia, justifique e confirme. As referências não alteram os campos originais. Uma entrada sem candidato independente não pode ser rejeitada como outro cadastro. A operação não encerra outros pares.
- Para corrigir, filtre por resolvidos e use Reabrir conflito com justificativa e nova prévia. Alterações posteriores, acompanhamento, fichas e vínculos podem bloquear a operação. Trate dependências primeiro. Para rejeições comuns, abra o candidato e use Recuperar candidato. O motivo comum integra o texto da decisão. Uma prévia desatualizada exige nova consulta.
- No Comercial, abra o candidato para registrar contato autorizado, finalidade, interação ou compromisso. A agenda usa horário de São Paulo. Não há mensagens automáticas. A lista e o Kanban usam páginas. Acompanhe a verificação, aprove, crie a ficha em branco, salve o rascunho e confira o perfil antes de publicar explicitamente. Revogar a verificação de candidato real ou abrir conflito retira a publicação. A resolução não republica.
- Na ficha, registre correção ou reivindicação para análise interna. A decisão não altera o perfil nem concede papel. As métricas só consultam agregados diários. Não há captura pública. Antes de ativar, implementar controle de abuso, deduplicação de eventos sem rastrear visitantes, validação de identidade para pedidos e revisão de privacidade.

### Imagens e restauração

O painel local precisa de Docker via socket Unix, CLI local e Python 3 com Pillow atualizado e suporte a WebP. Verifique com `python3 -I -c "from PIL import features; assert features.check('webp')"`. Não exponha o processo com acesso a Docker na internet. O catálogo consulta o painel para servir mídia publicada. Use somente arquivos autorizados. JPEG, PNG ou WebP estático até 16 MP, PHOTO_MB padrão 6 e máximo 12, PHOTO_COUNT padrão e máximo 8 fotos além de logo e capa. A conversão limita o lado maior a 1600 pixels. O bucket commercial-local é privado.

Suspenda gravações durante toda a cópia porque banco e objetos são lidos separadamente. Execute `bash tools/backend/backup.sh` e depois `bash tools/backend/backup.sh verify DIRETORIO`. Além do dump da seção 7, a pasta media guarda os WebP e um manifesto SHA-256 do bucket comercial. Outros buckets, chaves e configuração do serviço ficam fora. Preserve o conjunto em volume criptografado. A verificação testa a restauração SQL temporária e os hashes dos arquivos. Ela não envia imagens ao Storage.

Para ensaiar a restauração, use somente uma pilha descartável vazia como a de isolated.sh, com SEBERI_TEST apontando para o diretório temporário e TEST_PROJECT para o projeto de teste correspondente, API em loopback na porta 55321. Após conferir o destino, execute `node tools/backend/storage-backup.mjs restore-test DIRETORIO`. O comando cria o bucket privado, insere sem sobrescrever e verifica cada arquivo baixado. O teste local exercita isso com mídia sintética. Para recuperação completa em ambiente isolado, restaure também o dump da mesma cópia conforme seção 7, confira referências, contagens, controles de acesso e arquivos antes de qualquer troca manual. Não há restauração automática sobre a instância operacional.

### Medições e continuidade

Uma execução de test:local com Playwright, 2.000 candidatos sintéticos adicionais e Storage local mediu em ms importação 644,5, repetição 114,7, painel 5,5, pesquisa 27,5, filtros 47,4, página 19 16,3, comparação 7, histórico comercial 5,3, agenda 4,4, painel comercial 5,1, cinco colunas 23,4, upload 305,5 e imagem pública 13,1. São amostras individuais locais. A conversão síncrona de imagens merece isolamento antes de uso concorrente.

Para a etapa seguinte, revisar contas antigas individualmente, unificar a prévia com o perfil final, validar recuperação integral em outra máquina, testar falhas de rede durante a cópia e ampliar cobertura de edição simultânea. Manter a entrada pública e a coleta desligadas até concluir os controles acima. Permanecem as pendências de produção, LGPD, retenção, MFA, monitoramento e recuperação.

## 10. Etapa 6.1

Antes de alterar a instância, faça a cópia verificada da seção 7 com o Storage da seção 9. A migration 20261215000700_intelligence.sql adiciona contrato público somente de versão, consultas administrativas, avaliações privadas e recibos com RLS. Execute apenas `supabase migration up --local` no projeto local correto. Reinicie painel e catálogo. Acesse /version e /health na porta 5174. Atualize manualmente abas anteriores à versão 6.1 após guardar alterações. O número do contrato identifica a última migration exigida. Não substitui a conferência da lista de migrations.

Consulte [suporte](SUPORTE.md), [triagem](TRIAGEM.md) e [qualidade](QUALIDADE.md). A implantação não executa a triagem. Não use as operações administrativas na base real como teste. O script test-intelligence.mjs roda exclusivamente no ambiente descartável de test:local. A massa adicional de 2.000 candidatos é sintética e simula o tipo de lote real. Os 127 pares encadeados deixam 1.872 selecionáveis para medir a aprovação com geração de fichas. No teste em memória apenas, uma transação temporária simula duas fontes com CNPJ coincidente e é revertida integralmente. A restrição de unicidade é preservada em todas as migrations.

Na última execução local, prévia 78,8 ms, análise de pares 190,2 ms, aprovação com rascunhos 2.895,9 ms, nova prévia 57,2 ms, qualidade 57,2 ms, filtros e tabela paginada 92,7 ms e pesquisa com fila 111,1 ms. A etapa mais longa é a criação transacional de rascunhos. Use seleções menores quando necessário. São medições individuais sem garantia de latência. Para evitar gravações duplicadas após perda de conexão, consulte o histórico e os recibos antes de uma nova seleção.

Pendências do piloto incluem vincular competência a cada arquivo, refinar evidências de identidade sem enfraquecer a unicidade, enriquecer os relatórios de exclusão, expandir diagnóstico para fluxos legados e homologar as telas com o proprietário. Mantêm-se desligadas solicitações públicas e coleta de métricas.

## 11. Etapa 6.2

A migration 20261215000800_homologation.sql requer backup verificado, as treze anteriores e o destino local. Use somente `supabase migration up --local`. O contrato do frontend passa a 62. Reinicie os servidores, guarde edições antes de atualizar as abas e confira /version, /health e o [roteiro de homologação](HOMOLOGACAO.md).

A migration registra a competência informada de novembro de 2026 se houver um único lote real do contrato original com 1.756 registros. Isso acrescenta um evento de auditoria do lote. Não altera candidatos ou acessos. A prévia para desativar até 25 contas mostra e-mail, papel e impacto nas sessões. O padrão do endereço é apenas indício e nunca autoriza ação automática. Preserve contas de origem incerta. A própria conta fica bloqueada para seleção. As funções administrativas revalidam autorização e exigem outra conta administrativa ativa.

A validação descartável com 2.000 candidatos adicionais mediu prévia em 79,4 ms, análise de pares em 88,8 ms, aprovação com 1.872 rascunhos em 2.972,8 ms, painel de qualidade em 128,2 ms, filtros em 182,6 ms e pesquisa com fila em 159,1 ms. As medições são amostras locais. O relatório detalhado é paginado e a verificação de avaliações por campo aumenta o custo da consulta.

Antes de contratar hospedagem, consulte [Etapa 7](ETAPA_7.md). Nenhuma integração pública adicional está habilitada.

## 12. Etapa 6.3

Com backup verificado e os projetos locais na etapa 6.2, confira a lista de migrations de cada destino. A única pendência prevista é 20261215000900_quick.sql. Use o executável supabase local de tools/backend/node_modules/.bin na raiz. Para a operação, execute `supabase migration up --local`. Para o ensaio ativo, copie a migration para `private/homolog/supabase/migrations/` e execute `supabase --workdir private/homolog migration up --local`. Confira antes que o projeto de ensaio é seberi-homolog na porta 56322. Preserve os volumes e as contas.

Reinicie os serviços dos painéis e confira /version em 5174 e 5374. O frontend 63 exige contrato 20261215000900. Guarde edições antes de atualizar as abas. A migration substitui funções e adiciona quick_edit sem reescrever registros históricos.

## 13. Etapa 7.1

A partir de 6.3, faça [backup protegido](CONTINUIDADE.md). Confirme destinos e migrations pendentes independentemente. Atualize as dependências com `npm ci --prefix tools/backend`. A configuração de Auth agora habilita cadastro e verificação de TOTP. O Auth local precisa reler config.toml mediante parada e reinício com volumes preservados conforme seção 2. Não descarte dados. Na homologação use homolog:stop e homolog:start. Revise a rede de loopback e confira os totais após reiniciar.

Aplique somente a migration 20261216000100_security.sql pendente usando a CLI local com `migration up --local` e o workdir correspondente de cada projeto. Reinicie painel e catálogo, confira /health, /version e o contrato 20261216000100 do frontend 71. Novas instalações aplicam a sequência completa. Não exigir MFA global nas contas existentes. Para cadastro voluntário, contingência e autorização futura consulte o [relatório](SEGURANCA_7_1.md).

As ferramentas locais rejeitam NODE_ENV=production ou SEBERI_ENV diferente de local. Não defina TEST_PROJECT ou SEBERI_TEST na operação. A CLI de importação sintética exige SEBERI_CONFIRM_IMPORT=sintetico-local e a carga privada exige SEBERI_CONFIRM_IMPORT=tudo-seberi, além das verificações e autorizações anteriores. Não reutilize esses valores em configuração permanente. O importador fiscal legado verifica o backup operacional no formato antigo e não aceita cópia de homologação como prova. Planejar sua migração para o formato criptografado antes de qualquer carga futura.
