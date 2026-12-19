import { businessPath } from '../../src/data/model.js';

const origin = 'https://tudoseberi.com.br';
const blocked = { robots: 'noindex, nofollow', text: 'User-agent: *\nDisallow: /\n' };
const visible = (row) => row.publicar === true && row.verificacao === 'verificado' &&
  typeof row.nome === 'string' && row.nome.trim() && businessPath(row.id, row.nome);
// Esses dois atributos devem vir de revisão confiável, nunca da própria ficha.
const approved = (row) => visible(row) && !row.id.startsWith('demo-') && row.demo === false && row.indexavel === true;

export function indexing(environment, released = false, rows = []) {
  if (environment !== 'production' || released !== true) return blocked;
  const urls = ['/', ...rows.filter(approved).map(row => businessPath(row.id, row.nome))];
  return {
    robots: 'index, follow',
    canonical: origin + '/',
    text: 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n',
    sitemap: '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      urls.map(path => '<url><loc>' + origin + path + '</loc></url>').join('') + '</urlset>\n',
  };
}

function escape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function profileDocument(template, row, environment, released = false) {
  const policy = indexing(environment, released);
  if (!visible(row) || (environment === 'production' && (!policy.canonical || !approved(row)))) return null;
  const path = businessPath(row.id, row.nome);
  const city = [row.municipio, row.uf].filter(Boolean).join(' – ');
  const title = escape([row.nome, city, 'Tudo Seberi'].filter(Boolean).join(' | '));
  const description = escape([row.nome, row.categoria, city, row.descricao].filter(Boolean).join(' · ').slice(0, 180));
  const url = policy.canonical ? origin + path : path;
  const image = policy.canonical && row.imagemAutorizada === true &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(row.photos?.capa)
    ? origin + '/media?ficha=' + row.id + '&amp;asset=' + row.photos.capa : null;
  const meta = `<meta name="robots" content="${policy.robots}" />
    <meta name="description" content="${description}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="pt_BR" />
    <meta property="og:description" content="${description}" />
    ${image ? '<meta property="og:image" content="' + image + '" />' : ''}
    <meta property="og:url" content="${url}" />
    ${policy.canonical ? '<link rel="canonical" href="' + url + '" />' : ''}
    <title>${title}</title>`;
  const html = template
    .replace('Carregando Tudo Seberi…', () =>
      `<article><h1>${escape(row.nome)}</h1><p>${description}</p><a href="/">Tudo Seberi</a></article>`)
    .replace(/<meta name="robots"[^]*?<\/title>/, () => meta);
  return { html, path };
}

// Adaptador para a futura origem. A autorização e a fonte pertencem ao servidor.
export async function sitemapResponse(environment, released, readPublicRows) {
  if (!indexing(environment, released).canonical)
    return new Response(null, { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  try {
    const { sitemap } = indexing(environment, released, await readPublicRows());
    return new Response(sitemap, {
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response(null, { status: 503, headers: { 'Retry-After': '60' } });
  }
}
