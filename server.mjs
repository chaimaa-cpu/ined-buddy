import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import chatHandler from './api/chat.js';

const root = dirname(fileURLToPath(import.meta.url));
const host = '127.0.0.1';
const port = Number(process.env.PORT || 3000);

async function readBody(req, limit = 2 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('Requête trop volumineuse'), { statusCode: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, `http://${req.headers.host || `${host}:${port}`}`).pathname;
  if (pathname === '/api/chat') {
    if (req.method !== 'POST' && req.method !== 'OPTIONS') return sendJson(res, 405, { error: 'Method Not Allowed' });
    let body;
    try { body = req.method === 'POST' ? await readBody(req) : undefined; }
    catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    const response = {
      statusCode: 200,
      setHeader(name, value) { res.setHeader(name, value); return this; },
      writeHead(code, headers) { res.writeHead(code, headers); return this; },
      write(chunk) { if (!res.headersSent) res.writeHead(this.statusCode); return res.write(chunk); },
      get headersSent() { return res.headersSent; },
      status(code) { this.statusCode = code; return this; },
      json(value) { sendJson(res, this.statusCode, value); return this; },
      end() { if (!res.headersSent) res.writeHead(this.statusCode); res.end(); return this; },
    };
    try { await chatHandler({ method: req.method, headers: req.headers, body }, response); }
    catch { if (!res.headersSent) sendJson(res, 500, { error: 'Erreur interne du serveur local.' }); }
    return;
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/' || pathname === '/index.html')) {
    try {
      const html = await readFile(join(root, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : html);
    } catch { sendJson(res, 500, { error: 'Impossible de lire index.html' }); }
    return;
  }
  sendJson(res, 404, { error: 'Not Found' });
});

server.listen(port, host, () => {
  console.log(`INED Buddy local : http://${host}:${port}`);
  console.log('Arrêter le serveur avec Ctrl+C.');
});
