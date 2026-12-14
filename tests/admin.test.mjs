import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { current } from '../tools/backend/admin/routes.js';
import { parseFile } from '../tools/backend/parse.js';
test('rotas de revisão e fallback', () => {
  globalThis.location = { hash: '#/admin/historico' };
  assert.equal(current('reviewer'), 'fila');
  assert.equal(current('admin'), 'historico');
  location.hash = '#/admin/__proto__';
  assert.equal(current('admin'), 'inicio');
  delete globalThis.location;
});
test('limites da prévia administrativa', () => {
  assert.throws(() => parseFile('a.json', ' '.repeat(5242881)), /5 MB/);
  assert.throws(() => parseFile('a.json', JSON.stringify(Array(5001).fill({}))), /5000/);
});
test('build público sem painel ou ferramentas privadas', async () => {
  const source = await readFile('build.mjs', 'utf8');
  assert.doesNotMatch(source, /tools\/backend|admin\/|node_modules|\.env\.local/);
  const cfg = await readFile('config.js', 'utf8');
  assert.match(cfg, /mode:\s*['"]demo/);
});
