// Executar somente na massa sintética. O EXPLAIN da RPC ocultaria seu plano interno.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

export function comparePlans(sql) {
  assert.match(process.env.TEST_PROJECT, /^seberi-test-[a-z0-9]+$/);
  const queries = ['20261215000900_quick', '20261219000100_quality'].map(file => {
    const source = readFileSync('../../supabase/migrations/' + file + '.sql', 'utf8')
      .split('create or replace function public.quality_page(')[1];
    return source.slice(source.indexOf(' with '), source.indexOf(' into result;'));
  });
  for (const filters of [{}, { area: 'Ensaios', state: 'aprovado', priority: 'Alta', missing: ['WhatsApp'] }]) {
    const pair = queries.map(q => q.replaceAll('filters', "('" + JSON.stringify(filters) + "'::jsonb)")
      .replaceAll('page_no', '1'));
    assert.equal(sql('select (' + pair[0] + ')=(' + pair[1] + ');'), 't');
    for (const [i, query] of pair.entries()) {
      const plan = JSON.parse(sql('explain (analyze,buffers,format json) ' + query))[0];
      const scans = [];
      function visit(node) {
        if (node['Relation Name']) scans.push([node['Relation Name'], node['Actual Loops']]);
        node.Plans?.forEach(visit);
      }
      visit(plan.Plan);
      console.log('Plano', filters.area || 'geral', i ? 'novo' : 'anterior',
        plan['Execution Time'], 'ms', plan.Plan['Shared Hit Blocks'], 'hits',
        scans.sort((a,b) => b[1]-a[1]).slice(0,3));
    }
  }
}
