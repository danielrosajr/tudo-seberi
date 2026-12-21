import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { routes } from './admin/routes.js';
import { lessons } from './admin/lessons.js';

// Laboratório sintético fixo. Nunca navegar em registros da operação ou da homologação.
const origin = 'http://127.0.0.1:5574';
const settings = await fetch(origin+'/settings',{redirect:'error'}).then(r=>r.json());
assert.equal(settings.url,'http://127.0.0.1:57321');
const [email,password] = readFileSync(new URL('../../private/editorial/acesso.txt',import.meta.url),'utf8').split('\n')[0].split(/ +/);
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({channel:'chrome'});
let context = '';
try {
  const page = await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.name));
  page.setDefaultTimeout(5000);
  const key = (name,root=page) => root.getByRole('button',{name,exact:true}).press('Enter');
  async function tutorial(id) {
    context=id;
    const guide=page.locator('.guide').first();
    await key('Guia rápido',guide);
    await guide.getByText('O que faço agora?',{exact:true}).waitFor();
    await guide.getByText(lessons[id][2][0][2],{exact:true}).waitFor();
    await key('Fechar guia rápido',guide);
    await key('Como utilizar esta página?',guide);
    for (const [i,step] of lessons[id][2].entries()) {
      if (i) await key('Avançar',guide);
      await guide.getByText(step[2],{exact:true}).waitFor();
      await page.locator('.guided').waitFor();
      assert.ok(await page.evaluate(()=>{
        const box=document.querySelector('.guided').getBoundingClientRect();
        const tour=document.querySelector('.tour').getBoundingClientRect();
        return box.bottom>0 && box.top<tour.top && box.right>0 && box.left<innerWidth;
      }),id+' passo '+(i+1));
    }
    await key('Voltar',guide);
    await key('Reiniciar',guide);
    await page.keyboard.press('Escape');
    await guide.locator('.tour').waitFor({state:'detached'});
    assert.equal(await page.locator('.guided').count(),0);
  }
  await page.goto(origin);
  await tutorial('login');
  await page.getByLabel('E-mail').fill(email);
  await page.locator('[type=password]').fill(password);
  await key('Entrar');
  await page.locator('nav').waitFor();
  for (const width of [1280,390]) {
    await page.setViewportSize({width,height:844});
    if (width===390) await key('Modo escuro');
    for (const id of Object.keys(routes)) {
      await page.locator('nav a[href="#/admin/'+id+'"]').click();
      await page.locator('.guide').getByText(lessons[id][1],{exact:true}).waitFor();
      await tutorial(id);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
    }
    await key('Central de ajuda');
    const help=page.getByRole('dialog',{name:'Central de ajuda'});
    const search=help.getByRole('searchbox');
    await search.fill('inaplicavel');
    await help.locator('summary').filter({hasText:'Inaplicável'}).press('Enter');
    await help.getByText(/suspendem a pendência/).waitFor();
    await search.fill('confirmar duplicidade');
    await help.locator('summary').filter({hasText:'Confirmar duplicidade'}).press('Enter');
    assert.ok(await help.evaluate(d=>d.scrollWidth<=d.clientWidth));
    await page.keyboard.press('Escape');
    await help.waitFor({state:'detached'});
    await page.locator('main > details > summary').first().click();
    await page.locator('main > details .guide').waitFor();
    await tutorial('mfa');
    await page.locator('main > details > summary').first().click();
    context='rascunho';
    await page.locator('nav a[href="#/admin/fichas"]').click();
    await key('+ Nova ficha');
    const details=page.getByRole('dialog',{name:'Detalhes'});
    const input=details.locator('input[name=nome]');
    await input.fill('Rascunho fictício de ajuda');
    await key('Consultar ajuda sem sair',details);
    await help.getByRole('searchbox').fill('horarios');
    await help.locator('summary').filter({hasText:'Horários por dia'}).press('Enter');
    await page.keyboard.press('Escape');
    await help.waitFor({state:'detached'});
    assert.equal(await input.inputValue(),'Rascunho fictício de ajuda');
    page.once('dialog',d=>d.accept());
    await key('Fechar',details);
    console.log('OK ajuda, navegação por teclado, busca e destaques',width);
  }
  await key('Sair');
  assert.deepEqual(errors,[]);
} catch(e) {
  console.error(context,e.name,e.code||'',e.message?.startsWith(context+' passo')?e.message:'',e.stack.split('\n').filter(x=>x.includes('test-help.mjs')).slice(0,2));
  process.exitCode=1;
} finally { await browser.close(); }
