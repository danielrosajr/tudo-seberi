// Apenas módulos estáticos da lista do servidor. Nunca compilar HTML de usuários.
import { parse } from 'acorn';
import { compile } from '@vue/compiler-dom';
const cache = new Map();
export function renderModule(path, body) {
  const source = String(body);
  if (!path.endsWith('.js') || !source.includes('template:') || path === '/sdk.js' || path === '/vue.js')
    return body;
  if (cache.get(path)?.source === source) return cache.get(path).code;
  const edits = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Property' && node.key.name === 'template') {
      const value = node.value;
      const html =
        value.type === 'Literal'
          ? value.value
          : value.type === 'TemplateLiteral' && !value.expressions.length
            ? value.quasis[0].value.cooked
            : null;
      if (typeof html !== 'string') throw Error('Use template estático');
      const { code } = compile(html, { mode: 'function', prefixIdentifiers: true, hoistStatic: true });
      edits.push({ start: node.start, end: node.end, code: 'render:(()=>{' + code + '})()' });
      return;
    }
    for (const child of Object.values(node)) visit(child);
  }
  visit(parse(source, { ecmaVersion: 'latest', sourceType: 'module' }));
  let code = source;
  for (const edit of edits.reverse()) code = code.slice(0, edit.start) + edit.code + code.slice(edit.end);
  cache.set(path, { source, code });
  return code;
}
