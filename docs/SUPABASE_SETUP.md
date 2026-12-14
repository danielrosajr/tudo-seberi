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
supabase start -x realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor
docker ps --format '{{.Names}} {{.Ports}}'
supabase migration list --local
npm run test:local --prefix tools/backend
```

Confira API em http://127.0.0.1:54321, PostgreSQL em 127.0.0.1:54322 e [Studio local](http://127.0.0.1:54323). Nenhuma porta publicada deve aparecer em 0.0.0.0 ou [::]. A CLI 3.6.0 avisa que --local é redundante. Verifique o destino local. O primeiro start aplica as cinco migrations sem seed. Para pendências use `supabase migration up --local`. Nunca vincule um projeto remoto, use db push ou compartilhe a saída de start com credenciais.

### Validação local de 14/12/2026

Docker 29.1.3, CLI 3.6.0, SDK 2.120.0, Node 26.15.0 e npm 11.21.3. A suíte cria três contas sintéticas por execução com senhas aleatórias em memória. A credencial privilegiada do Auth serve apenas para criar contas. O proprietário atribui papéis por UUID confirmado via psql no contêiner. As chamadas de negócio usam a chave publicável e as sessões individuais. Use apenas uma instância local de testes. Contas, papéis, histórico e fichas sintéticas permanecem no volume. A publicação temporária é revertida ao fim do teste.

Passaram login, leitura anônima, controle de escrita, bloqueio de autopromoção por metadados, permissões de RPC, fila sem payload, lote repetido, auditoria com autor e publicação independente. A API local sem chave retornou 200 para o catálogo filtrado, 401 para a fila e 404 para roles. A view recusou UPDATE com SQLSTATE 55000. O teste também confere privilégios, RLS nas dez tabelas, opções da view, search_path vazio nas funções SECURITY DEFINER e exposição exclusiva de public. Esses resultados valem para a configuração local.

| Ordem | Arquivo em supabase/migrations | Responsabilidade |
| --- | --- | --- |
| 1 | 20261212000100_catalog.sql | Catálogo, revisão, perfis, papéis, RLS, auditoria e view |
| 2 | 20261212000200_import.sql | Validação de CNPJ, lotes e conflitos |
| 3 | 20261212000300_review.sql | Fila paginada e decisões privadas |
| 4 | 20261214000100_panel.sql | Revogação de acesso direto e RPCs do painel |
| 5 | 20261214000200_panel_write.sql | Corrige ambiguidade SQL na justificativa de duplicidade |

Exige PostgreSQL 15 ou superior. O SQL antigo supabase/001_businesses.sql criava uma tabela com o mesmo nome da nova view. Ele fica fora das migrations. Se já existir uma tabela public.businesses, interrompa a instalação e planeje a migração dos dados em cópia isolada. A nova migration falha nesse caso sem remover a tabela.

## 3. Abrir o painel e testar

Para atualizar uma instalação anterior, execute `supabase stop` sem descartar volumes e reinicie conforme a seção 2. O Auth precisa reler a URL da porta 5174 e o bloqueio de cadastro. Aplique as migrations pendentes com `supabase migration up --local`. Não use reset. Confira o Mailpit em http://127.0.0.1:54324 e execute na raiz do projeto

```bash
npm run admin --prefix tools/backend
```

Mantenha esse processo ativo. Acesse http://127.0.0.1:5174/#/admin com o endereço IP exato. A versão UMD do SDK oficial já instalado e o Vue local dispensam outro build. O servidor lê o status da CLI, entrega apenas a URL de loopback e a chave publicável e serve arquivos permitidos. O navegador persiste a sessão e o SDK renova tokens. A autorização depende de auth.uid() consultado no banco a cada RPC. A compilação dos templates Vue locais exige unsafe-eval na política de scripts deste servidor. Reavaliar com templates pré-compilados antes de qualquer hospedagem.

Para testar com Chrome instalado, em outro terminal execute

```bash
npm install --prefix /tmp/seberi-ui playwright-core
NODE_PATH=/tmp/seberi-ui/node_modules TEST_BROWSER=1 npm run test:local --prefix tools/backend
```

A suíte cobre desktop, celular, login, persistência, negação de acesso, aprovação, edição, importação e recuperação via Mailpit. A expiração visual usa uma resposta 401 simulada no Playwright. A recusa da renovação após logout usa Auth real. Capturas vão para diretório temporário com o identificador de sessão oculto. Execute apenas em base sintética.

### Opcional · testar o leitor de linha de comando

O painel não exige arquivo .env. Para usar check-local.mjs separadamente, siga estes passos.


Copie `tools/backend/.env.example` para `tools/backend/.env.local` sem sobrescrever configuração existente. Use somente a URL http://127.0.0.1:54321 e a [chave publicável](https://supabase.com/docs/guides/getting-started/api-keys) local com prefixo sb_publishable_. Confira os valores no ambiente local da CLI. Se a versão instalada fornecer apenas chaves legadas, atualize-a antes de testar. Nunca use chaves privilegiadas, token administrativo do projeto ou senha do banco no cliente, no Git, em config.js ou em comandos salvos no histórico.

```bash
chmod 600 tools/backend/.env.local
node --env-file=tools/backend/.env.local tools/backend/check-local.mjs
```

O SDK oficial é carregado somente pelas ferramentas. A verificação lê uma amostra anônima e aceita uma base vazia. Ela não testa login. As ferramentas recusam outras URLs e redirecionamentos. O navegador da demonstração não lê esse arquivo. O adaptador REST legado do site permanece inalterado e não está conectado. Para o painel futuro, use sessão do usuário no SDK, nunca a chave publicável como token Bearer.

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
- panel_list aceita seção, filtros, ID individual e páginas de 15. A busca administrativa por CNPJ depende de candidato vinculado. Os filtros de cidade, prioridade e categoria usam texto exato. panel_stats conta fichas arquivadas como não publicadas.
- Em Duplicidades, compare entrada e registro existente e justifique a decisão. Nenhuma fusão é automática. Quando ID ou CNPJ colide, a entrada permanece no conflito. Para manter duas empresas distintas, corrija a identificação antes de reimportar. Correspondências por nome confirmadas bloqueiam a aprovação do novo candidato redundante. Rejeite com justificativa.
- Aprovar não publica. Cadastre uma categoria e crie uma ficha em branco a partir do candidato aprovado ou manualmente. Preencha apenas dados comerciais autorizados. Edições retiram a ficha do catálogo. Publicar exige confirmação. Arquivar oculta a ficha e restaurar devolve um rascunho. Não há exclusão definitiva no painel.
- Não há detecção infalível de dados pessoais em texto livre. A revisão humana é indispensável. Use exclusivamente registros fictícios. Antes de dados reais, definir base legal, retenção do histórico e backups, MFA, limites de abuso e ciclo de vida das contas de teste. A interface não edita ofertas individuais nesta etapa.

## 6. Prévia e importação

O comando padrão apenas lê o arquivo e imprime um relatório JSON com contagens, posições de registros (a partir de 1, sem cabeçalho) e códigos de alerta ou erro. Para armazenar o relatório, redirecione a saída a um arquivo novo dentro de private/. Use CSV UTF-8 com vírgulas ou JSON em lista de objetos planos. Forneça IDs e CNPJs como texto. Use id, nome, municipio e uf. Nome fantasia ou razão social podem suprir nome. Sem id, um CNPJ válido gera ID estável. CNPJ é opcional quando há ID. A validação de dígitos suporta o formato numérico desta base. Códigos municipais da Receita exigem mapeamento confirmado na variável CITY_MAP_JSON, objeto cujas chaves são UF:código e valores são nomes oficiais. Não adivinhe o município.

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
node --env-file=tools/backend/.env.local tools/backend/import.mjs private/fixture.json --apply-local
unset LOCAL_USER_ACCESS_TOKEN
```

Repita o teste com a mesma fixture e confira repeated=true. Valide a fila e a decisão no SDK e confira que o candidato aprovado não aparece na view pública. Não carregue dados reais antes de revisar privacidade, retenção, permissões e testes de integração. Encerre os serviços locais com `supabase stop`.
