'use strict';
/* Dart – licznik wyników (PWA). Dane w localStorage tego telefonu. */
const APP_VERSION = '0.4.2';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fx = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);

/* ================= DANE ================= */
const DB_KEY = 'dart.v1';
const defaultDb = () => ({
  version: 1, players: [], matches: [], current: null,
  settings: { tts: true },
  lastSetup: { mode: 'x01', start: 501, setsToWin: 1, legsToWin: 3, doubleOut: true, shRounds: 7, players: [] },
});
let db;
function loadDb() {
  try { db = Object.assign(defaultDb(), JSON.parse(localStorage.getItem(DB_KEY) || '{}')); }
  catch (e) { db = defaultDb(); }
  db.settings = Object.assign(defaultDb().settings, db.settings);
  db.lastSetup = Object.assign(defaultDb().lastSetup, db.lastSetup);
}
function save() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
  catch (e) { toast('Błąd zapisu: ' + e.message); }
}
const pById = id => db.players.find(p => p.id === id);
const pName = id => (pById(id) || { name: '(usunięty)' }).name;

/* ================= MATEMATYKA DARTA ================= */
const DART_VALUES = (() => {
  const s = new Set([25, 50]);
  for (let i = 1; i <= 20; i++) { s.add(i); s.add(2 * i); s.add(3 * i); }
  return [...s];
})();
const DART_SET = new Set(DART_VALUES);
// Wszystkie sumy możliwe do rzucenia trzema lotkami (179, 178, 176... są niemożliwe)
const POSSIBLE = (() => {
  const v = [0, ...DART_VALUES], s = new Set();
  for (const a of v) for (const b of v) for (const c of v) s.add(a + b + c);
  return s;
})();
// Preferowane double do kończenia i lotki ustawiające
const FIN_PREF = [40, 32, 16, 36, 24, 20, 8, 50, 12, 28, 4, 38, 30, 34, 26, 22, 18, 14, 10, 6, 2];
function dartLabel(v) {
  if (v >= 1 && v <= 20) return String(v);
  if (v === 25) return '25';
  if (v === 50) return 'Bull';
  if (v % 3 === 0 && v / 3 <= 20) return 'T' + v / 3;
  if (v % 2 === 0 && v / 2 <= 20) return 'D' + v / 2;
  return null;
}
const dblLabel = v => v === 50 ? 'Bull' : 'D' + v / 2;
// Trudność lotki ustawiającej (mniej = łatwiej / bardziej "książkowo")
function setupCost(v) {
  if (v === 60) return 0;
  if (v === 57) return 0.5;
  if (v >= 1 && v <= 20) return 1 + (20 - v) * 0.02;
  if (v % 3 === 0 && v / 3 <= 20) return 2;
  if (v === 25) return 3;
  if (v === 50) return 4;
  return 5; // double jako lotka ustawiająca
}
const finCost = f => FIN_PREF.indexOf(f) * 0.4;
// Podpowiedź zakończenia na double: najmniej lotek, potem najłatwiejsza droga
const routeCache = new Map();
function checkoutRoute(rem) {
  if (rem < 2 || rem > 170) return null;
  if (routeCache.has(rem)) return routeCache.get(rem);
  let best = null;
  if (FIN_PREF.includes(rem)) best = { c: 0, r: [dblLabel(rem)] };
  if (!best) for (const f of FIN_PREF) {
    const a = rem - f;
    if (a > 0 && DART_SET.has(a)) { const c = setupCost(a) + finCost(f); if (!best || c < best.c) best = { c, r: [dartLabel(a), dblLabel(f)] }; }
  }
  if (!best) for (const f of FIN_PREF) for (const a of DART_VALUES) {
    const b = rem - f - a;
    if (b > 0 && b <= a && DART_SET.has(b)) {
      const c = setupCost(a) + setupCost(b) + finCost(f);
      if (!best || c < best.c) best = { c, r: [dartLabel(a), dartLabel(b), dblLabel(f)] };
    }
  }
  const r = best ? best.r : null;
  routeCache.set(rem, r);
  return r;
}
// Minimalna liczba lotek do zamknięcia sumy s (null = nie da się)
function minDarts(s, doubleOut) {
  if (doubleOut) { const r = checkoutRoute(s); return r ? r.length : null; }
  if (DART_SET.has(s)) return 1;
  if (DART_VALUES.some(a => DART_SET.has(s - a))) return 2;
  return POSSIBLE.has(s) ? 3 : null;
}

/* ================= LOGIKA MECZU X01 ================= */
const newLeg = (set, leg, starter) => ({ set, leg, starter, turns: [], winner: null });
const curLeg = m => m.legs[m.legs.length - 1];
const remaining = (m, leg, p) => m.start - leg.turns.reduce((s, t) => s + (t.p === p ? t.score : 0), 0);
function activePlayer(m) {
  const leg = curLeg(m);
  return leg.turns.length ? (leg.turns[leg.turns.length - 1].p + 1) % m.players.length : leg.starter;
}
const legsWonInSet = (m, set, p) => m.legs.filter(l => l.set === set && l.winner === p).length;
function setsWon(m, p) {
  let n = 0;
  for (const s of new Set(m.legs.map(l => l.set))) if (legsWonInSet(m, s, p) >= m.legsToWin) n++;
  return n;
}
function newMatch(s) {
  return {
    id: uid(), mode: 'x01', start: s.start, doubleOut: s.doubleOut, setsToWin: s.setsToWin, legsToWin: s.legsToWin,
    players: s.players.slice(), date: Date.now(), legs: [newLeg(1, 1, 0)], winner: null, finished: false,
  };
}
function afterLegWin(m, p) {
  const leg = curLeg(m); leg.winner = p;
  const setDone = legsWonInSet(m, leg.set, p) >= m.legsToWin;
  if (setDone && setsWon(m, p) >= m.setsToWin) { m.finished = true; m.winner = p; m.end = Date.now(); return 'match'; }
  m.legs.push(newLeg(setDone ? leg.set + 1 : leg.set, setDone ? 1 : leg.leg + 1, m.legs.length % m.players.length));
  return setDone ? 'set' : 'leg';
}

function submitScore(s) {
  const m = db.current; if (!m || m.finished) return;
  if (!Number.isInteger(s) || !POSSIBLE.has(s)) { toast(`${s} – takiej sumy nie da się rzucić`); speak('Nieprawidłowy wynik'); return; }
  const leg = curLeg(m), p = activePlayer(m), left = remaining(m, leg, p) - s;
  if (left === 0) {
    const min = minDarts(s, m.doubleOut);
    if (min === null) { toast(`${s} nie da się zamknąć na double`); return commit(m, { p, score: 0, raw: s, bust: 1, darts: 3 }); }
    if (min < 3) return askDarts(min, d => commit(m, { p, score: s, raw: s, darts: d }));
    return commit(m, { p, score: s, raw: s, darts: 3 });
  }
  const bust = left < 0 || (m.doubleOut && left === 1);
  commit(m, bust ? { p, score: 0, raw: s, bust: 1, darts: 3 } : { p, score: s, raw: s, darts: 3 });
}

function commit(m, t) {
  const leg = curLeg(m);
  leg.turns.push(t);
  let res = null;
  if (!t.bust && remaining(m, leg, t.p) === 0) res = afterLegWin(m, t.p);
  if (res === 'match') db.matches.push(JSON.parse(JSON.stringify(m)));
  save();
  render();
  const name = pName(m.players[t.p]);
  if (t.raw === 180 && !t.bust) buzz([80, 60, 80, 60, 250]);
  // Po rzucie: sama suma (albo fura / wygrany leg). Potem zapowiedź dla następnego gracza, gdy ma 170 lub mniej.
  const say = [];
  if (t.bust) say.push('Fura.');
  else if (res === 'match') say.push(`Mecz wygrywa ${name}!`);
  else if (res === 'set') say.push(`${name} wygrywa seta.`);
  else if (res === 'leg') say.push(`${name} wygrywa lega.`);
  else say.push(t.raw === 0 ? 'Zero.' : `${t.raw}.`);
  if (!m.finished) {
    const np = activePlayer(m), nr = remaining(m, curLeg(m), np);
    if (nr <= 170) {
      say.push(`Pozostało ${nr}, ${pName(m.players[np])}.`);
      const route = m.doubleOut ? checkoutRoute(nr) : null;
      if (route) { const r = routeSpeech(route); say.push(r[0].toUpperCase() + r.slice(1) + '.'); }
    }
  }
  speak(say.join(' '));
}

// NO SCORE = fura (za dużo punktów). Dostępne, gdy graczowi zostało mniej niż 180.
function noScore() {
  const m = db.current; if (!m || m.finished) return;
  const p = activePlayer(m);
  if (remaining(m, curLeg(m), p) >= 180) return;
  inputBuf = '';
  commit(m, { p, score: 0, raw: 0, bust: 1, darts: 3 });
}

function undo() {
  const m = db.current; if (!m) return;
  if (!isX01(m)) return undoDart(m);
  if (m.finished) {
    m.finished = false; m.winner = null; delete m.end;
    db.matches = db.matches.filter(x => x.id !== m.id);
  }
  let leg = curLeg(m);
  if (!leg.turns.length && m.legs.length > 1) { m.legs.pop(); leg = curLeg(m); }
  if (!leg.turns.length) { toast('Nie ma czego cofać'); return; }
  const t = leg.turns.pop(); leg.winner = null;
  save(); render();
  toast(`Cofnięto: ${pName(m.players[t.p])} – ${t.raw}`);
}

/* ================= STATYSTYKI ================= */
function emptyStats() {
  return { matches: 0, won: 0, legs: 0, legsWon: 0, points: 0, darts: 0, f9p: 0, f9d: 0, hi: 0, hiCo: 0,
    bestLeg: null, c60: 0, c100: 0, c140: 0, c180: 0, busts: 0, form: [], freq: {} };
}
function accum(st, m, pi) {
  st.matches++;
  if (m.finished && m.winner === pi) st.won++;
  let mp = 0, md = 0;
  for (const leg of m.legs) {
    const ts = leg.turns.filter(t => t.p === pi);
    if (!ts.length) continue;
    st.legs++;
    ts.forEach((t, i) => {
      st.points += t.score; st.darts += t.darts; mp += t.score; md += t.darts;
      if (i < 3) { st.f9p += t.score; st.f9d += t.darts; }
      if (t.bust) st.busts++; else if (t.raw > 0) st.freq[t.raw] = (st.freq[t.raw] || 0) + 1;
      const s = t.score;
      if (s > st.hi) st.hi = s;
      if (s === 180) st.c180++; else if (s >= 140) st.c140++; else if (s >= 100) st.c100++; else if (s >= 60) st.c60++;
    });
    if (leg.winner === pi) {
      st.legsWon++;
      st.hiCo = Math.max(st.hiCo, ts[ts.length - 1].score);
      const d = ts.reduce((a, t) => a + t.darts, 0);
      if (m.start === 501 && (st.bestLeg === null || d < st.bestLeg)) st.bestLeg = d;
    }
  }
  if (md) st.form.push({ avg: mp / md * 3, date: m.date, won: m.finished && m.winner === pi, m });
  return st;
}
function finalize(st) {
  st.avg = st.darts ? st.points / st.darts * 3 : 0;
  st.f9 = st.f9d ? st.f9p / st.f9d * 3 : 0;
  return st;
}
function playerStats(pid) {
  const st = emptyStats();
  for (const m of db.matches) { if (!isX01(m)) continue; const pi = m.players.indexOf(pid); if (pi >= 0) accum(st, m, pi); }
  return finalize(st);
}
const matchStats = (m, pi) => finalize(accum(emptyStats(), m, pi));

// Szybkie przyciski: najczęstsze sumy gracza + typowe wartości
const QUICK_DEFAULT = [41, 45, 60, 81, 85, 100, 140, 121, 180, 66, 95];
function quickScores(pid) {
  const freq = {};
  const add = m => {
    const pi = m.players.indexOf(pid); if (pi < 0 || !isX01(m)) return;
    for (const l of m.legs) for (const t of l.turns) if (t.p === pi && !t.bust && t.raw > 0) freq[t.raw] = (freq[t.raw] || 0) + 1;
  };
  db.matches.forEach(add);
  if (db.current && !db.matches.some(x => x.id === db.current.id)) add(db.current);
  // 26 zawsze jest najmniejszym przyciskiem; z historii brane są tylko sumy powyżej 26
  const top = [26].concat(Object.entries(freq).filter(e => e[1] >= 2 && +e[0] > 26).sort((a, b) => b[1] - a[1]).map(e => +e[0]).slice(0, 7));
  for (const v of QUICK_DEFAULT) { if (top.length >= 8) break; if (!top.includes(v)) top.push(v); }
  return top.sort((a, b) => a - b);
}

/* ================= LEKTOR ================= */
let plVoice = null;
function pickVoice() { if (window.speechSynthesis) plVoice = speechSynthesis.getVoices().find(v => /^pl/i.test(v.lang)) || null; }
function speak(text) {
  if (!db.settings.tts || !window.speechSynthesis || !text) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pl-PL'; if (plVoice) u.voice = plVoice; u.rate = 1.05;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
// "T19" -> "triple 19", "D12" -> "double 12", "Bull" -> "bull"
const routeSpeech = route => route.map(l => l === 'Bull' ? 'bull' : l[0] === 'T' ? 'triple ' + l.slice(1) : l[0] === 'D' ? 'double ' + l.slice(1) : l).join(', ');
const buzz = p => { if (navigator.vibrate) navigator.vibrate(p); };

/* ================= UI: narzędzia ================= */
let view = 'home', inputBuf = '', statsPid = null, pendingDarts = null, toastTm;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTm); toastTm = setTimeout(() => t.classList.add('hidden'), 2600);
}
function openModal(html) { $('#modal-box').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); pendingDarts = null; }
function askDarts(min, cb) {
  pendingDarts = { min, cb };
  openModal(`<h3>Ile lotek na zakończenie?</h3>
    <div class="row">${[1, 2, 3].filter(n => n >= min).map(n => `<button class="btn big" data-a="darts" data-n="${n}">${n}</button>`).join('')}</div>
    <button class="btn ghost" data-a="modal-close">Anuluj</button>`);
}
function resolveDarts(n) { const p = pendingDarts; closeModal(); if (p) p.cb(n); }

let wl = null;
async function wake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); }
    else if (!on && wl) { await wl.release(); wl = null; }
  } catch (e) { /* brak wsparcia */ }
}

function show(v) {
  view = v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('hidden', s.id !== 'view-' + v));
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  document.body.classList.toggle('in-game', v === 'game');
  $('#tabs').classList.toggle('hidden', v === 'game');
  if (v === 'game') wake(true); else wake(false);
  render();
  window.scrollTo(0, 0);
}
function render() { ({ home: renderHome, game: renderGame, players: renderPlayers, stats: renderStats, settings: renderSettings })[view](); }

/* ================= EKRAN: NOWA GRA ================= */
const stepper = (k, v) => `<div class="stepper"><button data-a="step" data-k="${k}" data-d="-1">−</button><b>${v}</b><button data-a="step" data-k="${k}" data-d="1">+</button></div>`;
function renderHome() {
  const s = db.lastSetup;
  s.players = s.players.filter(id => pById(id));
  const cur = db.current;
  $('#view-home').innerHTML = `
    <h1>🎯 Dart</h1>
    ${cur ? `<div class="card resume"><div><b>${cur.finished ? 'Ostatnia gra' : 'Gra w toku'}</b><br>
      <small>${modeLabel(cur)} · ${cur.players.map(id => esc(pName(id))).join(' vs ')}</small></div>
      <button class="btn primary" data-a="resume">${cur.finished ? 'Wynik' : 'Kontynuuj'}</button></div>` : ''}
    <h2>Gracze <small>– kolejność dotknięć = kolejność rzucania</small></h2>
    <div class="chips">${db.players.map(p => {
      const i = s.players.indexOf(p.id);
      return `<button class="chip ${i >= 0 ? 'on' : ''}" data-a="pick" data-id="${p.id}">${i >= 0 ? `<span class="ord">${i + 1}</span>` : ''}${esc(p.name)}</button>`;
    }).join('') || '<small>Dodaj pierwszego gracza ↓</small>'}</div>
    <form class="add" data-form="addPlayer"><input name="pname" placeholder="Nowy gracz" maxlength="20" autocomplete="off"><button class="btn">Dodaj</button></form>
    <h2>Rodzaj gry</h2>
    <div class="seg">${[501, 301, 101].map(v => `<button class="${s.mode === 'x01' && s.start === v ? 'on' : ''}" data-a="startval" data-v="${v}">${v}</button>`).join('')}</div>
    <div class="seg"><button class="${s.mode === 'shanghai' ? 'on' : ''}" data-a="mode" data-v="shanghai">Shanghai</button><button class="${s.mode === 'doubles' ? 'on' : ''}" data-a="mode" data-v="doubles">Trening double</button></div>
    ${s.mode === 'x01' ? `
    <div class="opt"><span>Sety do wygrania</span>${stepper('setsToWin', s.setsToWin)}</div>
    <div class="opt"><span>${s.setsToWin > 1 ? 'Legi do wygrania seta' : 'Legi do wygrania'}</span>${stepper('legsToWin', s.legsToWin)}</div>
    <label class="opt"><span>Kończenie na double</span><input type="checkbox" data-a="dout" ${s.doubleOut ? 'checked' : ''}></label>` : ''}
    ${s.mode === 'shanghai' ? `
    <div class="opt"><span>Liczba rund</span><div class="seg mini">${[7, 20].map(v => `<button class="${s.shRounds === v ? 'on' : ''}" data-a="shr" data-v="${v}">1–${v}</button>`).join('')}</div></div>
    <div class="note">W rundzie N liczą się tylko trafienia w N: single = N, double = 2×N, triple = 3×N. Single + double + triple w jednej rundzie = <b>SHANGHAI</b> i natychmiastowa wygrana. Wpisujesz każdą lotkę: pudło / S / D / T.</div>` : ''}
    ${s.mode === 'doubles' ? `
    <div class="note">Dookoła tarczy: D1 → D2 → … → D20 → Bull. Rzucasz w dany double, aż trafisz – potem następny. Wynik to liczba zużytych lotek. Przy kilku graczach rzucacie na zmianę po 3 lotki.</div>` : ''}
    <button class="btn primary wide" data-a="go" ${s.players.length ? '' : 'disabled'}>Start</button>`;
}
function addPlayer(name) {
  name = name.trim();
  if (!name) return null;
  if (db.players.some(p => p.name.toLowerCase() === name.toLowerCase())) { toast('Taki gracz już istnieje'); return null; }
  const p = { id: uid(), name, created: Date.now() };
  db.players.push(p); save();
  return p;
}
function startGame() {
  const s = db.lastSetup;
  if (!s.players.length) return;
  if (db.current && !db.current.finished && !confirm('Przerwać bieżącą grę? Nie zostanie zapisana.')) return;
  db.current = s.mode === 'x01' ? newMatch(s) : newModeMatch(s); inputBuf = ''; save(); show('game');
}

/* ================= EKRAN: GRA ================= */
function renderGame() {
  const m = db.current;
  if (!m) return show('home');
  if (!isX01(m)) return renderDartMode(m);
  const leg = curLeg(m), n = m.players.length, act = m.finished ? -1 : activePlayer(m);
  const fmt = (m.setsToWin > 1 ? `Set ${leg.set} · ` : '') + `Leg ${leg.leg}`;
  const target = m.setsToWin > 1 ? `do ${m.setsToWin} setów, ${m.legsToWin} legów` : `do ${m.legsToWin} legów`;
  const cards = m.players.map((pid, i) => {
    const rem = remaining(m, leg, i), ts = leg.turns.filter(t => t.p === i), last = ts[ts.length - 1];
    const ms = matchStats(m, i), route = m.doubleOut && !m.finished ? checkoutRoute(rem) : null;
    const dl = ts.reduce((a, t) => a + t.darts, 0);
    const legAvg = dl ? ts.reduce((a, t) => a + t.score, 0) / dl * 3 : 0;
    const lastTxt = last ? (last.bust ? (last.raw ? `fura (${last.raw})` : 'fura') : `ost. ${last.raw}`) : '—';
    const won = m.setsToWin > 1 ? `S ${setsWon(m, i)} · L ${legsWonInSet(m, leg.set, i)}` : `Legi ${legsWonInSet(m, leg.set, i)}`;
    return `<div class="pc ${i === act ? 'act' : ''}">
      <div class="pn">${esc(pName(pid))}${leg.starter === i ? '<i class="st" title="zaczynał lega"></i>' : ''}</div>
      <div class="rem">${rem}</div>
      <div class="avg" title="średnia meczu / średnia tego lega">⌀ ${fx(ms.avg, 2)} <span>/ ${dl ? fx(legAvg, 2) : '–'}</span></div>
      <div class="meta">${won} · ${lastTxt} · lotki ${dl}</div>
      ${route ? `<div class="co">${route.join(' · ')}</div>` : ''}
    </div>`;
  }).join('');

  let bottom;
  if (m.finished) {
    const rows = m.players.map((pid, i) => {
      const st = matchStats(m, i);
      return `<tr><td>${i === m.winner ? '🏆 ' : ''}${esc(pName(pid))}</td><td>${m.setsToWin > 1 ? setsWon(m, i) : st.legsWon}</td>
        <td>${fx(st.avg)}</td><td>${fx(st.f9)}</td><td>${st.c100 + st.c140 + st.c180}</td><td>${st.c180}</td><td>${st.hiCo || '–'}</td></tr>`;
    }).join('');
    bottom = `<div class="summary"><div class="trophy">🏆</div><h2>${esc(pName(m.players[m.winner]))} wygrywa!</h2>
      <table><tr><th>Gracz</th><th>${m.setsToWin > 1 ? 'Sety' : 'Legi'}</th><th>⌀</th><th>F9</th><th>100+</th><th>180</th><th>Fin.</th></tr>${rows}</table>
      <div class="row"><button class="btn primary" data-a="rematch">Rewanż</button><button class="btn" data-a="undo">↶ Cofnij</button>
      <button class="btn ghost" data-a="close">Koniec</button></div></div>`;
  } else {
    const q = quickScores(m.players[act]);
    const canBust = remaining(m, leg, act) < 180;
    bottom = `
      <div class="inrow">
        <button class="iconbtn" data-a="undo" title="Cofnij ostatni rzut">↶</button>
        <div id="disp" class="disp"></div>
        <button class="noscore" data-a="noscore" ${canBust ? '' : 'disabled'}>NO<br>SCORE</button>
      </div>
      <div class="quick">${q.map(v => `<button data-a="q" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="pad">${[1, 2, 3, 'del', 4, 5, 6, 'rem', 7, 8, 9, 'ok', 0].map(k =>
        k === 'del' ? '<button class="del" data-a="k" data-k="del">⌫</button>'
        : k === 'rem' ? '<button class="remk" data-a="k" data-k="rem">POZO&shy;STAŁO</button>'
        : k === 'ok' ? '<button class="ok" data-a="k" data-k="ok">OK</button>'
        : `<button ${k === 0 ? 'class="zero" ' : ''}data-a="k" data-k="${k}">${k}</button>`).join('')}</div>`;
  }
  $('#view-game').innerHTML = `<div class="game">
    <div class="gtop"><button data-a="leave">‹</button><div class="t">${m.start}${m.doubleOut ? ' DO' : ''} · ${fmt} · <small>${target}</small></div><button data-a="mute" title="Lektor">${db.settings.tts ? '🔊' : '🔇'}</button><button data-a="gmenu">⋯</button></div>
    <div class="players ${n === 1 ? 'one' : ''} ${n > 2 ? 'many' : ''}">${cards}</div>
    ${bottom}</div>`;
  updDisp();
}
// Podgląd przed zatwierdzeniem: ile zostanie po wpisanej sumie
function updDisp() {
  const d = $('#disp'), m = db.current; if (!d || !m || m.finished) return;
  if (inputBuf === '') { d.className = 'disp'; d.innerHTML = '<span class="ph">wpisz wynik</span>'; return; }
  const s = +inputBuf, left = remaining(m, curLeg(m), activePlayer(m)) - s;
  let info, cls = '';
  if (!POSSIBLE.has(s)) { info = 'niemożliwa suma'; cls = 'bad'; }
  else if (left < 0 || (m.doubleOut && left === 1) || (left === 0 && minDarts(s, m.doubleOut) === null)) { info = 'FURA'; cls = 'bust'; }
  else if (left === 0) { info = 'KONIEC LEGA'; cls = 'win'; }
  else info = `zostanie ${left}`;
  // podpowiedź dla przycisku POZOSTAŁO: wpisana liczba jako to, co zostało
  const thrown = remaining(m, curLeg(m), activePlayer(m)) - s;
  const alt = thrown >= 0 && POSSIBLE.has(thrown) ? `<small>POZOSTAŁO ${s} → rzut ${thrown}</small>` : '';
  d.className = 'disp ' + cls;
  d.innerHTML = `<b>${s}</b><span>${info}</span>${alt}`;
}
function padKey(k) {
  if (k === 'del') inputBuf = inputBuf.slice(0, -1);
  else if (k === 'ok') { if (inputBuf === '') return; const v = +inputBuf; inputBuf = ''; updDisp(); submitScore(v); return; }
  else if (k === 'rem') {
    // wpisana liczba = ile zostało graczowi po rzucie; rzucona suma = obecnie pozostało - wpisana
    if (inputBuf === '') { toast('Wpisz, ile zostało, i wciśnij POZOSTAŁO'); return; }
    const m = db.current, r = +inputBuf, have = remaining(m, curLeg(m), activePlayer(m)), thrown = have - r;
    if (thrown < 0) { toast(`Masz ${have} – nie może zostać więcej`); return; }
    if (!POSSIBLE.has(thrown)) { toast(`To byłby rzut ${thrown} – takiej sumy nie da się rzucić`); return; }
    inputBuf = ''; updDisp(); submitScore(thrown); return;
  }
  else if (inputBuf.length < 3) inputBuf = (inputBuf === '0' ? '' : inputBuf) + k;
  updDisp();
}
function gameMenu() {
  openModal(`<h3>Gra</h3><div class="col">
    <button class="btn" data-a="end-save">Zakończ i zapisz statystyki</button>
    <button class="btn danger" data-a="end-drop">Zakończ bez zapisu</button>
    <button class="btn ghost" data-a="modal-close">Anuluj</button></div>`);
}
function endGame(keep) {
  const m = db.current;
  if (keep && m && hasTurns(m)) { m.abandoned = true; db.matches.push(JSON.parse(JSON.stringify(m))); }
  db.current = null; save(); closeModal(); show('home');
}
function rematch() {
  const m = db.current;
  const players = m.players.slice(1).concat(m.players[0]); // kolejny gracz zaczyna
  if (!isX01(m)) {
    db.lastSetup = Object.assign(db.lastSetup, { mode: m.mode, shRounds: m.rounds || db.lastSetup.shRounds, players });
    db.current = newModeMatch(db.lastSetup);
  } else {
    db.lastSetup = Object.assign(db.lastSetup, { mode: 'x01', start: m.start, setsToWin: m.setsToWin, legsToWin: m.legsToWin, doubleOut: m.doubleOut, players });
    db.current = newMatch(db.lastSetup);
  }
  inputBuf = ''; save(); render();
}

/* ================= EKRAN: GRACZE ================= */
function renderPlayers() {
  $('#view-players').innerHTML = `<h1>Gracze</h1>
    <form class="add" data-form="addPlayer"><input name="pname" placeholder="Imię nowego gracza" maxlength="20" autocomplete="off"><button class="btn primary">Dodaj</button></form>
    <div class="list">${db.players.map(p => {
      const st = playerStats(p.id);
      return `<div class="it"><div class="grow" data-a="openstats" data-id="${p.id}"><b>${esc(p.name)}</b>
        <small>${st.matches} meczów · ⌀ ${fx(st.avg)} · 180: ${st.c180}</small></div>
        <button class="btn" data-a="rename" data-id="${p.id}">✎</button><button class="btn" data-a="delplayer" data-id="${p.id}">🗑</button></div>`;
    }).join('') || '<p class="mut">Brak graczy.</p>'}</div>`;
}

/* ================= EKRAN: STATYSTYKI ================= */
function spark(form) {
  const pts = form.slice(-20);
  if (pts.length < 2) return '<div class="note">Wykres formy pojawi się po dwóch meczach.</div>';
  const vals = pts.map(f => f.avg), lo = Math.min(...vals) - 3, hi = Math.max(...vals) + 3, W = 300, H = 80;
  const xy = vals.map((v, i) => [i / (vals.length - 1) * (W - 20) + 10, H - 10 - (v - lo) / (hi - lo) * (H - 20)]);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <polyline fill="none" stroke="#2ecc71" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${xy.map(p => p.join(',')).join(' ')}"/>
    ${xy.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${pts[i].won ? '#2ecc71' : '#e74c3c'}"/>`).join('')}</svg>`;
}
function renderStats() {
  const el = $('#view-stats');
  if (!db.players.length) { el.innerHTML = '<h1>Statystyki</h1><p class="mut">Najpierw dodaj graczy i rozegraj mecz.</p>'; return; }
  if (!pById(statsPid)) statsPid = db.players[0].id;
  const st = playerStats(statsPid);
  const tile = (v, l, hl) => `<div class="tile ${hl ? 'hl' : ''}"><b>${v}</b><span>${l}</span></div>`;
  const freq = Object.entries(st.freq).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const recent = st.form.slice(-10).reverse();
  el.innerHTML = `<h1>Statystyki</h1>
    <div class="chips" style="margin-top:.75rem">${db.players.map(p => `<button class="chip ${p.id === statsPid ? 'on' : ''}" data-a="openstats" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>
    <h2>X01</h2>
    <div class="tiles">
      ${tile(fx(st.avg), 'średnia (3 lotki)', 1)}${tile(fx(st.f9), 'pierwsze 9', 1)}${tile(st.matches ? Math.round(st.won / st.matches * 100) + '%' : '–', 'wygrane mecze')}
      ${tile(`${st.won}/${st.matches}`, 'mecze W/R')}${tile(`${st.legsWon}/${st.legs}`, 'legi W/R')}${tile(st.bestLeg || '–', 'najlepszy leg 501 (lotki)')}
      ${tile(st.hiCo || '–', 'najwyższy finisz')}${tile(st.hi || '–', 'najwyższa suma')}${tile(st.busts, 'przerzuty')}
      ${tile(st.c180, '180', 1)}${tile(st.c140, '140+')}${tile(st.c100, '100+')}
    </div>
    <h2>Forma (średnia w meczach)</h2>${spark(st.form)}
    <h2>Najczęstsze sumy</h2>
    <div class="freq">${freq.map(([v, c]) => `<span>${v} <i>×${c}</i></span>`).join('') || '<small>Brak danych</small>'}</div>
    ${modeStatsHtml(statsPid, tile)}
    <h2>Ostatnie mecze X01</h2>
    <div class="list">${recent.map(f => {
      const m = f.m, others = m.players.filter(id => id !== statsPid).map(id => esc(pName(id))).join(', ') || 'trening solo';
      const res = m.abandoned ? '<span class="mut">przerw.</span>' : f.won ? '<span class="res-w">W</span>' : (m.players.length > 1 ? '<span class="res-l">P</span>' : '<span class="res-w">✓</span>');
      return `<div class="it">${res}<div class="grow">${m.start} vs ${others}<small>${new Date(m.date).toLocaleDateString('pl-PL')}</small></div><b>${fx(f.avg)}</b></div>`;
    }).join('') || '<small>Brak meczów</small>'}</div>`;
}

/* ================= EKRAN: USTAWIENIA ================= */
function renderSettings() {
  const s = db.settings;
  $('#view-settings').innerHTML = `<h1>Ustawienia</h1>
    <h2>Głos</h2>
    <label class="opt"><span>Głos (lektor)<span class="desc">można też włączać/wyłączać ikoną 🔊 w trakcie gry. Odczytuje rzuconą sumę, a gdy następnemu graczowi zostało 170 lub mniej – także zakończenie: „Pozostało 81, Mateusz. Triple 19, double 12.”</span></span><input type="checkbox" data-a="set-tts" ${s.tts ? 'checked' : ''}></label>
    <h2>Dane</h2>
    <div class="row"><button class="btn" data-a="export">⬇ Eksportuj kopię</button><button class="btn" data-a="import">⬆ Importuj</button></div>
    <input type="file" id="importFile" accept=".json,application/json" class="hidden">
    <div class="note">Dane są zapisane tylko w tym telefonie. Rób co jakiś czas kopię – możesz ją też przenieść na drugi telefon.</div>
    <div class="row" style="margin-top:1rem"><button class="btn danger" data-a="wipe">Usuń wszystkie dane</button></div>
    <p class="mut" style="margin-top:1.5rem;font-size:.75rem">Dart v${APP_VERSION} · ${db.players.length} graczy · ${db.matches.length} meczów</p>`;
}
async function exportData() {
  const name = `dart-kopia-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(db)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Dart – kopia danych' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!Array.isArray(d.players) || !Array.isArray(d.matches)) throw new Error('to nie jest kopia z aplikacji Dart');
      if (!confirm(`Zastąpić obecne dane kopią (${d.players.length} graczy, ${d.matches.length} meczów)?`)) return;
      localStorage.setItem(DB_KEY, JSON.stringify(d)); loadDb(); toast('Zaimportowano'); render();
    } catch (e) { toast('Błąd importu: ' + e.message); }
  };
  r.readAsText(file);
}

/* ================= ZDARZENIA ================= */
document.addEventListener('click', e => {
  const tab = e.target.closest('#tabs button');
  if (tab) return show(tab.dataset.view);
  const el = e.target.closest('[data-a]');
  if (!el || el.type === 'checkbox') return;
  const a = el.dataset.a, d = el.dataset, s = db.lastSetup;
  switch (a) {
    case 'pick': { const i = s.players.indexOf(d.id); i >= 0 ? s.players.splice(i, 1) : s.players.push(d.id); save(); renderHome(); break; }
    case 'startval': s.start = +d.v; s.mode = 'x01'; save(); renderHome(); break;
    case 'mode': s.mode = d.v; save(); renderHome(); break;
    case 'shr': s.shRounds = +d.v; save(); renderHome(); break;
    case 'sh': shDart(+d.v); break;
    case 'dbl': dblDart(+d.v); break;
    case 'step': s[d.k] = Math.max(1, Math.min(d.k === 'setsToWin' ? 9 : 11, s[d.k] + +d.d)); save(); renderHome(); break;
    case 'go': startGame(); break;
    case 'resume': show('game'); break;
    case 'k': padKey(d.k); break;
    case 'q': inputBuf = ''; submitScore(+d.v); break;
    case 'undo': undo(); break;
    case 'noscore': noScore(); break;
    case 'mute':
      db.settings.tts = !db.settings.tts; save();
      if (!db.settings.tts && window.speechSynthesis) speechSynthesis.cancel();
      el.textContent = db.settings.tts ? '🔊' : '🔇';
      toast(db.settings.tts ? 'Lektor włączony' : 'Lektor wyłączony');
      break;
    case 'leave': show('home'); break;
    case 'gmenu': gameMenu(); break;
    case 'end-save': endGame(true); break;
    case 'end-drop': if (confirm('Na pewno? Rzuty z tej gry przepadną.')) endGame(false); break;
    case 'rematch': rematch(); break;
    case 'close': db.current = null; save(); show('home'); break;
    case 'darts': resolveDarts(+d.n); break;
    case 'modal-close': closeModal(); break;
    case 'openstats': statsPid = d.id; show('stats'); break;
    case 'rename': {
      const p = pById(d.id); const n = prompt('Nowa nazwa gracza', p.name);
      if (n && n.trim()) { p.name = n.trim().slice(0, 20); save(); renderPlayers(); }
      break;
    }
    case 'delplayer': {
      const p = pById(d.id);
      if (confirm(`Usunąć gracza ${p.name}? Jego rozegrane mecze zostaną w historii.`)) {
        db.players = db.players.filter(x => x.id !== d.id); s.players = s.players.filter(x => x !== d.id); save(); renderPlayers();
      }
      break;
    }
    case 'export': exportData(); break;
    case 'import': $('#importFile').click(); break;
    case 'wipe':
      if (confirm('Usunąć WSZYSTKICH graczy, mecze i statystyki? Tego nie da się cofnąć.')) { localStorage.removeItem(DB_KEY); loadDb(); render(); toast('Dane usunięte'); }
      break;
  }
});
document.addEventListener('change', e => {
  const a = e.target.dataset.a;
  if (a === 'dout') { db.lastSetup.doubleOut = e.target.checked; save(); }
  else if (a === 'set-tts') { db.settings.tts = e.target.checked; save(); }
  else if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.dataset.form === 'addPlayer') {
    const p = addPlayer(f.elements.namedItem('pname').value);
    if (p) {
      if (view === 'home') db.lastSetup.players.push(p.id);
      save(); render();
    }
  }
});
document.addEventListener('keydown', e => {
  if (view !== 'game' || e.target.tagName === 'INPUT') return;
  if (db.current && !isX01(db.current)) return dartModeKey(db.current, e.key);
  if (/^\d$/.test(e.key)) padKey(e.key);
  else if (e.key === 'Backspace') padKey('del');
  else if (e.key === 'Enter') padKey('ok');
  else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) undo();
  else if (e.key === 'n') noScore();
  else if (e.key === 'p') padKey('rem');
});
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !pendingDarts) closeModal(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && view === 'game') wake(true); });

/* ================= START ================= */
loadDb();
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
show(db.current && !db.current.finished ? 'game' : 'home');
