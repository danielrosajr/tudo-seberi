import { demoPath, selectRows } from './modes.js';
import { parseCsv, validateRows } from './model.js';
// Contrato: todo provedor retorna Promise<Business[]> no modelo canônico.
async function checkedFetch(url, options) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: globalThis.AbortSignal?.timeout?.(15000) });
  if (!response.ok) throw new Error(`Não foi possível carregar a base (HTTP ${response.status}).`);
  return response;
}
export function createRepository(settings) {
  const mode = settings.mode ?? (settings.preview ? 'development' : 'production');
  const config = mode === 'demo' ? { provider: 'csv', csvUrl: './' + demoPath } : settings;
  return {
    async list() {
      let rows;
      if (config.provider === 'csv') rows = parseCsv(await (await checkedFetch(config.csvUrl)).text());
      else if (config.provider === 'json') rows = await (await checkedFetch(config.jsonUrl)).json();
      else if (config.provider === 'supabase') {
        if (!config.supabaseUrl || !config.supabaseAnonKey)
          throw new Error('Configure URL e chave pública do Supabase em config.js.');
        const url = new URL(config.supabaseUrl);
        if (url.protocol !== 'https:') throw new Error('Use HTTPS no Supabase.');
        rows = [];
        const size = 500;
        for (let offset = 0; ; offset += size) {
          if (offset >= 50000) throw Error('Limite de leitura do catálogo atingido.');
          const endpoint = new URL('/rest/v1/businesses', url);
          endpoint.searchParams.set(
            'select',
            'id,nome,categoria,municipio,uf,endereco,telefone,whatsapp,site,descricao,palavras_chave,produtos,servicos,publicar,verificacao',
          );
          endpoint.searchParams.set('publicar', 'eq.true');
          endpoint.searchParams.set('verificacao', 'eq.verificado');
          endpoint.searchParams.set('order', 'id.asc');
          endpoint.searchParams.set('limit', String(size));
          endpoint.searchParams.set('offset', String(offset));
          const batch = await (
            await checkedFetch(endpoint, {
              headers: { apikey: config.supabaseAnonKey, Authorization: `Bearer ${config.supabaseAnonKey}` },
            })
          ).json();
          rows.push(...batch);
          if (batch.length < size) break;
        }
      } else throw new Error('Provedor desconhecido.');
      const result=validateRows(rows);
      if(config.localCatalog)result.forEach((r,i)=>{r.details=rows[i].details||{};r.photos=rows[i].photos||{}});
      return selectRows(result, mode);
    },
  };
}
export async function readLocalFile(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Arquivo maior que 20 MB.');
  const text = await file.text();
  return validateRows(file.name.toLowerCase().endsWith('.json') ? JSON.parse(text) : parseCsv(text));
}
