import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const url = 'http://127.0.0.1:54321';
const id = 'fixture-' + randomUUID();
const run = (cmd, args, input) => execFileSync(cmd, args, {
  encoding: 'utf8', input, stdio: ['pipe','pipe','pipe']
}).trim();
const sql = input => run('docker', ['--host','unix:///var/run/docker.sock','exec','-i',
  'supabase_db_tudo-seberi','psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'], input);
const client = key => createClient(url, key, {
  auth: {persistSession:false, autoRefreshToken:false, detectSessionInUrl:false},
  global: {fetch: (target, opts) => fetch(target, {...opts, redirect:'error'})}
});

function ok({data,error}) {
  if (error) throw Error('Falha no SDK ' + (error.code || error.status));
  return data;
}
async function test() {
  const rest = JSON.parse(run('docker',['--host','unix:///var/run/docker.sock','inspect',
    '--format','{{json .Config.Env}}','supabase_rest_tudo-seberi']));
  assert.ok(rest.includes('PGRST_DB_SCHEMAS=public'),'Esquemas inesperados no PostgREST');
  const env = parseEnv(run('supabase',['status','-o','env']));
  assert.equal(env.API_URL,url);
  const key = env.PUBLISHABLE_KEY;
  process.env.SUPABASE_URL=url;
  process.env.SUPABASE_PUBLISHABLE_KEY=key;
  run(process.execPath,['check-local.mjs']);
  const provision = client(env.SECRET_KEY || env.SERVICE_ROLE_KEY);
  const guest = client(key);
  const users = [];
  for (const role of ['member','reviewer','admin']) {
    const email = role + '-' + id + '@example.com';
    const password = randomUUID() + 'Aa1!';
    const {user} = ok(await provision.auth.admin.createUser({email,password,email_confirm:true}));
    assert.match(user.id,/^[a-f0-9-]{36}$/);
    if (role !== 'member') {
      assert.equal(sql(`insert into review.roles(user_id,role_name)
        select id,'${role}' from auth.users where id='${user.id}' and email_confirmed_at is not null
        returning role_name`),role);
    }
    const api = client(key);
    const login = ok(await api.auth.signInWithPassword({email,password}));
    assert.equal(login.user.id,user.id);
    users.push({api,uid:user.id});
  }
  console.log('OK Auth e atribuição pelo proprietário');
  const [member,reviewer,admin] = users;
  ok(await member.api.auth.updateUser({data:{role:'admin'}}));
  ok(await member.api.auth.refreshSession());
  const sessions = [guest,...users.map(u=>u.api)];
  const record = {id,nome:id,municipio:'Fictício',uf:'RS',match_key:id,interno:'restrito'};
  const stage = api => api.rpc('stage_candidates',{records:[record]});
  const decide = api => api.rpc('decide_candidate',{candidate_id:id,decision:'aprovado'});
  const denied = async request => {
    const {error} = await request;
    assert.ok(['42501','PGRST202','PGRST205'].includes(error?.code),error?.code);
  };
  const direct = path => fetch(url+'/rest/v1/'+path,{redirect:'error'});
  assert.equal((await direct('rpc/review_queue')).status,401);
  assert.equal((await direct('roles')).status,404);
  assert.equal(sql(`select count(*) from pg_class where relnamespace in
    ('directory'::regnamespace,'review'::regnamespace) and relkind='r' and relrowsecurity`),'10');
  assert.equal(sql(`select reloptions @> array['security_invoker=true','security_barrier=true']
    from pg_class where oid='public.businesses'::regclass`),'t');
  assert.equal(sql(`select string_agg(proname,',' order by proname) from pg_proc
    where pronamespace in ('review'::regnamespace,'public'::regnamespace) and prosecdef`),'audit,has_access');
  assert.equal(sql(`select count(*) from pg_proc where pronamespace in
    ('review'::regnamespace,'public'::regnamespace) and proconfig @> array['search_path=""']`),'6');
  for (const role of ['anon','authenticated']) {
    assert.equal(sql(`select has_table_privilege('${role}','public.businesses','SELECT')
      and not has_table_privilege('${role}','public.businesses','INSERT,UPDATE,DELETE')
      and not has_table_privilege('${role}','review.roles','SELECT,INSERT,UPDATE,DELETE')
      and not has_function_privilege('${role}','review.audit()','EXECUTE')`),'t');
  }
  for (const api of sessions) {
    for (const schema of ['directory','review','auth']) {
      const {error} = await api.schema(schema).from('roles').select();
      assert.equal(error?.code,'PGRST106');
    }
    await denied(api.from('roles').insert({user_id:member.uid,role_name:'admin'}));
    assert.equal((await api.from('businesses').update({nome:id}).eq('id',id)).error?.code,'55000');
    if (api !== admin.api) {
      await denied(stage(api));
      await denied(decide(api));
      if (api !== reviewer.api) await denied(api.rpc('review_queue'));
    }
  }
  console.log('OK API direta, esquemas privados, escrita, RPCs e autopromoção');
  assert.equal(ok(await stage(admin.api)).added,1);
  assert.equal(ok(await stage(admin.api)).repeated,true);
  const queue = ok(await reviewer.api.rpc('review_queue',{after_id:id.slice(0,-1)}));
  const row = queue.find(r=>r.id===id);
  assert.ok(row && !('payload' in row) && !JSON.stringify(row).includes('restrito'));
  await denied(decide(reviewer.api));
  ok(await decide(admin.api));
  assert.equal(sql(`select count(*) from review.history where entity='review.candidates'
    and actor='${admin.uid}' and after_row->>'source_id'='${id}'
    and before_row->>'state'='pendente' and after_row->>'state'='aprovado'`),'1');
  const read = async api => ok(await api.from('businesses').select().eq('id',id));
  assert.deepEqual(await read(guest),[]);
  console.log('OK repetição do lote, fila, auditoria e aprovação privada');
  sql(`begin;
    insert into directory.cities(nome,uf) values ('${id}','RS');
    insert into directory.categories(nome) values ('${id}');
    insert into directory.listings(id,nome,city_id,category_id,verificacao)
      select '${id}','${id}',c.id,k.id,'verificado' from directory.cities c,directory.categories k
      where c.nome='${id}' and k.nome='${id}';
    update review.candidates set listing_id='${id}' where source_id='${id}';
    commit;`);
  const hidden = await direct('businesses?id=eq.'+id);
  assert.equal(hidden.status,200);
  assert.deepEqual(await hidden.json(),[]);
  for (const api of sessions) assert.deepEqual(await read(api),[]);
  assert.equal(sql(`set role authenticated; set request.jwt.claim.sub='${member.uid}';
    select count(*) from directory.listings where id='${id}';
    select count(*) from review.history;
    select count(*) from review.candidates;`),'0\n0\n0');
  try {
    sql(`update directory.listings set publicar=true where id='${id}'`);
    for (const api of sessions) {
      const rows = await read(api);
      assert.equal(rows.length,1);
      assert.equal(rows[0].publicar,true);
      assert.ok(!JSON.stringify(rows).includes('restrito'));
    }
  } finally {
    sql(`update directory.listings set publicar=false where id='${id}'`);
  }
  for (const {api} of users) assert.equal((await api.auth.signOut()).error,null);
  console.log('OK RLS, view, publicação separada e encerramento das sessões');
}
test().catch(error => {
  console.error('Falha na integração local',error.code,error.stack?.split('\n').find(s=>s.includes('test-local.mjs')));
  process.exitCode=1;
});
