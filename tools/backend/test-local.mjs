import { assertLocal } from './environment.mjs';
assertLocal();
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

assert.match(process.env.TEST_PROJECT || '', /^seberi-test-[a-z0-9]+$/);
const url = 'http://127.0.0.1:55321';
const id = 'fixture-' + randomUUID();
const run = (cmd, args, input) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
const sql = (input) =>
  run(
    'docker',
    [
      '--host',
      'unix:///var/run/docker.sock',
      'exec',
      '-i',
      'supabase_db_' + process.env.TEST_PROJECT,
      'psql',
      '-XqAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'postgres',
    ],
    input,
  );
const client = (key) =>
  createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (target, opts) => fetch(target, { ...opts, redirect: 'error' }) },
  });

function ok({ data, error }) {
  if (error) throw Error('Falha no SDK ' + (error.code || error.status) + ' ' + error.message);
  return data;
}
async function test() {
  const rest = JSON.parse(
    run('docker', [
      '--host',
      'unix:///var/run/docker.sock',
      'inspect',
      '--format',
      '{{json .Config.Env}}',
      'supabase_rest_' + process.env.TEST_PROJECT,
    ]),
  );
  assert.ok(rest.includes('PGRST_DB_SCHEMAS=public'), 'Esquemas inesperados no PostgREST');
  const env = parseEnv(run('supabase', ['--workdir', process.env.SEBERI_TEST, 'status', '-o', 'env']));
  assert.equal(env.API_URL, url);
  const key = env.PUBLISHABLE_KEY;
  process.env.SUPABASE_URL = url;
  process.env.SUPABASE_PUBLISHABLE_KEY = key;
  run(process.execPath, ['check-local.mjs']);
  const provision = client(env.SECRET_KEY || env.SERVICE_ROLE_KEY);
  const guest = client(key);
  const settings = await (
    await fetch(url + '/auth/v1/settings', { headers: { apikey: key }, redirect: 'error' })
  ).json();
  assert.equal(settings.disable_signup, true);
  const users = [];
  for (const role of ['member', 'reviewer', 'admin']) {
    const email = role + '-' + id + '@example.com';
    const password = randomUUID() + 'Aa1!';
    const { user } = ok(await provision.auth.admin.createUser({ email, password, email_confirm: true }));
    assert.match(user.id, /^[a-f0-9-]{36}$/);
    if (role !== 'member') {
      assert.equal(
        sql(`insert into review.roles(user_id,role_name)
        select id,'${role}' from auth.users where id='${user.id}' and email_confirmed_at is not null
        returning role_name`),
        role,
      );
    }
    const api = client(key);
    const login = ok(await api.auth.signInWithPassword({ email, password }));
    assert.equal(login.user.id, user.id);
    users.push({ api, uid: user.id, email, password });
  }
  console.log('OK Auth e atribuição pelo proprietário');
  const [member, reviewer, admin] = users;
  const call = (operation, entry) => admin.api.rpc('panel_write', { operation, entry });
  const write = async (operation, entry) => ok(await call(operation, entry));
  const readList = async (section, filters = {}) =>
    ok(await admin.api.rpc('panel_list', { section, filters }));
  if(process.env.TEST_ASSISTANT_ONLY==='1') {
    assert.notEqual(process.env.TEST_RECOVERY,'1');
    await write('categoria',{nome:'Panificação de ensaio'});
    return (await import('./test-assistant.mjs')).exercise({admin,ok,readList,sql});
  }
  ok(await member.api.auth.updateUser({ data: { role: 'admin' } }));
  ok(await member.api.auth.refreshSession());
  const sessions = [guest, ...users.map((u) => u.api)];
  const record = { id, nome: id, municipio: 'Fictício', uf: 'RS', match_key: id };
  const stage = (api) => api.rpc('stage_candidates', { records: [record] });
  const decide = (api) => api.rpc('decide_candidate', { candidate_id: id, decision: 'aprovado' });
  const denied = async (request) => {
    const { error } = await request;
    assert.ok(['42501', 'PGRST202', 'PGRST205'].includes(error?.code), error?.code);
  };
  const direct = (path) => fetch(url + '/rest/v1/' + path, { redirect: 'error' });
  assert.equal((await direct('rpc/review_queue')).status, 401);
  assert.equal((await direct('roles')).status, 404);
  assert.equal(
    sql(`select count(*) from pg_class where relnamespace in
    ('directory'::regnamespace,'review'::regnamespace) and relkind='r' and relrowsecurity`),
    '18',
  );
  assert.equal(
    sql(`select reloptions @> array['security_invoker=true','security_barrier=true']
    from pg_class where oid='public.businesses'::regclass`),
    't',
  );
  assert.equal(
    sql(`select count(*) from pg_proc where pronamespace in
    ('review'::regnamespace,'public'::regnamespace) and prosecdef and not
    coalesce(proconfig @> array['search_path=""'],false)`),
    '0',
  );
  for (const [i, user] of users.entries())
    assert.equal(ok(await user.api.rpc('my_role')), ['member', 'reviewer', 'admin'][i]);
  if (process.env.TEST_BROWSER) await (await import('./test-browser.mjs')).browserTests(users);
  for (const role of ['anon', 'authenticated']) {
    assert.equal(
      sql(`select has_table_privilege('${role}','public.businesses','SELECT')
      and not has_table_privilege('${role}','public.businesses','INSERT,UPDATE,DELETE')
      and not has_table_privilege('${role}','review.roles','SELECT,INSERT,UPDATE,DELETE')
      and not has_function_privilege('${role}','review.audit()','EXECUTE')`),
      't',
    );
  }
  for (const api of sessions) {
    for (const schema of ['directory', 'review', 'auth']) {
      const { error } = await api.schema(schema).from('roles').select();
      assert.equal(error?.code, 'PGRST106');
    }
    await denied(api.from('roles').insert({ user_id: member.uid, role_name: 'admin' }));
    assert.equal((await api.from('businesses').update({ nome: id }).eq('id', id)).error?.code, '55000');
    if (api !== admin.api) {
      await denied(api.rpc('panel_stats'));
      await denied(api.rpc('editorial_read'));
      await denied(api.rpc("assistant_read",{person:admin.uid}));
      await denied(api.rpc("assistant_write",{person:admin.uid,seen:"0",changes:{},contract:"cadastro-1"}));
      await denied(api.rpc('editorial_history', {target:'fixture'}));
      await denied(api.rpc('panel_list', { section: 'historico' }));
      await denied(api.rpc('panel_write', { operation: 'categoria', entry: { nome: id } }));
      await denied(stage(api));
      await denied(decide(api));
      if (api !== reviewer.api) await denied(api.rpc('review_queue'));
    }
  }
  console.log('OK API direta, esquemas privados, escrita, RPCs e autopromoção');
  assert.equal(ok(await stage(admin.api)).added, 1);
  assert.equal(ok(await stage(admin.api)).repeated, true);
  await denied(reviewer.api.rpc('panel_list', { section: 'fila', filters: { q: id } }));
  const queue = ok(await reviewer.api.rpc('panel_list', { section: 'fila' }));
  const row = queue.rows[0];
  assert.ok(
    row &&
      !('payload' in row) &&
      !('origem' in row) &&
      !('cnpj' in row) &&
      !JSON.stringify(row).includes('restrito'),
  );
  assert.ok(ok(await reviewer.api.rpc('review_queue')).length);
  const second = { ...record, id: id + '-2' };
  assert.equal(ok(await admin.api.rpc('stage_candidates', { records: [second] })).conflicts, 1);
  assert.ok((await decide(admin.api)).error);
  const conflict = (await readList('conflitos', { q: id })).rows[0];
  const args = { pair: conflict.id, choice: 'distintos', reason: 'Teste sintético' };
  const preview = ok(await admin.api.rpc('resolve_pair', args));
  ok(await admin.api.rpc('resolve_pair', { ...args, confirmation: preview.token }));
  const reject = { candidate_id: second.id, decision: 'rejeitado' };
  assert.ok((await admin.api.rpc('decide_candidate', reject)).error);
  ok(await admin.api.rpc('decide_candidate', { ...reject, justification: 'Teste sintético' }));
  await denied(decide(reviewer.api));
  ok(await decide(admin.api));
  assert.equal(
    sql(`select count(*) from review.history where entity='review.candidates'
    and actor='${admin.uid}' and after_row->>'source_id'='${id}'
    and before_row->>'state'='pendente' and after_row->>'state'='aprovado'`),
    '1',
  );
  assert.equal((await readList('fila', { q: id, situacao: 'aprovado' })).rows[0].ficha, null);
  const categoria = await write('categoria', { nome: id });
  const form = { nome: id, categoria, municipio: 'Cidade fictícia', uf: 'RS', origem: id };
  assert.ok((await call('salvar', { ...form, cnpj: 'restrito' })).error);
  const ficha = await write('salvar', form);
  delete form.origem;
  await write('salvar', { ...form, id: ficha, nome: id + ' editado' });
  assert.equal((await readList('fichas', { id: ficha })).rows[0].nome, id + ' editado');
  const read = async (api) => ok(await api.from('businesses').select().eq('id', ficha));
  assert.deepEqual(await (await direct('businesses?id=eq.' + ficha)).json(), []);
  for (const api of sessions) assert.deepEqual(await read(api), []);
  assert.equal(
    sql(`set role authenticated; set request.jwt.claim.sub='${member.uid}';
   select count(*) from directory.listings where id='${ficha}';
   select has_table_privilege('review.candidates','select') or has_any_column_privilege('review.candidates','update');`),
    '0\nf',
  );
  assert.ok((await call('publicar', { id: ficha })).error);
  try {
    await write('publicar', { id: ficha, autorizado: true });
    for (const api of sessions) {
      const rows = await read(api);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].publicar, true);
      assert.ok(!JSON.stringify(rows).includes('restrito'));
    }
  } finally {
    await write('despublicar', { id: ficha });
  }
  assert.deepEqual(await read(guest), []);
  await write('arquivar', { id: ficha });
  assert.ok((await call('publicar', { id: ficha, autorizado: true })).error);
  await write('restaurar', { id: ficha });
  assert.ok(ok(await admin.api.rpc('panel_stats')).Candidatos > 0);
  for (const section of ['lotes', 'historico']) assert.ok((await readList(section)).total > 0);
  console.log('OK painel, duplicidades, justificativa, edição, auditoria, publicação e arquivo');
  await (await import('./benchmark.mjs')).benchmark(admin.api, ficha);
  const { sample } = await import('./test-registry.mjs');
  for (const session of sessions) await denied(session.rpc('import_registry', { bundle: sample }));
  for (const session of [guest, member.api, reviewer.api]) await denied(session.rpc('registry_stats'));
  for (const extra of [{ custom: 'unexpected' }, { telefone: 'x' }, { publicar: 'true' }])
    assert.ok((await admin.api.rpc('stage_candidates', { records: [{ ...record, ...extra }] })).error);
  const localImport = () =>
    JSON.parse(
      sql(`set seberi.destination='local-operator'; set request.jwt.claim.sub='${admin.uid}';
    select review.import_registry('${JSON.stringify(sample)}'::jsonb)`),
    );
  assert.equal(localImport().added, 2);
  assert.ok(localImport().repeated);
  assert.equal(ok(await admin.api.rpc('registry_stats')).Candidatos, 2);
  assert.equal(
    ok(await reviewer.api.rpc('panel_list', { section: 'fila', filters: { base: 'real' } })).total,
    0,
  );
  assert.equal((await readList('fila', { base: 'real', q: 'Sociedade' })).total, 1);
  assert.deepEqual(ok(await guest.from('businesses').select()), []);
  console.log('OK carga privada isolada, leitura restrita e catálogo vazio');
  if (process.env.TEST_BROWSER) await (await import('./test-browser.mjs')).assistedBrowser(admin);
  await (
    await import('./test-work.mjs')
  ).testWork({ admin, member, reviewer, guest, ok, sql, readList, ficha, write, denied });
  const editorialName = 'Padaria de ensaio';
  const editorialCategory = await write('categoria', { nome:'Panificação de ensaio' });
  const listing = await write('salvar', { nome:editorialName, categoria:editorialCategory, municipio:'Teste', uf:'RS', descricao:'Massa de teste' });
  const card = ok(await admin.api.rpc('editorial_read')).cards.find(r => r.id === listing);
  const edit = () => admin.api.rpc('editorial_decide', {
    target:listing, seen:card.revision, prior:0, request_id:randomUUID(), version_name:'editorial-1',
    operation:'rascunho', payload:{ fields:['nome','municipio','uf','categoria'],checks:[],owner:'' },
  });
  const races = await Promise.all([edit(), edit()]);
  assert.equal(races.filter(r => !r.error).length, 1);
  assert.equal(races.find(r => r.error).error.code,'TS606');
  if (process.env.TEST_BROWSER)
    await (await import('./editorial/test-browser.mjs')).editorialBrowser(admin,editorialName);
  const audit = ok(await admin.api.rpc('editorial_history',{target:listing}));
  assert.equal(audit[0].action,process.env.TEST_BROWSER ? 'revogar' : 'rascunho');
  assert.ok(audit.every(e => e.actor === admin.uid));
  console.log('OK concorrência e auditoria editorial');
  await (await import('./test-intelligence.mjs')).exercise({ sql, admin, ok, guest });
  if(process.env.TEST_BROWSER) await (await import('./test-assistant.mjs')).exercise({admin,ok,readList,sql});
  const mfa = await (await import('./test-mfa.mjs')).exerciseMfa({ sql, client, key, ok, provision, denied });
  const oldSession = ok(await admin.api.auth.getSession()).session;
  for (const { api } of users) assert.equal((await api.auth.signOut()).error, null);
  assert.ok((await client(key).auth.refreshSession({ refresh_token: oldSession.refresh_token })).error);
  if (process.env.TEST_RECOVERY === '1')
    (await import('node:fs')).writeFileSync(3, JSON.stringify({ email: admin.email, password: admin.password, mfa }));
  console.log('OK renovação recusada após logout');
  console.log('OK RLS, view, publicação separada e encerramento das sessões');
}
test().catch((error) => {
  console.error(
    'Falha na integração local',
    error.code,
    error.name,
    error.stack
      ?.split('\n')
      .find(
        (s) =>
          s.includes('test-assistant.mjs') ||
          s.includes('test-mfa.mjs') ||
          s.includes('test-intelligence.mjs') ||
          s.includes('test-work.mjs') ||
          s.includes('test-browser.mjs') ||
          s.includes('test-local.mjs'),
      ),
  );
  process.exitCode = 1;
});
