// Interface de leitura. Nenhum URL, filtro ou cabeçalho do cliente chega à fonte privada.
// A origem do catálogo vem da configuração do servidor. Nunca confiar em X-Forwarded-*.
export function catalogGateway(origin, readCatalog) {
  const url = new URL(origin);
  if (url.origin !== origin || (url.protocol !== 'https:' && origin !== 'http://127.0.0.1:5475'))
    throw Error('Origem inválida');
  return async function respond(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, noarchive');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const { host, origin: from, authorization, cookie, apikey } = req.headers;
    if (host !== url.host || (from !== undefined && from !== origin) || authorization || apikey || cookie)
      return res.writeHead(403).end();
    if (req.url !== '/catalog.json') return res.writeHead(404).end();
    if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
    try {
      const body = await readCatalog();
      if (!Buffer.isBuffer(body)) throw Error();
      return res.writeHead(200, { 'Content-Type':'application/json; charset=utf-8' })
        .end(req.method === 'HEAD' ? undefined : body);
    } catch {
      return res.writeHead(503, { 'Retry-After':'60' }).end();
    }
  };
}
