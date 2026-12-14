const { url, key } = await (await fetch('/settings')).json();
export const client = supabase.createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});
export async function rpc(name, args = {}) {
  const { data, error, status } = await client.rpc(name, args);
  if (error) {
    if (status === 401 || error.code === '42501') window.dispatchEvent(new Event('unauthorized'));
    throw Error(
      error.code === '23505'
        ? 'Já existe um registro com esses dados.'
        : error.code === 'P0001'
          ? error.message
          : 'Não foi possível concluir. Confira os campos e a conexão local.',
    );
  }
  return data;
}
export const list = (section, filters = {}, page_no = 1) => rpc('panel_list', { section, filters, page_no });
