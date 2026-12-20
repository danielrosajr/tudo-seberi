// A cadeia ativa é a única fonte de versões. Não copiar rascunhos, chaves ou pastas órfãs.
import { readFile, writeFile, mkdir, realpath, lstat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { load, verifiedFile, verify } from '../../pilot/releases.mjs';
import { check } from '../../pilot/review.mjs';

async function regular(path) {
  check(await realpath(path) === resolve(path) && (await lstat(path)).isFile());
  return readFile(path);
}
async function chain(root, dest, approvals) {
  const pointer = join(root,'current');
  let version;
  try { version = (await regular(pointer)).toString(); }
  catch (e) {
    if (e.code !== 'ENOENT') throw e;
    // Não aceitar um diretório de versões existente sem ponteiro.
    try { await lstat(root); } catch (err) { if (err.code === 'ENOENT') return 0; throw err; }
    throw e;
  }
  const current = version, seen = new Set();
  check(/^[0-9a-f]{64}$/.test(version));
  while (version !== null) {
    check(!seen.has(version) && /^[0-9a-f]{64}$/.test(version));
    seen.add(version);
    const src = join(root,version);
    const body = await regular(join(src,'manifest.json'));
    const manifest = await load(root,version);
    const receipt = await regular(join(src,'confirmation.json'));
    check(JSON.parse(receipt).token === version);
    check(Object.keys(manifest.revisions).length === Object.keys(manifest.decisions).length);
    for (const id of Object.keys(manifest.revisions)) {
      const listing = manifest.lab ? id.slice(4) : id;
      check((!manifest.lab || id.startsWith('lab-')) && approvals.has(JSON.stringify([listing,manifest.decisions[id]])));
    }
    await verify(root,manifest);
    if (dest) {
      const dir = join(dest,version);
      await mkdir(join(dir,'site'),{recursive:true,mode:0o700});
      for (const path of Object.keys(manifest.files)) {
        const bytes = await verifiedFile(root,manifest,path);
        const file = join(dir,'site',path);
        await mkdir(join(file,'..'),{recursive:true,mode:0o700});
        await writeFile(file,bytes,{flag:'wx'});
      }
      await writeFile(join(dir,'manifest.json'),body,{flag:'wx'});
      await writeFile(join(dir,'confirmation.json'),receipt,{flag:'wx'});
    }
    version = manifest.parent;
  }
  if (dest) await writeFile(join(dest,'current'),current,{flag:'wx'});
  return seen.size;
}

async function main() {
  const [mode, source, decisionFile, dest] = process.argv.slice(2);
  check(mode === 'verify' ? !dest : mode === 'copy' && dest);
  const input = JSON.parse(await readFile(decisionFile,'utf8'));
  const approvals = new Set(input.map(pair=>JSON.stringify(pair)));
  const count = await chain(source,dest,approvals);
  if (dest) check(count === await chain(dest,null,approvals));
  console.log('Distribuições verificadas ·',count);
}
main().catch(()=>{ console.error('Falha na cadeia de distribuições ou nas decisões de origem.'); process.exitCode=1; });
