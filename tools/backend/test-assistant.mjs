import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

export async function exercise({admin,ok,readList,sql}) {
  assert.match(process.env.TEST_PROJECT,/^seberi-test-[a-z0-9]+$/);
  sql(`set request.jwt.claim.sub='${admin.uid}';
    with b as (insert into review.batches(fingerprint,total,kind) values('ensaio-guiado',2,'real') returning id)
    insert into review.candidates(source_id,batch_id,payload,match_key)
    select 'guia-'||i,b.id,jsonb_build_object('nome',n,'categoria','Saúde de ensaio','prioridade','Revisar','municipio','Vila Guia','uf','RS','origem','Simulação'),'guia-'||i
    from b,(values(1,'Farmácia São João'),(2,'São João Farmácias')) t(i,n)`);
  const r=(await readList('fila',{q:'Farmácia São João'})).rows[0];
  assert.equal(r.cnpj,null);
  const write=(tipo,data)=>admin.api.rpc('save_work',{entry:{tipo,candidato:r.id,responsavel:admin.uid,
    quando:'2026-01-01T12:00:00Z',estado:'ativo',data}});
  ok(await write('contato',{canal:'WhatsApp',resumo:'5555999998888',fonte:'Loja fictícia',finalidade:'Visita',confirmado:'sim'}));
  ok(await write('agenda',{assunto:'Retornar contato',prioridade:'Alta',resumo:'Simulação'}));
  const work=ok(await admin.api.rpc('work_list',{section:'empresa',filters:{id:r.id}})).rows;
  assert.equal(work.find(x=>x.tipo==='contato').aviso,null);
  assert.equal(work.find(x=>x.tipo==='agenda').aviso,'Atrasado');
  // Dois candidatos aprovados disputam a mesma ficha. Somente um vínculo é permitido.
  sql(`set request.jwt.claim.sub='${admin.uid}';
    with b as (insert into review.batches(fingerprint,total,kind) values('ensaio-vinculo',2,'real') returning id)
    insert into review.candidates(source_id,batch_id,payload,match_key,state)
    select 'vinculo-'||i,b.id,jsonb_build_object('nome','Vínculo simulado '||i,'categoria','Ensaio','prioridade','Revisar','municipio','Cidade Vínculo','uf','RS'),'vinculo-'||i,'aprovado'
    from b,generate_series(1,2) i`);
  const category=(await readList('categorias',{q:'Panificação de ensaio'})).rows[0];
  const listing=ok(await admin.api.rpc('panel_write',{operation:'salvar',entry:{
    categoria:category.id,municipio:'Cidade Vínculo',uf:'RS',nome:'Rascunho livre'
  }}));
  const candidates=(await readList('fila',{q:'Vínculo simulado'})).rows;
  assert.equal(candidates.length,2);
  const drafts=ok(await admin.api.rpc('assistant_read',{person:candidates[0].id,page_no:-1}));
  const revision=drafts.find(x=>x.id===listing).revision;
  const link=(c,rev)=>admin.api.rpc('assistant_write',{person:c.id,seen:c.versao,contract:'cadastro-1',
    changes:{listing,revision:rev,reason:'Mesma unidade de ensaio'}});
  assert.ok((await link(candidates[0],'0')).error);
  const results=await Promise.all(candidates.map(c=>link(c,revision)));
  assert.equal(results.filter(x=>!x.error).length,1);
  assert.equal((await readList('fila',{q:'Vínculo simulado'})).rows.filter(x=>x.ficha===listing).length,1);
  console.log('OK vínculo exclusivo com revalidação e concorrência');
  const browser=await createRequire(import.meta.url)('playwright-core').chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:850}});
    page.setDefaultTimeout(16000);
    page.on('dialog',d=>d.accept());
    page.on('pageerror',e=>console.log('Erro na interface',e.name));
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    const next=()=>page.locator('.assistant a').filter({hasText:'Avançar ·'}).click();
    await page.goto('http://127.0.0.1:5274/#/admin/fila');
    await page.getByLabel('E-mail').fill(admin.email);
    await page.locator('[type=password]').fill(admin.password);
    await click('Entrar');
    await page.locator(".filters input[type=search]").fill("Farmácia São João");
    await click("Pesquisar");
    await page.locator("tbody tr").filter({hasText:"Farmácia São João"}).first().getByText("Cadastro guiado").click();
    await click('Registrar conferência interna');
    await click('Registrar verificação');
    await page.locator('dialog[open] form select').first().selectOption('Aguardando confirmação');
    await click('Salvar verificação');
    await page.locator('dialog[open]').waitFor({state:'detached'});
    await next();
    await click('Revisar dados cadastrais');
    await page.getByLabel('Nome alternativo').fill('Drogaria de ensaio\nOutra marca de teste');
    await page.getByLabel('Fonte obrigatória').fill('Visita simulada');
    await page.getByLabel('Justificativa obrigatória').fill('Segundo nome');
    const aliases=page.getByLabel('Nome alternativo');
    const valid=await aliases.inputValue();
    await aliases.fill('Marca fictícia\nMarca ficticia');
    await click('Conferir correção');
    await page.locator('.assistant').getByRole('button',{name:'Corrigir campo'}).click();
    assert.ok(await aliases.evaluate(el=>el===document.activeElement));
    assert.equal(await page.getByLabel('Fonte obrigatória').inputValue(),'Visita simulada');
    await aliases.fill(valid);
    await click('Conferir correção');
    await page.getByText(/Nome alternativo · Drogaria/).waitFor();
    await next();
    await click('Procurar nomes semelhantes');
    await click('Abrir conflito para revisão');
    await page.getByRole('button',{name:/Comparar Farmácia/}).click();
    await click('Central de mesclagem');
    await page.getByLabel('Manter B como principal').check();
    await page.locator('.merge textarea').fill('Mesma unidade no cenário simulado');
    await click('Prévia da mesclagem');
    await page.getByLabel(/Conferi a unidade/).check();
    await click('Confirmar mesclagem');
    await click('Revisar mesclagem');
    await click('Central de mesclagem');
    await page.locator('.merge textarea').fill('Revisão de teste com unidades distintas');
    await click('Prévia da reversão');
    await page.getByLabel(/Conferi a unidade/).check();
    await click('Confirmar reversão');
    await page.getByText(/Conflito reaberto. Compare/).waitFor();
    await page.goto('http://127.0.0.1:5274/#/admin/assistente?id='+r.id+'&passo=3');
    await page.getByRole('button',{name:/Comparar Farmácia/}).click();
    await click('São distintos');
    await page.getByLabel('Justificativa obrigatória').fill('Unidades fictícias diferentes');
    await click('Conferir prévia');
    await click('Confirmar decisão');
    await page.getByText('Decisão registrada.').waitFor();
    assert.equal(ok(await admin.api.rpc('assistant_read',{person:r.id,page_no:1})).length,0);
    await next();
    await click('Abrir histórico comercial');
    assert.equal(await page.getByText('Abrir WhatsApp ↗').getAttribute('href'),'https://wa.me/5555999998888');
    await click('Fechar');
    await next();
    await click('Conferir decisão cadastral');
    await click('Aprovar');
    await click('Confirmar');
    await page.locator('dialog[open]').waitFor({state:'detached'});
    await next();
    await click('Conferir candidato e criar ficha');
    await click('Criar ficha em branco');
    const dialog=page.locator('dialog[open]');
    await dialog.locator('select[name=categoria]').selectOption({label:'Panificação de ensaio'});
    await dialog.getByLabel('Nome comercial').fill('Loja de ensaio guiado');
    await dialog.getByLabel('Cidade').fill('Vila Guia');
    await dialog.getByLabel('UF').selectOption('RS');
    await dialog.getByLabel('Descrição').fill('Unidade simulada de testes');
    await click('Salvar');
    await click('Confirmar');
    await dialog.waitFor({state:'detached'});
    await next();
    await click('Abrir ficha comercial');
    await click('Fechar');
    await next();
    await page.getByText(/Próxima ação sugerida/).waitFor();
    await page.reload();
    await page.getByText(/Etapa 8 de 10/).waitFor();
    await page.locator('nav a[href="#/admin/assistente"]').click();
    await page.getByText('Retomar nesta aba').click();
    await page.getByText(/Etapa 8 de 10/).waitFor();
    await page.getByRole('button',{name:/^Telefone ·/}).click();
    await page.locator('.assistant form select').selectOption({label:'Não se aplica'});
    await page.getByLabel('Fonte consultada e evidência privada').fill('Ensaio de ausência');
    await click('Registrar avaliação');
    await page.getByText('Avaliação registrada.').waitFor();
    await next();
    await click('Abrir revisão editorial');
    await page.getByLabel('Responsável pela autorização').fill('Equipe de ensaio');
    assert.ok(await page.getByRole('button',{name:'Registrar autorização'}).isDisabled());
    await click('Salvar progresso');
    await page.getByText('Decisão registrada no histórico.').waitFor();
    await click('Abrir revisão editorial');
    await page.getByLabel('Responsável pela autorização').waitFor();
    for(const box of (await page.locator('.steps > label input[type=checkbox]').all()).slice(0,6)) await box.check();
    await page.locator('.consent select').selectOption('Documento');
    await page.getByLabel('Data de obtenção').fill('2026-01-01');
    await page.getByLabel('Referência privada da evidência').fill('Documento simulado');
    await click('Registrar autorização');
    await page.getByText(/Autorização registrada. Avance/).waitFor();
    await next();
    await click('Abrir revisão editorial');
    await click('Aprovar ficha');
    await page.getByText(/Aprovação editorial registrada/).waitFor();
    await page.locator('nav a[href="#/admin/acoes"]').click();
    await click('O que fazer agora?');
    await page.locator('.smart article').first().waitFor();
    assert.equal(await page.locator('.smart article').count(),3);
    console.log('OK assistente, retomada, duplicidades, contatos e autorização sem CNPJ');
  } finally {await browser.close();}
}
