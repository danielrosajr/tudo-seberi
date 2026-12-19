import { fileURLToPath } from 'node:url';
import { assertLocal } from '../backend/environment.mjs';
import { prepare } from './bundle.mjs';
import { fixtures } from './fixtures.mjs';
import { active, activate, verify, load } from './releases.mjs';
import { check, digest } from './review.mjs';

assertLocal();
process.umask(0o077);
const root = fileURLToPath(new URL('../../private/piloto-73', import.meta.url));
const [command, stage, token, ...choices] = process.argv.slice(2);

async function rebuild(previous) {
  const bundle = await prepare(fixtures(stage), previous, { lab: true });
  if (command === 'voltar') {
    check(previous?.parent && !bundle.manifest.changes.some(item => item.action === 'incluir'));
    const prior = await load(root, previous.parent);
    await verify(root, prior);
    check(prior.lab && digest(prior.files) === digest(bundle.manifest.files));
  }
  return bundle;
}
async function run() {
  const current = await active(root);
  if (command === 'verificar') {
    check(current?.lab);
    await verify(root, current);
    console.log('Versão íntegra', digest(current));
    return;
  }
  check(['previa','confirmar','voltar'].includes(command));
  if (command === 'previa' || (command === 'voltar' && !token)) {
    const { manifest, preview, token } = await rebuild(current);
    console.log('ENSAIO FICTÍCIO · confira todos os campos e as retiradas');
    console.log(JSON.stringify(preview, null, 2));
    console.table(manifest.changes);
    console.log('Confirmação', token);
    return;
  }
  const manifest = await activate(root, rebuild, token, choices.length === 1 && choices[0] === 'todos' ? 'todos' : choices);
  console.table(manifest.changes);
  console.log('Ensaio local ativo', digest(manifest));
}
run().catch(error => {
  console.error('TS-PUB-001 · Confira o cenário, a integridade, a prévia e as confirmações antes de repetir.',
    error.code === 'EEXIST' ? 'Verifique se há outro preparo em andamento.' : '');
  process.exitCode = 1;
});
