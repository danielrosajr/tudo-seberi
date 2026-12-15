import { normalize, parseCsv } from '../../src/data/model.js';
import { validCnpj, canonical, problem, clean } from './validation.js';
// A Receita usa código de município. Nunca inferir uma cidade pelo nome do arquivo.
export function prepare(rows, cityMap = {}) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000)
    throw Error('Esperada lista de 1 a 5000 cadastros.');
  const records = [],
    errors = [],
    warnings = [],
    ids = new Map(),
    taxes = new Map(),
    matches = new Map();
  for (const [index, row] of rows.entries()) {
    const line = index + 1;
    const reject = (code) => errors.push({ line, code });
    if (
      !row ||
      typeof row !== 'object' ||
      Array.isArray(row) ||
      Object.values(row).some((v) => v !== null && typeof v === 'object')
    ) {
      reject('estrutura');
      continue;
    }
    const field = (k) => String(row[k] ?? '').trim();
    const cnpj = canonical('cnpj', field('cnpj'));
    const id = field('id') || (cnpj ? 'cnpj-' + cnpj : '');
    const nome = clean(field('nome') || field('name') || field('nome_fantasia') || field('razao_social'));
    const uf = field('uf').toUpperCase();
    const local = clean(field('municipio'));
    const municipio = /^\d+$/.test(local) ? cityMap[uf + ':' + local] : local;
    if (!id || !normalize(nome) || !municipio || !/^([A-Z]{2})$/.test(uf)) {
      reject('identificação ou município');
      continue;
    }
    if (cnpj && (typeof row.cnpj !== 'string' || !validCnpj(cnpj))) {
      reject('CNPJ inválido');
      continue;
    }
    if (/^demo-/i.test(id) || !['', 'false', '0', 'nao'].includes(normalize(field('demo')))) {
      reject('demonstração');
      continue;
    }
    const match_key = [uf, normalize(municipio), normalize(nome)].join('|');
    const record = { ...row, id, nome, municipio, uf, cnpj, match_key };
    const before = errors.length;
    if (id.length > 160 || typeof row.id === 'number') reject('ID inválido');
    for (const k of [
      'nome',
      'uf',
      'municipio',
      'cep',
      'telefone',
      'whatsapp',
      'site',
      'email',
      'descricao',
      'endereco',
      'palavras_chave',
    ]) {
      const issue = problem(k, record[k]);
      if (issue) reject(k + ' · ' + issue);
      else if (record[k]) record[k] = canonical(k, record[k]);
    }
    if (before !== errors.length) continue;
    for (const k of ['demo', 'publicar', 'verificacao', 'published', 'verified', 'state', 'listing_id'])
      delete record[k];
    if (ids.has(id)) {
      const old = ids.get(id);
      if (JSON.stringify(old, Object.keys(old).sort()) === JSON.stringify(record, Object.keys(record).sort()))
        warnings.push({ line, code: 'repetido' });
      else reject('ID conflitante');
      continue;
    }
    if (cnpj && taxes.has(cnpj)) warnings.push({ line, related: taxes.get(cnpj), code: 'CNPJ' });
    if (matches.has(match_key)) warnings.push({ line, related: matches.get(match_key), code: 'nome' });
    ids.set(id, record);
    if (cnpj) taxes.set(cnpj, line);
    matches.set(match_key, line);
    records.push(record);
  }
  return { records, report: { total: rows.length, valid: records.length, errors, warnings } };
}

export function parseFile(path, content, cityMap, synthetic = false) {
  if (new TextEncoder().encode(content).length > 5242880) throw Error('Limite de 5 MB.');
  const text = content.replace(/^\uFEFF/, '');
  const extname = (name) => name.slice(name.lastIndexOf('.'));
  let rows;
  try {
    if (extname(path).toLowerCase() === '.json') rows = JSON.parse(text);
    else if (extname(path).toLowerCase() === '.csv') {
      // Aceita também o layout original da Receita, que não tem coluna id.
      const [first, ...rest] = text.split('\n');
      const raw = first.startsWith('cnpj,') && !first.split(',').includes('id');
      rows = parseCsv(
        raw ? 'id,' + first + '\n' + rest.map((line) => (line.trim() ? ',' + line : line)).join('\n') : text,
      );
    } else throw Error();
  } catch {
    throw Error('Arquivo inválido. Confira formato, aspas e colunas.');
  }
  if (
    synthetic &&
    (!Array.isArray(rows) || rows.some((r) => !r || Object.keys(r).some((k) => !syntheticFields.has(k))))
  )
    throw Error('Colunas fora do contrato sintético.');
  return prepare(rows, cityMap);
}

const syntheticFields = new Set('id nome municipio uf match_key cnpj categoria prioridade origem'.split(' '));
export function syntheticOnly(records) {
  return records.every(
    (r) =>
      !/^rfb-|^pre-TS-/i.test(r.id) &&
      Object.entries(r).every(([k, v]) => syntheticFields.has(k) && typeof v === 'string' && v.length <= 500),
  );
}
