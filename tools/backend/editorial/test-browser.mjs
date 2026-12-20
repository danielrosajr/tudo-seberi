import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');

export async function editorialBrowser(credentials, name, port = 5274, withCover = false) {
  assert.ok(port === 5274 || port === 5574);
  const browser = await chromium.launch({ channel:'chrome', headless:true });
  try {
    const page = await browser.newPage({ viewport:{ width:1280, height:820 }, colorScheme:'light' });
    page.setDefaultTimeout(9000);
    const button = text => page.getByRole('button',{ name:text, exact:true });
    const label = text => page.getByLabel(text,{ exact:true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.name));
    page.on('dialog', d => d.accept());
    let exports = 0;
    if (port===5274) {
      // Mesmas RPCs e permissões em base descartável, com a interface de preparação privada.
      await page.route('**/version',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,json:{...await response.json(),canGenerate:false}});
      });
      page.on('request',request=>{ if (request.url().endsWith('/editorial')) exports++; });
    }
    await page.goto('http://127.0.0.1:' + port + '/#/admin/publicacao');
    await page.getByLabel('E-mail').fill(credentials.email);
    await page.locator('[type=password]').fill(credentials.password);
    await button('Entrar').click();
    const open = async () => {
      await label('Pesquisar na central').fill(name);
      await button('Revisar ' + name).click();
      await label('Responsável pela autorização').waitFor();
      await button('Salvar progresso').waitFor();
    };
    await open();
    for (const width of [1280,390]) {
      await page.setViewportSize({ width, height:810 });
      if (width === 390) await button('Modo escuro').click();
      await button('Como utilizar esta página?').press('Enter');
      for (let step = 0; step < 4; step++) {
        await button('Avançar').press('Enter');
        await page.locator('.editorial .guided').first().waitFor();
      }
      await button('Encerrar').press('Enter');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    const owner = (await label('Responsável pela autorização').inputValue()) === 'Equipe simulada' ? 'Outra equipe simulada' : 'Equipe simulada';
    await label('Responsável pela autorização').fill(owner);
    await button('Salvar progresso').click();
    await page.getByText(/Etapa salva no histórico/).waitFor();
    await page.reload();
    await open();
    assert.equal(await label('Responsável pela autorização').inputValue(),owner);
    for (const box of (await page.locator('.steps > label input[type=checkbox]').all()).slice(0,6)) {
      if (!(await box.isChecked())) await box.check();
    }
    await label('Descrição').check();
    if (withCover) {
      await label('Horários').check();
      await label('Produtos').check();
      await label('Direitos de publicação da capa').check();
      await page.locator('.local-cover').evaluate(img => img.decode());
    }
    await page.locator('.consent select').selectOption('Documento');
    await label('Data de obtenção').fill('2026-01-01');
    await label('Referência privada da evidência').fill('Somente no histórico fictício');
    await button('Registrar autorização').click();
    await button('Aprovar ficha').click();
    await page.getByText(/Último registro · aprovar/).waitFor();
    if (port===5274) {
      await page.getByText(/Preparação privada ·/).waitFor();
      assert.equal(await button('Prévia coletiva').count(),0);
      assert.equal(exports,0);
      await page.unroute('**/version');
      await page.reload();
      await open();
      console.log('OK decisão privada sem geração ou pedido de distribuição');
    }
    const generate = async (action, trigger = 'Prévia coletiva') => {
      await button(trigger).click();
      await page.locator('.release h3, .editorial [role=alert]').filter({hasText:/Comparação|TS-/}).first().waitFor();
      assert.equal(await page.locator('.editorial [role=alert]').count(),0,'Prévia indisponível');
      await page.getByText(action + ' · ' + name,{exact:true}).waitFor();
      await label('Conferi todas as alterações e retiradas').check();
      await button('Gerar distribuição local').click();
      await page.getByText(/Distribuição local gerada e verificada/).waitFor();
      await button('Verificar integridade').click();
      await page.getByText(/Integridade confirmada/).waitFor();
    };
    await generate('incluir');
    await label('Motivo da revogação').fill('Encerramento do ensaio');
    await button('Revogar autorização').click();
    await page.locator('.editorial [role=status]').filter({hasText:/Autorização revogada/}).waitFor();
    await generate('retirar');
    await button('Preparar retorno').click();
    await page.getByText(/Retorno seguro · 0 fichas/).waitFor();
    await button('Sair').click();
    assert.deepEqual(errors,[]);
    console.log('OK retomada editorial, guia, temas, prévia, geração, integridade, revogação e retorno seguro');
  } finally { await browser.close(); }
}
