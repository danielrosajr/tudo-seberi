import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnose } from '../src/errors.js';
test('Suporte usa somente campos permitidos e separa sessão, permissão e incerteza', () => {
  const secret = 'DADO_PRIVADO_DE_TESTE';
  const issue = diagnose(
    { code: '42501', message: secret, headers: { authorization: secret } },
    403,
    secret,
    true,
    secret,
  );
  assert.equal(issue.report.codigo, 'TS-AUTH-002');
  assert.ok(!JSON.stringify(issue).includes(secret));
  for (const [code, status, key] of [
    ['PGRST301', 401, 'AUTH-001'],
    ['TS601', 400, 'BATCH-001'],
    ['TS602', 409, 'VERSION-001'],
    ['23514', 400, 'FORM-001'],
    ['40001', 409, 'EDIT-001'],
    ['TS604', 400, 'MEDIA-001'],
  ])
    assert.equal(diagnose({ code }, status).report.codigo, 'TS-' + key);
  assert.match(diagnose({}, 0, 'panel_write', true).message, /incerto/);
});
