const http = require('http'),
  fs = require('fs'),
  path = require('path');
const root = process.env.DIST || '/tmp/e2e/dist';
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
};
function resolve(segs, dir) {
  if (!segs.length) {
    for (const c of ['index.html']) {
      const p = path.join(dir, c);
      if (fs.existsSync(p)) return p;
    }
    return null;
  }
  const [s, ...rest] = segs;
  const ents = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  if (!rest.length) {
    if (ents.includes(s) && fs.statSync(path.join(dir, s)).isFile()) return path.join(dir, s);
    if (ents.includes(s + '.html')) return path.join(dir, s + '.html');
  }
  if (ents.includes(s) && fs.statSync(path.join(dir, s)).isDirectory()) {
    const r = resolve(rest, path.join(dir, s));
    if (r) return r;
  }
  for (const e of ents) {
    if (/^\[.*\]$/.test(e) && fs.statSync(path.join(dir, e)).isDirectory()) {
      const r = resolve(rest, path.join(dir, e));
      if (r) return r;
    }
    if (!rest.length && /^\[.*\]\.html$/.test(e)) return path.join(dir, e);
  }
  // grupos (route groups) like (app)
  return null;
}
http
  .createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    const f = resolve(u.split('/').filter(Boolean), root);
    if (f) {
      r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
      return fs.createReadStream(f).pipe(r);
    }
    r.writeHead(404, { 'content-type': 'text/html' });
    const nf = path.join(root, '+not-found.html');
    fs.createReadStream(fs.existsSync(nf) ? nf : path.join(root, 'index.html')).pipe(r);
  })
  .listen(8124, () => console.log('srv 8124'));
