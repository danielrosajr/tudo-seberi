import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function browserTests([member, reviewer, admin]) {
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const base = 'http://127.0.0.1:5174/';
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
      await page.getByText('Visão geral', { exact: true }).first().click();
      await page.locator('.cards b').first().waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({
        path: join(dir, width + '.png'),
        fullPage: true,
        style: 'header span:nth-child(2){display:none}',
      });
      await page.getByRole('link', { name: 'Estabelecimentos' }).click();
      await button('+ Nova ficha').click();
      await page.locator('dialog select').waitFor();
      await button('Fechar').click();
    }
    const name = 'Teste UI ' + randomUUID();
    await page.getByRole('link', { name: 'Categorias' }).click();
    await button('+ Nova categoria').click();
    await page.getByLabel('Nome da categoria').fill(name);
    await button('Salvar').click();
    await button('Confirmar').click();
    await page.getByText('Alteração registrada.').waitFor();
    await page.getByRole('link', { name: 'Estabelecimentos' }).click();
    await button('+ Nova ficha').click();
    await page.locator('dialog select').selectOption({ label: name });
    await page.getByLabel('Nome comercial').fill(name);
    await page.locator('dialog').getByLabel('Cidade').fill('Cidade de teste');
    await page.locator('dialog').getByLabel('UF', { exact: true }).fill('RS');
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
    await openRow();
    await button('Aprovar').click();
    await button('Confirmar').click();
    await page.getByText('aprovado', { exact: true }).last().waitFor();
    await openRow();
    await button('Criar ficha em branco').click();
    assert.equal(await page.getByLabel('Nome comercial').inputValue(), '');
    await button('Fechar').click();
    console.log('OK aprovação sem cópia de dados privados');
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
    const mail = 'http://127.0.0.1:54324/api/v1/';
    let msg;
    for (let i = 0; i < 12 && !msg; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const data = await (await fetch(mail + 'messages')).json();
      msg = data.messages.find((m) => m.To.some((t) => t.Address === member.email));
    }
    assert.ok(msg, 'Mensagem local ausente');
    const body = await (await fetch(mail + 'message/' + msg.ID)).json();
    const link = body.HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
    assert.ok(link.startsWith('http://127.0.0.1:54321/auth/v1/verify?'));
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
