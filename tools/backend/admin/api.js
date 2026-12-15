import { check, failure } from './support.js';
await check();
setInterval(() => check(), 60000);
window.addEventListener('focus', () => check());
const { url, key } = await (await fetch('/settings')).json();
export const client = supabase.createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});
export async function rpc(name, args = {}) {
  const write =
    [
      'check_field',
      'panel_write',
      'decide_candidate',
      'stage_candidates',
      'save_work',
      'review_batch',
      'resolve_pair',
      'smart_batch',
      'pair_batch',
    ].includes(name) ||
    !!args.action_name ||
    !!args.changes;
  if (write) await check(true);
  const { data, error, status } = await client.rpc(name, args);
  if (error) {
    const problem = failure(error, status, name, write);
    if (problem.issue.report.codigo === 'TS-AUTH-001') window.dispatchEvent(new Event('unauthorized'));
    throw problem;
  }
  return data;
}
export const list = (section, filters = {}, page_no = 1) => rpc('panel_list', { section, filters, page_no });
