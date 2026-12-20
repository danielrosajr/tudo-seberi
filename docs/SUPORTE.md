# Suporte e recuperação

O painel consulta /version na entrada, ao recuperar foco, a cada minuto e antes das gravações administrativas. A resposta indica revisão Git, versão do frontend e contrato exposto por app_contract. A migration 20261216000100 é cumulativa e depende das anteriores. O servidor local usa no-store. Para futuras mudanças incompatíveis, avance a versão nas duas pontas, preserve validações no PostgreSQL e desative as operações legadas inseguras. Abas anteriores à instalação deste monitor precisam de uma primeira atualização manual.

A seção Diagnóstico e suporte usa consultas locais de leitura. Os erros ficam na memória da aba, limitados aos últimos 50 por padrão, configuráveis entre 10, 50 e 100. O painel limpa a memória ao trocar de conta. Para administradores autenticados, uma cópia reduzida fica no PostgreSQL local com RLS, acesso por função administrativa e limite de 100 ocorrências. O expurgo de registros com mais de sete dias ocorre em cada leitura e gravação. O monitor local também realiza expurgo quando agendado. Consulte [continuidade](CONTINUIDADE.md). O banco só aceita código conhecido, operação permitida, HTTP e indicador de incerteza. Gera data e ID próprios. A cópia local e a memória da aba podem conter ocorrências da mesma falha. O dump protegido inclui esta tabela e segue a retenção dos backups. A auditoria de negócio permanece no banco. Um identificador aleatório correlaciona o aviso e a cópia local. Ainda não há rastreamento distribuído ou envio de chamados.

O catálogo em src/errors.js gera título, explicação, próxima ação, código e resultado. Use códigos do serviço e HTTP antes de interpretar padrões legados. Nunca mostrar texto bruto da API. Permitir apenas código, data UTC, correlação, versão, módulo, operação conhecida, HTTP, código do serviço, SQLSTATE, gravidade, resultado e mensagem fixa. Não copiar exceções, identificação de pessoas, formulários, consultas, cabeçalhos, URLs ou credenciais. Copiar somente após ação humana.

| Código | Significado e recuperação |
|---|---|
| TS-VERSION-001 | Guarde edições, atualize a página e confira migrations. |
| TS-DUP-001 | Abra a comparação com prévia. |
| TS-DUP-002 | Reabra o par alterado e gere nova prévia. |
| TS-DUP-003 | Trate vínculos e alterações antes da decisão. |
| TS-AUTH-001 | Refaça o login após expiração. |
| TS-AUTH-002 | Confira permissões sem invalidar a sessão. |
| TS-AUTH-003 | Confira credenciais ou recupere a senha. |
| TS-FORM-001 | Corrija formato, tamanho ou obrigatoriedade. |
| TS-API-001 | Confira conexão e serviços. |
| TS-MEDIA-001 | Confira decodificação, formato e tamanho da imagem. |
| TS-IMP-001 | Revise estrutura e colunas do arquivo. |
| TS-BATCH-001 | Refaça a seleção e a prévia. |
| TS-EDIT-001 | Compare com o registro atual antes de salvar. |
| TS-PUB-001 | Verifique a versão ativa, o contrato e as autorizações. Confira a integridade e gere nova prévia antes de confirmar. |
| TS-MON-001 | Alerta local do monitor. Verifique disponibilidade, espaço e contagem de erros. |
| TS-SYS-001 | Causa desconhecida. Consulte o histórico e copie o diagnóstico. |

Em falha de transporte durante uma escrita, o resultado pode ser incerto. Consulte o histórico antes de agir. Não refaça automaticamente a operação. Preserve campos e marque o que precisa ser confirmado novamente. Novos módulos devem testar sessão expirada, acesso negado, rede interrompida, erro desconhecido, concorrência e ausência de segredos no diagnóstico.

Ao expirar a sessão, o espaço de trabalho fica em memória na mesma aba. Volte em até 15 minutos com a mesma conta e papel, sem recarregar. Trocar de conta, sair explicitamente, fechar ou atualizar a página descarta esse estado. Não há gravação de formulários em armazenamento persistente. Em falhas de rede, confira o histórico antes de repetir qualquer escrita.

O tutorial usa um componente Vue local com seletores de cada tela, rolagem nativa e destaque CSS. Isso evita dependências, downloads e alterações na CSP. O navegador guarda somente a dispensa do convite por origem, conta e tela. Antes da autenticação não há preferência compartilhada. A [Central de ajuda](AJUDA_ADMIN.md) permite consultar os procedimentos sem gravar consultas nem sair do formulário.

### Central editorial local

Painel 74, contrato 20261216000100 e extensão editorial-1. Em TS-PUB-001, preserve o rascunho, consulte o histórico para saber se a geração terminou, confira campos, capa e validade e refaça a prévia antes de confirmar. Se houver outra geração, aguarde. Em TS-AUTH-002 confira a sessão e o papel administrativo. Não anexe referências de autorização, manifestos ou credenciais ao diagnóstico. Consulte o [roteiro de revisão](EDITORIAL_7_4.md).
