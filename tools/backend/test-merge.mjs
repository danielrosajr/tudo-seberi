import assert from 'node:assert/strict';
export async function testMerge(db,identity,admin,reviewer){
 const one=async (sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 await db.exec(`reset role;
 insert into directory.listings(id,city_id,category_id,nome,descricao,telefone)
 select 'merge-'||i,c.id,k.id,'Marca '||i,'Descrição '||i,case when i=2 then '55999998888' end
 from directory.cities c,directory.categories k,generate_series(1,2) i where c.nome='Teste' and k.nome='Geral';
 with batch as (insert into review.batches(fingerprint,total,kind) values('merge-77',2,'real') returning id)
 insert into review.candidates(source_id,batch_id,payload,match_key,state,listing_id,followup,aliases)
 select 'merge-'||i,batch.id,jsonb_build_object('nome',n,'origem',s,'municipio','Teste','uf','RS','categoria','Geral','prioridade','Alta'),
 'merge-'||i,'aprovado','merge-'||i,jsonb_build_object('etapa','Verificado','fonte',s),array['Outros nomes '||i]
 from batch,(values(1,'SAO JOAO FARMACIAS','Espelho fictício'),(2,'Farmácia São João','Mapa fictício')) t(i,n,s);
 insert into review.work(kind,candidate,data) select 'interacao',ticket,'{"resumo":"Ensaio"}' from review.candidates where source_id like 'merge-%';
 insert into directory.offers(listing_id,kind,nome) values('merge-2','produto','Produto fictício');
 insert into directory.presentation(listing_id,details,photos) values('merge-2','{"instagram":"https://instagram.com/exemplo"}','{"capa":"imagem-sintetica"}');
 insert into review.editorial_events(listing,action,revision,form,request_id)
 select id,'aprovar',revision,'{}',gen_random_uuid() from review.editorial_cards where id='merge-1';
 insert into review.duplicates(batch_id,incoming_id,existing_id,reason,incoming)
 select batch_id,source_id,'merge-1','nome',payload from review.candidates where source_id='merge-2';`);
 const pair=await one("select ticket from review.duplicates where incoming_id='merge-2'");
 const main=await one("select ticket from review.candidates where source_id='merge-1'");
 const merge=(mode,token=null)=>one("select public.merge_pair($1,$2,array['nome','telefone','produtos','imagens','instagram','aliases'],'Unidade fictícia confirmada',$3,$4)",[pair,main,token,mode]);
 await identity(reviewer);
 await assert.rejects(merge('read'),{code:'42501'});
 await identity(admin);
 const preview=await merge('merge');
 assert.equal(preview.blocked,null);
 await db.exec("reset role; update review.candidates set internal_note='Nova nota' where source_id='merge-2'");
 await identity(admin);
 await assert.rejects(merge('merge',preview.token),{code:'40001'});
 const ready=await merge('merge');
 assert.equal((await merge('merge',ready.token)).main,main);
 await assert.rejects(merge('merge',ready.token));
 const search=await one(`select public.panel_list('fila','{"q":"Outros nomes 2","situacao":"aprovado"}')`);
 assert.equal(search.rows[0].id,main);
 const card=(await one("select public.editorial_read()")).cards.find(r=>r.id==='merge-1');
 assert.notEqual(card.revision,card.event.revision);
 assert.equal(card.nome,'Marca 2');
 assert.equal(card.telefone,'55999998888');
 assert.equal(card.cover,'imagem-sintetica');
 assert.deepEqual(card.produtos,['Produto fictício']);
 assert.equal((await one('select public.merge_history($1)',[main]))[0].work.length,1);
 const undo=await merge('undo');
 assert.equal(undo.blocked,null);
 await merge('undo',undo.token);
 await db.exec('reset role');
 assert.equal(await one("select count(*) from review.candidates where listing_id like 'merge-%'"),2);
 assert.equal(await one("select count(*) from directory.offers where listing_id='merge-1'"),0);
 assert.equal(await one("select count(distinct candidate) from review.work where kind='interacao' and candidate in(select ticket from review.candidates where source_id like 'merge-%')"),2);
 await db.exec("update review.candidates set cnpj='04252011000110' where source_id='merge-2'");
 await identity(admin);
 assert.equal((await merge('merge')).blocked,'owner');
 await db.exec("reset role; update review.candidates set cnpj='11444777000161' where source_id='merge-1'");
 await identity(admin);
 assert.equal((await merge('merge')).blocked,'branches');
 await db.exec('reset role');
 console.log('OK mesclagem assistida, dados complementares, concorrência, autorização, autoria e reversão');
}
