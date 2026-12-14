# Supabase local · preparação da v0.3.0

O site continua na v0.2.0 em modo demo. As ferramentas abaixo são independentes do build e não alteram o Pages. A suíte em memória simula Auth. A suíte local usa Auth e PostgREST reais em Docker, sem projeto remoto. O painel administrativo continua pendente.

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
supabase start -x realtime,storage-api,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor
docker ps --format '{{.Names}} {{.Ports}}'
supabase migration list --local
npm run test:local --prefix tools/backend
```

Confira API em http://127.0.0.1:54321, PostgreSQL em 127.0.0.1:54322 e [Studio local](http://127.0.0.1:54323). Nenhuma porta publicada deve aparecer em 0.0.0.0 ou [::]. A CLI 3.6.0 avisa que --local é redundante. Verifique o destino local. O primeiro start aplica as três migrations sem seed. Para pendências use `supabase migration up --local`. Nunca vincule um projeto remoto, use db push ou compartilhe a saída de start com credenciais.

### Validação local de 14/12/2026

Docker 29.1.3, CLI 3.6.0, SDK 2.120.0, Node 26.15.0 e npm 11.21.3. A suíte cria três contas sintéticas por execução com senhas aleatórias em memória. A credencial privilegiada do Auth serve apenas para criar contas. O proprietário atribui papéis por UUID confirmado via psql no contêiner. As chamadas de negócio usam a chave publicável e as sessões individuais. Use apenas uma instância local de testes. Contas, papéis, histórico e fichas sintéticas permanecem no volume. A publicação temporária é revertida ao fim do teste.

Passaram login, leitura anônima, controle de escrita, bloqueio de autopromoção por metadados, permissões de RPC, fila sem payload, lote repetido, auditoria com autor e publicação independente. A API local sem chave retornou 200 para o catálogo filtrado, 401 para a fila e 404 para roles. A view recusou UPDATE com SQLSTATE 55000. O teste também confere privilégios, RLS nas dez tabelas, opções da view, search_path vazio nas seis funções e exposição exclusiva de public. Esses resultados valem para a configuração local.

| Ordem | Arquivo em supabase/migrations | Responsabilidade |
| --- | --- | --- |
| 1 | 20261212000100_catalog.sql | Catálogo, revisão, perfis, papéis, RLS, auditoria e view |
| 2 | 20261212000200_import.sql | Validação de CNPJ, lotes e conflitos |
| 3 | 20261212000300_review.sql | Fila paginada e decisões privadas |

Exige PostgreSQL 15 ou superior. O SQL antigo supabase/001_businesses.sql criava uma tabela com o mesmo nome da nova view. Ele fica fora das migrations. Se já existir uma tabela public.businesses, interrompa a instalação e planeje a migração dos dados em cópia isolada. A nova migration falha nesse caso sem remover a tabela.

## 3. Configurar a leitura local

Copie `tools/backend/.env.example` para `tools/backend/.env.local` sem sobrescrever configuração existente. Use somente a URL http://127.0.0.1:54321 e a [chave publicável](https://supabase.com/docs/guides/getting-started/api-keys) local com prefixo sb_publishable_. Confira os valores no ambiente local da CLI. Se a versão instalada fornecer apenas chaves legadas, atualize-a antes de testar. Nunca use chaves privilegiadas, token administrativo do projeto ou senha do banco no cliente, no Git, em config.js ou em comandos salvos no histórico.

```bash
chmod 600 tools/backend/.env.local
node --env-file=tools/backend/.env.local tools/backend/check-local.mjs
```

O SDK oficial é carregado somente pelas ferramentas. A verificação lê uma amostra anônima e aceita uma base vazia. Ela não testa login. As ferramentas recusam outras URLs e redirecionamentos. O navegador da demonstração não lê esse arquivo. O adaptador REST legado do site permanece inalterado e não está conectado. Para o painel futuro, use sessão do usuário no SDK, nunca a chave publicável como token Bearer.

## 4. Criar o primeiro administrador

1. No Studio **local**, crie um usuário de teste em Authentication → Users. Confirme a identidade, a instância e o UUID exato do usuário. Evite usar uma conta compartilhada.
2. No SQL Editor dessa mesma instância, com o proprietário do banco, substitua o marcador pelo UUID conferido. Não exponha esta operação por RPC. O comando só cria o primeiro administrador e não promove um revisor existente.

```sql
begin;
lock table review.roles in exclusive mode;
insert into review.roles(user_id, role_name)
select id, 'admin' from auth.users
where id = '<UUID_CONFIRMADO>'::uuid
  and email_confirmed_at is not null
  and not exists (select 1 from review.roles where role_name='admin')
returning user_id,role_name;
commit;
```

3. Confira se exatamente uma linha foi inserida. Se não houve inserção, verifique a confirmação do e-mail e os papéis existentes. A identidade vem de auth.users. O perfil em review.profiles é opcional, sem campo de permissão. Somente o proprietário gerencia papéis. Para revogar um papel use uma operação controlada do proprietário em review.roles, pelo UUID, preservando outro administrador. Alterações geram histórico. Sessões do SQL Editor podem registrar ator nulo, portanto documente o operador separadamente.
4. Valide com sessões reais de usuários de teste separados. O SQL Editor como proprietário ignora RLS e não comprova as permissões do usuário. Antes de qualquer uso real exija MFA e revise acesso e retenção.

## 5. Permissões e fluxo de revisão

Mantenha directory e review fora dos esquemas expostos. As tabelas usam [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e privilégios explícitos. O helper review.has_access consulta papéis pelo auth.uid(), sem confiar em metadados editáveis. As funções com privilégios elevados usam caminho de busca vazio. A view usa security_invoker e um filtro explícito inclusive para o administrador.

| Sessão | Contrato na Data API |
| --- | --- |
| Anônima ou usuário comum | SELECT em public.businesses somente com publicar=true e verificacao=verificado |
| reviewer | Também pode chamar review_queue com after_id e page_size (máximo 100) |
| admin | Também pode executar stage_candidates e decide_candidate |
| Proprietário | Provisionamento de papéis e operações controladas no SQL Editor |

Confirme pelo SDK que usuários comuns e anônimos recebem erro nas RPCs administrativas e que a fila de um revisor omite o payload bruto. Rejeite qualquer tentativa de escrita na view ou alteração de papéis por clientes. Uma sessão autenticada comum não ganha permissões ao editar seu perfil.

- directory.cities, categories (parent_id para subcategorias), listings e offers contêm apenas informações comerciais destinadas ao público. A view mantém as colunas que o guia lê. Uma categoria principal por ficha nesta etapa. Produtos e serviços são agregados com |.
- review.candidates mantém dados cadastrais no payload privado. review.batches identifica lotes e review.duplicates guarda conflitos. review.history registra alterações, autor, estado anterior e posterior. O histórico também contém dados pessoais. Restrinja backups, defina prazo de retenção, política de descarte e base legal antes de usar dados reais.
- Para aprovar uma ficha na fila, o admin chama decide_candidate com candidate_id e decision igual a aprovado ou rejeitado. Conflitos pendentes impedem aprovação. A resolução de conflitos exige revisão manual no banco restrito nesta etapa. Confira cada par antes de marcar resolved.
- Aprovar não publica. A publicação futura exige verificar autorização e contatos, selecionar campos comerciais individualmente, criar uma ficha em directory.listings, associar o candidato aprovado via listing_id e marcar verificacao como verificado e publicar como true. Nunca copie o payload inteiro. Não há RPC de publicação nem interface administrativa nesta etapa.

## 6. Prévia e importação

O comando padrão apenas lê o arquivo e imprime um relatório JSON com contagens, posições de registros (a partir de 1, sem cabeçalho) e códigos de alerta ou erro. Para armazenar o relatório, redirecione a saída a um arquivo novo dentro de private/. Use CSV UTF-8 com vírgulas ou JSON em lista de objetos planos. Forneça IDs e CNPJs como texto. Use id, nome, municipio e uf. Nome fantasia ou razão social podem suprir nome. Sem id, um CNPJ válido gera ID estável. CNPJ é opcional quando há ID. A validação de dígitos suporta o formato numérico desta base. Códigos municipais da Receita exigem mapeamento confirmado na variável CITY_MAP_JSON, objeto cujas chaves são UF:código e valores são nomes oficiais. Não adivinhe o município.

```bash
node tools/backend/import.mjs private/estabelecimentos_consolidados.csv
```

Prefira uma única fonte canônica. A lista de relevantes é um recorte e o staging reutiliza seus IDs com campos diferentes. Não some seus totais nem importe os três em sequência. O arquivo de ativos tem layout da Receita. categorias.json é um objeto de taxonomia e regras, não uma lista de cadastros. Pendências e cruzamentos são auxiliares e requerem reconciliação específica antes de qualquer carga. Não importe esses três como fichas.

A prévia não consulta o banco. O lote aceita até 5.000 entradas e exige zero erros para gravar. Objetos idênticos com o mesmo ID são reduzidos a um. IDs conflitantes no mesmo arquivo bloqueiam a gravação. O importador remove sinalizadores de publicação e rejeita demonstrações. O banco calcula SHA-256 do conteúdo ordenado por ID. Repetir o lote não cria outra cópia. Entre lotes, ID ou CNPJ conflitante preserva o cadastro anterior e separa a entrada para revisão. Nomes normalizados iguais na mesma cidade geram alertas sem fusão. Cada entrada aponta para um candidato anterior, sem comparação fonética. A operação é transacional.

**Teste posterior somente com dados sintéticos.** Crie um arquivo local privado de teste com objetos fictícios, sem contatos, com IDs exclusivos como fixture-1. Obtenha o access token temporário de uma sessão de usuário administrador local via Supabase Auth. Use entrada oculta no terminal Bash e descarte o token ao terminar. Não grave esse token em arquivos ou no histórico.

```bash
node tools/backend/import.mjs private/fixture.json
read -rs -p 'Token de sessão local: ' LOCAL_USER_ACCESS_TOKEN
export LOCAL_USER_ACCESS_TOKEN
node --env-file=tools/backend/.env.local tools/backend/import.mjs private/fixture.json --apply-local
unset LOCAL_USER_ACCESS_TOKEN
```

Repita o teste com a mesma fixture e confira repeated=true. Valide a fila e a decisão no SDK e confira que a view pública continua vazia. Não carregue dados reais antes de revisar privacidade, retenção, permissões e testes de integração. Encerre os serviços locais com `supabase stop`.
