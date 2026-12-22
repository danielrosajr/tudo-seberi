import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const db = new PGlite();
const dir = new URL('../../supabase/migrations/', import.meta.url);
const admin = '00000000-0000-4000-8000-000000000001';
const member = '00000000-0000-4000-8000-000000000002';
const reviewer = '00000000-0000-4000-8000-000000000003';
const one = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
const denied = async (sql) => assert.rejects(db.exec(sql), { code: '42501' });
const identity = async (id) =>
  db.exec(
    `reset role; set role ${id ? 'authenticated' : 'anon'}; set request.jwt.claim.sub='${id || ''}';set request.jwt.claims='{"session_id":"${id || ''}","aal":"aal1"}'`,
  );
const record = { id: 'test-a', nome: 'Exemplo', municipio: 'Teste', uf: 'RS', match_key: 'RS|teste|exemplo' };
const stage = async (records) =>
  (await db.query('select public.stage_candidates($1::jsonb) result', [JSON.stringify(records)])).rows[0]
    .result;
try {
  await db.exec(`
 create role anon nologin;
 create role authenticated nologin;
 create schema auth;
 create table auth.users(id uuid primary key,email text,banned_until timestamptz,deleted_at timestamptz,last_sign_in_at timestamptz);
 create table auth.sessions(user_id uuid,id uuid,aal text,factor_id uuid,not_after timestamptz);
 create table auth.mfa_factors(user_id uuid,id uuid,status text,factor_type text);
 insert into auth.users values ('${admin}'),('${member}'),('${reviewer}');
 create function auth.uid() returns uuid language sql stable as
 $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated;
 `);
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, dir), 'utf8'));
    console.log('OK', file);
  }
  await db.exec(`
 insert into auth.sessions(user_id,id,aal) select id,id,'aal1' from auth.users;
 insert into review.roles(user_id,role_name) values ('${admin}','admin'),('${reviewer}','reviewer');
 insert into review.profiles values ('${admin}','A'),('${member}','B');
 insert into directory.cities(nome,uf) values ('Teste','RS');
 insert into directory.categories(nome) values ('Geral');
 insert into directory.listings(id,city_id,category_id,nome,publicar,verificacao)
 select v.id,c.id,k.id,'Exemplo',v.p,v.s from directory.cities c cross join directory.categories k
 cross join (values ('ok',true,'verificado'),('draft',false,'pendente'),('hidden',false,'verificado'),('denied',false,'rejeitado')) v(id,p,s);
 insert into directory.offers values ('ok','produto','Exemplo'),('draft','servico','Interno');
 `);
  await db.exec(`
    insert into review.diagnostics(happened,code,operation,uncertain)
    select now()-interval '8 days','TS-AUTH-001','login',false;
    select review.purge_diagnostics();`);
  assert.equal(await one('select count(*) from review.diagnostics'), 0);
  await db.exec(`
    insert into review.diagnostics(code,operation,uncertain)
    select 'TS-AUTH-001','login',false from generate_series(1,105);
    select review.purge_diagnostics();`);
  assert.equal(await one('select count(*) from review.diagnostics'), 100);
  await db.exec('truncate review.diagnostics');
  for (const id of [null, member, reviewer, admin]) {
    await identity(id);
    await denied('select review.purge_diagnostics()');
    assert.deepEqual((await db.query('select id,produtos from public.businesses')).rows, [
      { id: 'ok', produtos: 'Exemplo' },
    ]);
    await denied(`insert into review.roles values ('${member}','admin')`);
    await denied('delete from review.history');
    assert.equal(await one("select has_table_privilege('public.businesses','DELETE')"), false);
    if (id !== admin) {
      assert.equal(await one('select count(*) from directory.offers'), 1);
      assert.equal(
        await one(
          'with touched as (update directory.listings set publicar=false returning *) select count(*) from touched',
        ).catch((e) => {
          if (e.code === '42501') return 0;
          throw e;
        }),
        0,
      );
      await denied("insert into directory.cities(nome,uf) values ('Outra','RS')");
      await assert.rejects(stage([record]), { code: '42501' });
      await denied("select public.decide_candidate('test-a','aprovado')");
      if (id !== reviewer) await denied('select * from public.review_queue()');
    }
    if (!id) await denied('select * from review.candidates');
    if (id === member) {
      assert.equal(await one('select count(*) from public.my_role()'), 1);
      await denied('select * from review.history');
    }
  }
  console.log('OK visibilidade, escrita e bloqueio de autopromoção');
  await db.exec('reset role');
  assert.equal(await one("select review.valid_cnpj('12345678000195')"), true);
  await identity(admin);
  await assert.rejects(stage([{ ...record, cnpj: '12345678000190' }]));
  await assert.rejects(stage([record, { ...record, id: 'b', uf: '?' }]));
  await denied('select * from review.batches');
  assert.equal((await stage([record])).added, 1);
  assert.equal((await stage([record])).repeated, true);
  assert.equal((await stage([{ ...record, nome: 'Alterado' }])).conflicts, 1);
  assert.equal((await stage([record, { ...record, id: 'test-b' }])).conflicts, 1);
  await db.exec('reset role');
  assert.equal(await one('select count(*) from review.duplicates'), 2);
  assert.equal(await one('select count(*) from review.candidates'), 2);
  assert.equal(await one('select count(*) from public.review_queue() where possible_duplicate'), 2);
  await assert.rejects(db.exec("select public.decide_candidate('test-a','aprovado')"), { code: 'P0001' });
  await db.exec('update review.duplicates set resolved=true');
  await db.exec("select public.decide_candidate('test-a','aprovado')");
  assert.equal(await one('select count(*) from public.review_queue()'), 1);
  assert.equal(
    await one(
      "select count(*) from review.history where entity='review.candidates' and action='UPDATE' and actor=auth.uid()",
    ),
    1,
  );
  assert.equal(await one('select count(*) from public.businesses'), 1);
  await assert.rejects(db.exec("update directory.listings set publicar=true where id='draft'"), {
    code: '23514',
  });
  await db.exec("update directory.listings set verificacao='verificado',publicar=true where id='draft'");
  for (const user of [reviewer, member, admin]) {
    await identity(user);
    for (const table of ['candidates', 'duplicates', 'batches', 'history', 'profiles'])
      await denied('select * from review.' + table);
    await denied("update review.candidates set state='rejeitado'");
    await denied('update directory.listings set publicar=true');
  }
  assert.equal(await one('select count(*) from public.businesses'), 2);
  const exec = (op, entry) =>
    db
      .query('select public.panel_write($1,$2::jsonb) as id', [op, JSON.stringify(entry)])
      .then((r) => r.rows[0].id);
  const category = await exec('categoria', { nome: 'Alimentos' });
  const child = await exec('categoria', { nome: 'Massas', parent_id: category });
  assert.equal((await one("select public.panel_list('categorias')")).total, 3);
  await assert.rejects(exec('categoria', { id: category, nome: 'Alimentos', parent_id: child }));
  const form = { nome: 'Loja teste', categoria: child, municipio: 'Téste', uf: 'RS' };
  for (const fields of [
    { site: 'https://a:b@example.test' },
    { site: 'javascript:alert(1)' },
    { cep: '234' },
    { telefone: '00999998888' },
    { uf: 'XX' },
    { categoria: admin },
    { cnpj: '12345678000195' },
    { descricao: 'x'.repeat(1001) },
  ])
    await assert.rejects(exec('salvar', { ...form, ...fields }));
  const ficha = await exec('salvar', {
    ...form,
    cep: '01234567',
    site: 'https://example.test',
    whatsapp: '5555999998888',
  });
  const offer = await exec('oferta', { listing_id: ficha, kind: 'produto', nome: 'Pamonha' });
  await exec('publicar', { id: ficha, autorizado: true });
  assert.equal(await one("select produtos from public.businesses where id='" + ficha + "'"), 'Pamonha');
  assert.equal(await one("select municipio from public.businesses where id='" + ficha + "'"), 'Teste');
  await assert.rejects(exec('remover', { listing_id: 'ok', id: offer }));
  await exec('remover', { listing_id: ficha, id: offer });
  assert.equal(
    (await stage([{ ...record, id: 'alfanum', nome: 'Fictício', cnpj: '12ABC34501DE35' }])).added,
    1,
  );
  const currentRow = (await one('select public.panel_list(\'fila\',\'{"q":"12.ABC.345/01DE-35"}\')')).rows[0];
  const ticket = currentRow.id;
  await exec('nota', { id: ticket, versao: currentRow.versao, nota: 'Nota privada' });
  const batch = (action, detail, token = null) =>
    db
      .query('select public.review_batch($1::uuid[],$2,$3,$4) as result', [[ticket], action, detail, token])
      .then((r) => r.rows[0].result);
  await assert.rejects(batch('publicar', 'nada'));
  const preview = await batch('classificar', child);
  await assert.rejects(batch('rejeitar', 'Duplicidade', preview.token));
  assert.equal((await batch('classificar', child, preview.token)).total, 1);
  await assert.rejects(batch('classificar', child, preview.token));
  await identity(reviewer);
  await assert.rejects(batch('rejeitar', 'Duplicidade'), { code: '42501' });
  await assert.rejects(exec('oferta', { listing_id: ficha, kind: 'produto', nome: 'Pamonha' }), {
    code: '42501',
  });
  assert.ok(!JSON.stringify(await one("select public.panel_list('fila')")).includes('Nota privada'));
  await identity(admin);
  const reject = await batch('rejeitar', 'Duplicidade');
  assert.equal((await batch('rejeitar', 'Duplicidade', reject.token)).total, 1);
  await db.exec('reset role');
  assert.equal(
    await one(
      "select count(*) from review.history where after_row->>'source_id'='alfanum' and actor=auth.uid()",
    ),
    4,
  );
  await identity(null);
  await denied('select * from review.history');
  assert.equal(await one('select count(*) from public.businesses'), 2);
  await identity(admin);
  await stage([{...record,id:'corrigir',nome:'Unidade fictícia',match_key:'unidade'}]);
  const current=async()=> (await one(`select public.panel_list('fila','{"q":"Unidade fictícia"}')`)).rows[0];
  const first=await current();
  const correct=(cnpj,version=first.versao,contract='cadastro-1')=>db.query(
    'select public.assistant_write($1,$2,$3,$4)',[first.id,version,JSON.stringify({
      cnpj,razao:'Empresa simulada',alias:'Loja de teste',reason:'Revisão fictícia',source:'Documento de teste'
    }),contract]);
  await assert.rejects(correct('123'));
  await assert.rejects(correct('12ABC34501DE35'),{code:'22023'});
  await assert.rejects(correct('',first.versao,'antigo'),{code:'TS602'});
  await correct('11222333000181');
  await assert.rejects(correct(''),{code:'40001'});
  const after=await current();
  assert.equal(after.cnpj,'11222333000181');
  await assert.rejects(correct('',after.versao));
  const read=`select public.assistant_read('${first.id}')`;
  assert.equal((await one(read)).history.length,1);
  assert.equal((await one(read)).original,null);
  await identity(reviewer);
  await denied(read);
  await assert.rejects(correct('',after.versao),{code:'42501'});
  console.log('OK identidade, contrato, CNPJ único, histórico, concorrência e permissão');
  await (await import('./test-registry.mjs')).testRegistry(db, identity, admin, reviewer, member);
  await (await import('./editorial/test-db.mjs')).testEditorial(db, identity, admin, reviewer, member);
  await (await import('./test-merge.mjs')).testMerge(db,identity,admin,reviewer);
  await (await import("./test-progress.mjs")).testProgress(db,identity,admin,member,reviewer);
  console.log('OK transação, idempotência, conflitos, revisão, auditoria e publicação explícita');
} finally {
  await db.close();
}
