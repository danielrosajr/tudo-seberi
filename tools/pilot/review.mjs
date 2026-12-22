import { createHash } from 'node:crypto';

export const hash = data => createHash('sha256').update(data).digest('hex');
export const digest = value => hash(JSON.stringify(value));
export const contract = 'catalog-1';
const required = ['nome', 'municipio', 'uf', 'categoria'];
const offers = ['produtos', 'servicos'];
const contacts = ['telefone', 'whatsapp'];
const allowed = ['palavras_chave', ...required, ...offers, ...contacts, 'descricao', 'horarios', 'instagram', 'facebook'];
export function check(ok) {
  if (!ok) throw Error('TS-PUB-001 · Prévia inválida ou vencida. Confira a revisão e gere outra prévia.');
}

function text(value) {
  check(typeof value === 'string' && value.trim() && value.length <= 320 &&
    !/[<>@\x00-\x1f]|https?:|www\.|(?:\d[\s.()/-]*){8}|bearer |sb_secret_|eyJ[A-Za-z0-9_-]+\./i.test(value));
  return value.trim();
}
function field(key, value, grant, lab) {
  if (offers.includes(key) || key==='palavras_chave') {
    check(Array.isArray(value) && value.length <= 40);
    return value.map(text);
  }
  if (contacts.includes(key)) {
    check(Array.isArray(grant.businessContacts) && grant.businessContacts.includes(key) && typeof value === 'string' &&
      (lab ? /^\(00\) 0000-000\d$/.test(value) : /^[1-9]\d{9,10}$/.test(value)));
    return value;
  }
  if (key === 'instagram' || key === 'facebook') {
    check(typeof value === 'string' && /^https:\/\/(www\.)?(instagram|facebook)\.com\/[A-Za-z0-9_.-]{1,80}\/?$/.test(value)
      && new URL(value).hostname.replace(/^www\./, '') === key + '.com');
    return value;
  }
  if (key === 'horarios') {
    check(value && typeof value === 'object' && !Array.isArray(value));
    for (const [day, hours] of Object.entries(value)) {
      check(['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'].includes(day) &&
        typeof hours === 'string' && hours.length <= 100);
      if (['Fechado','Agendamento'].includes(hours)) continue;
      let end = '';
      for (const period of hours.split(',')) {
        check(/^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/.test(period.trim()));
        const [a,b] = period.trim().split('-');
        check(a < b && a >= end);
        end = b;
      }
    }
    return { ...value };
  }
  return text(value);
}

// O adaptador confiável entrega decisões separadas dos perfis. Nunca aceitar um grant do visitante.
export function review({ records, grants, images, complete }, lab = false) {
  check(complete === true && Array.isArray(records) && records.length <= 500 && grants instanceof Map && images instanceof Map);
  const seen = new Set(), entries = [];
  let bytes = 0;
  for (const record of records) {
    const { id, demo } = record;
    check(typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,99}$/.test(id) && !seen.has(id));
    seen.add(id);
    const decision = grants.get(id);
    if (!decision || decision.publish !== true || decision.reviewed !== true ||
        record.status !== 'aprovado' || record.publicar !== true || record.verificacao !== 'verificado' || record.archived !== false ||
        demo !== lab || (lab ? !id.startsWith('lab-') : /^(lab|demo|test)-/.test(id))) continue;
    const { fields } = decision;
    check(decision.contract === contract && decision.revision === digest(record) &&
      Array.isArray(fields) && fields.every(k => allowed.includes(k)) && required.every(k => fields.includes(k)));
    const row = { id, publicar: true, verificacao: 'verificado', demo };
    for (const key of fields) row[key] = field(key, record[key], decision, lab);
    check(/^[A-Z]{2}$/.test(row.uf));
    const image = decision.cover ? images.get(id) : null;
    if (decision.cover) check(Buffer.isBuffer(image) && image.length > 0 && image.length <= 6291456 &&
      decision.rights === true && hash(image) === decision.cover);
    bytes += image?.length || 0;
    check(bytes <= 32 * 1024 * 1024);
    const index = !lab && decision.index === true;
    entries.push({ row, index, image, revision: digest([row, index, decision.cover || null, decision.revision]) });
  }
  return entries;
}

export function compare(entries, previous = {}) {
  const revisions = Object.fromEntries(entries.map(e => [e.row.id, e.revision]));
  const changes = [];
  for (const id of new Set([...Object.keys(previous), ...Object.keys(revisions)])) {
    const before = Object.hasOwn(previous, id), after = Object.hasOwn(revisions, id);
    if (before && after && previous[id] === revisions[id]) continue;
    changes.push({ id, action: !before ? 'incluir' : !after ? 'retirar' : 'atualizar' });
  }
  return { revisions, changes };
}
