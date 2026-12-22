import { execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
assert.match(process.env.TEST_PROJECT, /^seberi-test-[a-z0-9]+$/);
const settings = parseEnv(
  execFileSync('supabase', ['--workdir', process.env.SEBERI_TEST, 'status', '-o', 'env'], {
    encoding: 'utf8',
    stdio: 'pipe',
  }),
);
assert.equal(settings.API_URL, 'http://127.0.0.1:55321');
const api = createClient(settings.API_URL, settings.PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (url, opts) => fetch(url, { ...opts, redirect: 'error' }) },
});
assert.ok((await api.rpc('panel_stats')).error);
const { mfa, ...credentials } = JSON.parse(readFileSync(3, 'utf8'));
assert.ok(!(await api.auth.signInWithPassword(credentials)).error);
assert.equal((await api.rpc('my_role')).data, 'admin');
const stats=await api.rpc('registry_stats');
assert.ok(!stats.error,stats.error?.code);
assert.equal(stats.data.Candidatos, process.env.TEST_BROWSER ? 2006 : 2002);
if (process.env.TEST_BROWSER) {
  const rows=(await api.rpc('panel_list',{section:'fila',filters:{municipio:'Vila Guia'}})).data.rows;
  assert.equal(rows.length,2);
  const guided=rows.find(x=>x.ficha);
  const progress=(await api.rpc("assistant_progress")).data.find(p=>p.id===guided.id);
  assert.equal(progress.step,10);
  assert.ok(progress.visited.includes(6));
  assert.ok(progress.identity_done);
  assert.equal(guided.conflito,false);
  const meta=(await api.rpc('assistant_read',{person:guided.id})).data;
  assert.equal(meta.manual.alias,'Drogaria de ensaio');
  assert.equal(meta.history.length,1);
  const state = (await api.rpc('editorial_read')).data;
  const recovered=state.cards.find(x=>x.id===guided.ficha);
  assert.equal(recovered.event.action,'aprovar');
  // A restauração lógica pode mudar xmin. Nunca validar uma revisão diferente pela posição do roteiro.
  assert.equal(progress.authorized,recovered.revision===recovered.event.revision);
  console.log('OK posição, marca pessoal e revalidação independente da revisão editorial');
  const card = state.cards.find(r=>r.nome==='Padaria de ensaio');
  assert.equal(card.event.action,'revogar');
  const audit = (await api.rpc('editorial_history',{target:card.id})).data;
  assert.deepEqual(audit.slice(0,3).map(e=>e.action),['revogar','aprovar','autorizar']);
}
await api.auth.signOut();
const { totp } = await import('./test-mfa.mjs');
assert.ok(!(await api.auth.signInWithPassword(mfa.credentials)).error);
assert.equal((await api.rpc('my_role')).data, 'challenge');
assert.ok((await api.rpc('panel_stats')).error);
const verified = await api.auth.mfa.challengeAndVerify({ factorId: mfa.factorId, code: totp(mfa.secret) });
assert.ok(!verified.error);
assert.equal((await api.rpc('my_role')).data, 'admin');
assert.ok(!(await api.rpc('panel_stats')).error);
await api.auth.signOut();
console.log('OK novo login AAL2 com fator restaurado');
