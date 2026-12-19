# Etapa 7.2.1 · validação local em 19/12/2026

Base 7b1571d da branch feat/v0.3.0-backend. Mantidos v0.2.0 da demonstração e v0.3.0 em preparação. O painel continua na revisão 72 com contrato 20261216000100. A migration adicional 20261219000100 altera somente o plano da consulta, sem mudança de contrato. Aplicada apenas nos testes descartáveis.

## Disponibilidade

A conta já fazia parte de docker. A sessão do terminal e o gerenciador systemd do usuário ainda não tinham o grupo suplementar. Usamos sg para carregar o grupo atribuído. Socket root:docker 0660 preservado. Não conceder acesso ao grupo para contornar uma negativa.

Com pilhas existentes ativas, executar na raiz em uma sessão que tenha acesso ao Docker local. Para a sessão antiga, usar `sg docker -c 'bash tools/backend/web-local.sh operational'` e repetir com homolog. As unidades transitórias de usuário iniciam apenas a parte web. O catálogo dispensa Docker. Para encerrar só a parte web, usar `systemctl --user stop seberi-{operational,homolog}-{admin,catalog}` em Bash. Não há início automático após reiniciar a máquina.

| Ambiente | Painel | Guia | API / banco |
|---|---:|---:|---|
| Operação | 5174 | 5175 | 54321 / 54322 |
| Homologação fictícia | 5374 | 5375 | 56321 / 56322 |
| Testes descartáveis | 5274 | 5275 | 55321 / 55322 |

Endereços em 127.0.0.1. Painel em /#/admin. Sem vínculo project-ref na raiz. Os fluxos verificados usam apenas as APIs de loopback, com Supabase remoto fora do fluxo. A pausa foi informada pelo operador. Não consultamos o estado remoto.

## Continuidade

Cópias AES-256-GCM de operação às 03:23:05 UTC e homologação às 03:23:08 UTC, na árvore privada conforme [continuidade](CONTINUIDADE.md). Sem expurgo de backups. Verificamos etiqueta, lista do dump, projeto, contrato, manifesto SHA-256 e arquivos de mídia. As quatro interfaces estavam paradas durante a captura. Não havia bloqueio transacional compartilhado entre banco e Storage.

| Inventário | Operação | Homologação |
|---|---:|---:|
| Candidatos | 1.772 | 40 |
| Contas e identidades | 31 de cada | 3 de cada |
| Vínculos de papel | 21 | 2 |
| Fichas / apresentações / ofertas | 9 / 0 / 0 | 4 / 3 / 7 |
| Auditorias | 2.034 | 153 |
| Pares de duplicidade | 133 | 5 |
| Objetos de mídia | 0 | 6 |
| Fichas públicas | 0 | 0 |
| Políticas / objetos com privilégios inventariados | 15 / 182 | 15 / 182 |

Operação com 1.756 candidatos de lotes reais. Os 40 da homologação simulam esse tipo de lote. As contagens históricas disponíveis em [7.1](SEGURANCA_7_1.md) conferem. Comparamos os resumos ordenados das 20 tabelas de review, directory e Auth selecionadas, as políticas, ACLs de relações e funções, indicadores RLS e metadados do Storage antes e depois das cópias e após a retomada web. Nenhuma diferença. Resumos identificam divergências operacionais. A autenticação das cópias usa GCM. O confronto não cobre sessões, papéis globais, alterações anteriores ao primeiro inventário ou permissões herdadas de toda a infraestrutura.

Para repetir, guarde a saída de `bash tools/backend/inventory.sh operational` antes e depois e compare os dois arquivos com cmp. Repita com homolog. O caminho impresso identifica um arquivo restrito fora do Git. Não enviar inventários. A captura usa uma transação de leitura repetível por ambiente.

No ensaio independente com dois projetos descartáveis, o arquivo adulterado foi recusado. As tabelas selecionadas coincidiram após a restauração, com dois objetos conferidos por novo download, negação anônima e novo login. A conta sintética com fator recuperado recebeu desafio e teve acesso administrativo recusado em AAL1 e autorizado em AAL2. Também passaram encerramento de sessão elevada, bloqueio de escrita, RLS, RPCs, recuperação por Mailpit, navegação móvel em Chrome e publicação seguida de retirada da ficha e mídia. Nenhum backup persistente foi usado como massa de teste.

## Validação e desempenho

Executar `TEST_BROWSER=1 TEST_PLANS=1 TEST_RECOVERY=1 npm run test:local --prefix tools/backend` com Chrome e playwright-core acessível via NODE_PATH. O laboratório compara o JSON das consultas antiga e nova na mesma massa e usa EXPLAIN ANALYZE com buffers no SQL interno. A API testa ainda permissões, fila, edição e concorrência. Carga adicional de 2.000 candidatos simulados, 127 pares e 1.872 rascunhos gerados.

| Tempo em ms | Referência | Otimizada 1 | Otimizada 2 |
|---|---:|---:|---:|
| RPC geral | 106,7 | 85,3 | 109,5 |
| RPC com filtros | 340,2 | 106,5 | 119,6 |
| RPC com busca e ação | 370,5 | 120,0 | 154,8 |

Pré-seleção materializada e consulta de revisões apenas para avaliações e linhas exibidas. No primeiro confronto direto o plano filtrado passou de 465,9 para 116,9 ms e de 73.794 para 25.070 acessos a blocos em cache. No segundo, de 649,5 para 123,2 ms. O plano geral variou de 115,3 para 132,5 ms e de 135,6 para 107,0 ms. Sem ganho conclusivo na visão geral. São amostras locais, com poucas avaliações por ficha. Repetir com alta densidade de conferências e concorrência antes de dimensionar produção.

Testes gerais locais com 35 aprovações e uma verificação opcional ignorada por ausência do CSV privado. PGlite, guardas do backend, build com 100 exemplos fictícios e pré-compilação estática concluídos. npm audit do backend sem vulnerabilidades reportadas na execução. A análise não cobre os binários do sistema.

## Catálogo

A URL `/comercio-<slug>~<id>` usa o ID estável e permite acentos no nome de origem. Renomear resulta em 308 para o slug vigente. Ausência e despublicação recebem 404 sem revelar o motivo. Indisponibilidade da consulta recebe 503. A rota lê uma ficha da projeção pública por ID. HTML inicial, título, descrição e Open Graph usam texto escapado. Vue assume a navegação e preserva os links por fragmento. O guia local compartilha o caminho HTTP. A demonstração e as prévias continuam sem indexação.

Para uma futura origem aprovada, integrar profileDocument e sitemapResponse de tools/backend/indexing.mjs à projeção revisada e ao caminho /sitemap.xml. Exigir produção e liberação explícita do servidor, publicar verdadeiro, verificação confirmada, demo falso e indexavel verdadeiro por ficha. Capa exige imagemAutorizada e vínculo vigente. Esses atributos adicionais devem vir de uma fonte administrativa confiável ainda a integrar. Nunca derivar da entrada do visitante. Canonical absoluto e sitemap dinâmico foram testados com dados simulados. O servidor local bloqueia robôs e não habilita o mapa. Não houve exportação, alteração de DNS ou publicação.

## Limites para hospedagem

- HTTP 200 nas quatro raízes, no-store, noindex, CSP sem unsafe-eval e 403 para origem externa. No laboratório, preflight externo recusado, métodos e rotas restritos e 429 com Retry-After de 60 segundos no 31º pedido de mídia da janela, mesmo variando o IP informado. O limite por processo reinicia com o servidor. Kong local respondeu com CORS curinga no preflight das três APIs. Restringir origens e acesso direto e implantar cotas por conta e IP para Auth, RPCs e mídia antes de hospedar. Não expor essas portas.
- Python e Pillow executam de forma assíncrona sob Bubblewrap, sem socket Docker, rede do host, diretório do projeto ou credenciais de ambiente. Somente o script e /usr estão montados para leitura, além do /dev isolado. Sem retorno automático ao processamento desprotegido. O painel ainda depende da CLI, de credencial de Storage e de docker exec para a transação e limpeza. Substituir por serviço com privilégios mínimos antes da hospedagem.
- Monitor executado somente no descartável. A limpeza reduziu 105 diagnósticos a 100 e excluiu os vencidos após simular oito dias. Sem timer, alertas externos ou expurgo automático de cópias. Chave e backups ainda na mesma máquina. Validar custódia independente, cópia externa autorizada, restauração em outro host e objetivos de recuperação. Seguir [liberação](HOSPEDAGEM.md).
