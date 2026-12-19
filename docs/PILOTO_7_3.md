# Etapa 7.3 · catálogo comercial em preparação

Base 8c5e881 em feat/v0.3.0-backend, 19/12/2026. A demonstração continua na v0.2.0. A v0.3.0 segue em preparação. O painel permanece na revisão 72 com contrato SQL 20261216000100. A distribuição separada usa o contrato catalog-1 e identifica cada revisão por SHA-256.

## Decisão para o lançamento

Começar com o catálogo estático em uma origem HTTPS exclusiva para uso comercial. Manter banco, painel, CLI, Auth, CRM e originais em ambiente privado. Assim a consulta pública continua disponível com o computador administrativo desligado. A demora entre uma correção e a entrega de nova versão é o principal custo operacional. GitHub Pages permanece exclusivo da demonstração não comercial.

| Critério | Estático recomendado | Dinâmico posterior |
|---|---|---|
| Dependências públicas | HTML, Vue pré-compilado, CSS, JSON e capas | Serviço de leitura, gateway, banco e armazenamento |
| Despesa | Hospedagem de arquivos e tráfego conforme contrato | Também computação, banco, observabilidade e manutenção |
| Atualização | Gerar, conferir e substituir versão completa | Revalidar a projeção a cada alteração e invalidar caches |
| Operação offline | Continuam disponíveis os dados da última versão | Consulta depende do serviço de origem |
| Administração remota | Continua privada e local | Exige novo ambiente, MFA, recuperação, sessão e privilégios mínimos |

A aplicação mantém o contrato createRepository().list(). O adaptador estático lê apenas /catalog.json sem cookies ou redirecionamentos. É possível servir o mesmo contrato por uma projeção dinâmica, mantendo busca, componentes, favoritos, hash e links HTTP. Preservar IDs na migração. O adaptador Supabase existente segue disponível no código-fonte. A distribuição independente exclui o cliente do backend. Adiar a mudança para Supabase gerenciado até haver necessidade de edição remota, atualização imediata ou volume incompatível com a distribuição inteira.

## Ensaio local isolado

Usar Node 22.12 ou posterior com as dependências de tools/backend instaladas. A porta do ensaio é 5475 em 127.0.0.1. O comando de preparação aceita somente cenários sintéticos definidos em código. A execução não chama Docker, Supabase ou os servidores da homologação existente. Não há formulário administrativo novo. O acesso à pasta privada é do operador local.

1. Execute `npm run piloto -- previa inicial`. Confira os campos, as imagens indicadas, as inclusões, alterações e retiradas. A última linha contém a identificação da prévia.
2. Use `npm run piloto -- confirmar inicial IDENTIFICACAO todos` para confirmar o conjunto. Para conferir individualmente, substitua todos pela lista completa dos IDs alterados separados por espaços. Cada mudança exige confirmação, inclusive as retiradas. A lista parcial é recusada para evitar um lote incompleto.
3. Execute `npm run piloto -- verificar`. Para iniciar o servidor quando estiver parado, use `npm run piloto:servir`. A unidade transitória seberi-piloto-73 já foi iniciada nesta máquina. Abra [o piloto](http://127.0.0.1:5475/) e teste também [uma ficha](http://127.0.0.1:5475/comercio-varanda-do-milho-exemplo~lab-milho).
4. Partindo de inicial, repita a prévia com atualizada e confirme com `npm run piloto -- confirmar atualizada IDENTIFICACAO lab-milho`. Confira Bolo de milho. Use `npm run piloto -- voltar inicial` para prévia de retorno e `npm run piloto -- voltar inicial IDENTIFICACAO lab-milho` para confirmar. O retorno gera nova revisão e exige igualdade com os arquivos da versão anterior. Recusa reinclusões.
5. Partindo de atualizada, use retirada para remover lab-mesa e conferir o 404 do HTML e da imagem. Use vazia para ensaiar retirada total. Para reiniciar o cenário sintético, gere e confirme outra prévia inicial. Essa simulação concede novas decisões fictícias. Em operação, qualquer reinclusão exige nova autorização comprovada.

O ensaio oferece sete categorias e contatos com DDD inexistente. O compartilhamento copia o endereço local e não abre aplicativos externos. As imagens são ilustrações internas em SVG. A demonstração de 100 registros, a operação e a homologação anterior continuam separadas. Nenhum cenário de laboratório pode ser enviado à hospedagem.

## Contrato de publicação e auditoria

A biblioteca em tools/pilot recebe uma fotografia completa e consistente, um mapa independente de aprovações por ID e as imagens privadas explicitamente vinculadas. A CLI cria apenas fotografias fictícias. A integração de leitura com a operação continua desligada. Não existe chave de ambiente para liberar exportação real. O antigo build por CSV foi fechado para impedir contorno. O build padrão aceita apenas demo.

- O adaptador futuro deve obter a autorização do administrador no banco, registrar ator, decisão, finalidade, evidência, validade e revogação e fornecer apenas decisões vigentes. Usar transação consistente, fonte completa, sessão revalidada e AAL2. Não aceitar autorizações declaradas no cadastro ou pelos visitantes. O hash da revisão vincula a decisão ao conteúdo. Ele não autentica o operador.
- Exigir ID estável, aprovação, verificação, publicação, ausência de arquivamento e origem real explícita. A projeção comercial descarta exemplos, pendências e ausência de decisão. Aprovar separadamente indexação e cada campo. Os únicos obrigatórios são nome, município, UF e categoria. Opcionais são descrição, produtos, serviços, horários, telefone e WhatsApp comercial autorizado. ID e indicadores públicos são controlados pelo gerador. Contatos pessoais, CRM, notas e origem fiscal não são campos de saída. A triagem de texto é auxiliar. Cabe ao responsável verificar nomes, descrições, ofertas, titularidade e ausência de dados pessoais indevidos.
- A capa requer direito de uso e SHA-256 dos bytes aprovados. Na preparação comercial o decodificador isolado recebe JPEG, PNG ou WebP e gera WebP sem metadados do original. Requer Linux, Bubblewrap e Pillow nessa máquina. O site não executa decodificador, Docker ou Storage. Limites atuais de 500 fichas, uma capa por ficha, 6 MiB por original e 32 MiB de originais por distribuição. Aumentar somente após medir consumo e desempenho.
- A prévia contém as linhas projetadas e o relatório de diferenças. Conferir também o conteúdo visual das capas. A confirmação verifica contrato, versão anterior, integridade e lista de decisões. O escritor usa exclusão mútua, refaz a projeção sob bloqueio, verifica o conteúdo gravado e revalida antes da troca atômica de current. Repetir a mesma confirmação ativa só verifica os arquivos. A operação é local ao sistema de arquivos. O destino comercial precisa de coordenação entre a revisão no banco e a promoção no provedor.
- Em private/piloto-73 cada diretório de versão guarda site/, manifest.json e o registro de confirmação da preparação. Somente site/ de uma geração **comercial autorizada** seria distribuível, em raiz separada do laboratório. As revisões anteriores e confirmações permanecem privadas. Conferir a cadeia de versões, os hashes e a lista de arquivos. Proteger o manifesto de referência em local independente antes da entrega. Hashes locais não protegem contra substituição conjunta por quem controla a máquina.
- Em TS-PUB-001 conferir a origem, o estado ativo, a versão da ferramenta e as aprovações. Gerar nova prévia. Se faltar energia, primeiro verificar current e a integridade, confirmar ausência de escritor e preservar o diretório de trabalho para análise antes de remover manualmente um bloqueio residual. Nunca apontar current diretamente para cópia antiga.

## Segurança do estático e retirada urgente

Hospedar na raiz do domínio aprovado. Configurar HTTPS, negar listagem, impedir acesso a versões de prévia e origens alternativas. Servir /comercio-slug~id pelo HTML de mesmo nome com extensão .html, sem mudar o endereço. Não aplicar fallback geral de SPA. Em renomeação, redirecionar o slug antigo apenas se o ID ainda estiver publicado. Links por fragmento continuam válidos. Aplicar _headers ou regras equivalentes, testar CSP, no-store, ausência de cookies, 404 e ausência de caches intermediários. Não expor artefatos de ensaio, uploads ou repositório Git.

Sitemap e canonical dependem de liberação global e de decisão individual. Fichas públicas sem permissão de indexação ficam com noindex e fora do mapa. A capa Open Graph depende da autorização de mídia. A raiz, a busca e o JSON público podem revelar os nomes publicados. Noindex não oferece sigilo. Para proibir qualquer visibilidade pública, retirar a ficha inteira. No laboratório o mapa está ausente e há bloqueio de robôs.

1. Em incidente, suspender promoções, revogar a autorização e bloquear no provedor as rotas afetadas. Se não for possível retirar prontamente JSON, páginas e imagens, substituir o site por manutenção ou catálogo vazio.
2. Gerar versão limpa em diretório novo, confirmar retiradas e conferir manifesto. Substituir a árvore completa. Nunca sobrepor somente os novos arquivos. Desabilitar acesso a versões antigas pelo host ou pela CDN.
3. Expurgar HTML, JSON, capas, mapa e variantes de URL no provedor. Confirmar por requisições externas a ausência no catálogo, a resposta 404 ou 410 e os cabeçalhos. Abrir uma aba antiga e conferir atualização ao retornar o foco. O cliente reconsulta a cada minuto com a página visível. Cópias já baixadas e prévias de terceiros podem persistir.
4. Registrar o incidente e solicitar remoção dos índices quando necessário. Em falha de código, recompor a interface anterior com as decisões atuais e repetir a validação. Nunca reativar uma exposição revogada por rollback.

## Segurança da opção dinâmica

O gateway de leitura do ensaio serve apenas GET e HEAD em /catalog.json a partir do artefato verificado. A origem é fixa, sem CORS cruzado, proxy genérico, cookies ou cabeçalhos de autorização. A fonte é uma função local sem porta independente. URLs de Auth, REST, RPC e Storage não são encaminhadas. O limite local por processo é para homologação.

A arquitetura administrativa anterior ainda usa Docker para descobrir a configuração, concluir a transação de mídia e limpar reservas. O Kong local continua em loopback com CORS curinga. Não expor a pilha atual. Para administração remota, substituir docker exec por transação parametrizada com papel mínimo e revalidação da sessão, limitar Storage por operação, usar trabalhador isolado e testar concorrência. Exigir rede privada ou restrição equivalente no provedor, negar acesso direto na origem, validar RLS mesmo sem gateway, CORS por origem exata, cotas por IP e identidade e autenticação reforçada. A restrição do navegador sozinha não bloqueia clientes diretos.

## Checklist para o proprietário

- [ ] Aprovar finalidade, responsável editorial, base legal, canal de retirada e evidências de direitos sobre cada ficha, contato e imagem.
- [ ] Autorizar separadamente a integração com a base real e o primeiro lote. Validar permissões, concorrência, auditoria e revogação com a fonte definitiva.
- [ ] Definir custódia independente e janela de backup, validar recuperação fora da máquina e nomear responsável por incidentes. Ver [continuidade](CONTINUIDADE.md).
- [ ] Aprovar hospedagem comercial, custo, contrato, domínio e tratamento de dados. Validar em prévia privada HTTPS, caminhos, headers, indexação, acessibilidade, rede lenta, retirada e invalidação de cache no provedor.
- [ ] Aprovar explicitamente o artefato, a transferência, a alteração de DNS, a publicação e a indexação. Nenhuma dessas ações foi executada.

## Migration 20261219000100 e resultados locais

**Elegível para aplicação gradual após autorização.** A otimização é independente do piloto. A consulta de leitura nas duas bases encontrou 16 migrations, última versão e contrato 20261216000100. O corpo atual de public.quality_page(jsonb, integer) coincide com a função anterior de 20261215000900_quick.sql. Ambas têm SECURITY DEFINER, estabilidade STABLE, search_path vazio, sem execução por anon e com execução por authenticated. O controle administrativo interno permanece. Há zero avaliações de campos na operação e três na homologação, pouca evidência para alta densidade de avaliações.

A migration substitui apenas a função, materializa a seleção e calcula revisões sob demanda. Não altera tabelas, parâmetros, retorno ou contrato. Em laboratório, os resultados JSON comparados coincidiram. No ensaio da etapa, o plano filtrado passou de 123,5 para 107,8 ms e de 44.670 para 25.106 acessos a blocos em cache. A API registrou 76,9 ms para a visão geral, 97,4 ms com filtros e 105,9 ms com pesquisa. São amostras em máquina local. Há risco de regressão por distribuição, estatísticas, avaliações densas, memória ou bloqueio durante substituição.

1. Antes da aplicação, repetir identificação de projeto e porta, confirmar histórico e corpo anterior, inventário e cópia recente autenticada. Separar a definição anterior com pg_get_functiondef e conferir dono, ACL, search_path e contrato. Fixar tempo limite para bloqueio e executar em janela sem edições.
2. Mediante autorização, começar pela homologação. Medir visão geral, filtros, busca, paginação, avaliações e edição concorrente com massa sintética descartável representativa. Validar negativas de acesso e comparar contagens. Só então decidir a operação.
3. Em regressão, suspender alterações, preservar evidências e aplicar migration compensatória revisada com CREATE OR REPLACE da definição anterior em transação. Conferir ACL, resultados e histórico. Não executar o arquivo quick inteiro, apagar histórico ou restaurar o banco sobre dados novos. Nenhuma migration foi aplicada nas bases persistentes nesta etapa.

A suíte descartável confirmou RLS, RPCs, autenticação, MFA, sessão revogada, mídia, cópia adulterada recusada e recuperação com novo login AAL2. O piloto passou no Chrome com larguras de 360 e 1280 pixels, imagens, temas, busca, filtros, favoritos e compartilhamento local. Confirmados ciclo de atualização, rollback, retirada com 404 da ficha e imagem, recusa de reinclusão pelo retorno e retirada total. O cenário inicial foi recomposto. O compartilhamento externo e a invalidação em CDN não foram ensaiados.

Na validação geral, 36 testes passaram e um foi ignorado pela ausência do CSV preliminar opcional. O backend passou com PGlite, os cenários de autorização e o gateway. O build e a pré-compilação da demonstração mantiveram os 100 exemplos. A verificação npm do backend não reportou vulnerabilidades. Os inventários privados de operação e homologação coincidiram antes e depois. A verificação de idade e autenticidade das duas cópias existentes passou.
