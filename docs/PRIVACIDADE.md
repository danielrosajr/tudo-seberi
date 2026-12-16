# Privacidade e dados comerciais · minuta interna 7.1

**Preliminar, sujeita a revisão jurídica. Não publicar como documento vigente.** Antes de abrir o serviço, identificar controlador, responsável de privacidade, canais acessíveis, endereço, fornecedores, vigência e versão aceita. Mapear município e origem de cada carga.

## Inventário e retenção propostos

Os prazos abaixo são parâmetros de planejamento. Não autorizam apagar o histórico existente. Registrar a justificativa de cada prazo, suspender descartes em caso de obrigação de guarda ou litígio e validar com assessoria. Exceto pelos diagnósticos e pela opção de rotação de cópias, a execução depende de procedimento futuro.

| Conjunto | Uso e acesso | Hipóteses legais a examinar | Revisão e descarte propostos |
|---|---|---|---|
| CNPJ, razão, fantasia, CNAE, endereço de origem, competência, duplicidades e pendências | Triagem interna e integridade. Somente administração habilitada para a base real | Necessidade, finalidade da fonte pública e eventual legítimo interesse documentado | Revisar a cada 180 dias. Ao encerrar a triagem avaliar minimização em 90 dias |
| Ficha, horários, ofertas, mídias, contatos e links autorizados | Informar moradores. Só publicar campos aprovados e verificados. Fotos privadas antes da publicação | Contrato, solicitação do titular, consentimento específico quando aplicável e direitos de imagem | Revalidar em 180 dias. Ocultar quando houver dúvida. Revisar mídia sem uso em 30 dias |
| CRM, agenda, evidências, contatos individuais, solicitações | Acompanhamento privado e comprovação de correções. Nunca exportar ao guia | Contrato, legítimo interesse com avaliação de impacto e oposição, exercício regular de direitos | Rever após 12 meses de inatividade ou conclusão, anonimizar ou eliminar o dispensável |
| E-mail, credenciais protegidas, fatores TOTP, sessões e metadados técnicos de Auth | Autenticação e prevenção de abuso, acesso restrito ao operador autorizado | Execução contratual, segurança e interesse legítimo conforme finalidade | Revogar no desligamento. Rever contas a cada 90 dias e registros técnicos em 30 dias |
| Auditoria, recibos e histórico com valores anteriores | Responsabilização e investigação. Podem conter dados pessoais mesmo após correção | Obrigação específica a identificar ou defesa de direitos | Rever anualmente, limitar e segregar acesso. Validar prazo prescricional e obrigações sobre registros de acesso |
| Diagnósticos e agregados | Suporte restrito, sem formulários ou tokens. Métricas públicas inativas | Segurança, necessidade e proporcionalidade | 7 dias e até 100 diagnósticos no banco. Memória da aba limitada. Avaliar reidentificação antes de divulgar agregados |
| Backups, banco, mídia e configurações | Continuidade e recuperação por operadores autorizados | Mesma finalidade e limites dos originais | Proposta de 30 dias com rotação após cópia verificada. Reaplicar exclusões e bloqueios antes de reabrir um ambiente restaurado |

A publicidade de uma fonte não autoriza reutilização irrestrita. MEI, autônomos, sócios, endereço residencial, telefone e e-mail podem identificar pessoas. Não publicar dados privados da Receita, CPF, notas, comprovantes ou informações coletadas em grupos. Não presumir consentimento, funcionamento, oferta ou disponibilidade. Impedir envio de documentos sensíveis e dados de crianças nos canais comuns.

## Atendimento aos titulares

1. Receber pelo canal oficial a definir, fornecer protocolo e permitir alternativa acessível sem login. Registrar apenas pedido, escopo, datas e informações necessárias.
2. Verificar identidade ou representação proporcionalmente ao risco, sem exigir documento completo por padrão. Não revelar existência de cadastro privado a terceiros. Suspender exposição arriscada durante análise.
3. Localizar origem, ficha, mídias, derivados, operadores e cópias. Atender confirmação, acesso, correção, oposição, informação sobre compartilhamento, revogação, portabilidade e eliminação conforme cabimento. Para confirmação e acesso, avaliar resposta simplificada imediata ou declaração completa em até 15 dias conforme art. 19. Não aplicar esse prazo indiscriminadamente aos demais direitos.
4. Corrigir por revisão de ficha. Registrar divergências da fonte histórica sem adulterar o original. Para exclusão elegível, retirar exposição, eliminar ou anonimizar dados dispensáveis e comunicar agentes que receberam os dados. Arquivar uma ficha não conclui o atendimento de eliminação. Segregar retenções justificadas e responder com fundamento e possibilidade de contestação.
5. Conferir resultado, registrar recibo mínimo, validar expiração em cópias e registrar pendências para qualquer restauração.

## Incidentes e fornecedores

Conter, preservar evidências com acesso restrito, identificar dados e titulares afetados, revogar acessos, rotacionar chaves, registrar início da ciência e avaliar risco ou dano relevante. O operador deve escalar ao controlador imediatamente. Avaliar comunicação à ANPD e aos titulares no prazo regulamentar aplicável, em regra três dias úteis para incidentes comunicáveis, ressalvadas regras específicas. Usar linguagem acessível, orientar proteção e atualizar fatos. Registrar inclusive a decisão fundamentada de não comunicar e manter registros de incidentes por pelo menos cinco anos, observadas obrigações específicas. Validar prazos e responsabilidades com assessoria. Simular resposta antes do piloto.

Para hospedagem, e-mail, banco, mídia e monitoramento, exigir contrato de tratamento, finalidade, localidade, suboperadores, mecanismo de transferência internacional quando aplicável, segregação, notificação, auditoria, portabilidade e eliminação no término. Não enviar base real, credenciais ou diagnósticos brutos a fornecedores durante esta etapa.

Referências para validação jurídica incluem a [LGPD, especialmente arts. 6º, 7º, 10, 15 a 20 e 46 a 49](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm) e as [orientações de comunicação de incidentes da ANPD](https://www.gov.br/anpd/pt-br/anpd/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis).
