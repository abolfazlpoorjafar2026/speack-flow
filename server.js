// SpeakFlow server for Liara (or any Node host).
// No dependencies: serves the static site from the project root on process.env.PORT
// and provides two OTP endpoints backed by SMS.ir:
//   POST /api/otp/send    { phone }        → sends a 6-digit code
//   POST /api/otp/verify  { phone, code }  → verifies the code
// The SMS.ir API key stays on the server: SMSIR_API_KEY, SMSIR_TEMPLATE_ID
// (optional SMSIR_OTP_PARAM, default CODE) come from the environment.
// Accounts (users, salted password hashes, sessions) live in DATA_DIR/accounts.json
// on the persistent disk (liara.json mounts the disk at /data).
//   POST /api/auth/complete-signup { firstName, lastName, phone, password, confirm }
//   POST /api/auth/login           { name, password }  (or { phone, password })
//   GET  /api/auth/me              Authorization: Bearer <token>
//   POST /api/auth/logout          Authorization: Bearer <token>
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
const port = Number(process.env.PORT) || 3000;

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
};

// Server-side files that must never be served to the browser.
const blockedFiles = new Set(['server.js', 'deploy-liara.cjs', 'package.json', 'package-lock.json', 'landing.test.cjs', 'login-pages-code.txt', 'liara.json']);

const OTP_TTL_MS = 2 * 60 * 1000;          // کد تا ۲ دقیقه معتبر است
const RESEND_MS = 60 * 1000;               // فاصلهٔ ارسال مجدد
const MAX_ATTEMPTS = 5;                    // حداکثر تلاش اشتباه برای هر کد
const WINDOW_MS = 60 * 60 * 1000;          // پنجرهٔ محدودیت ارسال
const PHONE_MAX_SENDS = 6;                 // حداکثر ارسال در ساعت برای هر شماره
const IP_MAX_SENDS = 30;                   // حداکثر ارسال در ساعت برای هر IP

function json(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(text);
}

function toEnglishDigits(value) {
  return String(value || '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function normalizePhone(raw) {
  let digits = toEnglishDigits(raw).replace(/[^0-9]/g, '');
  if (digits.startsWith('0098')) digits = '0' + digits.slice(4);
  else if (digits.startsWith('98') && digits.length === 12) digits = '0' + digits.slice(2);
  else if (digits.length === 10 && digits.startsWith('9')) digits = '0' + digits;
  return /^09[0-9]{9}$/.test(digits) ? digits : '';
}

function readJson(req, limit = 4096) {
  return new Promise(resolve => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > limit) return resolve(null);
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        resolve(value && typeof value === 'object' && !Array.isArray(value) ? value : null);
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

function createOtpService({ env, fetchImpl, now }) {
  const codes = new Map(); // phone -> { code, expiresAt, attempts }
  const sends = new Map(); // 'p:<phone>' / 'i:<ip>' -> [timestamps]
  const apiKey = () => String(env.SMSIR_API_KEY || '').trim();
  const templateId = () => Number(env.SMSIR_TEMPLATE_ID) || 0;
  const paramName = () => String(env.SMSIR_OTP_PARAM || 'CODE');

  function recent(key, t) {
    const list = (sends.get(key) || []).filter(x => t - x < WINDOW_MS);
    if (list.length) sends.set(key, list);
    else sends.delete(key);
    return list;
  }
  function record(key, t) {
    const list = recent(key, t);
    list.push(t);
    sends.set(key, list);
  }
  function cleanup(t) {
    for (const [phone, item] of codes) if (!item || item.expiresAt <= t) codes.delete(phone);
  }

  async function send(rawPhone, ip) {
    const phone = normalizePhone(rawPhone);
    if (!phone) return { status: 400, body: { ok: false, error: 'شمارهٔ موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.' } };
    const t = now();
    cleanup(t);
    const phoneKey = 'p:' + phone;
    const ipKey = 'i:' + (ip || 'unknown');
    const phoneRecent = recent(phoneKey, t);
    const ipRecent = recent(ipKey, t);
    const last = phoneRecent.length ? phoneRecent[phoneRecent.length - 1] : 0;
    if (last && t - last < RESEND_MS) {
      return { status: 429, body: { ok: false, error: 'کمی صبر کن؛ تا ارسال کد بعدی چند ثانیه مانده.', retryAfter: Math.ceil((RESEND_MS - (t - last)) / 1000) } };
    }
    if (phoneRecent.length >= PHONE_MAX_SENDS || ipRecent.length >= IP_MAX_SENDS) {
      return { status: 429, body: { ok: false, error: 'تعداد درخواست‌ها زیاد شده؛ کمی بعد دوباره امتحان کن.', retryAfter: 600 } };
    }
    if (!apiKey() || !templateId()) return { status: 503, body: { ok: false, error: 'سرویس پیامک هنوز تنظیم نشده.' } };

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    try {
      const response = await fetchImpl('https://api.sms.ir/v1/send/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'x-api-key': apiKey() },
        body: JSON.stringify({ mobile: phone, templateId: templateId(), parameters: [{ name: paramName(), value: code }] }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data || data.status !== 1) {
        console.error('SMS.ir send failed:', response && response.status, data && data.message);
        return { status: 502, body: { ok: false, error: 'ارسال پیامک ناموفق بود؛ کمی بعد دوباره امتحان کن.' } };
      }
    } catch (error) {
      console.error('SMS.ir request error:', error && error.message);
      return { status: 502, body: { ok: false, error: 'ارسال پیامک ناموفق بود؛ کمی بعد دوباره امتحان کن.' } };
    }

    codes.set(phone, { code, expiresAt: t + OTP_TTL_MS, attempts: 0 });
    record(phoneKey, t);
    record(ipKey, t);
    return { status: 200, body: { ok: true, resendAfter: Math.round(RESEND_MS / 1000), expiresIn: Math.round(OTP_TTL_MS / 1000) } };
  }

  function verify(rawPhone, rawCode) {
    const phone = normalizePhone(rawPhone);
    if (!phone) return { status: 400, body: { ok: false, error: 'شمارهٔ موبایل معتبر نیست.' } };
    const code = toEnglishDigits(rawCode).replace(/[^0-9]/g, '');
    if (!/^[0-9]{6}$/.test(code)) return { status: 400, body: { ok: false, error: 'کد باید شش رقم باشد.' } };
    const t = now();
    const entry = codes.get(phone);
    if (!entry || entry.expiresAt <= t) {
      codes.delete(phone);
      return { status: 410, body: { ok: false, error: 'کد منقضی شده؛ دوباره کد بگیر.' } };
    }
    if (entry.attempts >= MAX_ATTEMPTS) {
      codes.delete(phone);
      return { status: 429, body: { ok: false, error: 'تعداد تلاش‌ها زیاد شد؛ کد تازه بگیر.' } };
    }
    if (entry.code !== code) {
      entry.attempts += 1;
      if (entry.attempts >= MAX_ATTEMPTS) {
        codes.delete(phone);
        return { status: 429, body: { ok: false, error: 'تعداد تلاش‌ها زیاد شد؛ کد تازه بگیر.' } };
      }
      return { status: 401, body: { ok: false, error: 'کد درست نیست؛ دوباره امتحان کن.' } };
    }
    codes.delete(phone);
    return { status: 200, body: { ok: true } };
  }

  return { send, verify };
}

function normalizeName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

function createAccountService({ env, now, root }) {
  const dir = env.DATA_DIR || path.join(root, 'data');
  const file = path.join(dir, 'accounts.json');
  let data = null;

  function load() {
    if (data) return data;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      data = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: parsed.sessions && typeof parsed.sessions === 'object' && !Array.isArray(parsed.sessions) ? parsed.sessions : {},
      };
    } catch {
      data = { users: [], sessions: {} };
    }
    return data;
  }
  function save() {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = file + '.' + process.pid + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
      fs.renameSync(tmp, file);
    } catch (error) {
      console.error('accounts save failed:', error && error.message);
    }
  }
  function publicUser(user) {
    return { id: user.id, firstName: user.firstName, lastName: user.lastName, name: normalizeName(user.firstName + ' ' + user.lastName), phone: user.phone };
  }
  function newSession(user) {
    const token = crypto.randomBytes(32).toString('hex');
    data.sessions[token] = { userId: user.id, createdAt: now() };
    save();
    return token;
  }
  function checkPassword(user, password) {
    const expected = Buffer.from(String(user.hash || ''), 'hex');
    const actual = Buffer.from(hashPassword(password, user.salt), 'hex');
    return expected.length === actual.length && expected.length > 0 && crypto.timingSafeEqual(expected, actual);
  }

  function completeSignup(raw) {
    const phone = normalizePhone(raw.phone);
    const firstName = normalizeName(raw.firstName);
    const lastName = normalizeName(raw.lastName);
    const password = String(raw.password || '');
    const confirm = raw.confirm === undefined ? password : String(raw.confirm || '');
    if (!phone) return { status: 400, body: { ok: false, error: 'شمارهٔ موبایل معتبر نیست.' } };
    if (firstName.length < 2 || lastName.length < 2) return { status: 400, body: { ok: false, error: 'نام و نام خانوادگی باید دست‌کم دو حرف باشند.' } };
    if (password.length < 8) return { status: 400, body: { ok: false, error: 'رمز عبور باید دست‌کم ۸ کاراکتر باشد.' } };
    if (password !== confirm) return { status: 400, body: { ok: false, error: 'تکرار رمز عبور با رمز عبور یکسان نیست.' } };
    const db = load();
    if (db.users.some(u => u.phone === phone)) return { status: 409, body: { ok: false, error: 'این شماره قبلاً ثبت‌نام کرده؛ از صفحهٔ ورود وارد شو.' } };
    const salt = crypto.randomBytes(16).toString('hex');
    const user = { id: crypto.randomUUID(), firstName, lastName, phone, salt, hash: hashPassword(password, salt), createdAt: now() };
    db.users.push(user);
    const token = newSession(user);
    return { status: 200, body: { ok: true, user: publicUser(user), token } };
  }

  function login(raw) {
    const password = String(raw.password || '');
    const phone = raw.phone ? normalizePhone(raw.phone) : '';
    const name = raw.name ? normalizeName(raw.name) : normalizeName((raw.firstName || '') + ' ' + (raw.lastName || ''));
    if (!phone && !name) return { status: 400, body: { ok: false, error: 'نام و نام خانوادگی را وارد کنید.' } };
    if (!password) return { status: 400, body: { ok: false, error: 'رمز عبور را وارد کنید.' } };
    const db = load();
    const candidates = phone ? db.users.filter(u => u.phone === phone) : db.users.filter(u => normalizeName(u.firstName + ' ' + u.lastName) === name);
    const user = candidates.find(u => checkPassword(u, password));
    if (!user) return { status: 401, body: { ok: false, error: 'نام یا رمز عبور درست نیست.' } };
    const token = newSession(user);
    return { status: 200, body: { ok: true, user: publicUser(user), token } };
  }

  function me(rawToken) {
    const token = String(rawToken || '').trim();
    const db = load();
    const session = token && db.sessions[token];
    const user = session && db.users.find(u => u.id === session.userId);
    if (!user) return { status: 401, body: { ok: false, error: 'نشست معتبر نیست.' } };
    return { status: 200, body: { ok: true, user: publicUser(user) } };
  }

  function logout(rawToken) {
    const token = String(rawToken || '').trim();
    const db = load();
    if (token && db.sessions[token]) {
      delete db.sessions[token];
      save();
    }
    return { status: 200, body: { ok: true } };
  }

  return { completeSignup, login, me, logout };
}

function createServer(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetch || global.fetch;
  const now = options.now || (() => Date.now());
  const otp = createOtpService({ env, fetchImpl, now });
  const accounts = createAccountService({ env, now, root });

  return http.createServer(async (req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad request');
      return;
    }

    if (pathname === '/api/otp/send' || pathname === '/api/otp/verify') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
      const body = await readJson(req);
      if (!body) return json(res, 400, { ok: false, error: 'درخواست نامعتبر است.' });
      const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const ip = forwarded || (req.socket && req.socket.remoteAddress) || '';
      const result = pathname === '/api/otp/send' ? await otp.send(body.phone, ip) : otp.verify(body.phone, body.code);
      return json(res, result.status, result.body);
    }
    if (pathname === '/api/auth/complete-signup' || pathname === '/api/auth/login') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
      const body = await readJson(req);
      if (!body) return json(res, 400, { ok: false, error: 'درخواست نامعتبر است.' });
      const result = pathname.endsWith('complete-signup') ? accounts.completeSignup(body) : accounts.login(body);
      return json(res, result.status, result.body);
    }
    if (pathname === '/api/auth/me' || pathname === '/api/auth/logout') {
      const isMe = pathname.endsWith('/me');
      if (req.method !== (isMe ? 'GET' : 'POST')) return json(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: isMe ? 'GET' : 'POST' });
      const header = String(req.headers.authorization || '');
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const result = isMe ? accounts.me(token) : accounts.logout(token);
      return json(res, result.status, result.body);
    }
    if (pathname.startsWith('/api/')) return json(res, 404, { ok: false, error: 'Not found' });

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
      res.end('Method not allowed');
      return;
    }

    if (pathname === '/') pathname = '/index.html';

    const segments = pathname.split('/').filter(Boolean);
    const blocked = segments.some(s => s.startsWith('.') || s === 'node_modules' || s === 'data' || blockedFiles.has(s.toLowerCase()));
    const file = path.normalize(path.join(root, pathname));
    if (blocked || !file.startsWith(root + path.sep)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, {
        'Content-Type': types[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    });
  });
}

if (require.main === module) {
  createServer().listen(port, () => {
    console.log(`SpeakFlow is running on port ${port}`);
  });
}

module.exports = { createServer, normalizePhone };
