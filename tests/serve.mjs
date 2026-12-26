import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon'
};

export function startServer({ port = 0, root = ROOT } = {}) {
  const rootPath = path.resolve(root);
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let reqPath = decodeURIComponent(url.pathname);
      if (reqPath === '/tests') { res.writeHead(301, { Location: '/tests/' }); res.end(); return; }
      let rel = reqPath.replace(/^\/+/, '');
      if (reqPath.endsWith('/')) rel += 'index.html';
      let file = path.resolve(rootPath, rel);
      if (file !== rootPath && !file.startsWith(rootPath + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
      let stat;
      try { stat = await fs.promises.stat(file); } catch { res.writeHead(404); res.end('Not found'); return; }
      if (stat.isDirectory()) { file = path.join(file, 'index.html'); try { stat = await fs.promises.stat(file); } catch { res.writeHead(404); res.end('Not found'); return; } }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    } catch (err) {
      res.writeHead(500); res.end('Server error: ' + err.message);
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      const url = `http://127.0.0.1:${addr.port}/`;
      resolve({ url, port: addr.port, close: () => new Promise(r => server.close(r)) });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const s = await startServer({ port });
  console.log('Serving tile editor at ' + s.url);
  console.log('Test page: ' + s.url + 'tests/');
}
