// Apenas a raiz tem URL própria. Fragmentos não representam documentos HTTP.
export function indexing(environment, released = false) {
  if (environment !== 'production' || released !== true)
    return { robots: 'noindex, nofollow', text: 'User-agent: *\nDisallow: /\n' };
  const root = 'https://tudoseberi.com.br/';
  return {
    robots: 'index, follow',
    canonical: root,
    text: 'User-agent: *\nAllow: /\nSitemap: ' + root + 'sitemap.xml\n',
    sitemap: '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
      root + '</loc></url></urlset>\n',
  };
}
