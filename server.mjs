import { profileDocument } from './tools/backend/indexing.mjs';
import {localGate} from './tools/backend/http.mjs';
import {assertLocal,panelPort,apiPort,markEnvironment} from './tools/backend/environment.mjs';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
const catalog = process.argv.includes('--catalog');
const published = process.argv.includes('--public');
assertLocal();
if (published && catalog) throw Error('Escolha apenas um modo local.');
const dir = resolve(root, published ? 'dist' : '.');
const port = catalog ? panelPort + 1 : Number(process.env.PORT || 5173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};
const allowed=localGate(port);
const compiler=catalog?await import('./tools/backend/compile.mjs'):null;
createServer({requestTimeout:30000,headersTimeout:10000},async (req, res) => {
  if(!allowed(req,res))return;
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path.includes('..') || path.includes('\\')) {
      res.writeHead(404);
      return res.end();
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405);
      return res.end();
    }
    if (catalog) {
      if (
        req.headers.host !== '127.0.0.1:' + port ||
        path.startsWith('/public-data/') ||
        path === '/preview-data.csv'
      ) {
        res.writeHead(404);
        return res.end();
      }
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      );
      res.setHeader('Cache-Control', 'no-store');
      if(path==='/vendor/vue.global.js'){
        res.setHeader('Content-Type',types['.js']);
        return res.end(await readFile(resolve(root,'tools/backend/node_modules/vue/dist/vue.runtime.global.prod.js')));
      }
      if (path === '/config.js') {
        res.setHeader('Content-Type', types['.js']);
        return res.end(
          "import base from '/base-config.js'; export default {...base,mode:'production',provider:'json',jsonUrl:'/catalog.json',localCatalog:true}",
        );
      }
      if(path==='/media'){
        const image=await fetch('http://127.0.0.1:'+panelPort+'/media'+new URL(req.url,'http://localhost').search,{redirect:'error', signal:AbortSignal.timeout(8000)});
        if(!image.ok)throw Error();
        res.setHeader('Content-Type','image/webp');return res.end(Buffer.from(await image.arrayBuffer()));
      }
      if (path.startsWith('/comercio-')) {
        const match = /^\/comercio-[a-z0-9-]{1,72}~([A-Za-z0-9_-]{1,100})$/.exec(path);
        if (match) {
          try {
            const response = await fetch('http://127.0.0.1:' + apiPort +
              '/rest/v1/businesses?select=id,nome,municipio,uf,categoria,descricao,publicar,verificacao' +
              '&publicar=eq.true&verificacao=eq.verificado&id=eq.' + match[1] + '&limit=1',
              { redirect: 'error', signal: AbortSignal.timeout(5000) });
            if (!response.ok) throw Error();
            const [row] = await response.json();
            const template = markEnvironment('/', await readFile(resolve(root, 'index.html'), 'utf8'));
            const page = row && profileDocument(template, row, 'local');
            if (page) {
              if (page.path !== path) {
                res.writeHead(308, { Location: page.path });
                return res.end();
              }
              res.setHeader('Content-Type', types['.html']);
              return res.end(page.html);
            }
          } catch {
            res.writeHead(503, { 'Retry-After': '60' });
            return res.end();
          }
        }
        res.writeHead(404, { 'Content-Type': types['.html'] });
        return res.end(await readFile(resolve(root, '404.html')));
      }
      if (path === '/catalog.json') {
        const rows = [];
        try {
          const signal = AbortSignal.timeout(12000);
          for (let offset = 0; ; offset += 500) {
            const response = await fetch(
              'http://127.0.0.1:' +
                apiPort +
                '/rest/v1/businesses?select=id,nome,categoria,municipio,uf,endereco,telefone,whatsapp,site,descricao,palavras_chave,produtos,servicos,publicar,verificacao,details,photos&publicar=eq.true&verificacao=eq.verificado&order=id.asc&limit=500&offset=' +
                offset,
              { redirect: 'error', signal },
            );
            if (!response.ok||offset>=50000) throw Error();
            const page = await response.json();
            rows.push(...page);
            if (page.length < 500) break;
          }
          res.setHeader('Content-Type', types['.json']);
          return res.end(JSON.stringify(rows));
        } catch {
          res.writeHead(503);
          return res.end();
        }
      }
    }
    if (!published && path === '/config.js') {
      res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store' });
      return res.end(
        "import base from '/base-config.js'; export default {...base, mode:'development', csvUrl:'/preview-data.csv'};",
      );
    }
    let relative = path === '/' ? 'index.html' : path.slice(1);
    if (!published && path === '/base-config.js') relative = 'config.js';
    else if (!published && path === '/preview-data.csv') {
      relative = 'private/estabelecimentos_preliminares.csv';
      try {
        await stat(resolve(dir, relative));
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
        relative = 'public-data/estabelecimentos_aprovados.csv';
      }
    } else if (
      !/^(index\.html|config\.js|styles\.css|logo\.svg|cidade\.svg|favicon\.svg|src\/[a-zA-Z0-9_./-]+\.js|vendor\/vue\.global\.js|public-data\/(demo\/)?[a-zA-Z0-9_-]+\.(csv|json))$/.test(
        relative,
      )
    ) {
      const page = await readFile(resolve(root,'404.html'));
      res.writeHead(404, { 'Content-Type': types['.html'] });
      return res.end(page);
    }
    const file = resolve(dir, relative);
    if (!file.startsWith(dir + sep) || !(await stat(file)).isFile()) throw Error('not found');
    res.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    const body=markEnvironment(path,await readFile(file));
    res.end(req.method === 'HEAD' ? undefined : catalog?compiler.renderModule(path,body):body);
  } catch {
    res.writeHead(404);
    res.end('Não encontrado');
  }
}).listen(port, '127.0.0.1', () =>
  console.log(
    catalog
      ? 'Catálogo local em http://127.0.0.1:' + port
      : `Tudo Seberi ${published ? '— versão pública' : '— prévia privada'}: http://localhost:${port}`,
  ),
);
