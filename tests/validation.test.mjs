import test from 'node:test';
import assert from 'node:assert/strict';
import { canonical, problem, mask, validCnpj } from '../tools/backend/validation.js';
import { prepare } from '../tools/backend/parse.js';
test('CNPJ numérico e alfanumérico como texto', () => {
  for (const v of ['12ABC34501DE35', '12345678000195', '00000000000191']) {
    assert.ok(validCnpj(v));
    assert.equal(canonical('cnpj', mask('cnpj', v)), v);
    assert.ok(!validCnpj(v.slice(0, -1) + 'X'));
  }
  assert.equal(mask('cnpj', '12abc34501de35'), '12.ABC.345/01DE-35');
  assert.ok(!validCnpj('00000000000000'));
});
test('máscaras brasileiras e validação de contatos', () => {
  assert.equal(mask('cep', '01234567'), '01234-567');
  assert.equal(mask('telefone', '55a33334444'), '(55) 3333-4444');
  assert.equal(canonical('whatsapp', '+55 (55) 99999-8888'), '5555999998888');
  for (const v of ['0033334444', '5512345678', '559999999', '559999998888', 'a55999998888'])
    assert.ok(problem('telefone', v));
  assert.equal(problem('telefone', '+55 (11) 99999-8888'), '');
  assert.ok(problem('email', 'a@'));
  assert.ok(problem('uf', 'ZZ'));
  assert.ok(problem('nome', ' ', true));
  assert.ok(problem('descricao', 'x'.repeat(1001)));
  assert.equal(canonical('nome', '  Loja    teste '), 'Loja teste');
});
test('importador e formulário recusam URLs malformadas', () => {
  for (const site of [
    'javascript:alert(1)',
    'http://site.test',
    'https://user@example.test',
    'https://',
    'https:///a.test',
    'example.test/%zz',
    'a..test',
    'ex ample.test',
    'https://example.test\\@other.test',
  ]) {
    assert.ok(problem('site', site), site);
    assert.equal(
      prepare([{ id: 'a', nome: 'Exemplo', municipio: 'Teste', uf: 'RS', site }]).report.errors.length,
      1,
    );
  }
  assert.equal(canonical('site', 'site.test'), 'https://site.test');
});

test('ofertas específicas exigem evidência além da categoria', async () => {
  const { filterBusinesses } = await import('../src/data/search.js');
  const { normalizeRow } = await import('../src/data/model.js');
  const pharmacy = normalizeRow({ nome: 'Exemplo', categoria: 'Farmácias' });
  for (const query of ['medicamentos', 'paracetamol']) {
    assert.equal(filterBusinesses([pharmacy], { query }).length, 0);
    assert.equal(filterBusinesses([{ ...pharmacy, products: [query] }], { query }).length, 1);
  }
});
