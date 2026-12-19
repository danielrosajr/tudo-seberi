import test from 'node:test';
import assert from 'node:assert/strict';
import { draftWindow } from '../tools/backend/admin/retention.js';
import { indexing } from '../tools/backend/indexing.mjs';
import { localGate } from '../tools/backend/http.mjs';

test('retomada em memória limitada por conta, papel, saída e prazo mesmo com aba suspensa', (t) => {
  let clock = 0;
  t.mock.method(Date, 'now', () => clock);
  const state = { generation: 0 };
  const drafts = draftWindow(state);
  drafts.resume('a-admin');
  drafts.suspend();
  drafts.resume('a-admin');
  assert.equal(state.generation, 0);
  drafts.suspend();
  drafts.resume('b-admin');
  drafts.resume('b-reviewer');
  assert.equal(state.generation, 2);
  drafts.suspend();
  clock += 15 * 60000;
  drafts.resume('b-reviewer');
  assert.equal(state.generation, 3);
  drafts.discard();
  assert.equal(state.owner, '');
});

test('sitemap só na liberação explícita do domínio definitivo', () => {
  for (const mode of ['demo','admin','homolog','development','']) {
    assert.match(indexing(mode,true).robots, /noindex/);
    assert.equal(indexing(mode,true).sitemap, undefined);
  }
  assert.equal(indexing('production').sitemap, undefined);
  assert.match(indexing('production',true).sitemap, /<loc>https:\/\/tudoseberi\.com\.br\/<\/loc>/);
});

test('robôs, caminho codificado e limite do catálogo', () => {
  const gate = localGate(5275);
  const headers = {};
  const res = { setHeader(k,v){ headers[k]=v; }, writeHead(n){ this.status=n; }, end(v){this.body=v;} };
  const req = { headers:{host:'127.0.0.1:5275'},method:'GET',url:'/robots.txt' };
  assert.equal(gate(req,res),false);
  assert.match(res.body,/Disallow/);
  assert.match(headers['X-Robots-Tag'],/noindex/);
  req.url = '/catalog.json';
  for (let i=0;i<180;i++) assert.ok(gate(req,res));
  req.url = '/%63atalog.json?extra';
  assert.equal(gate(req,res),false);
  assert.equal(res.status,429);
});
