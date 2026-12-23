(() => {
  const C = SFCore;
  const $ = s => document.querySelector(s);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let state = C.initial();
  try { state = C.restore(JSON.parse(localStorage.getItem('speakflow-preview-v1'))); } catch (_) {}
  let signedIn = false;
  let authMode = 'signup';
  let authStatus = '';
  let authProfile = { name: '', phone: '' };
  let destination = 'dashboard';
  let plannerTab = 'entry';
  let plannerPinned = false;
  let plannerMessage = '';
  let reviewMessage = '';
  let assessmentChoice = null;
  let supportDraft = false;
  let privacyConfirm = false;
  let viewStage = state.stage;
  let screen = 'dashboard';
  let resendLeft = 60;
  let resendTimer = null;
  let passwordPending = false;
  const iconPaths = {
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    founder: '<path d="m12 3 10 5-10 5L2 8Zm-6 8v6c4 4 8 4 12 0v-6m4-3v9"/>',
    dashboard: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
    roadmap: '<circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/><path d="M7 19h8a4 4 0 0 0 0-8H9a4 4 0 0 1 0-8h6"/>',
    planner: '<path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 5h6M9 12h6M9 16h4"/>',
    review: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6m3-4v6l4 2"/>',
    progress: '<path d="M4 20V10m8 10V4m8 16v-7M2 21h20"/>',
    subscription: '<path d="m12 3 9 6-9 12L3 9Zm-9 6h18M8 3l4 18 4-18"/>',
    settings: '<path d="M4 7h16M4 17h16"/><circle cx="8" cy="7" r="3"/><circle cx="16" cy="17" r="3"/>',
    support: '<path d="M4 13v-1a8 8 0 0 1 16 0v5a4 4 0 0 1-4 4h-3M4 11H2v7h4v-7Zm16 0h2v7h-4v-7Z"/>',
    lesson: '<path d="M12 5C9 3 5 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-7-1-10 1Zm0 0v16"/>',
    login: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M10 18h4M9 6h6"/>',
    privacy: '<path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6Zm-4 9 3 3 5-6"/>',
    complete: '<path d="m4 12 5 5L20 6"/><circle cx="12" cy="12" r="10"/>'
  };
  const icon = name => `<svg class="ui-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.lesson}</svg>`;
  const visualGroups = {
    login: ['01', 'یه شروع ساده', 'WELCOME TO YOUR SPACE', 'login'], verify: ['02', 'ورود به مسیر', 'ONE STEP CLOSER', 'privacy'],
    dashboard: ['01', 'فضای یادگیری تو', 'YOUR DAILY FLOW', 'dashboard'], roadmap: ['02', 'نقشهٔ راه تو', 'THE BIG PICTURE', 'roadmap'], lesson: ['03', 'از فهمیدن تا تمرین', 'LEARN IT. USE IT.', 'lesson'], planner: ['04', 'پلنر زبان', 'YOUR LANGUAGE PLANNER', 'planner'], progress: ['07', 'قدم‌های خودت', 'YOUR JOURNEY SO FAR', 'progress'],
    subscription: ['08', 'انتخاب همراه مسیر', 'CHOOSE YOUR PACE', 'subscription'], checkout: ['09', 'روشن و بدون ابهام', 'BEFORE YOU CONTINUE', 'subscription'], payment: ['10', 'وضعیت سفارش تو', 'YOUR ORDER STATUS', 'privacy'], parent: ['11', 'همراهِ یادگیری', 'SUPPORT THEIR JOURNEY', 'privacy'], assessment: ['12', 'وقت به‌کاربردنه', 'PUT IT INTO PRACTICE', 'lesson'], result: ['13', 'بازخورد برای ادامه', 'YOUR NEXT CHAPTER', 'progress'], settings: ['14', 'متناسب با روز تو', 'MAKE IT YOURS', 'settings'], support: ['15', 'تنها نمی‌مونی', 'HERE TO HELP', 'support'], privacy: ['16', 'انتخاب با خودته', 'YOUR SPACE. YOUR CHOICE.', 'privacy'], terms: ['18', 'شرایط استفاده', 'TERMS OF USE', 'privacy'], completion: ['17', 'مسیرت رو ببین', 'LOOK HOW FAR YOU CAME', 'complete'], password: ['03', 'یه قدم امن', 'ONE LAST STEP', 'privacy']
  };
  const landing = $('#main');
  const shell = document.createElement('div');
  shell.id = 'product-app'; shell.hidden = true;
  landing.after(shell);
  const save = () => { try { localStorage.setItem('speakflow-preview-v1', JSON.stringify(state)); } catch (_) {} };
  const go = route => { if (location.hash === `#/${route}`) render(); else location.hash = `/${route}`; };
  const action = (label, name, cls = 'navy', attrs = '') => `<button type="${name.startsWith('submit-') ? 'submit' : 'button'}" class="button ${cls}" data-action="${name}" ${attrs}>${label}</button>`;
  const link = (label, route, cls = 'navy') => `<a class="button ${cls}" href="#/${route}">${label}</a>`;
  const note = (text, cls = '') => `<div class="app-note ${cls}">${text}</div>`;
  const head = (title, subtitle = '', extra = '') => {
    const [number, label, english, symbol] = visualGroups[screen] || ['18', 'فضای خودت', 'YOUR FLOW', 'profile'];
    const bare = screen === 'dashboard';
    const caption = bare ? '' : `<div class="page-caption"><span class="page-number en">${number}</span><span>${label}</span></div>`;
    const englishLine = bare ? '' : `<span class="page-english en">${english}</span>`;
    return `<div class="page-head"><div class="page-heading-copy">${caption}<h1 class="app-page-title" tabindex="-1">${title}</h1><p>${subtitle}</p>${englishLine}</div>${extra}</div>`;
  };
  const empty = (title, text, button = '') => `<div class="app-empty"><span class="empty-symbol" aria-hidden="true">◎</span><h2>${title}</h2><p>${text}</p>${button}</div>`;
  const levelName = i => C.levelName(i);
  const stageLabel = i => `مرحلهٔ ${faDigits(i + 1)}`;
  const current = () => state.session ? C.topics[state.session.id] : null;
  const topicFor = id => C.topics[id] || null;
  const navItems = [['dashboard', 'امروز من'], ['roadmap', 'مسیر یادگیری'], ['planner', 'پلنر'], ['progress', 'پیشرفت من'], ['subscription', 'اشتراک من'], ['profile', 'پروفایل من'], ['founder', 'بنیان‌گذار'], ['settings', 'تنظیمات'], ['support', 'پشتیبانی']];
  const labels = { profile: 'پروفایل هنرجو', founder: 'بنیان‌گذار', login: 'ورود و ثبت‌نام', verify: 'تأیید شماره', password: 'تنظیم رمز عبور', dashboard: 'امروز من', roadmap: 'مسیر یادگیری', lesson: 'درس کوتاه', planner: 'پلنر زبان', progress: 'پیشرفت', subscription: 'اشتراک‌ها', checkout: 'خلاصه سفارش', payment: 'وضعیت پرداخت', parent: 'راهنمای والد', assessment: 'ارزیابی پایان سطح', result: 'نتیجه ارزیابی', settings: 'تنظیمات', support: 'پشتیبانی', privacy: 'حریم خصوصی', terms: 'شرایط استفاده', completion: 'پایان مسیر' };
  function field(label, name, options, value) { return `<label class="app-field">${label}<select name="${name}">${options.map(([v, t]) => `<option value="${v}" ${value === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`; }
  const interestField = () => field('کدوم موقعیت برات جذاب‌تره؟', 'interest', Object.entries(C.previewTopics).map(([k, v]) => [k, v.title]), state.preferences.interest);
  const goalField = () => field('بیشتر برای چی زبان می‌خونی؟', 'goal', [['daily', 'استفاده در زندگی روزمره'], ['travel', 'سفر و آشنایی با آدم‌ها'], ['work', 'کار و آیندهٔ شغلی']], state.preferences.goal);
  const experienceField = () => field('تجربه‌ات با زبان چطوره؟', 'experience', [['some', 'قبلاً خوندم، ولی کم تمرین کردم'], ['new', 'تازه دارم شروع می‌کنم'], ['practice', 'می‌فهمم، می‌خوام بیشتر حرف بزنم']], state.preferences.experience);
  const faDigits = value => String(value).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const fmtLeft = s => faDigits(String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'));
  function stopResendTimer() { if (resendTimer && typeof clearInterval === 'function') clearInterval(resendTimer); resendTimer = null; }
  function startResendTimer() {
    stopResendTimer();
    if (typeof setInterval !== 'function') return;
    resendTimer = setInterval(function () {
      if (resendLeft > 0) resendLeft--;
      var el = $('#verify-timer');
      if (el) el.textContent = fmtLeft(resendLeft);
      if (resendLeft <= 0) {
        stopResendTimer();
        var wrap = $('.verify-timer-wrap'); if (wrap) wrap.hidden = true;
        var btn = $('.verify-resend'); if (btn) btn.disabled = false;
      }
    }, 1000);
  }
  const money = value => value.toLocaleString('fa-IR');
  const stageProgress = i => state.completed.filter(id => C.topics[id] && C.topics[id].stage === i).length;
  const levelProgress = l => { const stages = [l * 2, l * 2 + 1]; return stages.reduce((a, i) => a + stageProgress(i), 0); };
  const levelTotal = l => C.lessonsOf(l * 2).length + C.lessonsOf(l * 2 + 1).length;
  const lessonSteps = t => ['learn', 'recall', ...(t && t.video ? ['watch'] : []), 'practice'];
  const lessonStepLabels = { learn: 'ببین و بفهم', recall: 'به یاد بیاور و تایپ کن', watch: 'ببین و بشنو', practice: 'تمرین نوشتاری' };
  const stepper = (list, active) => `<div class="app-stepper" aria-label="مراحل درس">${list.map((key, i) => `<span class="${i === active ? 'active' : ''}">${faDigits(i + 1)}. ${lessonStepLabels[key]}</span>`).join('')}</div>`;
  function reviewLadder(nextStep = -1) {
    const ladder = ['یادگیری', ...C.reviewLabels];
    const active = nextStep < 0 ? -1 : nextStep + 1;
    return `<ol class="review-ladder" aria-label="فاصله‌های مرور">${ladder.map((label, i) => `<li class="${i < active ? 'is-done' : i === active ? 'is-next' : ''}"><span class="ladder-dot" aria-hidden="true"></span><small>${label}</small></li>`).join('')}</ol>`;
  }
  const nextLesson = () => {
    const inStage = C.lessonsOf(state.stage).find(t => !state.completed.includes(t.id) && C.canStart(state, t.stage, t.id));
    if (inStage) return inStage;
    return C.allLessons.map(id => C.topics[id]).find(t => t.stage <= state.stage && C.canStart(state, t.stage, t.id) && !state.completed.includes(t.id)) || null;
  };
  function progressChart() {
    return `<section class="app-card progress-chart"><h2>نمودار قدم‌های تو</h2><p>بر اساس درس‌های تکمیل‌شده؛ این نمودار نمرهٔ زبان نیست.</p><div class="chart-columns">${C.levels.map((n, i) => { const count = levelProgress(i), total = levelTotal(i); return `<div class="chart-column"><strong>${faDigits(count)} / ${faDigits(total)}</strong><div class="chart-well"><span style="height:${Math.round(count / total * 100)}%"></span></div><span class="en">${n}</span></div>`; }).join('')}</div></section>`;
  }
  function strengthSplit() {
    const strong = [], weak = [];
    for (const e of state.entries) (state.reviewed.includes(e.id) ? strong : weak).push(`<li><span class="en" lang="en">${esc(e.text)}</span><small>${esc(e.category)}</small></li>`);
    return `<div class="strength-split"><div><span class="split-label">مرور شده</span><ul class="split-list">${strong.length ? strong.join('') : '<li class="is-muted">هنوز چیزی مرور نشده</li>'}</ul></div><div><span class="split-label">در انتظار مرور</span><ul class="split-list">${weak.length ? weak.join('') : '<li class="is-muted">چیزی منتظر مرور نیست</li>'}</ul></div></div>`;
  }

  /* ---------- auth ---------- */
  function login() {
    const isLogin = authMode === 'login';
    const nameBlock = isLogin
      ? `<label class="auth-field auth-name-field auth-login-name"><span class="sr-only">نام و نام خانوادگی</span><input name="fullName" required maxlength="80" autocomplete="name" placeholder="نام و نام خانوادگی"></label>
         <label class="auth-field auth-pass-field"><span class="sr-only">رمز عبور</span><input id="login-password" name="password" type="password" dir="ltr" autocomplete="current-password" maxlength="64" required placeholder="رمز عبور"></label>
         <button type="button" class="auth-link auth-forgot" data-action="forgot-password">رمز را فراموش کردم.</button>`
      : `<div class="auth-row">
           <label class="auth-field auth-name-field"><span class="sr-only">نام</span><input name="firstName" required maxlength="40" autocomplete="given-name" placeholder="نام"></label>
           <label class="auth-field auth-name-field"><span class="sr-only">نام خانوادگی</span><input name="lastName" required maxlength="40" autocomplete="family-name" placeholder="نام خانوادگی"></label>
         </div>
         <label class="auth-field auth-name-field auth-fullname-field"><span class="sr-only">نام و نام خانوادگی</span><input name="fullName" maxlength="80" autocomplete="name" placeholder="نام و نام خانوادگی"></label>`;
    const phoneField = isLogin ? '' : `<label class="auth-field auth-phone-field"><span class="sr-only">شمارهٔ موبایل</span>
            <input id="auth-phone" name="phone" type="tel" inputmode="numeric" dir="ltr" lang="en" autocomplete="tel-national" maxlength="11" required placeholder="شماره موبایل">
          </label>`;
    return `<div class="auth-page auth-page-single">
      <div class="auth-panel">
        <div class="auth-panel-head">
          <span class="auth-brand en">Speak<span>Flow</span></span>
          <h1 class="app-page-title" tabindex="-1">${isLogin ? 'ورود' : 'ثبت نام'}</h1>
          <p>${isLogin ? 'برای ادامهٔ مسیر یادگیری، اطلاعات حساب خود را وارد کنید.' : 'برای ساخت حساب کاربری اطلاعات زیر را وارد کنید.'}</p>
        </div>
        <form id="login-form" class="auth-form" novalidate>
          ${nameBlock}
          ${phoneField}
          <div id="login-error" class="auth-error" role="status" hidden></div>
          <button class="button auth-submit" type="submit">${isLogin ? 'ورود به حساب' : 'دریافت کد'}</button>
        </form>
        <p class="auth-switch">${isLogin ? '<span>حساب ندارید؟</span><button type="button" class="auth-link" data-action="toggle-auth">ثبت نام</button>' : '<span>قبلاً ثبت‌نام کرده‌اید؟</span><button type="button" class="auth-link" data-action="toggle-auth">ورود</button>'}</p>
      </div>
    </div>`;
  }
  function verify() {
    const boxes = [0, 1, 2, 3, 4, 5].map(i => `<input class="otp-box" type="text" inputmode="numeric" autocomplete="${i === 0 ? 'one-time-code' : 'off'}" maxlength="1" aria-label="رقم ${faDigits(i + 1)}">`).join('');
    return `<div class="auth-page auth-page-single">
      <div class="auth-panel verify-panel">
        <div class="auth-panel-head">
          <span class="auth-brand en">Speak<span>Flow</span></span>
          <h1 class="app-page-title auth-hero-title" tabindex="-1">کد <span class="hl">تأیید</span> رو وارد کن</h1>
          <p class="auth-verify-sub">کد ارسال‌شده به شماره <bdi>${esc(faDigits(authProfile.phone) || 'شمارهٔ شما')}</bdi> رو وارد کنید.</p>
        </div>
        <form id="verify-form" class="auth-form verify-form" novalidate>
          <div class="otp-row" dir="ltr" role="group" aria-label="کد تأیید">${boxes}</div>
          <input type="hidden" id="auth-code" name="code" value="">
          <div id="verify-status" role="status">${authStatus ? `<div class="auth-error">${esc(authStatus)}</div>` : ''}</div>
          <div class="verify-timer-wrap"${resendLeft <= 0 ? ' hidden' : ''}>
            <span class="verify-timer"><svg class="verify-clock" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg><span>تا ارسال مجدد</span><b id="verify-timer">${fmtLeft(resendLeft)}</b></span>
          </div>
          <button class="button auth-submit" type="submit">تأیید کد</button>
        </form>
        <p class="verify-links">
          <span class="verify-pair"><span>کد رو دریافت نکردید؟</span><button type="button" class="auth-link verify-resend" data-action="code-resend"${resendLeft > 0 ? ' disabled' : ''}>ارسال مجدد</button></span>
          <i class="verify-bar" aria-hidden="true"></i>
          <span class="verify-pair"><span>شماره اشتباهه؟</span><button type="button" class="auth-link" data-action="edit-phone">تغییر شماره</button></span>
        </p>
      </div>
    </div>`;
  }

  /* ---------- dashboard ---------- */
  function password() {
    return `<div class="auth-page auth-page-single">
      <div class="auth-panel">
        <div class="auth-panel-head">
          <span class="auth-brand en">Speak<span>Flow</span></span>
          <h1 class="app-page-title auth-hero-title" tabindex="-1">رمز <span class="hl">عبور</span> رو تنظیم کن</h1>
          <p class="auth-verify-sub">یه رمز عبور برای حسابت انتخاب کن.</p>
        </div>
        <form id="password-form" class="auth-form" novalidate>
          <label class="auth-field auth-pass-field"><span class="sr-only">رمز عبور</span><input id="auth-password" name="password" type="password" dir="ltr" autocomplete="new-password" maxlength="64" required placeholder="رمز عبور"><button type="button" class="auth-eye" data-eye="auth-password" aria-label="نمایش رمز عبور" aria-pressed="false"><svg class="eye-on" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg><svg class="eye-off" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg></button></label>
          <label class="auth-field auth-pass-field"><span class="sr-only">تکرار رمز عبور</span><input id="auth-password-confirm" name="confirm" type="password" dir="ltr" autocomplete="new-password" maxlength="64" required placeholder="تکرار رمز عبور"><button type="button" class="auth-eye" data-eye="auth-password-confirm" aria-label="نمایش رمز عبور" aria-pressed="false"><svg class="eye-on" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg><svg class="eye-off" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg></button></label>
          <div id="password-error" class="auth-error" role="status" hidden></div>
          <button class="button auth-submit" type="submit">ثبت رمز عبور</button>
        </form>
      </div>
    </div>`;
  }
  function dashboard() {
    const due = C.due(state);
    const count = state.completed.length;
    const totalAll = C.totalLessons;
    const overall = Math.round(count / totalAll * 100);
    const next = nextLesson();
    const locked = !C.canAccessStage(state, state.stage);
    const todayKey = new Date(Date.now()).toDateString();
    const todayEntries = state.entries.filter(e => new Date(e.createdAt).toDateString() === todayKey).length;
    return `${head(count ? 'خوش برگشتی؛ از همین‌جا ادامه بده.' : 'سلام، به مسیر یادگیری خوش اومدی.', 'یه قدم کوچک، بعد یه فرصت برای استفاده از چیزی که یاد گرفتی.')}
      <section class="dash-hero">
        <div class="dash-hero-copy">
          <h2>${state.session ? 'جلسه‌ات نیمه‌تموم مونده.' : locked ? 'ادامهٔ مسیر با اشتراک Pro' : next ? esc(next.title) : C.levelDone(state, C.levelOf(state.stage)) ? 'ارزیابی پایان ' + C.levels[C.levelOf(state.stage)] + ' منتظرته.' : 'مرحله‌های این سطح رو دوباره مرور کن.'}</h2>
          <p>${state.session ? 'چیزی پاک نشده؛ از همون قدم ادامه بده.' : locked ? 'مرحله‌های بعدی مسیر یادگیری با اشتراک Pro باز می‌شن.' : next ? esc(next.context) : 'می‌تونی محتوای مرحله‌های قبلی رو دوباره تمرین کنی.'}</p>
          <div class="app-actions">${state.session ? action('ادامهٔ جلسه', 'resume') : locked ? link('دیدن اشتراک Pro', 'subscription') : next ? action('شروع درس کوتاه', 'start', '', `data-lesson="${next.id}" data-stage="${next.stage}"`) : link('دیدن مسیر یادگیری', 'roadmap')}${link('دیدن کل مسیر', 'roadmap', 'outline')}</div>
        </div>
        <div class="dash-hero-progress">
          <span class="progress-ring" style="--value:${overall}" role="img" aria-label="پیشرفت کلی: ${overall} درصد"><b>${faDigits(overall)}٪</b></span>
          <span class="progress-caption">${faDigits(count)} از ${faDigits(totalAll)} درس</span>
        </div>
      </section>
      <div class="dash-stats">
        <div class="dash-stat"><span class="stat-value">${faDigits(count)}</span><span class="stat-label">درس انجام‌شده</span></div>
        <div class="dash-stat"><span class="stat-value">${faDigits(state.entries.length)}</span><span class="stat-label">آموختهٔ ثبت‌شده</span></div>
        <div class="dash-stat"><span class="stat-value">${faDigits(due.length)}</span><span class="stat-label">مرور سررسید</span></div>
        <div class="dash-stat"><span class="stat-value en">${levelName(state.stage)}</span><span class="stat-label">سطح فعلی</span></div>
      </div>
      <section class="dash-path" aria-label="مسیر Silver تا Diamond">
        ${C.levels.map((name, i) => {
          const done = levelProgress(i), total = levelTotal(i), active = C.levelOf(state.stage) === i;
          return `<a class="path-stop ${active ? 'is-current' : ''} ${done >= total ? 'is-complete' : ''}" href="#/roadmap">
            <span class="path-name en">${name}</span>
            <span class="path-months">مرحلهٔ ${faDigits(i * 2 + 1)} و ${faDigits(i * 2 + 2)}</span>
            <span class="path-bar"><span style="width:${Math.round(done / total * 100)}%"></span></span>
            <span class="path-count">${faDigits(done)} از ${faDigits(total)}</span>
            ${active ? '<span class="path-here">اینجا هستی</span>' : done >= total ? '<span class="path-here is-done">تموم شده</span>' : ''}
          </a>`;
        }).join('')}
      </section>
      <div class="dash-review">
        <div class="dash-review-head">
          <div><h2>${due.length ? 'امروز نوبت مرورته.' : state.entries.length ? 'مرورها برای نوبت بعد آماده‌ان.' : 'با اولین درس، پلنر زبان پر می‌شه.'}</h2></div>
          ${link('رفتن به پلنر', 'planner', 'outline')}
        </div>
        ${reviewLadder(state.entries.length ? C.stepOf(state, state.entries[0].id) : -1)}
        <p class="dash-review-note">${due.length ? `${faDigits(due.length)} آموخته سررسید شده؛ مرورش رو توی پلنر زبان انجام بده.` : 'هر چیزی که یاد می‌گیری، سر فاصله‌های VR دوباره مرور می‌شه تا توی ذهن بمونه.'}</p>
        <dl class="app-summary">
          <div><dt>امروز ثبت شده</dt><dd>${faDigits(todayEntries)} آموخته</dd></div>
          <div><dt>هدف فردا</dt><dd>${state.goal ? esc(state.goal) : 'هنوز ثبت نشده'}</dd></div>
        </dl>
      </div>
`;
  }

  /* ---------- roadmap ---------- */
  function roadmap() {
    const view = Math.min(viewStage, C.stages.length - 1);
    const stage = C.stages[view];
    const lessons = C.lessonsOf(view);
    const accessible = view <= state.stage && C.canAccessStage(state, view);
    const stageStatus = view === state.stage ? 'مرحلهٔ فعلی تو' : C.levelOf(view) < C.levelOf(state.stage) ? 'مرحلهٔ قبلی، برای مرور و تقویت' : !C.canAccessStage(state, view) ? 'با اشتراک Pro' : view < state.stage ? 'قابل مرور' : 'مرحلهٔ بعدی';
    return `${head('مسیر یادگیری؛ شش مرحله تا حرف‌زدن.', 'سه سطح Silver، Gold و Diamond؛ هر سطح دو مرحله. برگشت به مرحله‌های قبل پیشرفتت رو پاک نمی‌کنه.')}
      <div class="app-grid three">
        ${C.levels.map((name, l) => {
          const s1 = l * 2, s2 = l * 2 + 1;
          const done = levelProgress(l), total = levelTotal(l);
          const isCurrent = C.levelOf(state.stage) === l;
          return `<article class="app-card app-stage ${view === s1 || view === s2 ? 'selected' : ''} ${isCurrent ? 'is-current' : ''}">
            <div class="app-row"><h2 class="en">${name}</h2><span class="app-badge">مرحلهٔ ${faDigits(s1 + 1)} و ${faDigits(s2 + 1)}</span></div>
            ${isCurrent ? '<span class="app-badge success">اینجا هستی</span>' : done >= total ? '<span class="app-badge">سطح کامل‌شده</span>' : ''}
            <p>${esc(C.stages[s1].focus)}، ${esc(C.stages[s2].focus)}.</p>
            <div class="app-progress"><span style="width:${Math.round(done / total * 100)}%"></span></div>
            <p style="margin-top:10px">${faDigits(done)} از ${faDigits(total)} درس</p>
            <ul class="app-list">
              ${[s1, s2].map(i => `<li class="app-row"><div><h3>${stageLabel(i)} · ${esc(C.stages[i].title)}</h3><p>${esc(C.stages[i].focus)}</p></div>${action('درس‌ها', 'view-stage', 'outline', `data-stage="${i}"`)}</li>`).join('')}
            </ul>
          </article>`;
        }).join('')}
      </div>
      <div class="app-card" style="margin-top:24px">
        <div class="app-row"><h2>${stageLabel(view)} · ${esc(stage.title)}</h2><span class="app-badge">${stageStatus}</span></div>
        <p style="margin-top:8px">${esc(stage.focus)}</p>
        <ul class="app-list">
          ${lessons.map(t => {
            const done = state.completed.includes(t.id);
            const available = C.canStart(state, view, t.id);
            const locked = !C.canAccessStage(state, view);
            const hint = done ? 'قابل تکرار؛ پیشرفتت حفظ می‌شه' : available ? 'ببین و بفهم، از حافظه بنویس، تمرین نوشتاری' : locked ? 'با اشتراک Pro باز می‌شه' : view > state.stage ? 'بعد از مرحلهٔ فعلی' : 'بعد از تکمیل درس‌های مرحله';
            return `<li class="app-row"><div><h3>${esc(t.title)} ${done ? '✓' : ''}</h3><p>${hint}</p></div>${available ? action(done ? 'تمرین دوباره' : 'شروع درس', 'start', 'outline', `data-stage="${view}" data-lesson="${t.id}"`) : locked ? link('دیدن اشتراک Pro', 'subscription', 'outline') : ''}</li>`;
          }).join('')}
        </ul>
      </div>
      <div class="app-actions">${link('ارزیابی پایان سطح', 'assessment', 'outline')}${link('پیشرفت من', 'progress', 'outline')}</div>`;
  }

  /* ---------- lesson ---------- */
  function lesson() {
    if (!state.session) return empty('یه درس رو از مسیر یادگیری انتخاب کن.', 'درس‌ها کوتاه‌ان و چند قدم ساده دارن.', link('رفتن به مسیر یادگیری', 'roadmap'));
    const t = current();
    if (!t) return empty('این درس پیدا نشد.', 'از مسیر یادگیری یه درس دیگه انتخاب کن.', link('رفتن به مسیر یادگیری', 'roadmap'));
    const step = state.session.step;
    const list = lessonSteps(t);
    const activeIdx = Math.max(0, list.indexOf(step));
    let body;
    if (step === 'learn') {
      body = `<p>${esc(t.context)}</p><div class="phrase-card"><div class="en" lang="en">${esc(t.phrase)}</div><p>${esc(t.meaning)}</p></div><div class="app-note">${esc(t.tip)}</div><div class="app-actions">${action('فهمیدم؛ حالا از حافظه', 'lesson-recall')}</div>`;
    } else if (step === 'recall') {
      body = `<p>بدون دیدن جملهٔ قبلی، این عبارت رو به انگلیسی بنویس: «${esc(t.meaning)}»</p><form id="recall-form"><label class="app-field">پاسخ تو<input name="answer" autocomplete="off" dir="ltr" lang="en" required maxlength="150" placeholder="Type your answer…"></label><div class="app-actions">${action('بررسی جمله', 'submit-recall')}${action('یه بار دیگه ببینم', 'lesson-learn', 'outline')}</div></form><div id="recall-feedback" role="status"></div>`;
    } else if (step === 'watch') {
      body = `<h3>ویدیوی تلفظ و مثال</h3><p>ویدیوی کوتاه بنیان‌گذار: همون جمله رو می‌گه و یه مثال دیگه می‌آره. دیدنش اختیاریه.</p>${t.video ? `<div class="video-slot"><strong>${esc(t.video.title || 'ویدیوی کوتاه')}</strong><p>${esc(t.video.transcript || '')}</p></div><video controls preload="none" src="${esc(t.video.src)}" style="width:100%;border-radius:10px"></video>` : ''}<div class="app-note">${esc(t.tip)}</div><div class="app-actions">${action('بریم تمرین نوشتاری', 'lesson-practice')}${action('بی‌ویدیو ادامه می‌دم', 'lesson-practice', 'outline')}</div>`;
    } else {
      body = `<p>تمرین نوشتاری این درس توی پلنر زبان انجام می‌شه؛ همون‌جا جمله‌ات رو می‌نویسی و با پاسخ نمونه مقایسه می‌کنی.</p><div class="app-actions">${action('رفتن به تمرین در پلنر', 'open-practice')}${link('بعداً ادامه می‌دم', 'dashboard', 'outline')}</div>`;
    }
    return `<div class="app-narrow">${head(esc(t.title), `${levelName(t.stage)} · ${stageLabel(t.stage)}`)}${stepper(list, activeIdx)}<div class="app-card">${body}</div><div class="app-actions">${link('بعداً ادامه می‌دم', 'dashboard', 'outline')}</div></div>`;
  }

  /* ---------- planner (پلنر زبان) ---------- */
  function plannerTabs(active) {
    const tabs = [['entry', 'ثبت آموخته'], ['practice', 'تمرین نوشتاری'], ['review', 'مرور VR'], ['day', 'زمان و هدف'], ['history', 'سوابق']];
    return `<div class="planner-tabs" role="group" aria-label="بخش‌های پلنر زبان">${tabs.map(([k, label]) => `<button type="button" class="sheet-btn" data-action="planner-tab" data-tab="${k}" aria-pressed="${active === k}">${label}</button>`).join('')}</div>`;
  }
  function plannerEntry(canUse) {
    if (!canUse) return `<section class="app-card"><h2>امروز چی یاد گرفتی؟</h2><p>سه استفادهٔ رایگانت تموم شده. ثبت‌های قبلی‌ات سر جاشون‌ان؛ برای ثبت آموختهٔ تازه، اشتراک Pro لازمه.</p><div class="app-actions">${link('دیدن اشتراک Pro', 'subscription')}</div></section>`;
    return `<section class="app-card">
      <h2>امروز چی یاد گرفتی؟</h2>
      <p>یه اصطلاح، لغت یا جمله رو با معنیش ثبت کن؛ چند ثانیه بیشتر وقت نمی‌گیره و خودش وارد برنامهٔ مرور می‌شه.</p>
      <form id="entry-form">
        <label class="app-field">آموختهٔ امروز<input name="text" required maxlength="300" dir="ltr" lang="en" placeholder="مثلاً I'd like a coffee, please."></label>
        <label class="app-field">معنی یا توضیح تو<input name="note" maxlength="400" placeholder="مثلاً یه راه مؤدبانه برای سفارش‌دادن"></label>
        <label class="app-field">دسته‌بندی<select name="category">${C.categories.map(c => `<option value="${c}">${c}</option>`).join('')}</select></label>
        <div class="app-actions">${action('ثبت در پلنر', 'submit-entry')}</div>
      </form>
      <div id="entry-feedback" role="status"></div>
    </section>`;
  }
  function plannerPractice() {
    const session = state.session;
    if (session && session.step === 'practice') {
      const t = current();
      return `<section class="app-card">
        <div class="app-row"><h2>تمرین نوشتاری: ${esc(t.title)}</h2><span class="app-badge">${levelName(t.stage)} · ${stageLabel(t.stage)}</span></div>
        <p>با کلمه‌های خودت یه جمله بساز که «${esc(t.meaning)}» رو برسونه، بعد توضیح بده چرا این جمله درسته.</p>
        <form id="practice-form">
          <label class="app-field">جمله و توضیح تو<textarea name="practice" required maxlength="1000" rows="4" placeholder="مثلاً I'd like a coffee, please. چون ..."></textarea></label>
          <details class="app-demo-controls"><summary>دیدن پاسخ نمونه</summary><p class="en" lang="en">${esc(t.phrase)}</p><p>${esc(t.explanation)}</p></details>
          <div class="app-actions">${action('ثبت تمرین و پایان درس', 'submit-practice')}${link('بعداً ادامه می‌دم', 'dashboard', 'outline')}</div>
        </form>
        <div id="practice-feedback" role="status"></div>
      </section>`;
    }
    const last = state.completed[state.completed.length - 1];
    const t = last ? topicFor(last) : null;
    if (!t) return `<section class="app-card">${empty('هنوز تمرینی برای نوشتن نیست.', 'اول یه درس کوتاه رو شروع کن؛ تمرین نوشتاری‌اش همین‌جا انجام می‌شه.', link('رفتن به مسیر یادگیری', 'roadmap'))}</section>`;
    const saved = state.practices[last];
    return `<section class="app-card"><h2>تمرین نوشتاری</h2><p>تمرین نوشتاری هر درس همین‌جا توی پلنر زبان انجام می‌شه. برای تمرین درس بعدی، از مسیر یادگیری درس رو شروع کن.</p>${saved ? note('نوشتهٔ تو برای «' + esc(t.title) + '»: ' + esc(saved)) : `<p>برای درس «${esc(t.title)}» هنوز تمرین نوشتاری ثبت نشده.</p>`}<div class="app-actions">${link('رفتن به مسیر یادگیری', 'roadmap')}</div></section>`;
  }
  function plannerReview(canUse, due) {
    const activeId = due.find(id => state.entries.some(e => e.id === id));
    const active = activeId ? state.entries.find(e => e.id === activeId) : null;
    const upcoming = state.entries.filter(e => !active || e.id !== active.id).sort((a, b) => a.dueAt - b.dueAt).slice(0, 5);
    const firstStep = active ? active.step : state.entries.length ? state.entries[0].step : -1;
    let card;
    if (!canUse) {
      card = `<section class="app-card"><h2>مرور VR</h2><p>مرورهای بعدی با اشتراک Pro ادامه پیدا می‌کنن. سوابق آموخته‌هات دست‌نخورده می‌مونه.</p><div class="app-actions">${link('دیدن اشتراک Pro', 'subscription')}</div></section>`;
    } else if (!active) {
      card = `${reviewMessage}<section class="app-card"><h2>مرور VR</h2>${empty(state.entries.length ? 'فعلاً مرور سررسیدشده نداری.' : 'هنوز آموخته‌ای برای مرور نیست.', state.entries.length ? 'نوبت بعدی مرور سر وقت خودش این‌جا سر می‌رسه. تا اون وقت می‌تونی آموختهٔ تازه ثبت کنی.' : 'بعد از اولین درس، آموخته‌هات این‌جا سر فاصله‌های VR برمی‌گردن.', state.entries.length ? '' : link('ثبت آموختهٔ تازه', 'planner', 'outline'))}</section>`;
    } else {
      const source = active.lessonId && topicFor(active.lessonId) ? topicFor(active.lessonId).title : 'ثبت دستی';
      const promptText = active.note ? `این رو به انگلیسی بنویس: «${esc(active.note)}»` : 'همون آموخته‌ای که ثبت کردی رو از حافظه به انگلیسی بنویس.';
      card = `<section class="app-card">
        <span class="app-badge">${esc(active.category)} · ${esc(source)}</span>
        <h2 style="margin-top:20px">${promptText}</h2>
        <p>بدون نگاه‌کردن به دفعهٔ قبل، جواب رو از حافظه بنویس.</p>
        <form id="review-form"><label class="app-field">پاسخ تو<input name="answer" required maxlength="300" dir="ltr" lang="en" autocomplete="off" placeholder="Type it in English…"></label><div class="app-actions">${action('بررسی پاسخ', 'submit-review')}</div></form>
        <div id="review-feedback" role="status">${reviewMessage}</div>
      </section>`;
    }
    const schedule = `<section class="app-card review-schedule">
      <h2>برنامهٔ مرور VR</h2>
      <p class="review-next-note">هر آموخته از فردا شروع می‌شه و سر این فاصله‌ها برمی‌گرده: فردا، ۳ روز بعد، ۱ هفته بعد، ۱ ماه بعد، ۲ ماه بعد.</p>
      ${reviewLadder(firstStep)}
      ${upcoming.length ? `<ul class="app-list">${upcoming.map(e => `<li class="app-row"><div><h3 class="en" lang="en">${esc(e.text)}</h3><p>${e.note ? esc(e.note) + ' · ' : ''}${esc(e.category)}</p></div><span class="app-badge">${C.reviewLabels[e.step]}</span></li>`).join('')}</ul>` : ''}
    </section>`;
    return `${card}${schedule}`;
  }
  function plannerDay() {
    return `<section class="app-card">
      <h2>زمان مطالعه و هدف فردا</h2>
      <form id="day-form">
        <label class="app-field">چند دقیقه امروز مطالعه کردی؟<input name="minutes" type="number" min="1" max="600" inputmode="numeric" placeholder="مثلاً ۱۵"></label>
        <label class="app-field">هدف فردا<input name="goal" maxlength="200" value="${esc(state.goal)}" placeholder="مثلاً مرور سه اصطلاح کافه"></label>
        <div class="app-actions">${action('ثبت', 'submit-day')}</div>
      </form>
      <div id="day-feedback" role="status"></div>
    </section>
    <section class="app-card">
      <h2>خلاصهٔ امروز</h2>
      <dl class="app-summary">
        <div><dt>مطالعهٔ امروز</dt><dd>${faDigits(C.todayMinutes(state))} دقیقه</dd></div>
        <div><dt>هدف فردا</dt><dd>${state.goal ? esc(state.goal) : 'هنوز ثبت نشده'}</dd></div>
      </dl>
    </section>`;
  }
  function plannerHistory() {
    const total = state.minutesLog.reduce((a, m) => a + m.minutes, 0);
    return `<section class="app-card">
      <h2>سوابق آموخته‌ها</h2>
      ${state.entries.length ? `<ul class="app-list">${state.entries.slice().reverse().map(e => `<li class="app-row"><div><h3 class="en" lang="en">${esc(e.text)}</h3><p>${e.note ? esc(e.note) + ' · ' : ''}${esc(e.category)}${e.lessonId && topicFor(e.lessonId) ? ' · ' + esc(topicFor(e.lessonId).title) : ''}</p></div><span class="app-badge ${state.reviewed.includes(e.id) ? 'success' : ''}">${state.reviewed.includes(e.id) ? 'مرور شده' : 'در برنامهٔ مرور'}</span></li>`).join('')}</ul>` : empty('شروع تازه، بدون آمار ساختگی.', 'با اولین درس یا ثبت دستی، آموخته‌هات این‌جا ثبت می‌شن.', link('رفتن به مسیر یادگیری', 'roadmap'))}
    </section>
    <section class="app-card">
      <h2>زمان مطالعه</h2>
      ${state.minutesLog.length ? `<p>مجموع زمان ثبت‌شده: <b>${faDigits(total)}</b> دقیقه در ${faDigits(state.minutesLog.length)} نوبت</p>` : '<p>هنوز زمانی ثبت نشده.</p>'}
    </section>`;
  }
  function planner() {
    const canUse = C.canUsePlanner(state);
    const due = C.due(state);
    const quota = state.plan === 'Pro'
      ? note('پلن Pro فعاله؛ پلنر زبان، تمرین و مرور بدون محدودیت در دسترس‌اند.', 'success')
      : canUse
        ? note(`در پلن Free ${faDigits(state.freeUses)} بار استفادهٔ رایگان از پلنر زبان و مرور برات مونده.`)
        : note('سه استفادهٔ رایگانت تموم شده. ثبت‌های قبلی‌ات سر جاشون‌ان؛ برای ادامهٔ ثبت و مرور، اشتراک Pro لازمه.', 'warning') + `<div class="app-actions">${link('دیدن اشتراک Pro', 'subscription', 'outline')}</div>`;
    const practiceActive = state.session && state.session.step === 'practice';
    const tab = !plannerPinned && practiceActive ? 'practice' : plannerTab;
    let body;
    if (tab === 'practice') body = plannerPractice();
    else if (tab === 'review') body = plannerReview(canUse, due);
    else if (tab === 'day') body = plannerDay();
    else if (tab === 'history') body = plannerHistory();
    else body = plannerEntry(canUse);
    return `${head('پلنر زبان', 'این‌جا چیزی که یاد می‌گیری رو ثبت می‌کنی، تمرینش می‌کنی و سر وقت مرورش می‌کنی.')}${quota}${plannerMessage ? note(plannerMessage, 'success') : ''}${plannerTabs(tab)}<div class="app-stack">${body}</div>`;
  }

  /* ---------- assessment / result ---------- */
  function assessment() {
    const level = C.levelOf(state.stage);
    const ready = C.levelDone(state, level);
    if (!ready) return `${head('ارزیابی پایان ' + C.levels[level], 'یه موقعیت برای استفاده از چیزهایی که یاد گرفتی.')}<div class="app-card">${empty('اول درس‌های این سطح رو انجام بده.', 'در این نسخهٔ نمونه، بعد از تکمیل درس‌های دو مرحلهٔ سطح، ارزیابی باز می‌شه.', link('برگشت به مسیر یادگیری', 'roadmap'))}</div>`;
    const t = C.topics['1:coffee'];
    return `<div class="app-narrow">${head('آماده‌ای خودت انتخاب کنی؟', 'این تکلیف نمونه‌ست، نه گواهی یا ارزیابی کامل مهارت زبان.')}<div class="app-card"><h2>${esc(t.title)}</h2><p>توی کافه‌ای و یه قهوه می‌خوای. کدوم جمله مناسب‌تره؟</p>${[t.wrong, t.phrase].map((text, i) => `<button class="app-choice en" data-action="assessment-choice" data-choice="${i === 1 ? 'correct' : 'retry'}" aria-pressed="${assessmentChoice === (i === 1 ? 'correct' : 'retry')}" lang="en">${esc(text)}</button>`).join('')}<div class="app-actions">${action('دیدن نتیجه', 'assessment-submit')}${link('هنوز آماده نیستم', 'roadmap', 'outline')}</div><div id="assessment-feedback" role="status"></div></div></div>`;
  }
  function result() {
    if (!state.assessment) return empty('هنوز ارزیابی ندادی.', 'وقتی آماده‌ای، تکلیف پایان سطح رو انجام بده.', link('ارزیابی پایان سطح', 'assessment'));
    const passed = state.assessment.passed;
    const level = state.assessment.level;
    const t = C.topics['1:coffee'];
    return `<div class="app-narrow">${head(passed ? 'عبارت مناسب رو به کار بردی.' : 'یه تمرین کوتاه دیگه کمک می‌کنه.', passed ? 'نتیجهٔ تکلیف نمونه ثبت شد؛ حالا قدم بعد رو انتخاب کن.' : 'محتوای قبلی در دسترسته؛ می‌تونی برگردی و دوباره امتحان کنی.')}<div class="app-card"><div class="phrase-card"><div class="en" lang="en">${esc(t.phrase)}</div></div><p>${esc(t.tip)}</p><div class="app-actions">${passed ? (level === 2 ? link('جمع‌بندی مسیر', 'completion') : state.plan === 'Pro' ? action('رفتن به ' + C.levels[level + 1], 'advance') : link('دیدن اشتراک Pro', 'subscription')) : action('تمرین ترمیمی', 'remedial')}${link('برگشت به مسیر یادگیری', 'roadmap', 'outline')}${!passed ? link('ارزیابی دوباره', 'assessment', 'outline') : ''}</div>${passed && level < 2 && state.plan !== 'Pro' ? note('ورود به سطح بعد علاوه بر ارزیابی، به اشتراک Pro نیاز داره.') : ''}</div></div>`;
  }

  /* ---------- progress / profile / founder ---------- */
  function progress() {
    return `${head('پیشرفت، با قدم‌هایی که برداشتی.', 'آمار این صفحه از فعالیت‌های خودت در همین مرورگر ساخته می‌شه.')}${progressChart()}
      <div class="app-grid three">${C.levels.map((name, l) => `<div class="app-card"><h2 class="en">${name}</h2><span class="app-metric">${faDigits(levelProgress(l))} / ${faDigits(levelTotal(l))}</span><p>درس تکمیل‌شده</p></div>`).join('')}</div>
      <section class="app-card review-schedule" style="margin-top:20px"><h2>وضعیت مرورها</h2><p class="review-next-note">${state.entries.length ? `مرورهای انجام‌شده: <b>${faDigits(state.reviewed.length)}</b> از ${faDigits(state.entries.length)}` : 'هنوز چیزی برای مرور ثبت نشده.'}</p>${reviewLadder(state.entries.length ? C.stepOf(state, state.entries[0].id) : -1)}</section>
      <div class="app-card" style="margin-top:20px"><h2>آموخته‌های من</h2>${state.entries.length ? `<ul class="app-list">${state.entries.map(e => `<li class="app-row"><div><h3 class="en" lang="en">${esc(e.text)}</h3><p>${e.note ? esc(e.note) : esc(e.category)}</p></div><span class="app-badge ${state.reviewed.includes(e.id) ? 'success' : ''}">${state.reviewed.includes(e.id) ? 'مرور شده' : 'در برنامهٔ مرور'}</span></li>`).join('')}</ul>` : empty('شروع تازه، بدون آمار ساختگی.', 'با تکمیل اولین درس، آموخته‌هات این‌جا ثبت می‌شن.', link('رفتن به مسیر یادگیری', 'roadmap'))}</div>
      <div class="app-actions">${link('پلنر زبان', 'planner', 'outline')}${link('ارزیابی پایان سطح', 'assessment', 'outline')}</div>`;
  }
  function profile() {
    const xp = C.activityXP(state);
    return `${head('این مسیر، مال خودته.', 'پروفایل هنرجو؛ قدم‌های واقعی همین نسخه، نه نتیجه‌های ساختگی.')}<div class="app-grid"><section class="app-card learner-card"><h2>زبان‌آموز SpeakFlow</h2><span class="app-badge">${levelName(state.stage)} · در مسیر یادگیری</span><div class="xp-total">${xp.toLocaleString('fa-IR')} <span class="en">XP</span></div><p>۳۰ امتیاز برای هر درس جدید، ۱۰ امتیاز برای اولین مرور هر آموخته. تکرار درس امتیاز اضافه نمی‌ده.</p><div class="app-actions">${link('قدم بعدی من', 'dashboard')}${link('تنظیم هدف', 'settings', 'outline')}</div></section><div class="app-stack">${progressChart()}<section class="app-card"><h2>نشان‌هایی که به دست میاری</h2><div class="badge-shelf">${['اولین جمله', 'برگشتم برای مرور', 'پایان Silver'].map((name, i) => `<div class="earned-badge ${C.milestones(state)[i] ? 'earned' : ''}">${icon('subscription')}<strong>${name}</strong><span>${C.milestones(state)[i] ? 'به دست آوردی' : 'هنوز در مسیر'}</span></div>`).join('')}</div></section></div></div>`;
  }
  function founder() {
    return `${head('آدم پشت این مسیر رو بشناس.', 'ابوالفضل پورجعفر؛ بنیان‌گذار SpeakFlow و طراح مسیر یادگیری.')}<div class="app-grid"><section class="app-card founder-profile"><div class="founder-avatar" aria-label="آواتار نوشتاری ابوالفضل">ا پ</div><h2>ابوالفضل پورجعفر</h2><span class="app-badge">بنیان‌گذار · راهنمای مسیر آموزش</span><p>از بچگی کمک‌کردن رو دوست داشتم. علاقه‌م به زبان رو با روش‌های جذاب یادگیری کنار هم گذاشتم تا چیزی که یاد می‌گیری، واقعاً به کارت بیاد.</p><div class="app-actions">${link('ببین مسیر چطور کار می‌کنه', 'roadmap')}</div></section><section class="app-card"><h2>فلسفهٔ آموزش ما</h2><ul class="app-list"><li><h3>یاد بگیر تا استفاده کنی</h3><p>هر عبارت توی یه موقعیت معنی پیدا می‌کنه.</p></li><li><h3>اشتباه، بخشی از راهه</h3><p>بازخورد باید کمک کنه جملهٔ بعدی رو بهتر بنویسی.</p></li><li><h3>بدون سردرگمی ادامه بده</h3><p>مسیر یادگیری: Silver، Gold و Diamond؛ شش مرحله در سه سطح.</p></li></ul></section></div>`;
  }

  /* ---------- subscription / checkout / payment / parent ---------- */
  function subscription() {
    const current = state.plan;
    const isPro = state.selectedPlan === 'Pro';
    return `${head('پلنت رو انتخاب کن، بعد پرداخت کن.', 'اشتراک فقط ماهانه‌ست. پلن‌ها جدا از مرحلهٔ یادگیری‌اند: Free برای شروع، Pro برای مسیر کامل.')}
      <div class="sub-grid">
        <section class="app-card sub-pick">
          <span class="app-kicker">سفارش انتخابی</span>
          <h2 class="en">${state.selectedPlan}</h2>
          <div class="sub-total"><span>${isPro ? money(C.prices.Pro) : 'رایگان'}</span>${isPro ? ' تومان' : ''}</div>
          <p class="sub-help">${isPro ? 'برای یک ماه. تمدید خودکار نداریم.' : 'بدون پرداخت؛ بخشی از آموزش‌ها و سه بار استفادهٔ رایگان از پلنر زبان و مرور.'}</p>
          <dl class="app-summary sub-access"><div><dt>پلن فعلی</dt><dd class="en">${current}</dd></div></dl>
          <ol class="mini-steps"><li>انتخاب پلن</li>${isPro ? '<li>پرداخت از درگاه</li><li>تأیید پرداخت</li>' : ''}<li>فعال شدن دسترسی</li></ol>
          <a class="app-subtle-link" href="#/parent">والد پرداخت‌کننده است؟ راهنمای والد</a>
        </section>
        <section class="app-card sub-now">
          <span class="app-kicker">تفاوت پلن‌ها</span>
          <h2>Free و Pro</h2>
          <ul class="app-list">
            <li><h3>Free · رایگان</h3><p>بخشی از آموزش‌ها، به‌علاوهٔ سه بار استفادهٔ رایگان از پلنر زبان و مرور.</p></li>
            <li><h3>Pro · ${money(C.prices.Pro)} تومان در ماه</h3><p>همهٔ آموزش‌های شش مرحله، پلنر زبان، تمرین نوشتاری و سیستم مرور VR.</p></li>
          </ul>
        </section>
      </div>
      <div class="plan-grid app-plans">
        ${C.planNames.map(name => `<article class="plan-card ${state.selectedPlan === name ? 'is-on' : ''}">
          <span class="en plan-name">${name}</span>
          <div class="plan-price">${name === 'Pro' ? money(C.prices.Pro) : 'رایگان'}<small>${name === 'Pro' ? 'تومان / ماه' : 'بدون پرداخت'}</small></div>
          <p class="plan-line">${name === 'Pro' ? 'همهٔ آموزش‌های شش مرحله، پلنر زبان، تمرین و مرور VR.' : 'بخشی از آموزش‌ها، به‌همراه سه بار استفادهٔ رایگان از پلنر زبان و مرور.'}</p>
          <button type="button" class="button ${state.selectedPlan === name ? '' : 'outline'}" data-action="choose-plan" data-plan="${name}">${state.selectedPlan === name ? (name === 'Pro' ? 'ادامهٔ خرید Pro' : 'ادامه با Free') : (name === 'Pro' ? 'انتخاب Pro' : 'انتخاب Free')}</button>
        </article>`).join('')}
      </div>
      <p class="sub-note">فروش فقط ماهانه است؛ شش ماه طول مسیر است، نه چیزی که از روز اول پولش گرفته بشه. تمدید خودکار نداریم.</p>
      <details class="app-demo-controls"><summary>نمایش حالت پایان دسترسی</summary>${action('پایان دسترسی Pro نمونه، با حفظ سابقه', 'expire-access', 'outline')}</details>`;
  }
  function checkout() {
    const o = state.order;
    const plan = o ? o.plan : state.selectedPlan;
    const paid = o && o.status === 'success';
    const isPro = plan === 'Pro';
    return `<div class="app-narrow">${head('یه نگاه آخر، بعد پرداخت.', isPro ? 'مبلغ و مدت رو ببین؛ بعد به درگاه پرداخت می‌ری.' : 'پلن Free رایگانه؛ با یه تأیید فعال می‌شه.')}
      <div class="app-card">
        <ol class="mini-steps is-flow"><li class="is-done">انتخاب پلن</li><li class="is-current">${isPro ? 'پرداخت از درگاه' : 'فعال‌سازی پلن رایگان'}</li>${isPro ? '<li>تأیید پرداخت</li>' : ''}<li>فعال شدن دسترسی</li></ol>
        <dl class="app-summary">
          <div><dt>پلن</dt><dd class="en">${plan}</dd></div>
          <div><dt>مدت</dt><dd>${isPro ? 'یک ماه' : '—'}</dd></div>
          <div><dt>مبلغ قابل پرداخت</dt><dd>${isPro ? money(C.prices.Pro) + ' تومان' : 'رایگان'}</dd></div>
        </dl>
        ${paid ? note('این سفارش قبلاً پرداخت شده و دسترسی‌اش فعاله.', 'success') : ''}
        <div class="app-actions">
          ${paid ? action('ادامهٔ مسیر یادگیری', 'after-purchase') : isPro ? action('پرداخت از درگاه', 'pay-gateway') : action('فعال‌سازی پلن رایگان', 'activate-free')}
          ${link('تغییر پلن', 'subscription', 'outline')}
        </div>
        <div id="checkout-feedback" role="status"></div>
        <p class="checkout-fine">${isPro ? 'مبلغ برای یک ماه اشتراک Pro است. تمدید خودکار نداریم و دسترسی بعد از تأیید پرداخت فعال می‌شه.' : 'پلن Free رایگان است و بدون پرداخت فعال می‌شه.'}</p>
      </div>
    </div>`;
  }
  function payment() {
    const o = state.order;
    if (!o) return empty('هنوز سفارشی نساختی.', 'اول پلن رو انتخاب کن تا سفارش ساخته بشه.', link('انتخاب پلن', 'subscription'));
    const isPro = o.plan === 'Pro';
    const stepOf = o.status === 'preview' ? 1 : o.status === 'success' ? (isPro ? 3 : 2) : 2;
    const flows = isPro ? ['انتخاب پلن', 'پرداخت از درگاه', 'تأیید پرداخت', 'فعال شدن دسترسی'] : ['انتخاب پلن', 'فعال شدن دسترسی'];
    const flowsHtml = `<ol class="mini-steps is-flow">${flows.map((t, i) => `<li class="${i < stepOf ? 'is-done' : i === stepOf ? 'is-current' : ''}">${t}</li>`).join('')}</ol>`;
    if (o.status === 'preview') {
      return `<div class="app-narrow">${head('در حال انتقال به درگاه پرداخت.', 'صفحهٔ درگاه در محصول نهایی باز می‌شه؛ این‌جا فقط مسیر رو می‌بینی.')}
        <div class="app-card">
          ${flowsHtml}
          <dl class="app-summary"><div><dt>پلن</dt><dd class="en">${o.plan}</dd></div><div><dt>مدت</dt><dd>یک ماه</dd></div><div><dt>مبلغ</dt><dd>${money(C.prices.Pro)} تومان</dd></div></dl>
          <p class="gateway-line">پرداخت در صفحهٔ امن درگاه انجام می‌شه. بعد از پرداخت، نتیجه رو همین‌جا می‌بینی.</p>
          <div class="app-actions">${action('رفتن به درگاه', 'payment-state', '', 'data-status="pending"')}${link('لغو و برگشت به سفارش', 'checkout', 'outline')}</div>
          <details class="app-demo-controls"><summary>نتیجهٔ پرداخت (نمایشی، بدون تراکنش)</summary>${['success', 'failed', 'cancelled'].map((st, i) => action(['پرداخت موفق', 'پرداخت ناموفق', 'لغو پرداخت'][i], 'payment-state', 'outline', `data-status="${st}"`)).join('')}</details>
        </div>
      </div>`;
    }
    const statuses = {
      pending: ['در حال تأیید پرداخت', 'نتیجه از درگاه گرفته می‌شه. چند لحظه صبر کن و دوباره پرداخت نکن.'],
      success: isPro ? ['پرداخت تأیید شد.', 'دسترسی Pro تا یک ماه فعال شد.'] : ['پلن Free فعال شد.', 'بخشی از آموزش‌ها و سه بار استفادهٔ رایگان از پلنر زبان و مرور در دسترس‌اند.'],
      failed: ['پرداخت تأیید نشد.', 'مبلغی کم نشده. می‌تونی دوباره از درگاه پرداخت کنی یا سفارش رو بازبینی کنی.'],
      cancelled: ['پرداخت لغو شد.', 'سابقهٔ یادگیری سر جاشه؛ هر وقت خواستی دوباره پرداخت کن.']
    };
    const [title, text] = statuses[o.status] || statuses.pending;
    return `<div class="app-narrow">${head(title, text)}
      <div class="app-card">
        ${flowsHtml}
        <dl class="app-summary"><div><dt>پلن</dt><dd class="en">${o.plan}</dd></div><div><dt>مدت</dt><dd>${isPro ? 'یک ماه' : '—'}</dd></div><div><dt>مبلغ</dt><dd>${isPro ? money(C.prices.Pro) + ' تومان' : 'رایگان'}</dd></div><div><dt>تمدید خودکار</dt><dd>ندارد</dd></div></dl>
        ${o.status === 'success'
          ? `<div class="app-actions">${action('ادامهٔ مسیر یادگیری', 'after-purchase')}${link('مدیریت اشتراک', 'subscription', 'outline')}</div>`
          : o.status === 'pending'
            ? `<div class="app-actions">${action('بررسی نتیجه', 'payment-state', '', 'data-status="success"')}${link('برگشت به سفارش', 'checkout', 'outline')}</div>`
            : `<div class="app-actions">${action('پرداخت دوباره', 'retry-payment')}${link('بازبینی سفارش', 'checkout', 'outline')}</div>`}
        <p class="checkout-fine">این نسخه نمایشیه و تراکنش واقعی انجام نمی‌ده.</p>
      </div>
    </div>`;
  }
  function parent() {
    return `${head('برای کسی که هزینه رو پرداخت می‌کنه.', 'والد می‌تونه خریدار باشه؛ زبان‌آموز همچنان صاحب مسیر یادگیری خودشه.')}<div class="app-grid"><div class="app-card"><h2>فرزندت چه مسیری رو می‌ره؟</h2><ul class="app-list"><li><h3>یادگیری کاربردی</h3><p>یه عبارت در موقعیت، تمرین نوشتاری، ثبت در پلنر زبان و مرور.</p></li><li><h3>مسیر شش‌مرحله‌ای</h3><p>سه سطح Silver، Gold و Diamond؛ هر سطح دو مرحله.</p></li><li><h3>پیشرفت قابل مشاهده</h3><p>درس‌ها و مرورهای تکمیل‌شده، به‌جای وعدهٔ نتیجهٔ قطعی.</p></li></ul></div><div class="app-card"><h2>قبل از تصمیم خرید</h2><p>اشتراک فقط ماهانه‌ست: پلن Free رایگانه و پلن Pro ماهانه ${money(C.prices.Pro)} تومان. پرداخت از درگاه آنلاین انجام می‌شه و بعد از تأیید، دسترسی فعال می‌شه.</p>${note('پرداخت هزینه به‌معنای دسترسی خودکار به ثبت‌های خصوصی پلنر زبان زبان‌آموز نیست.')}<div class="app-actions">${link('دیدن سفارش نمونه', 'checkout')}${link('پرسیدن سؤال', 'support', 'outline')}</div></div></div>`;
  }

  /* ---------- settings / support / privacy / terms / completion ---------- */
  function settings() {
    return `${head('مسیرت رو با روزت هماهنگ کن.', 'هدف، علاقه و زمان تمرین رو عوض کن؛ مرحلهٔ یادگیریت عوض نمی‌شه.')}<div class="app-grid"><form class="app-card" id="settings-form"><h2>ترجیح‌های یادگیری</h2>${goalField()}${interestField()}${field('زمان روزانه', 'minutes', [['5', '۵ دقیقه'], ['10', '۱۰ دقیقه'], ['20', '۲۰ دقیقه']], state.preferences.minutes)}<label class="app-check"><input name="reminder" type="checkbox" ${state.preferences.reminder ? 'checked' : ''}>نمایش یادآوری مرور داخل داشبورد</label>${action('ذخیرهٔ ترجیح‌ها', 'submit-settings')}<div id="settings-feedback" role="status"></div></form><div class="app-stack"><div class="app-card"><h2>حساب نمونه</h2><p>شماره یا اطلاعات واقعی دریافت نمی‌شه. پیشرفت این پروتوتایپ فقط روی همین مرورگر نگه داشته می‌شه.</p><div class="app-actions">${action('خروج از حساب نمایشی', 'logout', 'outline')}${link('حریم خصوصی و پاک‌کردن داده', 'privacy', 'outline')}</div></div><div class="app-card"><h2>اشتراک و ادامهٔ مسیر</h2><p>اشتراک ماهانه‌ست؛ برای تغییر پلن یا ادامهٔ دسترسی، پلن رو انتخاب کن.</p><div class="app-actions">${link('مدیریت اشتراک', 'subscription', 'outline')}${link('پشتیبانی و پیگیری درخواست', 'support', 'outline')}</div></div></div></div>`;
  }
  function support() {
    return `${head('کجا به کمک نیاز داری؟', 'یادگیری، دسترسی یا سفارش؛ موضوع رو روشن انتخاب کن.')}<div class="app-grid"><form class="app-card" id="support-form">${field('موضوع درخواست', 'subject', [['learning', 'مشکل در درس یا پلنر زبان'], ['payment', 'پرداخت نامشخص یا کسر وجه'], ['access', 'دسترسی، تمدید یا تغییر پلن'], ['refund', 'درخواست لغو یا استرداد'], ['privacy', 'حریم خصوصی']], 'learning')}<label class="app-field">توضیح کوتاه<textarea name="message" maxlength="1000" required placeholder="اطلاعات بانکی، شماره یا دادهٔ شخصی ننویس."></textarea><small>این فرم نمایشی است؛ متن فقط در همین صفحه پیش‌نمایش می‌شه و ارسال نمی‌شه.</small></label>${action('پیش‌نمایش درخواست', 'submit-support')}<div id="support-feedback" role="status">${supportDraft ? note('پیش‌نمایش درخواست آماده شد. برای ارسال واقعی، سرویس پشتیبانی باید متصل بشه.', 'success') : ''}</div></form><div class="app-card"><h2>اگر از حسابت کم شده…</h2><p>وقتی پرداخت در انتظار بررسیه، قبل از پرداخت دوباره وضعیت همون سفارش باید پیگیری بشه.</p>${note('این نسخه تراکنش واقعی نداره؛ شرایط و مهلت استرداد هم باید پیش از عرضه نهایی اعلام بشن.')}<h3>اگر تمرین قطع شد…</h3><p>از داشبورد «ادامهٔ جلسه» رو بزن یا از مسیر یادگیری همون درس رو ادامه بده. تکمیل‌نشدن جلسه، به‌معنای پایان درس نیست.</p><div class="app-actions">${link('برگشت به امروز من', 'dashboard', 'outline')}</div></div></div>`;
  }
  function privacy() {
    return `<div class="app-narrow">${head('اطلاعاتت، با انتخاب خودت.', 'توضیح داده‌های همین نسخهٔ نمایشی، نه سیاست حقوقی محصول نهایی.')}<div class="app-card"><ul class="app-list"><li><h3>چه چیزی ذخیره می‌شه؟</h3><p>ترجیح‌های یادگیری، وضعیت پیشرفت، ثبت‌های پلنر زبان و زمان‌های مطالعه در حافظهٔ همین مرورگر. نه شماره، نه کد پیامکی، نه صدا.</p></li><li><h3>چیزی ارسال می‌شه؟</h3><p>ورود، پرداخت، فرم پشتیبانی و تمرین‌ها به سرویس پشتیبان متصل نیستن. فونت صفحه از سرویس Google Fonts بارگیری می‌شه.</p></li><li><h3>دادهٔ نوجوان و والد</h3><p>قبل از عرضهٔ واقعی، قواعد رضایت و دسترسی والد باید روشن بشن؛ صرف پرداخت، مجوز دیدن ثبت‌های خصوصی پلنر نیست.</p></li></ul>${privacyConfirm ? note('با تأیید، همهٔ پیشرفت، ثبت‌های پلنر و تنظیمات نمونه از همین مرورگر پاک می‌شه. این کار قابل برگشت نیست.', 'warning') : ''}<div class="app-actions">${action(privacyConfirm ? 'تأیید پاک‌کردن دادهٔ نمونه' : 'پاک‌کردن دادهٔ همین نمونه', privacyConfirm ? 'confirm-delete' : 'request-delete', 'outline')}${privacyConfirm ? action('انصراف', 'cancel-delete', 'outline') : link('برگشت به تنظیمات', 'settings', 'outline')}</div></div></div>`;
  }
  function completion() {
    if (state.stage !== 5 || !state.assessment?.passed || state.assessment.level !== 2) return empty('هنوز مسیر تموم نشده.', 'در پایان Diamond جمع‌بندی فعالیت‌هات رو می‌بینی.', link('ادامهٔ مسیر', 'roadmap'));
    return `${head('این مسیر، با قدم‌های تو ساخته شد.', 'جمع‌بندی نمایشی پایان Silver، Gold و Diamond.')}<div class="app-card"><div class="app-status-icon">✓</div><h2>از اولین جمله تا موقعیت‌های بیشتر</h2><p>${faDigits(state.completed.length)} درس رو تکمیل کردی، ${faDigits(state.entries.length)} آموخته ثبت کردی و ${faDigits(state.reviewed.length)} آموخته رو مرور کردی.</p>${note('این جمع‌بندی، گواهی تسلط بر زبان نیست؛ سابقهٔ فعالیت‌های خودت در پروتوتایپه.')}<div class="app-actions">${link('دیدن پیشرفت', 'progress')}${link('پلنر زبان', 'planner', 'outline')}${link('بازدید از مرحله‌های قبلی', 'roadmap', 'outline')}</div></div>`;
  }
  function terms() {
    return `<div class="app-narrow">${head('قواعد استفاده از SpeakFlow.', 'پیش‌نویس شرایط استفاده برای نسخهٔ نمایشی؛ پیش از عرضهٔ تجاری باید با مشاور حقوقی بازبینی شود.')}<div class="app-card"><ul class="app-list"><li><h3>این نسخه نمایشی است</h3><p>ورود، پرداخت و پیامک در این نسخه واقعی نیستن. هیچ مبلغی کم نمی‌شه و داده‌ای به سرور ارسال نمی‌شه.</p></li><li><h3>مسیر یادگیری</h3><p>شش ماه در شش مرحله و سه سطح Silver، Gold و Diamond. پیشرفت به تمرین و استمرار خودت بستگی داره؛ SpeakFlow تسلط تضمینی یا نتیجهٔ شغلی وعده نمی‌ده.</p></li><li><h3>پرداخت و دسترسی</h3><p>اشتراک فقط ماهانه‌ست؛ پلن Free رایگانه و پلن Pro ماهانه پرداخت می‌شه. تمدید خودکار وجود نداره. شرایط دقیق استرداد پیش از عرضهٔ نهایی اعلام می‌شه.</p></li><li><h3>حساب و داده</h3><p>ثبت‌های پلنر زبان و پیشرفت تو مال خودته. پرداخت‌کننده، مثلاً والد، با پرداخت مالک داده‌های خصوصی تو نمی‌شه.</p></li><li><h3>استفادهٔ منصفانه</h3><p>محتوای مسیر برای یادگیری شخصیه. بازفروش یا انتشار محتوا مجاز نیست.</p></li><li><h3>تغییر شرایط</h3><p>اگر این شرایط عوض بشه، نسخهٔ تازه روی همین صفحه منتشر می‌شه.</p></li></ul>${note('این متن پیش‌نویس است و جای بازبینی حقوقی را نمی‌گیرد.')}<div class="app-actions">${link('حریم خصوصی', 'privacy', 'outline')}${link('پشتیبانی', 'support', 'outline')}</div></div></div>`;
  }

  const pages = { profile, founder, login, verify, password, dashboard, roadmap, lesson, planner, progress, subscription, checkout, payment, parent, assessment, result, settings, support, privacy, terms, completion };

  function render() {
    stopResendTimer();
    let route = location.hash.startsWith('#/') ? location.hash.slice(2).split('?')[0] : '';
    if (!route) { landing.hidden = false; shell.hidden = true; document.body.classList.remove('in-app'); document.body.classList.remove('auth-screen'); document.title = 'SpeakFlow | زبان رو جوری که واقعا هست یادبگیر.'; return; }
    if (route === 'onboarding') { if (!signedIn) authMode = 'signup'; go(signedIn ? 'dashboard' : 'login'); return; }
    if (route === 'password' && !passwordPending) { go(signedIn ? 'dashboard' : 'login'); return; }
    if (route !== 'password' && route !== 'verify') passwordPending = false;
    if (!pages[route]) { go('dashboard'); return; }
    const publicPages = ['login', 'verify', 'privacy', 'terms', 'parent', 'support', 'founder', 'subscription', 'roadmap'];
    if (!signedIn && !publicPages.includes(route)) { destination = route; authMode = 'login'; go('login'); return; }
    landing.hidden = true; shell.hidden = false; document.body.classList.add('in-app');
    const prevScreen = screen;
    screen = route;
    shell.setAttribute('data-screen', route);
    document.title = labels[route] + ' | SpeakFlow';
    const pageContent = pages[route]();
    const authLayout = route === 'login' || route === 'verify' || route === 'password';
    if (authLayout) document.body.classList.add('auth-screen'); else document.body.classList.remove('auth-screen');
    const content = pageContent.includes('app-page-title') ? pageContent : head(labels[route], 'قدم بعدی رو از همین‌جا انتخاب کن.') + pageContent;
    if (authLayout) {
      const order = ['login', 'verify', 'password'];
      const dir = prevScreen === route ? 'none' : (order.indexOf(prevScreen) > order.indexOf(route) && order.includes(prevScreen)) ? 'back' : 'fwd';
      shell.innerHTML = `<div class="auth-shell" data-auth-dir="${dir}">${pageContent}</div>`;
      if (route === 'verify') startResendTimer();
      window.scrollTo(0, 0);
      bindForms();
      return;
    }
    shell.innerHTML = `<div class="app-layout"><aside class="app-sidebar">${navItems.map(([r, t]) => `<a href="#/${r}" ${r === route ? 'aria-current="page"' : ''}><span class="nav-icon">${icon(r)}</span>${t}</a>`).join('')}</aside><main class="app-workspace" id="app-main">${content}</main></div><nav class="app-footer-nav" aria-label="منوی فضای یادگیری">${navItems.filter(([r]) => ['dashboard', 'roadmap', 'planner', 'progress', 'settings'].includes(r)).map(([r, t]) => `<a href="#/${r}" ${r === route ? 'aria-current="page"' : ''}><span class="nav-icon">${icon(r)}</span>${t}</a>`).join('')}</nav>`;
    shell.querySelector('.app-page-title')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    bindForms();
  }
  function normalize(text) { return String(text).trim().toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?]/g, '').replace(/\s+/g, ' '); }

  function bindForms() {
    const loginForm = $('#login-form');
    loginForm?.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(event.target);
      let first = String(data.get('firstName') || '').trim();
      let last = String(data.get('lastName') || '').trim();
      const full = String(data.get('fullName') || '').trim();
      if (!first && !last && full) { const parts = full.split(/\s+/); first = parts[0]; last = parts.slice(1).join(' '); }
      const phone = String(data.get('phone') || '').replace(/[^0-9]/g, '');
      const error = $('#login-error');
      const show = message => { if (error) { error.textContent = message; error.hidden = false; error.focus?.(); } };
      if (authMode === 'login') {
        const name = String(data.get('fullName') || '').trim();
        const password = String(data.get('password') || '');
        if (!name) return show('نام و نام خانوادگی را وارد کنید.');
        if (!password) return show('رمز عبور را وارد کنید.');
        if (error) error.hidden = true;
        authProfile = { name, phone: '' };
        authStatus = '';
        signedIn = true; save(); go(destination);
        return;
      }
      if (authMode !== 'login' && (!first || !last)) return show('نام و نام خانوادگی را کامل وارد کنید.');
      if (authMode !== 'login' && (first.length < 2 || last.length < 2)) return show('نام و نام خانوادگی باید دست‌کم دو حرف باشند.');
      if (!/^09[0-9]{9}$/.test(phone)) return show('شمارهٔ موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.');
      if (error) error.hidden = true;
      authProfile = { name: authMode === 'login' ? '' : `${first} ${last}`.trim(), phone };
      authStatus = '';
      resendLeft = 60;
      go('verify');
    });
    const verifyForm = $('#verify-form');
    verifyForm?.addEventListener('submit', event => {
      event.preventDefault();
      const code = String(new FormData(event.target).get('code') || '').replace(/[^0-9]/g, '');
      if (code.length !== 6) { authStatus = 'کد باید شش رقم باشد.'; render(); return; }
      signedIn = true; save(); passwordPending = true; go('password');
    });
    const passwordForm = $('#password-form');
    passwordForm?.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(event.target);
      const pass = String(data.get('password') || '');
      const confirm = String(data.get('confirm') || '');
      const error = $('#password-error');
      const show = message => { if (error) { error.textContent = message; error.hidden = false; error.focus?.(); } };
      if (pass.length < 8) return show('رمز عبور باید دست‌کم ۸ کاراکتر باشد.');
      if (pass !== confirm) return show('تکرار رمز عبور با رمز عبور یکسان نیست.');
      if (error) error.hidden = true;
      passwordPending = false;
      go(destination);
    });
    Array.from(document.querySelectorAll('#password-form .auth-eye')).forEach(btn => {
      btn.addEventListener('click', () => {
        const input = $('#' + btn.getAttribute('data-eye'));
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-pressed', String(show));
        btn.setAttribute('aria-label', show ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور');
      });
    });
    const otpBoxes = Array.from(document.querySelectorAll('#verify-form .otp-box'));
    if (otpBoxes.length) {
      const codeField = $('#auth-code');
      const syncCode = () => { if (codeField) codeField.value = otpBoxes.map(b => b.value).join(''); };
      const enDigits = v => String(v)
        .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[^0-9]/g, '');
      const focusAt = n => { const b = otpBoxes[Math.max(0, Math.min(otpBoxes.length - 1, n))]; if (b) { try { b.focus({ preventScroll: true }); } catch (_) { b.focus(); } } };
      otpBoxes.forEach((box, i) => {
        box.addEventListener('input', () => {
          box.value = enDigits(box.value).slice(-1);
          syncCode();
          if (box.value && i < otpBoxes.length - 1) focusAt(i + 1);
        });
        box.addEventListener('keydown', e => {
          if (e.key === 'Backspace' && !box.value && i > 0) { e.preventDefault(); otpBoxes[i - 1].value = ''; syncCode(); focusAt(i - 1); }
          else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); focusAt(i - 1); }
          else if (e.key === 'ArrowRight' && i < otpBoxes.length - 1) { e.preventDefault(); focusAt(i + 1); }
        });
        box.addEventListener('paste', e => {
          e.preventDefault();
          const data = e.clipboardData || window.clipboardData;
          const digits = enDigits(data && data.getData ? data.getData('text') : '').slice(0, otpBoxes.length - i);
          if (!digits) return;
          digits.split('').forEach((d, k) => { if (otpBoxes[i + k]) otpBoxes[i + k].value = d; });
          syncCode();
          focusAt(i + digits.length);
        });
      });
      focusAt(0);
    }
    $('#settings-form')?.addEventListener('submit', event => { event.preventDefault(); const d = new FormData(event.target); for (const key of ['goal', 'interest', 'minutes']) state.preferences[key] = d.get(key); state.preferences.reminder = d.has('reminder'); save(); $('#settings-feedback').innerHTML = note('ترجیح‌هات در همین مرورگر ذخیره شد.', 'success'); });
    $('#support-form')?.addEventListener('submit', event => { event.preventDefault(); supportDraft = true; $('#support-feedback').innerHTML = note('پیش‌نمایش درخواست آماده شد؛ ارسال واقعی انجام نشده. برای اتصال پشتیبانی به سرویس نیاز داریم.', 'success'); });
    $('#recall-form')?.addEventListener('submit', event => {
      event.preventDefault();
      const t = current(); if (!t) return;
      const ok = normalize(new FormData(event.target).get('answer')) === normalize(t.phrase);
      $('#recall-feedback').innerHTML = ok ? note('درسته؛ حالا بریم سراغ تمرین نوشتاری توی پلنر زبان.', 'success') + action('بریم تمرین نوشتاری', 'lesson-practice') : note('دوباره امتحان کن. عبارت نمونه: <bdi lang="en">' + esc(t.phrase) + '</bdi>', 'warning');
    });
    $('#entry-form')?.addEventListener('submit', event => {
      event.preventDefault();
      const d = new FormData(event.target);
      const entry = C.addEntry(state, { text: d.get('text'), note: d.get('note'), category: d.get('category') });
      plannerMessage = entry ? 'آموخته ثبت شد و برای فردا در برنامهٔ مرور قرار گرفت.' : 'سه استفادهٔ رایگانت تموم شده؛ برای ثبت تازه اشتراک Pro لازمه.';
      save(); render();
    });
    $('#practice-form')?.addEventListener('submit', event => {
      event.preventDefault();
      if (!state.session) return;
      const text = String(new FormData(event.target).get('practice') || '');
      const t = current();
      if (!text.trim()) { $('#practice-feedback').innerHTML = note('یه جمله با توضیح کوتاه بنویس.', 'warning'); return; }
      C.savePractice(state, state.session.id, text);
      const done = C.finish(state);
      save();
      plannerTab = 'entry'; plannerPinned = false;
      plannerMessage = done ? `تمرین ثبت شد و درس «${esc(t.title)}» تموم شد؛ آموخته‌ات برای فردا در برنامهٔ مرور قرار گرفت.` : 'تمرین ثبت شد.';
      if (done) go('planner'); else render();
    });
    $('#review-form')?.addEventListener('submit', event => {
      event.preventDefault();
      const due = C.due(state);
      const entry = state.entries.find(e => e.id === due[0]);
      if (!entry) return;
      const ok = normalize(new FormData(event.target).get('answer')) === normalize(entry.text);
      const changed = C.review(state, entry.id, ok);
      save();
      if (ok && changed) reviewMessage = note('درسته! مرور بعدی: ' + C.reviewLabels[entry.step] + '.', 'success');
      else if (!changed) reviewMessage = note('سه استفادهٔ رایگانت تموم شده؛ برای ادامهٔ مرور اشتراک Pro لازمه.', 'warning');
      else reviewMessage = note('اشکالی نداره؛ جواب درست: «' + esc(entry.text) + '». این آموخته زودتر، ده دقیقهٔ دیگه، دوباره سر می‌رسه.', 'warning');
      render();
    });
    $('#day-form')?.addEventListener('submit', event => {
      event.preventDefault();
      const d = new FormData(event.target);
      const minutes = parseInt(String(d.get('minutes') || ''), 10);
      let changed = false;
      if (Number.isInteger(minutes) && minutes >= 1 && minutes <= 600) changed = C.logTime(state, minutes) || changed;
      if (d.get('goal') !== undefined && d.get('goal') !== null) changed = C.setGoal(state, String(d.get('goal'))) || changed;
      plannerMessage = changed ? 'زمان مطالعه و هدف فردا ثبت شد.' : 'دقیقهٔ مطالعه رو بین ۱ تا ۶۰۰ وارد کن.';
      save(); render();
    });
  }

  const handlers = {
    'submit-settings': () => {}, 'submit-recall': () => {}, 'submit-support': () => {},
    'submit-entry': () => {}, 'submit-practice': () => {}, 'submit-review': () => {}, 'submit-day': () => {},
    'toggle-auth': () => { authMode = authMode === 'login' ? 'signup' : 'login'; authStatus = ''; render(); },
    'forgot-password': () => { authMode = 'signup'; authStatus = ''; render(); },
    'edit-phone': () => { authStatus = ''; go('login'); },
    'code-wrong': () => { authStatus = 'کد واردشده درست نیست. در نسخهٔ واقعی، می‌تونی اصلاحش کنی یا بعد از مهلت دوباره درخواست بدی.'; render(); },
    'code-expired': () => { authStatus = 'مهلت کد تموم شده؛ کد تازه درخواست کن.'; render(); },
    'code-resend': () => { authStatus = 'حالت ارسال مجدد نمایش داده شد؛ هیچ پیامکی ارسال نشده.'; resendLeft = 60; render(); },
    start: el => { const stage = Number(el.dataset.stage); if (C.start(state, stage, el.dataset.lesson)) { save(); go('lesson'); } else if (!C.canAccessStage(state, stage)) { go('subscription'); } else { go('roadmap'); } },
    resume: () => { if (!state.session) { go('roadmap'); return; } if (state.session.step === 'practice') { plannerTab = 'practice'; plannerPinned = false; go('planner'); } else go('lesson'); },
    'open-practice': () => { plannerTab = 'practice'; plannerPinned = false; plannerMessage = ''; go('planner'); },
    'planner-tab': el => { plannerTab = el.dataset.tab; plannerPinned = true; plannerMessage = ''; reviewMessage = ''; render(); },
    'view-stage': el => { viewStage = Number(el.dataset.stage); render(); },
    'open-stage': el => { viewStage = Number(el.dataset.stage); go('roadmap'); },
    'lesson-learn': () => { if (state.session) { state.session.step = 'learn'; save(); render(); } },
    'lesson-recall': () => { if (state.session) { state.session.step = 'recall'; save(); render(); } },
    'lesson-watch': () => { if (state.session) { state.session.step = 'watch'; save(); render(); } },
    'lesson-practice': () => { if (state.session) { state.session.step = 'practice'; plannerTab = 'practice'; plannerPinned = false; plannerMessage = ''; reviewMessage = ''; save(); go('planner'); } },
    'choose-plan': el => { state.selectedPlan = el.dataset.plan; save(); go('checkout'); },
    'pay-gateway': () => { state.order = { plan: 'Pro', status: 'preview' }; save(); go('payment'); },
    'activate-free': () => { state.order = { plan: 'Free', status: 'success' }; state.plan = 'Free'; save(); go('payment'); },
    'retry-payment': () => { if (state.order && state.order.status !== 'success') { state.order.status = 'preview'; save(); go('payment'); } },
    'payment-state': el => { C.payment(state, el.dataset.status); save(); render(); },
    'after-purchase': () => { if (state.assessment?.passed && C.levelOf(state.stage) < 2 && state.plan === 'Pro') C.advance(state); viewStage = state.stage; save(); go('roadmap'); },
    'expire-access': () => { state.plan = 'Free'; save(); render(); },
    'assessment-choice': el => { assessmentChoice = el.dataset.choice; render(); },
    'assessment-submit': () => { if (!assessmentChoice) { $('#assessment-feedback').innerHTML = note('اول یه پاسخ انتخاب کن.', 'warning'); return; } C.assess(state, assessmentChoice === 'correct'); save(); go('result'); },
    advance: () => { assessmentChoice = null; if (C.advance(state)) { viewStage = state.stage; save(); go('roadmap'); } else { save(); go('subscription'); } },
    remedial: () => { assessmentChoice = null; viewStage = state.stage; go('roadmap'); },
    logout: () => { signedIn = false; passwordPending = false; destination = 'dashboard'; go('login'); },
    'request-delete': () => { privacyConfirm = true; render(); }, 'cancel-delete': () => { privacyConfirm = false; render(); },
    'confirm-delete': () => { try { localStorage.removeItem('speakflow-preview-v1'); } catch (_) {} state = C.initial(); signedIn = false; privacyConfirm = false; plannerTab = 'entry'; plannerMessage = ''; reviewMessage = ''; assessmentChoice = null; viewStage = 0; authMode = 'signup'; destination = 'dashboard'; go('login'); }
  };
  shell.addEventListener('click', event => { const el = event.target.closest('[data-action]'); if (!el) return; const handler = handlers[el.dataset.action]; if (handler) handler(el); });
  document.querySelectorAll('[data-start]').forEach(button => button.addEventListener('click', () => {
    destination = 'dashboard'; if (!signedIn) authMode = 'signup'; go(signedIn ? 'dashboard' : 'login');
  }));
  const menu = $('#main-nav'); const menuToggle = $('#menu-toggle');
  function closeMenu() { menu.classList.remove('open'); menuToggle.setAttribute('aria-expanded', 'false'); }
  menuToggle.addEventListener('click', () => { const open = menu.classList.toggle('open'); menuToggle.setAttribute('aria-expanded', String(open)); });
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); } });
  const header = $('.header');
  if (header) {
    let lastY = window.scrollY || 0;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (menu.classList.contains('open')) { header.classList.remove('is-hidden'); lastY = y; return; }
      if (y < 90) header.classList.remove('is-hidden');
      else if (y > lastY + 6) header.classList.add('is-hidden');
      else if (y < lastY - 6) header.classList.remove('is-hidden');
      lastY = y;
    }, { passive: true });
  }
  const tabs = [...document.querySelectorAll('[data-scene]')];
  function selectTab(tab) { const t = C.previewTopics[tab.dataset.scene]; if (!t) return; tabs.forEach(el => { el.setAttribute('aria-selected', String(el === tab)); el.tabIndex = el === tab ? 0 : -1; }); const panel = $('#scene-panel'); if (panel) panel.setAttribute('aria-labelledby', tab.id); if ($('#lesson-line')) $('#lesson-line').textContent = t.question; if ($('#user-line')) $('#user-line').textContent = t.wrong; if ($('#better-line')) $('#better-line').textContent = t.phrase; if ($('#tip-line')) $('#tip-line').textContent = t.tip; }
  tabs.forEach((tab, i) => { tab.addEventListener('click', () => selectTab(tab)); tab.addEventListener('keydown', e => { const next = e.key === 'ArrowLeft' ? (i + 1) % 3 : e.key === 'ArrowRight' ? (i + 2) % 3 : e.key === 'Home' ? 0 : e.key === 'End' ? 2 : null; if (next !== null) { e.preventDefault(); selectTab(tabs[next]); tabs[next].focus(); } }); });
  const sheetStack = $('.sheet-stack');
  const sheetBtns = [...document.querySelectorAll('[data-sheet-btn]')];
  let sheetTimer = null, sheetIndex = 0;
  const applySheet = id => { if (!sheetStack || sheetStack.dataset.sheet === id) return; sheetStack.dataset.sheet = id; sheetIndex = Math.max(0, sheetBtns.findIndex(b => b.dataset.sheetBtn === id)); sheetBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sheetBtn === id))); };
  const startSheetTimer = () => { if (!sheetStack || sheetBtns.length < 2) return; clearInterval(sheetTimer); sheetTimer = setInterval(() => { if (document.hidden) return; applySheet(sheetBtns[(sheetIndex + 1) % sheetBtns.length].dataset.sheetBtn); }, 4000); };
  sheetBtns.forEach(btn => btn.addEventListener('click', () => { applySheet(btn.dataset.sheetBtn); startSheetTimer(); }));
  if (sheetStack) { sheetStack.addEventListener('mouseenter', () => clearInterval(sheetTimer)); sheetStack.addEventListener('mouseleave', startSheetTimer); }
  startSheetTimer();
  window.addEventListener('hashchange', () => { closeMenu(); render(); });
  render();
})();
