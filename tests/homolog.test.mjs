import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function environment(testDir, project) {
  const env = { ...process.env, SEBERI_TEST: testDir, TEST_PROJECT: project };
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
    import {panelPort,apiPort,canGenerate,markEnvironment} from './tools/backend/environment.mjs';
    console.log(JSON.stringify([panelPort,apiPort,canGenerate,markEnvironment('/','<body>').includes('DADOS FICTÍCIOS')]));
  `,
      ],
      { env, stdio: 'pipe' },
    ),
  );
}
test('homologação, integração e operação não compartilham as portas', () => {
  assert.deepEqual(environment('', ''), [5174, 54321, false, false]);
  assert.deepEqual(environment('/tmp/isolado', 'seberi-test-isolado'), [5274, 55321, false, false]);
  assert.deepEqual(environment(process.cwd()+'/private/homolog', 'seberi-homolog'), [5374, 56321, true, true]);
  assert.deepEqual(environment(process.cwd()+'/private/editorial', 'seberi-editorial'), [5574, 57321, true, true]);
  assert.throws(() => environment('/tmp/ensaio', 'seberi-homolog'));
  assert.throws(() => environment(process.cwd()+'/private/editorial', 'seberi-homolog'));
  assert.throws(() => environment('', 'seberi-homolog'));
});
test('não aceitar projeto fornecido à parada ou ao reset', () => {
  for (const command of ['stop', 'reset']) {
    assert.throws(
      () =>
        execFileSync('bash', ['tools/backend/homolog.sh', command, '--project-id', 'outro'], {
          stdio: 'pipe',
        }),
      { status: 2 },
    );
  }
});
