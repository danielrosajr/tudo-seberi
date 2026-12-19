# Tudo Seberi

**Sua cidade em um só lugar.** Escreva em português brasileiro. Começamos em Seberi/RS para reunir comércio, serviços, empregos, classificados e informações municipais. Queremos uma plataforma comunitária regional completa, sustentável e comercialmente viável. Prepare a expansão para Frederico Westphalen, Erval Seco, Boa Vista das Missões, Taquaruçu do Sul, Palmitinho, Palmeira das Missões, Iraí e outras cidades.

## Produto
- Projete primeiro para celulares e redes rurais lentas. Priorize acessibilidade, rapidez e simplicidade inclusive para idosos. Evite menus escondidos, animações excessivas e complexidade dispensável.
- Consultas públicas sem login. Consultas e cadastros básicos gratuitos. Use o WhatsApp para comunicação e compartilhamento, sem tentar substituí-lo.
- Implemente o MVP por etapas. Distinga claramente o que ainda está em desenvolvimento. O escopo completo inclui início, guia comercial, categorias dinâmicas, pesquisa global, perfis, cadastro e edição de estabelecimentos, autônomos, central de empregos, briques e classificados, autenticação, aprovação e painel administrativos, CRM comercial, compartilhamento pelo WhatsApp, favoritos, destaques comerciais, métricas básicas, múltiplas cidades e layout responsivo.
- Planeje para depois imóveis, transporte, notícias, eventos, achados e perdidos, farmácias de plantão, telefones úteis, Estou procurando, notificações, cardápios digitais e recursos comunitários.
- Planeje publicidade explicitamente identificada, destaques, perfis premium, cardápios digitais e aquisição de clientes para serviços tecnológicos. Não implemente pagamentos nesta etapa.

## Engenharia
- Hoje usamos Vue 3, JavaScript modular, CSS próprio, hash e adaptadores de dados. Justifique e faça incrementalmente a evolução para Vue 3, TypeScript, Vite, Tailwind CSS, Pinia, Vue Router, Supabase, PostgreSQL, Supabase Auth, Supabase Storage e PWA.
- Separe interface, regras de negócio e dados. Reutilize componentes. Evite arquivos enormes, duplicação, microsserviços e serviços pagos desnecessários. Não fixe categorias, empresas ou cidades em componentes.
- Preserve os formatos existentes, IDs únicos e estáveis, CSV, JSON e a integração futura com Supabase.
- Pesquise nomes, categorias, produtos, serviços, palavras-chave e sinônimos tolerando acentos e erros simples. Teste pamonha, picadão, internet rural, conserto de celular, eletricista, gás de cozinha e frete. Categoria não comprova oferta de produto.

## Segurança e privacidade
- Separe dados públicos, privados e fictícios. Nunca publique credenciais, dados administrativos, CRM ou base preliminar sem revisão. CRM exclusivamente administrativo, separado dos perfis públicos. Nunca apresente ficção como realidade nem presuma horários ou disponibilidade.
- Valide importações. Não colete contatos pessoais automaticamente em grupos de WhatsApp. Não exija CNPJ de autônomos. Considere a LGPD. Preveja autenticação, RLS, controle de acesso, validação no backend e auditoria. Nunca sacrifique segurança por velocidade.

## Entregas
- Use Semantic Versioning e Conventional Commits. Atualize CHANGELOG.md em cada versão, README.md quando necessário e sincronize package.json e indicadores de versão.
- Execute npm test e npm run build antes de enviar. Nunca faça force push. Evite mudanças alheias à tarefa e grandes refatorações sem justificativa. Documente decisões técnicas, limitações e pendências.
- Preserve o workflow do GitHub Pages para demonstração não comercial. A hospedagem comercial será definida depois.

## Padrão obrigatório de operação e suporte

Todos os módulos devem seguir [o padrão de suporte](docs/SUPORTE.md). Identifique versão e contrato, bloqueie gravações incompatíveis e avise sobre atualizações sem recarregar à força. Use linguagem compreensível, códigos estáveis, causas honestas, orientação para recuperação e diagnósticos sanitizados por lista de permissão. Proteja dados privados. Nunca envie relatórios automaticamente.
Preserve alterações não salvas, filtros e rascunhos. Valide durante a edição. Garanta acessibilidade, teclado, contraste, modos claro e escuro e uso em celulares com conexão lenta. Priorize moradores idosos e pessoas sem formação técnica.
Diferencie dados confirmados, históricos, ausentes e não verificados. Exija autorização, prévia, confirmação, limite, transação, revalidação, controle de concorrência, idempotência, auditoria e resultado verificável para lotes. Teste erros, permissões, versões incompatíveis, concorrência e recuperação com dados sintéticos em ambiente descartável.

## Orientação contextual do painel

Inclua em cada nova tela administrativa o botão visível “Como utilizar esta página?” e etapas específicas em `tools/backend/admin/guide.js`. Explique o objetivo, onde começar e as consequências das decisões. O tutorial é opcional, navegável por teclado e nunca executa ações da tela. Isole preferências por ambiente e conta, sem guardar dados dos registros. Teste o destaque em áreas roláveis, celular, desktop e ambos os temas.

## Segurança e produção

Consulte [o relatório 7.1](docs/SEGURANCA_7_1.md), [continuidade](docs/CONTINUIDADE.md) e [liberação](docs/HOSPEDAGEM.md). Não habilite produção, coleta pública, novas exportações, MFA global ou migrações remotas sem autorização específica. Preserve as contas e o histórico. Antes de alterar ambientes persistentes, verifique o destino e a cópia protegida.

Use apenas projetos descartáveis e credenciais sintéticas nos testes de escrita e recuperação. Exija sessão ativa e autorização no banco, valide AAL2 quando aplicável e teste a negativa com sessão revogada. Nunca registre chave TOTP, códigos, senhas ou tokens. Mantenha templates Vue estáticos pré-compiláveis e CSP sem unsafe-eval no painel e catálogo. Não use variáveis de ambiente para redirecionar ferramentas locais a infraestrutura externa.

Consulte [infraestrutura 7.2](docs/INFRA_7_2.md). Mantenha demonstração, painel e ensaios fora da indexação. Preserve o isolamento por projeto e porta mesmo quando o remoto estiver pausado. Não use o monitor como teste de leitura, pois ele expurga diagnósticos.
