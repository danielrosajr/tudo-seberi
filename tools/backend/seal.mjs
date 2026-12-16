// TS71 + nonce aleatório + bytes cifrados + etiqueta de autenticação.
// A saída em claro só é liberada ao chamador após validar a etiqueta.
import { createReadStream, createWriteStream } from 'node:fs';
import { open, readFile, stat, unlink, rename } from 'node:fs/promises';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Writable } from 'node:stream';
const [op, source, dest] = process.argv.slice(2);
const keyfile = process.env.SEBERI_BACKUP_KEY;
async function run() {
  const st = await stat(keyfile);
  if (!st.isFile() || st.uid !== process.getuid() || st.mode & 0o077 || st.size !== 32) throw Error();
  const key = await readFile(keyfile);
  const magic = Buffer.from('TS71');
  if (op === 'seal') {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    const out = createWriteStream(dest, { flags: 'wx', mode: 0o600 });
    out.write(Buffer.concat([magic, nonce]));
    await pipeline(createReadStream(source), cipher, out, { end: false });
    out.end(cipher.getAuthTag());
    await new Promise((resolve, reject) => {
      out.on('close', resolve);
      out.on('error', reject);
    });
    return;
  }
  if (!['verify', 'open'].includes(op)) throw Error();
  const f = await open(source);
  const { size } = await f.stat();
  const header = Buffer.alloc(16),
    tag = Buffer.alloc(16);
  await f.read(header, 0, 16, 0);
  await f.read(tag, 0, 16, size - 16);
  if (size <= 32 || !header.subarray(0, 4).equals(magic)) throw Error();
  const decrypt = createDecipheriv('aes-256-gcm', key, header.subarray(4));
  decrypt.setAuthTag(tag);
  const tmp = dest + '.' + randomBytes(10).toString('hex');
  const output =
    op === 'verify'
      ? new Writable({
          write(chunk, encoding, done) {
            done();
          },
        })
      : createWriteStream(tmp, { flags: 'wx', mode: 0o600 });
  try {
    await pipeline(f.createReadStream({ start: 16, end: size - 17 }), decrypt, output);
    if (op === 'open') await rename(tmp, dest);
  } catch (e) {
    if (op === 'open') await unlink(tmp).catch(() => {});
    throw e;
  }
}
run().catch(() => {
  console.error('Falha de integridade, chave ou acesso ao arquivo protegido.');
  process.exitCode = 1;
});
