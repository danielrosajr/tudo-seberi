export const demoPath = 'public-data/demo/estabelecimentos_demo.csv';

export function selectRows(rows, mode) {
  if (mode === 'demo') {
    if (
      rows.some(
        (r) =>
          !r.demo ||
          !r.id.startsWith('demo-') ||
          r.verified ||
          r.published ||
          r.phone ||
          r.whatsapp ||
          r.website ||
          r.source ||
          r.reference ||
          r.notes,
      )
    )
      throw Error('Catálogo de demonstração inválido.');
    return rows;
  }
  if (mode === 'production')
    return rows.filter((r) => !r.demo && !r.id.startsWith('demo-') && r.published && r.verified);
  if (mode === 'development') return rows;
  throw Error('Modo de dados inválido.');
}
export function storageKey(mode, key) {
  return 'ts-' + mode + '-' + key;
}
