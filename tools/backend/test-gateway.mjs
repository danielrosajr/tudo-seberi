import assert from 'node:assert/strict';

assert.match(process.env.TEST_PROJECT, /^seberi-test-[a-z0-9]+$/);
const catalog = 'http://127.0.0.1:5275';
for (const base of [catalog, 'http://127.0.0.1:5274']) {
  const page = await fetch(base, { headers: { Origin: base } });
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.doesNotMatch(page.headers.get('content-security-policy'), /unsafe-eval/);
  assert.match(page.headers.get('cache-control'), /no-store/);
  for (const method of ['GET', 'OPTIONS']) {
    const foreign = await fetch(base, { method, headers: { Origin: 'https://example.invalid' } });
    assert.equal(foreign.status, 403);
    assert.equal(foreign.headers.get('access-control-allow-origin'), null);
  }
}
assert.equal((await fetch(catalog + '/catalog.json', { method: 'POST' })).status, 405);
assert.equal((await fetch(catalog + '/rest/v1/businesses')).status, 404);
// Variações do caminho e IP encaminhado devem consumir a mesma janela.
for (let i = 0; i < 31; i++) {
  const result = await fetch(catalog + '/%6dedia?invalid=' + i, {
    method: 'DELETE', headers: { 'X-Forwarded-For': '192.0.2.' + i },
  });
  assert.equal(result.status, i === 30 ? 429 : 405);
  if (i === 30) assert.equal(result.headers.get('retry-after'), '60');
}
assert.equal((await fetch(catalog + '/catalog.json')).status, 200);
console.log('OK origens, CSP, métodos, isolamento de rotas, 429 e Retry-After');
