import { cp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { parseCsv, validateRows } from './src/data/model.js';
import { demoPath, selectRows } from './src/data/modes.js';
import config from './config.js';
if (config.mode !== 'demo') throw Error('Build exclusivo da demonstração. Use a preparação controlada do catálogo.');
// Distribuição explícita: nunca copiar private, testes, configurações locais ou CSV bruto.
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const p of [
  'index.html',
  'styles.css',
  'logo.svg',
  'cidade.svg',
  'src/main.js',
  'src/errors.js',
  'src/components/business-card.js',
  'src/components/icons.js',
  'src/components/layout.js',
  'src/data/model.js',
  'src/data/modes.js',
  'src/data/navigation.js',
  'src/data/repository.js',
  'src/data/search.js',
  'vendor/vue.global.js',
  'vendor/LICENSE-Vue.txt',
])
  await cp(p, 'dist/' + p);
const settings = { mode: 'demo', provider: 'csv', city: config.city || '', uf: config.uf || '' };
await writeFile('dist/config.js', 'export default ' + JSON.stringify(settings));
const missing = await readFile('404.html', 'utf8');
await writeFile('dist/404.html', missing.replace('href="/"', 'href="/tudo-seberi/"'));
await writeFile('dist/robots.txt', 'User-agent: *\nDisallow: /\n');
{
  const html = await readFile('index.html', 'utf8');
  await writeFile('dist/index.html', html.replace('Guia de comércios e serviços de Seberi, RS.', 'Demonstração com estabelecimentos fictícios.'));
}
await mkdir('dist/public-data', { recursive: true });
{
  const csv = await readFile(demoPath, 'utf8');
  const raw = parseCsv(csv);
  const allowed = new Set([
    'id',
    'nome',
    'categoria',
    'municipio',
    'uf',
    'endereco',
    'telefone',
    'whatsapp',
    'site',
    'descricao',
    'palavras_chave',
    'produtos',
    'servicos',
    'publicar',
    'verificacao',
    'demo',
  ]);
  if (!raw.length || Object.keys(raw[0]).some((k) => !allowed.has(k)))
    throw Error('Esquema de demonstração inválido.');
  const demo = selectRows(validateRows(raw), config.mode);
  await mkdir('dist/public-data/demo');
  await writeFile('dist/' + demoPath, csv);
  console.log('Demonstração:', demo.length, 'exemplos fictícios.');
}
