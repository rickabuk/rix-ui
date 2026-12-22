// Limit harian: free (tanpa key, per IP) 25, reguler 500, vip 1000.
// API key diatur di env: API_KEYS="kunciA:reguler,kunciB:vip"
const LIMITS = { free: 25, reguler: 500, vip: 1000 };
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const memory = new Map(); // hanya untuk tes lokal

const keys = new Map((process.env.API_KEYS || '').split(',')
  .map(x => x.trim().split(':')).filter(([k, p]) => k && Object.hasOwn(LIMITS, p)));

async function redis(commands) {
  const res = await fetch(URL_ + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN },
    body: JSON.stringify(commands)
  });
  if (!res.ok) throw new Error('Redis ' + res.status);
  return (await res.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}

async function count(id, add) {
  if (URL_ && TOKEN) {
    const [n] = await redis(add ? [['INCR', id], ['EXPIRE', id, 172800]] : [['GET', id]]);
    return Number(n || 0);
  }
  if (process.env.VERCEL) throw new Error('Database limit belum diatur');
  const n = (memory.get(id) || 0) + (add ? 1 : 0);
  memory.set(id, n);
  return n;
}

module.exports = function (app) {
  const handle = add => async (req, res, next) => {
    const key = req.query.apikey || req.get('x-api-key');
    let saved = key && keys.get(key);
    try { if (key && !saved && URL_ && TOKEN) [saved] = await redis([['GET', 'key:' + key]]); }
    catch { return res.status(503).json({ status: false, error: 'Database tidak bisa diakses' }); }
    if (key && !saved) return res.status(401).json({ status: false, error: 'API key tidak valid' });
    const plan = saved || 'free';
    const limit = LIMITS[plan];
    const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); // reset 00.00 WIB
    try {
      const used = await count(`limit:${day}:${plan === 'free' ? req.ip : key}`, add);
      res.set({ 'X-RateLimit-Limit': limit, 'X-RateLimit-Remaining': Math.max(limit - used, 0) });
      if (!add) return res.json({ status: true, plan, limit, used: Math.min(used, limit), remaining: Math.max(limit - used, 0) });
      if (used > limit) return res.status(429).json({ status: false, error: `Limit harian ${plan} (${limit}) sudah habis` });
      next();
    } catch (error) {
      console.error(error);
      res.status(503).json({ status: false, error: 'Sistem limit belum tersedia' });
    }
  };
  app.get('/apikey/check', handle(false));
  app.use(['/ai', '/down', '/random', '/search'], handle(true));
};

module.exports.redis = redis;
module.exports.LIMITS = LIMITS;
