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
const actions = {
  assistant_progress:'Consultar ou guardar o progresso',assistant_profile:'Criar e vincular o perfil comercial',
  panel_list:'Consultar registros',panel_stats:'Consultar o painel',registry_stats:'Consultar a fila',work_stats:'Consultar o trabalho comercial',
  candidate_history:'Consultar histórico',metric_list:'Consultar métricas',my_role:'Conferir acesso',
  assistant_write:'Atualizar cadastro ou vínculo',assistant_read:'Conferir identidade',merge_pair:'Comparar ou mesclar o par',
  merge_history:'Consultar mesclagens',panel_write:'Alterar registro',decide_candidate:'Decidir cadastro',resolve_pair:'Decidir duplicidade',
  save_work:'Registrar atividade comercial',work_list:'Consultar histórico comercial',manage_accounts:'Gerenciar conta',
  disable_selected:'Desativar contas',profile_edit:'Conferir perfil',editorial_decide:'Registrar decisão editorial',
  editorial_read:'Consultar fichas',editorial_history:'Consultar histórico editorial',login:'Acessar conta',media:'Processar imagem',
  quick_edit:'Editar rascunho',check_field:'Avaliar informação',quality_page:'Consultar qualidade',
  stage_candidates:'Importar candidatos',review_batch:'Revisar lote',assisted_review:'Revisar seleção',batch_reports:'Consultar relatórios',
  undo_approval:'Reverter aprovação',smart_batch:'Executar triagem',pair_batch:'Comparar lote',version:'Verificar versão',
  import:'Validar importação',catalog:'Consultar catálogo',
};
const rules = {
  maps:['reference','Referência privada inválida.','Use um link HTTPS do Google Maps ou deixe vazio. Use até 200 caracteres para a localização.'],
  digits:['cnpj','CNPJ inválido.','Confira as 14 posições e os dígitos verificadores.'],
  taken:['cnpj','CNPJ já utilizado por outro cadastro.','Pesquise o número na fila e compare as unidades antes de criar um conflito.'],
  bound:['cnpj','CNPJ protegido por decisão, vínculo ou par anterior.','Confira o histórico. Só altere em pendente sem ficha nem pares.'],
  names:['alias','Nomes alternativos inválidos ou repetidos.','Use até 12 nomes diferentes, de 2 a 100 caracteres, um por linha, sem links, contatos ou barras verticais.'],
  proof:['reason','Justificativa insuficiente.','Informe de 12 a 500 caracteres com a evidência da unidade.'],
  reason:['reason','Justificativa fora do limite.','Informe de 3 a 300 caracteres.'],
  source:['source','Fonte fora do limite.','Indique em 3 a 300 caracteres como conferiu a informação.'],
  pair:['pair','A comparação não tem dois candidatos independentes.','Consulte as origens antes de decidir.'],
  field:['pair','A seleção inclui um campo ausente ou indisponível.','Reabra a comparação e escolha somente valores existentes.'],
  principal:['principal','Principal ausente ou fora do par.','Escolha a unidade A ou B.'],
  name:['nome','Nome fora do limite.','Use de 2 a 150 caracteres.'],
  city:['municipio','Município fora do limite.','Use de 2 a 100 caracteres.'],
  uf:['uf','UF inválida.','Selecione uma sigla da lista.'],
  zip:['cep','CEP inválido.','Informe oito dígitos ou deixe vazio.'],
  email:['email','E-mail inválido.','Use até 254 caracteres, como loja@example.com.'],
  description:['descricao','Descrição muito longa.','Reduza para até 1.000 caracteres.'],
  address:['endereco','Endereço muito longo.','Reduza para até 250 caracteres.'],
  keywords:['palavras_chave','Palavras-chave muito longas.','Use até 500 caracteres.'],
  site:['site','Site inválido.','Use um endereço HTTPS válido de até 500 caracteres.'],
  phone:['telefone','Telefone inválido.','Confira o DDD e os oito ou nove dígitos.'],
};
const knownMessages = {
 'Categoria inválida':['categoria','Categoria indisponível.','Selecione uma categoria cadastrada.'],
 'Confira o domínio da rede social':['instagram','Link de rede social incompatível.','Confira se Instagram e Facebook usam os respectivos domínios.'],
 'Confira os períodos em ordem e sem sobreposição':['horarios','Horários sobrepostos ou fora de ordem.','Use períodos crescentes, como 08:00-12:00, 14:00-18:00.'],
 'Confira o telefone e o DDD':rules.phone,'Site HTTPS inválido':rules.site,
 'Confirme fonte e finalidade do contato comercial':['fonte','Contato sem comprovação suficiente.','Informe fonte e finalidade com no mínimo três caracteres e confirme o uso comercial.'],
 'Confira o compromisso':['quando','Compromisso incompleto.','Confira data, hora, assunto e prioridade.'],
 'Confira a oferta':['nome','Oferta inválida.','Confira o tipo, nome e descrição. Não inclua documentos pessoais.'],
 'Selecione uma categoria raiz sem criar ciclos':['parent_id','Grupo superior inválido.','Escolha uma categoria raiz diferente da atual.'],
 'Mantenha um administrador ativo':['','A conta é a última com administração ativa.','Garanta outro administrador ativo antes de desativar.'],
 'Ficha arquivada':['','Ficha arquivada.','Confira o motivo do arquivo antes de restaurar.'],
 'Ficha indisponível':['','Ficha indisponível.','Atualize a lista e confira o vínculo e o arquivo.'],
 'Confira aprovação, verificação e conflitos':['','Publicação bloqueada.','Confira a aprovação, a verificação manual e os pares em aberto.'],
 'Confirme a autorização':['authorized','Falta confirmação da autorização.','Confira os campos permitidos antes de confirmar.'],
 'Vínculo imutável':['','A ficha já tem uma origem.','Revise o vínculo no candidato antes de criar outra ficha.'],
 'Nota muito longa':['nota','Nota acima do limite.','Reduza para até 1.000 caracteres.'],
 'Justifique a decisão':['reason','Falta justificar a decisão.','Escreva pelo menos três caracteres.'],
 'Selecione de 1 a 100 candidatos':['','Quantidade fora do limite.','Selecione de 1 a 100 candidatos.'],
};
function detailFor(error,service,msg){
 if(service==='22023' && msg==='TS-FORM-001'){
  try{
   const {rule,field}=JSON.parse(error.details);
   if(rule==='phone'&&field==='whatsapp')return ['whatsapp','WhatsApp inválido.',rules.phone[2]];
   if(Object.hasOwn(rules,rule)&&rules[rule][0]===field)return rules[rule];
  }catch{}
 }
 return service==='P0001' && Object.hasOwn(knownMessages,msg)?knownMessages[msg]:null;
}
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
  const detail=detailFor(error,service,msg);
  const code = detail ? 'FORM-001' :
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
  const label=Object.hasOwn(actions,operation)?actions[operation]:'';
  const title=[label,catalog[code][0]].filter(Boolean).join(' · ');
  const [field,reason,action]=detail||['',...catalog[code].slice(1)];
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
        ? 'Ação recusada. Esta tentativa não salvou alterações.'
        : 'Consulta interrompida.',
    mensagem: reason,
  };
  return {
    field,
    title,
    reason,
    action,
    report,
    message: [title, reason, action, report.resultado, report.codigo].join(' '),
  };
}
