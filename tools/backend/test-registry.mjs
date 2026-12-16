import assert from 'node:assert/strict';

const candidate = {
  id: 'rfb-ZZZZZ000000104',
  cnpj: 'ZZZZZ000000104',
  nome: 'Loja de Ensaio',
  nome_fantasia: 'Loja de Ensaio',
  razao_social: 'Sociedade de Teste',
  municipio: 'Fictícia',
  uf: 'RS',
  abertura: '2020-01-01',
  situacao_cadastral: '02',
  matriz_filial: 'Matriz',
  preliminar: '',
  cnae_principal: '0000001',
  cnaes_secundarios: '0000002',
  categoria: 'Exemplo',
  original: 'Exemplo',
  subcategoria: 'Especialidade',
  origem: 'Fonte fictícia',
  prioridade: 'Alta',
  criterio: 'Teste',
  pendencias: 'Conferir',
};
const second = {
  ...candidate,
  id: 'pre-TS-0001',
  preliminar: 'TS-0001',
  cnpj: '',
  nome_fantasia: '',
  razao_social: '',
  abertura: '',
  situacao_cadastral: '',
  matriz_filial: '',
  cnae_principal: '',
  cnaes_secundarios: '',
};
export const sample = {
  records: [candidate, second],
  source: 'a'.repeat(64),
  edges: [{ a: second.id, b: candidate.id, evidencia: 'Nome igual' }],
};
export async function testRegistry(db, identity, admin, reviewer, member) {
  const query = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
  const load = (bundle) => query('select review.import_registry($1::jsonb)', [JSON.stringify(bundle)]);
  const list = (filters) =>
    query("select public.panel_list('fila',$1::jsonb)", [JSON.stringify({ base: 'real', ...filters })]);
  const rpc = (op, entry) => query('select public.panel_write($1,$2::jsonb)', [op, JSON.stringify(entry)]);
  for (const id of [null, member, reviewer, admin]) {
    await identity(id);
    await assert.rejects(load(sample), { code: '42501' });
  }
  await db.exec('reset role');
  await assert.rejects(load(sample), { code: '42501' });
  await db.exec("set seberi.destination='local-operator'");
  for (const change of [
    { extra: 'x' },
    { email: 'x' },
    { cnpj: '123' },
    { state: 'aprovado' },
    { publicar: true },
    { uf: 'XX' },
    { nome: 5 },
    { nome: 'x'.repeat(180) },
    { abertura: '2024-02-30' },
  ])
    await assert.rejects(load({ ...sample, records: [{ ...candidate, ...change }, second] }));
  assert.equal((await load(sample)).added, 2);
  assert.ok((await load(sample)).repeated);
  await assert.rejects(load({ ...sample, source: 'b'.repeat(64) }));
  await identity(reviewer);
  assert.equal((await list({})).total, 0);
  assert.equal(await query("select count(*) from public.review_queue() where nome='Loja de Ensaio'"), 0);
  await assert.rejects(query('select public.registry_stats()'), { code: '42501' });
  for (const op of ['quality_page', 'smart_batch', 'pair_batch', 'support_log', 'batch_reports'])
    await assert.rejects(query('select public.' + op + '()'), { code: '42501' });
  await assert.rejects(
    query("select public.quick_edit(null,'Telefone','null','Confirmada','Ensaio',null,null)"),
    { code: '42501' },
  );
  await identity(admin);
  assert.equal(await query('select public.app_contract()'), '20261216000100');
  assert.equal((await query('select public.smart_batch()')).eligible, 0);
  const pairs = await query('select public.pair_batch()');
  assert.equal(pairs.eligible, 0);
  assert.equal(pairs.rows.length, 1);
  await assert.rejects(query("select public.pair_batch('{}',1,$1)", [pairs.token]), { code: 'TS601' });
  assert.equal((await query('select public.quality_page()')).counts.Conflito, 2);
  await db.exec('begin');
  const pair = pairs.rows[0],
    reason = 'Confirmação sintética',
    keep = pair.b.ticket;
  const plan = await query(
    "select public.resolve_pair($1,'mesmo',$2,array['nome','fantasia','categoria','subcategoria','cnae'],$3)",
    [pair.ticket, keep, reason],
  );
  const item = { pair: pair.ticket, keep, reason, confirmed: true, token: plan.token };
  const assist = (items, token = null) =>
    query('select public.assisted_review($1,$2)', [JSON.stringify(items), token]);
  assert.equal((await assist([item, item])).rows[0].status, 'Bloqueado');
  const preview = await assist([item]);
  assert.equal(preview.rows[0].status, 'Preparado');
  assert.equal((await assist([item], preview.token)).rows[0].status, 'Correspondência registrada');
  assert.ok((await assist([item], preview.token)).repeated);
  const triage = (token = null) => query("select public.smart_batch('{}','{}',1,$1)", [token]);
  const batch = await triage((await triage()).token);
  assert.equal(batch.approved, 1);
  const report = await query('select public.batch_reports($1)', [batch.batch]);
  assert.equal(report.total, 2);
  await db.exec('rollback');
  await db.exec(
    "reset role;begin;delete from review.duplicates where batch_id in (select id from review.batches where kind='real')",
  );
  await identity(admin);
  const free = await triage((await triage()).token);
  const undo = (token = null) =>
    query('select public.undo_approval($1,$2,$3,$4)', [free.batch, keep, reason, token]);
  const u = await undo();
  assert.equal((await undo(u.token)).rows[0].status, 'Aprovação revertida');
  const block = (token = null) =>
    query('select public.disable_selected($1,$2,$3)', [[reviewer], reason, token]);
  assert.equal((await block((await block()).token)).done, 1);
  await db.exec('rollback');
  await identity(admin);
  await assert.rejects(query('select public.support_log($1)', [JSON.stringify({ token: 'proibido' })]));
  assert.equal(
    (
      await query('select public.support_log($1)', [
        JSON.stringify({ code: 'TS-EDIT-001', operation: 'panel_write', http: 409, uncertain: false }),
      ])
    ).length,
    1,
  );
  // Exclusivamente PGlite. Exercita o ramo de fontes independentes que a chave única normalmente impede.
  await db.exec('reset role;begin');
  await db.query(
    "update review.candidates set payload=payload||jsonb_build_object('cnpj','12345678000190') where source_id=$1",
    [second.id],
  );
  const manual = (why) =>
    query("select public.resolve_pair($1,'mesmo',$2,'{}',$3)", [pair.ticket, keep, why]);
  assert.ok((await manual(reason + ' · Evidência dos CNPJs: Documento de teste')).token);
  await assert.rejects(manual(reason), /evidência específica/);
  await db.exec('rollback');
  await db.exec('reset role;begin;alter table review.candidates drop constraint candidates_cnpj_key');
  await db.query('update review.candidates set cnpj=$1,payload=payload||$2::jsonb where source_id=$3', [
    candidate.cnpj,
    JSON.stringify({ cnpj: candidate.cnpj, matriz_filial: 'Filial', razao_social: candidate.razao_social }),
    second.id,
  ]);
  assert.equal((await query('select public.pair_batch()')).eligible, 0);
  await db.query(
    "update review.candidates set payload=payload||jsonb_build_object('matriz_filial','Matriz') where source_id=$1",
    [second.id],
  );
  const strong = await query('select public.pair_batch()');
  assert.equal(strong.selected, 1);
  assert.equal((await query("select public.pair_batch('{}',1,$1)", [strong.token])).done, 1);
  assert.ok((await query("select public.pair_batch('{}',1,$1)", [strong.token])).repeated);
  await db.exec('rollback');
  await identity(admin);
  assert.equal((await query('select public.registry_stats()')).Candidatos, 2);
  for (const q of ['Sociedade', '0000001', 'ZZ.ZZZ.000/0001-04']) assert.equal((await list({ q })).total, 1);
  const row = (
    await list({
      origem: 'ficticia',
      fantasia: 'sim',
      cnpj: 'sim',
      unidade: 'Matriz',
      subcategoria: 'Especialidade',
      conflito: 'sim',
      vinculo: 'nao',
    })
  ).rows[0];
  const conflict = (await query('select public.panel_list(\'conflitos\',\'{"base":"real"}\')')).rows[0];
  const resolve = (choice, token = null, keep = null) =>
    query("select public.resolve_pair($1,$2,$3,array['fantasia','categoria'],'Análise de ensaio',$4)", [
      conflict.id,
      choice,
      keep,
      token,
    ]);
  const actor = (await resolve('consultar')).a.ticket;
  const old = await resolve('mesmo', null, actor);
  await resolve('investigar', (await resolve('investigar')).token);
  await assert.rejects(resolve('mesmo', old.token, actor));
  assert.equal((await list({ situacao: 'pendente' })).total, 2);
  await resolve('mesmo', (await resolve('mesmo', null, actor)).token, actor);
  assert.equal((await list({ situacao: 'rejeitado' })).total, 1);
  await assert.rejects(
    rpc('recuperar', {
      id: row.id,
      versao: (await list({ situacao: 'rejeitado' })).rows[0].versao,
      motivo: 'Falha',
    }),
  );
  await resolve('reabrir', (await resolve('reabrir')).token);
  assert.equal((await list({ situacao: 'pendente' })).total, 2);

  await assert.rejects(query("select public.decide_candidate($1,'aprovado')", [candidate.id]));
  await resolve('distintos', (await resolve('distintos')).token);
  await query("select public.decide_candidate($1,'aprovado')", [candidate.id]);
  const categoria = await rpc('categoria', { nome: 'Categoria de ensaio' });
  const id = await rpc('salvar', {
    origem: candidate.id,
    nome: 'Autorizado',
    categoria,
    municipio: 'Teste',
    uf: 'RS',
  });
  await assert.rejects(rpc('publicar', { id, autorizado: true }));
  await assert.rejects(rpc('acompanhar', { id: row.id, etapa: 'Verificado' }));
  await rpc('acompanhar', {
    id: row.id,
    versao: (await list({ cnpj: 'sim' })).rows[0].versao,
    etapa: 'Verificado',
    fonte: 'Ensaio',
    confirmado: 'Nome',
  });
  assert.equal((await list({ etapa: 'Verificado' })).total, 1);
  assert.ok((await query('select public.candidate_history($1)', [row.id])).length >= 3);
  await rpc('publicar', { id, autorizado: true });
  const published = (
    await query("select public.quality_page(jsonb_build_object('person',$1::text))", [row.id])
  ).rows[0];
  await assert.rejects(
    query(
      "select public.quick_edit($1,'Nome comercial',to_jsonb('Mudança'::text),'Confirmada','Ensaio',$2,null)",
      [row.id, published.revision],
    ),
    { code: 'TS606' },
  );
  await identity(null);
  const visible = await query('select to_jsonb(b) from public.businesses b where id=$1', [id]);
  assert.equal(visible.nome, 'Autorizado');
  assert.doesNotMatch(JSON.stringify(visible), /Sociedade|Ensaio|ZZZZZ|cnpj/);
  await identity(admin);
  const updateVerification = async (etapa) =>
    rpc('acompanhar', {
      id: row.id,
      versao: (await list({ cnpj: 'sim' })).rows[0].versao,
      etapa,
      fonte: 'Ensaio',
      confirmado: 'Nome',
    });
  await updateVerification('Necessita pesquisa');
  assert.equal(await query('select count(*) from public.businesses where id=$1', [id]), 0);
  await assert.rejects(rpc('publicar', { id, autorizado: true }));
  await updateVerification('Verificado');
  await rpc('publicar', { id, autorizado: true });
  await db.exec(
    "reset role;update review.duplicates set resolved=false,resolution=null where ticket='" +
      conflict.id +
      "'",
  );
  assert.equal(await query('select count(*) from public.businesses where id=$1', [id]), 0);
  await identity(admin);
  await assert.rejects(rpc('publicar', { id, autorizado: true }));
  await assert.rejects(query("select public.manage_accounts('Desativar',$1,'Teste')", [admin]));
  await assert.rejects(query("select public.manage_accounts('Promover',$1,'Teste')", [member]));
  await identity(null);
  await assert.rejects(query('select * from review.work'), { code: '42501' });
  console.log('OK contrato local, conflitos, revisão privada, histórico e publicação');
}
