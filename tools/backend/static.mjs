// Executar só depois do build de demonstração. Não lê a base operacional.
import { readFile, writeFile, cp } from 'node:fs/promises';
import { renderModule } from './compile.mjs';
import config from '../../config.js';
import { indexing } from './indexing.mjs';

if (config.mode !== 'demo') throw Error('Ensaio disponível somente com exemplos fictícios.');
const directory = new URL('../../dist/', import.meta.url);
for (const name of ['main', 'components/layout', 'components/business-card', 'components/icons']) {
  const file = new URL('src/' + name + '.js', directory);
  await writeFile(file, renderModule(file.pathname, await readFile(file)));
}
await cp(new URL('node_modules/vue/dist/vue.runtime.global.prod.js', import.meta.url),
  new URL('vendor/vue.global.js', directory));
const policy = indexing('demo');
await writeFile(new URL('_headers', directory), `/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Robots-Tag: ${policy.robots}
  Cache-Control: no-cache
/public-data/*
  Cache-Control: no-store
`);
