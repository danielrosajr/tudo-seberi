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
const credentials = JSON.parse(readFileSync(process.argv[2], 'utf8'));
assert.ok(!(await api.auth.signInWithPassword(credentials)).error);
assert.equal((await api.rpc('my_role')).data, 'admin');
assert.equal((await api.rpc('registry_stats')).data.Candidatos, 2002);
await api.auth.signOut();
