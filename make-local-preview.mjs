import { readFile, writeFile } from 'node:fs/promises';
// Arquivo HTML autocontido para testar localmente, sem servidor. Nunca publicar.
const csv = await readFile('private/estabelecimentos_preliminares.csv', 'utf8');
const config = {
  provider: 'csv',
  mode: 'development',
  city: 'Seberi',
  uf: 'RS',
  csvUrl: 'data:text/csv;base64,' + Buffer.from(csv).toString('base64'),
};
const files = [
  'src/data/model.js',
  'src/data/modes.js',
  'src/data/repository.js',
  'src/data/search.js',
  'src/data/navigation.js',
  'src/components/icons.js',
  'src/components/business-card.js',
  'src/components/layout.js',
  'src/main.js',
];
const js = await Promise.all(
  files.map(async (f) => (await readFile(f, 'utf8')).replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '')),
);
const license = await readFile('vendor/LICENSE-Vue.txt', 'utf8');
const css = await readFile('styles.css', 'utf8');
const vue = await readFile('vendor/vue.global.js', 'utf8');
const logo = 'data:image/svg+xml;base64,' + Buffer.from(await readFile('logo.svg')).toString('base64');
const scene = 'data:image/svg+xml;base64,' + Buffer.from(await readFile('cidade.svg')).toString('base64');
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
await writeFile(
  'Tudo_Seberi_PREVIA_LOCAL.html',
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tudo Seberi — Prévia local</title><style>${css}</style></head><body><div id="app">Carregando…</div><script>/* ${license} */
${safe(vue)}</script><script>${safe('const config=' + JSON.stringify(config) + ';\n' + js.join('\n').replaceAll('./logo.svg', logo).replaceAll('./cidade.svg', scene))}</script></body></html>`,
);
