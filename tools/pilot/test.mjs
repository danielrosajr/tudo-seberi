import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { catalogGateway } from './gateway.mjs';
import { confirm, prepare } from './bundle.mjs';
import { review, digest, hash } from './review.mjs';
import { fixtures } from './fixtures.mjs';
import { activate, active, verify } from './releases.mjs';
import { validateRows } from '../../src/data/model.js';
import { filterBusinesses } from '../../src/data/search.js';

const make = (stage, prev) => prepare(fixtures(stage), prev, { lab: true });
const first = await make('inicial');
assert.equal(first.preview.length, 7);
const rows = validateRows(first.preview);
for (const query of ['pamonha','picadão','internet rural','conserto de celular','eletricista','gás de cozinha','frete'])
  assert.ok(filterBusinesses(rows, { query }).length, query);
for (const data of first.files.values())
  assert.doesNotMatch(data.toString(), /INTERNO-NAO-EXPORTAR|CONTATO-PRIVADO|sb_secret_|service_role|unsafe-eval|supabaseAnonKey|supabaseUrl/);
assert.ok(!first.files.has('sitemap.xml'));
assert.equal(review(fixtures('inicial')).length, 0);
for (const change of [
  source => { source.complete = false; },
  source => { source.records[0].nome = 'Outro'; },
  source => { source.grants.get('lab-milho').fields.push('crm'); },
  source => { source.grants.get('lab-milho').fields.push('whatsapp'); },
  source => { source.grants.get('lab-milho').rights = false; },
  source => { source.grants.get('lab-milho').contract = 'antigo'; },
  source => { source.images.get('lab-milho')[0]++; },
  source => { source.records.push(source.records[0]); },
]) {
  const input = fixtures('inicial');
  change(input);
  assert.throws(() => review(input, true), /TS-PUB-001/);
}
const excluded = fixtures('inicial');
excluded.records[0].status = 'pendente';
excluded.records[1].archived = true;
excluded.grants.delete('lab-rede');
assert.equal(review(excluded, true).length, 4);
assert.throws(() => confirm(first, first.token, ['lab-milho']));
assert.throws(() => confirm(first, 'outra', 'todos'));
confirm(first, first.token, first.preview.map(row => row.id));

// Projeção mínima em memória para exercitar as duas decisões de SEO, sem escrita.
const model = fixtures('inicial');
model.records = model.records.slice(0, 2).map((r, i) => {
  const grant = model.grants.get(r.id);
  const record = { ...r, id: 'unit-' + i, demo: false };
  model.grants.set(record.id, { ...grant, index: !i, cover: null,
    fields: ['nome','municipio','uf','categoria'], revision: digest(record) });
  return record;
});
const projection = await prepare(model, null, { indexingReleased: true });
assert.match(projection.files.get('sitemap.xml').toString(), /unit-0/);
assert.doesNotMatch(projection.files.get('sitemap.xml').toString(), /unit-1/);
assert.doesNotMatch(projection.files.get('catalog.json').toString(), /telefone|crm|whatsapp|horarios|cover/);
const hidden = [...projection.files].find(([path]) => path.endsWith('unit-1.html'));
assert.match(hidden[1].toString(), /noindex/);

const root = await mkdtemp(join(tmpdir(), 'ts-pilot-'));
try {
  const send = (bundle, stage, choices = 'todos') => activate(root, prev => make(stage, prev), bundle.token, choices);
  const results = await Promise.allSettled([send(first, 'inicial'), send(first, 'inicial')]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  await send(first, 'inicial');
  const second = await make('atualizada', await active(root));
  assert.deepEqual(second.manifest.changes, [{ id:'lab-milho', action:'atualizar' }]);
  const stale = await make('retirada', first.manifest);
  await send(second, 'atualizada', ['lab-milho']);
  await assert.rejects(send(stale, 'retirada'));
  const third = await make('retirada', second.manifest);
  assert.deepEqual(third.manifest.changes, [{ id:'lab-mesa', action:'retirar' }]);
  assert.ok(!third.files.has(second.preview[1].cover.slice(1)));
  assert.ok(![...third.files.keys()].some(p => p.endsWith('~lab-mesa.html')));
  let pass = 0;
  await assert.rejects(activate(root, prev => make(++pass === 1 ? 'retirada' : 'vazia', prev), third.token, 'todos'));
  assert.deepEqual(await active(root), second.manifest);
  await send(third, 'retirada');
  await verify(root, await active(root));
  await writeFile(join(root, third.token, 'site/catalog.json'), 'alterado');
  await assert.rejects(verify(root, third.manifest));
} finally {
  await rm(root, { recursive: true, force: true });
}
console.log('OK piloto, privacidade, SEO, autorizações, concorrência, alterações, retirada e integridade');

let reads = 0;
const host = 'guide.example.invalid';
const gateway = catalogGateway('https://' + host, async () => {
  reads++;
  return first.files.get('catalog.json');
});
for (const [url, method, headers, status] of [
  ['/catalog.json', 'OPTIONS', { origin:'https://example.invalid' }, 403],
  ['/catalog.json', 'GET', { host:'example.invalid' }, 403],
  ['/catalog.json', 'GET', { apikey:'simulado' }, 403],
  ['/catalog.json?select=*', 'GET', {}, 404],
  ['/rest/v1/businesses', 'GET', {}, 404],
  ['/catalog.json', 'POST', {}, 405],
  ['/catalog.json', 'GET', { origin:'https://' + host }, 200],
]) {
  const res = { setHeader(){}, writeHead(code){ this.code = code; return this; }, end(){} };
  await gateway({ url, method, headers: { host, ...headers } }, res);
  assert.equal(res.code, status);
}
assert.equal(reads, 1);
console.log('OK gateway de leitura sem encaminhamento de credenciais ou rotas administrativas');

if (process.env.TEST_DECODER === '1') {
  // PNG sintético de um pixel. Nenhum cliente de banco ou Storage no processo.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  model.images.set('unit-0', png);
  Object.assign(model.grants.get('unit-0'), { cover: hash(png), rights: true });
  const pictures = await prepare(model, null, { indexingReleased: true });
  const path = pictures.preview[0].cover;
  assert.match(path, /^\/media\/[a-f0-9]{64}\.webp$/);
  assert.equal(pictures.files.get(path.slice(1)).subarray(8,12).toString(), 'WEBP');
  assert.match([...pictures.files].find(([name]) => name.endsWith('~unit-0.html'))[1].toString(), /og:image/);
  console.log('OK recodificação para o catálogo estático com direitos e vínculo verificados');
}

const named = fixtures('inicial');
const record = named.records[0];
const grant = named.grants.get(record.id);
record.palavras_chave = ['Marca fictícia rara', 'Outra denominação sintética'];
grant.revision = digest(record);
const lookup = async () => filterBusinesses(validateRows((await prepare(named,null,{lab:true})).preview), { query:'denominação sintética' });
assert.equal((await lookup()).length,0);
grant.fields.push('palavras_chave');
assert.deepEqual((await lookup()).map(row=>row.id),[record.id]);
