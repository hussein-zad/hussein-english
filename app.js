/* مدرّس الإنجليزي — web build. Static, no build step, content in /content. */
'use strict';

var C = { stages: [], units: {}, lessons: {}, psych: [], placement: null };
var S = { lang: 'ar', p: null, route: '', stack: [] };
var STORE_KEY = 'mudarris-english-v1';

/* ---------- tiny helpers ---------- */
function el(tag, props) {
  var n = document.createElement(tag);
  if (props) for (var k in props) {
    if (k === 'class') n.className = props[k];
    else if (k === 'text') n.textContent = props[k];
    else if (k === 'html') n.innerHTML = props[k];
    else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), props[k]);
    else if (props[k] !== null && props[k] !== undefined) n.setAttribute(k, props[k]);
  }
  for (var i = 2; i < arguments.length; i++) {
    var kid = arguments[i];
    if (kid === null || kid === undefined) continue;
    if (Array.isArray(kid)) kid.forEach(function (x) { if (x) n.appendChild(x); });
    else if (typeof kid === 'string') n.appendChild(document.createTextNode(kid));
    else n.appendChild(kid);
  }
  return n;
}
function isEn(s){ return /[A-Za-z]/.test(s||'') && !/[\u0600-\u06FF]/.test(s||''); }
function enBlock(tag, cls, text){ return el(tag, {class: (cls?cls+' ':'')+'en', text: text}); }
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
function $(id) { return document.getElementById(id); }
function L(loc) { if (!loc) return ''; return S.lang === 'ar' ? (loc.ar || loc.en || '') : (loc.en || loc.ar || ''); }
function t(ar, en) { return S.lang === 'ar' ? ar : en; }
function toast(msg) {
  var d = el('div', { class: 'toast', text: msg });
  document.body.appendChild(d);
  setTimeout(function () { d.remove(); }, 1900);
}
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function today() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function isoWeek(d) {
  var dt = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  var day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  var y0 = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  var wk = Math.ceil(((dt - y0) / 86400000 + 1) / 7);
  return dt.getUTCFullYear() + '-W' + pad2(wk);
}
function prevWeek() { var d = new Date(); d.setDate(d.getDate() - 7); return isoWeek(d); }
function words(s) { var x = (s || '').trim(); return x ? x.split(/\s+/).length : 0; }
function norm(s) { return (s || '').toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim(); }

/* ---------- storage ---------- */
function blank() {
  return { lang: 'ar', placement: null, level: 'A2', lessons: {}, srs: {}, mistakes: [], minutes: {},
           streak: { last: '', n: 0, best: 0 }, badges: [], tests: [], planMin: 75 };
}
function loadStore() {
  try {
    var raw = localStorage.getItem(STORE_KEY);
    S.p = raw ? Object.assign(blank(), JSON.parse(raw)) : blank();
  } catch (e) { S.p = blank(); }
  S.lang = S.p.lang || 'ar';
}
function save() { try { S.p.lang = S.lang; localStorage.setItem(STORE_KEY, JSON.stringify(S.p)); } catch (e) {} }
function lessonState(id) { return S.p.lessons[id] || (S.p.lessons[id] = { parts: {}, quiz: -1, done: false }); }
function lessonDone(id) { var l = S.p.lessons[id]; return !!(l && l.done); }
function partsDone(id) { var l = S.p.lessons[id]; return l && l.parts ? Object.keys(l.parts).length : 0; }
function markPart(id, i) { var l = lessonState(id); l.parts[i] = 1; l.last = Date.now(); save(); }
function lessonsDone() { return Object.keys(S.p.lessons).filter(function (k) { return S.p.lessons[k].done; }).length; }
function lessonsDoneIn(code) {
  var st = stage(code), n = 0;
  st.unitList.forEach(function (u) { u.lessons.forEach(function (l) { if (lessonDone(l.id)) n++; }); });
  return n;
}
function addMinutes(m) { if (m <= 0) return; var d = today(); S.p.minutes[d] = (S.p.minutes[d] || 0) + m; save(); }
function minutesTotal() { var t0 = 0; for (var k in S.p.minutes) t0 += S.p.minutes[k]; return t0; }
function minutesWeek(wk) {
  var t0 = 0;
  for (var k in S.p.minutes) { if (isoWeek(new Date(k + 'T12:00:00')) === wk) t0 += S.p.minutes[k]; }
  return t0;
}
function touchStreak() {
  var t0 = today(), s = S.p.streak;
  if (s.last === t0) return;
  var y = new Date(); y.setDate(y.getDate() - 1);
  var ys = y.getFullYear() + '-' + pad2(y.getMonth() + 1) + '-' + pad2(y.getDate());
  s.n = (s.last === ys) ? (s.n || 0) + 1 : 1;
  s.last = t0; s.best = Math.max(s.best || 0, s.n); save();
}
function streak() { return S.p.streak.last === today() ? (S.p.streak.n || 0) : 0; }
function badge(id) { if (S.p.badges.indexOf(id) < 0) { S.p.badges.push(id); save(); } }
function hasBadge(id) { return S.p.badges.indexOf(id) >= 0; }
function addTest(kind, score, total) {
  S.p.tests.push({ kind: kind, score: score, total: total, pct: total ? Math.round(score * 100 / total) : 0, ts: Date.now() });
  save();
}

/* ---------- scoring (same maths as the APK) ---------- */
function weighted(l, g, v, r, w, sp) { return Math.floor(((l + g + v + r) * 20 + (w + sp) * 10) / 100); }
function levelOf(overall) { return overall >= 88 ? 'C1' : overall >= 75 ? 'B2' : overall >= 60 ? 'B1' : overall >= 35 ? 'A2' : 'A1'; }
function placedLevel(raw) { return raw === 'A1' ? 'A2' : raw; }
function srsNext(rep, ef, iv, q) {
  if (q < 3) return { rep: 0, iv: 0, ef: ef, lapse: true };
  var nrep = rep + 1, niv = nrep === 1 ? 1 : nrep === 2 ? 3 : Math.max(1, Math.round(iv * ef));
  var nef = Math.max(1.3, ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return { rep: nrep, iv: niv, ef: nef, lapse: false };
}
function card(id) { return S.p.srs[id]; }
function putCard(id, kind, front, back, lesson) {
  if (!S.p.srs[id]) S.p.srs[id] = { kind: kind, front: front, back: back, lesson: lesson, ef: 2.5, iv: 0, rep: 0, lapses: 0, due: Date.now() };
  save();
}
function gradeCard(id, q) {
  var c = S.p.srs[id]; if (!c) return;
  var st = srsNext(c.rep || 0, c.ef || 2.5, c.iv || 0, q);
  if (st.lapse) { c.lapses = (c.lapses || 0) + 1; c.rep = 0; c.iv = 0; c.due = Date.now() + 600000; }
  else { c.rep = st.rep; c.iv = st.iv; c.ef = st.ef; c.due = Date.now() + st.iv * 86400000; }
  save();
}
function cardsLearned() { return Object.keys(S.p.srs).filter(function (k) { return (S.p.srs[k].rep || 0) >= 1; }).length; }
function dueIds(limit) {
  var now = Date.now();
  var ids = Object.keys(S.p.srs).filter(function (k) { return (S.p.srs[k].due || 0) <= now; });
  ids.sort(function (a, b) { return (S.p.srs[a].due || 0) - (S.p.srs[b].due || 0); });
  return limit ? ids.slice(0, limit) : ids;
}
function addMistake(m) { m.ts = Date.now(); S.p.mistakes.push(m); if (S.p.mistakes.length > 300) S.p.mistakes.shift(); save(); }

/* ---------- teacher voice ---------- */
var T = {
  name: function () { return t('الأستاذ يوسف', 'Mr. Youssef'); },
  short: function () { return t('أ. يوسف', 'Mr. Youssef'); },
  role: function () { return t('مدرّس إنجليزي — A2 إلى C2', 'English teacher — A2 to C2'); },
  hello: function (n) {
    return n >= 2 ? t('أهلاً يا حسين. ' + n + ' يوم ورا بعض، شغل ثابت. نبدأ؟', 'Welcome back. ' + n + ' days in a row — steady work. Shall we start?')
                  : t('أهلاً يا حسين. أنا الأستاذ يوسف. خد وقتك، وإحنا بنتعلم خطوة خطوة.', 'Hello. I am Mr. Youssef. Take your time — we learn step by step.');
  },
  praise: function (pct) {
    if (pct >= 90) return t('ممتاز. إجاباتك دقيقة، وده معناه إنك فهمت القاعدة مش حافظها.', 'Excellent. Your answers are precise, which means you understood the rule.');
    if (pct >= 75) return t('كويس جداً. عدّيت، ولسه فيه تفصيلة صغيرة نثبتها.', 'Good. You passed, and one small detail is left to fix.');
    if (pct >= 50) return t('قربت. الأساس موجود، محتاج نراجع نقطة واحدة قبل ما نكمل.', 'Close. The base is there — one point to review.');
    return t('مش مشكلة. الدرس ده لسه جديد عليك، وهنرجع نراجعه مع بعض.', 'No problem. This is still new — we will review it together.');
  },
  correct: function (wrong, right, why) {
    var s = t('قربت. «' + wrong + '» مش مظبوطة. الصح: «' + right + '».', 'Close. "' + wrong + '" is not right. Correct: "' + right + '".');
    if (why) s += ' ' + t('ليه؟ ', 'Why? ') + why;
    return s + ' ' + t('قول الجملة تاني بصوت عالي.', 'Say the sentence again out loud.');
  },
  ask: function () { return t('في حاجة مش واضحة؟ اكتبلي في الشات وهعملك تدريب محادثة مباشر على الجزء ده.', 'Something unclear? Message me in chat and I will run a live conversation drill on this part.'); }
};

/* ---------- speech ---------- */
var Voice = { ready: false, arOk: false, enOk: false };
function initSpeech() {
  if (!('speechSynthesis' in window)) { Voice.ready = false; return; }
  function pick() {
    var vs = window.speechSynthesis.getVoices() || [];
    if (!vs.length) return;
    Voice.ready = true;
    Voice.enOk = vs.some(function (v) { return /^en/i.test(v.lang); });
    Voice.arOk = vs.some(function (v) { return /^ar/i.test(v.lang); });
    Voice.voices = vs;
    if (S.route) render();
  }
  pick();
  window.speechSynthesis.onvoiceschanged = pick;
  setTimeout(pick, 600);
}
function speak(text, lang, rate) {
  if (!('speechSynthesis' in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = lang || 'en-US';
    u.rate = rate || 0.95;
    var vs = window.speechSynthesis.getVoices() || [];
    var want = (lang || 'en-US').slice(0, 2).toLowerCase();
    var v = vs.filter(function (x) { return x.lang.toLowerCase().indexOf(want) === 0; })[0];
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}
function speakEn(x, rate) { speak(x, 'en-US', rate); }
function speakAr(x) { if (Voice.arOk) speak(x, 'ar-EG', 0.92); }
function speakBtn(text, lang, label) {
  var b = el('button', { class: 'speak', type: 'button', 'aria-label': label || 'listen', text: '🔊' });
  b.addEventListener('click', function () { lang === 'ar' ? speakAr(text) : speakEn(text); });
  return b;
}

/* ---------- content ---------- */
function fetchJSON(url) {
  return fetch(url, { cache: 'force-cache' }).then(function (r) {
    if (!r.ok) throw new Error('fetch ' + url + ' ' + r.status);
    return r.json();
  });
}
function loadContent() {
  return fetchJSON('content/index.json').then(function (idx) {
    var jobs = idx.units.map(function (f) { return fetchJSON('content/units/' + f); });
    return Promise.all(jobs);
  }).then(function (units) {
    units.forEach(function (u) {
      var unit = u.unit;
      C.units[unit.id] = unit;
      unit.lessons.forEach(function (l) {
        l.stage = u.stage; l.unit = unit.id;
        l.conv = l.conversation || { scene: {}, turns: [] };
        C.lessons[l.id] = l;
      });
    });
    return Promise.all([fetchJSON('content/stages.json'), fetchJSON('content/psych.json'), fetchJSON('content/placement.json')]);
  }).then(function (res) {
    res[0].stages.forEach(function (s) {
      s.unitList = (s.units || []).map(function (id) { return C.units[id]; }).filter(Boolean);
      C.stages.push(s);
    });
    C.psych = res[1].fields;
    C.placement = res[2];
  });
}
function stage(code) { for (var i = 0; i < C.stages.length; i++) if (C.stages[i].code === code) return C.stages[i]; return C.stages[0]; }
function stageIndex(code) { for (var i = 0; i < C.stages.length; i++) if (C.stages[i].code === code) return i; return 0; }
function unlocked(code) {
  if (code === 'A2') return true;
  var i = stageIndex(code);
  if (i <= 0) return true;
  var prev = C.stages[i - 1].code;
  if (exitScore(prev) >= 75) return true;
  var pl = S.p.placement ? S.p.placement.level : 'A2';
  return rank(pl) >= rank(code);
}
function rank(c) { return { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 }[c] || 2; }
function exitScore(code) { var e = (S.p.exits || {})[code]; return e === undefined ? -1 : e; }
function nextStage(code) { var i = stageIndex(code); return i + 1 < C.stages.length ? C.stages[i + 1].code : null; }
function fullLessons(code) { var n = 0; stage(code).unitList.forEach(function (u) { u.lessons.forEach(function (l) { if (l.status !== 'outline') n++; }); }); return n; }
function mastery(skill) {
  var sum = 0, n = 0;
  C.stages.forEach(function (s) {
    if (!unlocked(s.code)) return;
    s.unitList.forEach(function (u) {
      u.lessons.forEach(function (l) {
        if (l.status === 'outline' || !(l.skills || []).includes(skill)) return;
        n++;
        var st = S.p.lessons[l.id];
        var parts = st && st.parts ? Object.keys(st.parts).length : 0;
        var quiz = st && st.quiz >= 0 ? st.quiz : 0;
        sum += Math.round(parts * 6 + quiz * 0.4);
      });
    });
  });
  return n ? Math.min(100, Math.round(sum / n)) : 0;
}
function skillName(k) {
  return { listening: t('استماع', 'Listening'), speaking: t('محادثة', 'Speaking'), reading: t('قراءة', 'Reading'),
           writing: t('كتابة', 'Writing'), grammar: t('قواعد', 'Grammar'), vocabulary: t('كلمات', 'Vocabulary') }[k] || k;
}

/* ---------- writing check (same rules as the app) ---------- */
function checkWriting(text, w) {
  var s = (text || '').trim(), r = { words: words(s), lines: [] }, checks = 0, passed = 0;
  checks++; if (r.words >= (w.min_words || 40)) passed++;
  else r.lines.push(t('الطول: كتبت ' + r.words + ' كلمة، والمطلوب ' + (w.min_words || 40) + ' على الأقل.', 'Length: ' + r.words + ' words, at least ' + (w.min_words || 40) + ' expected.'));
  if (s) {
    checks++; if (/^[A-Z]/.test(s)) passed++; else r.lines.push(t('ابدأ أول جملة بحرف كبير.', 'Start the first sentence with a capital letter.'));
    checks++; if (/[.!?]$/.test(s)) passed++; else r.lines.push(t('اقفل آخر جملة بنقطة أو علامة استفهام.', 'End the last sentence with . ! or ?'));
    checks++; if (!/\bi\b/.test(s)) passed++; else r.lines.push(t('«i» لوحدها لازم تكون «I».', 'The pronoun "i" must be "I".'));
    checks++; if (!/  /.test(s)) passed++; else r.lines.push(t('في مسافة زيادة بين كلمتين.', 'There is a double space.'));
  }
  var low = ' ' + s.toLowerCase() + ' ', missing = (w.keywords || []).filter(function (k) { return low.indexOf(k.toLowerCase()) < 0; });
  if ((w.keywords || []).length) {
    checks++; if (!missing.length) passed++;
    else r.lines.push(t('ناقصك تستخدم: ' + missing.join('، ') + '.', 'Missing required language: ' + missing.join(', ') + '.'));
  }
  r.score = checks ? Math.round(passed * 100 / checks) : 0;
  if (!r.lines.length) r.lines.push(t('الشكل سليم: الطول مظبوط والكلمات المطلوبة موجودة. راجع المعنى بنفسك مرة كمان.', 'Form is good: length and required words are there. Read it once more for meaning.'));
  return r;
}

/* ---------- router ---------- */
var V = {};            /* transient view state (placement answers, quiz selections) */
var PART_NAMES = [
  ['الشرح', 'Explanation'], ['الكلمات', 'Words'], ['النطق', 'Pronunciation'], ['أمثلة', 'Examples'],
  ['القواعد', 'Grammar'], ['قراءة', 'Reading'], ['استماع', 'Listening'], ['محادثة', 'Conversation'],
  ['كتابة', 'Writing'], ['اختبار', 'Quiz']
];
function go(route) { location.hash = route; }
function render() {
  var raw = location.hash.replace(/^#\/?/, '');
  var seg = raw ? raw.split('/') : [];
  var view = clear($('view'));
  $('back').hidden = seg.length === 0;
  document.documentElement.lang = S.lang;
  document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  $('lang').textContent = S.lang === 'ar' ? 'EN' : 'ع';
  $('foot').textContent = t('التقدم محفوظ على الجهاز والمتصفح ده بس. لو مسحت بيانات المتصفح أو فتحت من جهاز تاني، التقدم مش هيكون موجود.',
    'Progress is saved on this device and browser only. Clearing browser data or opening on another device starts fresh.');
  if (!C.stages.length) { view.appendChild(el('p', { class: 'small', text: t('جاري التحميل…', 'Loading…') })); return; }
  try {
    if (!seg.length) viewHome(view);
    else if (seg[0] === 'stages') viewStages(view);
    else if (seg[0] === 'stage') viewStage(view, seg[1]);
    else if (seg[0] === 'lesson') viewLesson(view, seg[1], parseInt(seg[2] || '0', 10));
    else if (seg[0] === 'review') viewReview(view);
    else if (seg[0] === 'psych') seg[1] ? viewPsychField(view, seg[1]) : viewPsych(view);
    else if (seg[0] === 'tests') viewTests(view);
    else if (seg[0] === 'placement') viewPlacement(view, seg[1] || '0');
    else if (seg[0] === 'exit') viewTestRun(view, 'exit', seg[1]);
    else if (seg[0] === 'test') viewTestRun(view, seg[1], null);
    else if (seg[0] === 'plan') viewPlan(view);
    else if (seg[0] === 'badges') viewBadges(view);
    else if (seg[0] === 'settings') viewSettings(view);
    else viewHome(view);
  } catch (e) {
    view.appendChild(el('div', { class: 'card' }, el('p', { text: t('حصل خطأ في العرض.', 'Something went wrong rendering this screen.') }),
      el('p', { class: 'small', text: String(e && e.message || e) }),
      el('button', { class: 'btn', text: t('الرئيسية', 'Home'), onclick: function () { go(''); } })));
  }
  window.scrollTo(0, 0);
}

/* ---------- shared blocks ---------- */
function teacherCard() {
  var c = el('div', { class: 'card gold' });
  var r = el('div', { class: 'row' },
    el('div', { class: 'avatar', text: t('أ.ي', 'MY') }),
    el('div', { class: 'grow' }, el('div', { style: 'font-weight:700;color:var(--teal)', text: T.name() }),
      el('div', { class: 'small', text: T.role() })),
    streak() > 0 ? el('span', { class: 'pill', text: '🔥 ' + streak() + t(' يوم', 'd') }) : null);
  c.appendChild(r);
  c.appendChild(el('p', { style: 'margin:10px 0 0', text: T.hello(streak()) }));
  return c;
}
function askBox() {
  return el('div', { class: 'ask' }, el('b', { text: t('اسأل المدرس', 'Ask the teacher') }),
    el('div', { text: T.ask() }));
}
function bar(pct, gold) {
  var b = el('div', { class: 'bar' }, el('i', { class: gold ? 'gold' : '', style: 'width:' + Math.max(0, Math.min(100, pct)) + '%' }));
  return b;
}
function stat(v, label) { return el('div', {}, el('b', { text: String(v) }), el('span', { text: label })); }
function navBtn(label, route) {
  return el('button', { class: 'navbtn', text: label, onclick: function () { go(route); } });
}
function requirement() {
  var st = S.p.level || 'A2', done = lessonsDoneIn(st), need = fullLessons(st), ex = exitScore(st), nx = nextStage(st);
  var out = t('علشان تطلع لـ ' + (nx || '—') + ':', 'To move up to ' + (nx || '—') + ':') + '\n';
  out += '• ' + t('كمّل دروس ' + st + ': ', 'finish ' + st + ' lessons: ') + done + ' / ' + need + '\n';
  out += '• ' + t('اختبار الخروج 75٪ أو أكتر', 'exit test at 75% or more') + (ex >= 0 ? t(' (آخر نتيجة ' + ex + '٪)', ' (last ' + ex + '%)') : '');
  var due = dueIds().length;
  if (due) out += '\n• ' + t('راجع ' + due + ' كارت مستحق', 'review ' + due + ' due cards');
  return out;
}

/* ---------- home ---------- */
function viewHome(view) {
  $('title').textContent = t('الرئيسية', 'Home');
  view.appendChild(teacherCard());

  if (!S.p.placement) {
    var pl = el('div', { class: 'card tint' },
      el('h2', { style: 'color:#fff', text: t('أول خطوة: اختبار تحديد المستوى', 'First step: placement test') }),
      el('p', { class: 'sub', text: t('اختبار حقيقي على ٦ مهارات، بيقولك مستواك بالظبط ويأكد أو يصحح A2.', 'A real test of six skills that places your level and confirms or corrects A2.') }));
    pl.appendChild(el('button', { class: 'btn gold', text: t('ابدأ الاختبار', 'Start the test'), onclick: function () { V.pl = null; go('placement/0'); } }));
    view.appendChild(pl);
  }

  var st = stage(S.p.level || 'A2'), done = lessonsDoneIn(st.code), need = Math.max(1, fullLessons(st.code));
  var lv = el('div', { class: 'card' });
  var r = el('div', { class: 'row' },
    el('div', { class: 'grow' }, el('div', { class: 'small', text: t('مستواك الحالي', 'Your level') }),
      el('div', { class: 'lvl', text: st.code })),
    el('div', { style: 'text-align:end' }, el('div', { class: 'small', text: t('تقدم المرحلة', 'Stage progress') }),
      el('div', { style: 'font-weight:700', text: done + ' / ' + fullLessons(st.code) + t(' درس', ' lessons') })));
  lv.appendChild(r);
  lv.appendChild(bar(done * 100 / need));
  lv.appendChild(el('div', { class: 'note', style: 'margin:10px 0 0;white-space:pre-line', text: requirement() }));
  view.appendChild(lv);

  var stats = el('div', { class: 'card' },
    el('div', { class: 'stats' }, stat(cardsLearned(), t('كلمة اتعلمتها', 'words learned')),
      stat((minutesTotal() / 60).toFixed(1), t('ساعة دراسة', 'hours')), stat(lessonsDone(), t('درس مكتمل', 'lessons'))),
    el('div', { class: 'hr' }),
    el('div', { class: 'stats' }, stat(dueIds().length, t('مراجعة مستحقة', 'due reviews')),
      stat(S.p.tests.length, t('اختبار', 'tests')), stat(S.p.streak.best || 0, t('أطول سلسلة', 'best streak'))));
  view.appendChild(stats);

  var ms = el('div', { class: 'card' }, el('h2', { text: t('إتقان المهارات', 'Skill mastery') }));
  ['listening', 'speaking', 'reading', 'writing', 'grammar', 'vocabulary'].forEach(function (k) {
    var m = mastery(k);
    ms.appendChild(el('div', { class: 'row', style: 'margin:6px 0' },
      el('div', { style: 'width:78px;font-size:13px', text: skillName(k) }),
      el('div', { class: 'grow' }, bar(m, m < 50)),
      el('div', { class: 'small', style: 'width:38px;text-align:end', text: m + '%' })));
  });
  view.appendChild(ms);

  var wk = isoWeek(new Date()), tw = minutesWeek(wk), lw = minutesWeek(prevWeek());
  var week = el('div', { class: 'card' }, el('h2', { text: t('النهارده والأسبوع', 'Today and this week') }),
    el('p', { text: t('النهارده: ', 'Today: ') + (S.p.minutes[today()] || 0) + t(' دقيقة', ' min') }),
    el('p', { text: t('الأسبوع ده: ', 'This week: ') + tw + t(' دقيقة', ' min') }),
    el('p', { class: 'small', text: lw === 0 ? t('مفيش مقارنة لسه — ده أول أسبوع.', 'No comparison yet — first week.')
      : (tw >= lw ? t('أكتر من الأسبوع اللي فات بـ ' + (tw - lw) + ' دقيقة', 'More than last week by ' + (tw - lw) + ' min')
                  : t('أقل من الأسبوع اللي فات بـ ' + (lw - tw) + ' دقيقة', 'Less than last week by ' + (lw - tw) + ' min')) }));
  view.appendChild(week);

  var plan = el('div', { class: 'card' }, el('h2', { text: t('خطة النهارده', 'Today\'s plan') }),
    el('div', { style: 'white-space:pre-line', text: dailyPlanText() }));
  var pr = el('div', { class: 'row' });
  pr.appendChild(el('button', { class: 'btn grow', text: t('كمّل الدرس', 'Continue lesson'), onclick: nextLesson }));
  pr.appendChild(el('button', { class: 'btn ghost grow', text: t('راجع', 'Review'), onclick: function () { go('review'); } }));
  plan.appendChild(pr);
  view.appendChild(plan);

  var nav = el('div', { class: 'card' }, el('h2', { text: t('الأقسام', 'Sections') }));
  [['المنهج والمراحل', 'Curriculum', 'stages'], ['المراجعة (SRS)', 'Review (SRS)', 'review'],
   ['إنجليزي علم النفس', 'Psychology English', 'psych'], ['الاختبارات', 'Tests', 'tests'],
   ['خطتي', 'My plan', 'plan'], ['الإنجازات', 'Achievements', 'badges'], ['الإعدادات', 'Settings', 'settings']
  ].forEach(function (x) { nav.appendChild(navBtn(t(x[0], x[1]), x[2])); });
  view.appendChild(nav);
}
function dailyPlanText() {
  var total = S.p.planMin || 75, review = Math.round(total * 0.25), lesson = Math.round(total * 0.55), test = total - review - lesson;
  var s = t('وقتك النهارده: ' + total + ' دقيقة', 'Your time today: ' + total + ' min') + '\n';
  s += '• ' + review + t(' دقيقة مراجعة (' + dueIds().length + ' كارت مستحق)', ' min review (' + dueIds().length + ' due cards)') + '\n';
  s += '• ' + lesson + t(' دقيقة درس جديد أو جزء من درس', ' min new lesson or a lesson part') + '\n';
  s += '• ' + test + t(' دقيقة اختبار قصير أو كتابة', ' min short quiz or writing');
  if (!S.p.placement) s += '\n' + t('ابدأ بتحديد المستوى الأول (٦ أقسام).', 'Start with the placement test (6 sections).');
  return s;
}
function nextLesson() {
  for (var i = 0; i < C.stages.length; i++) {
    var s = C.stages[i];
    if (!unlocked(s.code)) continue;
    for (var j = 0; j < s.unitList.length; j++) {
      var ls = s.unitList[j].lessons;
      for (var k = 0; k < ls.length; k++) {
        if (ls[k].status === 'outline') continue;
        if (!lessonDone(ls[k].id)) { go('lesson/' + ls[k].id + '/0'); return; }
      }
    }
  }
  toast(t('خلصت كل الدروس المكتوبة — وقت المراجعة', 'All written lessons done — review time'));
  go('review');
}

/* ---------- stages ---------- */
function viewStages(view) {
  $('title').textContent = t('المنهج', 'Curriculum');
  view.appendChild(el('p', { class: 'small', text: t('ست مراحل. كل مرحلة بتفتح بعد ما تعدّي اختبار خروج المرحلة اللي قبلها.', 'Six stages. Each unlocks after you pass the previous stage exit test.') }));
  C.stages.forEach(function (s) {
    var open = unlocked(s.code), done = lessonsDoneIn(s.code), full = fullLessons(s.code);
    var c = el('div', { class: 'card' + (open ? '' : ' locked') });
    c.appendChild(el('div', { class: 'row' },
      el('div', { class: 'grow' }, el('div', { class: 'lvl', text: s.code }), el('div', { style: 'font-weight:700', text: L(s.title) })),
      el('span', { class: 'pill' + (open ? '' : ' mut'), text: !open ? t('مقفولة', 'Locked') : (s.status === 'full' ? t('مكتملة المحتوى', 'Complete') : t('بتكبر', 'Growing')) })));
    c.appendChild(el('p', { class: 'small', text: L(s.intro) }));
    c.appendChild(bar(done * 100 / Math.max(1, full)));
    c.appendChild(el('div', { class: 'small', text: t('خلصت ' + done + ' / ' + full + ' درس', 'Done ' + done + ' / ' + full) }));
    if (open) c.appendChild(el('button', { class: 'btn', text: t('افتح المرحلة', 'Open stage'), onclick: function () { go('stage/' + s.code); } }));
    else c.appendChild(el('p', { class: 'small', text: t('علشان تفتحها: عدّي اختبار خروج المرحلة اللي قبلها.', 'To unlock: pass the previous stage exit test.') }));
    view.appendChild(c);
  });
}
function viewStage(view, code) {
  var s = stage(code);
  $('title').textContent = code + ' — ' + L(s.title);
  view.appendChild(el('p', { text: L(s.intro) }));
  s.unitList.forEach(function (u) {
    var c = el('div', { class: 'card' }, el('h2', { text: L(u.title) }), el('p', { class: 'small', text: L(u.goal) }));
    u.lessons.forEach(function (l) {
      var done = lessonDone(l.id), full = l.status !== 'outline';
      var row = el('button', { class: 'opt', style: 'display:flex;gap:10px;align-items:center' },
        el('span', { text: done ? '✓' : (full ? '○' : '·'), style: 'color:' + (done ? 'var(--ok)' : 'var(--muted)') }),
        el('span', { class: 'grow' }, el('span', { text: L(l.title) }),
          el('span', { class: 'small', style: 'display:block', text: full ? t('١٠ أجزاء', '10 parts') + (done ? t(' · مكتمل', ' · done') : '') : t('مخطط — الدرس لسه بيتكتب', 'Outline — still being written') })));
      row.addEventListener('click', function () { go('lesson/' + l.id + '/0'); });
      c.appendChild(row);
    });
    view.appendChild(c);
  });
  if (fullLessons(code)) {
    var ex = el('div', { class: 'card' }, el('h2', { text: t('اختبار خروج ' + code, code + ' exit test') }),
      el('p', { class: 'small', text: exitScore(code) < 0 ? t('لسه ماعدّتوش. النجاح 75٪ ويفتح المرحلة اللي بعدها.', 'Not taken yet. 75% passes and unlocks the next stage.')
        : t('آخر نتيجة: ' + exitScore(code) + '٪', 'Last score: ' + exitScore(code) + '%') }));
    ex.appendChild(el('button', { class: 'btn', text: t('ابدأ اختبار الخروج', 'Start exit test'), onclick: function () { go('exit/' + code); } }));
    view.appendChild(ex);
  }
}

/* ---------- lesson ---------- */
function viewLesson(view, id, part) {
  var l = C.lessons[id];
  if (!l) { view.appendChild(el('p', { text: t('الدرس مش موجود', 'Lesson not found') })); return; }
  $('title').textContent = L(l.title) + ' · ' + t(PART_NAMES[part][0], PART_NAMES[part][1]);
  if (l.status === 'outline') { viewOutline(view, l); return; }
  if (V.lessonId !== id) { V.lessonId = id; V.quiz = { sel: {} }; V.conv = { turn: 0, log: [] }; }

  var steps = el('div', { class: 'steps' });
  for (var i = 0; i < 10; i++) steps.appendChild(el('i', { class: i <= part ? 'on' : '' }));
  view.appendChild(el('div', { class: 'row' }, el('span', { class: 'small', text: t('الجزء ' + (part + 1) + ' من ١٠', 'Part ' + (part + 1) + ' of 10') })));
  view.appendChild(steps);

  var body;
  if (part === 0) body = partExplain(l);
  else if (part === 1) body = partWords(l);
  else if (part === 2) body = partPron(l);
  else if (part === 3) body = partExamples(l);
  else if (part === 4) body = partGrammar(l);
  else if (part === 5) body = partReading(l);
  else if (part === 6) body = partListening(l);
  else if (part === 7) body = partConv(l);
  else if (part === 8) body = partWriting(l);
  else body = partQuiz(l);
  view.appendChild(body);

  var nav = el('div', { class: 'row' });
  if (part > 0) nav.appendChild(el('button', { class: 'btn ghost grow', text: t('السابق', 'Back'), onclick: function () { go('lesson/' + id + '/' + (part - 1)); } }));
  if (part < 9) nav.appendChild(el('button', { class: 'btn grow', text: t('التالي: ' + PART_NAMES[part + 1][0], 'Next: ' + PART_NAMES[part + 1][1]), onclick: function () {
    markPart(id, part); touchStreak(); go('lesson/' + id + '/' + (part + 1));
  } }));
  view.appendChild(nav);
  view.appendChild(askBox());
}
function viewOutline(view, l) {
  var c = el('div', { class: 'card' },
    el('span', { class: 'pill', text: t('الدرس ده لسه بيتكتب', 'Still being written') }),
    el('p', { style: 'margin-top:8px', text: L(l.summary) }));
  if (l.objectives && l.objectives.length) {
    c.appendChild(el('h2', { text: t('اللي هتتعلمه', 'What you will learn') }));
    l.objectives.forEach(function (o) { c.appendChild(el('p', { text: '• ' + L(o) })); });
  }
  view.appendChild(c);
  if (l.words && l.words.length) {
    var w = el('div', { class: 'card' }, el('h2', { text: t('كلمات أساسية', 'Key words') }));
    l.words.forEach(function (wd) {
      w.appendChild(el('div', { class: 'row', style: 'margin:6px 0' }, el('b', { class: 'en', style: 'color:var(--teal)', text: wd.en }), el('span', { class: 'grow' }),
        el('span', { text: wd.ar }), speakBtn(wd.en)));
    });
    view.appendChild(w);
  }
  view.appendChild(el('p', { class: 'small', text: t('المراحل B2 و C1 و C2 موجودة كخريطة كاملة، وبنكتب دروسها واحدة واحدة. مش بنحط نص فاضي يبان كأنه درس.', 'B2, C1 and C2 exist as full outlines; lessons are written one by one. No placeholder text pretending to be a lesson.') }));
}
function note(text) { return el('div', { class: 'note' }, el('b', { text: T.short() + ': ' }), el('span', { text: text })); }

function partExplain(l) {
  var c = el('div', { class: 'card' }, el('h2', { text: t('الشرح', 'Explanation') }), el('p', { text: L(l.explain) }));
  if (S.lang === 'ar' && l.explain.en) c.appendChild(el('p', { class: 'small', text: l.explain.en }));
  if (S.lang !== 'ar' && l.explain.ar) c.appendChild(el('p', { class: 'small', text: l.explain.ar }));
  var row = el('div', { class: 'row' });
  if (Voice.arOk) row.appendChild(el('button', { class: 'btn ghost grow', text: t('اسمع الشرح بالعربي', 'Hear it in Arabic'), onclick: function () { speakAr(l.explain.ar); } }));
  row.appendChild(el('button', { class: 'btn ghost grow', text: t('اسمع المقدمة بالإنجليزي', 'Hear the intro in English'), onclick: function () { speakEn(L(l.title) + '. ' + l.explain.en); } }));
  c.appendChild(row);
  if (!Voice.ready) c.appendChild(el('p', { class: 'small', text: t('الصوت مش متاح على المتصفح ده — كل النصوص مكتوبة، تقدر تكمل من غير صوت.', 'Speech is not available in this browser — every text is written, so you can continue without audio.') }));
  return c;
}
function partWords(l) {
  var wrap = el('div');
  wrap.appendChild(note(t('الكلمات دي أساس الدرس. دوس 🔊 تسمع النطق، و«احفظها» تدخل مراجعة تلقائية.', 'These words are the base of the lesson. Tap 🔊 to hear it, save it to enter reviews.')));
  l.words.forEach(function (w) {
    var c = el('div', { class: 'card' });
    c.appendChild(el('div', { class: 'word' },
      el('div', {}, el('div', { class: 'en', style: 'font-size:18px;font-weight:700;color:var(--teal)', text: w.en }),
        el('div', { class: 'small en', text: (w.pos ? w.pos + ' · ' : '') + (w.phon || '') })),
      speakBtn(w.en)));
    c.appendChild(el('div', { style: 'font-weight:700;margin-top:4px', text: w.ar }));
    if (w.ex) { c.appendChild(el('div', { class: 'en', style: 'margin-top:6px', text: w.ex })); c.appendChild(el('div', { class: 'small', text: w.exar })); }
    var key = 'w:' + l.id + ':' + w.en, saved = !!card(key);
    c.appendChild(el('button', { class: 'btn ghost', text: saved ? t('محفوظة ✓', 'Saved ✓') : t('احفظها للمراجعة', 'Save for review'), onclick: function () {
      if (!card(key)) { putCard(key, 'word', w.en, w.ar + (w.ex ? ' — ' + w.ex : ''), l.id); if (cardsLearned() >= 100) badge('words_100'); if (cardsLearned() >= 300) badge('words_300'); }
      toast(t('اتحفظت', 'Saved')); render();
    } }));
    wrap.appendChild(c);
  });
  return wrap;
}
function partPron(l) {
  var wrap = el('div');
  wrap.appendChild(note(t('اسمع الكلمة ببطء، كرر ورايا بصوت عالي، وبعدها اسمعها بالسرعة الطبيعية.', 'Listen slowly, repeat out loud, then hear it at normal speed.')));
  l.words.forEach(function (w) {
    var c = el('div', { class: 'card' },
      el('div', { class: 'word' }, el('div', {}, el('div', { class: 'en', style: 'font-size:18px;font-weight:700;color:var(--teal)', text: w.en }),
        el('div', { class: 'small en', text: w.phon || '' }), el('div', { text: w.ar })), speakBtn(w.en)));
    var row = el('div', { class: 'row' });
    row.appendChild(el('button', { class: 'btn ghost grow', text: t('ببطء', 'Slow'), onclick: function () { speakEn(w.en, 0.7); } }));
    row.appendChild(el('button', { class: 'btn ghost grow', text: t('طبيعي', 'Normal'), onclick: function () { speakEn(w.en); } }));
    c.appendChild(row);
    wrap.appendChild(c);
  });
  return wrap;
}
function partExamples(l) {
  var c = el('div', { class: 'card' }, el('h2', { text: t('أمثلة من الحياة', 'Real examples') }));
  (l.grammar.examples || []).forEach(function (e) {
    c.appendChild(el('div', { class: 'row', style: 'margin:8px 0' },
      el('div', { class: 'grow' }, el('div', { class: 'en', text: e.en }), el('div', { class: 'small', text: e.ar })), speakBtn(e.en)));
  });
  return c;
}
function partGrammar(l) {
  var wrap = el('div');
  var c = el('div', { class: 'card' }, el('span', { class: 'pill', text: t('قاعدة الدرس', 'Grammar point') }),
    el('h2', { style: 'margin-top:8px', text: L(l.grammar.title) }), el('p', { text: l.grammar.explain_ar }),
    el('p', { class: 'small', text: l.grammar.explain_en }));
  wrap.appendChild(c);
  var ex = el('div', { class: 'card' }, el('h2', { text: t('تمارين', 'Exercises') }));
  (l.grammar.exercises || []).forEach(function (e, i) {
    ex.appendChild(el('p', { style: 'margin-top:10px', text: (i + 1) + '. ' + L(e.prompt) }));
    var fb = el('div');
    e.options.forEach(function (o, k) {
      var b = el('button', { class: 'opt' + (isEn(o) ? ' en' : ''), text: (isEn(o) ? '' : '• ') + o });
      b.addEventListener('click', function () {
        clear(fb);
        var ok = k === e.answer;
        fb.appendChild(el('div', { class: 'fb ' + (ok ? 'ok' : 'bad'), text: ok ? t('صح ✓ ', 'Correct ✓ ') + (e.why || '') : T.correct(o, e.options[e.answer], e.why) }));
        if (!ok) { addMistake({ lesson: l.id, q: L(e.prompt), right: e.options[e.answer], wrong: o }); speakEn(e.options[e.answer]); }
      });
      ex.appendChild(b);
    });
    ex.appendChild(fb);
  });
  wrap.appendChild(ex);
  return wrap;
}
function questionsBlock(qs, lessonId) {
  var c = el('div', { class: 'card' });
  qs.forEach(function (q, i) {
    c.appendChild(el('p', { style: 'margin-top:10px', text: (i + 1) + '. ' + L(q.q) }));
    var fb = el('div');
    q.options.forEach(function (o, k) {
      var b = el('button', { class: 'opt' + (isEn(o) ? ' en' : ''), text: (isEn(o) ? '' : '• ') + o });
      b.addEventListener('click', function () {
        clear(fb);
        var ok = k === q.answer;
        fb.appendChild(el('div', { class: 'fb ' + (ok ? 'ok' : 'bad'), text: ok ? t('صح ✓ ', 'Correct ✓ ') + (q.why || '') : T.correct(o, q.options[q.answer], q.why) }));
        if (!ok) addMistake({ lesson: lessonId, q: L(q.q), right: q.options[q.answer], wrong: o });
      });
      c.appendChild(b);
    });
    c.appendChild(fb);
  });
  return c;
}
function partReading(l) {
  var wrap = el('div');
  var c = el('div', { class: 'card' }, el('h2', { text: L(l.reading.title) }), el('p', { class: 'en', text: l.reading.text_en }));
  c.appendChild(el('button', { class: 'btn ghost', text: t('اسمع النص', 'Listen to the text'), onclick: function () { speakEn(l.reading.text_en); } }));
  var arBox = el('p', { class: 'small', text: l.reading.text_ar, style: 'display:none' });
  c.appendChild(el('button', { class: 'btn ghost', text: t('الترجمة العربية', 'Arabic meaning'), onclick: function () { arBox.style.display = arBox.style.display === 'none' ? 'block' : 'none'; } }));
  c.appendChild(arBox);
  wrap.appendChild(c);
  var qc = el('div', { class: 'card' }, el('h2', { text: t('أسئلة الفهم', 'Comprehension') }));
  qc.appendChild(questionsBlock(l.reading.questions, l.id));
  wrap.appendChild(qc);
  return wrap;
}
function partListening(l) {
  var wrap = el('div');
  var c = el('div', { class: 'card' }, el('h2', { text: t('استماع', 'Listening') }),
    el('p', { text: t('اقفل النص واسمع الأول. اسمع مرتين قبل ما تفتح النص.', 'Listen first, twice, before you open the text.') }));
  c.appendChild(el('button', { class: 'btn', text: t('▶ اسمع المقطع', '▶ Play the audio'), onclick: function () { speakEn(l.listening.text_en); } }));
  var hidden = el('div', { style: 'display:none' }, el('p', { class: 'en', text: l.listening.text_en }), el('p', { class: 'small', text: l.listening.text_ar }));
  c.appendChild(el('button', { class: 'btn ghost', text: t('افتح النص', 'Show the text'), onclick: function () { hidden.style.display = hidden.style.display === 'none' ? 'block' : 'none'; } }));
  c.appendChild(hidden);
  wrap.appendChild(c);
  var qc = el('div', { class: 'card' }, el('h2', { text: t('أسئلة الاستماع', 'Listening questions') }));
  qc.appendChild(questionsBlock(l.listening.questions, l.id));
  wrap.appendChild(qc);
  return wrap;
}
function partConv(l) {
  var wrap = el('div');
  wrap.appendChild(note(L(l.conv.scene)));
  var thread = el('div');
  wrap.appendChild(thread);
  var input = el('input', { type: 'text', placeholder: t('اكتب ردك بالإنجليزي…', 'Type your reply in English…'), 'aria-label': 'reply' });
  var opts = el('div', { class: 'tap' });
  var send = el('button', { class: 'btn', text: t('ابعت الرد', 'Send') });
  wrap.appendChild(input); wrap.appendChild(opts); wrap.appendChild(send);

  function draw() {
    clear(thread); clear(opts);
    var turn = V.conv.turn, turns = l.conv.turns;
    V.conv.log.forEach(function (m) { thread.appendChild(m); });
    if (turn >= turns.length) {
      thread.appendChild(el('div', { class: 'card' }, el('h2', { text: t('خلصت المحادثة', 'Conversation complete') }),
        el('p', { text: t('كويس. كررها مرة كمان بصوت عالي، وبعدها اكتبلي في الشات نعمل نسخة أطول.', 'Good. Repeat it out loud once, then message me for a longer version.') })));
      input.style.display = 'none'; send.style.display = 'none';
      return;
    }
    var tn = turns[turn];
    var npc = el('div', { class: 'turn' }, el('div', { class: 'en', text: tn.npc }), el('div', { class: 'small', text: L(tn.hint) }));
    thread.appendChild(npc);
    speakEn(tn.npc);
    tn.options.forEach(function (o) {
      var b = el('button', { text: o });
      b.addEventListener('click', function () { input.value = o; });
      opts.appendChild(b);
    });
  }
  send.addEventListener('click', function () {
    var turn = V.conv.turn, turns = l.conv.turns;
    if (turn >= turns.length) return;
    var tn = turns[turn], text = (input.value || '').trim();
    if (!text) { toast(t('اكتب رد الأول', 'Type a reply first')); return; }
    var n = norm(text), ok = (tn.expect || []).some(function (e) { return n.indexOf(norm(e)) >= 0; });
    if (!ok && words(n) >= 4) ok = true;
    V.conv.log.push(el('div', { class: 'you' }, el('div', { class: 'small', text: t('أنت:', 'You:') }), el('div', { class: 'en', text: text })));
    var fb = el('div', { class: 'fb ' + (ok ? 'ok' : 'bad') });
    if (ok) fb.appendChild(document.createTextNode(t('مظبوط ✓ ', 'Good ✓ ') + tn.ok));
    else {
      fb.appendChild(document.createTextNode(T.correct(text, tn.model, tn.no)));
      V.conv.log.push(fb);
      V.conv.log.push(el('div', { class: 'turn' }, el('b', { class: 'en', style: 'display:block', text: tn.model }), speakBtn(tn.model)));
      addMistake({ lesson: l.id, q: tn.npc, right: tn.model, wrong: text });
      input.value = ''; V.conv.turn++;
      draw(); return;
    }
    V.conv.log.push(fb);
    input.value = ''; V.conv.turn++;
    draw();
  });
  draw();
  return wrap;
}
function partWriting(l) {
  var wrap = el('div');
  var w = l.writing;
  var c = el('div', { class: 'card' }, el('h2', { text: t('مهمة كتابة', 'Writing task') }),
    el('p', { text: w.task_ar }), el('p', { class: 'small', text: (w.task_en || '') + ' (' + w.min_words + t(' كلمة على الأقل)', ' words minimum)') }));
  if (w.checklist && w.checklist.length) {
    c.appendChild(el('p', { style: 'font-weight:700;color:var(--teal)', text: t('قبل ما تسلّم، راجع:', 'Before you submit, check:') }));
    w.checklist.forEach(function (x) { c.appendChild(el('p', { text: '• ' + x })); });
  }
  wrap.appendChild(c);
  var ta = el('textarea', { placeholder: t('اكتب هنا…', 'Write here…'), 'aria-label': 'writing' });
  wrap.appendChild(ta);
  var out = el('div');
  wrap.appendChild(out);
  wrap.appendChild(el('button', { class: 'btn', text: t('صحّح كتابتي', 'Check my writing'), onclick: function () {
    clear(out);
    var r = checkWriting(ta.value, w);
    var card2 = el('div', { class: 'card' }, el('h2', { text: t('تصحيح', 'Correction') + ' — ' + r.score + '%' }));
    r.lines.forEach(function (x) { card2.appendChild(el('p', { text: '• ' + x })); });
    card2.appendChild(el('p', { class: 'small', text: t('عدد الكلمات: ' + r.words, 'Words: ' + r.words) }));
    out.appendChild(card2);
    markPart(l.id, 8);
  } }));
  return wrap;
}
function partQuiz(l) {
  var wrap = el('div');
  wrap.appendChild(note(t('الاختبار ده بيقيس فهمك. النجاح ٧٠٪ والدرس يتقفل كمكتمل. الأخطاء تدخل بنك الأخطاء وترجعلك في المراجعة.', 'This quiz measures understanding. 70% completes the lesson. Mistakes go to the mistake bank and return in review.')));
  var cards = el('div');
  l.quiz.forEach(function (q, i) {
    var c = el('div', { class: 'card' }, el('p', { text: (i + 1) + '. ' + L(q.q) }));
    q.options.forEach(function (o, k) {
      var b = el('button', { class: 'opt' + (isEn(o) ? ' en' : ''), text: (isEn(o) ? '' : '• ') + o });
      b.addEventListener('click', function () {
        V.quiz.sel[i] = k;
        Array.prototype.forEach.call(c.querySelectorAll('.opt'), function (x) { x.classList.remove('sel'); });
        b.classList.add('sel');
      });
      c.appendChild(b);
    });
    cards.appendChild(c);
  });
  wrap.appendChild(cards);
  var result = el('div');
  wrap.appendChild(result);
  wrap.appendChild(el('button', { class: 'btn', text: t('سلّم الاختبار', 'Submit quiz'), onclick: function () {
    var correct = 0;
    l.quiz.forEach(function (q, i) {
      var k = V.quiz.sel[i];
      if (k === q.answer) correct++;
      else if (k !== undefined) addMistake({ lesson: l.id, q: L(q.q), right: q.options[q.answer], wrong: q.options[k] });
    });
    var pct = Math.round(correct * 100 / l.quiz.length);
    var st = lessonState(l.id); st.quiz = pct; if (pct >= 70) st.done = true;
    save(); markPart(l.id, 9); touchStreak(); addTest('lesson', correct, l.quiz.length);
    if (pct === 100) badge('perfect_quiz');
    var done = lessonsDone();
    if (done >= 1) badge('first_lesson'); if (done >= 5) badge('five_lessons');
    if (done >= 10) badge('ten_lessons'); if (done >= 20) badge('twenty_lessons');
    if (streak() >= 7) badge('streak_7'); if (streak() >= 30) badge('streak_30');
    clear(result);
    result.appendChild(el('div', { class: 'card' },
      el('div', { style: 'font-size:22px;font-weight:700;color:' + (pct >= 70 ? 'var(--ok)' : 'var(--bad)'), text: t('نتيجتك: ' + pct + '٪', 'Your score: ' + pct + '%') }),
      el('p', { text: T.praise(pct) }),
      el('p', { text: pct >= 70 ? t('الدرس خلص ✓', 'Lesson complete ✓') : t('اقرأ الشرح تاني، وبعدها أعد الاختبار. مسموح تعيد براحتك.', 'Read the explanation again, then retake. Retakes are open.') })));
    speakEn(pct >= 70 ? 'Well done. Lesson complete.' : 'Good try. Let us look at it again.');
  } }));
  return wrap;
}

/* ---------- review ---------- */
function viewReview(view) {
  $('title').textContent = t('المراجعة', 'Review');
  var ids = dueIds(20);
  if (!ids.length) {
    view.appendChild(el('div', { class: 'card' }, el('h2', { text: t('مفيش كروت مستحقة دلوقتي', 'No cards due right now') }),
      el('p', { text: t('المراجعة المتباعدة بترجع الكلمة قبل ما تنساها. الكروت اللي حفظتها: ' + cardsLearned(), 'Spaced repetition brings words back before you forget them. Saved cards: ' + cardsLearned()) })));
    view.appendChild(el('button', { class: 'btn', text: t('اتمرن على بنك الأخطاء', 'Practise your mistake bank'), onclick: function () { go('test/mistakes'); } }));
    if (S.p.mistakes.length) {
      var mc = el('div', { class: 'card' }, el('h2', { text: t('بنك الأخطاء', 'Mistake bank') }));
      S.p.mistakes.slice(-6).reverse().forEach(function (m) {
        mc.appendChild(el('div', { style: 'margin:6px 0' }, el('div', { style: 'color:var(--bad)', text: '✗ ' + m.wrong }),
          el('div', { style: 'color:var(--ok)', text: '✓ ' + m.right })));
      });
      view.appendChild(mc);
    }
    return;
  }
  var i = V.revIndex || 0;
  if (i >= ids.length) {
    view.appendChild(el('div', { class: 'card' }, el('h2', { text: t('خلصت المراجعة ✓', 'Review done ✓') }),
      el('p', { text: T.praise(90) })));
    view.appendChild(el('button', { class: 'btn', text: t('ارجع للرئيسية', 'Back home'), onclick: function () { V.revIndex = 0; go(''); } }));
    return;
  }
  var id = ids[i], c = S.p.srs[id];
  view.appendChild(el('div', { class: 'small', text: t('الباقي: ' + (ids.length - i), 'Left: ' + (ids.length - i)) }));
  view.appendChild(bar(i * 100 / ids.length, true));
  var cardEl = el('div', { class: 'card gold' },
    el('div', { class: 'small', text: { word: t('كلمة', 'Word'), psych: t('مصطلح نفسي', 'Psychology term'), grammar: t('قاعدة', 'Grammar') }[c.kind] || '' }),
    el('div', { class: isEn(c.front) ? 'en' : '', style: 'font-size:26px;font-weight:700;color:var(--teal)', text: c.front }));
  var back = el('div', { class: isEn(c.back) ? 'en' : '', style: 'display:none;margin-top:10px;font-size:17px', text: c.back });
  cardEl.appendChild(back);
  view.appendChild(cardEl);
  view.appendChild(el('button', { class: 'btn', text: t('اقلب الكارت', 'Flip the card'), onclick: function (e) {
    back.style.display = 'block'; speakEn(c.front); e.target.style.display = 'none';
  } }));
  view.appendChild(el('p', { class: 'small', text: t('قيّم نفسك بأمانة — ده اللي بيحدد ميعاد الرجوع.', 'Grade honestly — that sets when it comes back.') }));
  var g = el('div', { class: 'row' });
  [['تاني', 'Again', 0], ['صعب', 'Hard', 3], ['كويس', 'Good', 4], ['سهل', 'Easy', 5]].forEach(function (x) {
    g.appendChild(el('button', { class: 'btn ghost grow', text: t(x[0], x[1]), onclick: function () {
      gradeCard(id, x[2]); touchStreak(); badge('first_review');
      V.revIndex = i + 1; render();
    } }));
  });
  view.appendChild(g);
}

/* ---------- psychology ---------- */
function viewPsych(view) {
  $('title').textContent = t('إنجليزي علم النفس', 'Psychology English');
  view.appendChild(el('p', { text: t('اثنا عشر فرع. كل مصطلح: التعريف بالإنجليزي، المقابل العربي، مثال تطبيقي، واستخدام أكاديمي في جملة.', 'Twelve subfields. Each term: English definition, Arabic equivalent, applied example, academic usage.') }));
  C.psych.forEach(function (f) {
    var saved = f.terms.filter(function (x) { return card('p:' + f.id + ':' + x.en); }).length;
    var c = el('div', { class: 'card' },
      el('div', { class: 'row' }, el('div', { class: 'grow' }, el('div', { style: 'font-weight:700;color:var(--teal)', text: L(f.name) }),
        el('div', { class: 'small', text: f.name.en })), el('span', { class: 'pill', text: f.terms.length + t(' مصطلح', ' terms') })),
      bar(saved * 100 / f.terms.length),
      el('button', { class: 'btn', text: t('افتح الفرع', 'Open field'), onclick: function () { go('psych/' + f.id); } }));
    view.appendChild(c);
  });
}
function viewPsychField(view, id) {
  var f = C.psych.filter(function (x) { return x.id === id; })[0];
  if (!f) { go('psych'); return; }
  $('title').textContent = L(f.name);
  view.appendChild(el('div', { class: 'card' }, el('p', { text: L(f.overview) }), el('p', { class: 'small', text: f.overview.en })));
  (f.links || []).forEach(function (lid) {
    var l = C.lessons[lid];
    if (!l) return;
    view.appendChild(el('div', { class: 'card', style: 'background:var(--gold-l)' },
      el('div', { class: 'small', style: 'color:#7A5A12', text: t('الدرس المرتبط', 'Linked lesson') }),
      el('div', { style: 'font-weight:700', text: L(l.title) }),
      el('button', { class: 'btn ghost', text: t('افتح الدرس', 'Open lesson'), onclick: function () { go('lesson/' + lid + '/0'); } })));
  });
  view.appendChild(el('button', { class: 'btn', text: t('اختبر نفسك في المصطلحات', 'Test yourself on these terms'), onclick: function () { V.termQuiz = f.id; go('test/terms'); } }));
  f.terms.forEach(function (x) {
    var key = 'p:' + f.id + ':' + x.en, saved = !!card(key);
    var c = el('div', { class: 'card' },
      el('div', { class: 'row' }, el('div', { class: 'grow' },
        el('div', { class: 'en', style: 'font-size:17px;font-weight:700;color:var(--teal)', text: x.en }),
        el('div', { style: 'font-weight:700', text: x.ar })), speakBtn(x.en)),
      el('p', { style: 'margin-top:8px' }, el('span', { text: t('التعريف: ', 'Definition: ') }), el('span', { class: 'en', text: x.def_en })),
      x.example ? el('p', { class: 'small', text: t('مثال: ', 'Example: ') + x.example }) : null,
      x.academic ? el('p', { class: 'small', text: t('أكاديمي: ', 'Academic: ') + x.academic }) : null,
      el('button', { class: 'btn ghost', text: saved ? t('محفوظ ✓', 'Saved ✓') : t('احفظه للمراجعة', 'Save for review'), onclick: function () {
        if (!card(key)) { putCard(key, 'psych', x.en, x.ar + ' — ' + x.def_en, f.id); badge('psych_20'); }
        toast(t('اتحفظ', 'Saved')); render();
      } }));
    view.appendChild(c);
  });
}

/* ---------- tests ---------- */
function viewTests(view) {
  $('title').textContent = t('الاختبارات', 'Tests');
  var c = el('div', { class: 'card' }, el('h2', { text: t('اختبار تحديد المستوى', 'Placement test') }),
    el('p', { class: 'small', text: t('ست مهارات، كل واحدة بتتصحح لوحدها، وفي الآخر مستوى واحد واضح.', 'Six skills scored separately, then one clear level.') }),
    el('button', { class: 'btn', text: S.p.placement ? t('أعد الاختبار', 'Retake the test') : t('ابدأ الاختبار', 'Start the test'), onclick: function () { V.pl = null; go('placement/0'); } }));
  view.appendChild(c);
  var w = el('div', { class: 'card' }, el('h2', { text: t('اختبارات تراكمية', 'Cumulative tests') }),
    el('p', { text: t('الأسبوعي بيسحب من اللي خلصته + بنك الأخطاء. الشهري أوسع وأطول.', 'Weekly pulls from finished lessons plus the mistake bank; monthly is wider.') }));
  var r = el('div', { class: 'row' });
  r.appendChild(el('button', { class: 'btn grow', text: t('اختبار الأسبوع', 'Weekly'), onclick: function () { go('test/weekly'); } }));
  r.appendChild(el('button', { class: 'btn ghost grow', text: t('اختبار الشهر', 'Monthly'), onclick: function () { go('test/monthly'); } }));
  w.appendChild(r);
  w.appendChild(el('button', { class: 'btn ghost', text: t('اتمرن على الأخطاء', 'Practise mistakes'), onclick: function () { go('test/mistakes'); } }));
  view.appendChild(w);
  var e = el('div', { class: 'card' }, el('h2', { text: t('اختبارات الخروج', 'Exit tests') }),
    el('p', { class: 'small', text: t('٧٥٪ تفتح المرحلة اللي بعدها.', '75% unlocks the next stage.') }));
  C.stages.forEach(function (s) {
    if (!fullLessons(s.code)) return;
    var sc = exitScore(s.code);
    e.appendChild(el('div', { class: 'row', style: 'margin:6px 0' },
      el('b', { style: 'color:' + (unlocked(s.code) ? 'var(--teal)' : 'var(--line)'), text: s.code }),
      el('span', { class: 'small grow', text: sc < 0 ? t('مش متقدم', 'not taken') : sc + '%' }),
      unlocked(s.code) ? el('button', { class: 'btn ghost', text: t('ابدأ', 'Start'), onclick: function () { go('exit/' + s.code); } }) : null));
  });
  view.appendChild(e);
}
function itemsFromStage(code, limit, onlyDone) {
  var pool = [];
  stage(code).unitList.forEach(function (u) {
    u.lessons.forEach(function (l) {
      if (l.status === 'outline') return;
      if (onlyDone && !lessonDone(l.id)) return;
      (l.quiz || []).forEach(function (q) { pool.push(q); });
      ((l.grammar || {}).exercises || []).forEach(function (e) { pool.push({ q: e.prompt, options: e.options, answer: e.answer, why: e.why }); });
      (l.reading.questions || []).forEach(function (q) { pool.push(q); });
    });
  });
  for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp; }
  return limit ? pool.slice(0, limit) : pool;
}
function viewTestRun(view, kind, code) {
  var title, items;
  if (kind === 'exit') { title = t('اختبار خروج ' + code, code + ' exit test'); items = itemsFromStage(code, 20, false); }
  else if (kind === 'weekly') { title = t('اختبار الأسبوع', 'Weekly test'); items = itemsFromStage(S.p.level, 15, true); }
  else if (kind === 'monthly') { title = t('اختبار الشهر', 'Monthly test'); items = itemsFromStage(S.p.level, 30, true); }
  else if (kind === 'mistakes') { title = t('بنك الأخطاء', 'Mistake bank'); items = mistakesAsItems(); }
  else if (kind === 'terms') { title = t('اختبار مصطلحات', 'Term test'); items = termQuizItems(V.termQuiz); }
  if (!items || !items.length) { view.appendChild(el('p', { text: t('مفيش أسئلة كفاية لسه. كمّل درس أو درسين الأول.', 'Not enough questions yet. Finish a lesson or two first.') })); return; }
  $('title').textContent = title;
  view.appendChild(el('p', { class: 'small', text: t('عدد الأسئلة: ' + items.length, 'Questions: ' + items.length) }));
  var sel = {};
  var cards = el('div');
  items.forEach(function (q, i) {
    var c = el('div', { class: 'card' }, el('p', { text: (i + 1) + '. ' + L(q.q) }));
    if (q.audio) c.appendChild(el('button', { class: 'btn ghost', text: t('▶ اسمع', '▶ Play'), onclick: function () { speakEn(q.audio); } }));
    q.options.forEach(function (o, k) {
      var b = el('button', { class: 'opt' + (isEn(o) ? ' en' : ''), text: (isEn(o) ? '' : '• ') + o });
      b.addEventListener('click', function () {
        sel[i] = k;
        Array.prototype.forEach.call(c.querySelectorAll('.opt'), function (x) { x.classList.remove('sel'); });
        b.classList.add('sel');
      });
      c.appendChild(b);
    });
    cards.appendChild(c);
  });
  view.appendChild(cards);
  var out = el('div');
  view.appendChild(out);
  view.appendChild(el('button', { class: 'btn', text: t('سلّم', 'Submit'), onclick: function () {
    var correct = 0;
    items.forEach(function (q, i) {
      if (sel[i] === q.answer) correct++;
      else if (sel[i] !== undefined) addMistake({ lesson: 'test', q: L(q.q), right: q.options[q.answer], wrong: q.options[sel[i]] });
    });
    touchStreak();
    var pct = Math.round(correct * 100 / items.length);
    if (kind === 'exit') {
      S.p.exits = S.p.exits || {}; S.p.exits[code] = pct; save();
      addTest('exit_' + code, correct, items.length);
      if (pct >= 75) { badge('exit_' + code.toLowerCase()); var nx = nextStage(code); if (nx && rank(nx) > rank(S.p.level)) { S.p.level = nx; save(); } }
    } else addTest(kind, correct, items.length);
    clear(out);
    out.appendChild(el('div', { class: 'card' },
      el('div', { style: 'font-size:28px;font-weight:700;color:' + (pct >= 75 ? 'var(--ok)' : 'var(--bad)'), text: pct + '%' }),
      el('p', { text: T.praise(pct) }),
      el('p', { text: pct >= 75 ? t('عدّيت ✓', 'Passed ✓') : t('محتاج ٧٥٪. راجع الدروس اللي فيها أخطاء وارجع تاني.', 'You need 75%. Review and come back — retakes are open.') })));
  } }));
}
function mistakesAsItems() {
  return S.p.mistakes.slice(-10).map(function (m) {
    var opts = [m.right, m.wrong].filter(function (x, i, a) { return a.indexOf(x) === i; });
    for (var i = opts.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t0 = opts[i]; opts[i] = opts[j]; opts[j] = t0; }
    return { q: { ar: t('إيه الصح؟ ', 'Which is correct? ') + m.q, en: 'Which is correct? ' + m.q }, options: opts, answer: opts.indexOf(m.right), why: t('ده الشكل الصح.', 'This is the correct form.') };
  });
}
function termQuizItems(fieldId) {
  var f = C.psych.filter(function (x) { return x.id === fieldId; })[0] || C.psych[0];
  var pool = f.terms.slice();
  for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t0 = pool[i]; pool[i] = pool[j]; pool[j] = t0; }
  return pool.slice(0, Math.min(5, pool.length)).map(function (x) {
    var others = f.terms.filter(function (y) { return y.en !== x.en; }).map(function (y) { return y.ar; });
    for (var k = others.length - 1; k > 0; k--) { var m = Math.floor(Math.random() * (k + 1)); var t1 = others[k]; others[k] = others[m]; others[m] = t1; }
    var opts = [x.ar].concat(others.slice(0, 3));
    for (var q = opts.length - 1; q > 0; q--) { var n = Math.floor(Math.random() * (q + 1)); var t2 = opts[q]; opts[q] = opts[n]; opts[n] = t2; }
    return { q: { ar: t('إيه المقابل العربي لـ «' + x.en + '»؟', 'What is the Arabic for "' + x.en + '"?'), en: 'What is the Arabic for "' + x.en + '"?' },
             options: opts, answer: opts.indexOf(x.ar), why: x.def_en };
  });
}

/* ---------- placement ---------- */
function plState() {
  if (!V.pl) V.pl = { ans: {}, text: '', ticks: 0, total: (C.placement.speaking || []).length * 3 };
  return V.pl;
}
function viewPlacement(view, step) {
  $('title').textContent = t('تحديد المستوى', 'Placement');
  var P = plState(), secs = C.placement.sections, n = secs.length;
  if (step === 'write') return plWrite(view);
  if (step === 'speak') return plSpeak(view);
  if (step === 'result') return plResult(view);
  var idx = parseInt(step, 10) || 0;
  if (idx >= n) { go('placement/write'); return; }
  var s = secs[idx];
  view.appendChild(el('p', { class: 'small', text: t('القسم ' + (idx + 1) + ' من 6', 'Section ' + (idx + 1) + ' of 6') }));
  view.appendChild(el('p', { text: t('جاوب على قد ما تعرف. لو مش عارف، اختار الأقرب — الاختبار بيقيس مش بيحاسب.', 'Answer what you can. This measures, it does not judge.') }));
  if (s.text_en) {
    var pc = el('div', { class: 'card' }, el('p', { text: s.text_en }),
      el('button', { class: 'btn ghost', text: t('اسمع النص', 'Listen'), onclick: function () { speakEn(s.text_en); } }));
    var arBox = el('p', { class: 'small', text: s.text_ar, style: 'display:none' });
    pc.appendChild(el('button', { class: 'btn ghost', text: t('الترجمة العربية', 'Arabic meaning'), onclick: function () { arBox.style.display = arBox.style.display === 'none' ? 'block' : 'none'; } }));
    pc.appendChild(arBox);
    view.appendChild(pc);
  }
  s.items.forEach(function (q, i) {
    var key = s.skill + ':' + i;
    var c = el('div', { class: 'card' }, el('p', { text: (i + 1) + '. ' + L(q.q) }));
    if (q.audio) c.appendChild(el('button', { class: 'btn ghost', text: t('▶ اسمع', '▶ Play'), onclick: function () { speakEn(q.audio); } }));
    q.options.forEach(function (o, k) {
      var b = el('button', { class: 'opt' + (isEn(o) ? ' en' : '') + (P.ans[key] === k ? ' sel' : ''), text: (isEn(o) ? '' : '• ') + o });
      b.addEventListener('click', function () {
        P.ans[key] = k;
        Array.prototype.forEach.call(c.querySelectorAll('.opt'), function (x) { x.classList.remove('sel'); });
        b.classList.add('sel');
      });
      c.appendChild(b);
    });
    view.appendChild(c);
  });
  view.appendChild(el('button', { class: 'btn', text: idx === n - 1 ? t('التالي: الكتابة', 'Next: writing') : t('القسم اللي بعده', 'Next section'), onclick: function () { go('placement/' + (idx + 1)); } }));
}
function plWrite(view) {
  var P = plState(), w = C.placement.writing;
  view.appendChild(el('p', { class: 'small', text: t('القسم 5 من 6', 'Section 5 of 6') }));
  view.appendChild(el('div', { class: 'card' }, el('h2', { text: t('مهمة كتابة', 'Writing task') }), el('p', { text: w.task_ar }), el('p', { class: 'small', text: w.task_en })));
  var ta = el('textarea', { placeholder: t('اكتب هنا…', 'Write here…'), 'aria-label': 'writing' });
  ta.value = P.text || '';
  ta.addEventListener('input', function () { P.text = ta.value; });
  view.appendChild(ta);
  view.appendChild(el('button', { class: 'btn', text: t('التالي: المحادثة', 'Next: speaking'), onclick: function () { P.text = ta.value; go('placement/speak'); } }));
}
function plSpeak(view) {
  var P = plState();
  view.appendChild(el('p', { class: 'small', text: t('القسم 6 من 6', 'Section 6 of 6') }));
  view.appendChild(el('p', { text: t('دي مهارة الكلام. اسمع النموذج، قول زيه بصوت عالي، وبعدها قيّم نفسك بصراحة.', 'Listen to the model, say it out loud, then rate yourself honestly.') }));
  var ticks = P.ticks || 0;
  (C.placement.speaking || []).forEach(function (sp) {
    var c = el('div', { class: 'card' }, el('p', { style: 'font-weight:700', text: L(sp.q) }),
      el('p', { class: 'small', text: t('نموذج: ', 'Model: ') + sp.options[0] }),
      el('button', { class: 'btn ghost', text: t('اسمع النموذج', 'Hear the model'), onclick: function () { speakEn(sp.options[0]); } }));
    [t('قلتها كاملة من غير توقف', 'Said it fully without stopping'), t('النطق واضح ومفهوم', 'Clear pronunciation'), t('الجرامر سليم', 'Grammar was correct')].forEach(function (label) {
      var cb = el('input', { type: 'checkbox' });
      cb.addEventListener('change', function () { P.ticks = (P.ticks || 0) + (cb.checked ? 1 : -1); });
      c.appendChild(el('label', { class: 'check' }, cb, el('span', { text: label })));
    });
    view.appendChild(c);
  });
  view.appendChild(el('button', { class: 'btn', text: t('شوف نتيجتي', 'See my result'), onclick: function () { go('placement/result'); } }));
}
function plResult(view) {
  var P = plState(), secs = C.placement.sections, res = {}, vals = {};
  secs.forEach(function (s) {
    var correct = 0;
    s.items.forEach(function (q, i) { if (P.ans[s.skill + ':' + i] === q.answer) correct++; });
    var pct = s.items.length ? Math.round(correct * 100 / s.items.length) : 0;
    res[s.skill] = pct; vals[s.skill] = pct;
  });
  var wr = checkWriting(P.text, C.placement.writing);
  res.writing = wr.score;
  var sp = P.total ? Math.round((P.ticks || 0) * 100 / P.total) : 0;
  res.speaking = sp;
  var overall = weighted(vals.listening || 0, vals.grammar || 0, vals.vocabulary || 0, vals.reading || 0, wr.score, sp);
  var raw = levelOf(overall), placed = placedLevel(raw);
  S.p.placement = { level: placed, overall: overall, raw: raw, ts: Date.now(), skills: res };
  S.p.level = placed; save(); badge('placement'); addTest('placement', overall, 100);
  $('title').textContent = t('نتيجة تحديد المستوى', 'Placement result');
  view.appendChild(el('div', { class: 'card tint' },
    el('div', { class: 'sub', text: t('مستواك', 'Your level') }),
    el('div', { style: 'font-size:40px;font-weight:700', text: placed }),
    el('div', { class: 'sub', text: t('الدرجة الكلية: ' + overall + '٪', 'Overall: ' + overall + '%') })));
  var sc = el('div', { class: 'card' }, el('h2', { text: t('كل مهارة لوحدها', 'Each skill') }));
  ['listening', 'speaking', 'reading', 'writing', 'grammar', 'vocabulary'].forEach(function (k) {
    var v = res[k] || 0;
    sc.appendChild(el('div', { class: 'row', style: 'margin:6px 0' },
      el('div', { style: 'width:78px;font-size:13px', text: skillName(k) }),
      el('div', { class: 'grow' }, bar(v, v < 50)),
      el('div', { class: 'small', style: 'width:38px;text-align:end', text: v + '%' })));
  });
  view.appendChild(sc);
  var msg = raw === 'A2' ? t('تمام — A2 هو مستواك، وهنبدأ من هنا بالظبط.', 'A2 confirmed. We start exactly here.')
    : raw === 'A1' ? t('نتيجتك أقل شوية من A2، فهنبدأ من A2 مع تركيز على الأساسيات في أول وحدتين.', 'Slightly below A2, so we start at A2 with the basics in the first two units.')
    : t('مستواك أعلى من A2 — فتحتلك مرحلة ' + placed + ' على طول، وأي مرحلة أقل مفتوحة برضه للمراجعة.', 'You are above A2 — ' + placed + ' is open now, and lower stages stay open for review.');
  view.appendChild(el('div', { class: 'card' }, el('p', { text: msg })));
  view.appendChild(el('button', { class: 'btn', text: t('يلا نبدأ', 'Let\'s start'), onclick: function () { go(''); } }));
}

/* ---------- plan / badges / settings ---------- */
function viewPlan(view) {
  $('title').textContent = t('خطتي', 'My plan');
  var c = el('div', { class: 'card' }, el('h2', { text: t('وقت الدراسة اليومي', 'Daily study time') }),
    el('p', { text: t('اختار بين 60 و 90 دقيقة في اليوم.', 'Choose between 60 and 90 minutes a day.') }));
  var label = el('div', { style: 'font-size:20px;font-weight:700;color:var(--teal)', text: (S.p.planMin || 75) + t(' دقيقة', ' min') });
  var range = el('input', { type: 'range', min: 60, max: 90, step: 5, value: S.p.planMin || 75, style: 'width:100%' });
  range.addEventListener('input', function () { label.textContent = range.value + t(' دقيقة', ' min'); });
  range.addEventListener('change', function () { S.p.planMin = parseInt(range.value, 10); save(); });
  c.appendChild(label); c.appendChild(range);
  view.appendChild(c);
  var wk = el('div', { class: 'card' }, el('h2', { text: t('الخطة الأسبوعية', 'Weekly plan') }),
    el('div', { style: 'white-space:pre-line', text: weeklyPlanText() }));
  wk.appendChild(el('button', { class: 'btn', text: t('اعمل اختبار الأسبوع', 'Take the weekly test'), onclick: function () { go('test/weekly'); } }));
  view.appendChild(wk);
}
function weeklyPlanText() {
  var total = S.p.planMin || 75;
  var days = S.lang === 'ar' ? ['السبت', 'الأحد', 'الاتنين', 'الثلاث', 'الأربع', 'الجمعة'] : ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Friday'];
  var what = S.lang === 'ar'
    ? ['درس جديد + كلمات', 'مراجعة + نطق', 'درس جديد + قواعد', 'قراءة + استماع', 'محادثة + كتابة', 'اختبار الأسبوع + مراجعة الأخطاء']
    : ['new lesson + words', 'review + pronunciation', 'new lesson + grammar', 'reading + listening', 'conversation + writing', 'weekly test + mistakes'];
  var s = '';
  days.forEach(function (d, i) { s += '• ' + d + ': ' + total + t(' دقيقة — ', ' min — ') + what[i] + '\n'; });
  s += t('المجموع: ' + (total * 6) + ' دقيقة في الأسبوع', 'Total: ' + (total * 6) + ' min a week');
  return s;
}
function viewBadges(view) {
  $('title').textContent = t('الإنجازات', 'Achievements');
  view.appendChild(el('div', { class: 'card' }, el('h2', { text: t('السلسلة', 'Streak') }),
    el('div', { style: 'font-size:24px;font-weight:700;color:var(--gold)', text: streak() + t(' يوم متتابع', ' days in a row') }),
    el('p', { class: 'small', text: t('أطول سلسلة: ' + (S.p.streak.best || 0) + ' يوم', 'Best: ' + (S.p.streak.best || 0) + ' days') })));
  var all = [['first_lesson', 'أول درس', 'First lesson'], ['five_lessons', '٥ دروس', '5 lessons'], ['ten_lessons', '١٠ دروس', '10 lessons'],
    ['twenty_lessons', '٢٠ درس', '20 lessons'], ['first_review', 'أول مراجعة', 'First review'], ['words_100', '١٠٠ كلمة', '100 words'],
    ['words_300', '٣٠٠ كلمة', '300 words'], ['streak_7', '٧ أيام ورا بعض', '7-day streak'], ['streak_30', '٣٠ يوم ورا بعض', '30-day streak'],
    ['exit_a2', 'عدّيت A2', 'Passed A2'], ['exit_b1', 'عدّيت B1', 'Passed B1'], ['placement', 'اختبار المستوى', 'Placement done'],
    ['psych_20', '٢٠ مصطلح نفسي', '20 psychology terms'], ['perfect_quiz', 'اختبار كامل', 'Perfect quiz']];
  var c = el('div', { class: 'card' }, el('h2', { text: t('الشارات', 'Badges') }));
  all.forEach(function (b) {
    var has = hasBadge(b[0]);
    c.appendChild(el('div', { class: 'row', style: 'margin:7px 0' },
      el('span', { style: 'font-size:18px;color:' + (has ? 'var(--gold)' : 'var(--line)'), text: has ? '★' : '☆' }),
      el('span', { style: has ? 'font-weight:600' : 'color:var(--muted)', text: t(b[1], b[2]) })));
  });
  view.appendChild(c);
}
function viewSettings(view) {
  $('title').textContent = t('الإعدادات', 'Settings');
  view.appendChild(el('div', { class: 'card' }, el('h2', { text: t('اللغة', 'Language') }),
    el('p', { text: t('الواجهة عربية. تقدر تحوّلها إنجليزي من الزرار اللي فوق.', 'Interface is Arabic. Switch to English from the button above.') }),
    el('button', { class: 'btn ghost', text: t('خليها إنجليزي', 'Switch to English'), onclick: function () { toggleLang(); } })));
  view.appendChild(el('div', { class: 'card' }, el('h2', { text: t('الصوت', 'Audio') }),
    el('p', { text: t('النطق بيستخدم صوت المتصفح (speech synthesis) بالإنجليزي الأمريكي. لو مفيش صوت عربي، الشرح العربي بيتقري لوحده من غير صوت — والنص مكتوب دايماً.',
      'Speech uses the browser voice (speech synthesis) in US English. If no Arabic voice exists, Arabic explanation is text only — the text is always there.') }),
    el('p', { class: 'small', text: Voice.ready ? t('الأصوات المتاحة: إنجليزي ' + (Voice.enOk ? '✓' : '✗') + ' · عربي ' + (Voice.arOk ? '✓' : '✗'), 'Voices: English ' + (Voice.enOk ? '✓' : '✗') + ' · Arabic ' + (Voice.arOk ? '✓' : '✗'))
      : t('المتصفح ده مش بيدعم النطق — كل حاجة مكتوبة وتقدر تكمل.', 'This browser has no speech support — everything is written.') }),
    el('button', { class: 'btn ghost', text: t('جرّب الصوت', 'Test the voice'), onclick: function () { speakEn('Hello Hussein. This is your English teacher. Let us begin.'); } })));
  view.appendChild(el('div', { class: 'card' }, el('h2', { text: t('بيانات التطبيق', 'App data') }),
    el('p', { text: t('المحتوى كله جوه الصفحة ويعمل بدون إنترنت بعد أول تحميل. تقدمك محفوظ في المتصفح ده بس.', 'All content is in the page and works offline after the first load. Your progress is stored in this browser only.') }),
    el('button', { class: 'btn ghost', text: t('مسح التقدم', 'Reset progress'), onclick: function () {
      if (confirm(t('هتمسح كل التقدم والمراجعات. متأكد؟', 'This erases all progress and reviews. Sure?'))) {
        try { localStorage.removeItem(STORE_KEY); } catch (e) {}
        S.p = blank(); S.lang = S.p.lang; save(); go(''); toast(t('اتمسح', 'Reset done'));
      }
    } })));
  view.appendChild(el('div', { class: 'card' }, el('p', { class: 'small', text: t('مدرّس الإنجليزي — نسخة الويب', 'English Teacher — web edition') }),
    el('p', { class: 'small', text: t('منهج دراسة ذاتية A2 إلى C2 + إنجليزي علم النفس', 'Self-study curriculum A2 to C2 + psychology English') })));
}

/* ---------- boot ---------- */
function toggleLang() { S.lang = S.lang === 'ar' ? 'en' : 'ar'; save(); render(); }
$('lang').addEventListener('click', toggleLang);
$('back').addEventListener('click', function () { if (history.length > 1) history.back(); else go(''); });
window.addEventListener('hashchange', function () { if (location.hash.indexOf('#/lesson/') < 0) V.revIndex = 0; render(); });

loadStore();
initSpeech();
loadContent().then(function () { render(); }).catch(function (e) {
  var v = clear($('view'));
  v.appendChild(el('div', { class: 'card' }, el('p', { text: t('المحتوى مفتحش. لو فتحت الملف من الجهاز مباشرة، لازم تفتحه من اللينك على النت.', 'Content did not load. If you opened the file directly, open the hosted link instead.') }),
    el('p', { class: 'small', text: String(e && e.message || e) })));
});
/* minutes studied, while the tab is visible */
var lastTick = Date.now();
setInterval(function () {
  if (document.hidden) { lastTick = Date.now(); return; }
  var now = Date.now();
  if (now - lastTick > 45000) { addMinutes(1); lastTick = now; }
}, 60000);
document.addEventListener('visibilitychange', function () { lastTick = Date.now(); });
/* offline after first load */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
