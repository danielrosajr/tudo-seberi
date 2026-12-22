import { check, failure, persist } from './support.js';
await check();
setInterval(() => check(), 60000);
window.addEventListener('focus', () => check());
const { url, key } = await (await fetch('/settings')).json();
export const client = supabase.createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});
persist(async (event_data) => {
  const { data, error } = await client.rpc('support_log', { event_data });
  if (error) throw Error();
  return data;
});
export async function rpc(name, args = {}) {
  const write = name==='assistant_progress' ? !!args.target : name==='assistant_profile' ? !!args.confirmation : name==='merge_pair' ? !!args.confirmation :
    name==='resolve_pair' ? !!args.confirmation :
    [
      'check_field',
      'quick_edit',
      'editorial_decide',
      'disable_selected',
      'assisted_review',
      'undo_approval',
      'panel_write',
      'decide_candidate',
      'stage_candidates',
      'save_work',
      'review_batch',

      'smart_batch',
      'pair_batch',
    ].includes(name) ||
    !!args.action_name ||
    !!args.changes;
  if (write) await check(true);
  let response;
  try {
    response = await client.rpc(name, args);
  } catch {
    throw failure({}, 0, name, write);
  }
  const { data, error, status } = response;
  if (error) {
    // Instalações anteriores podem ainda não oferecer o contrato de continuidade.
    if (error.code==='PGRST202' && (name==='assistant_progress'||name==='assistant_profile'&&!write))
      throw Object.assign(Error('Atualização 7.8 pendente.'),{missingProgress:true});
    const problem = failure(error, status, name, write);
    if (problem.issue.report.codigo === 'TS-AUTH-001') window.dispatchEvent(new Event('unauthorized'));
    throw problem;
  }
  return data;
}
export const list = (section, filters = {}, page_no = 1) => rpc('panel_list', { section, filters, page_no });
