# Operação segura e recuperação · 7.1

## Cópia local protegida

Use Linux com Node 22.12 ou superior, Docker local, Bash, OpenSSL, GNU tar e coreutils. A partir da raiz, bloqueie gravações, inclusive uploads, limpezas e alterações de conta durante a captura. O dump tem uma visão transacional do banco. Os objetos são lidos em separado. O script não impõe janela exclusiva. Confira pendências de mídia e libere gravações só após conferir o resultado.

Defina SEBERI_BACKUP_KEY apontando para um arquivo binário aleatório de 32 bytes, exclusivo do operador, modo 600, diretório 700, fora da árvore das cópias. Para uma instalação nova, gere uma única vez com `(umask 077; set -C; openssl rand 32 > "$SEBERI_BACKUP_KEY")` em diretório seguro já criado. Nunca sobrescreva uma chave que proteja cópias existentes. Esta máquina já possui chave local em `private/keys/backup-v71.bin`. Mantenha custódia independente e recuperação da chave sob dupla autorização antes de produção. A perda do disco atual pode levar tanto a chave como as cópias.

```sh
export SEBERI_BACKUP_KEY="$PWD/private/keys/backup-v71.bin"
bash tools/backend/snapshot.sh operational
bash tools/backend/snapshot.sh homolog
node tools/backend/seal.mjs verify "$ARQUIVO_TSB"
```

O destino é `private/backups/sealed/<projeto>/`. O arquivo usa AES-256-GCM com nonce aleatório de 96 bits e etiqueta de 128 bits. A captura inclui dump custom de auth, review, directory, public e supabase_migrations, objetos do bucket comercial, hashes SHA-256, configuração Supabase, contrato e migrations disponíveis no repositório. O contrato e o histórico do banco determinam quais migrations estavam aplicadas. O diretório de código pode conter versões subsequentes. Guarde separadamente a revisão Git e as versões das imagens e dependências. O arquivo **não** inclui papéis globais, chaves privadas externas, segredos do serviço de Auth, configuração do provedor, arquivos preliminares avulsos ou mensagens do Mailpit. Trate o dump como sensível, inclusive fatores e tokens. Acompanhe resultados.log e o código de saída. Falhas de pré-validação podem ocorrer antes do registro.

O script valida a etiqueta antes de concluir. O conteúdo temporário em claro tem permissões restritas e é removido ao sair normalmente. Exigir disco criptografado, espaço para o dump, mídia e tar, e verificar resíduos após interrupções. O procedimento antigo backup.sh permanece para compatibilidade e cria arquivos em claro. As cópias antigas precisam de política de migração e descarte aprovada. Não foram apagadas.

Sem SEBERI_RETENTION_DAYS não há expurgo. Um valor inteiro entre 1 e 9999 ativa remoção de arquivos TSB antigos do mesmo projeto, com base na idade em dias completos, após gerar nova cópia verificada. Use apenas após aprovar o prazo e verificar restauração. Não aplicar se houver obrigação de guarda. Em produção, preparar rotação com cópia imutável fora do domínio de falha e chaves separadas. Não há envio externo nesta etapa.

## Ensaio de recuperação independente

Execute `TEST_RECOVERY=1 npm run test:local --prefix tools/backend` com a pilha descartável disponível. Para incluir navegador, use TEST_BROWSER=1 e disponibilize playwright-core no NODE_PATH e Chrome. O ensaio exige portas 5274, 5275 e faixa 5532x livres. Cada projeto nasce com identidade aleatória em diretório temporário. A origem e o destino nunca compartilham volumes. As portas são reutilizadas sequencialmente. O procedimento recusa a origem operacional e a homologação.

1. Criar massa sintética, exercitar Auth, MFA, mídia, avaliações e histórico. Gerar inventário por tabela, cópia e uma adulteração proposital que deve ser recusada.
2. Autenticar antes de extrair, conferir hashes e configuração, encerrar somente a origem descartável. Inicializar outro Supabase com a mesma versão do esquema. Conferir projeto, porta, contrato e ausência de usuários, histórico e candidatos.
3. Restaurar tabelas e sequências da aplicação e usuários, identidades e fatores. As políticas, funções e permissões vêm das migrations. Não reativar sessões, desafios nem tokens antigos. Restaurar o bucket privado pela API e conferir bytes após novo download.
4. Comparar inventário das tabelas, quantidade de políticas e publicações, recusa anônima e login do administrador sintético. Confirmar o desafio AAL1 e novo login AAL2 com o fator restaurado. A suíte transmite as credenciais sintéticas por canal anônimo entre processos. Apagar a chave temporária e encerrar a segunda pilha. Conferir a saída final e qualquer falha de limpeza.

O [ensaio 7.2.1](INFRA_7_2_1.md) confirma restauração lógica no mesmo host. Não comprova recuperação física nem funcionamento de um fator antigo com chaves diferentes. Antes de produção, testar em outra máquina isolada com versões, segredos de criptografia Auth, DNS interno e configuração de e-mail controlados. Conferir objetos referenciados e órfãos, privilégios, RLS, login MFA recuperado, fatores de reserva, capacidade, revogação de tokens e consistência do catálogo. Cronometrar e aprovar metas de perda e tempo de recuperação. Proposta inicial a validar de 24 horas e 8 horas, respectivamente.

Em incidente real, suspender gravações, preservar evidência e determinar a última cópia confiável. Usar ambiente novo sem saída de e-mail. Validar proveniência, etiqueta, hashes, versões, histórico de exclusões e bloqueios. Nunca usar o script de testes sobre a operação. Reaplicar correções de privacidade e rotacionar credenciais expostas. Autorizar a troca de origem somente após validação independente. Manter o destino antigo isolado para retorno controlado. Registrar quem autorizou, tempos, resultados e falhas, sem dados pessoais nos alertas.

## Monitoramento local

A central Diagnóstico e suporte consulta /health e /version. O comando `bash tools/backend/monitor.sh homolog` ou `bash tools/backend/monitor.sh operational` verifica painel, catálogo, banco, Auth e Storage, expurga diagnósticos e informa uso do volume do PostgreSQL, bytes do bucket e contagens dos últimos 15 minutos. O expurgo preserva auditoria de negócio. O redutor de logs conta respostas de erro compatíveis com o formato JSON do Auth. Mudanças de formato ou logs indisponíveis podem subestimar falhas. Zero não prova ausência de tentativas.

O monitor sinaliza falha no terminal e no código de saída, inclusive com disco a partir de 85%, 20 erros ou cinco falhas de autenticação observadas. Com SEBERI_NOTIFY=1 pode emitir aviso no desktop local. Para agendar, criar serviço de usuário oneshot e timer com os trechos abaixo, ajustando diretório, PATH e destino. Não instalar como administrador do sistema. O usuário precisa acessar o Docker local, permissão altamente privilegiada. O agendamento não foi ativado automaticamente.

```ini
[Service]
Type=oneshot
WorkingDirectory=%h/Projetos/tudo-seberi
Environment=SEBERI_NOTIFY=1
ExecStart=/bin/bash tools/backend/monitor.sh operational
```

```ini
[Timer]
OnBootSec=5min
OnUnitActiveSec=5min
Persistent=true
[Install]
WantedBy=timers.target
```

Usar o mesmo nome de unidade com extensões .service e .timer. Garantir Node no PATH do serviço. Conferir manualmente falha, recuperação e expurgo em laboratório. Em produção, separar limpeza com privilégios mínimos do observador externo, definir plantão e canal de escalonamento, medir erros do gateway, latência e cotas de Storage. Um monitor na mesma máquina não detecta a própria queda.

## Preparação 7.3 · agendamento e custódia

Modelos de unidades de usuário em tools/backend/timers. Não estão instalados nem habilitados. A rotina de backup diário às 02h não recupera execuções perdidas fora da janela. O monitor roda a cada 15 minutos e também verifica falha na última execução, ausência, idade superior a 24 horas, permissões e autenticação da última cópia. Em erro, retorna código de falha e tenta exibir aviso local. Um atraso próximo do limite de 24 horas pode gerar um aviso transitório. Uma máquina desligada não consegue avisar. A verificação local de leitura independente é `node tools/backend/backup-health.mjs operational` com SEBERI_BACKUP_KEY configurada. Para homologação, usar homolog. Não executar monitor.sh como verificação de leitura.

### Decisões manuais

1. O proprietário define janelas separadas de manutenção para cada ambiente. Assegurar interrupção de gravações, uploads e limpezas, inclusive o expurgo do monitor. Automatizar a exclusão entre rotinas ou mantê-las supervisionadas até garantir consistência. A captura atual não impõe bloqueio global. Aprovar previamente o expurgo de diagnósticos. Sem essas decisões, manter os timers desligados.
2. Revisar os caminhos de projeto e chave em task.sh e nos arquivos de serviço. Criar ~/.config/tudo-seberi/rotinas.env com permissão 600 e somente PATH absoluto contendo o diretório da versão de Node instalada e /usr/bin:/bin. Não guardar segredos nesse arquivo. Confirmar acesso legítimo do gerenciador do usuário ao Docker em sessão renovada. Não mudar permissões do socket.
3. Com as janelas definidas, ajustar OnCalendar por instância e ensaiar em máquina descartável. Após aprovação, copiar os quatro modelos .service e .timer para ~/.config/systemd/user/, executar `systemctl --user daemon-reload` e habilitar somente as unidades aprovadas. Exemplos de nomes são seberi-backup@operational.timer e seberi-monitor@homolog.timer. Conferir list-timers e o diário após cada primeira execução. Para interromper, usar disable --now no timer correspondente. Não confundir um timer ativo com uma cópia verificada.
4. Manter uma via da chave em cofre offline separado da mídia de backup, sob controle de dois responsáveis. Testar a abertura de uma cópia sintética com a chave de reserva. Inventariar versões de chave e responsáveis sem registrar o material secreto. Nunca descartar chave até expirar a última cópia associada. Transferência de cópias ou chaves, canal de alerta externo e prazos de descarte exigem decisão independente.

### Recuperação em outra máquina

Preparar host limpo e isolado, disco protegido, versões equivalentes de PostgreSQL, Auth, Storage, CLI, extensões, migrations e dependências. Bloquear saídas de e-mail, webhooks e serviços externos. Primeiro reproduzir o ensaio descartável com massa sintética. Separar transporte e conferência da mídia e da chave. Somente após autorização específica, validar proveniência, última execução, etiqueta, hashes internos, projeto, contrato, versão de schema e objetos antes de extrair ou importar dados reais. Preservar o ambiente anterior.

Reconstruir papéis, grants, configurações e segredos externos separadamente. Restaurar dados e sequências em destino vazio controlado, sem sessões, desafios ou tokens antigos. Conferir inventários, direitos, login com autenticador, negativas, arquivos privados, auditoria e revogações posteriores à cópia. Não ligar o catálogo antes de reconciliar retiradas. Medir tempo e perda efetiva, obter autorização para a troca e manter retorno ao destino anterior. A suíte local não é uma ferramenta de restauração de produção. Nenhuma recuperação em segunda máquina foi realizada nesta etapa.

## Cópia conjunta e ensaio em outro computador

### Guardar e conferir

Faça a captura sem outras gravações. Cada projeto fica em uma pasta própria. Execute somente os comandos do projeto desejado, na raiz do repositório. O exemplo usa a operação. Para os outros, substitua operational por homolog ou editorial.

```sh
export SEBERI_BACKUP_KEY="$PWD/private/keys/backup-v71.bin"
bash tools/backend/snapshot.sh operational
bash tools/backend/verify-copy.sh operational private/backups/sealed/tudo-seberi/NOME_DO_ARQUIVO.tsb
```

Substitua NOME_DO_ARQUIVO pelo nome informado ao final da captura, sem repetir a extensão. A conferência offline exige uma cópia conjunta deste formato, a chave correta e as dependências do backend. Ela autentica o arquivo, confere projeto, versões, hashes, mídias e histórico das distribuições, sem iniciar um banco. Não use esse verificador para extrair arquivos recebidos de terceiros.

A captura registra somente as versões aplicadas. Com a extensão, o dump inclui decisões, revogações e sequência. A captura compara inventários antes e depois e percorre o ponteiro current e todos os manifestos anteriores. Confere cada arquivo do site, recibo e referência de aprovação histórica. A origem de distribuições é a pasta distributions dentro de private/operational, private/homolog, private/editorial ou do projeto temporário. Uma instalação sem versões não gera arquivos comerciais para o backup. O piloto fictício independente não deve ser misturado nessas pastas.

O proprietário deve guardar cópias cifradas em mídia independente desconectada, em local seguro. Guarde uma cópia da chave em outro dispositivo protegido, em outro local e com acesso controlado. Não guarde a chave junto com o backup nem a inclua no repositório. Confira periodicamente a leitura das duas mídias. Não descarte a cópia anterior até validar a nova. Nenhuma transferência ou custódia externa é feita pelo sistema.

### Ensaiar sem dados reais

1. Em outra máquina Linux de testes com disco protegido, use a mesma revisão do código. Instale Docker local com acesso regular, Node compatível, npm, Python 3 com Pillow, Chrome, OpenSSL, tar e utilitários GNU. Reserve as portas indicadas na seção de ensaio. Não leve senhas, bancos, arquivos reais ou a chave da operação.
2. Na raiz da cópia limpa do projeto, prepare as dependências. O ensaio cria uma chave temporária própria e dois projetos descartáveis em sequência.

```sh
npm ci --prefix tools/backend
npm install --prefix /tmp/seberi-ensaio-ui --no-save playwright-core@1.66.1
NODE_PATH=/tmp/seberi-ensaio-ui/node_modules TEST_BROWSER=1 TEST_RECOVERY=1 npm run test:local --prefix tools/backend
```

3. Aguarde o encerramento. Confira a recusa do arquivo adulterado, a restauração de imagens, as duas distribuições, a aprovação seguida da revogação, o login com segundo fator e a recuperação independente. Se faltar uma confirmação, interrompa e investigue antes de confiar na cópia. O ensaio com navegador é necessário para criar as distribuições.
4. As versões recuperadas ficam em quarentena, sem ativar o site. Em uma recuperação efetiva, confira a cópia mais recente e todas as revogações posteriores, valide os vínculos e refaça a revisão quando mudar a versão da linha. Nunca reative diretamente o ponteiro de uma cópia antiga. Sem prova de atualidade, mantenha a divulgação bloqueada.

O teste em dois projetos do mesmo computador não comprova os dispositivos físicos, a custódia nem a restauração real em outra máquina. A transferência de dados reais e uma recuperação efetiva exigem plano específico e autorização.
