import { mkdir, readFile, writeFile, rename, realpath, mkdtemp, rmdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { check, hash, digest, contract } from './review.mjs';
import { confirm } from './bundle.mjs';

export async function active(root) {
  let version;
  try {
    version = await readFile(join(root, 'current'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  return load(root, version);
}

export async function load(root, version) {
  check(/^[0-9a-f]{64}$/.test(version));
  const dir = join(root, version);
  check(await realpath(dir) === resolve(dir));
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json')));
  check(manifest.contract === contract && digest(manifest) === version);
  return manifest;
}

export async function verifiedFile(root, manifest, path) {
  check(Object.hasOwn(manifest.files, path) && !path.includes('..') && !path.startsWith('/'));
  const file = join(root, digest(manifest), 'site', path);
  check(await realpath(file) === resolve(file));
  const bytes = await readFile(file);
  check(hash(bytes) === manifest.files[path]);
  return bytes;
}

export async function verify(root, manifest) {
  const site = join(root, digest(manifest), 'site');
  let count = 0;
  async function visit(dir = '') {
    for (const file of await readdir(join(site, dir), { withFileTypes: true })) {
      check(!file.isSymbolicLink());
      const path = dir + file.name;
      if (file.isDirectory()) await visit(path + '/');
      else {
        check(file.isFile());
        await verifiedFile(root, manifest, path);
        count++;
      }
    }
  }
  await visit();
  check(count === Object.keys(manifest.files).length);
}

// Escritor único. Cada versão aponta para o manifesto anterior. A troca do ponteiro é atômica.
export async function activate(root, rebuild, token, choices) {
  await mkdir(root, { recursive: true, mode: 0o700 });
  check(await realpath(root) === resolve(root));
  const lock = join(root, 'lock');
  await mkdir(lock);
  try {
    const current = await active(root);
    if (current && digest(current) === token) {
      await verify(root, current);
      return current;
    }
    const bundle = await rebuild(current);
    confirm(bundle, token, choices);
    check(bundle.manifest.parent === (current ? digest(current) : null));
    // Se faltou energia após o rename da versão, reutilizar apenas a cópia íntegra.
    let existing;
    try {
      existing = await load(root, token);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (!existing) await stage(root, token, bundle, choices);
    const saved = await load(root, token);
    await verify(root, saved);
    const confirmAgain = await rebuild(current);
    confirm(confirmAgain, token, choices);
    await writeFile(join(lock, 'next'), token);
    await rename(join(lock, 'next'), join(root, 'current'));
    return saved;
  } finally {
    await rmdir(lock);
  }
}

async function stage(root, token, bundle, choices) {
  const temp = await mkdtemp(join(root, '.stage-'));
  const site = join(temp, 'site');
  for (const [path, bytes] of bundle.files) {
    check(/^[\w.~/\-]+$/.test(path) && !path.includes('..') && !path.startsWith('/'));
    const file = join(site, path);
    await mkdir(resolve(file, '..'), { recursive: true });
    await writeFile(file, bytes, { flag: 'wx' });
  }
  await writeFile(join(temp, 'manifest.json'), JSON.stringify(bundle.manifest));
  await writeFile(join(temp, 'confirmation.json'), JSON.stringify({
    at: new Date().toISOString(), token, choices,
  }));
  await rename(temp, join(root, token));
}
