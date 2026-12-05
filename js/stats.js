/* Гравці та статистика: позивний, код гравця, хто зараз грає, час проходження рівнів, рейтинги,
   резервна копія прогресу на сервері (Google-таблиця + Apps Script, див. stats/Code.gs). */
(function(){
'use strict';
/* ↓↓↓ Вставте сюди URL веб-додатка Apps Script (закінчується на /exec) ↓↓↓ */
const RINO_STATS_URL = 'https://script.google.com/macros/s/AKfycbxuOkfmCBve1cl-zA7tV3P80BrC0EjW9FcQ9rPLqGbbjMZypsAQIVOD9YmncJaGm8Dg/exec';
/* ↑↑↑ */
const API = window.RINO_STATS_URL || RINO_STATS_URL;
const VER = '1.0';
const PKEY = 'rino-player', TKEY = 'rino-times', QKEY = 'rino-queue', BKEY = 'rino-block';
const HEAVY = ['custom','tracks','lvbg','st'];   // великі картинки/музику на сервер не шлемо
const BEAT_MS = 60e3;

/* ---------- дрібниці ---------- */
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const fmt = s => { s = Math.max(0, Math.round(+s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const ago = s => s < 45 ? 'щойно' : s < 3600 ? Math.round(s / 60) + ' хв тому' : s < 86400 ? Math.round(s / 3600) + ' год тому' : Math.round(s / 86400) + ' дн тому';
const medal = r => r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : String(r);
const starsTxt = n => '★'.repeat(n || 0) + '☆'.repeat(Math.max(0, 3 - (n || 0)));
const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const ge = id => document.getElementById(id);

/* ---------- код гравця: localStorage + cookie + IndexedDB, щоб не губився ---------- */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newId(){
  const a = new Uint8Array(8); (window.crypto || window.msCrypto).getRandomValues(a);
  const s = Array.from(a, x => ABC[x % ABC.length]).join('');
  return 'RN-' + s.slice(0, 4) + '-' + s.slice(4);
}
const cookieGet = () => { const m = document.cookie.match(/(?:^|; )rino_id=([^;]+)/); return m ? decodeURIComponent(m[1]) : ''; };
const cookieSet = v => { try { document.cookie = 'rino_id=' + encodeURIComponent(v) + ';max-age=' + 60 * 60 * 24 * 3650 + ';path=/;SameSite=Lax'; } catch (e) {} };
function idb(mode, fn){
  return new Promise(res => {
    try {
      const rq = indexedDB.open('rino-stats', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => { try { const tx = rq.result.transaction('kv', mode); const r = fn(tx.objectStore('kv')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => res(null); } catch (e) { res(null); } };
      rq.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}
const idbGet = () => idb('readonly', s => s.get('me'));
const idbSet = v => idb('readwrite', s => s.put(v, 'me'));

let me = jget(PKEY, null);
function persist(){ jset(PKEY, me); cookieSet(me.id); idbSet(me); }

/* ---------- пристрій ---------- */
function device(){
  const ua = navigator.userAgent; let os = '', model = '', br = '', type = 'ПК', m;
  if ((m = ua.match(/Android\s([\d.]+)/))) {
    os = 'Android ' + m[1];
    const mm = ua.match(/Android[^;)]*;\s*(?:[a-z]{2}[-_][a-z]{2};\s*)?([^;)]+?)(?:\s+Build|\))/i);
    model = mm ? mm[1].trim() : ''; if (model === 'K' || /^wv$/i.test(model)) model = '';
    type = /Mobile/.test(ua) ? 'телефон' : 'планшет';
  } else if (/iPhone/.test(ua)) { os = 'iOS ' + ((ua.match(/OS ([\d_]+)/) || [])[1] || '').replace(/_/g, '.'); model = 'iPhone'; type = 'телефон'; }
  else if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) { os = 'iPadOS'; model = 'iPad'; type = 'планшет'; }
  else if (/Windows NT 10/.test(ua)) os = 'Windows 10/11';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  if (/; wv\)/.test(ua) || window.Android) br = 'Додаток (APK)';
  else if ((m = ua.match(/EdgA?\/(\d+)/))) br = 'Edge ' + m[1];
  else if ((m = ua.match(/OPR\/(\d+)/))) br = 'Opera ' + m[1];
  else if ((m = ua.match(/SamsungBrowser\/(\d+)/))) br = 'Samsung Internet ' + m[1];
  else if ((m = ua.match(/Firefox\/(\d+)/))) br = 'Firefox ' + m[1];
  else if ((m = ua.match(/CriOS\/(\d+)/))) br = 'Chrome ' + m[1];
  else if ((m = ua.match(/Chrome\/(\d+)/))) br = 'Chrome ' + m[1];
  else if ((m = ua.match(/Version\/(\d+).*Safari/))) br = 'Safari ' + m[1];
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
  return { model: model || (type === 'ПК' ? 'Комп\'ютер · ' + os : ''), os, br, type,
    scr: screen.width + '×' + screen.height, lang: (navigator.language || '') + ' / ' + tz };
}
let DEV = device();
async function deviceHi(){
  try {
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
      const v = await navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']);
      if (v.model && DEV.type !== 'ПК') DEV.model = v.model;
    }
  } catch (e) {}
}
function fingerprint(){
  const p = [navigator.userAgent, screen.width, screen.height, screen.colorDepth, devicePixelRatio, DEV.lang,
    navigator.hardwareConcurrency, navigator.deviceMemory, navigator.platform, DEV.model].join('|');
  let h = 2166136261; for (let i = 0; i < p.length; i++) { h ^= p.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'F' + (h >>> 0).toString(36).toUpperCase();
}

/* ---------- прогрес гри ---------- */
const mainLevels = () => typeof TOTAL === 'number' ? TOTAL : 70;
function prog(){
  let pass = 0; for (let i = 1; i <= mainLevels(); i++) if (S.stars[i]) pass++;
  return { pass, stars: typeof starsAll === 'function' ? starsAll() : 0, coins: S.coins | 0 };
}
function backup(){
  const o = {}; for (const k in S) if (!HEAVY.includes(k)) o[k] = S[k];
  return JSON.stringify(o);
}
function where(){
  if (ge('mini') && ge('mini').classList.contains('on')) return 'полігон';
  if (ge('gameScreen') && !ge('gameScreen').hidden) return (def && def.bonus) ? 'бонус ' + def.bonus : 'рівень ' + level;
  if (ge('mapScreen') && !ge('mapScreen').hidden) return 'карта';
  return 'головна';
}

/* ---------- зв'язок із сервером ---------- */
function post(o){
  if (!API) return Promise.reject(new Error('no server'));
  const ac = window.AbortController ? new AbortController() : null;
  const t = setTimeout(() => ac && ac.abort(), 20000);
  return fetch(API, { method: 'POST', body: JSON.stringify(o), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ac && ac.signal, keepalive: JSON.stringify(o).length < 60000 })
    .then(r => r.json()).then(r => { if (OWN[o.a] || o.batch) checkBlock(r, o); return r; }).finally(() => clearTimeout(t));
}
const OWN = { hello: 1, beat: 1, result: 1, nick: 1, save: 1 };
function get(q){
  if (!API) return Promise.reject(new Error('no server'));
  return fetch(API + (API.includes('?') ? '&' : '?') + q).then(r => r.json());
}
function queue(o){ const q = jget(QKEY, []); q.push(o); jset(QKEY, q.slice(-60)); }
let flushing = false;
async function flush(){
  const q = jget(QKEY, []); if (!q.length || flushing || !API || !navigator.onLine) return;
  flushing = true;
  try { const r = await post({ batch: q }); if (r && r.ok) jset(QKEY, jget(QKEY, []).slice(q.length)); } catch (e) {}
  flushing = false;
}

/* ---------- старт ---------- */
let online = null, boardAt = 0, ready = false;
async function init(){
  const saved = jget(BKEY, null);
  if (saved) showBlock(saved);
  if (!me || !me.id) {
    const fromIdb = await idbGet();
    const c = cookieGet();
    me = (fromIdb && fromIdb.id) ? fromIdb : { id: c || newId(), nick: '' };
  }
  me.nick = me.nick || ''; persist();
  ready = true;
  try { if (!ge('homeScreen').hidden) drawHub(); } catch (e) {}
  await deviceHi();
  hello();
  setInterval(tickBeat, BEAT_MS);
  addEventListener('online', () => { flush(); hello(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (API && me) post({ a: 'save', id: me.id, data: backup() }).catch(() => {}); }
    else tickBeat();
  });
  askNickWhenFree();
}

async function hello(){
  if (!API) return;
  try {
    const r = await post({ a: 'hello', id: me.id, nick: me.nick, dev: DEV, ver: VER, prog: prog(), fp: fingerprint() });
    if (!r || !r.ok) return;
    if (r.nick && r.nick !== me.nick) { me.nick = r.nick; persist(); refreshHub(); }
    else if (!r.nick && me.nick) { me.nickClash = me.nick; me.nick = ''; persist(); askNickWhenFree(); }
    flush(); boardAt = 0; refreshHub();
    const local = prog().pass;
    if (r.saved && r.saved.pass > local) offerRestore('Знайдено ваш прогрес', 'На сервері збережено: пройдено ' + r.saved.pass + ' рівнів, ★' + (r.saved.stars || 0) + '. На цьому пристрої: ' + local + '. Відновити?', () => post({ a: 'restore', code: me.id }));
    else if (r.match && local === 0) offerRestore('Це ви, «' + (r.match.nick || 'боєць') + '»?', 'На цьому пристрої вже грали: пройдено ' + r.match.pass + ' рівнів, ★' + (r.match.stars || 0) + '. Повернути той прогрес?', () => post({ a: 'claim', id: me.id, fp: fingerprint() }));
  } catch (e) {}
}

function offerRestore(title, text, load){
  const show = () => {
    if (typeof tell !== 'function') return;
    tell(title, text, (typeof BUDDY !== 'undefined' && (BUDDY.salute || BUDDY.ok)) || null, async () => {
      try { const r = await load(); if (r && r.ok && r.data) applyRestore(r); else toast('Не вдалося завантажити прогрес.'); } catch (e) { toast('Немає зв\'язку. Спробуйте пізніше.'); }
    }, ['Ні, грати з нуля', () => {}]);
    const b = ge('stBtn'); if (b) b.textContent = 'Відновити';
  };
  waitFree(show);
}

function applyRestore(r){
  let data; try { data = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; } catch (e) { toast('Пошкоджене збереження.'); return; }
  let cur = {}; try { cur = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) {}
  HEAVY.forEach(k => { if (cur[k] !== undefined) data[k] = cur[k]; else delete data[k]; });
  data.introSeen = true;
  try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { toast('Не вистачає місця на пристрої.'); return; }
  me = { id: r.id || me.id, nick: r.nick || me.nick }; persist();
  location.reload();
}

/* ---------- «я тут» ---------- */
let lastWhere = '';
function tickBeat(){
  if (!API || !ready || document.hidden) return;
  const w = where(); lastWhere = w;
  post({ a: 'beat', id: me.id, where: w, level: /рівень|бонус/.test(w) ? level : '', prog: prog() }).catch(() => {});
  flush();
}
function beatSoon(){ clearTimeout(beatSoon.t); beatSoon.t = setTimeout(() => { if (where() !== lastWhere) tickBeat(); }, 1500); }

/* ---------- час на рівні (рахуються лише секунди реальної гри) ---------- */
let lvSec = 0;
setInterval(() => {
  try {
    if (running && !document.hidden && !ge('gameScreen').hidden && !document.querySelector('.modal.on') && !ge('overlay').classList.contains('on')) lvSec++;
  } catch (e) {}
}, 1000);

/* ---------- врізки в гру ---------- */
const _start = start;
start = function(){ const r = _start.apply(this, arguments); lvSec = 0; beatSoon(); return r; };

const _toMap = toMap, _toHome = toHome;
toMap = function(){ const r = _toMap.apply(this, arguments); beatSoon(); return r; };
toHome = function(){ const r = _toHome.apply(this, arguments); beatSoon(); return r; };

let resToken = 0;
const _end = end;
end = function(win, st, msg){
  const lv = level, d = def, first = !S.stars[lv], sec = lvSec, skip = !!customDef || !d || d.rush;
  const r = _end.apply(this, arguments);
  if (!skip) try { report(lv, d, !!win, st | 0, sec, first); } catch (e) {}
  return r;
};

function kindOf(d){ return d.boss != null ? 'бос' : d.bonus ? 'бонус' : d.hard === 2 ? 'дуже складний' : d.hard ? 'складний' : 'звичайний'; }

function report(lv, d, win, st, sec, first){
  // свої рекорди — завжди, навіть без інтернету
  const T = jget(TKEY, {}), rec = T[lv] || { n: 0 };
  rec.n = (rec.n || 0) + 1;
  let personal = false;
  if (win) { rec.w = (rec.w || 0) + 1; if (!rec.t || sec < rec.t) { personal = !!rec.t; rec.t = sec; rec.s = st; rec.at = Date.now(); } }
  T[lv] = rec; jset(TKEY, T);

  const o = { a: 'result', id: me.id, level: lv, win, time: sec, stars: st, score, kind: kindOf(d), first,
    left: d.time ? Math.max(0, timeLeft) + ' с' : moves + ' ходів', diff: ['легко', 'нормально', 'складно'][S.diff] || '',
    prog: prog(), at: Date.now() };
  if (win) o.data = backup();

  if (!win) { if (API) post(o).catch(() => queue(o)); return; }

  const tok = ++resToken;
  const box = el('div', 'rnRes');
  const line = el('div', 'rnTime');
  line.appendChild(el('b', '', '⏱ ' + fmt(sec)));
  line.appendChild(el('span', '', personal ? ' · особистий рекорд! ' : rec.t && rec.t < sec ? ' · ваш рекорд ' + fmt(rec.t) : ''));
  box.appendChild(line);
  const rankBox = el('div', 'rnRank', API ? 'Надсилаю результат…' : '');
  box.appendChild(rankBox);
  const btns = el('div', 'rnBtns');
  const b1 = el('button', '', '👥 Хто де'); b1.type = 'button'; b1.onclick = () => openStats('online'); btns.appendChild(b1);
  const b2 = el('button', '', '🏆 Рейтинг рівня'); b2.type = 'button'; b2.onclick = () => openStats('top', lv); btns.appendChild(b2);
  box.appendChild(btns);
  const ex = ge('ovExtra'); if (ex) ex.appendChild(box);

  if (!API) { rankBox.remove(); return; }
  post(o).then(r => {
    if (tok !== resToken) return;
    if (r && r.blocked) { rankBox.textContent = ''; return; }
    if (!r || !r.ok) throw new Error('bad');
    rankBox.textContent = ''; boardAt = 0;
    if (r.me) rankBox.appendChild(el('div', 'rnPlace', '🏅 Ваше місце: ' + r.me.r + ' з ' + Math.max(r.total, r.players || 0) + ' (найкращий час ' + fmt(r.me.t) + ')'));
    rankBox.appendChild(topList(r.top.slice(0, 5)));
  }).catch(() => { queue(o); if (tok === resToken) rankBox.textContent = 'Немає зв\'язку — результат надішлеться пізніше.'; });
}

function topList(list){
  const w = el('div', 'rnList');
  if (!list || !list.length) { w.appendChild(el('p', 'rnEmpty', 'Ще ніхто не пройшов. Будьте першим!')); return w; }
  list.forEach(x => {
    const r = el('div', 'rnRow' + (x.me ? ' rnMine' : ''));
    r.appendChild(el('span', 'rk', medal(x.r)));
    r.appendChild(el('span', 'nm', x.n));
    r.appendChild(el('span', 'st', starsTxt(x.s)));
    r.appendChild(el('span', 'val', fmt(x.t)));
    w.appendChild(r);
  });
  return w;
}

/* рекорд рівня у вікні перед стартом */
const _openLevel = openLevel;
openLevel = function(n){
  const r = _openLevel.apply(this, arguments);
  try {
    if (!customDef && ge('overlay').classList.contains('on')) {
      const mine = jget(TKEY, {})[n];
      const box = el('div', 'rnPre');
      if (mine && mine.t) box.appendChild(el('span', '', 'Ваш рекорд: ' + fmt(mine.t) + ' '));
      const s = el('span', 'rnPreTop'); box.appendChild(s);
      if (box.textContent || API) ge('ovExtra').appendChild(box);
      if (API) get('a=level&l=' + n + '&id=' + encodeURIComponent(me.id)).then(d => {
        if (d && d.ok && d.top && d.top[0] && level === n) s.textContent = '· Рекорд рівня: ' + fmt(d.top[0].t) + ' — ' + d.top[0].n + (d.total ? ' · пройшли: ' + d.total : '');
      }).catch(() => {});
    }
  } catch (e) {}
  return r;
};

/* ---------- картка на головній ---------- */
const _drawHub = drawHub;
drawHub = function(){ const r = _drawHub.apply(this, arguments); try { hubCardStats(); } catch (e) {} return r; };
function hubCardStats(){
  const hub = ge('hub'); if (!hub) return;
  const c = hubCard('Бійці онлайн', ''); c.classList.add('wide', 'rnHub');
  const sub = el('span', 'rnHubSub'); c.appendChild(sub);
  const faces = el('div', 'rnFaces'); c.appendChild(faces);
  const row = el('div', 'rnBtns');
  const b1 = el('button', 'primary', '👥 Хто грає'); b1.type = 'button'; b1.onclick = () => openStats('online');
  const b2 = el('button', '', '🏆 Рейтинг'); b2.type = 'button'; b2.onclick = () => openStats('top');
  const b3 = el('button', '', '🪪 ' + (me && me.nick ? me.nick : 'Мій профіль')); b3.type = 'button'; b3.onclick = () => openStats('me');
  row.appendChild(b1); row.appendChild(b2); row.appendChild(b3); c.appendChild(row);
  hub.insertBefore(c, hub.firstChild);
  paintHub();
  if (API && Date.now() - boardAt > 30e3) loadBoard().then(paintHub).catch(() => {});
}
function paintHub(){
  const sub = document.querySelector('.rnHub .rnHubSub'), faces = document.querySelector('.rnHub .rnFaces');
  if (!sub) return;
  if (!API) { sub.textContent = 'Позивний: ' + (me && me.nick || '—'); return; }
  if (!online) { sub.textContent = 'Завантаження…'; return; }
  sub.textContent = 'Зараз у грі: ' + online.online.length + ' · усього бійців: ' + (online.players || 0);
  faces.textContent = '';
  online.online.slice(0, 8).forEach(p => { const f = el('span', 'rnFace', p.n); f.title = p.w; faces.appendChild(f); });
}
function refreshHub(){ try { if (!ge('homeScreen').hidden) drawHub(); } catch (e) {} }
function loadBoard(){ return get('a=board').then(d => { if (d && d.ok) { online = d; boardAt = Date.now(); } return d; }); }

/* ---------- вікно «Бійці» ---------- */
let modal, body, tabsEl, curTab = 'online', curLevel = 1;
function buildModal(){
  modal = el('div', 'modal'); modal.id = 'rnStats';
  const sh = el('div', 'sheet rnSheet');
  const top = el('div', 'line');
  top.appendChild(el('h2', 'grow', 'Бійці'));
  const cl = el('button', 'primary', 'Закрити'); cl.type = 'button'; cl.onclick = () => modal.classList.remove('on');
  top.appendChild(cl); sh.appendChild(top);
  tabsEl = el('div', 'rnTabs');
  [['online', '🟢 Онлайн'], ['top', '🏆 Рейтинг'], ['recent', '⚡ Останні'], ['me', '🪪 Я']].forEach(([k, t]) => {
    const b = el('button', '', t); b.type = 'button'; b.dataset.k = k; b.onclick = () => showTab(k); tabsEl.appendChild(b);
  });
  sh.appendChild(tabsEl);
  body = el('div', 'rnBody'); sh.appendChild(body);
  modal.appendChild(sh);
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('on'); });
  document.body.appendChild(modal);
}
function openStats(tab, lv){
  if (!modal) buildModal();
  if (lv) curLevel = lv;
  boardAt = 0;
  modal.classList.add('on');
  showTab(tab || 'online');
}
window.rinoStats = openStats;

function noServer(){ body.appendChild(el('p', 'rnEmpty', 'Загальна статистика з\'явиться, коли буде підключено сервер гри.')); }
async function showTab(k){
  curTab = k;
  tabsEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  body.textContent = '';
  if (k === 'me') return drawMe();
  if (!API) return noServer();
  const wait = el('p', 'rnEmpty', 'Завантаження…'); body.appendChild(wait);
  try {
    if (k === 'top') { await drawTop(wait); return; }
    const d = Date.now() - boardAt < 15e3 && online ? online : await loadBoard();
    if (curTab !== k) return;
    body.textContent = '';
    if (k === 'online') drawOnline(d); else drawRecent(d);
    paintHub();
  } catch (e) { if (curTab === k) wait.textContent = 'Немає зв\'язку з сервером. Перевірте інтернет.'; }
}

function drawOnline(d){
  body.appendChild(el('p', 'rnNote', 'Зараз у грі: ' + d.online.length + ' · усього бійців: ' + (d.players || 0)));
  const w = el('div', 'rnList');
  if (!d.online.length) w.appendChild(el('p', 'rnEmpty', 'Поки нікого. Ви перший на позиції!'));
  d.online.forEach(p => {
    const r = el('div', 'rnRow' + (me && p.n === me.nick ? ' rnMine' : ''));
    r.appendChild(el('i', 'rnDot'));
    const nm = el('span', 'nm', p.n);
    nm.appendChild(el('span', 'sub', 'пройдено ' + p.p + ' · ' + ago(p.ago)));
    r.appendChild(nm);
    r.appendChild(el('span', 'val', placeName(p.w)));
    w.appendChild(r);
  });
  body.appendChild(w);
}
function placeName(w){ return !w ? '' : w.replace(/^рівень/, 'Рівень').replace(/^бонус/, 'Бонус').replace(/^переміг рівень/, '✓ Рівень').replace(/^головна$/, 'Головна').replace(/^карта$/, 'Карта').replace(/^полігон$/, 'Полігон'); }

async function drawTop(wait){
  const d = Date.now() - boardAt < 15e3 && online ? online : await loadBoard();
  if (curTab !== 'top') return;
  body.textContent = '';
  body.appendChild(el('h3', '', 'Хто далі пройшов'));
  const w = el('div', 'rnList');
  if (!d.top.length) w.appendChild(el('p', 'rnEmpty', 'Ще ніхто не пройшов жодного рівня.'));
  d.top.forEach((p, i) => {
    const r = el('div', 'rnRow' + (me && p.n === me.nick ? ' rnMine' : ''));
    r.appendChild(el('span', 'rk', medal(i + 1)));
    const nm = el('span', 'nm', p.n);
    nm.appendChild(el('span', 'sub', 'перемог ' + p.w + ' · у грі ' + Math.round(p.m) + ' хв'));
    r.appendChild(nm);
    r.appendChild(el('span', 'val', p.p + ' рів. · ★' + p.s));
    w.appendChild(r);
  });
  body.appendChild(w);

  body.appendChild(el('h3', '', 'Найшвидші на рівні'));
  const pick = el('div', 'rnPick');
  const prev = el('button', '', '‹'), next = el('button', '', '›'), lab = el('b', '', '');
  prev.type = next.type = 'button';
  const max = Math.max(1, typeof unlocked === 'function' ? unlocked() : 1);
  const lt = el('div');
  const load = async () => {
    lab.textContent = 'Рівень ' + curLevel; prev.disabled = curLevel <= 1; next.disabled = curLevel >= max;
    lt.textContent = 'Завантаження…';
    try {
      const x = await get('a=level&l=' + curLevel + '&id=' + encodeURIComponent(me.id));
      if (curTab !== 'top') return;
      lt.textContent = '';
      if (x.me) lt.appendChild(el('p', 'rnNote', 'Ваше місце: ' + x.me.r + ' з ' + x.total + ' · ' + fmt(x.me.t)));
      lt.appendChild(topList(x.top));
    } catch (e) { lt.textContent = 'Немає зв\'язку.'; }
  };
  prev.onclick = () => { curLevel = Math.max(1, curLevel - 1); load(); };
  next.onclick = () => { curLevel = Math.min(max, curLevel + 1); load(); };
  if (curLevel > max || curLevel > 100) curLevel = Math.min(max, mainLevels());
  pick.appendChild(prev); pick.appendChild(lab); pick.appendChild(next);
  body.appendChild(pick); body.appendChild(lt);
  load();
}

function drawRecent(d){
  const w = el('div', 'rnList');
  if (!d.recent.length) w.appendChild(el('p', 'rnEmpty', 'Поки тихо.'));
  d.recent.forEach(e => {
    const r = el('div', 'rnRow' + (me && e.n === me.nick ? ' rnMine' : ''));
    r.appendChild(el('span', 'rk', e.w ? '✅' : '💥'));
    const nm = el('span', 'nm', e.n);
    nm.appendChild(el('span', 'sub', (e.w ? 'пройшов ' : 'не пройшов ') + (e.k === 'бонус' ? 'бонус ' + (e.l - 100) : 'рівень ' + e.l) + ' · ' + ago(e.ago)));
    r.appendChild(nm);
    r.appendChild(el('span', 'val', e.w ? fmt(e.t) + ' ' + starsTxt(e.s) : ''));
    w.appendChild(r);
  });
  body.appendChild(w);
}

function drawMe(){
  const p = prog();
  const card = el('div', 'rnMe');
  card.appendChild(el('div', 'rnBig', me.nick || 'Без позивного'));
  card.appendChild(el('div', 'rnNote', 'Пройдено рівнів: ' + p.pass + ' · ★' + p.stars + ' · монет: ' + p.coins));
  const nb = el('button', '', '✏️ Змінити позивний'); nb.type = 'button'; nb.onclick = () => askNick(true);
  card.appendChild(nb);
  body.appendChild(card);

  body.appendChild(el('h3', '', 'Код гравця'));
  body.appendChild(el('p', 'rnNote', 'Цей код зберігає ваш прогрес. Запишіть його: з ним можна продовжити гру на іншому телефоні чи ПК.'));
  const code = el('div', 'rnCode', me.id);
  const cp = el('button', '', '📋 Копіювати'); cp.type = 'button';
  cp.onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(me.id) : Promise.reject()).then(() => toast('Код скопійовано')).catch(() => toast(me.id)); };
  const row = el('div', 'rnBtns'); row.appendChild(code); row.appendChild(cp); body.appendChild(row);

  body.appendChild(el('h3', '', 'Продовжити з іншого пристрою'));
  const inp = el('input', 'rnIn'); inp.placeholder = 'RN-XXXX-XXXX'; inp.autocomplete = 'off'; inp.spellcheck = false;
  const go = el('button', 'primary', 'Завантажити прогрес'); go.type = 'button';
  const msg = el('p', 'rnNote');
  go.onclick = async () => {
    const c = inp.value.trim().toUpperCase().replace(/\s/g, '');
    if (!/^RN-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) { msg.textContent = 'Код має вигляд RN-XXXX-XXXX.'; return; }
    if (!API) { msg.textContent = 'Сервер гри ще не підключено.'; return; }
    msg.textContent = 'Шукаю…';
    try {
      const r = await post({ a: 'restore', code: c });
      if (!r.ok) { msg.textContent = r.err === 'not found' ? 'Такого коду немає.' : r.err === 'blocked' ? 'Цей гравець заблокований.' : 'Не вдалося.'; return; }
      if (!r.data) { msg.textContent = 'Для цього коду ще немає збереження.'; return; }
      msg.textContent = 'Знайдено «' + (r.nick || 'боєць') + '»: пройдено ' + r.pass + ' рівнів. Завантажую…';
      setTimeout(() => applyRestore(r), 600);
    } catch (e) { msg.textContent = 'Немає зв\'язку.'; }
  };
  body.appendChild(inp); body.appendChild(go); body.appendChild(msg);

  body.appendChild(el('h3', '', 'Мої рекорди часу'));
  const T = jget(TKEY, {}), keys = Object.keys(T).filter(k => T[k].t).sort((a, b) => a - b);
  const w = el('div', 'rnList');
  if (!keys.length) w.appendChild(el('p', 'rnEmpty', 'Пройдіть рівень — тут з\'явиться ваш час.'));
  keys.forEach(k => {
    const x = T[k], r = el('div', 'rnRow');
    r.appendChild(el('span', 'rk', +k > 100 ? 'Б' + (k - 100) : k));
    const nm = el('span', 'nm', +k > 100 ? 'Бонус ' + (k - 100) : 'Рівень ' + k);
    nm.appendChild(el('span', 'sub', 'спроб ' + (x.n || 0) + ' · перемог ' + (x.w || 0)));
    r.appendChild(nm);
    r.appendChild(el('span', 'st', starsTxt(x.s)));
    r.appendChild(el('span', 'val', fmt(x.t)));
    w.appendChild(r);
  });
  body.appendChild(w);

}

/* ---------- позивний ---------- */
let nickModal;
function askNick(manual){
  if (!nickModal) {
    nickModal = el('div', 'modal'); nickModal.id = 'rnNick';
    const sh = el('div', 'sheet game rnSheet');
    sh.appendChild(el('h2', '', '🪖 Ваш позивний'));
    sh.appendChild(el('p', '', 'Під ним вас бачитимуть інші бійці в рейтингах і в «Хто грає». 2–16 символів: літери, цифри, пробіл, _ . -'));
    const inp = el('input', 'rnIn'); inp.maxLength = 16; inp.autocomplete = 'nickname'; inp.id = 'rnNickIn';
    const msg = el('p', 'rnErr'); msg.id = 'rnNickMsg';
    const row = el('div', 'line');
    const ok = el('button', 'primary', 'Зберегти'); ok.type = 'button';
    const later = el('button', '', 'Пізніше'); later.type = 'button'; later.id = 'rnNickLater';
    row.appendChild(later); row.appendChild(ok);
    const restore = el('button', 'rnLink', 'Вже грали на іншому пристрої? Ввести код'); restore.type = 'button';
    restore.onclick = () => { nickModal.classList.remove('on'); openStats('me'); };
    sh.appendChild(inp); sh.appendChild(msg); sh.appendChild(row); sh.appendChild(restore);
    nickModal.appendChild(sh); document.body.appendChild(nickModal);
    const submit = async () => {
      const v = inp.value.replace(/\s+/g, ' ').trim();
      if (v.length < 2 || !/^[\p{L}\p{N} _.\-]+$/u.test(v)) { msg.textContent = 'Від 2 до 16 символів: літери, цифри, пробіл, _ . -'; return; }
      if (API && navigator.onLine) {
        ok.disabled = true; msg.textContent = 'Перевіряю…';
        try {
          const r = await post({ a: 'nick', id: me.id, nick: v });
          ok.disabled = false;
          if (!r.ok) { msg.textContent = r.err === 'taken' ? 'Такий позивний уже зайнятий. Спробуйте інший.' : 'Цей позивний не підходить.'; return; }
          me.nick = r.nick;
        } catch (e) { ok.disabled = false; me.nick = v; }
      } else me.nick = v;
      delete me.nickClash; persist();
      nickModal.classList.remove('on'); msg.textContent = '';
      toast('Вітаємо, ' + me.nick + '!'); boardAt = 0;
      refreshHub(); if (modal && modal.classList.contains('on')) showTab(curTab);
    };
    ok.onclick = submit;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    later.onclick = () => { nickModal.classList.remove('on'); me.later = Date.now(); persist(); };
  }
  ge('rnNickIn').value = me.nick || '';
  ge('rnNickMsg').textContent = me.nickClash ? 'Позивний «' + me.nickClash + '» уже зайнятий іншим бійцем. Оберіть інший.' : '';
  ge('rnNickLater').hidden = !!manual && !!me.nick;
  nickModal.classList.add('on');
  setTimeout(() => { try { ge('rnNickIn').focus(); } catch (e) {} }, 50);
}
function waitFree(fn){
  const ok = () => !(ge('intro') && ge('intro').classList.contains('on')) && !document.querySelector('.modal.on') && ge('gameScreen').hidden;
  const t = setInterval(() => { if (ok()) { clearInterval(t); setTimeout(() => ok() ? fn() : waitFree(fn), 400); } }, 800);
}
function askNickWhenFree(){
  if (me.nick) return;
  if (me.later && Date.now() - me.later < 6 * 3600e3 && !me.nickClash) return;
  waitFree(() => { if (!me.nick && !blockInfo) askNick(false); });
}

/* ---------- блокування гравця ---------- */
let blockEl = null, blockInfo = null, blockTimer = 0;
function checkBlock(r, o){
  if (!r) return;
  let bl = r.blocked;
  if (!bl && o && o.batch && Array.isArray(r.batch)) { const x = r.batch.find(b => b && b.blocked); bl = x && x.blocked; }
  if (bl) showBlock(bl);
  else if (r.ok && blockInfo && !(o && o.batch)) hideBlock();
}
const fmtDate = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ' о ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
function left(ms){
  let s = Math.max(0, Math.round(ms / 1000)); const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  return (d ? d + ' дн ' : '') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}
function showBlock(bl){
  if (!bl.forever && bl.until && bl.until <= Date.now()) { hideBlock(); return; }
  blockInfo = bl; jset(BKEY, bl);
  if (!blockEl) {
    blockEl = el('div'); blockEl.id = 'rnBlock';
    const box = el('div', 'rnBlockBox');
    box.appendChild(el('div', 'rnBlockIc', '⛔'));
    box.appendChild(el('h2', '', 'Доступ до гри обмежено'));
    const rs = el('p', 'rnBlockReason'); rs.id = 'rnBlockReason'; box.appendChild(rs);
    const un = el('p', 'rnBlockUntil'); un.id = 'rnBlockUntil'; box.appendChild(un);
    const cd = el('div', 'rnBlockLeft'); cd.id = 'rnBlockLeft'; box.appendChild(cd);
    const code = el('p', 'rnBlockCode'); code.id = 'rnBlockCode'; box.appendChild(code);
    const again = el('button', 'primary', 'Перевірити ще раз'); again.type = 'button';
    again.onclick = () => { again.disabled = true; hello().finally(() => setTimeout(() => again.disabled = false, 3000)); };
    box.appendChild(again);
    blockEl.appendChild(box);
    ['keydown', 'keyup', 'keypress'].forEach(t => addEventListener(t, e => { if (blockInfo) { e.stopImmediatePropagation(); e.preventDefault(); } }, true));
  }
  if (!blockEl.isConnected) (document.body || document.documentElement).appendChild(blockEl);
  ge('rnBlockReason').textContent = bl.reason ? 'Причина: ' + bl.reason : '';
  ge('rnBlockUntil').textContent = bl.forever ? 'Блокування безстрокове.' : 'Доступ повернеться ' + fmtDate(bl.until) + '.';
  ge('rnBlockCode').textContent = 'Якщо це помилка — зверніться до адміністратора гри й назвіть код: ' + (me && me.id || '—');
  freeze();
  clearInterval(blockTimer);
  blockTimer = setInterval(() => {
    if (!blockInfo) return clearInterval(blockTimer);
    freeze();
    if (blockInfo.forever) { ge('rnBlockLeft').textContent = ''; return; }
    const ms = blockInfo.until - Date.now();
    if (ms <= 0) { hideBlock(); hello(); return; }
    ge('rnBlockLeft').textContent = left(ms);
  }, 1000);
}
function freeze(){
  try { running = false; } catch (e) {}
  document.querySelectorAll('audio,video').forEach(a => { try { if (!a.paused) a.pause(); } catch (e) {} });
}
function hideBlock(){
  blockInfo = null; clearInterval(blockTimer);
  try { localStorage.removeItem(BKEY); } catch (e) {}
  if (blockEl) blockEl.remove();
}

/* ---------- повідомлення ---------- */
function toast(t){
  const e = el('div', 'rnToast', t); document.body.appendChild(e);
  setTimeout(() => e.classList.add('on'), 10);
  setTimeout(() => { e.classList.remove('on'); setTimeout(() => e.remove(), 400); }, 2600);
}

/* ---------- стилі ---------- */
const css = `
.rnSheet .rnTabs{display:flex;gap:6px;flex-wrap:wrap}
.rnTabs button{flex:1 1 70px;padding:9px 6px;font-size:.82rem}
.rnTabs button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.rnBody{display:flex;flex-direction:column;gap:8px;min-height:160px}
.rnBody h3{margin:10px 0 2px}
.rnList{display:flex;flex-direction:column;gap:6px}
.rnRow{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:14px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.08)}
.rnRow.rnMine{background:rgba(255,209,102,.18);border-color:rgba(255,209,102,.55)}
.rnRow .rk{font-family:var(--display);min-width:26px;text-align:center;font-weight:800;font-size:.9rem}
.rnRow .nm{flex:1;min-width:0;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rnRow .sub{display:block;font-size:.74rem;color:var(--muted);font-weight:500;overflow:hidden;text-overflow:ellipsis}
.rnRow .val{font-family:var(--display);font-size:.8rem;white-space:nowrap;text-align:right}
.rnRow .st{color:var(--accent);font-size:.8rem;letter-spacing:1px;white-space:nowrap}
.rnDot{width:10px;height:10px;border-radius:50%;background:#7fd14a;box-shadow:0 0 10px #7fd14a;flex:none;animation:rnPulse 1.6s infinite}
@keyframes rnPulse{50%{opacity:.4}}
.rnNote,.rnEmpty{margin:0;font-size:.85rem;color:var(--muted)}
.rnEmpty{text-align:center;padding:18px 6px}
.rnBtns{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.rnBtns>button{flex:1 1 auto;padding:9px 10px;font-size:.85rem}
.rnRes{flex:1 1 100%;width:100%;max-width:440px;box-sizing:border-box;margin-top:10px;padding:10px 12px;border-radius:16px;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;gap:8px;text-align:left}
.rnTime b{font-family:var(--display);font-size:1.05rem;color:var(--accent)}
.rnTime span{font-size:.85rem;color:var(--muted)}
.rnRank{font-size:.85rem;color:var(--muted);display:flex;flex-direction:column;gap:6px}
.rnRank .rnRow{padding:6px 10px}
.rnPlace{color:var(--ink);font-weight:700}
.rnPre{flex:1 1 100%;margin-top:8px;font-size:.82rem;color:var(--muted);text-align:center}
.rnHub .rnHubSub{font-size:.8rem;color:var(--muted)}
.rnFaces{display:flex;flex-wrap:wrap;gap:5px}
.rnFace{font-size:.72rem;padding:3px 8px;border-radius:999px;background:rgba(127,209,74,.18);border:1px solid rgba(127,209,74,.45);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rnFace::before{content:"● ";color:#7fd14a}
.rnMe{display:flex;flex-direction:column;gap:6px;align-items:flex-start;padding:12px;border-radius:16px;background:rgba(255,255,255,.08)}
.rnBig{font-family:var(--display);font-size:1.25rem;font-weight:800}
.rnCode{flex:1 1 160px;font-family:ui-monospace,Consolas,monospace;font-size:1.1rem;letter-spacing:.08em;padding:10px 12px;border-radius:12px;background:rgba(0,0,0,.3);border:1px dashed rgba(255,209,102,.6);color:var(--accent);text-align:center;user-select:all}
.rnIn{width:100%;padding:12px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.3);color:var(--ink);font:inherit;font-size:1.05rem;outline:none;box-sizing:border-box}
.rnIn:focus{border-color:var(--accent)}
.rnErr{color:#ff9b8f!important;min-height:1em;font-size:.85rem}
.rnLink{background:none!important;border:0!important;box-shadow:none!important;color:var(--muted);text-decoration:underline;font-size:.82rem;padding:4px}
.rnPick{display:flex;align-items:center;gap:10px;justify-content:center}
.rnPick button{padding:6px 14px}
.rnPick b{font-family:var(--display);min-width:110px;text-align:center}
#rnNick{z-index:60}#rnStats{z-index:55}
#rnBlock{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:radial-gradient(ellipse at center,rgba(60,8,8,.96),rgba(5,8,10,.99));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#fff;font-family:var(--body,system-ui),sans-serif;text-align:center}
.rnBlockBox{max-width:420px;display:flex;flex-direction:column;gap:10px;align-items:center;padding:26px 22px;border-radius:24px;background:rgba(255,255,255,.06);border:1px solid rgba(255,90,70,.45);box-shadow:0 20px 60px rgba(0,0,0,.6)}
.rnBlockIc{font-size:64px;line-height:1}
.rnBlockBox h2{margin:0;font-family:var(--display,system-ui);font-size:1.5rem}
.rnBlockBox p{margin:0;color:#e9d6d3;font-size:.95rem}
.rnBlockReason{font-weight:700;color:#fff!important}
.rnBlockLeft{font-family:var(--display,monospace);font-size:2rem;color:#ffd166;letter-spacing:.04em;min-height:1em}
.rnBlockLeft:empty{display:none}
.rnBlockCode{font-size:.8rem!important;color:#b9a9a6!important}
.rnBlockBox button{margin-top:6px;padding:12px 20px}
.rnToast{position:fixed;left:50%;bottom:90px;transform:translate(-50%,20px);opacity:0;z-index:99;background:#0d2a33;color:#fff;border:1px solid rgba(255,209,102,.6);padding:10px 18px;border-radius:999px;font-weight:700;transition:.3s;pointer-events:none;max-width:90vw;text-align:center}
.rnToast.on{opacity:1;transform:translate(-50%,0)}
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

init();
})();
