import { apiPort } from './environment.mjs';
import { createClient } from '@supabase/supabase-js';
import { promisify } from 'node:util';
import { execFile, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
// O decodificador recebe apenas a imagem pelo stdin. Falhar fechado sem isolamento.
const execute = promisify(execFile);
async function decode(buffer) {
  const child = execute('/usr/bin/bwrap', [
    '--unshare-all', '--die-with-parent', '--new-session', '--cap-drop', 'ALL',
    '--ro-bind', '/usr', '/usr', '--symlink', 'usr/lib', '/lib',
    '--symlink', 'usr/lib64', '/lib64', '--dev', '/dev',
    '--ro-bind', fileURLToPath(new URL('./image.py', import.meta.url)), '/image.py',
    '/usr/bin/python3', '-I', '/image.py',
  ], { env: {}, encoding: 'buffer', timeout: 12000, maxBuffer: 12582912 });
  child.child.stdin.on('error', () => child.child.kill());
  child.child.stdin.end(buffer);
  return (await child).stdout;
}
export const bucket = 'commercial-local';
const project = process.env.TEST_PROJECT || 'tudo-seberi';
const quota = Math.min(8, Math.max(1, Number(process.env.PHOTO_COUNT) || 8));
const max = Math.min(12, Math.max(1, Number(process.env.PHOTO_MB) || 6)) * 1048576;
export function storage(env) {
  const url = 'http://127.0.0.1:' + apiPort;
  if (env.API_URL !== url) throw Error('API local necessária');
  return createClient(url, env.SECRET_KEY || env.SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (url, options) => fetch(url, { ...options, redirect: 'error' }) },
  }).storage;
}
function sql(input) {
  return execFileSync(
    'docker',
    [
      '--host',
      'unix:///var/run/docker.sock',
      'exec',
      '-i',
      'supabase_db_' + project,
      'psql',
      '-U',
      'postgres',
      '-XqAt',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input, encoding: 'utf8', timeout: 8000, stdio: 'pipe' },
  ).trim();
}
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const filename = (id) => id + '.webp';
export async function ensureBucket(client) {
  const { data } = await client.getBucket(bucket);
  if (data?.public) throw Error('Bucket precisa ser privado');
  if (!data) {
    const { error } = await client.createBucket(bucket, {
      public: false,
      allowedMimeTypes: ['image/webp'],
      fileSizeLimit: 12582912,
    });
    if (error) throw Error('Storage indisponível');
  }
}
export function mediaServer(env, settings, port) {
  const client = storage(env),
    files = client.from(bucket);
  async function clean() {
    const ids = sql(
      "select id from review.work where kind='foto' and (state='remover' or (state='reserva' and updated<now()-interval '1 hour')) limit 50",
    )
      .split('\n')
      .filter((x) => uuid.test(x));
    for (const id of ids) {
      const { error } = await files.remove([filename(id)]);
      if (!error)
        sql(
          "update review.work set state='removido',updated=now() where id='" +
            id +
            "' and state in ('reserva','remover')",
        );
    }
  }
  setInterval(() => clean().catch(() => {}), 3600000).unref();
  return async function media(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1:' + port);
    const id = url.searchParams.get('ficha'),
      asset = url.searchParams.get('asset'),
      slot = url.searchParams.get('slot'),
      previous = url.searchParams.get('previous') || null;
    if (!/^local-[a-f0-9-]{36}$/.test(id)) throw Error();
    const auth = req.headers.authorization;
    const rpc = async (name, args) => {
      if (!auth?.startsWith('Bearer ')) throw Error();
      const r = await fetch(settings.url + '/rest/v1/rpc/' + name, {
        method: 'POST',
        redirect: 'error',
        headers: { apikey: settings.key, Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      });
      if (!r.ok) throw Error();
      return r.json();
    };
    if (req.method === 'GET') {
      if (!uuid.test(asset)) throw Error();
      let map;
      if (auth) map = (await rpc('profile_edit', { ficha: id })).photos;
      else {
        const data = await fetch(settings.url + '/rest/v1/businesses?select=photos&id=eq.' + id, {
          redirect: 'error',
        });
        map = (await data.json())[0]?.photos;
      }
      if (!map || !Object.values(map).includes(asset)) throw Error();
      const { data } = await files.download(filename(asset));
      if (!data) throw Error();
      res.setHeader('Content-Type', 'image/webp');
      return res.end(Buffer.from(await data.arrayBuffer()));
    }
    if (
      req.headers.origin !== url.origin ||
      !['POST', 'DELETE'].includes(req.method) ||
      !/^(logo|capa|foto[1-8])$/.test(slot) ||
      (previous && !uuid.test(previous))
    )
      throw Error();
    const upload = req.method === 'POST';
    if (upload && Number(slot.slice(4)) > quota) throw Error();
    const { actor, session_id, aal } = await rpc('photo_access', { ficha: id });
    if (!uuid.test(actor) || !uuid.test(session_id) || !['aal1', 'aal2'].includes(aal)) throw Error();
    let key = null;
    if (upload) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > max) throw Object.assign(Error(), { invalid: true });
        chunks.push(chunk);
      }
      let image;
      try {
        image = await decode(Buffer.concat(chunks));
      } catch (e) {
        if (e.code === 42) throw Object.assign(Error(), { invalid: true });
        throw e;
      }
      await ensureBucket(client);
      key = (await rpc('photo_access', { ficha: id, reserve: true })).asset;
      if (!uuid.test(key)) throw Error();
      const { error } = await files.upload(filename(key), image, {
        contentType: 'image/webp',
        cacheControl: '0',
      });
      if (error) throw Error();
    }
    const arg = (v) => (v ? "'" + v + "'" : 'null');
    // Contexto emitido pela RPC após validação do token. Revalidar sob o bloqueio de escrita.
    const claims = JSON.stringify({ sub: actor, session_id, aal });
    sql(
      "begin; set local request.jwt.claims='" +
        claims +
        "'; select review.media_commit(" +
        [actor, id, slot, key, previous].map(arg).join(',') +
        ');commit;',
    );
    await clean().catch(() => {});
    res.end('ok');
  };
}
