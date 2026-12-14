import { normalize, parseCsv } from '../../src/data/model.js';
function validCnpj(value) {
  if (!/^\d{14}$/.test(value) || /^(\d)\1+$/.test(value)) return false;
  for (const size of [12, 13]) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Number(value[i]) * (2 + ((size - i - 1) % 8));
    const remainder = sum % 11;
    if (Number(value[size]) !== (remainder < 2 ? 0 : 11 - remainder)) return false;
  }
  return true;
}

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
    const cnpj = field('cnpj').replace(/[.\/ -]/g, '');
    const id = field('id') || (cnpj ? 'cnpj-' + cnpj : '');
    const nome = field('nome') || field('nome_fantasia') || field('razao_social');
    const uf = field('uf').toUpperCase();
    const local = field('municipio');
    const municipio = /^\d+$/.test(local) ? cityMap[uf + ':' + local] : local;
    if (!id || !normalize(nome) || !municipio || !/^([A-Z]{2})$/.test(uf)) {
      reject('identificação ou município');
      continue;
    }
    if (cnpj && !validCnpj(cnpj)) {
      reject('CNPJ inválido');
      continue;
    }
    if (/^demo-/i.test(id) || !['', 'false', '0', 'nao'].includes(normalize(field('demo')))) {
      reject('demonstração');
      continue;
    }
    const match_key = [uf, normalize(municipio), normalize(nome)].join('|');
    const record = { ...row, id, nome, municipio, uf, cnpj, match_key };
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

export function parseFile(path, content, cityMap) {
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
  return prepare(rows, cityMap);
}
