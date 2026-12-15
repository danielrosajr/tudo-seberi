import { syntheticOnly } from './parse.js';
import { preview } from './prepare.mjs';
import { localClient } from './local.mjs';
try {
  const [path, flag, ...extra] = process.argv.slice(2);
  if (!path || extra.length || (flag && flag !== '--apply-local')) throw Error();
  const map = JSON.parse(process.env.CITY_MAP_JSON || '{}');
  const { records, report } = await preview(path, map, flag === '--apply-local');
  console.log(JSON.stringify(report));
  if (report.errors.length || !records.length) process.exitCode = 1;
  else if (flag === '--apply-local') {
    if (!syntheticOnly(records)) throw Error();
    const token = process.env.LOCAL_USER_ACCESS_TOKEN;
    if (!token) throw Error();
    const client = await localClient(token);
    const { data, error } = await client.rpc('stage_candidates', { records });
    if (error) throw Error();
    console.log(JSON.stringify(data));
  }
} catch {
  console.error(
    'Falha. Verifique o CSV ou JSON de cadastros, o mapa municipal e, para gravação local, a sessão administrativa.',
  );
  process.exitCode = 1;
}
