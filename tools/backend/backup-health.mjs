import { readFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export async function recent(directory, now = Date.now()) {
  const log = await readFile(join(directory, 'resultados.log'), 'utf8');
  const match = log.trim().split('\n').at(-1).match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) verificado (\d{8}T\d{6}Z\.tsb)$/);
  if (!match) throw Error();
  const time = Date.parse(match[1]);
  const file = join(directory, match[2]);
  const encoded = Date.parse(match[2].replace(/(....)(..)(..T..)(..)(..)Z.tsb/, '$1-$2-$3:$4:$5Z'));
  const info = await lstat(file);
  if (!info.isFile() || info.mode & 0o077 || info.uid !== process.getuid() ||
      !(time <= now && now - time <= 86400000) || Math.abs(info.mtimeMs - time) > 60000 ||
      !(Math.abs(encoded - time) <= 60000))
    throw Error();
  return file;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const project = new Map([['operational','tudo-seberi'],['homolog','seberi-homolog']]).get(process.argv[2]);
    if (!project) throw Error();
    const file = await recent(join('private/backups/sealed', project));
    execFileSync(process.execPath, ['tools/backend/seal.mjs', 'verify', file], { stdio: 'ignore' });
    console.log('Última cópia autenticada nas últimas 24 horas.');
  } catch {
    console.error('TS-MON-001 · Confira o último backup, o horário, a chave e a integridade antes de confiar na cópia.');
    process.exitCode = 1;
  }
}
