import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { prepare } from '../../pilot/bundle.mjs';
import { active, activate, load, verify } from '../../pilot/releases.mjs';
import { check, hash, digest, contract } from '../../pilot/review.mjs';
import { editorialEnabled as editorial, panelPort } from '../environment.mjs';

const summary = m => m && ({
  version: digest(m), parent: m.parent, changes: m.changes,
  count: Object.keys(m.revisions).length, decisions: m.decisions,
  files: Object.keys(m.files).length, rollback: m.rollback,
});

async function build(state, previous, target, auth) {
  const source = { complete: true, records: [], grants: new Map(), images: new Map() };
  const decisions = {};
  const blocked = [];
  for (const card of state.cards) {
    const e = card.event, form = e?.form;
    const id = 'lab-' + card.id;
    if (e?.action !== 'aprovar' || e.revision !== card.revision || card.archived ||
        card.conflict || card.redundant || card.state !== 'aprovado' ||
        (form.expires && form.expires < state.today) || (target && target.decisions[id] !== e.seq)) {
      blocked.push({ id:card.id, name: card.nome, included: !!previous?.decisions[id] });
      continue;
    }
    const record = { id, status: 'aprovado', demo: true, publicar: true,
      verificacao: 'verificado', archived: false };
    for (const key of form.fields) {
      // O ensaio não replica números digitados nem oferece contato externo.
      record[key] = ['telefone','whatsapp'].includes(key) ? '(00) 0000-0000' : card[key];
    }
    if (form.rights) {
      const url = 'http://127.0.0.1:' + panelPort + '/media?' +
        new URLSearchParams({ ficha: card.id, asset: card.cover });
      const res = await fetch(url, { headers: { Authorization: auth }, redirect: 'error', signal: AbortSignal.timeout(8000) });
      check(res.ok);
      const bytes = Buffer.from(await res.arrayBuffer());
      check(hash(bytes) === form.imageHash);
      source.images.set(id, bytes);
    }
    source.records.push(record);
    source.grants.set(id, {
      contract, reviewed: true, publish: true, revision: digest(record), fields: form.fields,
      businessContacts: form.contacts ? ['telefone','whatsapp'] : [], index: form.index,
      rights: form.rights, cover: form.rights ? form.imageHash : null,
    });
    decisions[id] = e.seq;
  }
  const bundle = await prepare(source, previous, { lab: true, recode: true });
  Object.assign(bundle.manifest, { decisions, actor: state.actor, rollback: target ? digest(target) : null });
  bundle.token = digest(bundle.manifest);
  return { ...bundle, blocked };
}

export async function distribution(req, res, settings, buildId) {
  const origin = 'http://127.0.0.1:' + panelPort;
  const auth = req.headers.authorization;
  const fail = status => res.writeHead(status).end();
  if (!editorial || req.method !== 'POST' || req.headers.origin !== origin ||
      req.headers['content-type'] !== 'application/json' || !auth?.startsWith('Bearer ')) return fail(403);
  const root = join(process.env.SEBERI_TEST, 'distributions');
  const send = result => res.writeHead(200, { 'Content-Type':'application/json' }).end(JSON.stringify(result));
  const rpc = async name => {
    const response = await fetch(settings.url + '/rest/v1/rpc/' + name, {
      method:'POST', headers:{ apikey: settings.key, Authorization: auth, 'Content-Type':'application/json' },
      body:'{}', redirect:'error', signal:AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error('access');
    return response.json();
  };
  async function read() {
    const state = await rpc('editorial_read');
    check(state.contract === 'editorial-1' && await rpc('app_contract') === '20261216000100');
    return state;
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 8192) return fail(413);
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString());
    if (input.front !== 74 || input.build !== buildId || input.contract !== 'editorial-1') return fail(409);
    const state = await read();
    const current = await active(root);
    if (input.action === 'status') {
      const history = [];
      let cursor = current;
      while (cursor && history.length < 50) {
        const version = digest(cursor);
        const receipt = JSON.parse(await readFile(join(root, version, 'confirmation.json')));
        check(receipt.token === version);
        history.push({ ...summary(cursor), at: receipt.at });
        cursor = cursor.parent ? await load(root, cursor.parent) : null;
      }
      return send({ state, history });
    }
    if (input.action === 'verify') {
      check(current);
      await verify(root, current);
      return send(summary(current));
    }
    check(['preview','generate'].includes(input.action));
    let target = null;
    if (input.rollback) {
      check(current?.parent === input.rollback);
      target = await load(root, input.rollback);
      await verify(root, target);
    }
    if (input.action === 'preview') {
      const bundle = await build(state, current, target, auth);
      return send({ ...summary(bundle.manifest), preview: bundle.preview, blocked: bundle.blocked });
    }
    check(input.confirm === true && /^[a-f0-9]{64}$/.test(input.version));
    const saved = await activate(root, async previous => {
      const bundle = await build(await read(), previous, target, auth);
      // A recodificação pode demorar. Revalidar a sessão e todas as decisões após a montagem.
      const fresh = await read();
      check(digest(fresh) === digest(state));
      return bundle;
    }, input.version, 'todos');
    return send(summary(saved));
  } catch (error) {
    return fail(error.message === 'access' ? 403 : error.code === 'EEXIST' ? 423 : 409);
  }
}
