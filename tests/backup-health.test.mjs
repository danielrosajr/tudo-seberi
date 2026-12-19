import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { recent } from '../tools/backend/backup-health.mjs';

test('alerta para backup ausente, vencido, futuro ou falha posterior', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ts-backup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const time = '2026-12-19T00:00:00Z', now = Date.parse(time);
  const name = '20261219T000000Z.tsb', file = join(dir, name);
  const log = join(dir, 'resultados.log');
  await writeFile(log, time + ' verificado ' + name);
  await assert.rejects(recent(dir, now));
  await writeFile(file, 'sintético', { mode: 0o600 });
  await utimes(file, now / 1000, now / 1000);
  assert.equal(await recent(dir, now), file);
  await assert.rejects(recent(dir, now + 86400001));
  await assert.rejects(recent(dir, now - 1));
  await writeFile(log, time + ' falha');
  await assert.rejects(recent(dir, now));
});
