import assert from 'node:assert/strict';
export async function exercise({ sql, admin, ok, guest }) {
  if (!process.env.TEST_PROJECT?.startsWith('seberi-test-')) throw Error();
  // Massa de ensaio restrita à pilha descartável. Simula o contrato privado sem dados reais.
  sql(`set request.jwt.claim.sub='${admin.uid}';
 with b as (insert into review.batches(fingerprint,total,kind) values('ensaio-61',2000,'real') returning id)
 insert into review.candidates(source_id,batch_id,payload,match_key)
 select 'ensaio-'||i,b.id,jsonb_build_object('nome','Loja simulada '||i,'nome_fantasia','Marca simulada '||i,'categoria','Ensaios','prioridade','Alta','origem','Simulação','municipio','Cidade modelo','uf','RS'),'ensaio-'||i from b,generate_series(1,2000) i;
 insert into review.duplicates(batch_id,incoming_id,existing_id,reason,incoming)
 select batch_id,source_id,'ensaio-'||(split_part(source_id,'-',2)::int+1),'nome',payload from review.candidates where source_id like 'ensaio-%' and split_part(source_id,'-',2)::int between 1 and 127;`);
  async function measure(label, name, args) {
    const start = performance.now();
    const result = ok(await admin.api.rpc(name, args));
    console.log(label, (performance.now() - start).toFixed(1), 'ms');
    return result;
  }
  const criteria = { priority: 'Alta', area: 'Ensaios', drafts: true };
  const preview = () => measure('Prévia', 'smart_batch', { criteria });
  const first = await preview();
  assert.equal(first.selected, 1872);
  assert.equal(first.rows.length, 25);
  const pairs = await measure('Análise de pares', 'pair_batch', {});
  assert.equal(pairs.eligible, 0);
  assert.ok(pairs.total >= 127);
  assert.equal(
    (
      await admin.api.rpc('smart_batch', {
        criteria,
        omitted: [first.rows[0].ticket],
        confirmation: first.token,
      })
    ).error.code,
    'TS601',
  );
  assert.equal(
    ok(await admin.api.rpc('smart_batch', { criteria, only_marked: true, omitted: [first.rows[0].ticket] }))
      .selected,
    1,
  );
  const args = { criteria, confirmation: first.token };
  const before = ok(await guest.from('businesses').select('id')).length;
  const applied = await measure('Aprovação e rascunhos', 'smart_batch', args);
  assert.equal(applied.drafts, 1872);
  const reports = ok(await admin.api.rpc('batch_reports', { batch: applied.batch }));
  assert.equal(reports.rows[0].reason, 'Rascunho criado');
  assert.equal(
    (
      await admin.api.rpc('undo_approval', {
        batch: applied.batch,
        person: reports.rows[0].ticket,
        reason: 'Teste protegido',
      })
    ).error.code,
    'TS603',
  );
  assert.ok(ok(await admin.api.rpc('smart_batch', args)).repeated);
  assert.equal((await preview()).eligible, 0);
  assert.equal(ok(await guest.from('businesses').select('id')).length, before);
  const filters = { area: 'Ensaios', state: 'aprovado', priority: 'Alta', missing: ['WhatsApp'] };
  if (process.env.TEST_PLANS === '1') (await import('./quality-plan.mjs')).comparePlans(sql);
  for (const [name, f, page_no] of [
    ['Painel de qualidade', {}, 1],
    ['Filtros e tabela', filters, 2],
    ['Pesquisa e fila', { ...filters, q: 'simulada', action: 'Encontrar telefone' }, 5],
  ]) {
    const v = await measure(name, 'quality_page', { filters: f, page_no });
    assert.equal(v.rows.length, 25);
    if (f.area) {
      assert.equal(v.total, 1872);
      assert.equal(v.rows[0].profile, 50);
    }
    if (page_no === 2) {
      const r = v.rows[0],
        check = {
          person: r.ticket,
          field_name: 'WhatsApp',
          decision: 'Não se aplica',
          source_note: 'Fonte simulada',
          revision_seen: r.revision,
          version_seen: null,
        };
      const edit = { ...check, decision: 'Confirmada', new_value: '5555999991234' };
      const read = async () =>
        ok(await admin.api.rpc('quality_page', { filters: { person: r.ticket } })).rows[0];
      assert.ok((await admin.api.rpc('quick_edit', { ...edit, new_value: 'abc' })).error);
      assert.ok(ok(await admin.api.rpc('check_field', check)));
      assert.equal((await admin.api.rpc('quick_edit', edit)).error.code, 'TS606');
      assert.equal((await read()).values.whatsapp || '', '');
      assert.equal((await admin.api.rpc('check_field', check)).error.code, 'TS606');
      assert.equal(
        ok(await admin.api.rpc('quality_page', { filters: { person: r.ticket } })).rows[0].checks.WhatsApp
          .status,
        'Não se aplica',
      );
      edit.version_seen = (await read()).checks.WhatsApp.version;
      assert.ok(ok(await admin.api.rpc('quick_edit', edit)));
      const changed = await read();
      assert.equal(changed.values.whatsapp, edit.new_value);
      assert.equal(changed.checks.WhatsApp.status, 'Confirmada');
      assert.ok(!changed.pending.includes('WhatsApp'));
      assert.equal(ok(await admin.api.rpc('quality_page', { filters })).total, 1871);
      assert.ok(changed.profile > r.profile);
      assert.equal((await admin.api.rpc('quick_edit', edit)).error.code, 'TS606');
      assert.ok(
        ok(
          await admin.api.rpc('quick_edit', {
            ...edit,
            field_name: 'Horários',
            new_value: { Segunda: 'Fechado' },
            revision_seen: changed.revision,
            version_seen: null,
          }),
        ),
      );
      assert.equal((await read()).values.horarios.Segunda, 'Fechado');
      // A revisão da ficha venceu a avaliação anterior, mesmo com o valor ainda presente.
      assert.equal((await read()).checks.WhatsApp.status, 'Desatualizada');
    }
  }
  if (process.env.TEST_BROWSER) await (await import('./test-browser.mjs')).quickBrowser(admin);
}
