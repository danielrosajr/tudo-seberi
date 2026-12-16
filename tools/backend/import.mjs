import {assertLocal} from './environment.mjs';
assertLocal();
import { diagnose } from '../../src/errors.js';
let phase = 'import';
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
    if (process.env.SEBERI_CONFIRM_IMPORT!=='sintetico-local'||!syntheticOnly(records)) throw Error();
    phase = 'login';
    const token = process.env.LOCAL_USER_ACCESS_TOKEN;
    if (!token) throw Error();
    const client = await localClient(token);
    phase = 'stage_candidates';
    const { data, error, status } = await client.rpc('stage_candidates', { records });
    if (error) throw { code: error.code, status };
    console.log(JSON.stringify(data));
  }
} catch (error) {
  const problem =
    phase === 'import'
      ? diagnose({ code: 'TS605' }, 400, phase)
      : phase === 'login'
        ? diagnose({ code: 'session_not_found' }, 401, phase)
        : diagnose({ code: error.code }, error.status || 0, phase, true);
  console.error(problem.message, JSON.stringify(problem.report));
  process.exitCode = 1;
}
