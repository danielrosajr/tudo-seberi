import { assertLocal } from './environment.mjs';
assertLocal();
import { renderModule } from './compile.mjs';
import { localGate } from './http.mjs';
import { canGenerate, panelPort, markEnvironment } from './environment.mjs';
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
const port = panelPort;
const paths = new Map(
  Object.entries({
    '/src/components/business-card.js': '../../src/components/business-card.js',
    '/src/components/icons.js': '../../src/components/icons.js',
    '/src/data/navigation.js': '../../src/data/navigation.js',
    '/errors.js': '../../src/errors.js',
    '/': 'admin/index.html',
    '/vue.js': 'node_modules/vue/dist/vue.runtime.global.prod.js',
    '/logo.svg': '../../logo.svg',
    '/sdk.js': 'node_modules/@supabase/supabase-js/dist/umd/supabase.js',
    '/parse.js': 'parse.js',
    '/validation.js': 'validation.js',
    '/src/data/model.js': '../../src/data/model.js',
  }),
);
for (const file of [
  'support.js',
  'publication.js',
  'editorial.js',
  'retention.js',
  'review.js',
  'quick.js',
  'guide.js',
  'lessons.js',
  'terms.js',
  'hints.js',
  'intelligence.js',
  'main.js',
  'auth.js',
  'mfa.js',
  'api.js',
  'routes.js',
  'panel.js',
  'field.js',
  'offers.js',
  'batch.js',
  'registry.js',
  'assistant.js', 'matching.js', 'suggestions.js', 'merge.js',
  'profile.js',
  'work.js',
  'conflicts.js',
  'details.js',
  'importer.js',
  'style.css',
])
  paths.set('/' + file, 'admin/' + file);
function revision() {
  try {
    return execFileSync('git', ['rev-parse','--short=12','HEAD'], { encoding:'utf8', stdio:'pipe' }).trim();
  } catch { return 'local'; }
}
// A operação usa somente as RPCs privadas. A disponibilidade é verificada ao iniciar.
function operationalEditorial() {
  if (port !== 5174 || process.env.SEBERI_TEST) return false;
  try {
    const query = "select count(*)=2 and to_regclass('review.editorial_events') is not null " +
      "and to_regprocedure('public.editorial_read()') is not null from supabase_migrations.schema_migrations " +
      "where version in ('20261219000100','20261219000200')";
    return execFileSync('docker', ['--host','unix:///var/run/docker.sock','exec','supabase_db_tudo-seberi',
      'psql','-XqAt','-U','postgres','-c',query], {encoding:'utf8',stdio:'pipe',timeout:3000}).trim() === 't';
  } catch { return false; }
}
const editorial = canGenerate || operationalEditorial();
const publish = canGenerate ? (await import('./editorial/service.mjs')).distribution : null;
const media = mediaServer(env, settings, port);
const allowed = localGate(port, true);
createServer({ requestTimeout: 30000, headersTimeout: 10000 }, async (req, res) => {
  if (!allowed(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' blob:; script-src 'self'; connect-src 'self' " +
      settings.url +
      "; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  const path = req.url.split('?')[0];
  if (
    req.method === 'GET' &&
    req.headers.host === '127.0.0.1:' + port &&
    ['/health', '/version'].includes(path)
  ) {
    res.setHeader('Content-Type', 'application/json');
    const probe = async (path) => {
      try {
        return await fetch(settings.url + path, {
          headers: { apikey: settings.key },
          signal: AbortSignal.timeout(3000),
          redirect: 'error',
        });
      } catch {
        return null;
      }
    };
    if (path === '/health') {
      const [auth, storage, db] = await Promise.all(
        ['/auth/v1/health', '/storage/v1/status', '/rest/v1/rpc/app_contract'].map(probe),
      );
      return res.end(JSON.stringify({ Autenticação: !!auth?.ok, Storage: !!storage?.ok, Banco: !!db?.ok }));
    }
    const backend = await probe('/rest/v1/rpc/app_contract');
    if (!backend?.ok && backend?.status !== 404) {
      res.writeHead(503);
      return res.end();
    }
    const build = revision();
    return res.end(JSON.stringify({ build, front: 78, editorial, canGenerate, contract: backend.ok ? await backend.json() : null }));
  }
  if (path === '/editorial' && publish) return publish(req, res, settings, revision());
  if (path === '/media' && req.headers.host === '127.0.0.1:' + port) {
    try {
      return await media(req, res);
    } catch (e) {
      if (e.invalid) res.setHeader('X-Seberi-Error', 'TS604');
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
    res.end(renderModule(path, markEnvironment(path, data)));
  } catch {
    res.writeHead(500);
    res.end();
  }
}).listen(port, '127.0.0.1', () => console.log('Painel local em http://127.0.0.1:' + port + '/#/admin'));
