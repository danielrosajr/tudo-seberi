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
assert.equal((await api.rpc('registry_stats')).data.Candidatos, 2002);
if (process.env.TEST_BROWSER) {
  const state = (await api.rpc('editorial_read')).data;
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
