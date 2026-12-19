import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { extname } from 'node:path';
import { assertLocal } from '../backend/environment.mjs';
import { localGate } from '../backend/http.mjs';
import { active, verifiedFile } from './releases.mjs';
import { catalogGateway } from './gateway.mjs';
import { csp } from './bundle.mjs';

assertLocal();
const root = fileURLToPath(new URL('../../private/piloto-73', import.meta.url));
const gate = localGate(5475, true);
const catalog = catalogGateway('http://127.0.0.1:5475', async () => {
  const manifest = await active(root);
  if (!manifest?.lab) throw Error();
  return verifiedFile(root, manifest, 'catalog.json');
});
const types = { '.html':'text/html', '.js':'text/javascript',
  '.svg':'image/svg+xml', '.css':'text/css' };
createServer(async (req, res) => {
  if (!gate(req, res)) return;
  res.setHeader('Content-Security-Policy', csp);
  if (req.url.startsWith('/catalog.json')) return catalog(req, res);
  if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
  try {
    const manifest = await active(root);
    if (!manifest?.lab) throw Error();
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    const file = path === '/' ? 'index.html' :
      /^\/comercio-[a-z0-9-]+~[a-z0-9_-]+$/.test(path) ? path.slice(1) + '.html' : path.slice(1);
    const type = types[extname(file)];
    if (!type || !Object.hasOwn(manifest.files, file) || (file.startsWith('comercio-') && path.endsWith('.html'))) {
      return res.writeHead(404, { 'Content-Type':'text/html; charset=utf-8' })
        .end(await verifiedFile(root, manifest, '404.html'));
    }
    const body = await verifiedFile(root, manifest, file);
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(body);
  } catch {
    if (!res.headersSent) res.writeHead(503, { 'Retry-After': '60' });
    res.end();
  }
}).listen(5475, '127.0.0.1', () => console.log('Piloto fictício em http://127.0.0.1:5475'));
