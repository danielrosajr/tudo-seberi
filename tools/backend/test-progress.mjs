import assert from 'node:assert/strict';
export async function testProgress(db,identity,admin,member,reviewer){
 const one=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 await db.exec("reset role");
 const a=await one("select ticket from review.candidates where source_id='merge-1'");
 const b=await one("select ticket from review.candidates where source_id='merge-2'");
 const progress=(target=null,n=null,ref=null)=>one('select public.assistant_progress($1,$2,$3)',[target,n,ref]);
 await identity(admin);
 const [first]=await progress(a,6);
 assert.equal(first.step,6);
 assert.equal(first.authorized,false);
 await assert.rejects(progress(a,11));
 const ref={seen:first.touched,reference:'https://share.google/abc',location:'Centro'};
 await assert.rejects(progress(a,null,{...ref,reference:'https://share.google.example.org/test'}));
 await progress(a,null,ref);
 await assert.rejects(progress(a,null,ref),{code:'40001'});
 const [visit]=await progress(b,2);
 assert.ok(!visit.identity_done);
 assert.ok((await progress(b,2,{seen:visit.touched,reviewed:visit.review_token}))[0].identity_done);
 await db.exec("reset role; update review.candidates set alias_version=alias_version+1 where source_id='merge-2'");
 await identity(admin);
 assert.ok(!(await progress(b))[0].identity_done);
 assert.equal((await progress()).length,2);
 assert.equal((await progress(a))[0].reference,ref.reference);
 await identity(reviewer);
 await assert.rejects(progress(),{code:'42501'});
 await db.exec(`reset role; insert into review.roles(user_id,role_name) values ('${member}','admin') on conflict(user_id) do update set role_name='admin'`);
 await identity(member);
 assert.deepEqual(await progress(),[]);
 assert.equal((await progress(a))[0].step,1);
 await identity(admin);
 assert.equal((await progress(a))[0].step,6);
 await db.exec(`reset role;
 insert into review.candidates(source_id,batch_id,payload,match_key,state)
 select 'check-profile',batch_id,payload,'check-profile','aprovado'
 from review.candidates where ticket='${a}'`);
 const target=await one("select ticket from review.candidates where source_id='check-profile'");
 const seen=await one("select xmin::text from review.candidates where source_id='check-profile'");
 const entry={origem:'check-profile',nome:'Marca 1',municipio:'Teste',uf:'RS',
  categoria:await one("select id from directory.categories where nome='Geral' limit 1")};
 const create=(confirmation=null)=>one('select public.assistant_profile($1,$2,$3,$4)',[target,seen,entry,confirmation]);
 await identity(admin);
 const preview=await create();
 assert.ok(preview.matches.some(m=>m.id==='merge-1'));
 await db.exec("reset role; update directory.listings set endereco='Rua de teste' where id='merge-1'");
 await identity(admin);
 await assert.rejects(create(preview.token),{code:'40001'});
 const updated=await create();
 const saved=await create(updated.token);
 assert.ok(saved.id);
 await assert.rejects(create(updated.token),{code:'40001'});
 await db.exec(`reset role; delete from auth.sessions where user_id='${admin}'`);
 await identity(admin);
 await assert.rejects(progress(a,5),{code:'42501'});
 await assert.rejects(create(),{code:'42501'});
 console.log('OK perfis anteriores, prévia alterada, repetição e sessão revogada');
 console.log('OK progresso privado, retomada, duas unidades, referência e isolamento entre contas');
}
