# Etapa 7 · critérios antes de hospedar

Este documento é uma lista de preparação. Não representa liberação de produção.

- **Ambientes** — separar desenvolvimento, homologação e produção por banco, Storage, credenciais, domínio e permissões. Usar fixtures em homologação. Impedir que testes apontem para produção.
- **Identidade** — revisar acessos antigos, confirmar titularidade, exigir MFA administrativo, planejar recuperação e revogação, aplicar menor privilégio e revisar trilhas regularmente.
- **Segredos** — usar cofre separado por ambiente, rotação e inventário. Não entregar chaves privilegiadas ao navegador. Substituir o acesso local ao Docker por serviços restritos.
- **Banco** — testar RLS e privilégios em tabelas, views, RPCs e Storage com acesso anônimo, autenticado, revisor e administrador. Revisar funções SECURITY DEFINER, search_path e schemas expostos.
- **Frontend e rede** — exigir TLS, restringir origens e CSP, pré-compilar templates para retirar unsafe-eval, revisar dependências e limitar tamanho, taxa e concorrência. Testar proteção contra abuso e recuperação de senha antes de habilitar formulários ou métricas públicas.
- **LGPD** — documentar finalidade, base legal, minimização, retenção e descarte por categoria. Definir responsáveis, canal de correção e exclusão, tratamento de incidentes, fornecedores e fluxos internacionais. Validar com assessoria competente.
- **Continuidade** — manter cópias externas criptografadas com chaves separadas e acesso auditado. Definir perda e indisponibilidade toleráveis. Ensaiar restauração integral de banco, Auth, Storage, políticas, configurações e chaves em outro ambiente. Confrontar hashes, vínculos e permissões.
- **Monitoramento** — acompanhar indisponibilidade, erros, acessos anômalos, fila de mídia e capacidade sem registrar identificadores pessoais nos diagnósticos. Programar expurgo independente do acesso ao painel. Definir escalonamento, contenção, rotação, restauração e comunicação de incidentes.
- **Migração privada** — obter autorização específica para destino e escopo. Inventariar e minimizar dados, congelar gravações, verificar backup e ensaiar com dados fictícios. Transferir somente o aprovado com criptografia. Validar contagens, vínculos, competência e isolamento anônimo antes da abertura. Preservar plano de retorno sem sobrescrever a origem.
- **Custos a confirmar** — comparar hospedagem, banco, autenticação, mídia, transferência, backups, monitoramento, suporte e domínio. Orçar cenários de piloto e crescimento com limites e alertas. Nenhum fornecedor ou orçamento aprovado nesta etapa.

## Resultado da etapa 7.1

Consulte [auditoria e MFA](SEGURANCA_7_1.md), [recuperação e monitoramento](CONTINUIDADE.md), [inventário](PRIVACIDADE.md), [minutas preliminares](MINUTAS.md) e [checklist de liberação](HOSPEDAGEM.md). A preparação local não autoriza hospedagem pública.
