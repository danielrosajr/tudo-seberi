import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexing, profileDocument, sitemapResponse } from '../tools/backend/indexing.mjs';

const template = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const row = {
  id: 'abc-1', nome: 'Pão & Café', municipio: 'Cidade', uf: 'RS',
  descricao: '"<script>teste</script>$&', privado: 'NUNCA', publicar: true,
  verificacao: 'verificado', indexavel: true, demo: false,
};

test('HTML de ficha autorizado, slug, canonical, OG, escape e sitemap após retirada', () => {
  const page = profileDocument(template, row, 'production', true);
  assert.equal(page.path, '/comercio-pao-cafe~abc-1');
  assert.match(page.html, /<title>Pão &amp; Café .*Cidade/);
  assert.match(page.html, /property="og:description" content="Pão &amp; Café/);
  assert.match(page.html, /&quot;&lt;script&gt;/);
  assert.doesNotMatch(page.html, /NUNCA|<script>teste|noindex/);
  const url = 'https://tudoseberi.com.br' + page.path;
  assert.ok(page.html.includes('rel="canonical" href="' + url + '"'));
  assert.ok(page.html.includes('property="og:url" content="' + url + '"'));
  assert.ok(indexing('production', true, [row]).sitemap.includes(url));
  assert.ok(!indexing('production', true, []).sitemap.includes(url));
});

test('nega indexação sem liberação, confirmação e origem real', () => {
  for (const change of [{ publicar:false }, { verificacao:'pendente' }, { demo:true }, { demo:undefined },
    { indexavel:undefined }, { id:'demo-1' }, { id:'a&b' }, { id:undefined }]) {
    const invalid = { ...row, ...change };
    assert.equal(profileDocument(template, invalid, 'production', true), null);
    assert.doesNotMatch(indexing('production', true, [invalid]).sitemap, /comercio-/);
  }
  assert.equal(profileDocument(template, row, 'production'), null);
  const local = profileDocument(template, row, 'local', true);
  assert.match(local.html, /noindex/);
  assert.doesNotMatch(local.html, /canonical/);
});

test('sitemap relê a projeção, recusa ambientes locais e sinaliza falha da origem', async () => {
  let reads = 0;
  const source = async () => ++reads === 1 ? [row] : [];
  assert.equal((await sitemapResponse('homolog', true, source)).status, 404);
  assert.equal(reads, 0);
  assert.match(await (await sitemapResponse('production', true, source)).text(), /pao-cafe/);
  assert.doesNotMatch(await (await sitemapResponse('production', true, source)).text(), /pao-cafe/);
  assert.equal((await sitemapResponse('production', true, async () => { throw Error(); })).status, 503);
});

test('capa Open Graph exige autorização adicional', () => {
  const photo = { ...row, photos: { capa: '00000000-0000-4000-8000-000000000001' } };
  assert.doesNotMatch(profileDocument(template, photo, 'production', true).html, /og:image/);
  photo.imagemAutorizada = true;
  assert.match(profileDocument(template, photo, 'production', true).html, /og:image.*&amp;asset=/);
});
