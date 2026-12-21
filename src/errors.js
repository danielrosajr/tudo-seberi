// Nunca interpolar payloads, mensagens do servidor, URLs ou dados do usuário.
export const catalog = {
  'VERSION-001': [
    'Atualização necessária',
    'A página e o servidor usam versões diferentes.',
    'Guarde suas alterações, atualize e refaça a prévia.',
  ],
  'DUP-001': [
    'Comparação necessária',
    'A ação antiga não possui prévia.',
    'Atualize e abra o par em Duplicidades.',
  ],
  'DUP-002': [
    'A comparação mudou',
    'A prévia perdeu a validade.',
    'Reabra o par e confira os dois registros.',
  ],
  'DUP-003': [
    'Há vínculos a tratar',
    'O cadastro possui dependências ou alterações posteriores.',
    'Revise fichas, interações e decisões antes de continuar.',
  ],
  'AUTH-001': [
    'Sessão expirada',
    'O servidor recusou a identificação atual.',
    'Entre novamente e confira o último registro.',
  ],
  'AUTH-002': [
    'Acesso restrito',
    'A conta não tem permissão para esta ação.',
    'Consulte um administrador sobre o papel necessário.',
  ],
  'AUTH-003': [
    'Entrada recusada',
    'As credenciais não foram aceitas.',
    'Confira o e-mail e a senha ou solicite recuperação.',
  ],
  'FORM-001': [
    'Dados incompletos ou inválidos',
    'Um valor não atende às regras de cadastro.',
    'Confira campos obrigatórios, formato e limites.',
  ],
  'API-001': [
    'Serviço indisponível',
    'Não houve resposta válida do serviço.',
    'Confira a conexão e os serviços locais.',
  ],
  'MEDIA-001': [
    'Imagem recusada',
    'O formato ou o tamanho não é aceito.',
    'Use JPEG, PNG ou WebP estático dentro do limite.',
  ],
  'IMP-001': [
    'Arquivo inválido',
    'Não foi possível validar a estrutura.',
    'Confira tamanho, formato e colunas permitidas.',
  ],
  'BATCH-001': [
    'Lote desatualizado',
    'Os dados ou critérios mudaram desde a prévia.',
    'Gere uma nova prévia e confira a seleção.',
  ],
  'EDIT-001': [
    'Conflito de edição',
    'O registro mudou ou já existe.',
    'Compare o conteúdo atual antes de salvar novamente.',
  ],
  'SYS-001': [
    'Operação interrompida',
    'Não foi possível identificar a causa.',
    'Confira o histórico e informe o código ao suporte.',
  ],
};
const operations =
  'assisted_review batch_reports disable_selected undo_approval quick_edit check_field panel_list panel_stats my_role registry_stats work_stats work_list metric_list candidate_history panel_write decide_candidate stage_candidates review_batch resolve_pair profile_edit manage_accounts save_work smart_batch quality_page pair_batch login media catalog version import'.split(
    ' ',
  );
export function diagnose(error = {}, status, operation, writing = false, version = '') {
  const service =
    typeof error.code === 'string' &&
    /^(?:TS60[1-6]|P000[1-4]|[0-9]{2}[A-Z0-9]{3}|PGRST\d{3}|invalid_credentials|session_not_found)$/.test(
      error.code,
    )
      ? error.code
      : '';
  const op = operations.includes(operation) ? operation : 'sistema';
  const msg = String(error.message || '');
  const code =
    {
      TS601: 'BATCH-001',
      TS602: 'VERSION-001',
      TS603: 'DUP-003',
      TS604: 'MEDIA-001',
      TS605: 'IMP-001',
      TS606: 'EDIT-001',
      42501: 'AUTH-002',
      23505: 'EDIT-001',
      40001: 'EDIT-001',
      23514: 'FORM-001',
      23502: 'FORM-001',
      22023: 'FORM-001',
      '22P02': 'FORM-001',
      PGRST301: 'AUTH-001',
      invalid_credentials: 'AUTH-003',
      session_not_found: 'AUTH-001',
    }[service] ||
    (status === 403
      ? 'AUTH-002'
      : status === 401
        ? 'AUTH-001'
        : status === 0 || status >= 500 || status === 408
          ? 'API-001'
          : /Use a comparação/.test(msg)
            ? 'DUP-001'
            : /dependências|vínculo/i.test(msg)
              ? 'DUP-003'
              : /prévia|desatualizada/i.test(msg)
                ? op === 'resolve_pair'
                  ? 'DUP-002'
                  : 'BATCH-001'
                : /alterad/i.test(msg)
                  ? 'EDIT-001'
                  : /Confira|obrigat|inválid|informe|limite/i.test(msg)
                    ? 'FORM-001'
                    : 'SYS-001');
  const [title, reason, action] = catalog[code];
  const uncertain = writing && (!status || status >= 500 || status === 408);
  const report = {
    codigo: 'TS-' + code,
    data: new Date().toISOString(),
    id: crypto.randomUUID(),
    versao: /^[a-f0-9]{7,40}$/.test(version) ? version : 'local',
    modulo: code.split('-')[0],
    operacao: op,
    http: Number.isInteger(status) && status >= 100 && status <= 599 ? status : null,
    servico: service,
    sqlstate: /^[A-Z0-9]{5}$/.test(service) ? service : null,
    gravidade: uncertain ? 'alta' : 'aviso',
    resultado: uncertain
      ? 'Resultado incerto. Consulte o histórico antes de repetir.'
      : writing
        ? 'Ação recusada.'
        : 'Consulta interrompida.',
    mensagem: reason,
  };
  return {
    title,
    reason,
    action,
    report,
    message: [title, reason, action, report.resultado, report.codigo].join(' '),
  };
}
