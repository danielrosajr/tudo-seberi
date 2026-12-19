import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
// O decodificador recebe apenas a imagem pelo stdin. Falhar fechado sem isolamento.
const execute = promisify(execFile);
export async function decode(buffer) {
  const result = execute('/usr/bin/bwrap', [
    '--unshare-all', '--die-with-parent', '--new-session', '--cap-drop', 'ALL',
    '--ro-bind', '/usr', '/usr', '--symlink', 'usr/lib', '/lib',
    '--symlink', 'usr/lib64', '/lib64', '--dev', '/dev',
    '--ro-bind', fileURLToPath(new URL('./image.py', import.meta.url)), '/image.py',
    '/usr/bin/python3', '-I', '/image.py',
  ], { env: {}, encoding: 'buffer', timeout: 12000, maxBuffer: 12582912 });
  result.child.stdin.on('error', () => result.child.kill());
  result.child.stdin.end(buffer);
  return (await result).stdout;
}
