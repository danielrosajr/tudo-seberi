import {assertLocal} from './environment.mjs';
assertLocal();
import { execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { storage, bucket, ensureBucket } from './media.mjs';
const [mode, path] = process.argv.slice(2);
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex');
const files = path + '/media';
const key = /^[0-9a-f-]{36}\.webp$/;
async function run() {
  if (!path) throw Error();
  const isolated = process.env.SEBERI_TEST;
  let client;
  if (mode !== 'verify') {
    const env = parseEnv(
      execFileSync(
        new URL('node_modules/.bin/supabase', import.meta.url).pathname,
        [...(isolated ? ['--workdir', isolated] : []), 'status', '-o', 'env'],
        { encoding: 'utf8', stdio: 'pipe' },
      ),
    );
    client = storage(env);
  }
  if (mode === 'backup') {
    await mkdir(files, { mode: 0o700 });
    const manifest = {};
    const { data, error } = await client.listBuckets();
    if (error) throw Error();
    if (data.some((b) => b.id === bucket)) {
      const store = client.from(bucket);
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await store.list('', {
          offset,
          limit: 100,
          sortBy: { column: 'name', order: 'asc' },
        });
        if (error) throw Error();
        for (const { name } of data) {
          if (!key.test(name)) throw Error();
          const buffer = Buffer.from(await (await store.download(name)).data.arrayBuffer());
          await writeFile(files + '/' + name, buffer, { mode: 0o600, flag: 'wx' });
          manifest[name] = hash(buffer);
        }
        if (data.length < 100) break;
      }
    }
    await writeFile(files + '/manifest.json', JSON.stringify(manifest), { mode: 0o600, flag: 'wx' });
  }
  const entries = Object.entries(JSON.parse(await readFile(files + '/manifest.json', 'utf8')));
  if (mode === 'restore-test') {
    if (!isolated || !/^seberi-test-/.test(process.env.TEST_PROJECT || '')) throw Error();
    await ensureBucket(client);
  }
  for (const [name, digest] of entries) {
    if (!key.test(name)) throw Error();
    const image = await readFile(files + '/' + name);
    if (hash(image) !== digest) throw Error();
    if (mode === 'restore-test') {
      const store = client.from(bucket);
      const { error } = await store.upload(name, image, { contentType: 'image/webp', upsert: false });
      if (error || hash(Buffer.from(await (await store.download(name)).data.arrayBuffer())) !== digest)
        throw Error();
    }
  }
  console.log('Storage ·', mode, entries.length, 'arquivos verificados');
}
run().catch(() => {
  console.error('Falha na cópia ou verificação de mídia local');
  process.exitCode = 1;
});
