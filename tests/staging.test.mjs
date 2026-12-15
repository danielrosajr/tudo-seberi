import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepare, preview } from '../tools/backend/prepare.mjs';
import { localSettings } from '../tools/backend/local.mjs';

const row = { id: 'a', nome: 'Exemplo', municipio: 'Teste', uf: 'RS' };
test('prévia local equivalente para CSV e JSON, sem promoção automática', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'staging-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const csv = join(dir, 'test.csv'),
    json = join(dir, 'test.json');
  await writeFile(csv, 'id,nome,municipio,uf,publicar,verificacao\na,Exemplo,Teste,RS,true,verificado');
  await writeFile(json, JSON.stringify([row]));
  const result = await preview(csv);
  assert.deepEqual(result, await preview(json));
  assert.ok(!('publicar' in result.records[0]) && !('verificacao' in result.records[0]));
  await writeFile(csv, 'id,nome\n1,"inválido');
  await assert.rejects(preview(csv));
});
test('duplicidade sem fusão, idempotência e erros sem dados pessoais', () => {
  const { records, report } = prepare([
    row,
    row,
    { ...row, id: 'b', nome: 'Éxemplo' },
    { ...row, nome: 'Outro' },
    { ...row, cnpj: '123' },
    { ...row, demo: true },
  ]);
  assert.equal(records.length, 2);
  assert.deepEqual(
    report.warnings.map((w) => w.code),
    ['repetido', 'nome'],
  );
  assert.equal(report.errors.length, 3);
  assert.ok(!JSON.stringify(report).includes('Exemplo'));
});
test('layout Receita requer mapeamento explícito e valida dígitos', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'receita-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'test.csv');
  await writeFile(file, 'cnpj,razao_social,nome_fantasia,municipio,uf\n12345678000195,Exemplo,,123,RS');
  assert.equal((await preview(file)).report.errors.length, 1);
  assert.equal((await preview(file, { 'RS:123': 'Teste' })).records[0].municipio, 'Teste');
  assert.equal(prepare([{ ...row, cnpj: '12345678000190' }]).report.errors.length, 1);
});
test('SDK local recusa host remoto e chaves fora do formato público', () => {
  const settings = {
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
  };
  assert.equal(localSettings(settings).url, settings.SUPABASE_URL);
  assert.throws(() => localSettings({ ...settings, SUPABASE_URL: 'https://example.com' }));
  assert.throws(() => localSettings({ ...settings, SUPABASE_PUBLISHABLE_KEY: 'invalid' }));
});

test('contrato sintético bloqueia colunas desconhecidas e instruções de publicação antes da normalização', async () => {
  const { parseFile, syntheticOnly } = await import('../tools/backend/parse.js');
  for (const key of ['publicar', 'state', 'email', 'outra', 'telefone_cadastral']) {
    assert.throws(() => parseFile('s.json', JSON.stringify([{ ...row, [key]: '' }]), {}, true), /contrato/);
  }
  assert.equal(syntheticOnly([{ ...row, id: 'rfb-teste' }]), false);
  assert.equal(syntheticOnly(parseFile('s.json', JSON.stringify([row]), {}, true).records), true);
});
