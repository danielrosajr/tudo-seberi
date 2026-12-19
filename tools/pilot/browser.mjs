import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const origin = 'http://127.0.0.1:5475';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const width of [360, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, permissions: ['clipboard-read','clipboard-write'] });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.name));
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      errors.push('origem externa');
      return route.abort();
    });
    await page.goto(origin);
    await page.getByText('Categorias populares').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const input = page.getByLabel('Pesquisar no guia');
    await input.fill('pamonha');
    await input.press('Enter');
    await page.getByRole('button', { name: /^Filtros/ }).click();
    await page.locator('dialog select').selectOption({ value: 'Alimentação' });
    await page.getByText(/Ver resultados/).click();
    await page.getByRole('link', { name: /Varanda do Milho/ }).click();
    await page.locator('article h1').waitFor();
    await page.getByText(/Segunda.*08:00/).waitFor();
    await page.getByText(/WhatsApp simulado/).waitFor();
    await page.locator('.static-cover').evaluate(img => img.decode());
    await page.getByRole('button', { name: /Favorito:/ }).click();
    await page.getByText('Copiar link local').click();
    await page.getByText(/Link local copiado/).waitFor();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(link, /^http:\/\/127\.0\.0\.1:5475\/comercio-.*~lab-milho$/);
    const response = await page.goto(link);
    assert.equal(response.status(), 200);
    assert.match(await response.text(), /og:title" content="Varanda/);
    await page.locator('article h1').waitFor();
    await page.getByRole('link', { name: 'Favoritos' }).click();
    await page.getByRole('link', { name: /Varanda do Milho/ }).waitFor();
    await page.getByRole('button', { name: 'Tema escuro' }).click();
    await page.getByRole('button', { name: 'Tema claro' }).waitFor();
    assert.deepEqual(errors, []);
    await context.close();
    console.log('OK catálogo, imagens, filtros, favoritos, compartilhamento, temas e SEO', width);
  }
} finally {
  await browser.close();
}
