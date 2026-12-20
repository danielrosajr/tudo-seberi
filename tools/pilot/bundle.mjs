import { readFile } from 'node:fs/promises';
import { renderModule } from '../backend/compile.mjs';
import { decode } from '../backend/decode.mjs';
import { indexing, profileDocument } from '../backend/indexing.mjs';
import { review, hash, digest, compare, contract, check } from './review.mjs';

const root = new URL('../../', import.meta.url);
const assets = [
  'styles.css', 'logo.svg', 'cidade.svg', '404.html', 'vendor/LICENSE-Vue.txt',
  'src/main.js', 'src/errors.js', 'src/components/business-card.js', 'src/components/icons.js',
  'src/components/layout.js', 'src/data/model.js', 'src/data/modes.js', 'src/data/navigation.js',
  'src/data/search.js',
];
export const csp = "default-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
const read = name => readFile(new URL(name, root));

// Sem acesso à operação. O chamador fornece uma fotografia da revisão e as decisões vigentes.
export async function prepare(source, previous = null, { lab = false, indexingReleased = false, recode = false } = {}) {
  check(typeof lab === 'boolean' && (!previous || previous.contract === contract && previous.lab === lab));
  const entries = review(source, lab);
  const files = new Map();
  const put = (path, data) => files.set(path, Buffer.from(data));
  for (const path of assets) put(path, renderModule(path, await read(path)));
  put('src/data/repository.js', await read('src/data/static.js'));
  put('vendor/vue.global.js', await read('tools/backend/node_modules/vue/dist/vue.runtime.global.prod.js'));
  const settings = { provider: 'json', jsonUrl: '/catalog.json', staticCatalog: true, pilot: lab,
    mode: 'production', city: entries[0]?.row.municipio || '', uf: entries[0]?.row.uf || '' };
  put('config.js', 'export default ' + JSON.stringify(settings));
  const template = (await read('index.html')).toString();
  const indexed = !lab && indexingReleased === true;
  const policy = indexing('production', indexed, entries.map(({ row, index }) => ({ ...row, indexavel: index })));
  put('robots.txt', policy.text);
  if (policy.sitemap) put('sitemap.xml', policy.sitemap);
  put('index.html', indexed ? template.replace('noindex, nofollow', 'index, follow')
    .replace('<title>', '<link rel="canonical" href="' + policy.canonical + '"><title>') : template);
  put('_headers', `/*
  Cache-Control: no-store
  Content-Security-Policy: ${csp}
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Content-Type-Options: nosniff
${indexed ? '' : '  X-Robots-Tag: noindex, nofollow, noarchive'}
/catalog.json
  X-Robots-Tag: noindex, noarchive
/media/*
  X-Robots-Tag: noindex, noarchive
`);
  for (const { row, image, index } of entries) {
    if (image) {
      const illustration = lab && !recode;
      const bytes = illustration ? image : await decode(image);
      row.cover = '/media/' + hash(bytes) + (illustration ? '.svg' : '.webp');
      put(row.cover.slice(1), bytes);
    }
    const discoverable = indexed && index;
    const page = profileDocument(template, { ...row, indexavel: index },
      discoverable ? 'production' : 'local', discoverable);
    check(page);
    let html = page.html;
    if (discoverable && row.cover) html = html.replace('</head>',
      '<meta property="og:image" content="' + policy.canonical + row.cover.slice(1) + '"></head>');
    put(page.path.slice(1) + '.html', html);
  }
  put('catalog.json', JSON.stringify(entries.map(entry => entry.row)));
  const manifest = {
    contract, lab, parent: previous ? digest(previous) : null,
    ...compare(entries, previous?.revisions),
    files: Object.fromEntries([...files].map(([path, bytes]) => [path, hash(bytes)])),
  };
  const token = digest(manifest);
  return { files, manifest, token, preview: entries.map(({ row }) => row) };
}

// Confirmar todo o lote ou cada alteração explicitamente, inclusive retiradas.
export function confirm(bundle, token, choices) {
  const ids = bundle.manifest.changes.map(change => change.id).sort();
  check(token === digest(bundle.manifest) && token === bundle.token &&
    (choices === 'todos' || (Array.isArray(choices) && ids.length && digest([...choices].sort()) === digest(ids))));
  check(bundle.files.size === Object.keys(bundle.manifest.files).length);
  for (const [path, data] of bundle.files) check(hash(data) === bundle.manifest.files[path]);
}
