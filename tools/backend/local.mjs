import { apiPort } from './environment.mjs';
export function localSettings(env) {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = env;
  if (
    url?.replace(/\/$/, '') !== 'http://127.0.0.1:' + apiPort ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key || '')
  )
    throw Error('Esperada API local e chave publicável.');
  return { url, key };
}
export async function localClient(token) {
  const { url, key } = localSettings(process.env);
  if (token) {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (payload.role !== 'authenticated' || !payload.sub) throw Error('Esperada sessão de usuário.');
  }
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(token ? { accessToken: async () => token } : {}),
    global: { fetch: (url, opts) => fetch(url, { ...opts, redirect: 'error' }) },
  });
}
