import assert from 'node:assert/strict';
import { prepare } from './parse.js';

export async function benchmark(api, listing_id) {
  const run = async (label, fn) => {
    const start = performance.now();
    const { data, error } = await fn();
    if (error) throw Error(error.code);
    console.log(label, (performance.now() - start).toFixed(1), 'ms');
    return data;
  };
  const rpc = (name, args) => () => api.rpc(name, args);
  await run('Categoria de carga', rpc('panel_write', { operation: 'categoria', entry: { nome: 'Teste' } }));
  const records = prepare(
    Array.from({ length: 2000 }, (_, i) => ({
      id: 'carga-' + i,
      nome: 'Loja fictícia ' + (i % 1980),
      uf: 'RS',
      municipio: 'Cidade fictícia',
      categoria: 'Teste',
      prioridade: i % 2 ? 'Alta' : 'Baixa',
      origem: 'Carga descartável',
    })),
  ).records;
  const result = await run('Importar 2000 com duplicidades', rpc('stage_candidates', { records }));
  assert.equal(result.added, 2000);
  assert.equal(result.conflicts, 20);
  assert.equal((await run('Repetir lote', rpc('stage_candidates', { records }))).repeated, true);
  const list = (section, filters = {}, page_no = 1) => rpc('panel_list', { section, filters, page_no });
  assert.ok((await run('Dashboard', rpc('panel_stats'))).Candidatos >= 2000);
  assert.ok((await run('Pesquisa', list('fila', { q: 'Loja fictícia 1979' }))).total);
  assert.equal(
    (
      await run(
        'Filtros',
        list('fila', {
          situacao: 'pendente',
          municipio: 'Cidade ficticia',
          categoria: 'Teste',
          prioridade: 'Alta',
        }),
      )
    ).total,
    1000,
  );
  assert.equal((await run('Página 19', list('fila', { size: 100 }, 19))).rows.length, 100);
  assert.equal((await run('Duplicidades', list('conflitos', { situacao: 'pendente' }))).total, 20);
  assert.equal((await run('Histórico', list('historico', { size: 9999 }))).rows.length, 15);
  const write = (operation, entry) => rpc('panel_write', { operation, entry: { listing_id, ...entry } });
  const id = await run('Criar produto', write('oferta', { kind: 'produto', nome: 'Produto sintético' }));
  await run('Editar como serviço', write('oferta', { id, kind: 'servico', nome: 'Serviço sintético' }));
  assert.equal((await run('Buscar oferta', list('ofertas', { listing_id, q: 'servico' }))).total, 1);
  await run('Remover oferta', write('remover', { id }));
}
