import { mediaServer } from './media.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { localSettings } from './local.mjs';
const env = parseEnv(
  execFileSync(
    'supabase',
    [...(process.env.SEBERI_TEST ? ['--workdir', process.env.SEBERI_TEST] : []), 'status', '-o', 'env'],
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  ),
);
const settings = localSettings({ SUPABASE_URL: env.API_URL, SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY });
const port = process.env.SEBERI_TEST ? 5274 : 5174;
const paths = new Map(
  Object.entries({
    '/': 'admin/index.html',
    '/vue.js': '../../vendor/vue.global.js',
    '/logo.svg': '../../logo.svg',
    '/sdk.js': 'node_modules/@supabase/supabase-js/dist/umd/supabase.js',
    '/parse.js': 'parse.js',
    '/validation.js': 'validation.js',
    '/src/data/model.js': '../../src/data/model.js',
  }),
);
for (const file of [
  'main.js',
  'auth.js',
  'api.js',
  'routes.js',
  'panel.js',
  'field.js',
  'offers.js',
  'batch.js',
  'registry.js',
  'profile.js',
  'work.js',
  'conflicts.js',
  'details.js',
  'importer.js',
  'style.css',
])
  paths.set('/' + file, 'admin/' + file);
const media = mediaServer(env, settings, port);
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' blob:; script-src 'self' 'unsafe-eval'; connect-src 'self' " +
      settings.url +
      "; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  const path = req.url.split('?')[0];
  if (path === '/media' && req.headers.host === '127.0.0.1:' + port) {
    try {
      return await media(req, res);
    } catch {
      res.writeHead(404);
      return res.end();
    }
  }
  if (
    req.headers.host !== '127.0.0.1:' + port ||
    req.method !== 'GET' ||
    (!paths.has(path) && path !== '/settings')
  ) {
    res.writeHead(404);
    return res.end();
  }
  try {
    const data =
      path === '/settings'
        ? JSON.stringify(settings)
        : await readFile(new URL(paths.get(path), import.meta.url));
    res.setHeader(
      'Content-Type',
      (path === '/'
        ? 'text/html'
        : path.endsWith('.css')
          ? 'text/css'
          : path.endsWith('.svg')
            ? 'image/svg+xml'
            : path === '/settings'
              ? 'application/json'
              : 'text/javascript') + '; charset=utf-8',
    );
    res.end(data);
  } catch {
    res.writeHead(500);
    res.end();
  }
}).listen(port, '127.0.0.1', () => console.log('Painel local em http://127.0.0.1:' + port + '/#/admin'));
