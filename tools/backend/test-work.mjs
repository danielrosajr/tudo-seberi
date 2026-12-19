import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bucket } from './media.mjs';
export async function testWork({ admin, member, reviewer, guest, ok, sql, readList, ficha, write, denied }) {
  const api = admin.api;
  const call = async (name, args) => ok(await api.rpc(name, args));
  const measure = async (label, fn) => {
    const t = performance.now();
    const v = await fn();
    console.log(label, (performance.now() - t).toFixed(1), 'ms');
    return v;
  };
  for (const client of [guest, member.api, reviewer.api]) {
    for (const [name, args] of Object.entries({
      manage_accounts: {},
      work_stats: {},
      save_work: { entry: {} },
      metric_list: {},
      work_list: { section: 'agenda' },
      profile_edit: { ficha },
      photo_access: { ficha },
    }))
      await denied(client.rpc(name, args));
  }
  const accounts = await call('manage_accounts');
  assert.ok(accounts.rows.length >= 3);
  const action = (target, action_name) =>
    api.rpc('manage_accounts', { target, action_name, reason: 'Teste controlado' });
  assert.ok((await action(admin.uid, 'Revogar papel')).error);
  ok(await action(reviewer.uid, 'Desativar'));
  assert.equal(ok(await reviewer.api.rpc('my_role')), 'member');
  assert.equal(sql("select count(*) from auth.sessions where user_id='" + reviewer.uid + "'"), '0');
  ok(await action(reviewer.uid, 'Revogar papel'));
  ok(await action(reviewer.uid, 'Reativar'));
  await denied(reviewer.api.rpc('review_queue'));
  console.log('OK acesso, bloqueio e sessões');
  const real = (await readList('fila', { base: 'real' })).rows;
  const candidate = real[0].id;
  const pair = (await readList('conflitos', { base: 'real' })).rows[0].id;
  const info = await measure('Comparação', () => call('resolve_pair', { pair }));
  const args = {
    pair,
    choice: 'mesmo',
    keep_id: candidate,
    fields: ['categoria'],
    reason: 'Ensaio de concorrência',
  };
  const a = await call('resolve_pair', args);
  sql("insert into review.roles(user_id,role_name) values('" + member.uid + "','admin')");
  const b = ok(await member.api.rpc('resolve_pair', args));
  const results = await Promise.all([
    api.rpc('resolve_pair', { ...args, confirmation: a.token }),
    member.api.rpc('resolve_pair', { ...args, confirmation: b.token }),
  ]);
  assert.equal(results.filter((x) => !x.error).length, 1);
  assert.equal((await readList('fila', { base: 'real', situacao: 'rejeitado' })).total, 1);
  const reopen = { pair, choice: 'reabrir', reason: 'Teste de correção' };
  await call('resolve_pair', { ...reopen, confirmation: (await call('resolve_pair', reopen)).token });
  assert.equal((await readList('fila', { base: 'real', situacao: 'pendente' })).total, 2);
  const stale = {
    operation: 'nota',
    entry: {
      id: candidate,
      versao: (await readList('fila', { id: candidate })).rows[0].versao,
      nota: 'Teste',
    },
  };
  assert.equal(
    (await Promise.all([api.rpc('panel_write', stale), member.api.rpc('panel_write', stale)])).filter(
      (r) => !r.error,
    ).length,
    1,
  );
  console.log('OK dois administradores concorrentes, resolução e recuperação');
  const save = (entry) => call('save_work', { entry });
  const event = {
    tipo: 'agenda',
    candidato: candidate,
    quando: '2020-04-02T09:00:00-03:00',
    data: { resumo: 'Retorno de teste', assunto: 'Retornar contato', prioridade: 'Alta' },
  };
  const id = await save(event);
  const day = await measure('Agenda', () =>
    call('work_list', { section: 'agenda', filters: { periodo: 'Atrasados' } }),
  );
  assert.equal(day.rows[0].id, id);
  const agenda = (assunto) =>
    call('work_list', {
      section: 'agenda',
      filters: { assunto, estado: 'ativo', periodo: 'Atrasados', q: day.rows[0].nome },
    });
  assert.equal((await agenda('Retornar contato')).rows[0].id, id);
  assert.equal((await agenda('Visitar estabelecimento')).total, 0);
  await save({ ...event, id, versao: day.rows[0].versao, estado: 'concluido' });
  const interaction = {
    tipo: 'interacao',
    candidato: candidate,
    data: { resumo: 'Ensaio', canal: 'Ligação', resultado: 'Solicitou retorno' },
  };
  const contact = await save(interaction);
  const history = await measure('Histórico comercial', () =>
    call('work_list', { section: 'empresa', filters: { id: candidate } }),
  );
  const row = history.rows.find((r) => r.id === contact);
  await save({ ...interaction, id: contact, versao: row.versao, estado: 'cancelado' });
  await save({
    tipo: 'contato',
    candidato: candidate,
    data: {
      resumo: 'teste@example.test',
      canal: 'E-mail',
      confirmado: 'sim',
      fonte: 'Ensaio',
      finalidade: 'Ensaio',
    },
  });
  const req = { tipo: 'pedido', ficha, data: { resumo: 'Correção fictícia', assunto: 'Reivindicação' } };
  const request = await save(req);
  const queue = await call('work_list', { section: 'pedido' });
  await save({
    ...req,
    id: request,
    versao: queue.rows[0].versao,
    estado: 'aprovado',
    data: { ...req.data, motivo: 'Triagem' },
  });
  assert.ok((await call('metric_list')).total > 0);
  await measure('Painel comercial', () => call('work_stats'));
  await measure('Kanban · cinco colunas', () =>
    Promise.all(
      ['Publicada', 'Pronta para publicar', 'Em verificação', 'Aguardando contato', 'Aguardando retorno'].map(
        (fase) => readList('fila', { fase }),
      ),
    ),
  );
  const draft = await call('profile_edit', { ficha });
  const changes = {
    horarios: { Segunda: '08:30-12:00, 13:00-17:00' },
    opcoes: { Entrega: 'Sim' },
    bairro: 'Interior',
  };
  assert.ok(
    (
      await api.rpc('profile_edit', {
        ficha,
        revision: draft.revision,
        changes: { ...changes, horarios: { Segunda: '12:00-08:00' } },
      })
    ).error,
  );
  await call('profile_edit', { ficha, revision: draft.revision, changes });
  const url = 'http://127.0.0.1:5274/media?ficha=' + ficha + '&slot=logo';
  const headers = {
    Origin: 'http://127.0.0.1:5274',
    Authorization: 'Bearer ' + ok(await api.auth.getSession()).session.access_token,
  };
  const image = execFileSync('python3', [
    '-c',
    "import sys; from PIL import Image; x=Image.Exif();x[270]='EXIF-TEST';Image.new('RGB',(240,130),'green').save(sys.stdout.buffer,format='JPEG',exif=x)",
  ]);
  const post = (body) => fetch(url, { method: 'POST', body, headers });
  assert.equal((await post('invalid')).status, 404);
  assert.equal((await measure('Upload sintético', () => post(image))).status, 200);
  const key = (await call('profile_edit', { ficha })).photos.logo;
  const target = url + '&asset=' + key;
  assert.equal((await fetch(target)).status, 404);
  assert.ok((await guest.storage.from(bucket).download(key + '.webp')).error);
  const priv = Buffer.from(await (await fetch(target, { headers })).arrayBuffer());
  assert.equal(priv.subarray(8, 12).toString(), 'WEBP');
  assert.ok(!priv.includes('EXIF-TEST'));
  await write('publicar', { id: ficha, autorizado: true });
  assert.equal((await measure('Imagem pública', () => fetch(target))).status, 200);
  const legacy = 'http://127.0.0.1:5275/comercio-antigo~' + ficha;
  const redirect = await fetch(legacy, { redirect: 'manual' });
  assert.equal(redirect.status, 308);
  const page = await fetch(new URL(redirect.headers.get('location'), legacy));
  assert.equal(page.status, 200);
  assert.match(page.headers.get('x-robots-tag'), /noindex/);
  assert.match(await page.text(), /<article><h1>/);
  await write('despublicar', { id: ficha });
  assert.equal((await fetch(page.url)).status, 404);
  assert.equal((await fetch(legacy)).status, 404);
  assert.equal((await fetch(target)).status, 404);
  const dir = mkdtempSync(join(tmpdir(), 'media-test-'));
  const backup = (mode) =>
    execFileSync(process.execPath, ['storage-backup.mjs', mode, dir], { stdio: 'pipe' });
  backup('backup');
  assert.equal((await fetch(url + '&previous=' + key, { method: 'DELETE', headers })).status, 200);
  backup('restore-test');
  if (process.env.TEST_RECOVERY === '1') assert.equal((await post(image)).status, 200);
  console.log('OK perfil, mídia privada, remoção, restauração e integridade');
}
