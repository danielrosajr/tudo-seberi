# Suporte e recuperação

O painel consulta /version na entrada, ao recuperar foco, a cada minuto e antes das gravações administrativas. A resposta indica revisão Git, versão do frontend e contrato exposto por app_contract. A migration 20261215000700 é cumulativa e depende das anteriores. O servidor local usa no-store. Para futuras mudanças incompatíveis, avance a versão nas duas pontas, preserve validações no PostgreSQL e desative as operações legadas inseguras. Abas anteriores à instalação deste monitor precisam de uma primeira atualização manual.

A seção Diagnóstico e suporte usa consultas locais de leitura. Os erros ficam na memória da aba, limitados aos últimos 50 por padrão, configuráveis entre 10, 50 e 100. São descartados ao recarregar ou trocar de conta. A auditoria de negócio permanece no banco. Um identificador aleatório correlaciona o aviso e a cópia local. Ainda não há rastreamento distribuído ou envio de chamados.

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
| TS-SYS-001 | Causa desconhecida. Consulte o histórico e copie o diagnóstico. |

Em falha de transporte durante uma escrita, o resultado pode ser incerto. Consulte o histórico antes de agir. Não refaça automaticamente a operação. Preserve campos e marque o que precisa ser confirmado novamente. Novos módulos devem testar sessão expirada, acesso negado, rede interrompida, erro desconhecido, concorrência e ausência de segredos no diagnóstico.
