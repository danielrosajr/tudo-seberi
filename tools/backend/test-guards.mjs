import { execFileSync } from 'node:child_process';
import { strict as assert } from 'node:assert';
import { localGate } from './http.mjs';
import { renderModule } from './compile.mjs';
import { readFileSync, readdirSync } from 'node:fs';
const gate = localGate(5274, true);
const res = {
  setHeader() {},
  writeHead(n) {
    this.status = n;
  },
  end() {},
};
const req = { headers: { host: '127.0.0.1:5274' }, method: 'GET', url: '/version' };
assert.equal(gate({ ...req, headers: { host: 'example.invalid' } }, res), false);
assert.equal(gate({ ...req, headers: { ...req.headers, origin: 'https://example.invalid' } }, res), false);
for (let i = 0; i < 180; i++) assert.ok(gate(req, res));
assert.equal(gate(req, res), false);
assert.equal(res.status, 429);
for (const file of readdirSync('admin').filter((x) => x.endsWith('.js'))) {
  const source = readFileSync('admin/' + file, 'utf8');
  const output = renderModule('/' + file, source);
  assert.doesNotMatch(String(output), /\btemplate:|\beval\(|new Function\(/);
}
for (const [cmd, args] of [
  ['bash', ['isolated.sh']],
  ['bash', ['homolog.sh', 'reset']],
  ['bash', ['backup.sh']],
]) {
  // Ambiente sem Docker e sem ferramentas externas, mesmo se a proteção regredir.
  assert.throws(
    () =>
      execFileSync('/bin/' + cmd, args, {
        env: { NODE_ENV: 'production', PATH: '/nonexistent' },
        stdio: 'pipe',
      }),
    { status: 2 },
  );
}
assert.throws(
  () =>
    execFileSync(process.execPath, ['import.mjs', 'inexistente', '--apply-local'], {
      env: { SEBERI_ENV: 'production' },
      stdio: 'pipe',
    }),
  { status: 1 },
);
console.log('OK origens, limitação, pré-compilação e bloqueios de ambiente');

const { routes } = await import('./admin/routes.js');
const { lessons } = await import('./admin/lessons.js');
const { searchHelp } = await import('./admin/guide.js');
assert.deepEqual(Object.keys(lessons).sort(), [...Object.keys(routes),'login','mfa'].sort());
for (const [key,[title,summary,steps]] of Object.entries(lessons)) {
  assert.ok(title && summary && steps.length >= 3, key);
  for (const step of steps) assert.ok(step.length === 4 && step.every(Boolean), key);
  assert.deepEqual(searchHelp('',key).tasks,[key]);
}
assert.ok(searchHelp('autorizacao revogada').glossary.length);
assert.ok(searchHelp('inaplicavel','qualidade').glossary.length);
assert.equal(searchHelp('inaplicavel','login').glossary.length,0);
assert.ok(searchHelp('confirmar duplicidade').tasks.includes('conflitos'));
console.log('OK roteiros administrativos, termos e busca sem acentos');

// Mesmo um pedido forjado com aparência de confirmação não habilita o gerador na operação.
const { canGenerate, panelPort } = await import('./environment.mjs');
if (panelPort === 5174) {
  assert.equal(canGenerate,false);
  const { distribution } = await import('./editorial/service.mjs');
  const request = { method:'POST', headers:{
    origin:'http://127.0.0.1:5174', 'content-type':'application/json', authorization:'Bearer synthetic',
  }};
  await distribution(request,{ writeHead(status){ assert.equal(status,403); return this; }, end(){} });
  console.log('OK geração recusada na operação antes de ler qualquer ficha');
}
