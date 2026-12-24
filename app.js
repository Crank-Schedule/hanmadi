'use strict';
/* ───────── 저장 ───────── */
const KEY = 'hanmadi-v1';
const pad = (n) => String(n).padStart(2, '0');
const day = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plus = (n, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + n); return day(d); };
const defaults = () => ({ lvl: 0, done: {}, days: {}, srs: {}, said: 0, mine: [], runs: [], today: null, quiet: false, rate: 0.9, call: '여보', theme: 'auto', miss: {}, log: [], sound: true, part: null, asked: {} });
let S;
try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = defaults(); }
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const mark = (what) => { const d = S.days[day()] = S.days[day()] || {}; d[what] = (d[what] || 0) + 1; save(); };

/* ───────── 도구 ───────── */
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const Y = (ko) => ko.replace(/여보/g, S.call); // 와이프 쪽 문장에서 남편을 부르는 말
const ko = (t, cls = '') => `<span lang="ko" class="${cls}">${esc(t)}</span>`;
const ear = (t, v = 'F1') => `<button class="ear" data-ear="${esc(t)}" data-voice="${v}" aria-label="Listen">🔊</button>`;
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ear]'); if (b) { stopRec(); speak(b.dataset.ear, b.dataset.voice); } });

/* ───────── 소리 ───────── */
// 인물마다 미리 만든 녹음(voice/*.js)을 쓴다. 녹음이 없는 문장(직접 적은 말)만 폰 음성으로 읽고, 높낮이로 사람을 구분한다
const CAST = { F1: [0, 1.05, 1], M1: [1, 0.85, 1], F5: [2, 0.95, 0.95], M5: [3, 0.65, 0.95], F2: [4, 1.3, 1.05], F4: [5, 1.2, 1.05], M2: [6, 0.7, 1], M4: [7, 0.75, 1], F3: [8, 1.1, 1] };
const CLIPS = new Map();
const VOICE_CACHE = 'hanmadivoice'; // 앱 캐시(hanmadi-*)와 따로 둬서 앱을 고쳐도 다시 받지 않는다
window.addVoice = (v, clips) => VOICES[v].texts.forEach((t, i) => CLIPS.set(`${v}|${t}`, clips[i]));
const loadPack = (f) => new Promise((res) => { const s = document.createElement('script'); s.src = `voice/${f}`; s.onload = () => res(true); s.onerror = () => { s.remove(); res(false); }; document.head.append(s); });
let packsBusy = false;
const packsLeft = () => Object.keys(VOICES).filter((v) => !CLIPS.has(`${v}|${VOICES[v].texts[0]}`));
async function loadPacks() {
  if (packsBusy || !packsLeft().length) return;
  packsBusy = true;
  for (const v of packsLeft()) await loadPack(VOICES[v].file);
  packsBusy = false;
  try {
    const names = Object.values(VOICES).map((p) => p.file);
    if (!packsLeft().length && await caches.has(VOICE_CACHE)) { const c = await caches.open(VOICE_CACHE); for (const k of await c.keys()) if (!names.some((n) => k.url.endsWith(`/${n}`))) await c.delete(k); }
  } catch {}
}
addEventListener('online', loadPacks);
const player = new Audio();
let playing = 0;
const TTS = 'speechSynthesis' in window;
let voices = [];
const loadVoices = () => { voices = speechSynthesis.getVoices().filter((v) => /^ko/i.test(v.lang)); };
if (TTS) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
const hush = () => { playing++; player.pause(); if (TTS) speechSynthesis.cancel(); };
let keep = null;
async function speak(text, who = 'F1', rate = S.rate) {
  const clip = CLIPS.get(`${who}|${text}`);
  if (!clip) return speakPhone(text, who, rate);
  hush();
  const id = playing;
  player.src = `data:audio/mpeg;base64,${clip}`;
  player.defaultPlaybackRate = player.playbackRate = rate;
  try { await player.play(); } catch { if (id === playing) return speakPhone(text, who, rate); return; }
  // 끝날 때까지 기다린다. 다른 소리로 넘어갔거나 신호가 안 오면 제한 시간에 끝낸다
  await new Promise((res) => { const t = setTimeout(res, ((player.duration || 8) / rate) * 1000 + 1500); player.onended = player.onpause = () => { clearTimeout(t); res(); }; });
}
function speakPhone(text, who, rate) {
  return new Promise((res) => {
    if (!TTS) { toast('This browser has no voice playback'); return res(); }
    hush();
    const [i, pitch, pace] = CAST[who] || CAST.F1;
    const u = keep = new SpeechSynthesisUtterance(text.replace(/\([^)]*\)/g, ''));
    u.lang = 'ko-KR'; u.pitch = pitch; u.rate = Math.max(0.5, rate * pace);
    if (voices.length) u.voice = voices[i % voices.length];
    const t = setTimeout(res, Math.min(15000, 2500 + (text.length * 300) / rate));
    u.onend = u.onerror = () => { clearTimeout(t); res(); };
    speechSynthesis.speak(u);
  });
}
// 효과음: 정답은 밝게 올라가는 세 음, 오답은 낮고 짧은 두 음. 끝난 뒤에 문장을 읽는다
let actx = null;
function chime(ok) {
  if (navigator.vibrate) navigator.vibrate(ok ? 25 : [30, 50, 30]);
  if (!S.sound) return;
  try {
    if (!actx || actx.state === 'closed') actx = new (window.AudioContext || window.webkitAudioContext)();
    const go = () => (ok ? [[784, 0, 0.16], [1047, 0.1, 0.18], [1568, 0.2, 0.3]] : [[262, 0, 0.16], [208, 0.18, 0.26]]).forEach(([f, at, len]) => {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + 0.01 + at;
      o.type = ok ? 'sine' : 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(ok ? 0.6 : 0.7, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + len + 0.02);
    });
    if (actx.state === 'running') go(); else actx.resume().then(go).catch(() => {}); // 마이크를 쓰면 폰이 소리 장치를 재운다
  } catch {}
}
// 잠깐 뒤에 읽기. 그 사이 다른 소리·마이크·닫기가 있으면 읽지 않는다
function later(text, who, ms) { hush(); const id = playing; setTimeout(() => { if (id === playing) speak(text, who); }, ms); }
const answerFx = (ok, text) => { hush(); chime(ok); later(text, 'F1', S.sound ? 480 : 0); };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
const stopRec = () => { if (rec) { const r = rec; rec = null; try { r.abort(); } catch {} } };
// 폰의 음성 인식은 잠깐만 쉬어도 끝나 버린다. 천천히 말하는 사람을 위해 끝날 때마다 다시 켜서 이어 듣고,
// 배우는 사람이 버튼을 누르거나, 할 말을 다 했거나(enough), 말한 뒤 한참 조용할 때만 끝낸다.
const WAIT = { quiet: 7000, start: 20000, max: 90000 }; // 말한 뒤 조용함 · 첫마디를 기다림 · 전체
let endRec = null; // 버튼을 눌러 끝내기
// 돌려주는 값: 이어 붙인 말의 후보들. 다른 동작 때문에 취소되면 null
function listen({ onText = () => {}, enough = () => false } = {}) {
  return new Promise((res, rej) => {
    stopRec(); hush();
    const parts = [], t0 = Date.now();
    let r = null, over = false, ending = false, talking = false, last = t0, bad = 0;
    // 나눠 말한 조각을 잇는다. 처음부터 다시 말했을 수도 있으므로 뒤쪽 조각만 이은 것도 후보에 넣는다
    const joined = () => parts.flatMap((_, k) => parts.slice(k).reduce((acc, p) => acc.flatMap((a) => p.map((b, n) => [`${a[0]} ${b}`.trim(), a[1] + n])).sort((a, b) => a[1] - b[1]).slice(0, 12), [['', 0]]).map((x) => x[0]));
    const finish = (out, err) => {
      if (over) return; over = true; clearInterval(tick);
      if (rec === self) { rec = null; endRec = null; }
      if (r) { r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch {} }
      if (err) rej(err); else res(out);
    };
    const end = () => { if (ending) return; ending = true; try { r.stop(); } catch {} setTimeout(() => finish(joined()), 1500); };
    const self = rec = { abort: () => finish(null) };
    endRec = end;
    const open = () => {
      if (over) return;
      const born = Date.now(); let got = false;
      r = new SR(); r.lang = 'ko-KR'; r.maxAlternatives = 5;
      r.onspeechstart = () => { talking = true; last = Date.now(); };
      r.onspeechend = () => { talking = false; last = Date.now(); };
      r.onresult = (e) => {
        const p = [...e.results[e.results.length - 1]].map((a) => a.transcript.trim()).filter(Boolean);
        if (!p.length) return;
        got = true; talking = false; last = Date.now(); parts.push(p); onText(parts.map((x) => x[0]).join(' '));
        if (enough(joined())) finish(joined());
      };
      r.onerror = (e) => { if (!['no-speech', 'aborted'].includes(e.error)) { if (parts.length) finish(joined()); else finish(null, new Error(e.error)); } };
      r.onend = () => {
        if (over) return;
        talking = false;
        if (ending) return finish(joined());
        bad = !got && Date.now() - born < 400 ? bad + 1 : 0; // 켜자마자 꺼지기만 하면 그만둔다
        if (bad > 5) return finish(joined());
        setTimeout(open, bad ? 300 : 0);
      };
      try { r.start(); } catch { if (++bad > 5) finish(joined()); else setTimeout(open, 300); }
    };
    const tick = setInterval(() => {
      const now = Date.now();
      if (now - t0 > WAIT.max || (!talking && now - last > (parts.length ? WAIT.quiet : WAIT.start))) end();
    }, 250);
    open();
  });
}
// 자모 단위로 얼마나 비슷한지 (0~1)
// 음성 인식은 '일곱 시'를 '7시'로 적는다. 세는 말에 맞춰 한글로 되돌린다
const ONES = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'], PURE = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];
const spell = (s) => s.replace(/(\d{1,2})(?!\d)\s*(시|개|잔|명|살|번|마리)?/g, (_, d, u) => {
  const t = Math.floor(d / 10), o = d % 10;
  return +d === 0 ? `영${u || ''}` : u && t < 2 ? `${t ? (o ? '열' : '열 ') : ''}${PURE[o]}${o ? ' ' : ''}${u}` : `${t > 1 ? ONES[t] : ''}${t ? '십' : ''}${ONES[o]}${u || ' '}`;
});
const jamo = (s) => spell(s).replace(/[^가-힣0-9]/g, '').normalize('NFD');
function near(a, b) {
  a = jamo(a); b = jamo(b);
  if (!a || !b) return 0;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const q = [i];
    for (let j = 1; j <= b.length; j++) q[j] = Math.min(q[j - 1] + 1, p[j] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = q;
  }
  return 1 - p[b.length] / Math.max(a.length, b.length);
}
const PASS = 0.78;

/* ───────── 복습 (간격 반복) ───────── */
const BOX = [1, 2, 4, 8, 16, 30];
const TXT = Object.values(TEXTS).flat();
function item(id) {
  if (id.startsWith('qa:')) { const x = qaOf(id); return x && { ...x.it, id }; }
  if (id.startsWith('fix:')) { const f = FIXES[+id.slice(4)]; return f ? { id, ko: f[1], en: f[0], alts: [f[1]] } : null; }
  if (id.startsWith('mine:')) { const m = S.mine.find((x) => x.id === id); return m && m.ko ? { id, ko: m.ko, en: m.en, alts: [m.ko] } : null; }
  if (id.startsWith('txt:')) { const t = TXT[+id.slice(4)]; return t ? { id, ko: Y(t[1]), en: t[0], alts: [Y(t[1])], text: true } : null; }
  const [sid, i, l] = id.split(':'), s = SCENES.find((x) => x.id === sid), t = s && s.turns[i];
  return t && t[l] ? line(s, +i, +l) : null;
}
// 한 문장: 같은 질문의 세 답은 어느 것을 말해도 맞다
function line(s, i, l) { const t = s.turns[i], a = t[l + 1] && l <= 3 ? t[l + 1] : t[2]; return { id: `${s.id}:${i}:${l}`, ko: Y(a[0]), en: a[1], alts: t.slice(2).map((x) => Y(x[0])), ask: t[0], sit: t[0] ? '' : s.intro }; }
function grade(id, ok) {
  const r = S.srs[id] || { b: 0 };
  if (!S.srs[id]) r.b = ok ? 1 : 0;
  else if (!ok) r.b = Math.max(0, r.b - 2);
  else if (r.due <= day()) r.b = Math.min(BOX.length - 1, r.b + 1);
  r.due = plus(BOX[r.b]);
  S.srs[id] = r; save();
}
const due = () => Object.keys(S.srs).filter((id) => S.srs[id].due <= day() && item(id)).sort((a, b) => (S.srs[a].due < S.srs[b].due ? -1 : 1));

/* ───────── 튜터 노트: 틀린 것을 기록하고 다시 시킨다 ───────── */
// miss[id] = { n: 틀린 횟수, ok: 그 뒤 연속으로 맞힌 횟수, k: 종류별 횟수, tags: 실수 유형, got: 최근에 한 말 }
// log = [시각, id, 종류, 유형] 최근 400개. 서로 다른 날 두 번 맞히면 약점 목록에서 빠진다(okd = 마지막으로 맞힌 날).
const wordsOf = (s) => s.replace(/[.,!?~…"'“”]/g, '').split(/\s+/).filter(Boolean);
const PART = /(에서|으로|이랑|하고|한테|부터|까지|은|는|이|가|을|를|에|도|로|와|과|랑|의|께|만)$/;
// 정답과 실제로 한 말을 비교해 어떤 종류의 실수인지 추정한다 (음성 인식 오류도 섞이므로 힌트일 뿐)
function tagOf(right, got) {
  const c = wordsOf(spell(right)), h = wordsOf(spell(got || '')), hs = h.join(''), cs = c.join('');
  if (!hs || cs === hs) return [];
  if (c.length === h.length && c.slice().sort().join() === h.slice().sort().join()) return ['order'];
  const tags = new Set(), gone = hs.length < cs.length * 0.8 ? 'missing' : 'word';
  const lc = c[c.length - 1], lh = h[h.length - 1];
  if (!hs.endsWith(lc)) tags.add(lc[0] === lh[0] ? 'ending' : gone);
  for (const w of c.slice(0, -1)) {
    if (hs.includes(w)) continue;
    const stem = w.replace(PART, '');
    tags.add(stem && h.some((x) => x !== w && x.replace(PART, '') === stem) ? 'particle' : gone);
  }
  return [...tags];
}
// 통과는 했지만 끝말(시제)이나 조사가 달랐는가. 조사를 빼고 말하는 건 자연스러우므로 지적하지 않는다
function nearSlip(right, got) {
  const c = wordsOf(spell(right)), h = wordsOf(spell(got)), t = tagOf(right, got);
  if (c.length !== h.length || t.length !== 1 || !['ending', 'particle'].includes(t[0])) return '';
  return t[0] === 'particle' && c.every((w, i) => w === h[i] || w.replace(PART, '') === h[i]) ? '' : t[0];
}
const TIP = {
  ending: ['Sentence endings', 'The last word carries the tense and the feeling: 먹어요, 먹었어요, 먹고 싶어요. Say the last word slowly.'],
  particle: ['Little markers', 'The small tags after a word changed (은/는, 이/가, 을/를, 에/에서). They show who does what, and where.'],
  order: ['Word order', 'Right words, different order. In Korean the verb goes last.'],
  missing: ['Dropped words', 'A word went missing. Short is fine with friends, but say the whole line here once.'],
  word: ['Different words', 'A word was swapped for another one. Listen once, then copy it exactly.'],
  ear: ['Listening', 'You needed to read the question to understand it. Try with your ears first.'],
  peek: ['Looking too early', 'You opened the answer before trying. Say something first, even if it is wrong.'],
};
const HARD = ['say', 'build', 'choose', 'show', 'qa', 'fix'];
const KIND = { say: 'said it differently', build: 'built it differently', choose: 'picked the wrong one', show: 'looked at the answer', qa: 'wrong answer to a question', fix: 'small fix', near: 'almost right' };
function slip(id, k, got = '', right = '', count = true) {
  if (!id) return;
  const m = S.miss[id] = S.miss[id] || { n: 0, ok: 0, k: {}, tags: {}, got: [] };
  m.k[k] = (m.k[k] || 0) + 1; m.last = Date.now();
  if (HARD.includes(k) && count) { m.n++; m.ok = 0; m.okd = ''; }
  const tags = k === 'show' ? ['peek'] : k === 'ear' ? ['ear'] : right && got ? tagOf(right, got) : [];
  tags.forEach((t) => (m.tags[t] = (m.tags[t] || 0) + 1));
  if (got) m.got = [got, ...m.got.filter((g) => g !== got)].slice(0, 3);
  S.log = [...S.log, [Date.now(), id, k, tags.join(',')]].slice(-400);
  save();
}
function nailed(id) {
  const m = S.miss[id];
  if (!m || !m.n || m.ok >= 2 || m.okd === day()) return;
  m.ok++; m.okd = day();
  if (m.ok === 2) S.log = [...S.log, [Date.now(), id, 'fixed', '']].slice(-400);
  save();
}
const todo = () => weak().filter((id) => S.miss[id].okd !== day()); // 오늘 아직 못 맞힌 약점
const weak = () => Object.keys(S.miss).filter((id) => S.miss[id].n && S.miss[id].ok < 2 && item(id)).sort((a, b) => S.miss[b].n - S.miss[a].n || S.miss[b].last - S.miss[a].last);
// 최근 30일에 가장 많이 나온 실수 유형
function habits() {
  const from = Date.now() - 30 * 864e5, n = {};
  S.log.forEach(([t, , , g]) => { if (t >= from && g) g.split(',').forEach((x) => (n[x] = (n[x] || 0) + 1)); });
  return Object.entries(n).filter(([k, c]) => c > 1 && TIP[k]).sort((a, b) => b[1] - a[1]); // 한 번은 버릇이 아니다
}

/* ───────── 질문에 맞는 답 고르기 ───────── */
const qaOf = (id) => { const [, sid, i] = id.split(':'), s = SCENES.find((x) => x.id === sid), t = s && s.turns[+i]; return t ? { id, s, i: +i, q: t[0], qen: t[1], it: line(s, +i, S.lvl || 2) } : null; };
const asked = (x) => !!(S.asked[x.id] || S.done[x.s.id]);
// 오답 보기 둘: 이 질문에 답이 될 수 없는 주제에서, 서로 다른 주제로
function wrongFor(x) {
  const no = (CLASH[x.id.slice(3)] || '').split(' '), used = new Set(no), out = [];
  for (const k of shuffle(Object.keys(ASIDE))) {
    const y = qaOf(`qa:${k}`);
    if (out.length === 2) break;
    if (y.s.id === x.s.id || used.has(ASIDE[k]) || x.it.alts.includes(y.it.ko)) continue;
    used.add(ASIDE[k]); out.push(y);
  }
  return out;
}
const qaAll = () => SCENES.filter((s) => !s.open).flatMap((s) => s.turns.map((_, i) => qaOf(`qa:${s.id}:${i}`)));

/* ───────── 한 문장 말하기 (대화·복습·레벨 확인 공용) ───────── */
// done(ok, 말한 문장): 힌트 없이 했으면 ok = true
function practice(it, { label = 'You want to say', buildOnly = false, next = 'Next', after = '' }, done) {
  const dock = $('#dock');
  let clean = true, over = false, tries = 0, slipped = false, pend = null, tip = '';
  // 한 번 연습에서 여러 번 틀려도 틀린 횟수는 1로 센다
  const oops = (k, got = '', right = it.ko) => { slip(it.id, k, got, k === 'choose' ? '' : right, !slipped); slipped = true; };
  const flush = () => { if (pend) { oops('say', ...pend); pend = null; } }; // '내 말도 맞아요'를 누르면 기록하지 않는다
  const alive = () => dock.dataset.run === run;
  const run = dock.dataset.run = String(Math.random());
  const head = `<div><div class="dim note">${label}</div><div class="cue">${esc(it.en)}</div></div>`;
  const put = (h) => { dock.className = 'dock'; dock.innerHTML = h; dock.scrollTop = 0; toEnd(); };
  const on = (q, f) => { const b = $(q, dock); if (b) b.onclick = f; };

  function ask(msg = '') {
    if (buildOnly || S.quiet || !SR) return build();
    put(`${head}${msg}
      <button class="btn hot" id="pMic">🎤 Say it in Korean</button>
      <div class="btns"><button class="btn soft" id="pBuild">🧩 Build it</button><button class="btn soft" id="pShow">👀 Show me</button></div>`);
    on('#pMic', mic); on('#pBuild', build); on('#pShow', show);
  }
  // 정답을 끝말까지 다 말했으면 더 기다리지 않는다. 짧은 답은 긴 답의 앞부분일 수 있어서 기다린다
  const enough = (list) => { const end = jamo(it.ko).slice(-5); return list.some((h) => near(h, it.ko) >= 0.92 && jamo(h).endsWith(end)); };
  async function mic() {
    const b = $('#pMic', dock);
    if (b.classList.contains('rec')) { if (endRec) { b.textContent = 'One moment…'; endRec(); } return; }
    flush();
    const old = b.textContent;
    b.classList.add('rec'); b.textContent = "✋ Tap when I'm done";
    $('#pHear', dock)?.remove();
    const say = document.createElement('div'); say.id = 'pHear'; say.className = 'note hear'; say.innerHTML = '🎤 Listening. Take your time, pauses are fine.';
    (b.closest('.foot') || b).before(say); toEnd();
    let heard;
    try { heard = await listen({ enough, onText: (t) => { say.innerHTML = `🎤 So far: ${ko(t)}`; toEnd(); } }); } catch (e) {
      if (!alive()) return;
      return ask(`<div class="note no">${e.message === 'not-allowed' ? 'The microphone is blocked. Allow it in your browser settings, or build the sentence instead.' : 'Voice recognition needs internet. You can build the sentence instead.'}</div>`);
    }
    if (!alive()) return;
    if (!heard) { if (b.isConnected) { b.classList.remove('rec'); b.textContent = old; say.remove(); } return; }
    if (!heard.length) return ask('<div class="note no">I couldn\'t hear anything. Tap the button and try once more.</div>');
    const best = heard.flatMap((h) => it.alts.map((a) => [near(h, a), h, a])).sort((a, b) => b[0] - a[0])[0];
    if (best[0] >= PASS) {
      const t = nearSlip(best[2], best[1]);
      if (t) { slip(it.id, 'near', best[1], best[2]); slipped = true; tip = `<div class="note no">I heard: ${ko(best[1])}<br>${t === 'ending' ? 'Good. Just check the ending' : 'Good. Just check the little marker'}: ${ko(best[2])}</div>`; }
      return win(best[1]);
    }
    tries++; pend = [best[1], best[2]];
    put(`${head}<div class="note no">I heard: ${ko(best[1], '')}<br>${best[0] > 0.5 ? 'Very close! Once more?' : "That's not the line I know, but it may still be right."}</div>
      <div class="foot"><button class="btn hot" id="pMic">🎤 Try again</button>
      <div class="btns"><button class="btn soft" id="pShow">👀 Show me</button><button class="btn soft" id="pMine">Mine works too</button></div></div>`);
    on('#pMic', mic); on('#pShow', show);
    on('#pMine', () => { pend = null; win(best[1], true); });
  }
  function show() {
    stopRec(); clean = false; flush(); oops('show');
    put(`${head}<div class="row">${ear(it.ko)}<div class="grow big">${ko(it.ko)}</div></div>
      <div class="note dim">Listen, then say it out loud without looking.</div>
      <div class="foot"><div class="btns">${SR && !S.quiet ? '<button class="btn hot" id="pMic">🎤 Say it</button>' : ''}<button class="btn soft" id="pSaid">I said it</button></div></div>`);
    speak(it.ko); on('#pMic', mic); on('#pSaid', () => win());
  }
  function build() {
    stopRec();
    const words = it.ko.split(/\s+/);
    if (words.length < 3) return choose();
    const extra = shuffle(SCENES.flatMap((s) => s.turns.flatMap((t) => t[3][0].split(/\s+/)))).filter((w, i, a) => !words.includes(w) && a.indexOf(w) === i && w.length > 1).slice(0, 2);
    const bank = shuffle([...words, ...extra]), picked = [];
    put(`${head}<div class="ans" lang="ko" id="pAns"></div><div class="bank" lang="ko" id="pBank">${bank.map((w, k) => `<button class="tile" data-k="${k}">${esc(w)}</button>`).join('')}</div>
      <div class="foot"><div class="note no hidden" id="pMsg"></div>
      <div class="btns"><button class="btn soft" id="pShow">👀 Show me</button><button class="btn" id="pCheck" disabled>Check</button></div></div>`);
    if (words.length > 5) dock.classList.add('many');
    const draw = (off = []) => {
      $('#pAns', dock).innerHTML = picked.map((k, i) => `<button class="tile ${off.includes(i) ? 'off' : ''}" data-i="${i}">${esc(bank[k])}</button>`).join('');
      $$('#pBank .tile', dock).forEach((b) => b.classList.toggle('gone', picked.includes(+b.dataset.k)));
      $$('#pAns .tile', dock).forEach((b) => (b.onclick = () => { picked.splice(+b.dataset.i, 1); draw(); }));
      $('#pCheck', dock).disabled = !picked.length;
      if (!off.length) $('#pMsg', dock).classList.add('hidden');
    };
    $$('#pBank .tile', dock).forEach((b) => (b.onclick = () => { picked.push(+b.dataset.k); draw(); }));
    on('#pShow', buildOnly ? () => lose() : show);
    on('#pCheck', () => {
      const mine = picked.map((k) => bank[k]);
      if (mine.join(' ') === words.join(' ')) return win();
      tries++; oops('build', mine.join(' ')); if (!buildOnly || tries < 2) chime(false);
      if (buildOnly && tries > 1) return lose();
      if (tries > 1) clean = false;
      draw(mine.map((w, i) => (w === words[i] ? -1 : i)).filter((i) => i >= 0).concat(mine.length < words.length ? [99] : []));
      const msg = $('#pMsg', dock), sameWords = mine.slice().sort().join() === words.slice().sort().join();
      msg.textContent = sameWords ? 'Right words! Check the order. The verb usually goes last.' : mine.length < words.length ? 'Something is missing.' : 'Not quite. Check the highlighted words.';
      msg.classList.remove('hidden');
    });
    draw();
  }
  function choose() {
    const others = shuffle(SCENES.flatMap((s) => s.turns.map((t) => t[2]))).filter((a) => !it.alts.includes(Y(a[0])) && a[1] !== it.en).slice(0, 2).map((a) => Y(a[0]));
    put(`${head}${shuffle([it.ko, ...others]).map((o) => `<button class="opt" lang="ko" data-o="${esc(o)}">${esc(o)}</button>`).join('')}`);
    $$('.opt', dock).forEach((b) => (b.onclick = () => { if (b.dataset.o === it.ko) return win(); clean = false; oops('choose', b.dataset.o); chime(false); b.classList.add('off'); b.disabled = true; }));
  }
  const lose = () => finish(false);
  const win = (heard, own) => finish(true, heard, own);
  // good: 결국 해냈는가(화면), ok: 도움 없이 했는가(복습 간격)
  function finish(good, heard, own) {
    if (over) return; over = true; stopRec();
    if (!own) flush();
    const ok = good && clean && tries < 2;
    if (ok && it.id && !slipped) nailed(it.id);
    const t = buildOnly && !good ? "Here's how to say it" : own ? 'Nice. Compare it with this one' : good ? shuffle(['Perfect!', 'You got it!', 'Natural!', 'Well said!'])[0] : 'Now you know it';
    put(`<div class="tagline">${good ? '✅ ' : '💡 '}${t}</div><div class="row">${ear(it.ko)}<div class="grow"><div class="big">${ko(it.ko)}</div><small>${esc(it.en)}</small></div></div>${tip}${after}<div class="foot"><button class="btn" id="pNext">${next}</button></div>`);
    if (good) dock.classList.add('ok');
    answerFx(good, it.ko);
    on('#pNext', () => { hush(); done(ok, own ? heard : it.ko); });
  }
  ask();
}
const toEnd = () => { const l = $('#log'); requestAnimationFrame(() => { l.scrollTop = l.scrollHeight; }); };

/* ───────── 전체 화면 틀 ───────── */
let onQuiet = null, session = 0;
function openTalk() {
  session++;
  $('#talk').classList.remove('hidden'); $('#log').innerHTML = ''; $('#dock').innerHTML = ''; $('#dock').className = 'dock'; $('#dock').dataset.run = '';
  bar(0); quietBtn(); return session;
}
function closeTalk() { session++; if (stopListening) stopListening(true); stopRec(); hush(); $('#dock').dataset.run = ''; $('#talk').classList.add('hidden'); onQuiet = null; show(view); }
const bar = (f) => { $('#tBar').style.width = `${Math.round(f * 100)}%`; };
function quietBtn() {
  const b = $('#tQuiet'); b.classList.toggle('hidden', !SR || !onQuiet);
  b.textContent = S.quiet ? '🤫 Not speaking' : '🎤 Speaking'; b.classList.toggle('on', S.quiet);
}
$('#tQuiet').onclick = () => { S.quiet = !S.quiet; save(); quietBtn(); stopRec(); if (onQuiet) onQuiet(); };
$('#tClose').onclick = closeTalk;
const add = (h) => { $('#log').insertAdjacentHTML('beforeend', h); toEnd(); };

/* ───────── 대화 ───────── */
const LV = ['', 'Short', 'With a reason', 'Full story'];
// 오늘 하다 만 대화 (전화가 오거나 앱을 닫아도 그 자리에서 이어진다)
const halfway = (s) => (S.part && S.part.id === s.id && S.part.d === day() && S.part.lvl === (S.lvl || 2) && S.part.i > 0 && S.part.i < s.turns.length ? S.part : null);
function startScene(s) {
  const lvl = S.lvl || 2, p = halfway(s);
  let i = p ? p.i : 0, waiting = false; const res = p ? p.res.slice() : [], lines = p ? p.lines.slice() : [];
  onQuiet = () => { if (waiting) step(); };
  openTalk();
  add(`<div class="setting"><div class="ico">${s.icon}</div><b>${esc(s.title)}</b><small>${esc(s.intro)}</small>${s.open ? '<div class="tagline">You start this one</div>' : ''}</div>`);
  const step = () => {
    waiting = true;
    const it = line(s, i, lvl);
    const longer = lvl < 3 ? line(s, i, lvl + 1) : null, shorter = lvl > 1 ? line(s, i, lvl - 1) : null;
    const alt = [[longer, 'Longer'], [shorter, 'Shorter']].filter((x) => x[0]).map(([x, n]) => `<div class="row">${ear(x.ko)}<div class="grow"><small>${n}</small><div>${ko(x.ko)}</div><small>${esc(x.en)}</small></div></div>`).join('');
    practice(it, { after: `<details><summary>Other ways to say it</summary><div class="more">${alt}</div></details>` }, (ok, said) => {
      waiting = false;
      res.push(ok); grade(it.id, ok);
      meBub(said); lines.push(said);
      i++; S.part = { id: s.id, d: day(), lvl, i, res, lines }; save(); bar(i / s.turns.length);
      if (i < s.turns.length) them(); else finish();
    });
  };
  const meBub = (t) => add(`<div class="bub me"><div class="ko">${ko(t)}</div></div>`);
  const themBub = (t) => {
    if (!t[0]) return; // 내가 먼저 말하는 차례
    add(`<div class="bub them"><div class="who">${esc(s.who)}</div><div class="ko">${ko(t[0])}</div><small class="hidden" data-en>${esc(t[1])}</small>
      <div class="mini"><button data-ear="${esc(t[0])}" data-voice="${s.voice}">🔊 Again</button><button data-show>See English</button></div></div>`);
    const b = $$('[data-show]', $('#log')).pop();
    b.onclick = () => { $('[data-en]', b.closest('.bub')).classList.remove('hidden'); b.remove(); };
  };
  const them = () => {
    themBub(s.turns[i]); step(); if (s.turns[i][0]) later(s.turns[i][0], s.voice, 300);
  };
  const finish = () => {
    S.done[s.id] = (S.done[s.id] || 0) + 1; S.part = null;
    const good = res.filter(Boolean).length;
    S.runs = [...S.runs, [lvl, good / res.length]].slice(-2); mark('talk');
    onQuiet = null; quietBtn();
    const two = S.runs.length === 2 && S.runs.every((r) => r[0] === lvl);
    const up = two && lvl < 3 && S.runs.every((r) => r[1] >= 0.75), down = two && lvl > 1 && S.runs.every((r) => r[1] <= 0.25);
    if (s.end) { themBub(s.end); later(s.end[0], s.voice, 300); }
    add(patternCard(s));
    const d = $('#dock'); d.className = 'dock ok'; d.dataset.run = '';
    d.innerHTML = `<div class="cue">${s.open ? 'You started a conversation in Korean.' : 'You just had a conversation in Korean.'}</div>
      <div class="note">${good === res.length ? 'Every line without help.' : good ? `${good} of ${res.length} lines without help. The others come back in Review.` : 'You said every line. They come back in Review, and they get easier each time.'}</div>
      ${up || down ? `<button class="btn soft" id="fLvl">${up ? `Ready for more? Switch to “${LV[lvl + 1]}”` : `Too much? Switch to “${LV[lvl - 1]}”`}</button>` : ''}
      <button class="btn" id="fGo">Done</button>`;
    if ($('#fLvl')) $('#fLvl').onclick = (e) => { S.lvl = lvl + (up ? 1 : -1); S.runs = []; save(); e.target.remove(); toast(`Your answers will now be: ${LV[S.lvl]}`); };
    $('#fGo').onclick = () => { view = 'today'; closeTalk(); };
    toEnd();
  };
  lines.forEach((t, k) => { themBub(s.turns[k]); meBub(t); }); bar(i / s.turns.length);
  them();
}
const patternCard = (s) => `<div class="card"><div class="tagline">Pattern from this conversation</div><div class="big">${ko(s.p[0])}</div><b>${esc(s.p[1])}</b><div class="note">${esc(s.p[2])}</div>
  ${s.p[3].map(([k, e]) => `<div class="row">${ear(k)}<div class="grow"><div>${ko(k)}</div><small>${esc(e)}</small></div></div>`).join('')}</div>`;

/* ───────── 실제로 말하기 ───────── */
async function share(text) {
  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Copied. Paste it into your chat.'); } return true; }
  catch (e) { if (e.name !== 'AbortError') toast('Could not share. Please try again.'); return false; }
}
function said() { S.said++; mark('said'); toast(`That's real Korean, line no. ${S.said}! 🎉`); show(view); }

/* ───────── 매일 보내는 말을 한국어로 ───────── */
// 오늘의 첫마디: 먼저 말을 거는 문장만, 묶음을 돌아가며 고른다 (대답하는 말은 목록에만 둔다)
const OPEN = Array.from({ length: Math.max(...OPENERS.map((k) => TEXTS[k].length)) }, (_, n) => OPENERS.map((k) => TEXTS[k][n])).flat().filter(Boolean).map((t) => TXT.indexOf(t));
const freshFirst = () => [...OPEN.filter((i) => !S.srs[`txt:${i}`]), ...shuffle(OPEN.filter((i) => S.srs[`txt:${i}`]))];
function txtOf() {
  if (!S.texts || S.texts.d !== day() || !OPEN.includes(S.texts.i)) { S.texts = { d: day(), i: freshFirst()[0] }; save(); }
  return S.texts.i;
}
async function sendText(i) {
  const id = `txt:${i}`;
  if (!await share(Y(TXT[i][1]))) return;
  if (!S.srs[id]) { S.srs[id] = { b: 0, due: plus(1) }; save(); }
  mark('text');
}
const textRow = (t, i, send = true) => `<div class="row">${ear(Y(t[1]))}<div class="grow"><small>${esc(t[0])}</small><div class="mid">${ko(Y(t[1]))}</div>${t[2] ? `<small>${esc(t[2])}</small>` : ''}</div>${send ? `<button class="ear" data-send="${i}" aria-label="Send in Korean">💬</button>` : ''}</div>`;
const bindSend = (r) => $$('[data-send]', r).forEach((b) => (b.onclick = () => sendText(+b.dataset.send)));
/* ───────── 짧은 문제 묶음 (작은 실수 · 질문에 답하기 · 약점 연습) ───────── */
// one(x, done(맞힘)): 문제 하나를 log와 dock에 그린다
function drill(list, one, { title = 'Done', speak: talk = false } = {}) {
  let i = 0, good = 0, cur = 0; const me = openTalk();
  const go = () => {
    const d = $('#dock'); d.className = 'dock'; d.dataset.run = ''; bar(i / list.length);
    if (i >= list.length) {
      onQuiet = null; quietBtn(); mark('review'); d.classList.add('ok');
      const w = weak().length;
      d.innerHTML = `<div class="cue">${title}</div><div class="note">${good} of ${list.length} right.${w ? ` ${w} ${w === 1 ? 'line is' : 'lines are'} in your tutor notes.` : ''}</div><button class="btn" id="xEnd">Close</button>`;
      $('#xEnd').onclick = closeTalk; return;
    }
    const k = ++cur;
    one(list[i], (hit) => { if (k !== cur || session !== me) return; if (hit) good++; i++; go(); }, i);
  };
  onQuiet = talk ? go : null; quietBtn();
  go();
}
const head = (ico, b, small = '') => `<div class="setting"><div class="ico">${ico}</div><b>${b}</b>${small}</div>`;
function fixQ(n, done, i, len) {
  const [en, ok, no, why] = FIXES[n], id = `fix:${n}`, d = $('#dock');
  $('#log').innerHTML = head('🔎', 'Which one is right?', `<small>${i + 1} of ${len}</small>`);
  d.innerHTML = `<div class="cue">${esc(en)}</div>${shuffle([ok, no]).map((o) => `<button class="opt" lang="ko" data-o="${esc(o)}">${esc(o)}</button>`).join('')}`;
  $$('.opt', d).forEach((b) => (b.onclick = () => {
    const hit = b.dataset.o === ok;
    if (hit) nailed(id); else slip(id, 'fix', no, ok);
    d.className = `dock${hit ? ' ok' : ''}`;
    d.innerHTML = `<div class="tagline">${hit ? '✅ Right' : '💡 It’s this one'}</div><div class="row">${ear(ok)}<div class="grow"><div class="big">${ko(ok)}</div><small>${esc(en)}</small></div></div><div class="note">${esc(why)}</div><div class="foot"><button class="btn" id="xNext">Next</button></div>`;
    answerFx(hit, ok); $('#xNext').onclick = () => { hush(); done(hit); };
  }));
}
// 질문을 귀로 듣고 맞는 답을 고른다. 글자를 열어 봤으면 듣기 약점으로 기록
function qaQ(x, done, i, len) {
  const d = $('#dock'), right = x.it.ko, fresh = !asked(x);
  const wrong = wrongFor(x);
  let peek = false;
  $('#log').innerHTML = head('❓', `${esc(x.s.who)} says`, `<small>${fresh ? 'New · ' : ''}${i + 1} of ${len} · ${esc(x.s.title)}</small>
    <button class="btn soft" id="qEar">🔊 Hear it again</button><div class="big ${fresh ? '' : 'hidden'}" id="qTxt">${ko(x.q)}</div>${fresh ? '' : '<button class="link" id="qPeek">Show the words</button>'}`);
  const hear = () => speak(x.q, x.s.voice);
  $('#qEar').onclick = hear;
  if (!fresh) $('#qPeek').onclick = (e) => { peek = true; $('#qTxt').classList.remove('hidden'); e.target.remove(); };
  later(x.q, x.s.voice, 300);
  const opts = shuffle([{ ko: right }, ...wrong.map((y) => ({ ko: y.it.ko, y }))]);
  d.innerHTML = `<div class="dim note">Pick the best answer</div>${opts.map((o, k) => `<button class="opt" lang="ko" data-k="${k}">${esc(o.ko)}</button>`).join('')}`;
  $$('.opt', d).forEach((b) => (b.onclick = () => {
    const o = opts[+b.dataset.k], hit = o.ko === right;
    S.asked[x.id] = 1; save();
    if (peek) slip(x.id, 'ear');
    if (!hit) slip(x.id, 'qa', o.ko); else if (!peek && !fresh) nailed(x.id);
    d.className = `dock${hit ? ' ok' : ''}`;
    d.innerHTML = `<div class="tagline">${hit ? (fresh ? '✅ Right' : peek ? '✅ Right. Next time, try it by ear first' : '✅ Right, and by ear!') : '💡 Not that one'}</div>
      ${hit ? '' : `<div class="note no">${ko(o.ko)} fits a different line:<br>“${esc(o.y.qen)}”</div>`}
      <div class="row">${ear(right)}<div class="grow"><div class="big">${ko(right)}</div><small>${esc(x.it.en)}</small></div></div>
      <div class="row">${ear(x.q, x.s.voice)}<div class="grow"><small>They said</small><div>${ko(x.q)}</div><small>${esc(x.qen)}</small></div></div>
      <div class="foot"><div class="btns">${SR && !S.quiet ? '<button class="btn soft" id="qSay">🎤 Now say it</button>' : ''}<button class="btn" id="qNext">Next</button></div></div>`;
    answerFx(hit, right);
    $('#qNext').onclick = () => { hush(); done(hit); };
    if ($('#qSay')) $('#qSay').onclick = () => { hush(); practice(x.it, { label: 'Answer out loud' }, (ok) => { grade(x.it.id, ok); done(hit); }); };
  }));
}
function startFixes() {
  const bad = weak().filter((id) => id.startsWith('fix:')).map((id) => +id.slice(4));
  const list = shuffle([...bad, ...shuffle(FIXES.map((_, n) => n)).filter((n) => !bad.includes(n))].slice(0, 6));
  drill(list, (n, done, i) => fixQ(n, done, i, list.length));
}
function startQA() {
  // 틀렸던 것 → 만나 본 질문 → 새 질문은 셋까지(글자를 먼저 보여 준다)
  const bad = todo().filter((id) => id.startsWith('qa:')).slice(0, 4).map(qaOf), rest = shuffle(qaAll().filter((x) => !bad.some((b) => b.id === x.id)));
  const known = [...bad, ...rest.filter(asked)], fresh = rest.filter((x) => !asked(x));
  const old = known.slice(0, 8 - Math.min(3, fresh.length)), list = [...shuffle(old), ...fresh.slice(0, Math.max(3, 5 - old.length))];
  drill(list, (x, done, i) => qaQ(x, done, i, list.length), { title: 'Questions done' });
}
// 튜터처럼: 자주 틀린 것만 모아서, 지난번에 한 말을 보여 주고 다시 시킨다
function startCoach() {
  const list = (todo().length ? todo() : weak()).slice(0, 8);
  if (!list.length) return toast('Nothing to work on. Nice!');
  drill(list, (id, done, i) => {
    if (id.startsWith('fix:')) return fixQ(+id.slice(4), done, i, list.length);
    if (id.startsWith('qa:')) return qaQ(qaOf(id), done, i, list.length);
    const it = item(id), m = S.miss[id];
    $('#log').innerHTML = head('🎯', `${i + 1} of ${list.length}`, `${it.ask ? `<small>Someone asks you:</small><div class="big">${ko(it.ask)}</div>` : it.sit ? `<small>${esc(it.sit)}</small>` : ''}${m.got[0] ? `<small class="got">Last time: ${ko(m.got[0])}</small>` : `<small class="got">Missed ${m.n} ${m.n === 1 ? 'time' : 'times'}</small>`}`);
    practice(it, { label: it.ask ? 'Answer' : 'Say it' }, (ok) => { grade(id, ok); done(ok); });
  }, { title: 'Tutor session done', speak: true });
}
// 튜터 노트: 패턴과 자주 틀리는 문장
function notes() {
  const w = weak(), h = habits().slice(0, 3), week = Date.now() - 7 * 864e5;
  const slips = S.log.filter(([t, , k]) => t >= week && HARD.includes(k)).length, fixed = S.log.filter(([t, , k]) => t >= week && k === 'fixed').length;
  const row = (id) => {
    const m = S.miss[id], it = item(id), q = id.startsWith('qa:') ? qaOf(id) : null, f = id.startsWith('fix:') ? FIXES[+id.slice(4)] : null;
    const kinds = Object.keys(m.k).filter((k) => KIND[k]).map((k) => KIND[k]).join(', ');
    return `<div class="row nrow">${ear(it.ko)}<div class="grow">${q ? `<small>${ko(q.q)}</small>` : ''}<div class="mid">${ko(it.ko)}</div><small>${esc(it.en)}</small>
      ${f ? `<small class="got">Not: ${ko(f[2])}</small>` : m.got[0] ? `<small class="got">${q ? 'You picked' : 'You'}: ${ko(m.got[0])}</small>` : ''}<small class="dim">${esc(kinds)}</small></div><span class="tally">×${m.n}</span></div>`;
  };
  sheet(`<h2>Tutor notes</h2><p class="dim">${slips || fixed ? `This week: ${slips} ${slips === 1 ? 'slip' : 'slips'} noted, ${fixed} fixed.` : 'Every slip you make is noted here, so practice can focus on it.'}</p>
    ${h.length ? `<div class="card"><div class="tagline">What keeps happening</div>${h.map(([t, n]) => `<div><b>${TIP[t][0]}</b> <span class="dim">· ${n}×</span><div class="note">${TIP[t][1]}</div></div>`).join('')}</div>` : ''}
    ${w.length ? `<div class="card"><div class="tagline">Lines to work on</div>${w.slice(0, 15).map(row).join('')}</div><button class="btn hot" id="nGo">🎯 Work on these (${Math.min(8, w.length)})</button>` : '<div class="card"><b>No tricky lines right now.</b><div class="note">A line leaves this list after you get it right on two different days.</div></div>'}
    <button class="btn soft" data-x>Close</button>`);
  if ($('#nGo')) $('#nGo').onclick = () => { closeSheet(); startCoach(); };
}

/* ───────── 흘려듣기 ───────── */
// 손 안 대고 듣기: 상대 말 → 대답 → 영어 뜻 → 한 번 더. 해 본 대화와 오늘 대화에서만
function speakEn(text) {
  return new Promise((res) => {
    const v = TTS && speechSynthesis.getVoices().find((x) => /^en/i.test(x.lang));
    if (!v) return setTimeout(res, 1800); // 영어 음성이 없으면 화면으로 읽을 시간만 준다
    hush();
    const u = keep = new SpeechSynthesisUtterance(text); u.lang = v.lang; u.voice = v;
    const t = setTimeout(res, 2500 + text.length * 120);
    u.onend = u.onerror = () => { clearTimeout(t); res(); };
    speechSynthesis.speak(u);
  });
}
let stopListening = null;
function startListen() {
  const t = todayScene(), list = [t, ...shuffle(SCENES.filter((s) => s !== t && S.done[s.id]))].flatMap((s) => s.turns.map((_, i) => qaOf(`qa:${s.id}:${i}`)));
  const ask = (x) => (x.q ? speak(x.q, x.s.voice) : null); // 내가 먼저 말하는 차례에는 상대 말이 없다
  let i = 0, on = false, run = 0, lock = null, heard = 0; onQuiet = null; openTalk();
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const awake = (want) => {
    if (want && !lock && navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { if (on && !lock) lock = l; else l.release(); }).catch(() => {});
    if (!want && lock) { lock.release().catch(() => {}); lock = null; }
  };
  const draw = () => {
    const x = list[i]; bar((i + 1) / list.length);
    $('#log').innerHTML = head(x.s.icon, esc(x.s.title), `<small>${i + 1} of ${list.length}</small>`) + (x.q ? `<div class="bub them"><div class="who">${esc(x.s.who)}</div><div class="ko">${ko(x.q)}</div><small>${esc(x.qen)}</small></div>` : '') + `<div class="bub me"><div class="ko">${ko(x.it.ko)}</div><small>${esc(x.it.en)}</small></div>`;
    $('#lPlay').textContent = on ? '⏸ Pause' : '▶️ Play';
  };
  const loop = async (r) => {
    while (r === run) {
      const x = list[i]; draw();
      for (const f of [() => nap(300), () => ask(x), () => nap(x.q ? 500 : 0), () => speak(x.it.ko), () => nap(500), () => speakEn(`${x.qen} ${x.it.en}`.trim()), () => nap(500), () => ask(x), () => nap(x.q ? 500 : 0), () => speak(x.it.ko), () => nap(1500)]) { await f(); if (r !== run) return; }
      if (++heard === 4) mark('listen');
      i = (i + 1) % list.length;
    }
  };
  const play = () => { on = true; awake(true); loop(++run); };
  const pause = () => { on = false; run++; hush(); awake(false); draw(); };
  const jump = (d) => { i = (i + d + list.length) % list.length; run++; hush(); if (on) loop(run); else draw(); };
  const d = $('#dock');
  d.innerHTML = `<div class="note dim">Hands free: the line, the answer, the English, then once more. Keep the screen on and just listen.</div><div class="btns three"><button class="btn soft" id="lPrev">Back</button><button class="btn" id="lPlay"></button><button class="btn soft" id="lNext">Next</button></div>`;
  $('#lPlay').onclick = () => (on ? pause() : play()); $('#lPrev').onclick = () => jump(-1); $('#lNext').onclick = () => jump(1);
  stopListening = (close) => { if (close) { on = false; run++; awake(false); stopListening = null; } else if (on) pause(); };
  play();
}

/* ───────── 복습 ───────── */
function startReview(ids, title = 'Review done') {
  const list = ids.slice(0, 8); let i = 0, good = 0, waiting = false;
  onQuiet = () => { if (waiting) step(); };
  openTalk();
  const step = () => {
    if (i >= list.length) {
      onQuiet = null; quietBtn(); mark('review'); const d = $('#dock'); d.className = 'dock ok'; d.dataset.run = '';
      d.innerHTML = `<div class="cue">${title}</div><div class="note">${good} of ${list.length} from memory.</div><button class="btn" id="rEnd">Close</button>`; $('#rEnd').onclick = closeTalk; return;
    }
    waiting = true;
    const it = item(list[i]);
    $('#log').innerHTML = `<div class="setting"><div class="ico">🔁</div><b>${i + 1} of ${list.length}</b>${it.ask ? `<small>Someone asks you:</small><div class="big">${ko(it.ask)}</div>` : it.sit ? `<small>You talk first</small><div>${esc(it.sit)}</div>` : `<small>${it.text ? 'You talk first' : 'One of your own lines'}</small>`}${S.miss[it.id] && S.miss[it.id].got[0] && S.miss[it.id].ok < 2 ? `<small class="got">Last time: ${ko(S.miss[it.id].got[0])}</small>` : ''}</div>`;
    practice(it, { label: it.ask ? 'Answer' : 'You want to say' }, (ok) => { waiting = false; if (ok) good++; grade(it.id, ok); i++; bar(i / list.length); step(); });
  };
  step();
}

/* ───────── 첫 실행: 시작 레벨 ───────── */
function placement() {
  let i = 0, good = 0, miss = 0; onQuiet = null; openTalk();
  const end = () => {
    S.lvl = good <= 2 ? 1 : good <= 4 ? 2 : 3; S.runs = []; save();
    $('#log').innerHTML = '<div class="setting"><div class="ico">🌱</div><b>Your starting point</b></div>';
    const d = $('#dock'); d.className = 'dock ok'; d.dataset.run = '';
    d.innerHTML = `<div class="cue">${['', 'Short answers first', 'Answers with a reason', 'Full, natural answers'][S.lvl]}</div><div class="note">${['', "You'll answer in one short sentence and see how to stretch it.", "You can already say short sentences. Now we'll join them: because, but, if.", "You can build long sentences. Now we'll make them sound natural."][S.lvl]} You can change this any time in settings.</div><button class="btn" id="lGo">See today's conversation</button>`;
    $('#lGo').onclick = closeTalk;
  };
  const step = () => {
    if (i >= PLACEMENT.length || miss >= 2) return end();
    const [k, en] = PLACEMENT[i];
    $('#log').innerHTML = `<div class="setting"><b>Sentence ${i + 1} of ${PLACEMENT.length}</b><small>They get harder. It's fine not to know one.</small></div>`;
    practice({ ko: k, en, alts: [k] }, { label: 'Put this in Korean', buildOnly: true }, (ok) => { if (ok) good++; else miss++; i++; bar(i / PLACEMENT.length); step(); });
  };
  step();
}
function welcome() {
  $('#main').innerHTML = `<div class="col narrow"><div class="card hero"><div class="ico">👋</div><h2>You already understand more Korean than you speak.</h2><p>So this app skips the basics. You'll have one short conversation a day, all on your own. Often you're the one who starts it.</p>
    <button class="btn" id="wGo">Find my level (2 minutes)</button></div><button class="btn soft" id="wSkip">Skip and start in the middle</button></div>`;
  $('#wGo').onclick = placement; $('#wSkip').onclick = () => { S.lvl = 2; save(); show('today'); };
}

/* ───────── 탭 ───────── */
let view = 'today';
function todayScene() {
  const t = S.today, old = t && !t.v && !(S.part && S.part.d === day()) && (S.done[t.id] || 0) <= t.n; // 예전 방식으로 고른 대화는 아직 안 했으면 다시 고른다
  if (!t || t.d !== day() || old) {
    const least = Math.min(...SCENES.map((s) => S.done[s.id] || 0));
    const pool = SCENES.filter((s) => (S.done[s.id] || 0) === least), s = pool.find((x) => x.open) || pool[0]; // 먼저 말 거는 대화부터
    S.today = { d: day(), v: 2, id: s.id, n: S.done[s.id] || 0 }; save();
  }
  return SCENES.find((s) => s.id === S.today.id);
}
const V = {
  today() {
    if (!S.lvl) return welcome();
    const s = todayScene(), did = (S.done[s.id] || 0) > S.today.n, t = S.days[day()] || {}, n = due().length, w = todo().length, half = halfway(s), x = txtOf(), now = new Date(), mon = (now.getDay() + 6) % 7;
    const week = [0, 1, 2, 3, 4, 5, 6].map((k) => { const d = S.days[plus(k - mon)]; return `<div class="${d ? (d.said ? 'said' : 'did') : ''} ${k === mon ? 'now' : ''}"><i>${d ? (d.said ? '🗣' : '✓') : ''}</i>${'MTWTFSS'[k]}</div>`; }).join('');
    $('#main').innerHTML = `<div class="cols"><div class="col"><div class="card"><div class="week">${week}</div><small>${S.said ? `You've said <b>${S.said}</b> ${S.said === 1 ? 'line' : 'lines'} in real life so far.` : 'A dot fills when you practice. It turns orange when you use a line in real life.'}</small></div>
      <div class="card hero"><div class="row"><div class="ico">${s.icon}</div><div class="grow"><small>${did ? 'Done for today ✓' : `${s.open ? 'You start this one' : "Today's conversation"} · 3–5 min`}</small><h2>${esc(s.title)}</h2></div></div><p>${esc(s.intro)}</p><button class="btn" id="go">${half ? `Keep going (${half.i} of ${s.turns.length} done)` : did ? 'Do it again' : 'Start talking'}</button></div>
      ${n ? `<button class="scene" id="rev"><span class="ico">🔁</span><span class="grow"><b>Quick review</b><small>${n} ${n === 1 ? 'line is' : 'lines are'} ready to come back</small></span></button>` : ''}
      ${w ? `<button class="scene" id="coach"><span class="ico">🎯</span><span class="grow"><b>Your tricky lines</b><small>${w} ${w === 1 ? 'line' : 'lines'} to try again. 2 minutes.</small></span><span class="tally">${w}</span></button>` : ''}</div><div class="col">
      <div class="card"><div class="tagline">${t.said ? 'You used Korean today 🎉' : 'Start a conversation with this'}</div>${textRow(TXT[x], x, false)}
        <div class="btns"><button class="btn" id="tryT">🎤 Practice it</button><button class="btn soft" data-send="${x}">💬 Text it</button></div><button class="btn soft" id="said">I used it in real life</button></div>
      <button class="scene" id="allT"><span class="ico">💡</span><span class="grow"><b>More conversation starters</b><small>For home, friends, work and shops</small></span></button></div></div>`;
    $('#go').onclick = () => startScene(s); $('#said').onclick = said;
    bindSend($('#main')); $('#allT').onclick = () => { show('us'); $('#main').scrollTop = 0; }; $('#tryT').onclick = () => startReview([`txt:${x}`], 'Ready to use');
    if (n) $('#rev').onclick = () => startReview(due());
    if (w) $('#coach').onclick = startCoach;
  },
  scenes() {
    const list = (title, l) => `<h3 class="sec">${title}</h3><div class="grid">${l.map((s) => `<button class="scene" data-s="${s.id}"><span class="ico">${s.icon}</span><span class="grow"><b>${esc(s.title)}</b><small>${ko(s.p[0])}</small></span>${S.done[s.id] ? `<span class="tick">✓ ${S.done[s.id]}</span>` : ''}</button>`).join('')}</div>`;
    $('#main').innerHTML = `<h2>Pick a conversation</h2>` + list('🙋 You start it', SCENES.filter((s) => s.open)) + Object.entries(TOPICS).map(([k, t]) => list(`${t.icon} ${t.name}`, SCENES.filter((s) => s.topic === k && !s.open))).join('');
    $$('[data-s]').forEach((b) => (b.onclick = () => startScene(SCENES.find((s) => s.id === b.dataset.s))));
  },
  review() {
    const d = due(), all = Object.keys(S.srs).filter(item), got = SCENES.filter((s) => S.done[s.id]), w = weak(), h = habits();
    $('#main').innerHTML = `<div class="cols"><div class="col"><div class="card"><h2>${d.length ? `${d.length} ${d.length === 1 ? 'line' : 'lines'} ready` : all.length ? 'Nothing due today' : 'Nothing to review yet'}</h2><p class="dim">${d.length ? 'Lines come back just before you would forget them. Up to 8 at a time.' : all.length ? `You're keeping ${all.length} lines in memory. Want to practice anyway?` : 'Finish a conversation and its lines will show up here.'}</p>${all.length ? `<button class="btn" id="rGo">${d.length ? 'Start review' : 'Practice 8 lines'}</button>` : ''}</div></div><div class="col">
      <button class="scene" id="notes"><span class="ico">🎯</span><span class="grow"><b>Tutor notes</b><small>${w.length ? `${w.length} ${w.length === 1 ? 'line' : 'lines'} to work on${h[0] ? ` · mostly ${TIP[h[0][0]][0].toLowerCase()}` : ''}` : 'Your slips are noted here, so practice can focus on them.'}</small></span>${w.length ? `<span class="tally">${w.length}</span>` : ''}</button>
      <button class="scene" id="qa"><span class="ico">❓</span><span class="grow"><b>Answer the question</b><small>Hear a question, pick the answer that fits. 2 minutes.</small></span></button>
      <button class="scene" id="listen"><span class="ico">🎧</span><span class="grow"><b>Just listen</b><small>Hands free. Good for walks and dishes.</small></span></button>
      <button class="scene" id="fix"><span class="ico">🔎</span><span class="grow"><b>Small fixes</b><small>Two sentences, one is right. 1 minute.</small></span></button>
      ${got.length ? `<h3 class="sec">Patterns you've met</h3>${got.map((s) => `<details class="card"><summary>${ko(s.p[0])}</summary><div class="more"><b>${esc(s.p[1])}</b><div class="note">${esc(s.p[2])}</div>${s.p[3].map(([k, e]) => `<div class="row">${ear(k)}<div class="grow"><div>${ko(k)}</div><small>${esc(e)}</small></div></div>`).join('')}</div></details>`).join('')}` : ''}</div></div>`;
    $('#fix').onclick = startFixes; $('#qa').onclick = startQA; $('#notes').onclick = notes; $('#listen').onclick = startListen;
    if (all.length) $('#rGo').onclick = () => startReview(d.length ? d : shuffle(all));
  },
  us() {
    const cats = [...OPENERS, ...Object.keys(TEXTS).filter((k) => !OPENERS.includes(k))];
    const group = (k) => `<details class="card" data-c="${k}"><summary>${k} <span class="dim">· ${TEXTS[k].length}</span></summary><div class="more"><button class="btn soft" data-go>🎤 Practice these</button>${TEXTS[k].map((t) => textRow(t, TXT.indexOf(t))).join('')}</div></details>`;
    $('#main').innerHTML = `<div class="cols"><div class="col"><div class="card hero"><div class="row"><div class="ico">💡</div><div class="grow"><h2>Say it first</h2></div></div><p>You see the English, you start the conversation in Korean. No partner needed.</p><button class="btn" id="oGo">Practice 6 starters</button></div>
      <div class="card"><h2>Things I couldn't say</h2><p class="dim">Write it in English when it happens. Look it up, paste the Korean, and it joins your own review.</p>
        <label class="field">What did you want to say?<input id="nEn" maxlength="120" placeholder="I've had enough of this weather"></label><button class="btn" id="nAdd">Add</button></div>
      ${S.mine.slice().reverse().map((m) => `<div class="card" data-m="${m.id}"><div class="row between"><b class="grow">${esc(m.en)}</b><button class="ear" data-del aria-label="Delete">🗑️</button></div><label class="field">In Korean<input lang="ko" data-ko maxlength="120" value="${esc(m.ko || '')}" placeholder="한국어로"></label>
        <div class="btns">${m.ko ? `<button class="btn soft" data-ear="${esc(m.ko)}">🔊 Listen</button>` : '<button class="btn soft" data-look>🔍 Look it up</button>'}<button class="btn soft" data-save>Save</button></div></div>`).join('')}</div><div class="col">
      ${cats.map((k, n) => (n === OPENERS.length ? '<h3 class="sec">Everyday lines and replies</h3>' : '') + group(k)).join('')}
      <details class="card"><summary>Practicing with someone? (optional)</summary><div class="more"><p class="note">Five minutes, one question, Korean only.</p><button class="btn soft" id="uGo">⏱️ Start the timer</button></div></details></div></div>`;
    bindSend($('#main'));
    $('#oGo').onclick = () => startReview(freshFirst().slice(0, 6).map((i) => `txt:${i}`), 'Starters done');
    $$('[data-c]').forEach((c) => ($('[data-go]', c).onclick = () => startReview(TEXTS[c.dataset.c].map((t) => `txt:${TXT.indexOf(t)}`), 'Starters done')));
    $('#uGo').onclick = game;
    $('#nAdd').onclick = () => { const en = $('#nEn').value.trim(); if (!en) return toast('Write something in English first'); S.mine.push({ id: `mine:${Date.now()}`, en, ko: '' }); save(); V.us(); };
    $$('[data-m]').forEach((c) => {
      const m = S.mine.find((x) => x.id === c.dataset.m);
      $('[data-del]', c).onclick = () => { if (!confirm('Delete this line?')) return; S.mine = S.mine.filter((x) => x !== m); delete S.srs[m.id]; save(); V.us(); };
      if ($('[data-look]', c)) $('[data-look]', c).onclick = () => window.open(`https://translate.google.com/?sl=en&tl=ko&op=translate&text=${encodeURIComponent(m.en)}`, '_blank', 'noopener');
      $('[data-save]', c).onclick = () => { m.ko = $('[data-ko]', c).value.trim(); if (m.ko) { S.srs[m.id] = S.srs[m.id] || { b: 0, due: day() }; toast('Saved. It will come back in Review.'); } else delete S.srs[m.id]; save(); V.us(); };
    });
  },
};
function show(v) { view = v; $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); V[v](); }
$$('.tabs button').forEach((b) => (b.onclick = () => { show(b.dataset.v); $('#main').scrollTop = 0; }));

/* ───────── 5분 한국어만 ───────── */
let tick = null;
function game() {
  let end = Date.now() + 300000, slips = 0, q = shuffle(TALK), i = 0;
  sheet(`<div class="clock" id="gT">5:00</div><div class="card"><div class="tagline">Ask each other</div><div id="gQ"></div><button class="btn soft" id="gN">Another question</button></div>
    <button class="btn hot" id="gS">🙊 Someone used English: 0</button>
    <details class="card"><summary>Stuck? Say one of these</summary><div class="more">${RESCUE.map(([k, e]) => `<div class="row">${ear(k)}<div class="grow"><div>${ko(k)}</div><small>${esc(e)}</small></div></div>`).join('')}</div></details><button class="btn soft" data-x>Stop</button>`);
  const ask = () => { const [k, e] = q[i++ % q.length]; $('#gQ').innerHTML = `<div class="row">${ear(k, 'M1')}<div class="grow"><div class="big">${ko(k)}</div><small>${esc(e)}</small></div></div>`; };
  ask(); $('#gN').onclick = ask;
  $('#gS').onclick = () => { slips++; $('#gS').textContent = `🙊 Someone used English: ${slips}`; };
  clearInterval(tick);
  tick = setInterval(() => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    if (!$('#gT')) return clearInterval(tick);
    $('#gT').textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`;
    if (left) return;
    clearInterval(tick); S.said++; mark('said');
    sheet(`<div class="clock">🎉</div><h2>Five minutes of Korean, done.</h2><p>${slips ? `English slipped out ${slips} ${slips === 1 ? 'time' : 'times'}. Try to beat that next time.` : 'Not a single word of English!'}</p><button class="btn" data-x>Close</button>`);
    show(view);
  }, 250);
}

/* ───────── 시트 · 설정 ───────── */
function sheet(h) { $('#sheet').innerHTML = h; $('#shade').classList.remove('hidden'); $('#sheet').scrollTop = 0; }
function closeSheet() { clearInterval(tick); hush(); $('#shade').classList.add('hidden'); $('#sheet').innerHTML = ''; }
$('#shade').onclick = (e) => { if (e.target.closest('[data-x]') || (e.target.id === 'shade' && !$('#gT'))) closeSheet(); };
const theme = () => { document.documentElement.dataset.theme = S.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : S.theme; $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
$('#gear').onclick = () => {
  const opt = (v, list) => list.map(([k, t]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${t}</option>`).join('');
  sheet(`<h2>Settings</h2>
    <label class="field">Length of your answers<select id="sL">${opt(S.lvl || 2, [[1, 'Short: one simple sentence'], [2, 'With a reason: because, but, if'], [3, 'Full story: long and natural']])}</select></label>
    <label class="field">What you call your husband<select id="sC">${opt(S.call, [['여보', '여보 (yeobo)'], ['자기', '자기 (jagi)'], ['오빠', '오빠 (oppa)']])}</select></label>
    <label class="field">Voice speed<input type="range" id="sR" min="0.6" max="1.2" step="0.05" value="${S.rate}"></label>
    <label class="field">Theme<select id="sT">${opt(S.theme, [['auto', 'Same as phone'], ['light', 'Light'], ['dark', 'Dark']])}</select></label>
    <label class="field">Right / wrong sounds<select id="sS">${opt(S.sound ? 1 : 0, [[1, 'On'], [0, 'Off']])}</select></label>
    <small>${packsLeft().length ? 'Voices are still downloading. Your phone’s own voice fills in until then.' : '9 voices are saved on this phone and work offline.'} ${SR ? 'Voice recognition needs internet.' : "This browser can't recognize speech, so you'll build sentences instead. Chrome or Samsung Internet works best."} Your progress stays on this phone.<br>All voices are AI-generated with Supertonic 3. They are not real people.</small>
    <div class="btns"><button class="btn soft" id="sB">Back up progress</button><button class="btn soft" id="sI">Restore</button></div><input type="file" id="sF" accept=".json,application/json" hidden>
    <button class="btn soft" id="sP">Find my level again</button><button class="btn" data-x>Done</button>`);
  $('#sL').onchange = (e) => { S.lvl = +e.target.value; S.runs = []; save(); show(view); };
  $('#sC').onchange = (e) => { S.call = e.target.value; save(); show(view); };
  $('#sR').onchange = (e) => { S.rate = +e.target.value; save(); speak('이 정도 속도 어때요?'); };
  $('#sT').onchange = (e) => { S.theme = e.target.value; save(); theme(); };
  $('#sS').onchange = (e) => { S.sound = e.target.value === '1'; save(); chime(true); };
  $('#sP').onclick = () => { closeSheet(); placement(); };
  $('#sB').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = `hanmadi-${day()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
  $('#sI').onclick = () => $('#sF').click();
  $('#sF').onchange = async (e) => {
    let d; try { d = JSON.parse(await e.target.files[0].text()); } catch {}
    const ob = (x) => x && typeof x === 'object' && !Array.isArray(x);
    if (!ob(d) || !ob(d.srs) || !ob(d.done) || !ob(d.days) || !Array.isArray(d.mine) || (d.miss && !ob(d.miss)) || (d.log && !Array.isArray(d.log)) || (d.asked && !ob(d.asked))) return toast('That is not a Hanmadi backup file');
    if (!confirm('Replace the progress on this phone with this file?')) return;
    S = Object.assign(defaults(), d); save(); location.reload();
  };
};

/* ───────── 뒤로 가기 · 시작 ───────── */
addEventListener('resize', () => { if (!$('#talk').classList.contains('hidden')) toEnd(); }); // 폰을 접거나 펼 때 마지막 말이 보이게
let armed = false;
document.addEventListener('click', () => { if (!armed) { history.pushState({ g: 1 }, ''); armed = true; } }, true);
addEventListener('popstate', () => {
  armed = false;
  if (!$('#shade').classList.contains('hidden')) return closeSheet();
  if (!$('#talk').classList.contains('hidden')) return closeTalk();
  if (view !== 'today') return show('today');
  toast('Press back again to leave');
});
let openDay = day();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (stopListening) stopListening(); hush(); stopRec(); return; }
  if (openDay !== day()) { openDay = day(); if ($('#talk').classList.contains('hidden') && $('#shade').classList.contains('hidden')) show(view); }
});
theme(); show('today');
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let touched = false;
  document.addEventListener('pointerdown', () => { touched = true; }, { once: true });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'updated') { if (touched) toast('Updated. Changes appear next time you open it.'); else location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready).then((r) => r.active.postMessage('refresh')).catch(() => {});
  // 녹음은 서비스워커가 맡은 뒤에 받아야 오프라인용으로 저장된다
  if (navigator.serviceWorker.controller) loadPacks();
  else { navigator.serviceWorker.addEventListener('controllerchange', loadPacks, { once: true }); setTimeout(loadPacks, 6000); }
} else loadPacks();
