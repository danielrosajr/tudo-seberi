import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, cp, mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseCsv, validateRows } from '../src/data/model.js';
import { createRepository, readLocalFile } from '../src/data/repository.js';
import { demoPath, selectRows, storageKey } from '../src/data/modes.js';
import { filterBusinesses } from '../src/data/search.js';

const csv = await readFile(demoPath, 'utf8');
const rows = validateRows(parseCsv(csv));
test('catálogo fictício com IDs exclusivos e sem contatos', () => {
  assert.ok(rows.length >= 100);
  assert.ok(new Set(rows.flatMap((r) => r.categories)).size >= 20);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert.ok(
    rows.every(
      (r) =>
        r.demo && r.id.startsWith('demo-') && !r.verified && !r.published && !r.phone && !r.whatsapp && !r.website,
    ),
  );
  assert.throws(() => selectRows([{ ...rows[0], phone: '123' }], 'demo'));
  assert.throws(() => selectRows([{ ...rows[0], demo: false }], 'demo'));
});
test('pesquisa por serviços e produtos, acentos e filtros combinados', () => {
  for (const query of [
    'pamonha',
    'picadao',
    'internet rural',
    'conserto de celular',
    'eletricista',
    'gas de cozinha',
    'frete',
  ]) {
    const matches = filterBusinesses(rows, { query });
    assert.ok(matches.length > 0, query);
    assert.ok(matches.length < 5, query);
  }
  const r = rows[0];
  assert.deepEqual(
    filterBusinesses(rows, { category: r.categories[0], city: r.city + '|' + r.uf, favorites: [r.id] }),
    [r],
  );
  assert.deepEqual(filterBusinesses(rows, { verified: true }), []);
});
test('repositório demo ignora o provedor configurado e lê apenas o CSV de exemplos', async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async (url) => {
    assert.equal(url, './' + demoPath);
    return new Response(csv);
  };
  assert.deepEqual(await createRepository({ mode: 'demo', provider: 'supabase' }).list(), rows);
});
test('produção rejeita demonstração, pendentes e não publicados mesmo com base vazia', async () => {
  const ok = { ...rows[0], id: 'ok', demo: false, published: true, verified: true };
  const mixed = [
    ok,
    { ...ok, id: 'demo-x' },
    { ...ok, id: 'x', demo: true },
    { ...ok, id: 'y', verified: false },
    { ...ok, id: 'z', published: false },
  ];
  assert.deepEqual(selectRows(mixed, 'production'), [ok]);
  assert.deepEqual(selectRows(rows, 'production'), []);
  assert.deepEqual(
    await createRepository({ mode: 'production', provider: 'json', jsonUrl: 'data:application/json,[]' }).list(),
    [],
  );
  assert.throws(() => selectRows(mixed, 'unknown'));
});
test('favoritos e tema separados por modo', () => {
  for (const key of ['ts-favorites', 'ts-theme'])
    assert.equal(new Set(['demo', 'production', 'development'].map((mode) => storageKey(mode, key))).size, 3);
});
test('importação local de CSV e JSON valida duplicatas', async () => {
  assert.deepEqual(await readLocalFile({ name: 'dados.csv', text: async () => csv }), rows);
  const item = parseCsv(csv)[0];
  await assert.rejects(
    readLocalFile({ name: 'dados.json', text: async () => JSON.stringify([item, item]) }),
    /duplicado/,
  );
});
test('build isolado com arquivos privados simulados, demo e produção', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'tudo-seberi-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  for (const file of [
    'build.mjs',
    '404.html',
    'package.json',
    'vendor',
    'src',
    'logo.svg',
    'cidade.svg',
    'styles.css',
    'index.html',
    demoPath,
  ])
    await cp(file, join(cwd, file), { recursive: true });
  await mkdir(join(cwd, 'private'));
  await mkdir(join(cwd, 'tools/backend/admin'), { recursive: true });
  await writeFile(join(cwd, 'tools/backend/admin/main.js'), 'PRIVADO');
  for (const file of [
    'private/estabelecimentos_preliminares.csv',
    'Tudo_Seberi_PREVIA_LOCAL.html',
    'src/segredo.csv',
    '.env',
  ])
    await writeFile(join(cwd, file), 'PRIVADO');
  const build = async (mode) => {
    await writeFile(join(cwd, 'config.js'), "export default {mode:'" + mode + "'}");
    execFileSync(process.execPath, ['build.mjs'], { cwd, stdio: 'ignore' });
  };
  const dist = join(cwd, 'dist');
  await build('demo');
  assert.match(await readFile(join(dist,'index.html'),'utf8'), /noindex/);
  assert.match(await readFile(join(dist,'robots.txt'),'utf8'), /Disallow: \//);
  assert.match(await readFile(join(dist,'404.html'),'utf8'), /tudo-seberi\//);
  assert.ok(!(await readdir(dist)).includes('sitemap.xml'));
  assert.deepEqual(await readdir(join(dist, 'public-data')), ['demo']);
  assert.equal(await readFile(join(dist, demoPath), 'utf8'), csv);
  async function check(dir) {
    for (const file of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, file.name);
      assert.ok(!file.isSymbolicLink());
      if (file.isDirectory()) await check(path);
      else assert.ok(!(await readFile(path, 'utf8')).includes('PRIVADO'), file.name);
    }
  }
  await check(dist);
  await writeFile(
    join(cwd, 'public-data/estabelecimentos_aprovados.csv'),
    'id,nome,municipio,uf,publicar,verificacao,notes\n1,X,S,RS,true,verificado,PRIVADO\n2,Y,S,RS,false,verificado,\ndemo-1,Z,S,RS,true,verificado,',
  );
  await build('production');
  await check(dist);
  assert.deepEqual((await readdir(join(dist, 'public-data'))).sort(), [
    'estabelecimentos_aprovados.csv',
    'estabelecimentos_aprovados.json',
  ]);
  assert.deepEqual(
    JSON.parse(await readFile(join(dist, 'public-data/estabelecimentos_aprovados.json'))).map((r) => r.id),
    ['1'],
  );
  await assert.rejects(build('development'));
});
