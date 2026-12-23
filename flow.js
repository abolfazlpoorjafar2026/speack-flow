(function (root) {
  const levels = ['Silver', 'Gold', 'Diamond'];
  const stages = [
    { title: 'گرامر پایه', level: 0, focus: 'جملهٔ درست ساختن' },
    { title: 'اصطلاحات', level: 0, focus: 'حرف‌زدن مثل آدم‌های واقعی' },
    { title: 'لغات کاربردی در جمله', level: 1, focus: 'واژهٔ بیشتر با کاربرد روشن' },
    { title: 'فیلم و سریال', level: 1, focus: 'فهم زبان واقعی' },
    { title: 'موقعیت‌های واقعی', level: 2, focus: 'از عهدهٔ موقعیت برآمدن' },
    { title: 'بیان نظر', level: 2, focus: 'نگه‌داشتن گفت‌وگو' }
  ];
  const prices = { Free: 0, Pro: 1290000 };
  const planNames = ['Free', 'Pro'];
  const FREE_USES = 3;
  const DAY = 86400000;
  const reviewIntervals = [1, 3, 7, 30, 60];
  const reviewLabels = ['فردا', '۳ روز بعد', '۱ هفته بعد', '۱ ماه بعد', '۲ ماه بعد'];
  const categories = ['اصطلاح', 'لغت', 'گرامر', 'جمله'];

  const lessonDefs = [
    [
      { key: 'student', title: 'معرفی خودت', category: 'گرامر', context: 'می‌خوای توی یه جمع تازه خودت رو معرفی کنی.', phrase: "I'm a student.", meaning: 'من دانش‌آموزم.', question: 'Hi! What do you do?', wrong: 'I student.', tip: 'برای معرفی خودت با نقش یا شغل، فعل am/is/are لازمه: I’m a student.', explanation: 'جملهٔ انگلیسی بدون فعل کامل نیست؛ «am» به «I» می‌چسبه و می‌شه «I’m».' },
      { key: 'where', title: 'پرسیدن آدرس', category: 'گرامر', context: 'می‌خوای بدونی یه جای خاص کجاست.', phrase: 'Where is the station?', meaning: 'ایستگاه کجاست؟', question: 'Can I help you?', wrong: 'Where station?', tip: 'سؤال با Where + is شروع می‌شه و بعدش اسم مکان می‌آد.', explanation: 'ترتیب سؤال: کلمهٔ پرسشی، فعل، بعد اسم مکان.' }
    ],
    [
      { key: 'coffee', title: 'سفارش توی کافه', category: 'اصطلاح', context: 'یه قهوه می‌خوای؛ با یه درخواست مؤدبانه شروع کن.', phrase: "I'd like a coffee, please.", meaning: 'یه قهوه می‌خواستم، لطفاً.', question: 'Hi! What would you like to drink?', wrong: 'Give me coffee.', tip: '«I’d like» یه راه مؤدبانه برای بیان خواسته‌ست.', explanation: 'I’d = I would؛ برای سفارش مؤدبانه از I’d like استفاده می‌کنیم، نه Give me.' },
      { key: 'film', title: 'واکنش به یه فیلم', category: 'اصطلاح', context: 'فیلم تموم شده؛ حالا نظرت رو به دوستت بگو.', phrase: 'I really enjoyed it.', meaning: 'واقعاً ازش لذت بردم.', question: 'What did you think of the movie?', wrong: 'I enjoy it yesterday.', tip: 'برای تجربه‌ای که در گذشته داشتی از enjoyed استفاده کن.', explanation: 'چون دربارهٔ فیلمی است که دیدی، گذشتهٔ ساده می‌خواد: enjoyed.' }
    ],
    [
      { key: 'agree', title: 'موافقت با یه پیشنهاد', category: 'جمله', context: 'دوستت یه پیشنهاد می‌ده و تو باهاش موافقی.', phrase: 'That makes sense.', meaning: 'این منطقی به نظر می‌رسه.', question: 'So we meet at six?', wrong: 'That makes sense six.', tip: 'برای تأیید یه پیشنهاد یا توضیح، همین جملهٔ کوتاه کافیه.', explanation: 'makes sense یک عبارت کامله و به حرف اضافه یا ساعت بعدش نیازی نداره.' },
      { key: 'depends', title: 'گفتن «بستگی داره»', category: 'لغت', context: 'کسی ازت می‌پرسه کدوم گزینه رو می‌خوای و هنوز مطمئن نیستی.', phrase: 'It depends on the price.', meaning: 'بستگی به قیمتش داره.', question: 'Do you want the big one?', wrong: 'It depends to the price.', tip: 'فعل depend با حرف اضافهٔ on می‌آد.', explanation: 'ترکیب درست depends on است، نه depends to.' }
    ],
    [
      { key: 'seen', title: 'پیشنهاد سریال', category: 'اصطلاح', context: 'می‌خوای بپرسی دوستت یه سریال رو دیده یا نه.', phrase: 'Have you seen this show?', meaning: 'این سریال رو دیدی؟', question: 'Any plans for tonight?', wrong: 'Did you see this show yet?', tip: 'برای تجربه‌ای که زمانش مهم نیست از Have you seen استفاده کن.', explanation: 'حال کامل (Have you seen) دربارهٔ تجربه‌ست، نه زمان دقیق.' },
      { key: 'episode', title: 'تعریف از ادامهٔ سریال', category: 'لغت', context: 'دوستت می‌پرسه ارزش دیدن داره یا نه.', phrase: 'It gets better after the first episode.', meaning: 'بعد از قسمت اول بهتر می‌شه.', question: 'Is it worth watching?', wrong: 'It get better after first episode.', tip: 'برای سوم‌شخص مفرد، فعل s می‌گیره: gets.', explanation: 'فاعل It است؛ پس فعل gets می‌شه و قبل از episode هم the می‌آد.' }
    ],
    [
      { key: 'station', title: 'پیدا کردن مسیر', category: 'اصطلاح', context: 'توی یه شهر جدیدی و دنبال نزدیک‌ترین ایستگاه می‌گردی.', phrase: 'Where is the nearest station?', meaning: 'نزدیک‌ترین ایستگاه کجاست؟', question: 'Do you need any help?', wrong: 'Where station nearest?', tip: 'با Where is مکان و با nearest نزدیک‌ترین رو می‌پرسی.', explanation: 'صفت nearest قبل از اسم station می‌آد و where is اول جمله‌ست.' },
      { key: 'size', title: 'خرید در فروشگاه', category: 'جمله', context: 'یه لباس پیدا کردی ولی سایزت نیست.', phrase: 'Do you have this in a smaller size?', meaning: 'این سایز کوچیک‌ترش رو دارید؟', question: 'Can I help you?', wrong: 'You have small size this?', tip: 'برای پرسیدن موجودی، با Do you have شروع کن.', explanation: 'ترتیب درست: Do you have + this + in a smaller size.' }
    ],
    [
      { key: 'opinion', title: 'گفتن نظر', category: 'جمله', context: 'ازت می‌پرسن یه کار جدید ارزش امتحان داره یا نه.', phrase: "In my opinion, it's worth trying.", meaning: 'به نظر من، ارزش امتحان‌کردن داره.', question: 'What do you think?', wrong: 'In my opinion I think it worth try.', tip: 'بعد از worth فعل با ing می‌آد: worth trying.', explanation: 'وقتی In my opinion می‌گی دیگه I think لازم نیست؛ worth هم با ing می‌آد.' },
      { key: 'point', title: 'مخالفت مؤدبانه', category: 'اصطلاح', context: 'با نظر دوستت موافق نیستی ولی نمی‌خوای تند بگی.', phrase: 'I see your point, but I disagree.', meaning: 'حرفت رو می‌فهمم، ولی مخالفم.', question: 'Do you agree with this idea?', wrong: 'I see point but disagree.', tip: 'برای مخالفت مؤدبانه اول حق طرف رو به رسمیت بشناس، بعد نظرت رو بگو.', explanation: 'your point مالِ مخاطب رو نشون می‌ده؛ «I see your point, but...» یه الگوی مؤدبانه‌ست.' }
    ]
  ];
  const topics = {};
  lessonDefs.forEach((list, stage) => list.forEach(l => {
    topics[`${stage}:${l.key}`] = { ...l, id: `${stage}:${l.key}`, stage };
  }));
  const allLessons = Object.keys(topics);
  const totalLessons = allLessons.length;
  const previewTopics = {
    cafe: { title: 'سفارش توی کافه', context: 'یه قهوه می‌خوای؛ با یه درخواست مؤدبانه شروع کن.', phrase: "I'd like a coffee, please.", meaning: 'یه قهوه می‌خواستم، لطفاً.', question: 'Hi! What would you like to drink?', wrong: 'Give me coffee.', tip: '«I’d like» یه راه مؤدبانه برای بیان خواسته‌ست.' },
    film: { title: 'حرف‌زدن دربارهٔ فیلم', context: 'فیلم تموم شده؛ حالا نظرت رو به دوستت بگو.', phrase: 'I really enjoyed it.', meaning: 'واقعاً ازش لذت بردم.', question: 'What did you think of the movie?', wrong: 'I enjoy it yesterday.', tip: '«Enjoyed» برای تجربه‌ایه که در گذشته داشتی.' },
    travel: { title: 'پیداکردن مسیر', context: 'توی یه شهر جدیدی و دنبال نزدیک‌ترین ایستگاه می‌گردی.', phrase: 'Where is the nearest station?', meaning: 'نزدیک‌ترین ایستگاه کجاست؟', question: 'Hi! Do you need any help?', wrong: 'Where station nearest?', tip: 'با «Where is» مکان و با «nearest» نزدیک‌ترین رو می‌پرسی.' }
  };

  const lessonId = (stage, key) => `${stage}:${key}`;
  const lessonsOf = stage => allLessons.map(id => topics[id]).filter(t => t.stage === stage);
  const levelOf = stage => Math.floor(stage / 2);
  const levelName = stage => levels[levelOf(stage)];
  const stageDone = (s, stage) => lessonsOf(stage).every(t => s.completed.includes(t.id));
  const levelDone = (s, level) => stageDone(s, level * 2) && stageDone(s, level * 2 + 1);
  const canAccessStage = (s, stage) => s.plan === 'Pro' || stage === 0;
  const canUsePlanner = s => s.plan === 'Pro' || s.freeUses > 0;

  function initial() {
    return { preferences: { goal: 'daily', experience: 'some', interest: 'cafe', minutes: '10', reminder: true }, completed: [], reviewed: [], entries: [], practices: {}, minutesLog: [], goal: '', freeUses: FREE_USES, seq: 0, session: null, stage: 0, plan: 'Free', selectedPlan: 'Pro', assessment: null, order: null, orders: [], cart: [], buyer: { name: '', phone: '' }, orderSeq: 0 };
  }
  function restore(raw) {
    const s = initial();
    if (!raw || typeof raw !== 'object') return s;
    for (const key of ['goal', 'experience', 'interest', 'minutes']) {
      const allowed = { goal: ['daily', 'travel', 'work'], experience: ['some', 'new', 'practice'], interest: Object.keys(previewTopics), minutes: ['5', '10', '20'] };
      if (allowed[key].includes(raw.preferences?.[key])) s.preferences[key] = raw.preferences[key];
    }
    if (typeof raw.preferences?.reminder === 'boolean') s.preferences.reminder = raw.preferences.reminder;
    const validId = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(topics, id);
    s.completed = [...new Set((Array.isArray(raw.completed) ? raw.completed : []).filter(validId))];
    const entries = [];
    if (Array.isArray(raw.entries)) for (const e of raw.entries.slice(0, 500)) {
      if (!e || typeof e !== 'object') continue;
      const text = typeof e.text === 'string' ? e.text.trim().slice(0, 300) : '';
      if (!text || typeof e.id !== 'string' || !/^e[0-9]+$/.test(e.id)) continue;
      if (entries.some(x => x.id === e.id)) continue;
      entries.push({
        id: e.id,
        lessonId: validId(e.lessonId) ? e.lessonId : null,
        text,
        note: typeof e.note === 'string' ? e.note.trim().slice(0, 400) : '',
        category: categories.includes(e.category) ? e.category : categories[0],
        createdAt: Number.isFinite(e.createdAt) ? e.createdAt : 0,
        step: Number.isInteger(e.step) && e.step >= 0 ? Math.min(e.step, reviewIntervals.length - 1) : 0,
        dueAt: Number.isFinite(e.dueAt) ? e.dueAt : 0,
        reviewCount: Number.isInteger(e.reviewCount) && e.reviewCount >= 0 ? e.reviewCount : 0
      });
    }
    s.entries = entries;
    s.reviewed = [...new Set((Array.isArray(raw.reviewed) ? raw.reviewed : []).filter(id => entries.some(e => e.id === id)))];
    if (raw.practices && typeof raw.practices === 'object' && !Array.isArray(raw.practices)) {
      for (const id of Object.keys(raw.practices)) {
        if (validId(id) && typeof raw.practices[id] === 'string') s.practices[id] = raw.practices[id].slice(0, 1000);
      }
    }
    if (Array.isArray(raw.minutesLog)) for (const m of raw.minutesLog.slice(0, 500)) {
      if (m && Number.isInteger(m.minutes) && m.minutes >= 1 && m.minutes <= 600 && Number.isFinite(m.at)) s.minutesLog.push({ minutes: m.minutes, at: m.at });
    }
    if (typeof raw.goal === 'string') s.goal = raw.goal.slice(0, 200);
    if (Number.isInteger(raw.freeUses)) s.freeUses = Math.min(FREE_USES, Math.max(0, raw.freeUses));
    if (Number.isInteger(raw.seq) && raw.seq >= 0) s.seq = raw.seq;
    s.seq = Math.max(s.seq, ...entries.map(e => Number(e.id.slice(1)) || 0));
    if (Number.isInteger(raw.stage) && raw.stage >= 0 && raw.stage < stages.length) s.stage = raw.stage;
    if (planNames.includes(raw.plan)) s.plan = raw.plan;
    if (planNames.includes(raw.selectedPlan)) s.selectedPlan = raw.selectedPlan;
    if (validId(raw.session?.id) && ['learn', 'recall', 'watch', 'practice'].includes(raw.session.step)) s.session = { id: raw.session.id, step: raw.session.step, choice: ['correct', 'retry'].includes(raw.session.choice) ? raw.session.choice : null };
    if (raw.assessment && Number.isInteger(raw.assessment.level) && levels[raw.assessment.level] && typeof raw.assessment.passed === 'boolean' && levelDone(s, raw.assessment.level)) s.assessment = { level: raw.assessment.level, passed: raw.assessment.passed };
    const orderStatuses = ['preview', 'success', 'failed', 'pending', 'cancelled'];
    const cleanPhone = v => (typeof v === 'string' && /^09[0-9]{9}$/.test(v)) ? v : '';
    const cleanName = v => (typeof v === 'string' ? v.trim().slice(0, 80) : '');
    const cleanPayUrl = v => (typeof v === 'string' && /^https:\/\/ble\.ir\/[A-Za-z0-9_]+\?start=SF-[0-9]{1,8}$/.test(v)) ? v : '';
    const cleanOrder = o => (o && typeof o === 'object' && typeof o.id === 'string' && /^SF-[0-9]{1,8}$/.test(o.id) && planNames.includes(o.plan) && orderStatuses.includes(o.status))
      ? { id: o.id, plan: o.plan, amount: prices[o.plan] || 0, status: o.status, createdAt: Number.isFinite(o.createdAt) ? o.createdAt : 0, name: cleanName(o.name), phone: cleanPhone(o.phone), payUrl: cleanPayUrl(o.payUrl) }
      : null;
    s.cart = [...new Set((Array.isArray(raw.cart) ? raw.cart : []).filter(p => planNames.includes(p) && prices[p] > 0))];
    if (raw.buyer && typeof raw.buyer === 'object') s.buyer = { name: cleanName(raw.buyer.name), phone: cleanPhone(raw.buyer.phone) };
    if (Array.isArray(raw.orders)) for (const rawOrder of raw.orders.slice(-50)) {
      const o = cleanOrder(rawOrder);
      if (o && !s.orders.some(x => x.id === o.id)) s.orders.push(o);
    }
    if (Number.isInteger(raw.orderSeq) && raw.orderSeq >= 0) s.orderSeq = raw.orderSeq;
    s.orderSeq = Math.max(s.orderSeq, ...s.orders.map(o => (Number(o.id.slice(3)) || 0) - 1000));
    if (raw.order && planNames.includes(raw.order.plan) && orderStatuses.includes(raw.order.status)) {
      const o = cleanOrder(raw.order);
      s.order = o ? { plan: o.plan, status: o.status, id: o.id, amount: o.amount, createdAt: o.createdAt, name: o.name, phone: o.phone, payUrl: o.payUrl } : { plan: raw.order.plan, status: raw.order.status };
    }
    return s;
  }

  const stepOf = (s, id) => { const e = s.entries.find(x => x.id === id); return e ? e.step : 0; };
  const due = (s, now = Date.now()) => s.entries.filter(e => e.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt).map(e => e.id);

  function canStart(s, stage, id) {
    const t = topics[id];
    if (!t || t.stage !== stage) return false;
    if (stage > s.stage) return false;
    if (!canAccessStage(s, stage)) return false;
    return true;
  }
  function start(s, stage, id) {
    if (!canStart(s, stage, id)) return false;
    s.session = { id, step: 'learn', choice: null };
    return true;
  }
  function addEntry(s, data, now = Date.now()) {
    if (!data || typeof data.text !== 'string') return false;
    const text = data.text.trim().slice(0, 300);
    if (!text) return false;
    if (!canUsePlanner(s)) return false;
    s.seq = (Number.isInteger(s.seq) ? s.seq : 0) + 1;
    const entry = {
      id: 'e' + s.seq,
      lessonId: data.lessonId && topics[data.lessonId] ? data.lessonId : null,
      text,
      note: typeof data.note === 'string' ? data.note.trim().slice(0, 400) : '',
      category: categories.includes(data.category) ? data.category : categories[0],
      createdAt: now,
      step: 0,
      dueAt: now + reviewIntervals[0] * DAY,
      reviewCount: 0
    };
    s.entries.push(entry);
    if (s.plan !== 'Pro') s.freeUses = Math.max(0, s.freeUses - 1);
    return entry;
  }
  function finish(s, now = Date.now()) {
    if (!s.session || s.session.step !== 'practice') return false;
    const id = s.session.id;
    const t = topics[id];
    if (!t) return false;
    if (!s.completed.includes(id)) s.completed.push(id);
    if (!s.entries.some(e => e.lessonId === id)) addEntry(s, { text: t.phrase, note: t.meaning, category: t.category, lessonId: id }, now);
    s.session = null;
    if (t.stage === s.stage && t.stage % 2 === 0 && stageDone(s, t.stage) && canAccessStage(s, t.stage + 1)) s.stage = t.stage + 1;
    return true;
  }
  function review(s, id, correct, now = Date.now()) {
    const e = s.entries.find(x => x.id === id);
    if (!e) return false;
    if (!correct) { e.dueAt = now + 600000; return true; }
    if (!canUsePlanner(s)) return false;
    e.step = Math.min(e.step + 1, reviewIntervals.length - 1);
    e.dueAt = now + reviewIntervals[e.step] * DAY;
    e.reviewCount += 1;
    if (!s.reviewed.includes(id)) s.reviewed.push(id);
    if (s.plan !== 'Pro') s.freeUses = Math.max(0, s.freeUses - 1);
    return true;
  }
  function savePractice(s, id, text) {
    if (!topics[id] || typeof text !== 'string') return false;
    s.practices[id] = text.trim().slice(0, 1000);
    return true;
  }
  function logTime(s, minutes, now = Date.now()) {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) return false;
    s.minutesLog.push({ minutes, at: now });
    return true;
  }
  const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const todayMinutes = (s, now = Date.now()) => { const k = dayKey(now); return s.minutesLog.filter(m => dayKey(m.at) === k).reduce((a, m) => a + m.minutes, 0); };
  function setGoal(s, text) {
    if (typeof text !== 'string') return false;
    s.goal = text.trim().slice(0, 200);
    return true;
  }
  function assess(s, correct) {
    const level = levelOf(s.stage);
    if (!levelDone(s, level)) return false;
    s.assessment = { level, passed: correct };
    return true;
  }
  function advance(s) {
    const level = levelOf(s.stage);
    if (!s.assessment || !s.assessment.passed || s.assessment.level !== level || level === 2 || s.plan !== 'Pro') return false;
    s.stage = (level + 1) * 2; s.assessment = null; s.session = null;
    return true;
  }
  function payment(s, status) {
    if (!s.order || !['success', 'failed', 'pending', 'cancelled'].includes(status)) return false;
    if (s.order.status === 'success') return status === 'success';
    s.order.status = status;
    const saved = Array.isArray(s.orders) ? s.orders.find(o => o.id && s.order.id && o.id === s.order.id) : null;
    if (saved) saved.status = status;
    if (status === 'success') s.plan = s.order.plan === 'Pro' ? 'Pro' : 'Free';
    return true;
  }
  const activityXP = s => s.completed.length * 30 + s.reviewed.length * 10;
  const milestones = s => [s.completed.length > 0, s.reviewed.length > 0, stageDone(s, 0) && stageDone(s, 1)];

  const api = { levels, stages, prices, planNames, categories, FREE_USES, reviewIntervals, reviewLabels, previewTopics, topics, allLessons, totalLessons, initial, restore, lessonId, lessonsOf, levelOf, levelName, stageDone, levelDone, canAccessStage, canUsePlanner, stepOf, due, canStart, start, addEntry, finish, review, savePractice, logTime, todayMinutes, setGoal, assess, advance, payment, activityXP, milestones };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SFCore = api;
})(typeof globalThis === 'undefined' ? this : globalThis);
