// server.js — Node adapter (Render, Railway, Fly.io, local PC, Docker).
// Zero dependencies: uses only Node built-ins + the shared Fetch handler.
import http from 'node:http';
import { handleRequest } from './src/addon.js';

const port = Number(process.env.PORT || 7000);
const host = process.env.HOST || '0.0.0.0';

const server = http.createServer(async (req, res) => {
  try {
    const reqHost = req.headers.host || `localhost:${port}`;
    const url = `http://${reqHost}${req.url}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    }
    let body;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const buf = Buffer.concat(chunks);
      if (buf.length) body = buf;
    }
    const request = new Request(url, { method: req.method, headers, body });
    const response = await handleRequest(request);
    const outHeaders = {};
    response.headers.forEach((v, k) => { outHeaders[k] = v; });
    res.writeHead(response.status, outHeaders);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(err && err.message ? err.message : err) }));
  }
});

server.listen(port, host, () => {
  console.log(`Nuvio Subtitle Styler listening on http://${host}:${port}`);
  console.log(`Configure: http://localhost:${port}/configure`);
});
