import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_DIR = fileURLToPath(new URL('./game', import.meta.url));
const PORT = Number(process.env.PORT ?? 8080);

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  let decodedPath = '/';
  try {
    decodedPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }
  const relPath = normalize(decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, ''));
  let target = join(GAME_DIR, relPath);
  if (target !== GAME_DIR && !target.startsWith(`${GAME_DIR}/`) && !target.startsWith(`${GAME_DIR}\\`)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const info = await stat(target);
    if (info.isDirectory()) target = join(target, 'index.html');
    const body = await readFile(target);
    const mime = MIME_MAP[extname(target).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

server.on('error', (err: NodeJS.ErrnoException) => {
  console.error(`Server failed on port ${PORT}: ${err.message}`);
  process.exitCode = 1;
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Starward Survey running at http://127.0.0.1:${PORT}/`);
});
