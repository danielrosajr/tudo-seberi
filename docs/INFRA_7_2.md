# Infraestrutura 7.2 · preparação local

Consulte a [validação local 7.2.1](INFRA_7_2_1.md) para os resultados posteriores e bloqueios de hospedagem.

## Ambientes e divergências

Base de revisão d813e4b. O domínio registrado não implica hospedagem. A demonstração 0.2.0 usa CSV fictício. O painel em preparação informa frontend 72 e mantém o contrato de banco 20261216000100. São 16 arquivos SQL nesta revisão. Os números de etapas antigas no roteiro de instalação são históricos.

| Ambiente | Painel / guia | API / PostgreSQL | Uso |
|---|---|---|---|
| tudo-seberi | 5174 / 5175 | 54321 / 54322 | operação local privada |
| seberi-homolog | 5374 / 5375 | 56321 / 56322 | ensaio manual fictício |
| seberi-test-* | 5274 / 5275 | 55321 / 55322 | testes descartáveis |
| Pages | nenhum painel | sem API | demonstração não comercial |

As portas de API e banco persistentes escutavam em loopback. Os servidores web estavam parados. Os dois ambientes compartilham máquina, Docker e risco de indisponibilidade. Não são redundância. Desenvolvimento com dados sintéticos em projeto descartável. Reservar a operação para trabalho autorizado e a homologação para ensaios reproduzíveis.

A pausa de tudo-seberi-dev foi informada pelo operador. Sua finalidade aparente é desenvolvimento remoto. Sem referência vinculada na CLI local, URL e chave vazias em config.js e nenhum consumidor ativo encontrado. O adaptador opcional exige seleção explícita. A pausa não participa dos fluxos acima. Estado, região, permissões, conteúdo e histórico remoto não foram consultados. Deixar pausado, sem sincronização ou chamadas para evitar inatividade. Se necessário, inventariar separadamente antes de decidir o destino. Não reutilizar como produção.

## Custos consultados em 18/12/2026

Valores de tabela em dólares americanos. Estimativas para um projeto ou máquina, sem taxa inicial adicional computada. Primeiro mês igual ao recorrente, sem promoções. Não incluem câmbio, tributos, renovação do domínio, mão de obra, SMTP, excedentes, cópia externa ou gateway pago.

| Opção | US$/mês | Limites e operação |
|---|---:|---|
| Estático com Supabase Free para laboratório | 0 | Banco 500 MB, pausa após uma semana inativo. Manter cópia própria. Inadequado para continuidade operacional |
| Estático separado e Supabase Pro | 25 | Um projeto Micro com crédito incluído, disco de 8 GB, backups diários por sete dias. Menor manutenção de banco. Sem garantia de alta disponibilidade assumida |
| VPS Lightsail Linux com IPv4 | 24 ou 44 | 4 ou 8 GB de RAM. 4 GB é o mínimo do Supabase autogerido. Preferir 8 GB para margem. Máquina única, atualizações, firewall, snapshots e recuperação sob responsabilidade própria |
| Híbrido com Pro e VPS de 4 GB para gateway e mídia | 49 | Escala processamento separadamente. Dois serviços para monitorar, com custo de tráfego e manutenção. Adiar até haver demanda |

Fontes de [planos Supabase](https://supabase.com/pricing), [limites do Docker](https://supabase.com/docs/guides/self-hosting/docker), [Lightsail](https://aws.amazon.com/lightsail/pricing/) e [ativos estáticos Cloudflare](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Requisições de arquivos estáticos gratuitas, execução de Worker tarifada à parte. [Backups do banco](https://supabase.com/docs/guides/platform/backups) não recuperam os arquivos do Storage.

## Arquitetura recomendada

Começar com catálogo estático separado e Supabase Pro dedicado quando houver autorização. Escalar compute conforme métricas. Manter SQL versionado e adaptadores. Para trocar de fornecedor, ensaiar PostgreSQL, políticas, identidades Auth, fatores, objetos e URLs em destino isolado. O painel atual depende da CLI e de Docker e não está pronto para hospedar.

- Reservar o domínio raiz ao guia, admin em origem separada com acesso restrito e API atrás de gateway. Certificado automático, redirecionamento HTTPS e HSTS após confirmar subdomínios. CORS por origem exata, sem credenciais com curinga. Negar acesso direto à origem que contorne o gateway. Se o provedor não permitir, restringir grants e aplicar cotas também na camada de serviço antes da abertura.
- Manter o guia sem API de escrita. Para futura leitura dinâmica, começar com 60 pedidos/minuto por IP, ajustar em teste com NAT rural. Login por conta e IP com espera progressiva, uploads por identidade, tamanho e concorrência. Responder 429 com Retry-After. O limitador atual é local por processo, sem confiar em cabeçalhos encaminhados.
- Segredos separados por ambiente em cofre, acesso mínimo e rotação ensaiada. Nunca empacotar configurações privadas. Hoje o SDK mantém sessão no navegador. Para painel hospedado preferir sessão curta em cookie Secure, HttpOnly, SameSite=Strict, sem Domain, com validação de origem e CSRF. Exigir MFA, revogação e revalidação no banco.
- Isolar mídia em processo sem rede, usuário sem privilégios, raiz somente leitura, limites de CPU, memória e tarefas, sem socket Docker. Manter imagens corrigidas e fixadas por digest. Os limites Linux do decodificador complementam a validação de formato e pixels. Ainda há execução síncrona e privilégios locais.
- Usar compressão, revalidação de HTML e scripts sem hash, cache longo somente com nomes versionados, no-store no painel e dados revogáveis. Invalidar CDN na retirada de conteúdo. O ensaio build:static produz apenas demonstração e _headers para provedor compatível. Pages continua no build comum. A prévia local não interpreta _headers.

## Catálogo e liberação

Busca, filtros e favoritos continuam locais. Links por fragmento abrem a ficha e atualizam o título. Robôs de compartilhamento recebem Open Graph geral. A página 404 atende caminhos HTTP inexistentes, e um fragmento desconhecido de ficha recebe orientação no aplicativo. O robots.txt do Pages em subdiretório não controla o host. Preservar meta noindex e proteção de acesso. A função indexing prepara o sitemap apenas da raiz em cenário aprovado, sem ativação no build. Antes de indexar, integrar canonical, robots e sitemap no domínio definitivo, verificar Google Search Console e criar URLs HTTP por ficha com HTML, imagem autorizada e metadados próprios. Nunca listar filtros ou registros retirados.

## Continuidade e checklist

- [ ] Seguir [continuidade](CONTINUIDADE.md). Agendar snapshot diário com chave separada e monitor a cada 15 minutos por timer de usuário. O monitor executa primeiro a limpeza de diagnósticos acima de 100 ou anteriores a sete dias mesmo se o painel cair. Não ativado em bases persistentes. Alertar também por ausência de cópia verificada em 24 horas e queda externa. Testar restauração sintética antes de liberar.
- [ ] Comparar inventários protegidos, permissões e vínculos antes e depois. Sem acesso ao socket na revisão, só foi possível autenticar duas cópias anteriores de cada ambiente. Não houve migração. Repetir integração Docker, MFA, restauração e carga. A paginação evita percorrer páginas vazias. Medir planos de quality_page em carga sintética antes de mudar agregações e índices.
- [ ] Validar a [lista de hospedagem](HOSPEDAGEM.md), incluindo privacidade, autorização individual, recuperação, revisão de dependências nativas, teclado, leitor de tela, rede lenta e carga. Nenhuma autorização de lançamento implícita.
- [ ] Guardar artefato e contrato anteriores. Em erro de acesso, publicação indevida ou indisponibilidade, bloquear escritas, retirar conteúdo afetado, invalidar cache e retornar ao último artefato compatível e autorizado. Conferir saúde, negativas de acesso e fichas. Em divergência SQL, preservar auditoria e reconciliar em cópia isolada antes de qualquer restauração autorizada.
