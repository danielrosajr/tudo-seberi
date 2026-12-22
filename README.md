# Tudo Seberi v0.2.0

**Sua cidade em um só lugar.** Guia comunitário de Seberi/RS. A [demonstração no GitHub Pages](https://danielrosajr.github.io/tudo-seberi/) é não comercial e apresenta **100 estabelecimentos fictícios em 20 categorias**. Nenhum exemplo é uma recomendação, contato ou endereço real.

## Trabalho diário

Na etapa 7.8, abra **Assistente de cadastro → Continuar de onde parei**. A [retomada por conta, criação direta e comparação de sugestões](docs/CONTINUIDADE_CADASTRO.md) usa a migração 20261223000100. Guarde a etapa e salve os formulários antes de sair.

Veja como [comparar cadastros com histórico e revisar nomes alternativos](docs/MESCLAGEM.md). A central da etapa 7.7 depende da migração 20261222000100, com autorização específica.

Comece pelo [Assistente de cadastro](docs/ASSISTENTE.md). Na fila, escolha **Cadastro guiado**. Em Próximas ações, use **O que fazer agora?** para ver até três sugestões. Correções estruturadas, busca ampliada e vínculo de rascunhos livres dependem da migração local 20261221000100, sujeita a autorização específica.

Consulte a [rotina de revisão e autorização](docs/ROTINA_EDITORIAL.md) e o [ensaio de recuperação em outro computador](docs/CONTINUIDADE.md). A preparação privada é independente da geração de arquivos fictícios.

## Ajuda do painel administrativo

Consulte o [roteiro de orientação](docs/AJUDA_ADMIN.md). Na própria tela, abra **Como utilizar esta página?** para acompanhar o procedimento ou **Central de ajuda** para pesquisar uma dúvida.

## Central de publicação · etapa 7.4

Veja o [fluxo editorial e os resultados em homologação](docs/EDITORIAL_7_4.md). O painel em 5574 prepara distribuições locais exclusivamente fictícias.

## Piloto comercial · etapa 7.3

Veja o [roteiro de homologação e publicação](docs/PILOTO_7_3.md). O ensaio local em http://127.0.0.1:5475 usa sete fichas sintéticas. Comece com `npm run piloto -- previa inicial` após instalar as dependências do backend. A operação e a homologação persistente continuam separadas.

## Segurança · v0.3.0 em preparação

A [etapa 7.2.1](docs/INFRA_7_2_1.md) permanece local. Para ensaiar a demonstração pré-compilada, instale as dependências de tools/backend e execute `npm run build:static`. O painel e catálogo usam pré-compilação de templates Vue no servidor, autenticação administrativa com TOTP opcional e autorização por sessão no PostgreSQL. Abra Segurança da conta no painel para configurar o autenticador. Antes de cadastrar, leia [MFA e recuperação](docs/SEGURANCA_7_1.md). A exigência global permanece desligada.

Consulte [instalação e atualização](docs/SUPABASE_SETUP.md#13-etapa-71), [backups protegidos](docs/CONTINUIDADE.md), [privacidade](docs/PRIVACIDADE.md), [minutas](docs/MINUTAS.md) e [pendências para hospedagem](docs/HOSPEDAGEM.md). Não há liberação para produção, solicitações ou métricas públicas.

## Executar a demonstração

Use Node.js 18+ (CI com Node 24). Não há instalação de pacotes. Vue 3.5.13 e sua licença MIT estão em `vendor/`.

```bash
npm test
npm run build
npm run preview
```

Abra http://localhost:5173 e encerre com Ctrl+C. Para mudar a porta use `PORT=5192 npm run preview`. O servidor escuta apenas em 127.0.0.1. Rode o build novamente após editar arquivos da demonstração.

## Modos de dados

| Modo | Como executar | Fonte |
| --- | --- | --- |
| demo | Padrão do config.js. Execute build e preview | Apenas public-data/demo/estabelecimentos_demo.csv |
| development | npm run dev | O servidor substitui o modo localmente. Com o provedor CSV, usa private/estabelecimentos_preliminares.csv ou o CSV aprovado quando o privado está ausente |
| piloto | npm run piloto:servir após a confirmação local | Artefato sintético separado com JSON e fichas HTTP |

Deixe `mode: 'demo'` na main. O build recusa development. A importação de CSV e JSON fica em development, aceita até 20 MB e substitui os dados apenas na sessão, sem upload. Use “Restaurar base padrão” ou recarregue. O tema e os favoritos ficam no navegador, separados por modo. Importações têm sua própria identificação. As chaves da v0.1.1 não são migradas automaticamente.

O levantamento preliminar de 72 registros não foi autorizado para publicação. Nunca envie a pasta `private/`, relatórios ou `Tudo_Seberi_PREVIA_LOCAL.html` ao repositório ou à hospedagem. Com o CSV privado presente, `node make-local-preview.mjs` gera esse HTML autocontido para uso local. Em file:// o navegador pode limitar armazenamento e cópia de links.

## Usar o guia

- Explore categorias e abra perfis em `#/comercios/ID`. Em “Buscar”, combine cidade, categoria, busca instantânea, ordem A–Z e verificação (fora da demo). Carregue mais resultados em lotes de 12. O botão de retorno conserva a pesquisa na sessão.
- Experimente “pamonha”, “picadão”, “internet rural”, “conserto de celular”, “eletricista”, “gás de cozinha” e “frete”. A pesquisa considera nomes, categorias, palavras-chave, produtos, serviços, sinônimos, acentos e erros simples. Confira o perfil antes de presumir a oferta de um produto.
- Categorias populares usam a quantidade de registros da cidade com desempate pela ordem da fonte. Os destaques ilustram categorias diferentes, sem métricas de audiência, avaliações ou patrocínio.
- Salve pelo coração. Nos perfis reais em produção, o compartilhamento abre o WhatsApp e contatos dependem dos campos disponíveis. Na demo, ligações, links externos, mapas e compartilhamento estão desativados.
- Publicar e Perfil sinalizam desenvolvimento. Na demonstração ainda não há autenticação, cadastro, aprovação administrativa, CRM, módulos de empregos e classificados, pagamentos ou PWA.

## Arquitetura e dados

Vue 3 com módulos JavaScript, CSS próprio e rotas hash. `src/main.js` coordena estado, páginas e navegação. `src/components/` contém navegação, pesquisa, ícones, cards e detalhes. Em `src/data/`, model valida e normaliza, repository adapta as fontes, modes separa os modos, navigation define atalhos e search filtra os registros. Veja também AGENTS.md.

Use CSV UTF-8 com cabeçalho ou JSON em lista de objetos. Campos canônicos de entrada:

```
id,nome,categoria,municipio,uf,endereco,telefone,whatsapp,site,descricao,palavras_chave,produtos,servicos,publicar,verificacao
```

Exija ID único e estável, nome, município e UF. Separe categorias, produtos, serviços e palavras-chave com |. Em exemplos, acrescente a coluna demo com valor true, use prefixo demo-, publicar=false, verificacao=pendente e deixe contatos vazios. Não coloque exemplos no CSV aprovado. Não há conversão automática de dados cadastrais brutos.

O build comum aceita apenas demonstração. Um CSV aprovado por si só não autoriza publicação. O piloto exige revisão por campo e autorização independente de contatos, mídia e indexação. A leitura da operação para fins comerciais permanece desativada.

O provedor padrão é csv. Fora da demo, config.js admite json e supabase. O adaptador REST usa paginação, HTTPS e chave pública anônima. O protótipo SQL anterior foi arquivado. As migrations e as ferramentas isoladas para a próxima versão estão descritas em [Configuração local do Supabase](docs/SUPABASE_SETUP.md). A integração local com Auth e PostgREST foi validada com dados sintéticos. O guia integrado usa outro servidor local e consulta somente a visão pública. Nunca inclua senhas, service_role ou dados administrativos no cliente.

## Administração local · v0.3.0 em preparação

Com Supabase local e todas as migrations aplicadas, execute `npm run admin --prefix tools/backend` e acesse [o painel](http://127.0.0.1:5174/#/admin). Veja [configuração, conta permanente e testes](docs/SUPABASE_SETUP.md). O servidor próprio usa Vue e o SDK oficial já instalado nas ferramentas. A demonstração v0.2.0 não carrega o painel. Use somente dados sintéticos em testes.

Para abrir o [guia integrado](http://127.0.0.1:5175/#/buscar), mantenha também `npm run catalog --prefix tools/backend` em execução. Crie uma categoria, salve a ficha fictícia, adicione ofertas em **Abrir** e publique após revisar. Ao editar a ficha ou uma oferta, publique novamente. A busca usa apenas os registros publicados. [Backup, prévia de categorias e testes isolados](docs/SUPABASE_SETUP.md#7-etapa-4).

### Ambiente independente para homologação

Na raiz, execute `npm run homolog:start` e abra o [painel fictício](http://127.0.0.1:5374/#/admin) e o [catálogo fictício](http://127.0.0.1:5375/#/buscar). Acesso local em `private/homolog/acesso.txt`. Use `npm run homolog:status` para conferir e `npm run homolog:stop` para parar. O comando `npm run homolog:reset` exige confirmação explícita conforme o roteiro e descarta apenas os ensaios e troca suas senhas. Leia o [roteiro e os pré-requisitos](docs/HOMOLOGACAO.md).

### Etapa 6.3 · revisão da homologação

Abra a [Visão geral de homologação](http://127.0.0.1:5374/#/admin/inicio). Se já estiver conectado, use Sair para testar o login. A conta de revisor acessa somente a fila. Cada tela oferece um tutorial opcional. Em Qualidade e Próximas ações, escolha as colunas e clique em um campo para avaliar ou preencher o rascunho. Na Agenda, combine o tipo com os demais filtros.

O painel atual requer a [atualização local da etapa 7.1](docs/SUPABASE_SETUP.md#13-etapa-71). O [roteiro de homologação](docs/HOMOLOGACAO.md) inclui testes sem apagar os ensaios anteriores.

### Etapa 6.2 · homologação local

Consulte o [roteiro por módulo](docs/HOMOLOGACAO.md) e os [critérios para a etapa 7](docs/ETAPA_7.md). Abra [Revisão assistida](http://127.0.0.1:5374/#/admin/pares) para preparar decisões humanas independentes. A triagem mostra relatórios e recuperação individual de aprovações. Qualidade separa ausência de conteúdo e pendência de trabalho.

### Etapa 6.1 · triagem e qualidade

Após migrar e reiniciar os dois servidores, atualize uma vez as abas abertas na versão anterior. Confira [Diagnóstico e suporte](http://127.0.0.1:5174/#/admin/suporte). Acesse [Triagem inteligente](http://127.0.0.1:5174/#/admin/triagem) para simular uma seleção, [Qualidade cadastral](http://127.0.0.1:5174/#/admin/qualidade) e [Próximas ações](http://127.0.0.1:5174/#/admin/acoes) para organizar revisões. A confirmação do lote é exclusiva do administrador.

Consulte [triagem](docs/TRIAGEM.md), [qualidade](docs/QUALIDADE.md), [suporte](docs/SUPORTE.md) e [roadmap](ROADMAP.md).

### Etapa 6 · operação comercial local

Acesse **Duplicidades** para comparar origens, escolher um principal, conferir a prévia e recuperar decisões. **Comercial** reúne a tabela e o Kanban. Abra o candidato para registrar verificações, contatos e compromissos. Em **Estabelecimentos**, complemente o rascunho e revise as fotos antes de publicar. **Usuários** permite revisar acessos sem excluir contas.

O servidor de imagens depende do Storage local, Docker, Bubblewrap com namespaces de usuário disponíveis e Python do sistema com Pillow. Consulte [operação, segurança e restauração](docs/SUPABASE_SETUP.md#9-etapa-6). O Pages continua demonstrativo.

### Etapa 5 · revisão privada

Acesse a [fila real local](http://127.0.0.1:5174/#/admin/fila?base=real) como administrador. Acompanhamento comercial, decisão cadastral e publicação são etapas independentes. O painel lê somente a projeção administrativa. A carga real usa a ferramenta offline com contrato separado, sem upload pelo navegador. Veja [procedimento e limitações](docs/SUPABASE_SETUP.md#8-etapa-5).

## Publicação

O workflow .github/workflows/pages.yml roda em pushes na main e por execução manual com GitHub Actions como fonte do Pages. Executa testes, gera dist/, exige o catálogo de demonstração e bloqueia arquivos privados conhecidos e links simbólicos antes do envio. Somente dist/ é publicado. Não sirva a raiz do repositório. A hospedagem comercial será definida posteriormente. Consulte os [limites do Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) e o [histórico de versões](CHANGELOG.md).
