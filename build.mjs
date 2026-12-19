import { cp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { parseCsv, validateRows } from './src/data/model.js';
import { demoPath, selectRows } from './src/data/modes.js';
import config from './config.js';
if (!['demo', 'production'].includes(config.mode)) throw Error('Modo local não publicável.');
// Distribuição explícita: nunca copiar private, testes, configurações locais ou CSV bruto.
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const p of [
  'index.html',
  'config.js',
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
const demo = config.mode === 'demo';
const missing = await readFile('404.html', 'utf8');
await writeFile('dist/404.html', demo ? missing.replace('href="/"', 'href="/tudo-seberi/"') : missing);
await writeFile('dist/robots.txt', 'User-agent: *\nDisallow: /\n');
if (demo) {
  const html = await readFile('index.html', 'utf8');
  await writeFile('dist/index.html', html.replace('Guia de comércios e serviços de Seberi, RS.', 'Demonstração com estabelecimentos fictícios.'));
}
await mkdir('dist/public-data', { recursive: true });
if (config.mode === 'demo') {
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
} else {
  const source = await readFile('public-data/estabelecimentos_aprovados.csv', 'utf8');
  const rows = selectRows(validateRows(parseCsv(source)), config.mode);
  const publicRows = rows.map(
    ({
      id,
      name,
      categories,
      city,
      uf,
      address,
      phone,
      whatsapp,
      website,
      description,
      keywords,
      products,
      services,
    }) => ({
      id,
      nome: name,
      categoria: categories.join('|'),
      municipio: city,
      uf,
      endereco: address,
      telefone: phone,
      whatsapp,
      site: website,
      descricao: description,
      palavras_chave: keywords.join('|'),
      produtos: products.join('|'),
      servicos: services.join('|'),
      publicar: 'true',
      verificacao: 'verificado',
    }),
  );
  const headers = [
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
  ];
  const quote = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"';
  await writeFile(
    'dist/public-data/estabelecimentos_aprovados.csv',
    headers.join(',') + '\n' + publicRows.map((r) => headers.map((h) => quote(r[h])).join(',')).join('\n'),
  );
  await writeFile('dist/public-data/estabelecimentos_aprovados.json', JSON.stringify(publicRows, null, 2));
  console.log(
    `dist/ pronto: ${rows.length} registros aprovados e verificados. Nenhum CSV preliminar foi incluído.`,
  );
}
