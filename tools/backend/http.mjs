// Serviços de loopback. Não confiar em X-Forwarded-For.
export function localGate(port, admin = false) {
  const limits = new Map();
  let windowStart = 0,
    uploads = 0;
  return (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    const host = req.headers.host;
    function reject(status) {
      res.writeHead(status);
      res.end();
      return false;
    }
    if (host !== '127.0.0.1:' + port && (admin || host !== 'localhost:' + port)) return reject(403);
    if (req.headers.origin && req.headers.origin !== 'http://' + host) return reject(403);
    if (req.headers['sec-fetch-site'] === 'cross-site' && req.headers['sec-fetch-mode'] !== 'navigate')
      return reject(403);
    if (Date.now() - windowStart >= 60000) {
      limits.clear();
      windowStart = Date.now();
    }
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return reject(400);
    }
    if (path === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('User-agent: *\nDisallow: /\n');
      return false;
    }
    const upload = path === '/media' && req.method !== 'GET';
    const group = upload
      ? 'upload'
      : path.startsWith('/comercio-') ? 'profile'
        : ['/health', '/version', '/catalog.json'].includes(path)
        ? path
        : 'static';
    const count = (limits.get(group) || 0) + 1;
    limits.set(group, count);
    if (count > (upload ? 30 : group === 'static' ? 3000 : 180) || (upload && uploads >= 2)) {
      res.setHeader('Retry-After', '60');
      return reject(429);
    }
    if (upload) {
      uploads++;
      let done = false;
      const release = () => {
        if (!done) {
          uploads--;
          done = true;
        }
      };
      res.once('close', release);
      res.once('finish', release);
    }
    return true;
  };
}
