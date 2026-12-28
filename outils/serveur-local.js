// Lance le site sur son ordinateur : `npm run local`, puis http://localhost:3000
// Les salons restent en mémoire et disparaissent à l'arrêt.
import http from 'node:http';
import { readFile } from 'node:fs/promises';

const store = {};
const run = ([cmd, key, field, value]) => {
  if (cmd === 'HSET') { (store[key] ||= {})[field] = value; return 1; }
  if (cmd === 'HGETALL') return Object.entries(store[key] || {}).flat();
  if (cmd === 'HGET') return store[key]?.[field] ?? null;
  if (cmd === 'HSETNX') { if (store[key]?.[field] != null) return 0; (store[key] ||= {})[field] = value; return 1; }
  if (cmd === 'INCR') return store[key] = (store[key] || 0) + 1;
  if (cmd === 'DECR') return store[key] = (store[key] || 0) - 1;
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
const apis = { '/api/salon': await import('../api/salon.js'), '/api/entree': await import('../api/entree.js') };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const api = apis[url.pathname];
  if (api?.[req.method]) {
    const r = await api[req.method](new Request(url, { method: req.method, body: req.method !== 'GET' ? await body(req) : undefined }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(await r.text());
  }
  if (url.pathname !== '/') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(await readFile(new URL('../index.html', import.meta.url)));
}).listen(port, () => console.log(`http://localhost:${port}`));
