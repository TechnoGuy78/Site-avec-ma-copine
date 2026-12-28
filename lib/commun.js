// Outils partagés par les fonctions de /api
export const CODE = /^[a-z0-9]{16}$/;

export const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function redis(...commands) {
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

export const guard = f => async request => {
  try {
    return await f(request);
  } catch (e) {
    console.error(e);
    return reply({ error: e.code || 'unavailable' }, 503);
  }
};
