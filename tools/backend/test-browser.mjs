import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function browserTests([member, reviewer, admin]) {
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const base = 'http://127.0.0.1:5274/';
  const dir = await mkdtemp(join(tmpdir(), 'seberi-painel-'));
  try {
    const page = await browser.newPage({ viewport: { width: 1376, height: 930 } });
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => console.log('Erro da página', e.name, e.message.slice(0, 100)));
    const button = (name) => page.getByRole('button', { name, exact: true });
    const login = async (user) => {
      await page.getByLabel('E-mail').fill(user.email);
      await page.locator('[type=password]').fill(user.password);
      await button('Entrar').click();
    };
    await page.goto(base + '#/admin/historico');
    await button('Entrar').waitFor();
    assert.equal(await page.locator('nav').count(), 0);
    await login(member);
    await page.getByText(/não tem acesso/).waitFor();
    await login(reviewer);
    await page.getByRole('heading', { name: 'Fila de revisão' }).waitFor();
    assert.equal(await page.locator('nav a').count(), 1);
    await button('Sair').click();
    await page.goto(base + '#/admin');
    await login(admin);
    await page.locator('.cards b').first().waitFor();
    await page.reload();
    await page.locator('.cards b').first().waitFor();
    console.log('OK visitante, comum, revisor e persistência');
    for (const [width, height] of [
      [1376, 930],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: width === 390 ? 'dark' : 'light' });
      if (width === 390) await button('Modo escuro').click();
      await page.getByText('Visão geral', { exact: true }).first().click();
      await page.locator('.cards b').first().waitFor();
      await button('Como utilizar esta página?').click();
      await button('Avançar').click();
      await page.locator('.guided').first().waitFor();
      await button('Voltar').click();
      await button('Reiniciar').click();
      await button('Encerrar').click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({
        path: join(dir, width + '.png'),
        fullPage: true,
        mask: [page.locator('header span:nth-child(2)')],
        maskColor: '#265e47',
      });
      for (const route of ['triagem', 'qualidade', 'acoes', 'pares', 'suporte']) {
        await page.goto(base + '#/admin/' + route);
        if (route === 'suporte') await button('Copiar relatório').waitFor();
        else await button('Anterior').waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      }
      await page.getByRole('link', { name: 'Estabelecimentos' }).click();
      await button('+ Nova ficha').click();
      await page.locator('dialog select[name=categoria]').waitFor();
      await button('Fechar').click();
    }
    await page.getByRole('link', { name: 'Visão geral' }).click();
    await page.locator('.cards a').filter({ hasText: 'Candidatos' }).click();
    await page.getByText('Nenhum registro encontrado.').waitFor();
    assert.equal(await page.getByRole('combobox', { name: 'Base', exact: true }).inputValue(), 'real');
    await button('Limpar filtros').click();
    await page.getByText('Nenhum registro encontrado.').waitFor();
    const name = 'Cantina Fictícia';
    await page.getByRole('link', { name: 'Categorias' }).click();
    await button('+ Nova categoria').click();
    await page.getByLabel('Nome da categoria').fill(name);
    await button('Salvar').click();
    await button('Confirmar').click();
    await page.getByText('Alteração registrada.').waitFor();
    await page.getByRole('link', { name: 'Estabelecimentos' }).click();
    await button('+ Nova ficha').click();
    await page.locator('dialog select[name=categoria]').selectOption({ label: name });
    await page.getByLabel('Nome comercial').fill(name);
    await page.locator('dialog').getByLabel('Cidade').fill('Cidade de teste');
    await page.locator('dialog').getByLabel('UF').selectOption('RS');
    const phone = page.getByLabel('Telefone comercial');
    await phone.fill('00123');
    assert.ok(await button('Salvar').isDisabled());
    await page.getByText(/Confira o DDD/).waitFor();
    await phone.fill('55999998888');
    assert.equal(await phone.inputValue(), '(55) 99999-8888');
    await phone.fill('');
    const site = page.locator('[name=site]');
    await site.fill('https://user@example.test');
    assert.ok(await button('Salvar').isDisabled());
    await page
      .locator('dialog .issue')
      .first()
      .evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({
      path: join(dir, 'validacao.png'),
    });
    await site.fill('example.test');
    await site.blur();
    assert.equal(await site.inputValue(), 'https://example.test');
    page.once('dialog', (d) => d.dismiss());
    await button('Fechar').click();
    assert.equal(await page.getByLabel('Nome comercial').inputValue(), name);
    await button('Salvar').click();
    await page.route(
      '**/rpc/panel_write',
      (route) => route.fulfill({ status: 400, json: { code: 'P0001', message: 'Teste de falha' } }),
      { times: 1 },
    );
    await button('Confirmar').click();
    await page
      .locator('dialog')
      .getByText(/TS-SYS-001/)
      .waitFor();
    assert.equal(await page.getByText('Teste de falha').count(), 0);
    await button('Voltar').click();
    assert.equal(await page.getByLabel('Nome comercial').inputValue(), name);
    await button('Salvar').click();
    await button('Confirmar').click();
    await page.getByText('Ficha salva como rascunho.').waitFor();
    await page.locator('input[type=search]').fill(name);
    await button('Pesquisar').click();
    await page.getByRole('row').filter({ hasText: name }).getByText('Abrir').click();
    await button('Editar').click();
    await page.getByLabel('Nome comercial').fill(name + ' revisado');
    await button('Salvar').click();
    await button('Confirmar').click();
    await page.getByText(name + ' revisado', { exact: true }).waitFor();
    const openListing = () => page.getByRole('row').filter({ hasText: name }).getByText('Abrir').click();
    await openListing();
    await button('Adicionar oferta').click();
    await page.getByLabel('Nome da oferta').fill('Pamonha sintética');
    page.once('dialog', (d) => d.accept());
    await button('Salvar oferta').click();
    await page.getByText(/Oferta atualizada/).waitFor();
    await button('Fechar').click();
    await openListing();
    await page.getByText('Endereço, links, horários, características e imagens', { exact: true }).click();
    await button('Visualizar perfil completo').click();
    await page.locator('dialog article').getByText('Pamonha sintética').waitFor();
    await button('Publicar').click();
    await page.locator('dialog input[type=checkbox]').check();
    await button('Confirmar').click();
    await page.getByText('publicado', { exact: true }).last().waitFor();
    const guide = await browser.newPage({ viewport: { width: 390, height: 844 } });
    guide.setDefaultTimeout(6000);
    await guide.goto('http://127.0.0.1:5275/#/buscar');
    await guide.locator('main input').first().fill('pamonha');
    await guide
      .getByText(name + ' revisado', { exact: true })
      .first()
      .waitFor();
    const record = (await (await guide.request.get('http://127.0.0.1:5275/catalog.json')).json())
      .find(row => row.nome === name + ' revisado');
    const profile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await profile.goto('http://127.0.0.1:5275/comercio-anterior~' + record.id);
    await profile.locator('main').getByText(record.nome, { exact: true }).first().waitFor({ timeout: 6000 });
    assert.match(profile.url(), /comercio-.*~/);
    await profile.getByRole('link', { name: /Voltar/ }).click();
    await profile.waitForURL('http://127.0.0.1:5275/#/buscar', { timeout: 6000 });
    await profile.close();
    await guide.screenshot({ path: join(dir, 'guia.png'), fullPage: true });
    await openListing();
    await button('Despublicar').click();
    await button('Confirmar').click();
    await page.getByText('rascunho', { exact: true }).last().waitFor();
    await guide.getByRole('button', { name: 'Atualizar' }).click();
    await guide.getByText('Nenhum estabelecimento encontrado').waitFor();
    await guide.close();
    console.log('OK validação, oferta, publicação e remoção no guia');
    await page.getByRole('link', { name: 'Importações' }).click();
    const file = {
      name: 'fixture.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('id,nome,municipio,uf,prioridade\n' + randomUUID() + ',' + name + ',Teste,RS,Alta'),
    };
    await page.locator('input[type=file]').setInputFiles(file);
    await page.locator('input[type=checkbox]').check();
    await button('Confirmar importação').click();
    await page.getByText(/1 adicionados/).waitFor();
    console.log('OK categoria, criação, edição e importação no celular');
    await page.getByRole('link', { name: 'Fila de revisão' }).click();
    await page.locator('input[type=search]').fill(name);
    await button('Pesquisar').click();
    const openRow = () => page.getByRole('row').filter({ hasText: name }).getByText('Abrir').click();
    await page.getByLabel('Selecionar', { exact: true }).check();
    await page.getByLabel('Operação').selectOption('rejeitar');
    await page.getByLabel(/Justificativa/).fill('Somente prévia');
    await button('Ver prévia').click();
    await button('Confirmar lote').waitFor();
    await page.getByLabel('Selecionar', { exact: true }).uncheck();
    await openRow();
    await button('Registrar verificação').click();
    await page.locator('dialog').getByLabel('Acompanhamento').selectOption('Necessita pesquisa');
    page.once('dialog', (d) => d.accept());
    await button('Salvar verificação').click();
    await page.getByText(/Acompanhamento registrado/).waitFor();
    await openRow();
    await page.getByText('Histórico individual').click();
    await page
      .locator('dialog details')
      .getByText(/Necessita pesquisa/)
      .first()
      .waitFor();
    await button('Aprovar').click();
    await button('Confirmar').click();
    await page
      .locator('tbody')
      .getByText(/aprovado/)
      .last()
      .waitFor();
    await openRow();
    await button('Criar perfil comercial').click();
    assert.equal(await page.getByLabel('Nome comercial').inputValue(), '');
    await button('Fechar').click();
    console.log('OK aprovação sem cópia de dados privados');
    const staged = await admin.api.rpc('stage_candidates', {
      records: ['um', 'dois'].map((id) => ({
        id: 'dupla-' + id,
        nome: 'Oficina de ensaio',
        municipio: 'Fictícia',
        uf: 'RS',
        match_key: 'dupla-ui',
      })),
    });
    assert.equal(staged.data?.conflicts, 1);
    await page.goto(base + '#/admin/conflitos');
    for (const action of ['Confirmar correspondência', 'Reabrir conflito', 'São distintos']) {
      await page.locator('tbody tr').filter({ hasText: 'Oficina de ensaio' }).getByRole('button').click();
      const modal = page.locator('dialog.conflicts');
      await button(action).click();
      assert.ok(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      if (action === 'Confirmar correspondência') await modal.getByRole('radio').first().check();
      await modal.getByLabel('Justificativa obrigatória').fill('Decisão de ensaio sintético');
      await button('Conferir prévia').click();
      await modal.getByLabel('Continuar revisando').uncheck();
      await button('Confirmar decisão').click();
      await modal.waitFor({ state: 'detached' });
      await page.setViewportSize({ width: 1376, height: 930 });
    }
    await page.goto(base + '#/admin/comercial');
    await button('Ver Kanban').click();
    await button('Ver tabela').waitFor();
    console.log('OK comparação, escolha, reabertura e Kanban');
    await page.route('**/version', (route) =>
      route.fulfill({ json: { front: 60, build: 'abcdef0', contract: 'antigo' } }),
    );
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await button('Atualizar página').waitFor();
    await page.unroute('**/version');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await button('Atualizar página').waitFor({ state: 'hidden' });
    console.log('OK versões, diagnóstico, qualidade e triagem');
    await page.goto(base + '#/admin/fichas');
    await button('+ Nova ficha').click();
    await page.getByLabel('Nome comercial').fill('Rascunho sintético');
    await page.evaluate(() => window.dispatchEvent(new Event('unauthorized')));
    await button('Entrar').waitFor();
    await login(admin);
    await page
      .getByLabel('Nome comercial')
      .waitFor()
      .catch(async (e) => {
        console.log(
          'Estado da sessão',
          await page.locator('nav').count(),
          await page.locator('dialog').count(),
          await page.locator('[role=alert]').count(),
        );
        throw e;
      });
    assert.equal(await page.getByLabel('Nome comercial').inputValue(), 'Rascunho sintético');
    page.once('dialog', (d) => d.accept());
    await button('Fechar').click();
    console.log('OK rascunho após nova autenticação');
    await page.route('**/rest/v1/rpc/panel_list', (route) =>
      route.fulfill({ status: 401, json: { code: 'PGRST301', message: 'JWT expired' } }),
    );
    await page.getByRole('link', { name: 'Categorias' }).click();
    await page.getByText(/Sessão expirada/).waitFor();
    await page.unroute('**/rest/v1/rpc/panel_list');
    console.log('OK telas e resposta a expiração', dir);
    await button('Esqueci minha senha').click();
    await page.getByLabel('E-mail').fill(member.email);
    await button('Enviar link').click();
    await page.getByText(/abra o link/).waitFor();
    const mail = 'http://127.0.0.1:55324/api/v1/';
    let msg;
    for (let i = 0; i < 12 && !msg; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const data = await (await fetch(mail + 'messages')).json();
      msg = data.messages.find((m) => m.To.some((t) => t.Address === member.email));
    }
    assert.ok(msg, 'Mensagem local ausente');
    const body = await (await fetch(mail + 'message/' + msg.ID)).json();
    const link = body.HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
    assert.ok(link.startsWith('http://127.0.0.1:55321/auth/v1/verify?'));
    await page.goto(link).catch(() => {
      throw Error('Falha ao abrir recuperação');
    });
    await button('Salvar senha').waitFor();
    const password = randomUUID() + 'Aa1!';
    await page.locator('[type=password]').fill(password);
    await button('Salvar senha').click();
    await button('Entrar').waitFor();
    const { error } = await member.api.auth.signInWithPassword({ email: member.email, password });
    assert.ok(!error);
    console.log('OK recuperação Mailpit e login com senha nova');
  } finally {
    await browser.close();
  }
}

export async function assistedBrowser(admin) {
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(6000);
    await page.goto('http://127.0.0.1:5274/#/admin/pares');
    await page.getByLabel('E-mail').fill(admin.email);
    await page.locator('[type=password]').fill(admin.password);
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    await click('Entrar');
    await page.locator('details.box summary').filter({ hasText: 'relacionados' }).first().click();
    await click('Revisar correspondência');
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      for (const theme of ['Modo escuro', 'Modo claro']) {
        await click(theme);
        const choices = page.locator('.pick span');
        assert.equal(await choices.count(), 2);
        for (const choice of await choices.all()) {
          await choice.click();
          assert.ok(await choice.locator('input').isChecked());
          assert.ok(
            await choice.evaluate((el) => {
              const box = el.getBoundingClientRect(),
                radio = el.firstChild.getBoundingClientRect();
              return (
                radio.width <= 26 &&
                radio.width >= 18 &&
                Math.abs(radio.y + radio.height / 2 - box.y - box.height / 2) < 2
              );
            }),
          );
        }
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('textarea').fill('Decisão de teste');
    await page.getByLabel(/Confirmei a identidade/).check();
    await click('Preparar decisão');
    await click('Conferir decisões');
    await page.getByRole('button', { name: /Aplicar \d+ decis/ }).waitFor();
    await click('Editar decisão');
    assert.equal(await page.getByLabel(/Confirmei a identidade/).isChecked(), false);
    await click('Cancelar');
    await click('Retirar');
    await page.goto('http://127.0.0.1:5274/#/admin/usuarios');
    await page.getByLabel('Selecionar para desativação').first().check();
    await page.getByLabel(/Justificativa para/).fill('Apenas ensaio');
    await click('Conferir desativação');
    await page.getByRole('button', { name: 'Confirmar desativação' }).waitFor();
    console.log('OK prévias assistida e de contas no celular');
  } finally {
    await browser.close();
  }
}

export async function quickBrowser(admin) {
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
    page.setDefaultTimeout(8500);
    page.on('dialog', (d) => d.accept());
    page.on('pageerror', (e) => console.log(e.name, e.message.slice(0, 100)));
    const base = 'http://127.0.0.1:5274/#/admin/';
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    await page.goto(base + 'acoes');
    await page.getByLabel('E-mail').fill(admin.email);
    await page.locator('[type=password]').fill(admin.password);
    await click('Entrar');
    await page.locator('tbody a').first().waitFor();
    await page.getByLabel('Pesquisar nome').fill('Loja simulada');
    await page.getByRole('combobox', { name: 'Situação', exact: true }).selectOption('aprovado');
    await click('Aplicar filtros');
    const first = page.locator('tbody tr').first();
    await first.getByRole('button', { name: /Telefone · Pendente/ }).click();
    await page.getByLabel('Adicionar informação encontrada').check();
    await page.locator('[name=telefone]').fill('55999991234');
    await page.getByLabel('Fonte consultada').fill('Simulação local');
    await page.getByLabel('Situação da verificação').selectOption('Confirmada');
    await click('Salvar valor e avaliação');
    await page.getByText(/Rascunho atualizado/).waitFor();
    await first.locator('a').first().click();
    await page.locator('dialog[open]').waitFor();
    await page.goBack();
    await page.locator('tbody a').first().waitFor();
    assert.equal(await page.getByLabel('Pesquisar nome').inputValue(), 'Loja simulada');
    await page.goto(base + 'agenda?assunto=Retornar%20contato&estado=concluido');
    await page.getByLabel('Tipo de compromisso').selectOption('Retornar contato');
    await page.locator('article a').first().click();
    await page.locator('dialog[open]').waitFor();
    console.log('OK edição rápida, retorno à fila de ações e link da agenda');
  } finally {
    await browser.close();
  }
}
