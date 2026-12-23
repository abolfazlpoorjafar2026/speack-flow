// SpeakFlow server for Liara (or any Node host).
// No dependencies: serves the static site from the project root on process.env.PORT
// and provides two OTP endpoints backed by SMS.ir:
//   POST /api/otp/send    { phone }        → sends a 6-digit code
//   POST /api/otp/verify  { phone, code }  → verifies the code
// The SMS.ir API key stays on the server: SMSIR_API_KEY, SMSIR_TEMPLATE_ID
// (optional SMSIR_OTP_PARAM, default CODE) come from the environment.
// Bale wallet payments (bot @speakflowbot, provider token from @botfather):
//   POST /api/bale/order       Bearer <token> { name, phone } → pending order + payUrl (ble.ir/<bot>?start=SF-xxxx)
//   GET  /api/bale/order/:id   Bearer <token> → order status + user plan
//   POST /api/bale/webhook     Bale bot updates (/start, pre_checkout_query, successful_payment)
//   Env: BALE_BOT_TOKEN, BALE_PROVIDER_TOKEN, BALE_BOT_USERNAME (default speakflowbot),
//        BALE_WEBHOOK_SECRET (required in ?secret= or X-Telegram-Bot-Api-Secret-Token),
//        BALE_API_BASE (default https://tapi.bale.ai), BALE_PRICE_RIAL (default 12900000).
// Orders live in DATA_DIR/orders.json on the same persistent disk as the accounts.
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
  return String(value || '').trim().replace(/\s+/g, ' ').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ةۀ]/g, 'ه').replace(/[أإآٱ]/g, 'ا');
}

function looseName(value) {
  return normalizeName(value).replace(/[\s\u200c\u200d\u200e\u200f\u0640]/g, '');
}

function nameMatches(typed, user) {
  const t = normalizeName(typed).split(' ').filter(Boolean);
  const f = normalizeName(user.firstName + ' ' + user.lastName).split(' ').filter(Boolean);
  if (!t.length || !f.length) return false;
  const lt = looseName(typed);
  const lf = looseName(user.firstName + ' ' + user.lastName);
  if (lt === lf) return true;
  if (t.length === f.length && t.every(w => f.includes(w))) return true;
  return lt.length >= 2 && (lf.includes(lt) || lt.includes(lf));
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
  function activePlan(user) {
    return user && user.plan === 'Pro' && Number(user.planUntil) > now() ? 'Pro' : 'Free';
  }
  function publicUser(user) {
    const plan = activePlan(user);
    return { id: user.id, firstName: user.firstName, lastName: user.lastName, name: normalizeName(user.firstName + ' ' + user.lastName), phone: user.phone, plan, planUntil: plan === 'Pro' ? Number(user.planUntil) : 0 };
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
    if (!firstName && !lastName) return { status: 400, body: { ok: false, error: 'نام و نام خانوادگی را وارد کنید.' } };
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
    const typedName = raw.name || ((raw.firstName || '') + ' ' + (raw.lastName || ''));
    const candidates = phone ? db.users.filter(u => u.phone === phone) : db.users.filter(u => nameMatches(typedName, u));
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

  function resolve(rawToken) {
    const token = String(rawToken || '').trim();
    const db = load();
    const session = token && db.sessions[token];
    return (session && db.users.find(u => u.id === session.userId)) || null;
  }

  function activatePro(userId, days) {
    const db = load();
    const user = db.users.find(u => u.id === userId);
    if (!user) return null;
    const base = Math.max(now(), activePlan(user) === 'Pro' ? Number(user.planUntil) || 0 : 0);
    user.plan = 'Pro';
    user.planUntil = base + days * 24 * 60 * 60 * 1000;
    save();
    return user;
  }

  return { completeSignup, login, me, logout, resolve, activatePro, publicUser };
}

// پرداخت کیف پولی بله (بازو): سفارش‌ها در DATA_DIR/orders.json و فعال‌سازی Pro روی حساب کاربر.
const BALE_PRICE_RIAL = 12900000;   // ۱٬۲۹۰٬۰۰۰ تومان، ماهانه
const BALE_DURATION_DAYS = 30;

function createBaleService({ env, fetchImpl, now, root, accounts }) {
  const dir = env.DATA_DIR || path.join(root, 'data');
  const file = path.join(dir, 'orders.json');
  let data = null;

  function load() {
    if (data) return data;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      data = {
        seq: Number.isInteger(parsed.seq) && parsed.seq >= 0 ? parsed.seq : 0,
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      };
    } catch {
      data = { seq: 0, orders: [] };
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
      console.error('orders save failed:', error && error.message);
    }
  }

  const botToken = () => String(env.BALE_BOT_TOKEN || '').trim();
  const providerToken = () => String(env.BALE_PROVIDER_TOKEN || '').trim();
  const botUsername = () => String(env.BALE_BOT_USERNAME || 'speakflowbot').trim().replace(/^@/, '') || 'speakflowbot';
  const priceRial = () => Number(env.BALE_PRICE_RIAL) || BALE_PRICE_RIAL;
  const payLink = id => `https://ble.ir/${botUsername()}?start=${encodeURIComponent(id)}`;
  const isConfigured = () => Boolean(botToken() && providerToken());
  const findOrder = id => load().orders.find(o => o.id === id) || null;
  const publicOrder = o => ({
    id: o.id, plan: o.plan, amount: o.amount, amountToman: Math.round(o.amount / 10),
    status: o.status, createdAt: o.createdAt, paidAt: o.paidAt || 0,
    name: o.name || '', phone: o.phone || '', payUrl: payLink(o.id),
  });

  async function bale(method, payload) {
    const token = botToken();
    if (!token) return { ok: false };
    const base = String(env.BALE_API_BASE || 'https://tapi.bale.ai').replace(/\/+$/, '');
    try {
      const response = await fetchImpl(`${base}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload || {}),
      });
      const result = await response.json().catch(() => ({}));
      return result && typeof result === 'object' ? result : { ok: false };
    } catch (error) {
      console.error('Bale API error:', method, error && error.message);
      return { ok: false };
    }
  }
  const sendMessage = (chatId, text) => bale('sendMessage', { chat_id: chatId, text });

  function createOrder(rawToken, raw) {
    const user = accounts.resolve(rawToken);
    if (!user) return { status: 401, body: { ok: false, error: 'نشست معتبر نیست؛ دوباره وارد حساب شو.' } };
    if (!isConfigured()) return { status: 503, body: { ok: false, error: 'پرداخت با کیف پول بله هنوز فعال نشده.' } };
    const body = raw || {};
    const name = normalizeName(body.name || normalizeName(user.firstName + ' ' + user.lastName));
    const phone = normalizePhone(body.phone || user.phone);
    if (name.split(/\s+/).filter(part => part.length >= 2).length < 2) return { status: 400, body: { ok: false, error: 'نام و نام خانوادگی خریدار را کامل وارد کن.' } };
    if (!phone) return { status: 400, body: { ok: false, error: 'شمارهٔ موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.' } };
    const db = load();
    const t = now();
    const existing = db.orders.slice().reverse().find(o => o.userId === user.id && o.plan === 'Pro' && o.status === 'pending' && t - o.createdAt < 24 * 60 * 60 * 1000);
    if (existing) {
      existing.name = name;
      existing.phone = phone;
      save();
      return { status: 200, body: { ok: true, order: publicOrder(existing), payUrl: payLink(existing.id) } };
    }
    db.seq += 1;
    const order = { id: 'SF-' + String(1000 + db.seq), userId: user.id, plan: 'Pro', amount: priceRial(), status: 'pending', createdAt: t, name, phone };
    db.orders.push(order);
    save();
    return { status: 200, body: { ok: true, order: publicOrder(order), payUrl: payLink(order.id) } };
  }

  function getOrder(rawToken, id) {
    const user = accounts.resolve(rawToken);
    if (!user) return { status: 401, body: { ok: false, error: 'نشست معتبر نیست؛ دوباره وارد حساب شو.' } };
    const order = findOrder(String(id || '').trim());
    if (!order || order.userId !== user.id) return { status: 404, body: { ok: false, error: 'سفارش پیدا نشد.' } };
    return { status: 200, body: { ok: true, order: publicOrder(order), user: accounts.publicUser(user) } };
  }

  async function webhook(rawUpdate, secretQuery, secretHeader) {
    const expected = String(env.BALE_WEBHOOK_SECRET || '').trim();
    if (expected) {
      const given = String(secretQuery || secretHeader || '');
      const a = Buffer.from(given);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { status: 403, body: { ok: false } };
    }
    const update = rawUpdate;
    if (!update || typeof update !== 'object') return { status: 400, body: { ok: false } };

    const pq = update.pre_checkout_query;
    if (pq && typeof pq === 'object') {
      const order = findOrder(String(pq.invoice_payload || ''));
      const valid = Boolean(order && order.status === 'pending' && Number(pq.total_amount) === order.amount && (!pq.currency || pq.currency === 'IRR'));
      await bale('answerPreCheckoutQuery', valid
        ? { pre_checkout_query_id: pq.id, ok: true }
        : { pre_checkout_query_id: pq.id, ok: false, error_message: 'این سفارش معتبر نیست؛ از صفحهٔ پرداخت دوباره شروع کن.' });
      return { status: 200, body: { ok: true } };
    }

    const message = update.message;
    if (!message || typeof message !== 'object') return { status: 200, body: { ok: true } };
    const chatId = message.chat && message.chat.id;

    const sp = message.successful_payment;
    if (sp && typeof sp === 'object') {
      const order = findOrder(String(sp.invoice_payload || ''));
      if (!order || order.status === 'paid') return { status: 200, body: { ok: true } };
      if (Number(sp.total_amount) !== order.amount || (sp.currency && sp.currency !== 'IRR')) {
        console.error('Bale payment mismatch:', order.id, sp.total_amount, sp.currency);
        return { status: 200, body: { ok: true } };
      }
      order.status = 'paid';
      order.paidAt = now();
      order.chargeId = String(sp.telegram_payment_charge_id || '');
      order.trackingCode = String(sp.provider_payment_charge_id || '');
      if (chatId !== undefined) order.chatId = chatId;
      save();
      accounts.activatePro(order.userId, BALE_DURATION_DAYS);
      if (chatId !== undefined) await sendMessage(chatId, 'پرداخت تأیید شد و اشتراک Pro برای یک ماه فعال شد. به SpeakFlow برگرد و یادگیریت رو ادامه بده.');
      return { status: 200, body: { ok: true } };
    }

    const text = String(message.text || '').trim();
    const start = text.match(/^\/start(?:@[A-Za-z0-9_]+)?(?:\s+(\S+))?$/);
    if (start) {
      const payload = start[1] || '';
      if (!payload) {
        await sendMessage(chatId, 'سلام! برای خرید اشتراک Pro، از صفحهٔ پرداخت SpeakFlow دکمهٔ «پرداخت با کیف پول بله» رو بزن.');
        return { status: 200, body: { ok: true } };
      }
      const order = findOrder(payload);
      if (!order) {
        await sendMessage(chatId, 'این سفارش پیدا نشد. از صفحهٔ پرداخت SpeakFlow دوباره شروع کن.');
        return { status: 200, body: { ok: true } };
      }
      if (order.status === 'paid') {
        await sendMessage(chatId, 'این سفارش قبلاً پرداخت شده و اشتراک Pro فعاله.');
        return { status: 200, body: { ok: true } };
      }
      if (order.status !== 'pending') {
        await sendMessage(chatId, 'این سفارش فعال نیست. از صفحهٔ پرداخت SpeakFlow دوباره شروع کن.');
        return { status: 200, body: { ok: true } };
      }
      order.chatId = chatId;
      save();
      await bale('sendInvoice', {
        chat_id: chatId,
        title: 'اشتراک SpeakFlow Pro — یک ماه',
        description: 'دسترسی کامل به مسیر یادگیری، پلنر زبان، تمرین نوشتاری و مرور برای یک ماه',
        payload: order.id,
        provider_token: providerToken(),
        prices: JSON.stringify([{ label: 'اشتراک Pro یک‌ماهه SpeakFlow', amount: order.amount }]),
      });
      return { status: 200, body: { ok: true } };
    }
    return { status: 200, body: { ok: true } };
  }

  return { createOrder, getOrder, webhook };
}

function createServer(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetch || global.fetch;
  const now = options.now || (() => Date.now());
  const otp = createOtpService({ env, fetchImpl, now });
  const accounts = createAccountService({ env, now, root });
  const bale = createBaleService({ env, fetchImpl, now, root, accounts });
  const bearerToken = req => {
    const header = String(req.headers.authorization || '');
    return header.startsWith('Bearer ') ? header.slice(7) : '';
  };

  return http.createServer(async (req, res) => {
    let pathname, searchParams;
    try {
      const parsedUrl = new URL(req.url, 'http://localhost');
      pathname = decodeURIComponent(parsedUrl.pathname);
      searchParams = parsedUrl.searchParams;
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
    if (pathname === '/api/bale/order') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
      const body = await readJson(req);
      if (!body) return json(res, 400, { ok: false, error: 'درخواست نامعتبر است.' });
      const result = bale.createOrder(bearerToken(req), body);
      return json(res, result.status, result.body);
    }
    if (pathname.startsWith('/api/bale/order/')) {
      if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET' });
      const result = bale.getOrder(bearerToken(req), pathname.slice('/api/bale/order/'.length));
      return json(res, result.status, result.body);
    }
    if (pathname === '/api/bale/webhook') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
      const body = await readJson(req, 65536);
      if (!body) return json(res, 400, { ok: false });
      const result = await bale.webhook(body, searchParams.get('secret'), req.headers['x-telegram-bot-api-secret-token']);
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
