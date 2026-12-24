const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const C = require('./flow.js');
const html = fs.readFileSync(`${__dirname}/index.html`, 'utf8');
const appSource = fs.readFileSync(`${__dirname}/app.js`, 'utf8');

function setup(raw = null, opts = {}) {
  const elements = new Map();
  class Element {
    constructor() { this.listeners = {}; this.dataset = {}; this.attrs = {}; this.checked = false; this.hidden = false; this.textContent = ''; this.children = []; const set = new Set(); this.classList = { add: n => set.add(n), remove: n => set.delete(n), contains: n => set.has(n), toggle(n) { if (set.has(n)) { set.delete(n); return false; } set.add(n); return true; } }; }
    set innerHTML(value) { this.html = value; for (const m of value.matchAll(/\bid="([^"]+)"/g)) elements.set(`#${m[1]}`, new Element()); }
    get innerHTML() { return this.html || ''; }
    setAttribute(k, v) { this.attrs[k] = v; }
    addEventListener(n, cb) { (this.listeners[n] ||= []).push(cb); }
    fire(n, data = {}) { (this.listeners[n] || []).forEach(cb => cb({ preventDefault() {}, ...data })); }
    querySelector() { return new Element(); }
    querySelectorAll() { return []; }
    focus() {}
    after(el) { elements.set('#product-app', el); }
  }
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) elements.set(`#${m[1]}`, new Element());
  const tabs = ['cafe', 'film', 'travel'].map(n => { const el = new Element(); el.dataset.scene = n; el.id = `tab-${n}`; return el; });
  // The hero sample card exposes its preview nodes to the landing test.
  for (const id of ['lesson-line', 'user-line', 'better-line', 'tip-line', 'scene-panel']) if (!elements.has(`#${id}`)) elements.set(`#${id}`, new Element());
  const starts = Array.from({ length: 8 }, () => new Element());
  const document = new Element(); document.body = new Element();
  document.querySelector = sel => elements.get(sel) || null;
  document.querySelectorAll = sel => sel === '[data-scene]' ? tabs : sel === '[data-start]' ? starts : [];
  document.createElement = () => new Element();
  const window = new Element(); window.scrollTo = () => {};
  const location = { hash: '' };
  const stored = new Map(raw ? [['speakflow-preview-v1', JSON.stringify(raw)]] : []);
  const localStorage = { getItem: k => stored.get(k) || null, setItem: (k, v) => stored.set(k, v), removeItem: k => stored.delete(k) };
  class FormData { constructor(form) { this.form = form; } get(k) { return this.form.values[k]; } has(k) { return Boolean(this.form.values[k]); } }
  const fetchCalls = [];
  const fetchStub = opts.fetch || (async (url, init) => {
    fetchCalls.push({ url, body: init && init.body ? JSON.parse(init.body) : null });
    return { ok: true, status: 200, json: async () => ({ ok: true, resendAfter: 60, expiresIn: 120 }) };
  });
  const source = appSource.replace(/render\(\);\s*\}\)\(\);\s*$/, 'render(); window.testing = { pages, handlers, render, state: () => state, signIn: () => { signedIn = true; }, pending: v => { passwordPending = v; } }; })();');
  vm.runInNewContext(source, { SFCore: C, document, window, location, localStorage, FormData, console, fetch: fetchStub });
  const api = window.testing;
  const route = name => { location.hash = `#/${name}`; api.render(); };
  const click = (name, dataset = {}) => api.handlers[name]({ dataset });
  return { ...api, elements, window, document, location, stored, starts, tabs, fetchCalls, hero: () => ({ tabs, better: elements.get('#better-line') }), route, click, output: () => elements.get('#product-app').innerHTML };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

function complete(s, stage, topic, now = 1000) { assert.equal(C.start(s, stage, topic), true); s.session.step = 'practice'; assert.equal(C.finish(s, now), true); }

test('landing retains brand, slogan and real internal anchors; obsolete dialog removed', () => {
  assert.match(html, /<html lang="fa" dir="rtl">/);
  assert.match(html, /<p><span class="hero-sub-d">با SpeakFlow آموزش ببین، تمرین کن و انگلیسی رو<br>برای استفاده تو دنیای واقعی یاد بگیر\.<\/span><span class="hero-sub-m">مکالمه واقعی رو با SpeakFlow یادبگیر<\/span><\/p>/);
  assert.doesNotMatch(html, /<dialog|دوره‌ها|اساتید/);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  // the header and footer are intentionally untouched, so the retired #planner anchor is the only dead one
  for (const m of html.matchAll(/href="#(?!\/)([^"]+)"/g)) if (m[1] !== 'planner') assert.ok(ids.includes(m[1]), m[1]);
  for (const file of ['app.js', 'flow.js', 'app.css']) assert.ok(html.includes(file));
});

test('all twenty-three product routes render; links, actions and IDs resolve', () => {
  const a = setup(); a.signIn();
  assert.equal(Object.keys(a.pages).length, 23);
  for (const route of Object.keys(a.pages)) {
    if (route === 'password') a.pending(true);
    a.route(route);
    const output = a.output();
    assert.ok(output.length > 1000, route);
    const ids = [...output.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length, new Set(ids).size, route);
    for (const m of output.matchAll(/href="#\/([^"]+)"/g)) assert.ok(a.pages[m[1]], `${route}: ${m[1]}`);
    for (const m of output.matchAll(/data-action="([^"]+)"/g)) assert.equal(typeof a.handlers[m[1]], 'function', `${route}: ${m[1]}`);
  }
});

test('all CTAs enter signup and protected deep links retain destination', async () => {
  const a = setup();
  for (const button of a.starts) { button.fire('click'); assert.equal(a.location.hash, '/login'); }
  a.route('login');
  assert.match(a.output(), /app-page-title" tabindex="-1">ثبت نام</);
  a.route('planner'); assert.equal(a.location.hash, '/login');
  a.route('login');
  const login = a.elements.get('#login-form');
  login.values = { fullName: 'سارا احمدی', password: 'SI_SECRET_PASSWORD_7BD7Q3VC' };
  login.fire('submit', { target: login });
  await tick();
  assert.equal(a.location.hash, '/planner');
  const loginCall = a.fetchCalls[a.fetchCalls.length - 1];
  assert.equal(loginCall.url, '/api/auth/login');
  assert.deepEqual(loginCall.body, { name: 'سارا احمدی', password: 'SI_SECRET_PASSWORD_7BD7Q3VC' });
});

test('the three-question onboarding screen is removed; start goes straight to signup', () => {
  const a = setup();
  assert.equal(a.pages.onboarding, undefined);
  assert.equal(a.handlers['onboard-pick'], undefined);
  assert.equal(a.handlers['onboard-back'], undefined);
  a.starts[0].fire('click');
  assert.equal(a.location.hash, '/login');
  a.route('login');
  assert.match(a.output(), /app-page-title" tabindex="-1">ثبت نام</);
  assert.doesNotMatch(a.output(), /onboard-|۱ از ۳/);
  a.route('onboarding');
  assert.equal(a.location.hash, '/login');
});

test('login validates names and phone before requesting a code', async () => {
  const a = setup(); a.route('login');
  const form = a.elements.get('#login-form');
  const submit = values => { form.values = values; form.fire('submit', { target: form }); };
  submit({ firstName: '', lastName: '', phone: '09121234567' });
  assert.match(a.elements.get('#login-error').textContent, /نام و نام خانوادگی/);
  assert.notEqual(a.location.hash, '/verify');
  submit({ firstName: 'ا', lastName: 'پ', phone: '0812345' });
  assert.match(a.elements.get('#login-error').textContent, /۰۹/);
  assert.notEqual(a.location.hash, '/verify');
  submit({ firstName: 'ا', lastName: 'پ', phone: '0912 123 4567' });
  await tick();
  assert.equal(a.location.hash, '/verify');
  assert.equal(a.fetchCalls.length, 1, 'only the valid submit asks for a code');
  assert.equal(a.fetchCalls[0].url, '/api/otp/send');
  assert.deepEqual(a.fetchCalls[0].body, { phone: '09121234567' });
  assert.equal(a.state().preferences.interest, 'cafe');
  const b = setup(); b.route('login');
  const bf = b.elements.get('#login-form');
  bf.values = { fullName: '', phone: '09121234567' };
  bf.fire('submit', { target: bf });
  assert.match(b.elements.get('#login-error').textContent, /نام و نام خانوادگی/);
  assert.notEqual(b.location.hash, '/verify');
  bf.values = { fullName: 'ابوالفضل', phone: '09121234567' };
  bf.fire('submit', { target: bf });
  await tick();
  assert.equal(b.location.hash, '/verify');
  b.route('verify');
  assert.match(b.output(), /کد ارسال‌شده به شماره <bdi>۰۹۱۲۱۲۳۴۵۶۷<\/bdi> رو وارد کنید\./);
});

test('login page has no side panel, consent box or demo login and sits centered', () => {
  const a = setup(); a.route('login');
  const out = a.output();
  assert.match(out, /class="auth-page auth-page-single"/);
  assert.doesNotMatch(out, /auth-aside|auth-legal|privacy-consent|auth-demo|data-action="demo-login"/);
  assert.equal(a.handlers['demo-login'], undefined);
  assert.match(out, /class="auth-brand en">Speak<span>Flow<\/span>/);
  assert.doesNotMatch(out, /auth-kicker/);
  assert.ok(a.document.body.classList.contains('auth-screen'));
  assert.ok(out.indexOf('auth-brand') < out.indexOf('app-page-title'), 'the SpeakFlow wordmark sits above the title');
  assert.match(out, /برای ساخت حساب کاربری اطلاعات زیر را وارد کنید\./);
  assert.match(out, /<button class="button auth-submit" type="submit">دریافت کد<\/button>/);
  assert.match(out, /name="fullName"[^>]*placeholder="نام و نام خانوادگی"/);
  assert.doesNotMatch(out, /پیامک می‌شود\. در این نسخه/);
});

test('verify page follows the OTP design: brand, title with yellow word, six code boxes, timer, resend and change number', async () => {
  const a = setup(); a.route('login');
  const login = a.elements.get('#login-form');
  login.values = { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233' };
  login.fire('submit', { target: login });
  await tick();
  a.route('verify');
  const out = a.output();
  assert.match(out, /class="auth-brand en">Speak<span>Flow<\/span>/);
  assert.match(out, /class="app-page-title auth-hero-title" tabindex="-1">کد <span class="hl">تأیید<\/span> رو وارد کن</);
  assert.match(out, /کد ارسال‌شده به شماره <bdi>۰۹۳۵۱۱۱۲۲۳۳<\/bdi> رو وارد کنید\./);
  assert.equal([...out.matchAll(/class="otp-box"/g)].length, 6);
  assert.match(out, /<input type="hidden" id="auth-code" name="code"/);
  assert.match(out, /id="verify-timer"/);
  assert.match(out, /data-action="code-resend" disabled>ارسال مجدد</);
  assert.match(out, /data-action="edit-phone">تغییر شماره</);
  assert.match(out, /auth-submit" type="submit">تأیید کد</);
  assert.doesNotMatch(out, /auth-kicker|auth-switch|app-demo-controls/);
  assert.ok(out.indexOf('otp-row') < out.indexOf('verify-timer'));
  assert.ok(out.indexOf('verify-timer') < out.indexOf('auth-submit'), 'timer sits above the submit button');
  assert.ok(out.indexOf('auth-submit') < out.indexOf('verify-links'), 'links sit below the submit button');
});

test('verify rejects a short code and shows the phone number without the name', async () => {
  const a = setup(); a.route('login');
  const login = a.elements.get('#login-form');
  login.values = { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233' };
  login.fire('submit', { target: login });
  await tick();
  a.route('verify');
  assert.doesNotMatch(a.output(), /سارا احمدی/);
  assert.match(a.output(), /کد ارسال‌شده به شماره <bdi>۰۹۳۵۱۱۱۲۲۳۳<\/bdi> رو وارد کنید\./);
  const verify = a.elements.get('#verify-form');
  verify.values = { code: '12' };
  verify.fire('submit', { target: verify });
  assert.match(a.output(), /شش رقم/);
});

test('password page after the code matches the auth cards: brand, title, two password fields and yellow button, no extra notes', async () => {
  const a = setup(); a.route('login');
  const login = a.elements.get('#login-form');
  login.values = { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233' };
  login.fire('submit', { target: login });
  await tick();
  a.route('verify');
  const verify = a.elements.get('#verify-form');
  verify.values = { code: '123456' };
  verify.fire('submit', { target: verify });
  await tick();
  assert.equal(a.location.hash, '/password');
  a.route('password');
  const out = a.output();
  assert.match(out, /class="auth-page auth-page-single"/);
  assert.ok(a.document.body.classList.contains('auth-screen'));
  assert.ok(out.indexOf('auth-brand') < out.indexOf('app-page-title'), 'the wordmark sits above the title');
  assert.match(out, /class="app-page-title auth-hero-title" tabindex="-1">رمز <span class="hl">عبور<\/span> رو تنظیم کن</);
  assert.equal([...out.matchAll(/type="password"/g)].length, 2);
  assert.match(out, /placeholder="رمز عبور"/);
  assert.match(out, /placeholder="تکرار رمز عبور"/);
  assert.equal([...out.matchAll(/class="auth-eye"/g)].length, 2);
  assert.match(out, /class="auth-eye" data-eye="auth-password-confirm" aria-label="نمایش رمز عبور" aria-pressed="false"/);
  assert.match(out, /class="button auth-submit" type="submit">ثبت رمز عبور</);
  assert.doesNotMatch(out, /auth-switch|verify-links|verify-timer|otp-box|app-kicker|<small/);
  const form = a.elements.get('#password-form');
  form.values = { password: 'abc', confirm: 'short' };
  form.fire('submit', { target: form });
  assert.match(a.elements.get('#password-error').textContent, /دست‌کم ۸/);
  assert.equal(a.location.hash, '#/password');
  form.values = { password: 'SI_SECRET_PASSWORD_78G2N7TQ', confirm: 'secret124' };
  form.fire('submit', { target: form });
  assert.match(a.elements.get('#password-error').textContent, /یکسان نیست/);
  form.values = { password: 'SECRET_PS_4R8HZX9G', confirm: 'SECRET_PS_4R8HZX9G' };
  form.fire('submit', { target: form });
  await tick();
  assert.equal(a.location.hash, '/dashboard');
  const signupCall = a.fetchCalls[a.fetchCalls.length - 1];
  assert.equal(signupCall.url, '/api/auth/complete-signup');
  assert.deepEqual(signupCall.body, { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233', password: 'SECRET_PS_4R8HZX9G', confirm: 'SECRET_PS_4R8HZX9G' });
});

test('password page is only reachable right after the code is confirmed', () => {
  const a = setup(); a.route('password');
  assert.equal(a.location.hash, '/login');
  const b = setup(); b.signIn(); b.route('password');
  assert.equal(b.location.hash, '/dashboard');
});

test('auth pages animate between signup, code and password with direction', async () => {
  const a = setup(); a.route('login');
  assert.match(a.output(), /data-auth-dir="fwd"/);
  const login = a.elements.get('#login-form');
  login.values = { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233' };
  login.fire('submit', { target: login });
  await tick();
  a.route('verify');
  assert.match(a.output(), /data-auth-dir="fwd"/);
  a.route('verify');
  assert.match(a.output(), /data-auth-dir="none"/);
  const v = a.elements.get('#verify-form'); v.values = { code: '123456' }; v.fire('submit', { target: v });
  await tick();
  a.route('password');
  assert.match(a.output(), /data-auth-dir="fwd"/);
  a.route('login');
  assert.match(a.output(), /data-auth-dir="back"/);
});

test('login page switches between signup and sign-in copy', () => {
  const a = setup(); a.route('login');
  assert.match(a.output(), /app-page-title" tabindex="-1">ثبت نام</);
  assert.match(a.output(), /نام خانوادگی/);
  assert.match(a.output(), /دریافت کد/);
  a.click('toggle-auth'); a.route('login');
  const out = a.output();
  assert.match(out, /app-page-title" tabindex="-1">ورود</);
  assert.match(out, /name="fullName"[^>]*placeholder="نام و نام خانوادگی"/);
  assert.match(out, /name="password" type="password"[^>]*placeholder="رمز عبور"/);
  assert.match(out, /data-action="forgot-password">رمز را فراموش کردم\.</);
  assert.match(out, /<button class="button auth-submit" type="submit">ورود به حساب<\/button>/);
  assert.doesNotMatch(out, /شماره موبایل|auth-phone-field|با شمارهٔ موبایل و کد پیامکی|دریافت کد/);
  assert.match(out, /<span>حساب ندارید؟<\/span><button type="button" class="auth-link" data-action="toggle-auth">ثبت نام<\/button>/);
  a.click('forgot-password'); a.route('login');
  assert.match(a.output(), /app-page-title" tabindex="-1">ثبت نام</);
  assert.match(a.output(), /دریافت کد/);
});

test('login card with name and password enters the app directly and validates both fields', async () => {
  const a = setup(); a.route('login'); a.click('toggle-auth'); a.route('login');
  const form = a.elements.get('#login-form');
  const submit = values => { form.values = values; form.fire('submit', { target: form }); };
  submit({ fullName: '', password: 'SI_SECRET_PASSWORD_D5C9VF6N' });
  assert.match(a.elements.get('#login-error').textContent, /نام و نام خانوادگی/);
  assert.equal(a.location.hash, '#/login');
  submit({ fullName: 'سارا احمدی', password: '' });
  assert.match(a.elements.get('#login-error').textContent, /رمز عبور/);
  assert.equal(a.location.hash, '#/login');
  submit({ fullName: 'سارا احمدی', password: 'SI_SECRET_PASSWORD_KT0E9A0E' });
  await tick();
  assert.equal(a.location.hash, '/dashboard');
  assert.equal(a.fetchCalls.length, 1, 'only the valid login goes to the server');
  assert.equal(a.fetchCalls[0].url, '/api/auth/login');
  assert.deepEqual(a.fetchCalls[0].body, { name: 'سارا احمدی', password: 'SI_SECRET_PASSWORD_KT0E9A0E' });
});

test('cart and order flow: add Pro to the cart, register the order with buyer name and phone, pay with the Bale wallet and activate access', async () => {
  const price = C.prices.Pro.toLocaleString('fa-IR');
  const calls = [];
  const a = setup(null, { fetch: async (url, init) => {
    calls.push({ url, body: init && init.body ? JSON.parse(init.body) : null });
    if (url === '/api/bale/order') return { ok: true, status: 200, json: async () => ({ ok: true, order: { id: 'SF-1001', plan: 'Pro', amount: 12900000, status: 'pending', createdAt: 1700000000000 }, payUrl: 'https://ble.ir/speakflowbot?start=SF-1001' }) };
    if (url === '/api/bale/order/SF-1001') return { ok: true, status: 200, json: async () => ({ ok: true, order: { id: 'SF-1001', status: 'paid', paidAt: 1700000005000 }, user: { name: 'سارا احمدی', phone: '09361234567', plan: 'Pro', planUntil: 1702592005000 } }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  } });
  a.signIn(); a.route('subscription');
  a.click('add-to-cart', { plan: 'Pro' });
  assert.deepEqual([...a.state().cart], ['Pro']);
  assert.equal(a.location.hash, '/checkout', 'buying Pro goes straight to the order form');
  a.route('cart');
  assert.match(a.output(), /class="cart-item"/);
  assert.ok(a.output().includes(price));
  a.click('cart-checkout');
  assert.equal(a.location.hash, '/checkout');
  a.route('checkout');
  assert.match(a.output(), /id="order-form"/);
  const form = a.elements.get('#order-form');
  form.values = { name: 'سارا', phone: '09361234567' };
  form.fire('submit', { target: form });
  assert.match(a.elements.get('#order-error').textContent, /نام و نام خانوادگی/);
  form.values = { name: 'سارا احمدی', phone: '0936' };
  form.fire('submit', { target: form });
  assert.match(a.elements.get('#order-error').textContent, /۰۹/);
  assert.equal(a.location.hash, '#/checkout');
  assert.equal(calls.length, 0, 'invalid forms never hit the server');
  form.values = { name: 'سارا احمدی', phone: '09361234567' };
  form.fire('submit', { target: form });
  await tick();
  assert.equal(a.location.hash, '/payment');
  const o = a.state().order;
  assert.equal(o.status, 'pending'); assert.equal(o.plan, 'Pro'); assert.equal(o.amount, C.prices.Pro);
  assert.equal(o.name, 'سارا احمدی'); assert.equal(o.phone, '09361234567');
  assert.equal(o.id, 'SF-1001');
  assert.equal(o.payUrl, 'https://ble.ir/speakflowbot?start=SF-1001');
  assert.equal(a.state().orders.length, 1);
  assert.deepEqual([...a.state().cart], []);
  assert.deepEqual(calls[calls.length - 1], { url: '/api/bale/order', body: { name: 'سارا احمدی', phone: '09361234567' } });
  a.route('payment');
  assert.match(a.output(), /شماره سفارش/);
  assert.ok(a.output().includes(o.id));
  assert.match(a.output(), /پرداخت با کیف پول بله/);
  assert.ok(a.output().includes('href="https://ble.ir/speakflowbot?start=SF-1001"'));
  assert.equal(a.state().plan, 'Free', 'access is not unlocked before Bale confirms the payment');
  a.click('check-bale-payment');
  await tick(); await tick();
  assert.equal(a.state().plan, 'Pro');
  assert.equal(a.state().order.status, 'success');
  assert.equal(a.state().orders[0].status, 'success');
  a.route('profile');
  assert.match(a.output(), /سفارش‌های من/);
  assert.match(a.output(), /پرداخت‌شده/);
});

test('cart starts empty, keeps only Pro and drops it on remove', () => {
  const a = setup(); a.signIn(); a.route('cart');
  assert.match(a.output(), /سبد خریدت خالیه/);
  a.route('subscription'); a.click('add-to-cart', { plan: 'Pro' });
  a.click('add-to-cart', { plan: 'Pro' });
  assert.deepEqual([...a.state().cart], ['Pro']);
  a.route('cart'); a.click('remove-cart', { plan: 'Pro' });
  assert.deepEqual([...a.state().cart], []);
  assert.match(a.output(), /سبد خریدت خالیه/);
  a.route('subscription'); a.click('add-to-cart', { plan: 'Free' });
  assert.deepEqual([...a.state().cart], []);
});

test('about and contact page is public with phone, email and seller details; refund page states the 7-day policy and breach terms', () => {
  const a = setup(); a.route('about');
  const out = a.output();
  assert.match(out, /class="app-page-title" tabindex="-1">دربارهٔ ما و تماس با ما</);
  assert.match(out, /href="tel:\+989012535688"/);
  assert.match(out, /href="mailto:abolfazlpoorjafar2026@gmail\.com"/);
  assert.match(out, /ابوالفضل پورجعفر/);
  assert.match(out, /پلن Free رایگانه و پلن Pro ماهانه/);
  a.route('refund');
  const r = a.output();
  assert.match(r, /۷ روز بازگشت کامل/);
  assert.match(r, /مراحل درخواست و عودت/);
  assert.match(r, /نقض قرارداد/);
  assert.match(r, /ارسال فیزیکی نداره/);
  a.route('terms');
  const t = a.output();
  assert.match(t, /۷ روز/);
  assert.match(t, /href="#\/refund"/);
  assert.doesNotMatch(t, /پیش‌نویس|نسخهٔ نمایشی|پیش از عرضه/);
});

test('lesson walks learn, recall and written practice without any microphone or partner', () => {
  const a = setup(); a.signIn(); a.route('dashboard'); a.click('start', { stage: '0', lesson: '0:student' }); a.route('lesson');
  assert.equal(a.state().session.step, 'learn');
  assert.match(a.output(), /معرفی خودت/);
  a.click('lesson-recall');
  let form = a.elements.get('#recall-form'); form.values = { answer: 'incorrect' }; form.fire('submit', { target: form });
  assert.match(a.elements.get('#recall-feedback').innerHTML, /دوباره امتحان/);
  form.values.answer = C.topics['0:student'].phrase; form.fire('submit', { target: form });
  assert.match(a.elements.get('#recall-feedback').innerHTML, /تمرین نوشتاری/);
  a.click('lesson-practice'); a.route('planner');
  assert.equal(a.state().session.step, 'practice');
  const pform = a.elements.get('#practice-form');
  assert.ok(pform, 'the written practice form renders inside the planner');
  pform.values = { practice: "I'm a student because I go to school." };
  pform.fire('submit', { target: pform });
  assert.equal(a.state().completed[0], '0:student');
  assert.equal(a.state().session, null);
  assert.equal(a.state().entries.length, 1);
  assert.equal(a.state().entries[0].lessonId, '0:student');
  assert.equal(a.state().practices['0:student'], "I'm a student because I go to school.");
  assert.doesNotMatch(appSource, /میکروفون|voice-mode|lesson-speak|practice-choice|end-practice|finish-session|تکرار گفتاری|پارتنر/);
});

test('saved sessions restore; no completion or quota loss on abandoned lessons', () => {
  const s = C.initial(); C.start(s, 0, '0:student'); s.session.step = 'recall';
  const restored = C.restore(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(restored.session, s.session);
  assert.equal(restored.completed.length, 0);
  assert.equal(restored.freeUses, 3);
  assert.equal(C.finish(restored), false);
  assert.equal(C.start(s, 1, '1:coffee'), false);
  assert.equal(C.start(s, 0, '1:coffee'), false);
});

test('spaced review walks the fixed day 1, three-day, week, month and two-month ladder', () => {
  const s = C.initial(); s.plan = 'Pro'; complete(s, 0, '0:student', 1000);
  const entry = s.entries[0];
  assert.equal(entry.id, 'e1');
  assert.equal(entry.dueAt, 1000 + 86400000);
  assert.equal(C.stepOf(s, 'e1'), 0);
  assert.deepEqual(C.due(s, 1001), []);
  assert.deepEqual(C.due(s, 1000 + 86400000), ['e1']);
  C.review(s, 'e1', false, 2000); assert.equal(entry.dueAt, 602000);
  assert.equal(C.stepOf(s, 'e1'), 0);
  const ladder = [[1, 3 * 86400000], [2, 7 * 86400000], [3, 30 * 86400000], [4, 60 * 86400000]];
  let now = 3000;
  for (const [step, gap] of ladder) {
    C.review(s, 'e1', true, now);
    assert.equal(C.stepOf(s, 'e1'), step);
    assert.equal(entry.dueAt, now + gap);
    now += gap;
  }
  C.review(s, 'e1', true, now);
  assert.equal(C.stepOf(s, 'e1'), 4);
  assert.equal(entry.dueAt, now + 60 * 86400000);
  assert.equal(s.reviewed.length, 1);
  assert.equal(C.review(s, 'missing', true), false);
  assert.deepEqual(C.reviewLabels, ['فردا', '۳ روز بعد', '۱ هفته بعد', '۱ ماه بعد', '۲ ماه بعد']);
});

test('free plan allows three planner uses and keeps every entry after the quota ends', () => {
  const s = C.initial();
  assert.equal(s.freeUses, 3);
  assert.ok(C.addEntry(s, { text: 'Hello there', category: 'جمله' }, 1000));
  assert.equal(s.freeUses, 2);
  assert.equal(C.addEntry(s, { text: '   ' }), false);
  complete(s, 0, '0:student', 2000);
  assert.equal(s.freeUses, 1, 'finishing a lesson records its phrase once');
  assert.ok(C.addEntry(s, { text: 'See you', note: 'می‌بینمت' }, 3000));
  assert.equal(s.freeUses, 0);
  assert.equal(C.addEntry(s, { text: 'One more' }, 4000), false);
  assert.equal(s.entries.length, 3, 'no entry is deleted when the free quota ends');
  s.plan = 'Pro';
  assert.ok(C.addEntry(s, { text: 'Pro entry' }, 5000));
  assert.equal(s.entries.length, 4);
  assert.equal(C.canUsePlanner(s), true);
});

test('payment failure/pending/cancellation do not unlock; repeated success is idempotent', () => {
  const s = C.initial(); s.order = { plan: 'Pro', status: 'preview' };
  for (const status of ['failed', 'pending', 'cancelled']) { C.payment(s, status); assert.equal(s.plan, 'Free'); }
  C.payment(s, 'success'); C.payment(s, 'success');
  assert.equal(s.plan, 'Pro'); assert.equal(s.order.status, 'success');
  assert.equal(C.payment(s, 'nonsense'), false);
});

test('purchase walks plan, order, Bale wallet payment and access activation in order', async () => {
  let paid = false;
  const a = setup(null, { fetch: async url => {
    if (url === '/api/bale/order') return { ok: true, status: 200, json: async () => ({ ok: true, order: { id: 'SF-1001', plan: 'Pro', amount: 12900000, status: 'pending', createdAt: 1700000000000 }, payUrl: 'https://ble.ir/speakflowbot?start=SF-1001' }) };
    if (url === '/api/bale/order/SF-1001') return { ok: true, status: 200, json: async () => ({ ok: true, order: { id: 'SF-1001', status: paid ? 'paid' : 'pending', paidAt: paid ? 1700000005000 : 0 }, user: { name: 'سارا احمدی', phone: '09361234567', plan: paid ? 'Pro' : 'Free', planUntil: paid ? 1702592005000 : 0 } }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  } });
  a.signIn(); a.route('subscription');
  a.click('choose-plan', { plan: 'Pro' }); a.route('checkout');
  assert.match(a.output(), /پرداخت با کیف پول بله/);
  assert.match(a.output(), /یک ماه/);
  assert.equal(a.state().order, null);
  const form = a.elements.get('#order-form');
  form.values = { name: 'سارا احمدی', phone: '09361234567' };
  form.fire('submit', { target: form });
  await tick();
  assert.equal(a.location.hash, '/payment');
  assert.equal(a.state().order.status, 'pending');
  a.route('payment');
  assert.match(a.output(), /class="bale-steps"/);
  assert.match(a.output(), /پرداخت با کیف پول بله/);
  assert.equal(a.state().plan, 'Free');
  a.click('check-bale-payment'); await tick(); await tick();
  assert.equal(a.state().plan, 'Free', 'still pending before Bale confirms');
  assert.match(a.elements.get('#bale-status').textContent, /هنوز پرداختی ثبت نشده/);
  paid = true;
  a.click('check-bale-payment'); await tick(); await tick();
  assert.equal(a.state().order.status, 'success');
  assert.equal(a.state().plan, 'Pro');
  assert.match(a.output(), /پرداخت تأیید شد/);
  assert.match(a.output(), /فعال شد/);
  assert.match(a.output(), /is-done/);
});

test('assessment requires both stages of the level; failed assessment does not advance; next level needs Pro', () => {
  const s = C.initial(); s.plan = 'Pro';
  assert.equal(C.assess(s, true), false);
  for (const t of C.lessonsOf(0)) complete(s, 0, t.id);
  assert.equal(s.stage, 1, 'finishing stage one moves to stage two within Silver');
  assert.equal(C.advance(s), false, 'Silver is not complete after one stage');
  for (const t of C.lessonsOf(1)) complete(s, 1, t.id);
  assert.equal(C.levelDone(s, 0), true);
  C.assess(s, false); assert.equal(C.advance(s), false);
  C.assess(s, true); s.plan = 'Free'; assert.equal(C.advance(s), false);
  s.plan = 'Pro'; assert.equal(C.advance(s), true); assert.equal(s.stage, 2);
  assert.equal(C.start(s, 0, '0:student'), true); assert.equal(s.stage, 2);
  assert.equal(C.start(s, 2, '0:student'), false, 'a lesson cannot start outside its stage');
});

test('full six-stage prototype walks Silver, Gold and Diamond without inventing a fourth level', () => {
  const s = C.initial(); s.plan = 'Pro';
  for (let level = 0; level < 3; level++) {
    for (let st = level * 2; st < level * 2 + 2; st++) for (const t of C.lessonsOf(st)) complete(s, st, t.id, 1000 + st);
    C.assess(s, true);
    if (level < 2) assert.equal(C.advance(s), true);
  }
  assert.equal(C.advance(s), false); assert.equal(s.stage, 5); assert.equal(s.completed.length, 12);
  assert.equal(C.totalLessons, 12);
  assert.deepEqual(C.levels, ['Silver', 'Gold', 'Diamond']);
  const a = setup(s); a.signIn(); a.route('completion'); assert.match(a.output(), /گواهی تسلط/);
});

test('cart, buyer and orders restore from storage with sanitising', () => {
  const s = C.restore({ cart: ['Pro', 'Pro', 'Gold'], buyer: { name: ' سارا ', phone: '09361234567' }, orders: [{ id: 'SF-1001', plan: 'Pro', status: 'success', amount: 1, createdAt: 5, name: 'سارا', phone: '09361234567' }, { id: 'bad', plan: 'Pro', status: 'success' }], order: { id: 'SF-1001', plan: 'Pro', status: 'success', name: 'سارا', phone: '09361234567', createdAt: 5 } });
  assert.deepEqual(s.cart, ['Pro']);
  assert.equal(s.buyer.name, 'سارا');
  assert.equal(s.orders.length, 1);
  assert.equal(s.orders[0].amount, C.prices.Pro);
  assert.equal(s.order.id, 'SF-1001');
  assert.equal(s.order.name, 'سارا');
  assert.equal(s.orderSeq, 1);
  const c = C.restore(C.initial());
  assert.deepEqual(c.cart, []); assert.deepEqual(c.orders, []); assert.equal(c.orderSeq, 0);
});

test('storage restores only allowed non-personal fields and handles corrupt content', () => {
  const s = C.restore({
    preferences: { interest: '<script>', minutes: '999' },
    completed: ['0:student', '<img>', '0:student'],
    freeUses: 99, phone: 'private',
    session: { id: '0:student', step: 'analysis', choice: 'correct' },
    entries: [{ id: 'e1', text: 'Hello', lessonId: '<x>', category: 'bad' }, { id: 'bad id', text: 'Nope' }],
    order: { plan: 'Gold', status: 'success' }
  });
  assert.equal(s.preferences.interest, 'cafe'); assert.deepEqual(s.completed, ['0:student']);
  assert.equal(s.phone, undefined); assert.equal(s.freeUses, 3); assert.equal(s.session, null);
  assert.equal(s.entries.length, 1); assert.equal(s.entries[0].lessonId, null); assert.equal(s.entries[0].category, 'اصطلاح');
  assert.equal(s.order, null);
  assert.equal(C.restore(null).stage, 0);
  assert.equal(C.restore(C.initial()).plan, 'Free');
});

test('deletion requires confirmation, cancel keeps data, confirm clears local preview only', () => {
  const s = C.initial(); complete(s, 0, '0:student');
  const a = setup(s); a.signIn(); a.route('privacy'); a.click('request-delete');
  assert.equal(a.state().completed.length, 1); a.click('cancel-delete'); assert.equal(a.state().completed.length, 1);
  a.click('request-delete'); a.click('confirm-delete'); assert.equal(a.state().completed.length, 0);
  assert.equal(a.state().entries.length, 0);
  assert.equal(a.stored.size, 0); assert.equal(a.location.hash, '/login');
});

test('hero sample tabs still switch lesson previews and the mobile menu opens and closes', () => {
  const a = setup(); const hero = a.hero();
  hero.tabs[1].fire('click'); assert.equal(hero.better.textContent, C.previewTopics.film.phrase);
  hero.tabs[1].fire('keydown', { key: 'ArrowLeft' }); assert.equal(hero.tabs[2].attrs['aria-selected'], 'true');
  const toggle = a.elements.get('#menu-toggle'); toggle.fire('click'); assert.equal(toggle.attrs['aria-expanded'], 'true');
  a.document.fire('keydown', { key: 'Escape' }); assert.equal(toggle.attrs['aria-expanded'], 'false');
  assert.doesNotMatch(html, /partner-line|پارتنر/);
});

test('choosing an upgrade does not change active plan before payment', async () => {
  let paid = false;
  const a = setup(null, { fetch: async url => {
    if (url === '/api/bale/order') return { ok: true, status: 200, json: async () => ({ ok: true, order: { id: 'SF-1001', plan: 'Pro', amount: 12900000, status: 'pending', createdAt: 1700000000000 }, payUrl: 'https://ble.ir/speakflowbot?start=SF-1001' }) };
    if (url === '/api/bale/order/SF-1001') return { ok: true, status: 200, json: async () => ({ ok: true, order: { id: 'SF-1001', status: paid ? 'paid' : 'pending', paidAt: 0 }, user: { plan: paid ? 'Pro' : 'Free', planUntil: 0 } }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  } });
  a.signIn(); a.route('subscription');
  a.click('choose-plan', { plan: 'Pro' });
  assert.equal(a.state().plan, 'Free');
  assert.equal(a.state().selectedPlan, 'Pro');
  a.route('checkout');
  const form = a.elements.get('#order-form');
  form.values = { name: 'سارا احمدی', phone: '09361234567' };
  form.fire('submit', { target: form }); await tick();
  assert.equal(a.state().plan, 'Free');
  a.click('check-bale-payment'); await tick(); await tick();
  assert.equal(a.state().plan, 'Free');
  paid = true;
  a.click('check-bale-payment'); await tick(); await tick();
  assert.equal(a.state().plan, 'Pro');
});

test('Pro later stages cannot skip Silver and an unfinished practice cannot end the lesson', () => {
  const s = C.initial(); s.plan = 'Pro';
  assert.equal(C.start(s, 1, '1:coffee'), false);
  assert.equal(C.start(s, 0, '0:student'), true);
  assert.equal(s.session.choice, null);
  assert.equal(C.finish(s), false, 'cannot finish before the practice step');
  const a = setup(s); a.signIn();
  a.state().session.step = 'practice'; a.route('planner');
  const form = a.elements.get('#practice-form');
  form.values = { practice: '   ' }; form.fire('submit', { target: form });
  assert.equal(a.state().session.step, 'practice');
  assert.equal(a.state().completed.length, 0);
  assert.equal(a.state().session.id, '0:student');
});

test('every product page has its own visual identity and accessible heading', () => {
  const a = setup(); a.signIn();
  for (const route of Object.keys(a.pages)) {
    if (route === 'password') a.pending(true);
    a.route(route);
    if (route === 'login' || route === 'verify' || route === 'password') {
      assert.match(a.output(), /class="auth-page/);
      assert.match(a.output(), /class="app-page-title[^"]*" tabindex="-1"/);
      assert.doesNotMatch(a.output(), /undefined|null/);
      continue;
    }
    if (route === 'dashboard') {
      assert.doesNotMatch(a.output(), /class="page-caption"|class="page-english"|class="app-kicker"/);
    } else {
      assert.match(a.output(), /class="page-caption"/);
    }
    assert.match(a.output(), /class="app-page-title" tabindex="-1"/);
    assert.doesNotMatch(a.output(), /class="app-topline"|class="sidebar-bottom"|class="product-footer"|class="sidebar-caption"/);
    assert.doesNotMatch(a.output(), /buddy\.svg|buddy-scene|page-emblem/);
    assert.match(a.output(), /class="ui-icon"/);
    assert.doesNotMatch(a.output(), /undefined|null/);
  }
});

test('dashboard shows progress, the Silver to Diamond path and review state from real sessions', () => {
  const s = C.initial(); complete(s, 0, '0:student'); complete(s, 0, '0:where');
  const a = setup(s); a.signIn(); a.route('dashboard');
  const out = a.output();
  assert.equal([...out.matchAll(/class="path-stop /g)].length, 3);
  assert.equal([...out.matchAll(/class="path-stop is-current/g)].length, 1);
  assert.match(out, /class="progress-ring"/);
  assert.match(out, /اینجا هستی/);
  assert.equal([...out.matchAll(/class="dash-stat"/g)].length, 4);
  assert.match(out, /۲ از ۱۲ درس/);
  assert.match(out, /class="review-ladder"/);
  assert.equal([...out.matchAll(/class="ladder-dot"/g)].length, 6);
  assert.doesNotMatch(out, /class="strength-split"|class="dash-back"|class="back-chip"/);
  assert.doesNotMatch(out, /class="page-caption"|class="page-english"|class="app-kicker"|class="app-topline"|class="sidebar-bottom"|class="product-footer"/);
  assert.doesNotMatch(out, /بار استفادهٔ رایگان|وقتشه چیزی|برگشت به مرحله‌های قبلی|آموخته‌ها و وضعیت مرور|نسخهٔ نمایشی/);
  assert.doesNotMatch(out, /buddy|mascot|پارتنر|۹ ?ماه|سفر نُه/);
});

test('dashboard has no header, top line, extra captions or bottom words', () => {
  const s = C.initial(); s.stage = 2; s.plan = 'Pro';
  const a = setup(s); a.signIn(); a.route('dashboard');
  const out = a.output();
  assert.doesNotMatch(out, /class="back-chip"|class="dash-back"|class="dash-strength"|class="app-kicker"/);
  assert.doesNotMatch(out, /class="sidebar-caption"|class="sidebar-bottom"|class="app-topline"|class="product-footer"/);
  assert.doesNotMatch(out, /برگشت به مرحله‌های قبلی|آموخته‌ها و وضعیت مرور|بازگشت به لندینگ|نسخهٔ نمایشی|زبان رو جوری که واقعا هست یادبگیر\./);
  assert.match(out, /class="dash-review"/);
  assert.match(out, /class="review-ladder"/);
});

test('visual system covers desktop, small screens, reduced motion and print', () => {
  const css = fs.readFileSync(`${__dirname}/app.css`, 'utf8');
  for (const selector of ['.hero', '.app-sidebar', '.app-stepper', '.app-choice', '.journey-panel', '.video-slot', '.app-summary', '.app-footer-nav', '.planner-tabs']) assert.ok(css.includes(selector));
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /max-width:380px/);
  assert.match(css, /#product-app\[data-screen=review\]/);
  assert.match(css, /@media print/);
});

test('learning path shows six stages in three levels and guards access', () => {
  const a = setup(); a.route('roadmap');
  let out = a.output();
  assert.match(out, /مسیر یادگیری/);
  assert.equal([...out.matchAll(/class="app-card app-stage /g)].length, 3);
  assert.equal([...out.matchAll(/data-action="start"/g)].length, 2, 'two lessons are open in stage one');
  assert.doesNotMatch(out, /۹ ?ماه|سفر نُه|ماه/);
  a.click('view-stage', { stage: '1' });
  out = a.output();
  assert.equal([...out.matchAll(/data-action="start"/g)].length, 0, 'stage two needs Pro');
  assert.match(out, /با اشتراک Pro باز می‌شه/);
  a.state().plan = 'Pro'; a.route('roadmap');
  a.click('view-stage', { stage: '1' });
  assert.match(a.output(), /بعد از مرحلهٔ فعلی/);
  a.click('view-stage', { stage: '0' });
  a.click('start', { stage: '0', lesson: '0:student' });
  assert.equal(a.location.hash, '/lesson');
});

test('prices agree between subscription, checkout and parent view', () => {
  assert.deepEqual(C.prices, { Free: 0, Pro: 1290000 });
  assert.deepEqual(C.planNames, ['Free', 'Pro']);
  const formatted = C.prices.Pro.toLocaleString('fa-IR');
  const a = setup(); a.signIn();
  a.route('subscription');
  assert.ok(a.output().includes(formatted)); assert.match(a.output(), /رایگان/);
  a.route('parent'); assert.ok(a.output().includes(formatted));
  a.route('subscription'); a.click('choose-plan', { plan: 'Pro' }); a.route('checkout');
  assert.ok(a.output().includes(formatted)); assert.match(a.output(), /یک ماه/);
  const b = setup(); b.signIn(); b.route('subscription'); b.click('choose-plan', { plan: 'Free' }); b.route('checkout');
  assert.match(b.output(), /رایگان/);
  assert.equal(b.output().includes(formatted), false, 'Free checkout never shows the Pro price');
});

test('profile XP and badges cannot be farmed by repeating completed activities', () => {
  const s = C.initial(); s.plan = 'Pro'; assert.equal(C.activityXP(s), 0);
  complete(s, 0, '0:student'); complete(s, 0, '0:student');
  C.review(s, 'e1', true); C.review(s, 'e1', true);
  assert.equal(C.activityXP(s), 40);
  assert.deepEqual(C.milestones(s), [true, true, false]);
  const a = setup(s); a.signIn(); a.route('profile');
  assert.match(a.output(), /نمودار قدم‌های تو/);
  assert.equal([...a.output().matchAll(/class="earned-badge earned"/g)].length, 2);
});

test('confirmed payment cannot regress to failed or pending', () => {
  const s = C.initial(); s.order = { plan: 'Pro', status: 'preview' };
  C.payment(s, 'success');
  for (const status of ['failed', 'pending', 'cancelled']) assert.equal(C.payment(s, status), false);
  assert.equal(s.order.status, 'success');
  assert.equal(s.plan, 'Pro');
});

test('next-level assessment requires a fresh answer after advancing', () => {
  const s = C.initial(); s.plan = 'Pro';
  for (const st of [0, 1]) for (const t of C.lessonsOf(st)) complete(s, st, t.id);
  const a = setup(s); a.signIn(); a.route('assessment');
  a.click('assessment-choice', { choice: 'correct' });
  a.click('assessment-submit');
  assert.equal(a.state().assessment.passed, true);
  a.click('advance');
  assert.equal(a.state().stage, 2);
  assert.equal(a.state().assessment, null);
  a.route('assessment');
  assert.match(a.output(), /اول درس‌های این سطح رو انجام بده/);
  for (const st of [2, 3]) for (const t of C.lessonsOf(st)) complete(a.state(), st, t.id);
  a.route('assessment');
  a.click('assessment-submit');
  assert.match(a.elements.get('#assessment-feedback').innerHTML, /اول یه پاسخ انتخاب کن/);
});

test('hero keeps one message, one CTA and a live practice dashboard', () => {
  const heroStart = html.indexOf('<section class="hero"');
  const heroEnd = html.indexOf('<div class="rule"');
  assert.ok(heroStart > -1 && heroEnd > heroStart);
  const hero = html.slice(heroStart, heroEnd);
  assert.match(hero, /id="hero-title"/);
  assert.match(hero, /id="hero-title">همراه تو در<br>مسیر <span>مکالمه انگلیسی<\/span><\/h1>/);
  assert.match(hero, /<p><span class="hero-sub-d">با SpeakFlow آموزش ببین، تمرین کن و انگلیسی رو<br>برای استفاده تو دنیای واقعی یاد بگیر\.<\/span><span class="hero-sub-m">مکالمه واقعی رو با SpeakFlow یادبگیر<\/span><\/p>/);
  assert.match(hero, /<button class="button" data-start>شروع رایگان<span class="arrow" aria-hidden="true">←<\/span><\/button>/);
  assert.doesNotMatch(hero, /class="eyebrow"/);
  assert.match(hero, /class="hero-actions"|<button class="button" data-start>شروع رایگان/);
  assert.match(hero, /class="hero-scene"/);
  assert.match(hero, /class="hero-dash"/);
  assert.doesNotMatch(hero, /hero-mock|mock-app/);
  assert.doesNotMatch(hero, /پارتنر مکالمه/, 'the hero no longer shows an AI partner');
  assert.equal((html.match(/<section class="hero"/g) || []).length, 1);
});

test('landing keeps its sections between the header and the footer, split by thin rules', () => {
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const sections = [...main.matchAll(/<section /g)].length;
  assert.equal(sections, 7, 'hero, problem, features strip, path, story, plans, faq');
  assert.doesNotMatch(main, /id="planner"|class="daily-box"/, 'the old experience (planner) section is removed');
  assert.equal((main.match(/class="rule"/g) || []).length, sections - 1);
  assert.doesNotMatch(main, /id="method"|class="section method"/, 'the method section is removed');
  assert.match(main, /class="strip-panel"/, 'the features strip sits in a glass panel');
  const strip = main.slice(main.indexOf('class="strip"'), main.indexOf('id="path"'));
  const items = ['مرور VR', 'ویدیو آموزشی', 'سیستم انجام تمرین', 'پلنر زبان', '۱۸۰ محتوای آموزشی', 'مکالمه واقعی'];
  for (const item of items) assert.ok(strip.includes(item), item);
  let at = -1;
  for (const item of items) { const i = strip.indexOf(item, at + 1); assert.ok(i > at, 'order: ' + item); at = i; }
  assert.equal((strip.match(/class="strip-item"/g) || []).length, 18, 'six features repeated three times for a seamless loop');
  assert.doesNotMatch(strip, /پارتنر هوش مصنوعی|۹ ?ماه/, 'the strip no longer advertises the old product');
  assert.doesNotMatch(main, /value-lab/, 'the extra demo section is gone');
  const story = main.slice(main.indexOf('id="story"'), main.indexOf('id="plans"'));
  assert.match(story, /id="story-title">رضایت هنرجوها<\/h2>/, 'the story section became student testimonials');
  assert.equal((story.match(/class="testi-slide/g) || []).length, 3, 'three testimonial cards');
  assert.equal((story.match(/class="testi-arrow /g) || []).length, 2, 'two arrows switch the cards');
  assert.doesNotMatch(story, /علاقه به زبان|بنیان‌گذار SpeakFlow<\/p>/, 'the old founder story is gone');
  assert.doesNotMatch(main, /پارتنر هوش مصنوعی|پارتنر مکالمه/, 'no AI partner claim survives');
  assert.doesNotMatch(main, /۹ ?ماه/, 'the path is not nine months any more');
});

test('header keeps the menu and one start button, with sign-in reachable elsewhere', () => {
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.match(header, /id="main-nav"/);
  const navBlock = header.match(/<nav class="nav"[^>]*>([\s\S]*?)<\/nav>/)[1];
  const labels = [...navBlock.matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(m => m[2].replace(/<[^>]+>/g, '').trim());
  assert.deepEqual(labels, ['امکانات', 'مسیر یادگیری', 'پلن‌ها', 'سوالات متداول', 'درباره ما']);
  assert.doesNotMatch(navBlock, /<svg /, 'nav items are text-only');
  assert.doesNotMatch(header, /class="header-signin"/, 'the bar carries a single call to action');
  assert.match(header, /class="button header-action" data-start>شروع رایگان/);
  assert.match(header, /id="menu-toggle"/);
  assert.match(header, /class="brand-name en">SpeakFlow<\/span>/);
  assert.match(html.slice(html.indexOf('<footer')), /href="#\/login"/, 'sign-in stays reachable from the footer');
  assert.ok(header.includes('<a href="#features">امکانات</a>'), 'امکانات links to the features section');
  assert.ok(header.includes('<a href="#faq">سوالات متداول</a>'), 'سوالات متداول links to the FAQ');
  assert.ok(header.includes('<a href="#/about">درباره ما</a>'), 'درباره ما opens the about and contact page');
  const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
  assert.ok(!footer.includes('footer-social') && !footer.includes('instagram.com') && !footer.includes('t.me/'), 'the Instagram and Telegram links are removed from the footer');
  assert.ok(!footer.includes('footer-bottom') && !footer.includes('footer-note'), 'everything below the footer rule is replaced');
  assert.ok(footer.includes('<span class="footer-copy"><span class="en" dir="ltr">©2026 SpeakFlow</span> تمامی حقوق محفوظ است</span>'), 'the copyright sits on the right of the bottom row');
  assert.ok(footer.includes('<a href="#/privacy">حریم خصوصی</a><a href="#/terms">قوانین و مقررات</a><a href="#/refund">بازگشت وجه</a>'), 'privacy, terms and refund sit on the left of the bottom row');
  assert.ok(footer.includes('<a class="footer-contact" href="#/about">دربارهٔ ما و تماس با ما</a>'), 'the contact column links to the about page');
  assert.ok(footer.includes('href="mailto:abolfazlpoorjafar2026@gmail.com"') && footer.includes('href="tel:+989012535688"'), 'email and phone stay in the footer');
  assert.match(footer, /<a class="footer-enamad" referrerpolicy='origin' target='_blank' rel='noopener' href='https:\/\/trustseal\.enamad\.ir\/\?id=9438330&Code=MZy1gFekb5opjxtFcy96I248b1OhoGfz'>/, 'the eNAMAD trust link sits in the footer');
  assert.match(footer, /<img referrerpolicy='origin' src='https:\/\/trustseal\.enamad\.ir\/logo\.aspx\?id=9438330&Code=MZy1gFekb5opjxtFcy96I248b1OhoGfz' alt='نماد اعتماد الکترونیکی' code='MZy1gFekb5opjxtFcy96I248b1OhoGfz'>/, 'the eNAMAD logo carries its code');
});

function scriptData(html) {
  const a = html.indexOf('var STAGES = ');
  const line = html.slice(a).split(/\r?\n/)[0];
  return JSON.parse(line.slice('var STAGES = '.length).replace(/;\s*$/, ''));
}

test('learning path shows the winding six-stage roadmap with an interactive panel and the companion tools card', () => {
  const path = html.slice(html.indexOf('id="path"'), html.indexOf('id="story"'));
  const stages = ['گرامر پایه', 'لغات', 'زمان‌ها', 'اصطلاحات', 'مکالمه', 'فیلم و سریال'];
  let at = -1;
  for (const st of stages) { const i = path.indexOf('<strong>' + st + '</strong>', at + 1); assert.ok(i > at, 'stage order: ' + st); at = i; }
  assert.equal((path.match(/class="vstation"/g) || []).length, 6, 'six stations on the vertical road');
  assert.equal((path.match(/class="vstation-num"/g) || []).length, 6, 'each station has a numbered marker');
  const nums = [...path.matchAll(/class="vstation-num"[^>]*>([^<]+)</g)].map(m => m[1]);
  assert.deepEqual(nums, ['۱', '۲', '۳', '۴', '۵', '۶'], 'numbers 1 to 6 sit on the markers only');
  assert.doesNotMatch(path, /Silver|Gold|Diamond/, 'the old level cards are gone');
  assert.match(path, /class="stage-sprite"/, 'the stage illustration sprite is back');
  for (const n of [1, 2, 3, 4, 5, 6]) assert.ok(path.includes('id="sf-stage-' + n + '"'), 'stage illustration ' + n);
  assert.equal((path.match(/class="vstation-platform"/g) || []).length, 6, 'each station sits on a game platform');
  assert.equal((path.match(/class="vstation-glyph"/g) || []).length, 6, 'each platform carries its own illustration');
  assert.equal((path.match(/<use href="#sf-stage-\d"\/>/g) || []).length, 6, 'every station uses its illustration');
  assert.match(path, /class="vroad-line"/, 'the winding route sits behind the stations');
  assert.match(path, /class="vroad-glow"/, 'the route has a glow layer');
  assert.match(path, /class="vroad-dash"/, 'and a flowing dashed line');
  assert.ok(!path.includes('vroad-spark'), 'twinkling stars are removed from the road');
  assert.match(path, /data-status="current"/, 'the first stage is in progress by default');
  assert.match(path, /aria-label="مرحلهٔ ۱: گرامر پایه، در حال یادگیری"/);
  assert.match(path, /aria-pressed="false"[^>]*aria-controls="stage-panel"/, 'stage one is not hover-pressed until engaged');
  assert.equal((path.match(/aria-pressed="false"/g) || []).length, 6, 'no stage is latched before interaction');
  assert.match(path, /class="stage-panel"/, 'the details panel sits beside the road');
  assert.match(path, /data-stage-title>گرامر پایه</, 'stage one is shown by default');
  assert.match(path, /class="stage-panel-list" data-stage-list><li>قوانین اصلی گرامر<\/li><li>ساختار جملات ساده<\/li><li>کاربردهای روزمره<\/li><\/ul>/, 'the panel shows a short three-item list');
  assert.match(path, /class="stage-panel-art"[\s\S]*?data-stage-art href="#sf-stage-1"/, 'the panel shows the stage illustration');
  assert.match(path, /<button class="button" data-start>شروع رایگان/, 'the panel carries the free start button');
  for (const gone of ['stage-panel-link', 'stage-panel-cols', 'stage-panel-note', 'vroad-progress', 'vroad-base', 'data-side=', 'path-sub', 'class="button" data-start>شروع این مرحله']) assert.ok(!path.includes(gone), 'lean panel: ' + gone);
  for (const extra of ['سرفصل‌ها', 'مهارت‌هایی که به دست می‌آوری', 'تمرین و تثبیت', 'data-stage-topics', 'data-stage-skills', 'data-stage-practice']) assert.ok(!path.includes(extra), 'panel text is trimmed: ' + extra);
  const desc = path.match(/class="stage-panel-desc" data-stage-desc>([^<]+)</)[1];
  assert.ok(desc.length > 220, 'the stage description explains the stage in full');
  for (const st of scriptData(html)) assert.ok(st[1].length > 220, 'long description for ' + st[0]);
  assert.match(path, /class="learn-tools"/, 'the companion card sits under the roadmap');
  assert.ok(path.includes('<h3 class="learn-tools-title" id="learn-tools-title">امکانات همراه یادگیری</h3>'), 'the previous companion card is restored');
  for (const label of ['میز کار تمرینی', 'برای تمرین آموزش‌ها', 'سیستم مرور VR', 'برای مرور مطالب', 'نمودار پیشرفت', 'برای نمایش و ثبت روند یادگیری']) assert.ok(path.includes(label), label);
  const toolsList = path.match(/class="learn-tools-list"[\s\S]*?<\/ul>/)[0];
  assert.equal((toolsList.match(/<li>/g) || []).length, 3, 'the three companion tools of the previous card');
  assert.ok(!toolsList.includes('پلنر زبان'), 'the four-tool card is replaced');
  assert.doesNotMatch(path, /یادگیری فقط به آموزش محدود نمی‌شود/);
  const script = html.slice(html.indexOf('/* مسیر یادگیری: انتخاب ایستگاه‌ها'), html.indexOf('</script>', html.indexOf('/* مسیر یادگیری: انتخاب ایستگاه‌ها')));
  assert.match(script, /addEventListener\('mouseenter'/, 'hover changes the stage');
  assert.match(script, /addEventListener\('click'/, 'click pins the stage');
  assert.match(script, /var STAGES = \[/, 'panel data sits in one table');
  for (const st of ['گرامر پایه', 'لغات', 'زمان‌ها', 'اصطلاحات', 'مکالمه', 'فیلم و سریال']) assert.ok(script.includes('["' + st + '"'), 'panel data for ' + st);
  assert.match(script, /function placePanel/, 'mobile moves the panel under the selected station');
  assert.match(script, /function drawPath/, 'the glowing route is drawn between the platforms');
  assert.match(script, /vstation-platform/, 'the route connects the platforms');
  assert.match(script, /elArt\.setAttribute\('href', '#sf-stage-' \+ \(i \+ 1\)\)/, 'the panel art follows the stage');
  const theme = fs.readFileSync(`${__dirname}/theme.css`, 'utf8');
  assert.match(theme, /#path \.vroad\{grid-column:2/, 'desktop keeps the road on the left');
  assert.match(theme, /#path \.stage-panel\{grid-column:1/, 'and the details panel on the right');
  assert.match(theme, /#path \.vroad-glow\{[^}]*filter:blur/, 'the route glows');
  assert.match(theme, /#path \.vroad-dash\{[^}]*animation:sfRoadFlow/, 'the dashed line flows');
  assert.match(theme, /@keyframes sfRoadFlow/, 'flow animation');
  assert.doesNotMatch(theme, /vroad-spark|sfTwinkle|#path \.vroad:before/, 'twinkling stars are removed from the styles');
  assert.match(theme, /#path \.vstation-platform:before\{/, 'the game platform');
  assert.match(theme, /#path \.vstation-platform:after\{/, 'the platform base');
  assert.match(theme, /#path \.vstation-btn:hover \.vstation-platform/, 'hover lifts the platform');
  assert.match(theme, /#path \.vstation-btn\.is-selected \.vstation-num\{animation:sfNumPulse/, 'the selected marker pulses');
  assert.match(theme, /#path \.stage-panel-art\{[^}]*width:170px/, 'the panel carries a large stage illustration');
  assert.match(theme, /#path \.stage-panel\{[\s\S]*?radial-gradient\(120% 100% at 50% -20%,rgba\(70,132,202,\.4\)/, 'the panel uses the same blue as the features and problem cards');
  assert.match(theme, /#path \.learn-tools\{\s*max-width:960px;\s*margin:68px auto 0;/, 'the gap between the roadmap and the card matches the previous version');
  assert.match(theme, /#path \.vroad\{grid-column:2;grid-row:1;position:relative;height:800px\}/, 'the road is taller');
  assert.match(theme, /#path \.vstation\{height:114px/, 'stations spread along the taller road');
  assert.match(theme, /#path \.vstation-platform\{[^}]*flex:0 0 118px;width:118px;height:108px/, 'platforms are larger');
  assert.match(theme, /#path \.vstation-glyph\{[^}]*width:62px;height:62px/, 'stage illustrations are larger');
  assert.match(theme, /#path \.vstation-num\{[^}]*flex:0 0 44px;width:44px;height:44px/, 'markers are larger');
  assert.match(theme, /#path \.vstation-label strong\{font-size:22px/, 'titles are larger');
  assert.doesNotMatch(theme, /#path \.stage-panel-art:before/, 'no glow under the panel illustration');
  assert.ok(!/#path \.stage-panel-art\{[^}]*gradient/.test(theme), 'no gradient behind the panel illustration');
  assert.match(theme, /#path \.vstation-btn\.is-selected \.vstation-platform:before\{animation:sfPlatPulse/, 'the selected platform pulses');
  assert.match(theme, /#path \.vstation-btn\.is-selected \.vstation-glyph\{animation:sfGlyphBob/, 'the selected illustration bobs');
  assert.match(theme, /#path \.stage-panel-desc\{[^}]*min-height:10em/, 'the card keeps a fixed height on desktop');
  assert.match(theme, /@media\(max-width:760px\)\{[\s\S]*?#path \.stage-panel-desc\{font-size:17px;min-height:10em/, 'the card keeps a fixed height on mobile');
  assert.match(theme, /@media\(max-width:960px\)\{[\s\S]*?#path \.path-stage\{grid-template-columns:1fr;gap:34px\}/, 'mobile stacks the panel under the road');
  assert.match(theme, /#path \.stage-panel-inner\{[^}]*text-align:center/, 'panel descriptions are centered');
  assert.match(theme, /#path \.stage-panel-desc\{[^}]*font-size:18\.5px;font-weight:600/, 'the description is larger and bolder');
  assert.match(theme, /@media\(max-width:760px\)\{[\s\S]*?#path \.stage-panel-desc\{font-size:17px/, 'mobile description grows with it');
  assert.match(theme, /@media\(prefers-reduced-motion:reduce\)\{[\s\S]*?#path \.vroad-dash/, 'motion is reduced when asked');
});

test('landing styling is scoped, responsive and motion-safe', () => {
  assert.match(html, /<style>[\s\S]*--navy:#0f3666[\s\S]*<\/style>/);
  assert.match(html, /@media\(max-width:760px\)/);
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)/);
  const css = fs.readFileSync(`${__dirname}/app.css`, 'utf8');
  for (const selector of ['.practice-card']) assert.ok(css.includes(selector), selector);
  for (const selector of ['.hero-character', '.hero-stage', '.practice-card']) assert.ok(css.includes(selector), selector);
  for (const klass of ['footer-main', 'plan-grid', 'hero-stage']) assert.ok(html.includes(klass), klass);
});

test('subscription page offers only Free and Pro as monthly plans without inventing differences', () => {
  const a = setup(); a.signIn(); a.route('subscription');
  const out = a.output();
  assert.equal([...out.matchAll(/class="plan-card /g)].length, 2);
  assert.equal([...out.matchAll(/data-action="choose-plan"/g)].length, 1);
  assert.equal([...out.matchAll(/data-action="add-to-cart"/g)].length, 1);
  assert.match(out, /خرید Pro/);
  assert.match(out, /فقط ماهانه/);
  assert.doesNotMatch(out, /Basic|Medium|سه‌ماهه|سهمیه|تحلیل عمیق|ویژگی ویژه|تمدید خودکار فعال/);
  a.click('add-to-cart', { plan: 'Pro' });
  assert.deepEqual([...a.state().cart], ['Pro']);
  assert.equal(a.state().selectedPlan, 'Pro');
  assert.equal(a.location.hash, '/checkout');
  const b = setup(); b.signIn(); b.route('subscription');
  b.click('choose-plan', { plan: 'Free' });
  assert.equal(b.state().selectedPlan, 'Free');
  assert.equal(b.location.hash, '/checkout');
});

test('planner keeps entry, written practice, review, day log and history on one page with inner tabs', () => {
  const s = C.initial(); C.start(s, 0, '0:student'); s.session.step = 'practice';
  const a = setup(s); a.signIn(); a.route('planner');
  let out = a.output();
  assert.match(out, /class="planner-tabs"/);
  assert.equal([...out.matchAll(/data-action="planner-tab"/g)].length, 5);
  assert.match(out, /id="practice-form"/);
  assert.match(out, /پاسخ نمونه/);
  a.click('planner-tab', { tab: 'entry' }); a.route('planner');
  out = a.output();
  assert.match(out, /id="entry-form"/);
  assert.match(out, /دسته‌بندی/);
  let form = a.elements.get('#entry-form'); form.values = { text: 'I am hungry', note: 'گشنمه', category: 'جمله' }; form.fire('submit', { target: form });
  assert.equal(a.state().entries.length, 1);
  assert.equal(a.state().entries[0].text, 'I am hungry');
  assert.equal(a.state().freeUses, 2);
  a.click('planner-tab', { tab: 'review' }); a.route('planner');
  out = a.output();
  assert.match(out, /مرور VR/);
  assert.match(out, /class="review-ladder"/);
  assert.equal([...out.matchAll(/class="ladder-dot"/g)].length, 6);
  a.click('planner-tab', { tab: 'day' }); a.route('planner');
  out = a.output();
  assert.match(out, /id="day-form"/); assert.match(out, /هدف فردا/); assert.match(out, /دقیقه/);
  a.click('planner-tab', { tab: 'history' }); a.route('planner');
  out = a.output();
  assert.match(out, /سوابق آموخته‌ها/);
  assert.match(out, /I am hungry/);
  assert.equal([...out.matchAll(/data-action="start"/g)].length, 0);
});

test('planner review answers due entries, schedules the next interval and stores day log', () => {
  const s = C.initial(); s.plan = 'Pro'; complete(s, 0, '0:student', 1000);
  s.entries[0].dueAt = Date.now() - 1000;
  const a = setup(s); a.signIn(); a.route('planner');
  a.click('planner-tab', { tab: 'review' });
  let out = a.output();
  assert.match(out, /id="review-form"/);
  assert.match(out, /من دانش‌آموزم/);
  let form = a.elements.get('#review-form'); form.values = { answer: 'wrong answer' }; form.fire('submit', { target: form });
  assert.match(a.output(), /جواب درست/);
  assert.equal(a.state().entries[0].step, 0);
  assert.ok(a.state().entries[0].dueAt <= Date.now() + 600000);
  const b = setup(s); b.signIn(); b.route('planner');
  b.click('planner-tab', { tab: 'review' });
  form = b.elements.get('#review-form'); form.values = { answer: C.topics['0:student'].phrase }; form.fire('submit', { target: form });
  assert.equal(b.state().entries[0].step, 1);
  assert.equal(b.state().reviewed.length, 1);
  assert.equal(b.state().entries[0].reviewCount, 1);
  b.click('planner-tab', { tab: 'day' });
  form = b.elements.get('#day-form'); form.values = { minutes: '15', goal: 'مرور سه اصطلاح' }; form.fire('submit', { target: form });
  assert.equal(C.todayMinutes(b.state()), 15);
  assert.equal(b.state().goal, 'مرور سه اصطلاح');
});

test('retired screens and the old AI partner are gone from the product', () => {
  const a = setup(); a.signIn();
  for (const removed of ['practice', 'review', 'analysis']) assert.equal(a.pages[removed], undefined);
  assert.doesNotMatch(appSource, /پارتنر|voice-mode|lesson-speak|practice-choice|end-practice|finish-session|سفر نُه|۹ ?ماه|Basic|Medium/);
  const b = setup(); b.signIn(); b.route('planner');
  assert.doesNotMatch(b.output(), /پارتنر|صدا|میکروفون/);
});

test('the landing hero shows a live dashboard: daily practice card, planner panel and smart review panel', () => {
  assert.doesNotMatch(html, /buddy\.svg|hero-character|hero-mascot/);
  const hero = html.slice(html.indexOf('<section class="hero"'), html.indexOf('</section>', html.indexOf('<section class="hero"')));
  assert.match(hero, /class="hero-dash"/);
  assert.match(hero, /class="hd-panel hd-practice"/);
  assert.match(hero, /class="hd-panel hd-planner"/);
  assert.match(hero, /class="hd-panel hd-vr"/);
  assert.equal([...hero.matchAll(/class="act act-/g)].length, 3, 'three practice activities with status nodes');
  assert.equal([...hero.matchAll(/class="act-node"/g)].length, 3, 'every activity has a status node');
  assert.equal([...hero.matchAll(/class="pl-row"/g)].length, 3, 'planner shows its three rows');
  assert.match(hero, /class="hd-ribbon"/);
  assert.doesNotMatch(hero, /hero-mascot|hero-stack|hero-sheet|sheet-back|sheet-step|hero-tape|paper|kaghaz/, 'no mascot or kraft-paper leftovers');
  assert.doesNotMatch(hero, /sheet-stack|data-sheet-btn|data-scene=/, 'the old stacked sample cards are gone');
  assert.doesNotMatch(hero, /نمونه|Cold fish/, 'the hero carries no sample label and no old idiom');
  for (const txt of ['تمرین امروز', 'اصطلاحات روزمره', 'Piece of cake', 'خیلی آسون', 'ثبت در پلنر', 'تمرین نوشتاری', 'مرور کردن', 'پلنر یادگیری', 'برنامه امروز', 'ثبت آموخته‌ها', 'پیگیری پیشرفت', 'مرور هوشمند', 'وقتشه مطالب قبلی رو مرور کنی!', 'Break a leg', 'موفق باشی']) assert.ok(hero.includes(txt), txt);
  const theme = fs.readFileSync(`${__dirname}/theme.css`, 'utf8');
  for (const kf of ['sf-enter', 'sf-phA', 'sf-phB', 'sf-ulineA', 'sf-n1', 'sf-n2', 'sf-n3', 'sf-c1', 'sf-c3', 'sf-prog', 'sf-vrAlert']) assert.match(theme, new RegExp(`@keyframes ${kf}\\b`), kf);
  assert.doesNotMatch(theme, /hero-mascot|sheet-back|sheet-title|sf-wave|sf-twinkle/, 'no mascot or kraft-paper styles remain');
  assert.match(theme, /\.hero-scene:hover\s+\.hd-practice/, 'the dashboard reacts on hover');
  assert.match(theme, /prefers-reduced-motion:reduce\)\{\s*\.hero-scene/);
  assert.doesNotMatch(hero, /class="hero-words"/, 'the hero keeps a flat background');
  assert.doesNotMatch(html, /class="page-words"/, 'no drifting word layer over the page');
  assert.doesNotMatch(appSource, /buddy\.svg|buddy-scene|page-emblem/);
  const a = setup(); a.signIn();
  for (const route of Object.keys(a.pages)) { a.route(route); assert.doesNotMatch(a.output(), /buddy|mascot/); }
});

test('no personal data collection, network submission, fake microphone or external automation', () => {
  const fetchTargets = [...appSource.matchAll(/fetch\(([^,)]+)/g)].map(m => m[1].trim());
  for (const target of fetchTargets) assert.match(target, /^path$/, 'the only network call goes through otpRequest and only to the local /api/otp endpoints');
  assert.equal((appSource.match(/otpRequest\('/g) || []).length, 3, 'signup send, code verify and resend');
  for (const call of appSource.matchAll(/otpRequest\('([^']+)'/g)) assert.match(call[1], /^\/api\/otp\/(send|verify)$/, 'same-origin OTP endpoints only');
  assert.doesNotMatch(appSource, /https?:\/\//, 'no external URLs in the frontend');
  assert.doesNotMatch(appSource, /XMLHttpRequest|getUserMedia|MediaRecorder/);
  assert.doesNotMatch(appSource, /document\.cookie|sendBeacon|new WebSocket/);
  assert.doesNotMatch(fs.readFileSync(`${__dirname}/app.css`, 'utf8'), /url\(/);
});

test('signup asks the server for a real SMS code and the code is verified on the server', async () => {
  const calls = [];
  const a = setup(null, { fetch: async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body });
    if (url === '/api/otp/send') return { ok: true, status: 200, json: async () => ({ ok: true, resendAfter: 60, expiresIn: 120 }) };
    if (url === '/api/otp/verify' && body.code === '123456') return { ok: true, status: 200, json: async () => ({ ok: true }) };
    return { ok: false, status: 401, json: async () => ({ ok: false, error: 'کد درست نیست؛ دوباره امتحان کن.' }) };
  } });
  a.route('login');
  const login = a.elements.get('#login-form');
  login.values = { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233' };
  login.fire('submit', { target: login });
  await tick();
  assert.equal(calls[0].url, '/api/otp/send');
  assert.deepEqual(calls[0].body, { phone: '09351112233' });
  assert.equal(a.location.hash, '/verify');
  a.route('verify');
  const verify = a.elements.get('#verify-form');
  verify.values = { code: '654321' };
  verify.fire('submit', { target: verify });
  await tick();
  assert.equal(calls[1].url, '/api/otp/verify');
  assert.deepEqual(calls[1].body, { phone: '09351112233', code: '654321' });
  assert.match(a.output(), /کد درست نیست/);
  assert.equal(a.location.hash, '#/verify');
  verify.values = { code: '123456' };
  verify.fire('submit', { target: verify });
  await tick();
  assert.equal(a.location.hash, '/password');
});

test('signup stays on the form and shows the server message when sending fails', async () => {
  const a = setup(null, { fetch: async () => ({ ok: false, status: 429, json: async () => ({ ok: false, error: 'کمی صبر کن؛ تا ارسال کد بعدی چند ثانیه مانده.', retryAfter: 42 }) }) });
  a.route('login');
  const login = a.elements.get('#login-form');
  login.values = { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233' };
  login.fire('submit', { target: login });
  await tick();
  assert.match(a.elements.get('#login-error').textContent, /کمی صبر کن/);
  assert.notEqual(a.location.hash, '/verify');
});

test('resend asks the server again and keeps the cooldown from the server', async () => {
  const a = setup(null, { fetch: async () => ({ ok: false, status: 429, json: async () => ({ ok: false, error: 'کمی صبر کن؛ تا ارسال کد بعدی چند ثانیه مانده.', retryAfter: 42 }) }) });
  a.route('login');
  const login = a.elements.get('#login-form');
  login.values = { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233' };
  login.fire('submit', { target: login });
  await tick();
  a.route('verify');
  await a.handlers['code-resend']();
  assert.match(a.output(), /کمی صبر کن/);
  assert.match(a.output(), /data-action="code-resend" disabled>ارسال مجدد</);
});

test('OTP API sends the code through SMS.ir, verifies it once, expires it and limits resends', async () => {
  const { createServer, normalizePhone } = require('./server.js');
  assert.equal(normalizePhone('۰۹۳۵ ۱۱۱ ۲۲۳۳'), '09351112233');
  assert.equal(normalizePhone('+989351112233'), '09351112233');
  let clock = 1000000;
  const sms = [];
  const server = createServer({
    env: { SMSIR_API_KEY: 'test-key', SMSIR_TEMPLATE_ID: '472870' },
    now: () => clock,
    fetch: async (url, init) => {
      sms.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ status: 1, message: 'موفق', data: {} }) };
    },
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (route, body) => {
    const res = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  try {
    assert.equal((await fetch(base + '/')).status, 200, 'the static site still loads');
    assert.equal((await fetch(base + '/server.js')).status, 404, 'server source is not served');
    assert.equal((await fetch(base + '/package.json')).status, 404, 'package file is not served');

    let r = await post('/api/otp/send', { phone: '0812345' });
    assert.equal(r.status, 400);
    assert.equal(sms.length, 0, 'invalid phone never reaches SMS.ir');

    r = await post('/api/otp/send', { phone: '۰۹۳۵۱۱۱۲۲۳۳' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { ok: true, resendAfter: 60, expiresIn: 120 });
    assert.equal(sms.length, 1);
    assert.equal(sms[0].url, 'https://api.sms.ir/v1/send/verify');
    assert.equal(sms[0].init.method, 'POST');
    assert.equal(sms[0].init.headers['x-api-key'], 'test-key');
    const payload = JSON.parse(sms[0].init.body);
    assert.equal(payload.mobile, '09351112233');
    assert.equal(payload.templateId, 472870);
    assert.equal(payload.parameters.length, 1);
    assert.equal(payload.parameters[0].name, 'CODE');
    const code = payload.parameters[0].value;
    assert.match(code, /^[0-9]{6}$/);

    r = await post('/api/otp/send', { phone: '09351112233' });
    assert.equal(r.status, 429, 'resending within a minute is blocked');
    assert.ok(r.data.retryAfter > 0 && r.data.retryAfter <= 60);
    assert.equal(sms.length, 1);

    const wrong = code === '000000' ? '111111' : '000000';
    r = await post('/api/otp/verify', { phone: '09351112233', code: wrong });
    assert.equal(r.status, 401);
    r = await post('/api/otp/verify', { phone: '09351112233', code: '12345' });
    assert.equal(r.status, 400);
    r = await post('/api/otp/verify', { phone: '09351112233', code });
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { ok: true });
    r = await post('/api/otp/verify', { phone: '09351112233', code });
    assert.equal(r.status, 410, 'a used code cannot be reused');

    clock += 61000;
    r = await post('/api/otp/send', { phone: '09351112233' });
    assert.equal(r.status, 200);
    const code2 = JSON.parse(sms[1].init.body).parameters[0].value;
    clock += 2 * 60 * 1000 + 1;
    r = await post('/api/otp/verify', { phone: '09351112233', code: code2 });
    assert.equal(r.status, 410, 'an expired code is rejected');

    clock += 61000;
    r = await post('/api/otp/send', { phone: '09351112233' });
    assert.equal(r.status, 200);
    const code3 = JSON.parse(sms[2].init.body).parameters[0].value;
    for (let i = 0; i < 5; i++) {
      const guess = String((Number(code3) + i + 1) % 1000000).padStart(6, '0');
      r = await post('/api/otp/verify', { phone: '09351112233', code: guess });
    }
    assert.equal(r.status, 429, 'too many wrong attempts lock the code');
    r = await post('/api/otp/verify', { phone: '09351112233', code: code3 });
    assert.equal(r.status, 410, 'the correct code is gone after the lock');
  } finally {
    server.close();
  }
});

test('OTP API reports a failed SMS.ir call without leaking details', async () => {
  const { createServer } = require('./server.js');
  const server = createServer({
    env: { SMSIR_API_KEY: 'test-key', SMSIR_TEMPLATE_ID: '472870' },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ status: 0, message: 'credit' }) }),
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const res = await fetch(base + '/api/otp/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: '09351112233' }) });
    const data = await res.json();
    assert.equal(res.status, 502);
    assert.equal(data.ok, false);
    assert.doesNotMatch(JSON.stringify(data), /credit|test-key/);
  } finally {
    server.close();
  }
});

test('login shows the server error when the name or password is wrong', async () => {
  const a = setup(null, { fetch: async () => ({ ok: false, status: 401, json: async () => ({ ok: false, error: 'نام یا رمز عبور درست نیست.' }) }) });
  a.route('login'); a.click('toggle-auth'); a.route('login');
  const form = a.elements.get('#login-form');
  form.values = { fullName: 'سارا احمدی', password: 'WRONG_PASSWORD_123' };
  form.fire('submit', { target: form });
  await tick();
  assert.match(a.elements.get('#login-error').textContent, /نام یا رمز عبور درست نیست/);
  assert.equal(a.location.hash, '#/login');
});

test('signup shows the server error when the phone is already registered', async () => {
  const a = setup(null, { fetch: async (url) => url === '/api/otp/send'
    ? { ok: true, status: 200, json: async () => ({ ok: true, resendAfter: 60, expiresIn: 120 }) }
    : url === '/api/otp/verify'
      ? { ok: true, status: 200, json: async () => ({ ok: true }) }
      : { ok: false, status: 409, json: async () => ({ ok: false, error: 'این شماره قبلاً ثبت‌نام کرده؛ از صفحهٔ ورود وارد شو.' }) } });
  a.route('login');
  const login = a.elements.get('#login-form');
  login.values = { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233' };
  login.fire('submit', { target: login }); await tick();
  a.route('verify');
  const v = a.elements.get('#verify-form'); v.values = { code: '123456' };
  v.fire('submit', { target: v }); await tick();
  a.route('password');
  const form = a.elements.get('#password-form');
  form.values = { password: 'SECRET_PS_4R8HZX9G', confirm: 'SECRET_PS_4R8HZX9G' };
  form.fire('submit', { target: form }); await tick();
  assert.match(a.elements.get('#password-error').textContent, /قبلاً ثبت‌نام کرده/);
  assert.equal(a.location.hash, '#/password');
});

test('account API stores users on disk with hashed passwords and verifies login and sessions', async () => {
  const { createServer } = require('./server.js');
  const os = require('node:os');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-accounts-'));
  const server = createServer({ env: { DATA_DIR: dir } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (route, body, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(base + route, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    return { status: res.status, data: await res.json() };
  };
  try {
    let r = await post('/api/auth/complete-signup', { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233', password: 'short', confirm: 'short' });
    assert.equal(r.status, 400, 'short password rejected on the server');
    r = await post('/api/auth/complete-signup', { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233', password: 'SECRET_PS_4R8HZX9G', confirm: 'other-pass' });
    assert.equal(r.status, 400, 'mismatched confirmation rejected');
    r = await post('/api/auth/complete-signup', { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233', password: 'SECRET_PS_4R8HZX9G', confirm: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200);
    assert.equal(r.data.ok, true);
    assert.equal(r.data.user.name, 'سارا احمدی');
    assert.equal(r.data.user.phone, '09351112233');
    assert.match(r.data.token, /^[0-9a-f]{64}$/);
    const token = r.data.token;

    const stored = fs.readFileSync(path.join(dir, 'accounts.json'), 'utf8');
    assert.ok(!stored.includes('SECRET_PS_4R8HZX9G'), 'the password is never stored in plain text');
    const parsed = JSON.parse(stored);
    assert.equal(parsed.users[0].hash.length, 64, 'a salted scrypt hash is stored');
    assert.equal(parsed.users[0].salt.length, 32);

    r = await post('/api/auth/complete-signup', { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233', password: 'SECRET_PS_4R8HZX9G', confirm: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 409, 'duplicate phone rejected');

    r = await post('/api/auth/login', { name: 'سارا احمدی', password: 'wrong-password' });
    assert.equal(r.status, 401);
    r = await post('/api/auth/login', { name: 'سارا احمدی', password: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200);
    assert.match(r.data.token, /^[0-9a-f]{64}$/);
    r = await post('/api/auth/login', { phone: '۰۹۳۵۱۱۱۲۲۳۳', password: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200, 'login also works with the phone number');
    r = await post('/api/auth/login', { name: '  سارا   احمدی ', password: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200, 'extra spaces in the name are ignored');
    r = await post('/api/auth/login', { name: 'سارااحمدی', password: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200, 'a missing space in the name is accepted');
    r = await post('/api/auth/login', { name: 'احمدی سارا', password: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200, 'the name words in another order are accepted');
    r = await post('/api/auth/login', { name: 'سارا', password: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200, 'the first name alone is enough with the right password');
    r = await post('/api/auth/login', { name: 'سارا', password: 'wrong-password' });
    assert.equal(r.status, 401, 'the password still has to be right');
    r = await post('/api/auth/complete-signup', { firstName: 'علی', lastName: '', phone: '09351112299', password: 'SECRET_PS_4R8HZX9G', confirm: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200, 'a one-word name is accepted');
    assert.equal(r.data.user.name, 'علی');
    r = await post('/api/auth/login', { name: ' علی ', password: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200, 'a one-word name logs in with loose spacing');

    const meRes = await fetch(base + '/api/auth/me', { headers: { Authorization: 'Bearer ' + token } });
    const me = await meRes.json();
    assert.equal(meRes.status, 200);
    assert.equal(me.user.name, 'سارا احمدی');
    assert.equal((await fetch(base + '/api/auth/me')).status, 401, 'no token means no session');
    assert.equal((await fetch(base + '/api/auth/me', { headers: { Authorization: 'Bearer nope' } })).status, 401);

    r = await post('/api/auth/logout', {}, token);
    assert.equal(r.status, 200);
    assert.equal((await fetch(base + '/api/auth/me', { headers: { Authorization: 'Bearer ' + token } })).status, 401, 'logout ends the session');

    assert.equal((await fetch(base + '/data/accounts.json')).status, 404, 'the data folder is never served');

    const again = createServer({ env: { DATA_DIR: dir } });
    await new Promise(resolve => again.listen(0, '127.0.0.1', resolve));
    const base2 = `http://127.0.0.1:${again.address().port}`;
    try {
      const res2 = await fetch(base2 + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'سارا احمدی', password: 'SECRET_PS_4R8HZX9G' }) });
      assert.equal(res2.status, 200, 'accounts persist across restarts');
    } finally {
      again.close();
    }
  } finally {
    server.close();
  }
});

test('restored orders keep the Bale payment link so the pending page still has the pay button', () => {
  const s = C.initial();
  s.orders = [{ id: 'SF-1001', plan: 'Pro', amount: C.prices.Pro, status: 'pending', createdAt: 1700000000000, name: 'سارا احمدی', phone: '09361234567', payUrl: 'https://ble.ir/speakflowbot?start=SF-1001' }];
  s.order = { id: 'SF-1001', plan: 'Pro', status: 'pending', amount: C.prices.Pro, createdAt: 1700000000000, name: 'سارا احمدی', phone: '09361234567', payUrl: 'https://ble.ir/speakflowbot?start=SF-1001' };
  const r = C.restore(JSON.parse(JSON.stringify(s)));
  assert.equal(r.order.payUrl, 'https://ble.ir/speakflowbot?start=SF-1001');
  assert.equal(r.orders[0].payUrl, 'https://ble.ir/speakflowbot?start=SF-1001');
  s.order.payUrl = 'https://evil.example/pay';
  assert.equal(C.restore(JSON.parse(JSON.stringify(s))).order.payUrl, '', 'only Bale pay links are restored');
});

test('Bale wallet payment: order, webhook invoice, pre-checkout, confirmation and Pro activation', async () => {
  const os = require('node:os');
  const path = require('node:path');
  const { createServer } = require('./server.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-bale-'));
  const baleCalls = [];
  let clock = 1700000000000;
  const baleFetch = async (url, init) => {
    baleCalls.push({ url, body: init && init.body ? JSON.parse(init.body) : null });
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }) };
  };
  const env = { DATA_DIR: dir, BALE_BOT_TOKEN: '123456:test-bot-token', BALE_PROVIDER_TOKEN: 'SI_SECRET_TOKEN_TEST01', BALE_BOT_USERNAME: 'speakflowbot', BALE_WEBHOOK_SECRET: 'SI_SECRET_WEBHOOK_TEST01' };
  const server = createServer({ env, fetch: baleFetch, now: () => clock });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (route, body, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(base + route, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    return { status: res.status, data: await res.json() };
  };
  const get = async (route, token) => {
    const res = await fetch(base + route, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    return { status: res.status, data: await res.json() };
  };
  const hook = async (update, secret = env.BALE_WEBHOOK_SECRET) => {
    const res = await fetch(base + '/api/bale/webhook' + (secret ? '?secret=' + secret : ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(update) });
    return { status: res.status, data: await res.json() };
  };
  try {
    let r = await post('/api/auth/complete-signup', { firstName: 'سارا', lastName: 'احمدی', phone: '09351112233', password: 'SECRET_PS_4R8HZX9G', confirm: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200);
    const token = r.data.token;
    assert.equal(r.data.user.plan, 'Free');

    r = await post('/api/bale/order', { name: 'سارا احمدی', phone: '09351112233' });
    assert.equal(r.status, 401, 'order needs a signed-in account');
    r = await post('/api/bale/order', { name: 'سارا', phone: '09351112233' }, token);
    assert.equal(r.status, 400, 'buyer full name is required');
    r = await post('/api/bale/order', { name: 'سارا احمدی', phone: '09351112233' }, token);
    assert.equal(r.status, 200);
    assert.equal(r.data.order.id, 'SF-1001');
    assert.equal(r.data.order.status, 'pending');
    assert.equal(r.data.order.plan, 'Pro');
    assert.equal(r.data.order.amount, 12900000, 'Pro is 12,900,000 rials (1,290,000 toman)');
    assert.equal(r.data.payUrl, 'https://ble.ir/speakflowbot?start=SF-1001');
    const again = await post('/api/bale/order', { name: 'سارا احمدی', phone: '09351112233' }, token);
    assert.equal(again.data.order.id, 'SF-1001', 'a pending order is reused instead of creating duplicates');

    r = await get('/api/bale/order/SF-1001', token);
    assert.equal(r.status, 200);
    assert.equal(r.data.order.status, 'pending');
    assert.equal(r.data.user.plan, 'Free');
    assert.equal((await get('/api/bale/order/SF-1001')).status, 401);
    assert.equal((await get('/api/bale/order/SF-9999', token)).status, 404);

    assert.equal((await hook({ message: { chat: { id: 555 }, text: '/start SF-1001' } }, '')).status, 403, 'webhook requires the secret');
    assert.equal((await hook({ message: { chat: { id: 555 }, text: '/start SF-1001' } }, 'wrong')).status, 403);

    r = await hook({ message: { chat: { id: 555 }, text: '/start SF-1001' } });
    assert.equal(r.status, 200);
    const invoice = baleCalls.find(c => c.url.endsWith('/sendInvoice'));
    assert.ok(invoice, 'sendInvoice is called');
    assert.equal(invoice.url, 'https://tapi.bale.ai/bot123456:test-bot-token/sendInvoice');
    assert.equal(invoice.body.chat_id, 555);
    assert.equal(invoice.body.payload, 'SF-1001');
    assert.equal(invoice.body.provider_token, env.BALE_PROVIDER_TOKEN);
    assert.equal(JSON.parse(invoice.body.prices)[0].amount, 12900000);
    assert.ok(invoice.body.title.length <= 32 && invoice.body.description.length <= 255);

    await hook({ message: { chat: { id: 556 }, text: '/start SF-9999' } });
    await hook({ message: { chat: { id: 557 }, text: '/start' } });
    assert.equal(baleCalls.filter(c => c.url.endsWith('/sendInvoice')).length, 1, 'only a real pending order gets an invoice');

    await hook({ pre_checkout_query: { id: 'pcq-1', invoice_payload: 'SF-1001', total_amount: 100, currency: 'IRR' } });
    let answer = baleCalls.filter(c => c.url.endsWith('/answerPreCheckoutQuery')).pop();
    assert.equal(answer.body.pre_checkout_query_id, 'pcq-1');
    assert.equal(answer.body.ok, false, 'wrong amount is rejected');
    await hook({ pre_checkout_query: { id: 'pcq-2', invoice_payload: 'SF-1001', total_amount: 12900000, currency: 'IRR' } });
    answer = baleCalls.filter(c => c.url.endsWith('/answerPreCheckoutQuery')).pop();
    assert.equal(answer.body.pre_checkout_query_id, 'pcq-2');
    assert.equal(answer.body.ok, true);

    const payment = { invoice_payload: 'SF-1001', currency: 'IRR', total_amount: 12900000, telegram_payment_charge_id: 'charge-1', provider_payment_charge_id: 'track-1' };
    await hook({ message: { chat: { id: 555 }, successful_payment: { ...payment, total_amount: 5 } } });
    assert.equal((await get('/api/bale/order/SF-1001', token)).data.order.status, 'pending', 'a mismatched amount never marks the order paid');

    clock += 60000;
    r = await hook({ message: { chat: { id: 555 }, successful_payment: payment } });
    assert.equal(r.status, 200);
    r = await get('/api/bale/order/SF-1001', token);
    assert.equal(r.data.order.status, 'paid');
    assert.equal(r.data.order.paidAt, clock);
    assert.equal(r.data.user.plan, 'Pro');
    const planUntil = r.data.user.planUntil;
    assert.equal(planUntil, clock + 30 * 24 * 60 * 60 * 1000, 'Pro is active for 30 days');
    const confirm = baleCalls.filter(c => c.url.endsWith('/sendMessage')).pop();
    assert.equal(confirm.body.chat_id, 555);
    assert.match(confirm.body.text, /پرداخت تأیید شد/);

    const before = baleCalls.filter(c => c.url.endsWith('/sendMessage')).length;
    clock += 60000;
    await hook({ message: { chat: { id: 555 }, successful_payment: payment } });
    assert.equal((await get('/api/bale/order/SF-1001', token)).data.user.planUntil, planUntil, 'a repeated confirmation does not extend the plan');
    assert.equal(baleCalls.filter(c => c.url.endsWith('/sendMessage')).length, before, 'a repeated confirmation sends no second message');

    r = await post('/api/auth/login', { name: 'سارا احمدی', password: 'SECRET_PS_4R8HZX9G' });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.plan, 'Pro', 'login reports the active Pro plan');
    const me = await get('/api/auth/me', r.data.token);
    assert.equal(me.data.user.plan, 'Pro');
    clock += 31 * 24 * 60 * 60 * 1000;
    assert.equal((await get('/api/auth/me', r.data.token)).data.user.plan, 'Free', 'Pro ends after 30 days without auto-renewal');

    const orders = JSON.parse(fs.readFileSync(path.join(dir, 'orders.json'), 'utf8'));
    assert.equal(orders.orders[0].status, 'paid');
    assert.equal(orders.orders[0].trackingCode, 'track-1');
    const stored = fs.readFileSync(path.join(dir, 'accounts.json'), 'utf8');
    assert.ok(!stored.includes(env.BALE_PROVIDER_TOKEN), 'the payment token is never stored with accounts');
    assert.equal((await fetch(base + '/data/orders.json')).status, 404, 'orders are never served statically');
  } finally {
    server.close();
  }
});

test('landing CTAs switch to «ورود به پنل» once the user is signed in', () => {
  const a = setup();
  a.route('');
  assert.ok(a.starts.length >= 5);
  assert.ok(a.starts.every(b => b.textContent === 'شروع رایگان'), 'visitors see the free-start label');
  a.signIn();
  a.route('');
  assert.ok(a.starts.every(b => b.textContent === 'ورود به پنل'), 'signed-in users see the panel label on every CTA');
  a.starts[0].fire('click');
  assert.equal(a.location.hash, '/dashboard');
});

test('the founder page and its nav option are removed', () => {
  assert.doesNotMatch(appSource, /founder/i, 'no founder page, icon, label or nav item remains in app.js');
  assert.doesNotMatch(html, /#\/founder/, 'the landing footer no longer links to the founder page');
  assert.ok(appSource.includes("const pages = { profile, login"), 'pages map starts without founder');
});

test('page version stays in sync so cached HTML refreshes itself', () => {
  const inline = html.match(/var v = '(\d+)'/);
  const css = html.match(/theme\.css\?v=(\d+)/);
  const file = fs.readFileSync(`${__dirname}/version.txt`, 'utf8').trim();
  assert.ok(inline && css, 'inline version and css query are present');
  assert.equal(inline[1], css[1]);
  assert.equal(file, css[1]);
});
