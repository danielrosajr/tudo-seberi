// Prévia exclusivamente local. Sem SDK, gravação, contatos ou nomes no relatório.
import { readFile } from 'node:fs/promises';
import { parseCsv, normalize } from '../../src/data/model.js';
import { prepare } from './parse.js';
const read = async (file) => JSON.parse(await readFile(file, 'utf8'));
const [csv, taxonomy, map] = process.argv.slice(2);
try {
  const { categorias, regras } = await read(taxonomy);
  const { columns = {}, categories = {} } = map ? await read(map) : {};
  const names = new Set(categorias.map((c) => c.categoria));
  const seen = new Set(),
    pending = new Map(),
    missing = {},
    sources = new Map();
  const input = parseCsv(await readFile(csv, 'utf8'));
  const headers = Object.keys(input[0]);
  const mapped = headers.map((k) => (Object.hasOwn(columns, k) ? columns[k] : k));
  if (new Set(mapped).size !== headers.length) throw Error();
  const rows = input.map((r, i) => {
    const row = Object.fromEntries(headers.map((h, j) => [mapped[j], r[h]]));
    for (const k of ['cnpj', 'categoria', 'origem', 'prioridade', 'nome', 'municipio', 'uf'])
      if (!row[k]?.trim()) missing[k] = (missing[k] || 0) + 1;
    const c = row.categoria || '';
    seen.add(c);
    sources.set(row.origem, (sources.get(row.origem) || 0) + 1);
    const target = Object.hasOwn(categories, c) ? categories[c] : c;
    if (!names.has(target)) {
      if (!pending.has(c))
        pending.set(c, { lines: [], suggestions: [...names].filter((n) => normalize(n) === normalize(c)) });
      pending.get(c).lines.push(i + 1);
    } else row.categoria = target;
    return row;
  });
  const unresolvedRules = regras.flatMap((r, i) =>
    names.has(Object.hasOwn(categories, r.categoria) ? categories[r.categoria] : r.categoria) ? [] : [i + 1],
  );
  const { report } = prepare(rows);
  console.log(
    JSON.stringify(
      {
        columns: Object.fromEntries(headers.map((h, j) => [h, mapped[j]])),
        distinctSources: sources.size,
        missing,
        categories: seen.size,
        taxonomy: names.size,
        rules: regras.length,
        unknownRules: unresolvedRules.length,
        unresolvedRules,
        unmapped: Object.fromEntries(pending),
        ...report,
      },
      null,
      2,
    ),
  );
  if (pending.size || unresolvedRules.length || report.errors.length) process.exitCode = 1;
} catch {
  console.error('Confira o CSV, taxonomia e mapa de colunas e categorias.');
  process.exitCode = 1;
}
