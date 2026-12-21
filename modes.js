'use strict';
/* Tryby lotka-po-lotce: Shanghai oraz trening double (dookoła tarczy).
   Wspólny zapis: m.turns = [{ p, d: [...lotki], end? }], wizyta ma max 3 lotki. */

const isX01 = m => !m.mode || m.mode === 'x01';
const hasTurns = m => isX01(m) ? m.legs.some(l => l.turns.length) : m.turns.length > 0;
const lastOf = a => a[a.length - 1];
const openTurn = m => { const t = lastOf(m.turns); return t && t.d.length < 3 && !t.end ? t : null; };
function modeLabel(m) {
  if (m.mode === 'shanghai') return `Shanghai 1–${m.rounds}`;
  if (m.mode === 'doubles') return 'Trening double';
  return String(m.start);
}
function finishMatch(m) {
  m.finished = true; m.end = Date.now();
  db.matches.push(JSON.parse(JSON.stringify(m)));
}
function unfinish(m) {
  if (!m.finished) return;
  m.finished = false; m.winner = null; m.tie = false; m.shanghai = false; delete m.end;
  db.matches = db.matches.filter(x => x.id !== m.id);
}
const slotsHtml = (items) => `<div class="slots">${[0, 1, 2].map(i =>
  `<div class="slot ${items[i] ? items[i].cls : ''}">${items[i] ? items[i].txt : ''}</div>`).join('')}</div>`;
const gameTop = (m, title) => `<div class="gtop"><button data-a="leave">‹</button><div class="t">${title}</div>
  <button data-a="mute" title="Lektor">${db.settings.tts ? '🔊' : '🔇'}</button><button data-a="gmenu">⋯</button></div>`;
const summaryButtons = `<div class="row"><button class="btn primary" data-a="rematch">Rewanż</button>
  <button class="btn" data-a="undo">↶ Cofnij</button><button class="btn ghost" data-a="close">Koniec</button></div>`;

/* ================= SHANGHAI =================
   Runda N: liczą się tylko trafienia w N (S = N, D = 2N, T = 3N).
   Single + double + triple w jednej rundzie = SHANGHAI = natychmiastowa wygrana. */
function newShanghai(s) {
  return { id: uid(), mode: 'shanghai', rounds: s.shRounds, players: s.players.slice(), date: Date.now(),
    turns: [], finished: false, winner: null };
}
const shTurnPts = t => t.d.reduce((a, v) => a + v, 0) * t.r;
const shScore = (m, p) => m.turns.reduce((a, t) => a + (t.p === p ? shTurnPts(t) : 0), 0);
function shActive(m) {
  const o = openTurn(m); if (o) return o.p;
  const t = lastOf(m.turns); return t ? (t.p + 1) % m.players.length : 0;
}
function shRound(m) {
  const o = openTurn(m); if (o) return o.r;
  return Math.floor(m.turns.length / m.players.length) + 1;
}
function shDart(v) {
  const m = db.current; if (!m || m.finished) return;
  let t = openTurn(m);
  if (!t) { t = { p: shActive(m), r: shRound(m), d: [] }; m.turns.push(t); }
  t.d.push(v);
  const name = pName(m.players[t.p]), say = [];
  if ([1, 2, 3].every(x => t.d.includes(x))) {
    t.end = 1; m.shanghai = true; m.winner = t.p; finishMatch(m);
    buzz([80, 60, 80, 60, 250]);
    say.push(`Shanghai! Wygrywa ${name}!`);
  } else if (t.d.length === 3) {
    say.push(shTurnPts(t) ? `${shTurnPts(t)}.` : 'Zero.');
    if (t.r === m.rounds && t.p === m.players.length - 1) {
      const sc = m.players.map((_, i) => shScore(m, i)), best = Math.max(...sc);
      const top = sc.map((v, i) => v === best ? i : -1).filter(i => i >= 0);
      if (top.length > 1) { m.tie = true; say.push('Remis!'); }
      else { m.winner = top[0]; say.push(m.players.length > 1 ? `Wygrywa ${pName(m.players[top[0]])}!` : `Koniec. Wynik ${best}.`); }
      finishMatch(m);
    } else if (t.p === m.players.length - 1) say.push(`Runda ${t.r + 1}.`);
  }
  save(); render(); speak(say.join(' '));
}
function shRender(m) {
  const n = m.players.length, act = m.finished ? -1 : shActive(m), r = Math.min(shRound(m), m.rounds);
  const o = openTurn(m), cur = o ? o.d : [];
  const cards = m.players.map((pid, i) => {
    const ts = m.turns.filter(t => t.p === i && (t.d.length === 3 || t.end)), last = lastOf(ts);
    return `<div class="pc ${i === act ? 'act' : ''}"><div class="pn">${esc(pName(pid))}</div>
      <div class="rem">${shScore(m, i)}</div>
      <div class="meta">${last ? `runda ${last.r}: ${shTurnPts(last)}` : '—'}</div></div>`;
  }).join('');
  let bottom;
  if (m.finished) {
    const rows = m.players.map((pid, i) => ({ i, s: shScore(m, i) })).sort((a, b) => b.s - a.s)
      .map(x => `<tr><td>${x.i === m.winner ? '🏆 ' : ''}${esc(pName(m.players[x.i]))}</td><td>${x.s}</td></tr>`).join('');
    const head = m.shanghai ? `SHANGHAI! ${esc(pName(m.players[m.winner]))} wygrywa!` : m.tie ? 'Remis!' :
      n > 1 ? `${esc(pName(m.players[m.winner]))} wygrywa!` : `Wynik: ${shScore(m, 0)}`;
    bottom = `<div class="summary"><div class="trophy">${m.shanghai ? '💥' : '🏆'}</div><h2>${head}</h2>
      <table><tr><th>Gracz</th><th>Punkty</th></tr>${rows}</table>${summaryButtons}</div>`;
  } else {
    const lab = v => ['', 'S', 'D', 'T'][v] + r;
    bottom = `
      <div class="target">Cel: <b>${r}</b></div>
      <div class="inrow"><button class="iconbtn" data-a="undo" title="Cofnij lotkę">↶</button>
        ${slotsHtml(cur.map(v => ({ txt: v ? lab(v) : '✕', cls: v ? 'hit' : 'miss' })))}</div>
      <div class="bigpad four">
        <button class="miss" data-a="sh" data-v="0">PUDŁO</button>
        <button data-a="sh" data-v="1">S ${r}<small>${r} pkt</small></button>
        <button data-a="sh" data-v="2">D ${r}<small>${2 * r} pkt</small></button>
        <button data-a="sh" data-v="3">T ${r}<small>${3 * r} pkt</small></button>
      </div>`;
  }
  $('#view-game').innerHTML = `<div class="game">${gameTop(m, `Shanghai · Runda ${r}/${m.rounds}`)}
    <div class="players ${n === 1 ? 'one' : ''} ${n > 2 ? 'many' : ''}">${cards}</div>${bottom}</div>`;
}

/* ================= TRENING DOUBLE (dookoła tarczy) =================
   D1 → D2 → … → D20 → Bull. Rzucasz, aż trafisz, potem następny. Wynik = liczba lotek. */
const DBL_N = 21;
const dblName = i => i < 20 ? 'D' + (i + 1) : 'Bull';
const dblSay = i => i < 20 ? `Double ${i + 1}` : 'Bull';
function newDoubles(s) {
  return { id: uid(), mode: 'doubles', players: s.players.slice(), date: Date.now(), turns: [], finished: false, winner: null };
}
const dblDarts = (m, p) => m.turns.reduce((a, t) => a + (t.p === p ? t.d.length : 0), 0);
const dblHits = (m, p) => m.turns.reduce((a, t) => a + (t.p === p ? t.d.filter(x => x.h).length : 0), 0);
const dblDone = (m, p) => dblHits(m, p) >= DBL_N;
function dblActive(m) {
  const o = openTurn(m); if (o) return o.p;
  const n = m.players.length, t = lastOf(m.turns), start = t ? t.p + 1 : 0;
  for (let k = 0; k < n; k++) { const p = (start + k) % n; if (!dblDone(m, p)) return p; }
  return -1;
}
function dblDart(h) {
  const m = db.current; if (!m || m.finished) return;
  let t = openTurn(m);
  if (!t) { const p = dblActive(m); if (p < 0) return; t = { p, d: [] }; m.turns.push(t); }
  const target = dblHits(m, t.p);
  t.d.push({ t: target, h: h ? 1 : 0 });
  const name = pName(m.players[t.p]), say = [];
  if (h && target + 1 >= DBL_N) {
    t.end = 1;
    say.push(`${name} kończy w ${dblDarts(m, t.p)} lotkach!`);
    if (dblActive(m) < 0) {
      const d = m.players.map((_, i) => dblDarts(m, i)), best = Math.min(...d);
      m.winner = d.indexOf(best); m.tie = d.filter(x => x === best).length > 1;
      finishMatch(m);
    }
  } else if (h) say.push(dblSay(target + 1));
  if (t.d.length === 3 && !m.finished && m.players.length > 1) {
    const np = dblActive(m);
    if (np >= 0 && np !== t.p) say.push(`${pName(m.players[np])}, ${dblSay(dblHits(m, np))}.`);
  }
  save(); render(); speak(say.join(' '));
}
function dblRender(m) {
  const n = m.players.length, act = m.finished ? -1 : dblActive(m);
  const o = openTurn(m), cur = o ? o.d : [];
  const cards = m.players.map((pid, i) => {
    const hits = dblHits(m, i), darts = dblDarts(m, i), done = hits >= DBL_N;
    return `<div class="pc ${i === act ? 'act' : ''}"><div class="pn">${esc(pName(pid))}</div>
      <div class="rem">${done ? '✓' : dblName(hits)}</div>
      <div class="meta">${hits}/${DBL_N} · lotki ${darts} · ${darts ? Math.round(hits / darts * 100) : 0}%</div></div>`;
  }).join('');
  let bottom;
  if (m.finished) {
    const rows = m.players.map((pid, i) => ({ i, d: dblDarts(m, i), h: dblHits(m, i) })).sort((a, b) => a.d - b.d)
      .map(x => `<tr><td>${x.i === m.winner && n > 1 ? '🏆 ' : ''}${esc(pName(m.players[x.i]))}</td><td>${x.d}</td><td>${Math.round(x.h / x.d * 100)}%</td></tr>`).join('');
    const head = n === 1 ? `Ukończone w ${dblDarts(m, 0)} lotkach` : m.tie ? 'Remis!' : `${esc(pName(m.players[m.winner]))} wygrywa!`;
    bottom = `<div class="summary"><div class="trophy">🎯</div><h2>${head}</h2>
      <table><tr><th>Gracz</th><th>Lotki</th><th>Skut.</th></tr>${rows}</table>${summaryButtons}</div>`;
  } else {
    const hits = dblHits(m, act);
    const strip = Array.from({ length: DBL_N }, (_, i) =>
      `<span class="${i < hits ? 'ok' : i === hits ? 'now' : ''}">${i < 20 ? i + 1 : 'B'}</span>`).join('');
    bottom = `
      <div class="target">Rzucasz w: <b>${dblName(hits)}</b></div>
      <div class="strip">${strip}</div>
      <div class="inrow"><button class="iconbtn" data-a="undo" title="Cofnij lotkę">↶</button>
        ${slotsHtml(cur.map(x => ({ txt: x.h ? '✓ ' + dblName(x.t) : '✕', cls: x.h ? 'hit' : 'miss' })))}</div>
      <div class="bigpad two">
        <button class="miss" data-a="dbl" data-v="0">PUDŁO</button>
        <button class="hitb" data-a="dbl" data-v="1">TRAFIONY<small>${dblName(hits)}</small></button>
      </div>`;
  }
  $('#view-game').innerHTML = `<div class="game">${gameTop(m, 'Trening double · dookoła tarczy')}
    <div class="players ${n === 1 ? 'one' : ''} ${n > 2 ? 'many' : ''}">${cards}</div>${bottom}</div>`;
}

/* ================= WSPÓLNE ================= */
function renderDartMode(m) { (m.mode === 'shanghai' ? shRender : dblRender)(m); }
function undoDart(m) {
  unfinish(m);
  const t = lastOf(m.turns);
  if (!t) { toast('Nie ma czego cofać'); return; }
  t.d.pop(); delete t.end;
  if (!t.d.length) m.turns.pop();
  save(); render(); toast('Cofnięto lotkę');
}
function newModeMatch(s) { return s.mode === 'shanghai' ? newShanghai(s) : newDoubles(s); }
function dartModeKey(m, k) {
  if (k === 'Backspace') return undo();
  if (m.mode === 'shanghai' && /^[0-3]$/.test(k)) shDart(+k);
  if (m.mode === 'doubles' && /^[01]$/.test(k)) dblDart(+k);
}

/* ================= STATYSTYKI TRYBÓW ================= */
function shStats(pid) {
  const st = { games: 0, won: 0, best: 0, total: 0, rounds: 0, shanghais: 0 };
  for (const m of db.matches) {
    if (m.mode !== 'shanghai') continue;
    const pi = m.players.indexOf(pid); if (pi < 0) continue;
    st.games++;
    if (m.finished && m.winner === pi && !m.tie) st.won++;
    if (m.shanghai && m.winner === pi) st.shanghais++;
    const s = shScore(m, pi); st.total += s; st.best = Math.max(st.best, s);
    st.rounds += m.turns.filter(t => t.p === pi).length;
  }
  return st;
}
function dblStats(pid) {
  const st = { sessions: 0, completed: 0, best: null, dartsDone: 0, darts: 0, hits: 0, per: Array.from({ length: DBL_N }, () => [0, 0]) };
  for (const m of db.matches) {
    if (m.mode !== 'doubles') continue;
    const pi = m.players.indexOf(pid); if (pi < 0) continue;
    st.sessions++;
    for (const t of m.turns) if (t.p === pi) for (const x of t.d) { st.darts++; st.hits += x.h; st.per[x.t][0] += x.h; st.per[x.t][1]++; }
    if (dblDone(m, pi)) {
      const d = dblDarts(m, pi); st.completed++; st.dartsDone += d;
      if (st.best === null || d < st.best) st.best = d;
    }
  }
  return st;
}
function modeStatsHtml(pid, tile) {
  const sh = shStats(pid), dl = dblStats(pid);
  let h = '';
  if (sh.games) h += `<h2>Shanghai</h2><div class="tiles">
    ${tile(`${sh.won}/${sh.games}`, 'wygrane / gry')}${tile(sh.best, 'najlepszy wynik', 1)}${tile(fx(sh.total / sh.games), 'średni wynik')}
    ${tile(sh.rounds ? fx(sh.total / sh.rounds) : '–', 'pkt na rundę')}${tile(sh.shanghais, 'shanghaje', 1)}</div>`;
  if (dl.sessions) {
    const cells = dl.per.map(([hh, a], i) => {
      const pc = a ? hh / a : null;
      const cls = pc === null ? '' : pc >= 0.33 ? 'good' : pc >= 0.15 ? 'mid' : 'bad';
      return `<div class="dcell ${cls}"><b>${dblName(i)}</b><span>${pc === null ? '–' : Math.round(pc * 100) + '%'}</span><i>${hh}/${a}</i></div>`;
    }).join('');
    h += `<h2>Trening double</h2><div class="tiles">
      ${tile(dl.darts ? Math.round(dl.hits / dl.darts * 100) + '%' : '–', 'skuteczność', 1)}${tile(dl.best || '–', 'najlepszy (lotki)', 1)}
      ${tile(dl.completed ? fx(dl.dartsDone / dl.completed, 0) : '–', 'średnio lotek')}${tile(`${dl.completed}/${dl.sessions}`, 'ukończone / sesje')}
      ${tile(dl.hits, 'trafione double')}${tile(dl.darts, 'rzucone lotki')}</div>
      <h2>Skuteczność na poszczególnych double</h2><div class="dgrid">${cells}</div>`;
  }
  return h;
}
