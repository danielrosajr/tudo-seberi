export const routes = {
  assistente: 'Assistente de cadastro',
  inicio: 'Visão geral',
  publicacao: 'Central de publicação',
  triagem: 'Triagem inteligente',
  pares: 'Resolver duplicidades elegíveis',
  qualidade: 'Qualidade cadastral',
  acoes: 'Próximas ações',
  suporte: 'Diagnóstico e suporte',
  fila: 'Fila de revisão',
  fichas: 'Estabelecimentos',
  conflitos: 'Duplicidades',
  comercial: 'Comercial',
  agenda: 'Agenda',
  pedido: 'Solicitações',
  usuarios: 'Usuários',
  metricas: 'Métricas',
  categorias: 'Categorias',
  lotes: 'Importações',
  historico: 'Histórico',
};
export function current(role) {
  const key = location.hash.split('?')[0].split('/')[2];
  return role === 'reviewer' ? 'fila' : Object.hasOwn(routes, key) ? key : 'inicio';
}
