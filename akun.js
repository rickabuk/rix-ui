const crypto = require('crypto');
const { redis, LIMITS } = require('./limit');
const hash = (pass, salt) => crypto.scryptSync(pass, salt, 32).toString('hex');
const newKey = () => 'rix_' + crypto.randomBytes(24).toString('hex');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const fail = (res, code, error) => res.status(code).json({ status: false, error });

module.exports = function (app) {
  // maksimal 20 percobaan per jam per IP
  const route = (path, fn) => app.post(path, async (req, res) => {
    try {
      const id = `try:${req.ip}:${Math.floor(Date.now() / 3600e3)}`;
      const [n] = await redis([['INCR', id], ['EXPIRE', id, 3600]]);
      if (n > 20) return fail(res, 429, 'Terlalu banyak percobaan, coba lagi nanti');
      await fn(req.body || {}, req, res);
    } catch (error) {
      console.error(error);
      fail(res, 503, 'Database belum tersedia');
    }
  });
  const find = async name => {
    const [raw] = await redis([['HGET', 'users', name]]);
    return raw && JSON.parse(raw);
  };
  const show = async (res, user) => {
    const [plan] = await redis([['GET', 'key:' + user.key]]);
    res.json({ status: true, key: user.key, plan, limit: LIMITS[plan] });
  };
  const valid = (u, p) => typeof u === 'string' && /^[a-z0-9_]{3,20}$/.test(u) && typeof p === 'string' && p.length >= 8 && p.length <= 100;

  route('/akun/daftar', async ({ username, password }, req, res) => {
    if (!valid(username, password)) return fail(res, 400, 'Username 3-20 huruf kecil/angka/_, password minimal 8 karakter');
    const salt = crypto.randomBytes(16).toString('hex');
    const user = { salt, pass: hash(password, salt), key: newKey() };
    const [made] = await redis([['HSETNX', 'users', username, JSON.stringify(user)]]);
    if (!made) return fail(res, 409, 'Username sudah dipakai');
    await redis([['SET', 'key:' + user.key, 'free']]);
    await show(res, user);
  });

  route('/akun/masuk', async ({ username, password }, req, res) => {
    const user = valid(username, password) && await find(username);
    if (!user || !same(hash(password, user.salt), user.pass)) return fail(res, 401, 'Username atau password salah');
    await show(res, user);
  });

  route('/admin/paket', async ({ username, plan }, req, res) => {
    const admin = process.env.ADMIN_PASSWORD;
    if (!admin || !same(String(req.get('x-admin-password') || ''), admin)) return fail(res, 401, 'Password admin salah');
    if (!Object.hasOwn(LIMITS, plan)) return fail(res, 400, 'Paket tidak dikenal');
    const user = await find(String(username));
    if (!user) return fail(res, 404, 'User tidak ditemukan');
    await redis([['SET', 'key:' + user.key, plan]]);
    await show(res, user);
  });
};
