# Hospedagem futura e checklist de liberação

Consulte a [validação local 7.2.1](INFRA_7_2_1.md) para os resultados posteriores e bloqueios de hospedagem.

Proposta para avaliação. Nenhum fornecedor, custo, migração ou deploy aprovado. Os scripts atuais são locais e não constituem servidores prontos para internet.

A [decisão do piloto 7.3](PILOTO_7_3.md) prioriza distribuição estática independente e operação local. Os controles de administração remota abaixo passam a ser requisitos para a evolução dinâmica.

## Arquitetura dinâmica futura

- Origem pública estática em domínio próprio, build reprodutível e Vue pré-compilado. Ler apenas projeção pública revisada, paginada e com mídia autorizada, sem login. Cache curto para consultas públicas com invalidação imediata ao ocultar conteúdo. Arquivos estáticos versionados por hash. Preservar GitHub Pages exclusivamente para a demonstração fictícia não comercial.
- Painel em origem separada, acesso restrito, sem cache, sem scripts remotos e sem dados administrativos no bundle público. HTTPS com renovação monitorada, HSTS após validar domínio, CSP restritiva, CORS exato e cookies sem domínio compartilhado. Separar homologação, desenvolvimento e produção por projetos, nomes DNS, chaves e contas.
- Serviço de aplicação pequeno atrás de gateway com validação, limites por conta e origem, cotas, timeouts e rejeição de cargas excessivas. PostgreSQL, Auth e Storage compatíveis com Supabase em ambiente gerenciado são a primeira alternativa a cotar. Segregar rede, segredos e permissões. Nunca expor socket Docker, Studio, banco, Mailpit ou serviço de mídia local. RLS e autorização por operação permanecem na origem dos dados.
- Processar mídia em ambiente limitado, separado das respostas públicas. Credencial com acesso mínimo ao bucket, cópias privadas, publicação revogável e varredura de órfãos. Nenhum segredo privilegiado no cliente.
- E-mail transacional com remetente verificado, SPF, DKIM, DMARC, TLS e redirecionamentos de recuperação exatos. Tratar rejeições, limites e abuso sem revelar existência de contas. Desativar cadastro aberto. Ensaiar perda do autenticador e indisponibilidade de e-mail.
- Monitor externo de disponibilidade sem dados pessoais, alertas locais e de plantão, limites de disco, fila de imagens, falhas de login, expiração de certificados e custo. Backups criptografados fora da máquina, recuperação em ambiente segregado e responsabilidades contratuais claras.

## Alternativas e custo

| Alternativa | Benefício | Exigência e custo a comparar |
|---|---|---|
| Frontend estático e Supabase gerenciado com gateway | Menor carga de operação inicial | Limites de Auth, conexões, egress, banco, restauração, residência e portabilidade |
| Supabase autogerenciado em infraestrutura isolada | Controle da localização e das versões | Equipe para atualizações, rotação de segredos, redundância, segurança, plantão e recuperação |
| Catálogo gerado a partir de publicação revisada, administração ainda privada | Reduz a superfície administrativa na internet | Processo de exportação com lista de permissão, atraso na atualização, invalidação e retirada urgente de conteúdo |

Orçar cenários de piloto e expansão por cidade. Medir acessos, fotos por ficha, bytes transferidos, eventos, crescimento da auditoria, índices, conexões, e-mails por conta, dias de retenção e horas de suporte. Somar domínio, certificados, serviços mínimos, volume excedente, restauração e saída do fornecedor. Definir teto mensal, alertas graduais e interrupção de tráfego abusivo. Avaliar índices com planos reais minimizados e testes sintéticos, paginação por cursor e pool de conexões antes de escalar. Não dividir em microsserviços por antecipação.

## Checklist para a arquitetura dinâmica completa

- [ ] Proprietário aprova arquitetura, orçamento, contratos, escopo e destino da migração. Nenhum dado real em ambientes de teste.
- [ ] Aprovação jurídica de finalidades, fornecedores, transferências, comunicações de incidentes, bases legais, atendimento e [minutas](MINUTAS.md).
- [ ] Conteúdo revisado individualmente, autorizações e direitos de uso comprovados. Excluir CRM, dados fiscais privados e dados pessoais indevidos de qualquer exportação.
- [ ] Projetos isolados, contas fictícias ausentes, segredos independentes, rotação testada e acesso de manutenção restrito. Retirar dependência do Docker do serviço web.
- [ ] Dois administradores de recuperação testados, MFA obrigatório, contas revisadas, sessões curtas e revogação validada. SMTP e recuperação homologados.
- [ ] TLS, segurança de origens, CSP, headers e cache verificados na infraestrutura definitiva, incluindo revogação de mídia. Revisar dependências, containers e imagens nativas.
- [ ] Revisar todas as permissões efetivas com JWT real de cada papel, políticas de Storage, RLS, contratos e migrações. Executar testes independentes de segurança, carga e abuso.
- [ ] Gateway limita Auth, API e uploads. Controles de solicitações e métricas homologados antes de autorização específica. Mantê-los desligados até lá.
- [ ] Monitoramento agendado, plantão, expurgo, limites financeiros, plano de contenção e exercício de incidente confirmados.
- [ ] Restauração integral em outra máquina, chaves recuperadas, MFA e mídia validados, metas de perda e indisponibilidade aprovadas e retorno ensaiado.
- [ ] CI, acessibilidade, temas, celular e rede lenta validados no artefato final. Aprovação expressa de liberação e acompanhamento do piloto.

Veja o [ensaio de infraestrutura e comparação econômica da etapa 7.2](INFRA_7_2.md) antes de decidir o provedor.
