// Portas dos três ambientes locais. A homologação nunca usa o destino padrão.
const sandbox = Boolean(process.env.SEBERI_TEST);
export const homolog = process.env.TEST_PROJECT === 'seberi-homolog';
if (homolog && !sandbox) throw Error('Diretório de homologação ausente');
if (sandbox && !homolog && !/^seberi-test-[a-z0-9]+$/.test(process.env.TEST_PROJECT || ''))
  throw Error('Projeto descartável inválido');
if (!sandbox && process.env.TEST_PROJECT) throw Error('Destino local inconsistente');
export function assertLocal() {
  if (process.env.NODE_ENV === 'production' || (process.env.SEBERI_ENV || 'local') !== 'local')
    throw Error('Ferramenta exclusiva de ambiente local');
}
export const panelPort = homolog ? 5374 : sandbox ? 5274 : 5174;
export const apiPort = homolog ? 56321 : sandbox ? 55321 : 54321;
export function markEnvironment(path, content) {
  if (!homolog) return content;
  const warning = 'AMBIENTE DE HOMOLOGAÇÃO — DADOS FICTÍCIOS';
  if (path === '/' || path === '/index.html')
    return String(content)
      .replace('<body>', '<body><div class="homolog-warning">' + warning + '</div>')
      .replace('<title>', '<title>Homologação · ');
  if (path.endsWith('.css'))
    return (
      String(content) +
      `
    .homolog-warning,dialog::before{display:block;position:sticky;top:0;z-index:9999;background:#692600;color:#fff;text-align:center;font:bold 14px/1.35 system-ui;padding:7px}
    dialog::before{content:"${warning}"}
    header{top:48px!important}`
    );
  if (path === '/panel.js')
    return String(content)
      .replaceAll('Base real', 'Base de ensaio')
      .replaceAll('Empresas reais', 'Empresas fictícias')
      .replace('value="real">Real', 'value="real">Ensaio');
  return content;
}
