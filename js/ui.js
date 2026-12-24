// Draws the game and turns taps, drags and key presses into rule calls.
import { count, blocked, hint, links } from './puzzle.js';
import * as G from './game.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEY = 'bridge-base-1';
const C = 100, mid = v => v * C + C / 2;

let S, view = 0, tab = 'ops', sel = 0, msg = '', undo = [], marked = null, confirmNew = false;

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked: play on */ } };
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.v === 1 ? s : null; } catch { return null; } };

// Department buildings, drawn around 0,0 inside a deck of radius 36.
const ART = [
  '<path d="M-20 6Q-20 -8 0 -8Q20 -8 20 6Z" fill="#0b3038"/><path d="M8 -7Q19 -6 20 5L8 4Z" fill="#9fe3ef"/><path d="M-20 0L-31 -5L-31 3Z" fill="#0b3038"/><path d="M-26 -14H26M0 -14V-8M-14 12H16" stroke="#0b3038" stroke-width="4"/>',
  '<path d="M-10 20L0 -2L10 20Z" fill="#0b3038"/><path d="M-22 -14A24 24 0 0 0 14 12Z" fill="#fdfdf9" stroke="#0b3038" stroke-width="4"/><path d="M-4 -1L10 -16" stroke="#0b3038" stroke-width="4"/><circle cx="11" cy="-17" r="4" fill="#f0602b"/>',
  '<path d="M-7 -20H7V-6L20 17Q21 21 17 21H-17Q-21 21 -20 17L-7 -6Z" fill="#fdfdf9" stroke="#0b3038" stroke-width="4"/><path d="M-13 7H13L18 19H-18Z" fill="#7c3fb5"/><circle cx="3" cy="1" r="3" fill="#7c3fb5"/>',
  '<path d="M-22 2H0V20H-22Z" fill="#d5461a"/><path d="M2 2H23V20H2Z" fill="#17827f"/><path d="M-11 -18H12V0H-11Z" fill="#0b3038"/><path d="M-15 5V17M-8 5V17M9 5V17M16 5V17M-4 -15V-3M4 -15V-3" stroke="#fff" stroke-width="2" opacity=".6"/>',
  '<path d="M-20 -6L0 -20L20 -6V20H-20Z" fill="#d3e2df" stroke="#0b3038" stroke-width="3"/><path d="M0 -8V14M-11 3H11" stroke="#c2183f" stroke-width="8"/>',
];
const icon = d => `<svg class="bd${d}" viewBox="-34 -34 68 68" aria-hidden="true">${ART[d]}</svg>`;
const oct = r => { const k = r * 0.42; return `M${-k} ${-r}H${k}L${r} ${-k}V${k}L${k} ${r}H${-k}L${-r} ${k}V${-k}Z`; };

function bridge(p, e, v, cls = '') {
  const [a, b] = p.edges[e].map(i => p.isl[i]), flat = a[1] === b[1];
  let out = '';
  for (const o of v === 2 ? [-10, 10] : [0]) {
    const q = `x1="${mid(a[0]) + (flat ? 0 : o)}" y1="${mid(a[1]) + (flat ? o : 0)}" x2="${mid(b[0]) + (flat ? 0 : o)}" y2="${mid(b[1]) + (flat ? o : 0)}"`;
    out += `<line class="under" ${q} transform="translate(5 9)"/><line class="span" ${q}/><line class="rungs" ${q}/>`;
  }
  return `<g class="${cls}">${out}</g>`;
}

function waves(w, h, seed) {
  let out = '';
  for (let k = 0; k < w * h * 0.6; k++) {
    const x = (k * 137 + seed * 53) % (w * C - 60), y = (k * 211 + seed * 31) % (h * C - 20) + 12;
    out += `<path class="wave" d="M${x} ${y}q8 -8 16 0t16 0t16 0"/>`;
  }
  return out;
}

function arc(k, n) {
  const g = 0.16, a = (k / n) * 2 * Math.PI - Math.PI / 2 + g / 2, b = ((k + 1) / n) * 2 * Math.PI - Math.PI / 2 - g / 2, r = 31;
  return `M${r * Math.cos(a)} ${r * Math.sin(a)}A${r} ${r} 0 ${n === 1 ? 1 : 0} 1 ${r * Math.cos(b)} ${r * Math.sin(b)}`;
}

function drawBoard(s, k) {
  const { p, vals, solved } = s;
  let g = `<g aria-hidden="true">${waves(p.w, p.h, k)}</g>`;
  if (!solved) p.edges.forEach(([a, b], e) => {
    const A = p.isl[a], B = p.isl[b], q = `x1="${mid(A[0])}" y1="${mid(A[1])}" x2="${mid(B[0])}" y2="${mid(B[1])}"`;
    const shut = blocked(p, vals, e);
    const label = `${vals[e]} bridge${vals[e] === 1 ? '' : 's'} between the ${A[2]} at column ${A[0] + 1}, row ${A[1] + 1} and the ${B[2]} at column ${B[0] + 1}, row ${B[1] + 1}`;
    g += `<g data-e="${e}" data-k="e${e}" ${shut ? '' : 'tabindex="0"'} role="button" aria-label="${label}">${shut ? '' : `<line class="lane" ${q}/>`}<line class="hit" ${q}/></g>`;
  });
  g += '<g pointer-events="none">';
  p.edges.forEach((_, e) => { if (vals[e]) g += bridge(p, e, vals[e], marked?.e === e ? 'hinted' : ''); });
  if (solved) p.edges.forEach(([a, b], e) => {
    if (!vals[e] || !(s.plats[a].crew.length || s.plats[b].crew.length)) return;
    const A = p.isl[a], B = p.isl[b], x = mid(A[0]), y = mid(A[1]), X = mid(B[0]), Y = mid(B[1]), o = vals[e] === 2 ? 10 : 0, f = A[1] === B[1];
    g += `<circle class="walker" r="5"><animateMotion dur="${5 + (e * 7) % 5}s" repeatCount="indefinite" path="M${x + (f ? 0 : o)} ${y + (f ? o : 0)}L${X + (f ? 0 : o)} ${Y + (f ? o : 0)}Z"/></circle>`;
  });
  g += '</g>';
  p.isl.forEach(([x, y, n], i) => {
    const c = count(p, vals, i), pl = s.plats[i], cls = solved ? 'done' : c === n ? 'done' : c > n ? 'over' : '';
    const d = pl.dept, on = solved ? sel === i : marked?.i === i;
    const label = solved ? `${d === null ? 'Empty platform' : G.DEPTS[d].name}, ${pl.crew.length} of ${n} crew` : `Platform ${n}, ${c} built`;
    g += `<g data-i="${i}" ${solved ? `data-k="i${i}" tabindex="0" role="button"` : 'role="img"'} class="${cls}" aria-label="${label}" transform="translate(${mid(x)} ${mid(y)})">
      <path class="shadow" d="${oct(37)}" transform="translate(9 14)"/><path class="leg" d="${oct(37)}" transform="translate(0 7)"/>
      <path class="deck ${d === null ? '' : 'd' + d}" d="${oct(37)}"/>${solved ? '' : `<path class="rim" d="${oct(30)}"/>`}`;
    if (solved) {
      for (let q = 0; q < n; q++) { const m = G.crewById(S, pl.crew[q]); g += `<path class="bed ${m ? (m.hurt ? 'hurt' : 'on') : ''}" d="${arc(q, n)}"/>`; }
      g += d === null ? `<text class="num" y="13">${n}</text>` : `<g transform="scale(.8)">${ART[d]}</g>`;
    } else g += `<text class="num" y="13">${n}</text>`;
    g += `${on ? `<path class="sel" d="${oct(44)}"/>` : ''}</g>`;
  });
  return `<svg class="${solved ? 'base' : 'puzzle'}" viewBox="0 0 ${p.w * C} ${p.h * C}">${g}</svg>`;
}

function mini(s) {
  const { p, vals } = s;
  const lines = p.edges.map(([a, b], e) => vals[e] ? `<line x1="${mid(p.isl[a][0])}" y1="${mid(p.isl[a][1])}" x2="${mid(p.isl[b][0])}" y2="${mid(p.isl[b][1])}" stroke="#fff" stroke-width="${vals[e] * 12}"/>` : '').join('');
  return `<svg viewBox="0 0 ${p.w * C} ${p.h * C}" aria-hidden="true">${lines}${p.isl.map((q, i) => `<circle cx="${mid(q[0])}" cy="${mid(q[1])}" r="38" fill="#f0602b" class="${s.plats[i].dept === null ? '' : 'd' + s.plats[i].dept}"/>`).join('')}</svg>`;
}

function goal() {
  const k = S.sectors.length - 1, s = S.sectors[k], name = G.SECTORS[k].name, op = G.storyOp(S);
  if (S.won) return 'The strait is open. You won the campaign, and your base is yours to keep running.';
  if (!s.solved) return `Build ${name}: give every platform as many bridges as its number, and join them all into one base.`;
  const plats = G.platforms(S);
  if (!plats.some(q => q.pl.dept === 0 && q.pl.crew.length)) return 'Your platforms are ready. Select one, make it Strike, and send crew there. Its number is how many it holds.';
  if (op) return G.chance(S, op) >= 0.6 ? `You are ready for “${op.name}”. Launch it from Operations.` : `Next is “${op.name}”. Run smaller operations for recruits and raise your power towards ${op.diff}.`;
  const o = G.canOpen(S);
  return o.ok ? `You can afford ${G.SECTORS[k + 1].name}. Open it on the sea chart.` : `Next is ${G.SECTORS[k + 1].name}. ${o.why}`;
}

function crewRow(c, button) {
  const top = Math.max(...c.apt);
  return `<li><span>${esc(c.name)}${c.hurt ? `<span class="hurt">Wounded, ${c.hurt} day${c.hurt > 1 ? 's' : ''}</span>` : ''}</span>${c.apt.map((a, d) => `<b class="${a === top ? 'top' : ''}" title="${G.DEPTS[d].name}">${G.GRADES[a]}</b>`).join('')}${button}</li>`;
}
const crewHead = `<li aria-hidden="true"><span class="muted">Grades, E to S</span>${ART.map((_, d) => icon(d)).join('')}<span></span></li>`;

const PANELS = {
  ops() {
    const ready = S.sectors[0].solved, st = G.storyOp(S);
    if (!ready) return '<h2>Operations</h2><p>Finish your first sector to give the crew somewhere to launch from.</p>';
    const reward = o => o.kind === 'funds' ? `${o.reward} funds` : o.kind === 'rp' ? `${o.reward} research` : o.kind === 'crew' ? `${o.reward} recruits` : `${o.reward} recruits and ${o.cash} funds`;
    const row = (o, id) => {
      const c = G.chance(S, o);
      return `<li class="row"><div><h3>${o.name}</h3>${o.text ? `<p>${o.text}</p>` : ''}<p class="muted">Needs about ${o.diff} power. Earns ${reward(o)}.</p></div>
        <div><button class="${id === 'story' ? 'go' : ''}" data-k="op${id}" data-do="op" data-v="${id}">Launch <span class="odds" ${id === 'story' ? 'style="color:inherit"' : ''}>${Math.round(c * 100)}%</span></button></div></li>`;
    };
    const full = G.beds(S) + G.barracks(S) - S.crew.length;
    return `<h2>Operations</h2><p class="muted">Each operation takes a day. Your power is ${G.totals(S).power}. ${full > 0 ? `You have room for ${full} more crew.` : 'You have no room for recruits.'}</p>
      <ul class="list">${st ? row(st, 'story') : ''}${S.ops.map((o, i) => row(o, i)).join('')}</ul>
      <div class="acts"><button data-k="rest" data-do="rest">Rest for a day</button></div>
      ${S.log.length ? `<h3>Reports</h3><ul class="log">${S.log.slice(0, 6).map(l => `<li><span class="odds ${l.good ? '' : 'low'}">Day ${l.day}</span> ${esc(l.text)}</li>`).join('')}</ul>` : ''}`;
  },
  plat() {
    const s = S.sectors[view];
    if (!s?.solved) return '<h2>Platform</h2><p>Platforms can be staffed once their sector is built.</p>';
    const pl = s.plats[sel], cap = s.p.isl[sel][2], m = G.matching(s, sel), idle = G.idle(S), d = pl.dept;
    if (d !== null) idle.sort((a, b) => b.apt[d] - a.apt[d]);
    return `<h2>${d === null ? 'Empty platform' : G.DEPTS[d].name}</h2>
      <p>${d === null ? `Holds ${cap} crew. Choose what to build here.` : `${G.DEPTS[d].does} Output ${Math.round(G.output(S, s, sel))}, with ${pl.crew.length} of ${cap} crew.`}</p>
      <div class="depts">${G.DEPTS.map((q, i) => `<button class="bd${i}" data-k="d${i}" data-do="dept" data-v="${i}" aria-pressed="${d === i}">${icon(i)}${q.name}</button>`).join('')}</div>
      ${d === null ? '' : `<p class="muted">${m ? `${m} bridge${m > 1 ? 's' : ''} to matching platforms: +${Math.round(m * G.linkRate(S) * 100)}% output.` : `Make a neighbouring platform ${G.DEPTS[d].name} too and each bridge between them adds ${Math.round(G.linkRate(S) * 100)}% output to both.`}</p>
      <div class="acts"><button class="go" data-k="fill" data-do="fill" ${idle.length && pl.crew.length < cap ? '' : 'disabled'}>Fill with best fit</button><button data-k="close" data-do="dept" data-v="">Clear platform</button></div>
      ${pl.crew.length ? `<h3>Stationed here</h3><ul class="crew">${crewHead}${pl.crew.map(id => crewRow(G.crewById(S, id), `<button data-k="u${id}" data-do="out" data-v="${id}">Recall</button>`)).join('')}</ul>` : ''}
      <h3>In barracks</h3>${idle.length ? `<ul class="crew scrolls">${crewHead}${idle.map(c => crewRow(c, `<button data-k="a${c.id}" data-do="in" data-v="${c.id}" ${pl.crew.length < cap ? '' : 'disabled'}>Send</button>`)).join('')}</ul>` : '<p class="muted">Everyone has a post.</p>'}`}`;
  },
  crew() {
    const t = G.totals(S), max = Math.max(10, ...t.out), posts = {};
    G.platforms(S).forEach(q => q.pl.crew.forEach(id => { posts[id] = q.pl.dept; }));
    return `<h2>Crew</h2><div class="bars">${G.DEPTS.map((d, i) => `<div><span>${d.name}</span><i class="bd${i}" style="width:${Math.max(1, t.out[i] / max * 100)}%"></i><span>${t.out[i]}</span></div>`).join('')}</div>
      <p class="muted">Each day: ${t.income} funds, ${t.out[2]} research and ${t.hints} puzzle hint${t.hints > 1 ? 's' : ''}. Wounds take ${t.heal} day${t.heal > 1 ? 's' : ''} to heal.</p>
      <div class="acts"><button class="go" data-k="auto" data-do="auto" ${G.platforms(S).some(q => q.pl.dept !== null) ? '' : 'disabled'}>Reassign everyone for best fit</button></div>
      <ul class="crew scrolls">${crewHead}${S.crew.map(c => crewRow(c, `<span class="muted">${posts[c.id] === undefined ? 'Idle' : G.DEPTS[posts[c.id]].name}</span>`)).join('')}</ul>
      <div class="acts">${confirmNew ? '<button class="go" data-k="new2" data-do="new2">Erase this base</button><button data-k="keep" data-do="keep">Keep playing</button>' : '<button data-k="new" data-do="new">Start a new campaign</button>'}</div>
      <p class="muted">Your game is saved in this browser only.</p>`;
  },
  lab() {
    return `<h2>Lab</h2><p class="muted">You have ${S.rp} research. Lab crew add ${G.totals(S).out[2]} a day.</p>
      <ul class="list">${G.TECH.map(t => `<li class="row"><div><h3>${t.name}</h3><p>${t.does}</p></div>${G.has(S, t.id) ? '<span class="odds">Ready</span>' : `<button data-k="t${t.id}" data-do="tech" data-v="${t.id}" ${S.rp >= t.rp ? '' : 'disabled'}>${t.rp} research</button>`}</li>`).join('')}</ul>`;
  },
};

function render() {
  const key = document.activeElement?.dataset?.k, list = document.querySelector('.scrolls'), top = list?.scrollTop, was = $('panel').dataset.tab;
  const t = G.totals(S), s = S.sectors[view];
  $('stats').innerHTML = [['Day', S.day], ['Funds', S.funds], ['Power', t.power], ['Crew', `${S.crew.length}/${G.beds(S) + G.barracks(S)}`], ['Hints', S.hints]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const g = goal();
  if ($('goal').textContent !== g) $('goal').textContent = g;
  $('sectors').innerHTML = G.SECTORS.map((c, i) => `<button data-k="s${i}" data-do="sector" data-v="${i}" aria-label="${c.name}" title="${c.name}" aria-pressed="${view === i}" ${i > S.sectors.length ? 'disabled' : ''}>${S.sectors[i] ? mini(S.sectors[i]) : `<span class="shut">${i + 1}</span>`}</button>`).join('');
  if (s) $('board').innerHTML = drawBoard(s, view);
  else {
    const c = G.SECTORS[view], o = G.canOpen(S);
    $('board').innerHTML = `<div class="contract"><h2>${c.name}</h2><p>${c.n} platforms on open water. Building rights cost ${c.cost} funds.</p>${o.ok ? '' : `<p>${o.why}</p>`}<button class="go" data-k="open" data-do="open" ${o.ok ? '' : 'disabled'}>Open sector</button></div>`;
  }
  const say = msg ? `<p role="status">${esc(msg)}</p>` : '';
  $('tools').innerHTML = !s ? say : s.solved ? `${say}<h2>${G.SECTORS[view].name}</h2>`
    : `${say}<button data-k="hint" data-do="hint" ${S.hints ? '' : 'disabled'}>Hint (${S.hints})</button><button data-k="undo" data-do="undo" ${undo.length ? '' : 'disabled'}>Undo</button><button data-k="clear" data-do="clear" ${s.vals.some(v => v) ? '' : 'disabled'}>Clear</button>`;
  $('tabs').innerHTML = [['ops', 'Operations'], ['plat', 'Platform'], ['crew', 'Crew'], ['lab', 'Lab']].map(([id, n]) => `<button data-k="tab${id}" data-do="tab" data-v="${id}" aria-pressed="${tab === id}">${n}</button>`).join('');
  $('panel').innerHTML = PANELS[tab]();
  $('panel').dataset.tab = tab;
  if (top && was === tab) { const l = document.querySelector('.scrolls'); if (l) l.scrollTop = top; }
  if (key) document.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
}
const update = () => { save(); render(); };

function setBridge(e, v) {
  const s = S.sectors[view];
  if (!s || s.solved) return;
  marked = null; msg = '';
  if (v > 0 && blocked(s.p, s.vals, e)) { msg = 'Another bridge is in the way.'; return render(); }
  undo.push([...s.vals]);
  s.vals[e] = v;
  settle();
}
function settle() {
  const s = S.sectors[view], st = G.checkSector(S, view);
  if (st.solved) {
    undo = []; marked = null; sel = s.p.isl.reduce((b, q, i, a) => q[2] > a[b][2] ? i : b, 0); tab = 'plat';
    msg = `${G.SECTORS[view].name} is built, with room for ${s.p.isl.reduce((n, q) => n + q[2], 0)} crew.`;
  } else if (st.counts) msg = 'Every number is met, but the base is in separate pieces. All platforms must connect.';
  update();
}
const cycle = e => setBridge(e, (S.sectors[view].vals[e] + 1) % 3);

const ACT = {
  sector: v => { view = +v; sel = 0; undo = []; marked = null; msg = ''; },
  tab: v => { tab = v; confirmNew = false; },
  open: () => { if (G.openSector(S)) { undo = []; msg = ''; } },
  hint: () => {
    const s = S.sectors[view], h = hint(s.p, s.vals);
    if (!h || !S.hints) return;
    S.hints--;
    // A correct bridge can be blocked by a wrong one; hint() reports wrong ones first, so this is always legal.
    undo.push([...s.vals]); s.vals[h.e] = h.to; marked = h; msg = h.why;
    settle();
  },
  undo: () => { if (undo.length) { S.sectors[view].vals = undo.pop(); marked = null; msg = ''; } },
  clear: () => { const s = S.sectors[view]; undo.push([...s.vals]); s.vals = s.vals.map(() => 0); marked = null; msg = ''; },
  op: v => { const op = v === 'story' ? G.storyOp(S) : S.ops[+v]; if (op) msg = G.runOp(S, op).text; },
  rest: () => { G.endDay(S); msg = 'A quiet day. The crew rested and the stores filled up.'; },
  dept: v => { G.setDept(S, view, sel, v === '' ? null : +v); msg = ''; },
  fill: () => G.fill(S, view, sel),
  in: v => G.assign(S, view, sel, +v),
  out: v => G.unassign(S, +v),
  auto: () => G.autoStaff(S),
  tech: v => G.research(S, v),
  new: () => { confirmNew = true; },
  keep: () => { confirmNew = false; },
  new2: () => { S = G.newGame(); view = sel = 0; tab = 'ops'; undo = []; marked = null; msg = ''; confirmNew = false; },
};

document.addEventListener('click', ev => {
  const b = ev.target.closest('button[data-do]');
  if (b && !b.disabled) { ACT[b.dataset.do](b.dataset.v); update(); return; }
  if (ev.detail === 0) activate(ev.target); // assistive technology clicks; pointers are handled below
});
function activate(t) {
  const e = t.closest?.('[data-e]'), i = t.closest?.('[data-i]');
  if (e) cycle(+e.dataset.e);
  else if (i && S.sectors[view]?.solved) { sel = +i.dataset.i; tab = 'plat'; render(); }
}
document.addEventListener('keydown', ev => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest?.('#board svg')) { ev.preventDefault(); activate(ev.target); }
});

// Tap a gap to cycle its bridges, or drag from one platform towards the next.
let from = null;
$('board').addEventListener('pointerdown', ev => { from = ev.button ? null : { t: ev.target, x: ev.clientX, y: ev.clientY }; });
addEventListener('pointercancel', () => { from = null; });
addEventListener('pointerup', ev => {
  if (!from) return;
  const { t, x, y } = from, s = S.sectors[view], dx = ev.clientX - x, dy = ev.clientY - y, far = Math.hypot(dx, dy) > 14;
  from = null;
  const isl = t.closest('[data-i]');
  if (!far) {
    if (isl && s && !s.solved) { msg = 'Drag from a platform towards the next one, or tap the gap between them.'; render(); } else activate(t);
    return;
  }
  if (!isl || !s || s.solved) return;
  const i = +isl.dataset.i, flat = Math.abs(dx) > Math.abs(dy), dir = Math.sign(flat ? dx : dy), [ax, ay] = s.p.isl[i];
  const e = links(s.p).at[i].find(k => {
    const [u, v] = s.p.isl[s.p.edges[k][0] === i ? s.p.edges[k][1] : s.p.edges[k][0]];
    return flat ? v === ay && Math.sign(u - ax) === dir : u === ax && Math.sign(v - ay) === dir;
  });
  if (e !== undefined) cycle(e);
});

function start(kept) {
  S = kept?.S?.v === 1 ? kept.S : load() || G.newGame();
  view = Math.min(kept?.view ?? S.sectors.length - 1, S.sectors.length);
  tab = PANELS[kept?.tab] ? kept.tab : 'ops';
  render();
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S, view, tab }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
