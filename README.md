# Tudo Seberi v0.1.1 — Guia comercial

Primeiro incremento funcional do projeto. **Prévia privada**: os 72 registros em 22 categorias vieram do levantamento anterior; nenhum está verificado ou autorizado para publicação. Não representam 72 empresas distintas confirmadas. O HTML de prévia e a pasta `private/` não devem ser publicados nem enviados a repositórios públicos.

## Abrir imediatamente

O pacote original v0.1 contém `Tudo_Seberi_PREVIA_LOCAL.html` para abrir no navegador. Esse arquivo não acompanha o pacote público. É uma cópia autocontida, com Vue e o CSV incorporados; não precisa de internet. O navegador pode restringir armazenamento e área de transferência em páginas `file://`; para desenvolvimento e favoritos persistentes, use o servidor local.

## Desenvolver no Ubuntu

Requer Node.js 18+ (preferencialmente LTS em suporte). Não há dependências a instalar: Vue 3.5.13 está incluído em `vendor/` com licença MIT.

```bash
cd tudo-seberi
npm run dev
```

Abra http://localhost:5173 no navegador. O servidor escuta apenas em 127.0.0.1. `Ctrl+C` encerra. Se a porta estiver ocupada: `PORT=5174 npm run dev`.

Para rodar testes: `npm test`. Para recriar o HTML local após alterações: `node make-local-preview.mjs`.

## O que funciona

- Página inicial responsiva, tema claro/escuro, categorias obtidas dos dados, filtros por cidade, categoria, verificação.
- Pesquisa por nome, categoria, palavras-chave, produtos e serviços preenchidos, ignorando acentos e com tolerância simples a um caractere. Sinônimos de categorias não afirmam a disponibilidade de produtos específicos.
- Perfis por ID em `#/comercios/ID`, campos não preenchidos exibidos como desconhecidos; links para origem no modo privado. Não presumimos WhatsApp a partir do telefone nem horários de funcionamento.
- Favoritos locais; não há sincronização entre dispositivos. Carregamento incremental de cards e mensagens de erro/estado vazio.
- Importação local de CSV/JSON, sem upload ao servidor; temporária, desaparece ao recarregar. Botão de restaurar base original. Não há conversão automática de CSV bruto da Receita: será necessário um adaptador para o formato cadastral e uma etapa de revisão.
- Na prévia, cópia de link local. Na versão pública, compartilhamento via WhatsApp e links de mapa/telefone/site quando informados e válidos. Links locais não funcionam em outros dispositivos.

## Arquitetura e troca de base

```
src/data/model.js       Parser CSV e normalização
src/data/repository.js  Adaptadores CSV, JSON e Supabase REST
src/data/search.js      Pesquisa e filtros
src/data/types.d.ts     Contrato de dados para futura migração TS
src/components/         Ícones e card reutilizável
src/main.js             Estado, navegação e interface Vue
config.js               Configuração de fonte e cidade
private/                CSV bruto e relatório, uso local
public-data/            CSV revisado para distribuição pública
supabase/               SQL inicial, ainda não aplicado
server.mjs              Servidor local, acesso restrito por lista
build.mjs               Gera dist/ sem incluir base preliminar
```

Modelo de entrada: `id,nome,categoria,municipio,uf,endereco,telefone,whatsapp,site,descricao,palavras_chave,produtos,servicos,publicar,verificacao`. Obrigatórios: id único, nome, município, UF. CSV em UTF-8 com vírgulas e aspas conforme necessário. Separe categorias, palavras-chave, produtos e serviços múltiplos com `|`. JSON usa as mesmas chaves em uma lista de objetos. Valores de `publicar`: true/false; `verificacao`: pendente/verificado. Não preencha campos por suposição.

Para trocar a base da prévia de forma permanente, substitua `private/estabelecimentos_preliminares.csv` por um CSV compatível, mantendo backup do original. Para testar JSON, use o botão de importação. Para outra fonte permanente, ajuste `config.js` (`provider: 'csv' | 'json' | 'supabase'`). Em modo dev, o URL CSV é deliberadamente substituído pela rota de prévia privada; para testar outro CSV permanente, substitua o arquivo privado. A interface sempre recebe o mesmo modelo normalizado. `public-data` contém a base revisada para o build; o JSON público é derivado do CSV revisado.

### Supabase (preparado, não conectado)

Crie um projeto Supabase e revise/execute `supabase/001_businesses.sql` no SQL Editor de um projeto novo. Importe exclusivamente campos comerciais revisados para a tabela `businesses` por ferramenta administrativa. Não importar a base cadastral bruta para uma tabela pública. A política RLS permite leitura anônima só de aprovados e verificados; sem escrita por clientes. Configure `provider: 'supabase'`, `supabaseUrl` e `supabaseAnonKey` em `config.js`. Nunca inclua service_role ou senhas. O adaptador usa REST e paginação; não foi testado contra instância real. Não existe login administrativo nesta versão. `.env.example` documenta variáveis previstas para futura adoção de Vite; ainda não são lidas pelo servidor.

## Publicação (somente depois de revisar os dados)

1. Confirme a autorização/licença de cada fonte e os contatos comerciais diretamente com os estabelecimentos. Remova dados pessoais, notas internas e duplicidades. Não publique dados extraídos de fontes com restrições de reutilização.
2. Preencha `public-data/estabelecimentos_aprovados.csv` apenas com campos destinados ao público e marque `publicar=true` e `verificacao=verificado` após revisão. A base inicial pública está vazia de propósito.
3. `npm run build` gera `dist/`. O build seleciona apenas campos públicos e registros aprovados e verificados; não copia `private/` nem o HTML local. O build não substitui a revisão humana de licença/privacidade.
4. `npm run preview` abre a versão pública local. No Cloudflare Pages, configure `npm run build` como comando de build, `dist` como pasta de saída. Nunca sirva a raiz do projeto nem a prévia privada.
5. Para GitHub, a lista `.gitignore` exclui `private/`, o HTML autocontido, `dist/` e configurações locais. Antes de publicar, confira manualmente os arquivos staged. Não publique o ZIP de desenvolvimento inteiro.

## Decisões e limites

A stack sugerida no projeto é Vue 3, TypeScript, Vite, Tailwind, Pinia, Vue Router, Supabase. Como o ambiente não teve acesso ao npm, usei Vue 3 já disponível localmente, JavaScript modular, CSS próprio, estado reativo Vue e navegação hash. Isso evita dependências externas e permite executar agora. O contrato TS facilita a migração, mas não há compilação TypeScript nesta entrega. Não há PWA, autenticação, moderação, CRUD de estabelecimentos, CRM, empregos, brique, destaques pagos, métricas ou metadados Open Graph específicos por perfil. São incrementos futuros, não funcionalidades prontas. O PDF descreve um MVP mais amplo; esta versão é um primeiro recorte do guia comercial, não o MVP final.

Na v0.1 original, 6 testes Node passaram, incluindo parser, base original, pesquisa, validação e filtragem pública. Interface autocontida executada em Chromium por injeção de HTML local, testando pesquisa, favoritos, detalhes e layout; a navegação direta ao servidor local via Chromium foi bloqueada pelo ambiente, mas requisições HTTP de teste ao servidor funcionaram. Supabase e deploy não foram executados.

Próxima etapa sugerida: cadastro/edição e aprovação dos estabelecimentos com Supabase Auth e RLS para papéis administrativos, importação de staging, validação dos contatos e consolidação dos cadastros. Depois, empregos, autônomos e brique.

## GitHub Pages — demonstração não comercial

O pacote para GitHub não contém os 72 registros preliminares. Para testar com eles no Ubuntu, copie o CSV original para `private/estabelecimentos_preliminares.csv` (crie a pasta), que já está no `.gitignore`. Sem ele, a prévia usa a base pública. A demonstração hospedada começa sem registros.

Crie o repositório `tudo-seberi` sem arquivos iniciais, envie o conteúdo deste pacote à branch `main` e configure Settings > Pages > Source > GitHub Actions. Na aba Actions, execute o workflow se necessário. Apenas `dist/` será publicado. `npm test` e `npm run build` funcionam sem o CSV privado.

Não hospede a operação comercial do projeto no GitHub Pages. Para o lançamento comercial, utilize outra hospedagem adequada. Consulte https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits.

Veja [CHANGELOG.md](CHANGELOG.md).
