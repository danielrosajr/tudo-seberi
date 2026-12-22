import { client } from './api.js';
import { check, health } from './support.js';

export const labels = {
  cadastro:'Conferi o cadastro e o nome comercial',
  duplicidade:'Conferi os vínculos e as duplicidades',
  ofertas:'Revisei os produtos e serviços',
  perfil:'Conferi horários, contatos e redes sociais',
  imagens:'Conferi a capa e os direitos de uso ou dispensei a imagem',
  publico:'Revisei a prévia dos campos públicos',
};
export const fields = {
  palavras_chave:'Nomes alternativos para pesquisa pública',descricao:'Descrição', produtos:'Produtos', servicos:'Serviços', horarios:'Horários',
  telefone:'Telefone', whatsapp:'WhatsApp', instagram:'Instagram', facebook:'Facebook',
};
export const base = ['nome','municipio','uf','categoria'];
export const filters = ['Revisão','Duplicidade','Incompleta','Aguardando autorização','Aguardando aprovação',
  'Pronta','Na distribuição','Atualização','Retirada pendente','Revogada','Vencida','Retirada'];
export function status(r, current, past, today) {
  const key = 'lab-' + r.id;
  const included = !!current?.decisions[key];
  const e = r.event;
  const stale = e && e.revision !== r.revision;
  const expired = e?.form.expires && e.form.expires < today;
  let stage = 'Aguardando autorização';
  if (e?.action === 'revogar') stage = 'Revogada';
  else if (expired) stage = 'Vencida';
  else if (r.conflict || r.redundant) stage = 'Duplicidade';
  else if (r.archived || r.state !== 'aprovado') stage = 'Revisão';
  else if (!r.id || !r.descricao?.trim()) stage = 'Incompleta';
  else if (stale) stage = 'Atualização';
  else if (e?.action === 'autorizar') stage = 'Aguardando aprovação';
  else if (e?.action === 'aprovar') stage = !included ? 'Pronta' :
    current.decisions[key] === e.seq ? 'Na distribuição' : 'Atualização';
  const tags = [stage];
  if (included && stage !== 'Na distribuição') {
    tags.push('Na distribuição');
    if (e?.action !== 'aprovar' || stale || expired || r.archived || r.conflict || r.redundant)
      tags.push('Retirada pendente');
  }
  if (!included && past.some(item => item.decisions[key])) tags.push('Retirada');
  const next = tags.includes('Retirada pendente') ? 'Gerar retirada' :
    stage === 'Duplicidade' ? 'Resolver duplicidade' : !r.id ? 'Abrir candidato' :
    stage === 'Incompleta' ? 'Completar descrição' : stage === 'Aguardando aprovação' ? 'Aprovar ficha' :
    stage === 'Pronta' ? 'Gerar distribuição' : stage === 'Na distribuição' ? 'Ver autorização' :
    stale ? 'Revisar alteração' : 'Revisar ficha';
  return { ...r, stage, tags, next, stale };
}

export function formFor(card) {
  const e = card.event;
  const blank = { fields:[...base], checks:[], contacts:false, rights:false, index:false,
    owner:'', date:'', method:'', evidence:'', expires:'', imageHash:'' };
  return e && e.action !== 'revogar' && !card.stale ? { ...blank, ...JSON.parse(JSON.stringify(e.form)) } : blank;
}

async function request(path, data) {
  await check(true);
  const token = (await client.auth.getSession()).data.session?.access_token;
  if (!token || !health.editorial) throw Error();
  const headers = { Authorization: 'Bearer ' + token };
  const response = await fetch(path, {
    method:data ? 'POST':'GET', redirect:'error', cache:'no-store',
    headers: data ? { ...headers, 'Content-Type':'application/json' } : headers,
    body:data ? JSON.stringify({ ...data, build:health.build, contract:'editorial-1', front:74 }) : undefined,
    signal:AbortSignal.timeout(60000),
  });
  if (!response.ok) throw Object.assign(Error(), { status:response.status });
  return response;
}
export async function distribution(action, args = {}) {
  return (await request('/editorial', { action, ...args })).json();
}
export async function cover(card) {
  const file = await (await request('/media?' + new URLSearchParams({ ficha:card.id, asset:card.cover }))).blob();
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return { url:URL.createObjectURL(file), digest:Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('') };
}
