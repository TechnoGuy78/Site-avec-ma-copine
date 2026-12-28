// Connexion par code secret. Le hash Redis « acces » contient :
//   code : le code, salé et haché ; il n'est jamais écrit dans ce dépôt
//   salon : le salon du couple, choisi à la première connexion réussie
//   deco : leur décor {hero, miel, ciel, mot}, la scène d'accueil, un avatar par joueur et une phrase
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { CODE, guard, redis, reply } from '../lib/commun.js';

const DIGITS = /^\d{6}$/;
// Six chiffres se devinent vite : on limite les essais ratés, par adresse et pour tout le monde
const PER_IP = 5, IP_WINDOW = 3600;
const TOTAL = 30, TOTAL_WINDOW = 24 * 3600;

const hash = (code, salt) => scryptSync(code, salt, 32);
const read = async request => { try { return await request.json(); } catch { return {}; } };

// Vérifie le code ; renvoie une réponse d'erreur, ou rien s'il est bon
async function refuse(request, code) {
  if (!DIGITS.test(code || '')) return reply({ error: 'bad_code' }, 400);
  const ip = createHash('sha256').update(request.headers.get('x-real-ip') || '').digest('hex').slice(0, 24);
  const mine = `essais:${ip}`, all = 'essais:tous';
  const [saved, n, , total] = await redis(
    ['HGET', 'acces', 'code'],
    ['INCR', mine], ['EXPIRE', mine, IP_WINDOW, 'NX'],
    ['INCR', all], ['EXPIRE', all, TOTAL_WINDOW, 'NX'],
  );
  if (n > PER_IP || total > TOTAL) {
    await redis(['DECR', all]);
    return reply({ error: 'too_many' }, 429);
  }
  if (!saved) return reply({ error: 'no_code' }, 409);
  const [salt, good] = saved.split(':');
  if (!timingSafeEqual(hash(code, salt), Buffer.from(good, 'hex'))) return reply({ error: 'wrong', left: PER_IP - n }, 401);
  await redis(['DECR', mine], ['DECR', all]);
}

// Se connecter
export const POST = guard(async request => {
  const b = await read(request);
  const no = await refuse(request, b?.code);
  if (no) return no;
  // La première connexion garde le salon déjà utilisé par ce téléphone, scores compris
  const room = CODE.test(b.room || '') ? b.room : randomBytes(8).toString('hex');
  const [, salon] = await redis(['HSETNX', 'acces', 'salon', room], ['HGET', 'acces', 'salon']);
  return reply({ room: salon });
});

// Le décor, seulement pour qui connaît le salon du couple
export const GET = guard(async request => {
  const s = new URL(request.url).searchParams.get('s') || '';
  if (!CODE.test(s)) return reply({ error: 'bad_code' }, 400);
  const [salon, deco] = await redis(['HGET', 'acces', 'salon'], ['HGET', 'acces', 'deco']);
  return salon === s ? reply({ deco: deco ? JSON.parse(deco) : null }) : reply({ error: 'forbidden' }, 403);
});

// {code} choisit le code, une seule fois. {code, deco} change le décor, avec le bon code.
export const PUT = guard(async request => {
  const b = await read(request);
  if (b?.deco) {
    const no = await refuse(request, b.code);
    if (no) return no;
    const text = JSON.stringify(b.deco);
    if (text.length > 100_000) return reply({ error: 'too_big' }, 413);
    await redis(['HSET', 'acces', 'deco', text]);
    return reply({ ok: true });
  }
  if (!DIGITS.test(b?.code || '')) return reply({ error: 'bad_code' }, 400);
  const salt = randomBytes(16).toString('hex');
  const [fresh] = await redis(['HSETNX', 'acces', 'code', `${salt}:${hash(b.code, salt).toString('hex')}`]);
  return fresh ? reply({ ok: true }) : reply({ error: 'exists' }, 409);
});
