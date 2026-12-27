// Synchronise un salon entre deux téléphones. Un salon est un hash Redis « salon:<code> » :
//   partie, fin, j0, j1, s0, s1 : {v, d}, une version et une donnée
//   p0, p1 : {id, t}, le dernier signe de vie de chaque joueur
const KEYS = ['partie', 'fin', 'j0', 'j1', 's0', 's1'];
const CODE = /^[a-z0-9]{16}$/;
const MAX = 300_000;
const KEEP = 180 * 24 * 3600;

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function redis(...commands) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw Object.assign(new Error('Base de données non reliée'), { code: 'no_db' });
  const r = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  const out = await r.json();
  const bad = out.find(x => x.error);
  if (bad) throw new Error(bad.error);
  return out.map(x => x.result);
}

const guard = f => async request => {
  try {
    return await f(request);
  } catch (e) {
    console.error(e);
    return reply({ error: e.code || 'unavailable' }, 503);
  }
};

// Ne renvoie que ce qui a changé : le téléphone annonce les versions qu'il connaît déjà
export const GET = guard(async request => {
  const q = new URL(request.url).searchParams;
  const code = q.get('s') || '';
  if (!CODE.test(code)) return reply({ error: 'bad_code' }, 400);
  const [flat] = await redis(['HGETALL', `salon:${code}`]);
  const h = {};
  for (let i = 0; i < (flat || []).length; i += 2) h[flat[i]] = JSON.parse(flat[i + 1]);
  const docs = {};
  for (const k of KEYS) if (h[k] && h[k].v !== q.get(k)) docs[k] = h[k];
  return reply({ now: Date.now(), docs, here: [h.p0 || null, h.p1 || null] });
});

export const POST = guard(async request => {
  const text = await request.text();
  if (text.length > MAX) return reply({ error: 'too_big' }, 413);
  let b;
  try { b = JSON.parse(text); } catch { return reply({ error: 'bad_json' }, 400); }
  if (!CODE.test(b?.s || '')) return reply({ error: 'bad_code' }, 400);
  const key = `salon:${b.s}`;

  if (b.k === 'p0' || b.k === 'p1') {
    const seen = JSON.stringify({ id: String(b.id).slice(0, 20), t: Date.now() });
    await redis(['HSET', key, b.k, seen], ['EXPIRE', key, KEEP]);
    return reply({ ok: true });
  }
  if (!KEYS.includes(b.k) || !b.d || typeof b.d !== 'object' || Array.isArray(b.d)) return reply({ error: 'bad_data' }, 400);
  const v = crypto.randomUUID().slice(0, 8);
  await redis(['HSET', key, b.k, JSON.stringify({ v, d: b.d })]);
  return reply({ v });
});
