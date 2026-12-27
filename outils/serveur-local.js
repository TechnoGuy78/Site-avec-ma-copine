// Lance le site sur son ordinateur : `npm run local`, puis http://localhost:3000
// Les salons restent en mémoire et disparaissent à l'arrêt.
import http from 'node:http';
import { readFile } from 'node:fs/promises';

const store = {};
const run = ([cmd, key, field, value]) => {
  if (cmd === 'HSET') { (store[key] ||= {})[field] = value; return 1; }
  if (cmd === 'HGETALL') return Object.entries(store[key] || {}).flat();
  return 1;
};
const body = async req => { let s = ''; for await (const c of req) s += c; return s; };
const port = +process.env.PORT || 3000;

const fake = http.createServer(async (req, res) => {
  res.end(JSON.stringify(JSON.parse(await body(req)).map(c => ({ result: run(c) }))));
}).listen(0, '127.0.0.1', () => {
  process.env.KV_REST_API_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.KV_REST_API_TOKEN = 'local';
});
const api = await import('../api/salon.js');

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname === '/api/salon' && api[req.method]) {
    const r = await api[req.method](new Request(url, { method: req.method, body: req.method === 'POST' ? await body(req) : undefined }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(await r.text());
  }
  if (url.pathname !== '/') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(await readFile(new URL('../index.html', import.meta.url)));
}).listen(port, () => console.log(`http://localhost:${port}`));
