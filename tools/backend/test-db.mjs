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
  db.exec(`reset role; set role ${id ? 'authenticated' : 'anon'}; set request.jwt.claim.sub='${id || ''}'`);
const record = { id: 'test-a', nome: 'Exemplo', municipio: 'Teste', uf: 'RS', match_key: 'RS|teste|exemplo' };
const stage = async (records) =>
  (await db.query('select public.stage_candidates($1::jsonb) result', [JSON.stringify(records)])).rows[0]
    .result;
try {
  await db.exec(`
 create role anon nologin;
 create role authenticated nologin;
 create schema auth;
 create table auth.users(id uuid primary key);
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
 insert into review.roles(user_id,role_name) values ('${admin}','admin'),('${reviewer}','reviewer');
 insert into review.profiles values ('${admin}','A'),('${member}','B');
 insert into directory.cities(nome,uf) values ('Teste','RS');
 insert into directory.categories(nome) values ('Geral');
 insert into directory.listings(id,city_id,category_id,nome,publicar,verificacao)
 select v.id,c.id,k.id,'Exemplo',v.p,v.s from directory.cities c cross join directory.categories k
 cross join (values ('ok',true,'verificado'),('draft',false,'pendente'),('hidden',false,'verificado'),('denied',false,'rejeitado')) v(id,p,s);
 insert into directory.offers values ('ok','produto','Exemplo'),('draft','servico','Interno');
 `);
  for (const id of [null, member, reviewer, admin]) {
    await identity(id);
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
          if (!id && e.code === '42501') return 0;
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
      assert.equal(await one('select count(*) from review.profiles'), 1);
      assert.equal(await one('select count(*) from review.history'), 0);
    }
  }
  console.log('OK visibilidade, escrita e bloqueio de autopromoção');
  assert.equal(await one("select review.valid_cnpj('12345678000195')"), true);
  await assert.rejects(stage([{ ...record, cnpj: '12345678000190' }]));
  await assert.rejects(stage([record, { ...record, id: 'b', uf: '?' }]));
  assert.equal(await one('select count(*) from review.batches'), 0);
  assert.equal((await stage([record])).added, 1);
  assert.equal((await stage([record])).repeated, true);
  assert.equal((await stage([{ ...record, nome: 'Alterado' }])).conflicts, 1);
  assert.equal((await stage([record, { ...record, id: 'test-b' }])).conflicts, 1);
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
  await identity(reviewer);
  assert.equal(await one('select count(*) from review.candidates'), 2);
  assert.equal(
    await one(
      "with t as (update review.candidates set state='rejeitado' returning *) select count(*) from t",
    ),
    0,
  );
  await identity(member);
  assert.equal(await one('select count(*) from review.candidates'), 0);
  assert.equal(await one('select count(*) from review.duplicates'), 0);
  assert.equal(await one('select count(*) from review.batches'), 0);
  assert.equal(await one('select count(*) from public.businesses'), 2);
  await identity(null);
  await denied('select * from review.history');
  assert.equal(await one('select count(*) from public.businesses'), 2);
  console.log('OK transação, idempotência, conflitos, revisão, auditoria e publicação explícita');
} finally {
  await db.close();
}
