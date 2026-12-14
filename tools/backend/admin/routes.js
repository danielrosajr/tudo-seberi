export const routes = {
  inicio: 'Visão geral',
  fila: 'Fila de revisão',
  fichas: 'Estabelecimentos',
  conflitos: 'Duplicidades',
  categorias: 'Categorias',
  lotes: 'Importações',
  historico: 'Histórico',
};
export function current(role) {
  const key = location.hash.split('?')[0].split('/')[2];
  return role === 'reviewer' ? 'fila' : Object.hasOwn(routes, key) ? key : 'inicio';
}
