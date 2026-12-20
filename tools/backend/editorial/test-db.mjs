import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function testEditorial(db, identity, admin, reviewer, member) {
  const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
  for (const user of [null, member, reviewer]) {
    await identity(user);
    await assert.rejects(one('select public.editorial_read()'), { code:'42501' });
    await assert.rejects(one("select public.editorial_history('draft')"), { code:'42501' });
    await assert.rejects(one('select count(*) from review.editorial_events'), { code:'42501' });
    await assert.rejects(one("select public.editorial_decide('draft','aprovar','',0,gen_random_uuid(),'{}')"), { code:'42501' });
  }
  await db.exec("reset role; update directory.listings set publicar=false,descricao='Ensaio' where id='draft'");
  await identity(admin);
  const read = async () => (await one('select public.editorial_read()')).cards.find(r => r.id === 'draft');
  const r = await read();
  const form = {
    fields:['nome','municipio','uf','categoria'], checks:['cadastro','duplicidade','ofertas','perfil','imagens','publico'],
    owner:'Equipe fictícia', date:'2024-01-01', method:'Documento', evidence:'Ensaio', contacts:false,
    rights:false, index:false, expires:'',
  };
  const decide = (operation, prior, payload = form, request = randomUUID(), version = 'editorial-1', seen = r.revision) =>
    one("select public.editorial_decide('draft',$1,$2,$3,$4,$5,'Teste protegido',$6)", [operation,seen,prior,request,JSON.stringify(payload),version]);
  await assert.rejects(decide('autorizar',0,form,randomUUID(),'antiga'), { code:'TS602' });
  await assert.rejects(decide('aprovar',0), { code:'TS606' });
  for (const patch of [{ evidence:'' },{ expires:'2024-01-02' },{ rights:true },{ checks:[] },
    { fields:[...form.fields,'telefone'] },{ fields:[...form.fields,'cnpj'] }])
    await assert.rejects(decide('autorizar',0,{ ...form, ...patch }), { code:'22023' });
  const key = randomUUID();
  const draft = await decide('rascunho',0,form,key);
  assert.equal(await decide('rascunho',0,form,key),draft);
  const consent = await decide('autorizar',draft);
  await assert.rejects(decide('aprovar',draft), { code:'TS606' });
  await assert.rejects(decide('aprovar',consent,{ ...form,index:true }), { code:'TS606' });
  const approval = await decide('aprovar',consent);
  assert.equal((await read()).event.action,'aprovar');
  assert.equal(await one("select count(*) from public.businesses where id='draft'"),0);
  await db.exec("reset role; update directory.listings set descricao=null where id='draft'");
  await identity(admin);
  await assert.rejects(decide('revogar',approval,{}), { code:'TS606' });
  await decide('revogar',approval,{},randomUUID(),'editorial-1',(await read()).revision);
  const history = await one("select public.editorial_history('draft')");
  assert.equal(history.length,4);
  assert.equal(history[0].action,'revogar');
  assert.ok(history.every(event => event.actor === admin));
  await db.exec('reset role');
  console.log('OK editorial, autorização explícita, histórico, idempotência, conflito e revogação');
}
