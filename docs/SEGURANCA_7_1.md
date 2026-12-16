# Relatório de segurança · v0.3.0 em preparação · etapa 7.1

**Decisão de liberação — manter somente em ambiente local.** Revisão defensiva de código, configuração e privilégios a partir de e727651, com ensaios sintéticos. Não houve auditoria independente, teste de carga de produção, avaliação de provedor ou certificação. Nenhum achado crítico confirmado no escopo revisto. Isso não exclui outras falhas.

## Achados e tratamento

Gravidade considera impacto potencial se a aplicação fosse exposta. Alta significa risco de acesso indevido, divulgação, perda relevante ou indisponibilidade grave. Média requer defesa adicional antes da abertura. Baixa representa melhorias localizadas.

| Gravidade | Constatação | Tratamento e risco restante |
|---|---|---|
| Alta | Bastava senha e papel ativo. A remoção da sessão não era verificada em cada decisão de autorização | TOTP oficial, verificação de sessão ativa no banco e exigência de AAL2 para quem tem fator verificado. Obrigatoriedade geral ainda desligada. Controlar o primeiro cadastro e a recuperação |
| Alta | O servidor de mídia tem acesso privilegiado ao banco e ao Storage. O vínculo final dependia da identidade do operador local | A confirmação também recebe contexto de sessão validado, rechecado na transação. Continuam necessários serviço sem acesso ao Docker, privilégios mínimos e fila de processamento antes da hospedagem |
| Alta | Cópias locais em claro e restauração de componentes separados | Arquivo AES-GCM, verificação de mídia, teste de adulteração e recuperação em outra instância. Cópias legadas em claro, chaves na mesma máquina e ausência de cópia externa continuam riscos |
| Alta | Cargas privadas e ferramentas destrutivas dependem do destino correto | Projetos e portas fixos, guarda de ambiente, socket local, confirmação de importação e reset, restauração limitada a projeto efêmero vazio. O acesso ao Docker continua equivalente a privilégio de infraestrutura |
| Alta | Endpoints de infraestrutura local não têm barreira pública de abuso nem TLS | Escuta em loopback. Limites HTTP locais, de arquivo e concorrência. A API direta do Supabase permanece fora desse limitador. Bloqueio de produção até configurar gateway, TLS e regras por identidade |
| Média | Compilação Vue no navegador exigia unsafe-eval e ampliava o impacto de XSS | Acorn lê templates estáticos, compiler-dom pré-compila antes da entrega e o runtime Vue local só renderiza. CSP sem eval nos dois serviços. A demonstração pública, inclusive Vue vendorizado, permanece independente |
| Média | Upload e geração de catálogo podem ocupar memória e bloquear processamento | Limites HTTP, dois uploads simultâneos e teto de paginação. Decodificação e chamadas ao Docker síncronas ainda exigem isolamento e ensaio de saturação |
| Média | Diagnósticos expiravam somente ao acessar o painel | Comando de monitoramento, expurgo independente e alertas locais disponíveis. Agendamento, coleta externa e plantão não ativados |
| Média | Fontes fiscais, contatos e evidências podem identificar pessoas | [Inventário](PRIVACIDADE.md), [minutas](MINUTAS.md), revisão e publicação separadas. Bases legais, canal de titulares, direitos de imagem e retenção dependem de validação |
| Baixa | Resíduos de redes de testes podiam esgotar os endereços do Docker | Limpeza da rede vazia do projeto recém-criado sem varredura destrutiva de redes alheias |

## Autenticação e autorização

O SDK usa PKCE, sessão persistente e renovação. A rota administrativa habilita apenas admin e reviewer e o revisor continua limitado à fila permitida. A autorização considera conta ativa, papel em review.roles, sessão vinculada ao usuário, prazo not_after quando presente e nível do JWT validado pelo Supabase. Para AAL2, também exige sessão elevada e fator TOTP verificado vinculado ao usuário. O papel não vem de metadados editáveis. Encerrar sessões impede a próxima autorização administrativa no banco. Não pressupor cancelamento de transações em andamento ou revogação instantânea em outros serviços.

A API expõe somente public. Na inspeção, app_contract foi a única função pública da aplicação executável por anon. O catálogo usa businesses com security_invoker, security_barrier e políticas de publicação e verificação. RLS nas tabelas de review e directory, sem leitura pública do CRM. As funções SECURITY DEFINER da aplicação usam search_path vazio e nomes qualificados. O helper de segurança e o controle de ativação não são executáveis pela API. O operador PostgreSQL por socket local sem JWT ainda possui poderes de manutenção. Não disponibilizar esse acesso na hospedagem. Revisar grants e políticas após cada migration, inclusive em extensões e schemas de provedores.

O painel depende de armazenamento do navegador. XSS ou acesso físico ao perfil podem comprometer a sessão. Exigir estações confiáveis, bloqueio de tela, MFA e expiração de sessão. Avaliar sessão de servidor em cookie HttpOnly, Secure e SameSite com proteção CSRF antes de migrar o modelo. Login, recuperação, desafios e emissão de tokens seguem o [fluxo TOTP oficial](https://supabase.com/docs/guides/auth/auth-mfa/totp) e o [modelo de sessões](https://supabase.com/docs/guides/auth/sessions).

### Configuração e recuperação

1. Na homologação com uma conta dedicada, abra **Segurança da conta · Autenticador**. Escolha Configurar autenticador, informe a chave manual como TOTP no aplicativo e confirme seis dígitos. A chave aparece somente no cadastro. Não a copie para tickets, logs, fotos ou gravações.
2. Cadastre outro autenticador em dispositivo separado. Teste ambos em nova sessão. Verifique o relógio automático e aguarde o próximo código quando necessário. Use Encerrar outras sessões após suspeita de acesso. Um administrador autorizado pode encerrar sessões de outra conta pelo módulo Usuários, com justificativa.
3. Se perder um dispositivo, use a reserva e contate o operador. Recuperação de senha não remove o fator. Na perda de todos, nunca liberar por e-mail isolado. Confirmar identidade e vínculo por dois canais independentes, registrar protocolo mínimo, solicitar aprovação de dois responsáveis e suspender o papel privilegiado durante a recuperação autorizada. Conferir que existe outro administrador ativo, revogar sessões, usar a administração oficial do Auth para retirar somente o fator perdido, trocar senha, validar novo cadastro supervisionado antes de restituir permissões e revisar o histórico. Não há botão de bypass, código mestre ou envio de segredo por suporte. Ensaiar a perda total antes da produção.
4. **Ativação obrigatória futura** somente com autorização explícita do proprietário, em destino isolado identificado, após testar acesso e recuperação de dois administradores independentes, cadastrar e validar também os revisores e revisar contas antigas. O operador postgres pode chamar `select review.enforce_mfa('EXIGIR MFA NESTA INSTANCIA')` no destino aprovado. A função exige dois administradores ativos com TOTP verificado. Conferir require_mfa, negar operações AAL1 e validar AAL2. Em falha, interromper a liberação. Não há alternância pelo navegador. Nenhuma ativação foi feita nos ambientes persistentes.

O primeiro cadastro autorizado pela senha continua sensível. Não conceder papel a conta sem identidade previamente verificada. Não manter contas de teste em produção. Usar sessão curta e supervisionada para configuração inicial. Os [níveis de garantia do Supabase](https://supabase.com/docs/guides/auth/auth-mfa) complementam o controle de papel.

## Superfícies de entrada e saída

- **SQL e RPCs.** Conferidos argumentos tipados, listas de campos, limites, controle de revisão, autorização, transações e trilhas. A integração de mídia ainda chama psql localmente com argumentos limitados a formatos fechados. Substituir por conexão parametrizada com papel dedicado antes de expor. Não interpolar texto livre. Não há garantia sobre combinações de entradas não testadas.
- **XSS, links e CSRF.** Conteúdo de cadastro é interpolado como texto. O v-html de ícones usa fragmentos locais estáticos. Links externos passam por regras de URL ou construção controlada e usam isolamento de referência. Não aceitar HTML, SVG ou templates de usuários. As escritas usam credencial explícita, sem sessão automática por cookie. Mídia exige Origin exata. Servidores restringem Host, origem quando fornecida e carregamentos cruzados. Manter CORS por origem no gateway. CSP restringe scripts locais, enquadramento, base e envio de formulário. Cabeçalhos adicionais limitam referência, detecção de tipos, recursos e permissões. Sem cache para conteúdo local. O front 71 recusa gravações administrativas incompatíveis e avisa sem recarregar.
- **Storage e upload.** Bucket comercial privado, URLs locais revalidadas e download anônimo só para identificador vinculado a publicação visível. Não houve política de cliente no Storage local inspecionado. JPEG, PNG e WebP passam por decodificação, limite de 16 megapixels, rejeição de múltiplos quadros e recodificação sem EXIF. Padrão de 6 MiB por upload, limite de 12 MiB configurável. Revisar Pillow e bibliotecas nativas, limite de CPU e memória, reservas abandonadas, arquivos órfãos e atualização de dependências.
- **Disponibilidade.** Limite local por processo por minuto de 30 operações de upload ou remoção, 180 consultas por endpoint de estado, versão ou catálogo e 3.000 demais requisições. Janela fixa volátil, com 429 e Retry-After. Não protege o banco de chamadas diretas. Ver [monitoramento e continuidade](CONTINUIDADE.md).
- **Dependências.** npm audit no lockfile do backend sem avisos conhecidos na execução. Vue e compiler-dom 3.5.47 e Acorn 8.19.2 locais, licença MIT, versões fixas. SDK Supabase resolvido pelo lockfile. A análise npm não certifica imagens Docker, Vue 3.5.13 da demonstração, Pillow 12.1.1, sistema operacional ou binários. Exigir inventário, varredura e atualização periódica.
- **Diagnóstico.** Lista permitida de campos e códigos, sem reprodução de formulários, segredos, URLs ou mensagens brutas. Falhas antes do login podem existir apenas na memória da aba ou nos logs de infraestrutura. Restringir acesso e retenção de Auth, proxy, banco e e-mail. Não enviar relatórios automaticamente.

## Solicitações e métricas públicas

Permanecem desativadas. Não conceder escrita geral no banco nem expor segredo de serviço. A ativação precisa de homologação e autorização próprias.

| Fluxo futuro | Controles mínimos e ensaio de aceite |
|---|---|
| Correções e reivindicações | Entrada isolada, tamanho e formato fechados, conteúdo tratado como texto, desafio acessível por risco, limites por origem e canal, chave de idempotência com expiração e resposta genérica. Simular spam, repetição e adulteração. Confirmar representação por canal independente já conhecido. Nenhuma reivindicação concede acesso ou publica automaticamente |
| Métricas | Eventos permitidos, autorização curta emitida para ficha pública, data do servidor, deduplicação atômica por evento e janela, quotas, rejeição de repetição e anomalias, exclusão de testes e robôs, agregação e minimização. Ensaiar concorrência, atraso e tráfego artificial. Não confiar em totais enviados pelo cliente |

## Resultados e limites de validação

- Testes gerais com 28 aprovados, nenhum erro e uma verificação opcional ignorada por ausência da base privada preliminar. Build da demonstração com 100 exemplos fictícios.
- PGlite e Supabase descartável com contas fictícias, verificação de permissões, RLS, schemas, contratos, concorrência, mídia, sessão revogada, MFA obrigatório, código inválido e recusa AAL1 inclusive para gravação e mídia. Chrome com login, retorno após expiração, recuperação via Mailpit, cadastro e novo login TOTP no celular.
- Recuperação com dois projetos sequenciais independentes, arquivo adulterado recusado, dois objetos conferidos, comparação de dados e políticas, nova autenticação e negativa anônima. Não houve restauração sobre a operação.
- Contagens operacionais antes e depois do reinício com 1.756 candidatos reais, 1.772 candidatos totais, 2.034 eventos de auditoria, 31 contas e 21 vínculos de papel. Homologação preservada com 40 candidatos, 153 eventos, três contas e seis objetos. As contagens são verificações de continuidade, não prova de igualdade integral de cada linha.
- Verificação dos quatro serviços HTTP locais, CSP e monitor em homologação. A CI executa testes gerais, backend em memória, guardas de ambiente e build. Chrome, Docker e recuperação foram executados localmente.

## Hospedagem e liberação

A [arquitetura proposta e o checklist](HOSPEDAGEM.md) complementam este relatório. Toda contratação, transferência privada, ativação pública e mudança de finalidade depende de nova decisão.
