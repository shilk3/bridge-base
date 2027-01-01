// Draws the game and turns taps, drags and key presses into rule calls.
import { count, blocked, hidden, links, reach } from './puzzle.js';
import * as G from './game.js';
import { ART, icon, oct } from './art.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Three campaigns can be kept. The first uses the key from when there was only one.
const SLOTS = ['bridge-base-1', 'bridge-base-1-slot-2', 'bridge-base-1-slot-3'];
let slot = 0;
try { slot = Math.max(0, SLOTS.indexOf(localStorage.getItem('bridge-base-slot'))); } catch { /* storage blocked: play on */ }
const C = 100, mid = v => v * C + C / 2;

let S, view = 0, tab = 'ops', sel = null, manual = false, msg = '', undo = [], confirmNew = false, confirmQuit = false, jump = '';
let old = null, older = false, logY = 0; // the old report being read, whether all are listed, and where the list was
let show = 'all', sortBy = null, sortUp = false, picked = new Set(), filed = null; // the Crew screen: who is listed, in what order, who is selected, and whose record is open
let trade = null; // a recruit there is no room for: { id, gone: who would leave, by and up: how the list is sorted }
let squad = null, later = false; // the team being chosen: { v: which operation, ids: who, at: the place being filled }
let looking = {}; // the upgrade being read about on each branch of the Lab, if not the next one
let moving = false, moveNote = '', codeShown = '', incoming = null; // moving a save, in the menu

const current = () => S.mission || S.sectors[view];

const save = () => { try { localStorage.setItem(SLOTS[slot], JSON.stringify(S)); return true; } catch { return false; /* storage blocked: play on */ } };
const load = (i = slot) => { try { const s = JSON.parse(localStorage.getItem(SLOTS[i])); return s?.v === 2 ? G.migrate(s) : null; } catch { return null; } };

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
  const { p, vals, solved } = s, all = s.plan ? G.withPlan(s) : vals, held = s.raid ? reach(p, vals, s.start) : null;
  const foggy = i => !s.over && hidden(p, i); // the report shows every number
  let g = `<g aria-hidden="true">${waves(p.w, p.h, k)}</g>`;
  if (!solved) p.edges.forEach(([a, b], e) => {
    const A = p.isl[a], B = p.isl[b], q = `x1="${mid(A[0])}" y1="${mid(A[1])}" x2="${mid(B[0])}" y2="${mid(B[1])}"`;
    const noted = s.no?.includes(e), space = G.room(p, all, e) > 0;
    const shut = s.over || (held && vals[e]) || blocked(p, all, e) || (s.plan && !space && !s.plan[e] && !noted);
    const extra = s.plan?.[e] ? `, planning ${s.plan[e]} more` : noted && !vals[e] ? ', noted as no bridge' : '';
    const no = i => foggy(i) ? 'hidden number' : p.isl[i][2];
    const label = `${vals[e]} bridge${vals[e] === 1 ? '' : 's'} between the ${no(a)} at column ${A[0] + 1}, row ${A[1] + 1} and the ${no(b)} at column ${B[0] + 1}, row ${B[1] + 1}${extra}`;
    g += `<g data-e="${e}" data-k="e${e}" ${shut ? '' : 'tabindex="0"'} role="button" aria-label="${label}">${shut ? '' : `<line class="lane ${space && !all[e] && !noted ? '' : 'off'}" ${q}/>`}<line class="hit" ${q}/></g>`;
  });
  g += '<g pointer-events="none">';
  p.edges.forEach((_, e) => {
    const plan = s.plan?.[e] || 0;
    if (s.over && !(s.raid && (s.over.won || vals[e])) && vals[e] < p.sol[e]) g += bridge(p, e, p.sol[e], 'missed');
    else if (plan) g += bridge(p, e, vals[e] + plan, 'draft');
    else if (vals[e]) g += bridge(p, e, vals[e]);
    if (s.bad?.includes(e) || (s.no?.includes(e) && !vals[e])) {
      const [A, B] = p.edges[e].map(i => p.isl[i]), flat = A[1] === B[1];
      // Sit a third of the way along, clear of the point where gaps usually cross.
      const x = mid(A[0]) + (B[0] - A[0]) * C * (flat ? 0.38 : 0.5), y = mid(A[1]) + (B[1] - A[1]) * C * (flat ? 0.5 : 0.38);
      g += `<path class="${s.bad?.includes(e) ? 'wrong' : 'no'}" d="M${x - 13} ${y - 13}L${x + 13} ${y + 13}M${x - 13} ${y + 13}L${x + 13} ${y - 13}"/>`;
    }
  });
  if (solved) p.edges.forEach(([a, b], e) => {
    if (!vals[e] || !(s.plats[a].crew.length || s.plats[b].crew.length)) return;
    const A = p.isl[a], B = p.isl[b], x = mid(A[0]), y = mid(A[1]), X = mid(B[0]), Y = mid(B[1]), o = vals[e] === 2 ? 10 : 0, f = A[1] === B[1];
    g += `<circle class="walker" r="5"><animateMotion dur="${5 + (e * 7) % 5}s" repeatCount="indefinite" path="M${x + (f ? 0 : o)} ${y + (f ? o : 0)}L${X + (f ? 0 : o)} ${Y + (f ? o : 0)}Z"/></circle>`;
  });
  g += '</g>';
  p.isl.forEach(([x, y, n], i) => {
    const c = count(p, all, i), pl = solved ? s.plats[i] : { dept: null, crew: [] }, cls = held ? i === s.start ? 'from' : i === s.end ? 'to' : held.has(i) ? 'done' : '' : solved ? 'done' : foggy(i) ? 'fog' : c === n ? 'done' : c > n ? 'over' : '';
    const d = pl.dept, on = solved && sel === i, target = solved && G.raidSeen(S) && S.raid.k === k && S.raid.i === i;
    const label = solved ? `${d === null ? 'Empty platform' : G.DEPTS[d].name}, ${pl.crew.length} of ${n} beds${d === null ? '' : `, makes ${makes(d, G.output(S, s, i), s, i)}`}${pl.out ? ', damaged' : ''}${target ? ', attack expected here' : ''}` : `${cls === 'from' ? 'Start, ' : cls === 'to' ? 'Under attack, ' : ''}Platform ${foggy(i) ? 'with a hidden number' : n}, ${c} ${s.plan ? 'built or planned' : 'built'}`;
    g += `<g data-i="${i}" ${solved ? `data-k="i${i}" tabindex="0" role="button"` : 'role="img"'} class="${cls}" aria-label="${label}" transform="translate(${mid(x)} ${mid(y)})">
      <path class="shadow" d="${oct(37)}" transform="translate(9 14)"/><path class="leg" d="${oct(37)}" transform="translate(0 7)"/>
      <path class="deck ${d === null ? '' : 'd' + d}" d="${oct(37)}"/>${solved ? '' : `<path class="rim" d="${oct(30)}"/>`}`;
    if (solved) {
      for (let q = 0; q < n; q++) { const m = G.crewById(S, pl.crew[q]); g += `<path class="bed ${m ? 'on' : ''}" d="${arc(q, n)}"/>`; }
      g += d === null ? `<text class="num" y="13">+</text>` : `<g transform="scale(.8)">${ART[d]}</g>`;
    } else g += `<text class="num" y="13">${foggy(i) ? '?' : n}</text>`;
    if (solved) {
      const v = `${pl.crew.length}/${n}`, w = 26 + v.length * 17;
      g += `<rect class="pill" x="${-w / 2}" y="43" width="${w}" height="30" rx="6"/><text class="made" y="68">${v}</text>`;
    }
    if (pl.out) g += '<path class="broken" d="M-24 -24L24 24M-24 24L24 -24"/>';
    if (target) g += `<path class="target" d="${oct(50)}"/>`;
    g += `${on ? `<path class="sel" d="${oct(44)}"/>` : ''}</g>`;
  });
  return `<svg class="${solved ? 'base' : 'puzzle'}" viewBox="0 0 ${p.w * C} ${p.h * C + (solved ? 26 : 0)}">${g}</svg>`;
}

function mini(s) {
  const { p, vals } = s;
  const lines = p.edges.map(([a, b], e) => vals[e] ? `<line x1="${mid(p.isl[a][0])}" y1="${mid(p.isl[a][1])}" x2="${mid(p.isl[b][0])}" y2="${mid(p.isl[b][1])}" stroke="#fff" stroke-width="${vals[e] * 12}"/>` : '').join('');
  return `<svg viewBox="0 0 ${p.w * C} ${p.h * C}" aria-hidden="true">${lines}${p.isl.map((q, i) => `<circle cx="${mid(q[0])}" cy="${mid(q[1])}" r="38" fill="#f0602b" class="${s.plats[i].dept === null ? '' : 'd' + s.plats[i].dept}"/>`).join('')}</svg>`;
}

const WHY = { full: m => `Your plan is full at ${some(m.cap, 'bridge')}. Build some before you plan more.`, undos: () => 'You have no undos left, so planned bridges have to stay.' };

const report = () => S.mission?.over || S.report;
const past = () => !S.mission && !S.report && tab === 'ops' && S.log[old]?.report || null; // an old report being read

function goal() {
  const m = S.mission, r = report() || past();
  if (r) return { text: `Day ${r.day} report`, label: trade ? '' : 'Close report', act: report() ? 'home' : 'back' };
  if (m?.raid) return { text: `Connect the blue platform to the red one. The enemy arrives in ${m.foe} move${m.foe > 1 ? 's' : ''}.` };
  if (m) return { text: `${m.op.name}: one wrong bridge and it fails.` };
  const step = next();
  // These screens have their own buttons for the same things.
  if (tab === 'crew' && step.act === 'post') step.label = '';
  if (tab === 'ops' && ['defend', 'openNext', 'post', 'heal', 'goOps'].includes(step.act)) step.label = '';
  return step;
}
const soon = () => { const n = S.raid.day - S.day; return n === 1 ? 'tomorrow' : `in ${n} days`; };

// Guidance lasts for the first sector. After that only attacks are announced.
const guiding = () => S.sectors.length === 1 && !S.won;
// What to do now: a sentence or two, and a button that goes there.
const wins = n => `${Math.ceil(n)} more side operation${n > 1 ? 's' : ''}`;
function next() {
  const k = S.sectors.length - 1, s = S.sectors[k], name = G.SECTORS[k].name, op = G.storyOp(S);
  if (G.raidDue(S)) return { text: `Your base is under attack at ${G.SECTORS[S.raid.k].name}. You have to defend it before anything else.`, label: 'Defend', act: 'defend' };
  if (!guiding()) return { text: G.raidSeen(S) ? `An attack is expected ${soon()} at ${G.SECTORS[S.raid.k].name}.` : '' };
  const near = G.raidSeen(S) ? `An attack is expected ${soon()} at ${G.SECTORS[S.raid.k].name}. ` : '';
  const plats = G.platforms(S), say = (text, label, act, v = '') => ({ text: near + text, label, act, v });
  if (!s.solved) return say(`Build ${name}: give every platform as many bridges as its number, and join them all into one base.`, view === k && tab === 'base' ? '' : 'Go to the puzzle', 'goSector', k);
  if (!plats.some(q => q.pl.dept === 0 && q.pl.crew.length) && !G.strikeHeal(S)) return say('Your platforms are ready. Select one, make it Strike, and send crew there. Its number is how many it holds.', 'Choose a department', 'goPlat');
  const open = G.canOpen(S), sector = G.SECTORS[k + 1], post = G.postable(S), spare = G.idle(S).length, power = G.totals(S).power;
  if (open.ok) return say(`You can afford ${sector.name}. It brings more platforms, new crew and the next chapter.`, `Open ${sector.name}`, 'openNext');
  if (post) return say(waiting(), 'Auto assign', 'post');
  if (spare && plats.some(q => q.pl.dept === null)) return say(`${spare} crew ${spare > 1 ? 'have' : 'has'} no post, and you have empty platforms. Give one a department.`, 'Choose a department', 'goPlat');
  const heal = G.strikeHeal(S);
  if (heal && !G.canLaunchAny(S)) return say('Too many of your crew are away or wounded to launch anything.', `Rest for ${some(heal, 'day')}`, 'heal');
  if (op?.locked) return say(`Win ${wins(op.locked)} to unlock “${op.name}”.`, 'Go to Campaign', 'goOps');
  if (op && !G.strong(S, op)) return say(`Next is “${op.name}”. Keep winning side operations to gain crew and experience, and raise your power from ${power} to at least ${Math.ceil(op.diff * G.RULES.minPower)}.`, 'Go to Campaign', 'goOps');
  if (op) return G.canLaunch(S, op) ? say(`You are ready for the story operation “${op.name}”.`, 'Go to Campaign', 'goOps')
    : say(`“${op.name}” needs people you don’t have ready. Crew get better at a job by working in that department while you win operations.`, 'Go to Campaign', 'goOps');
  return say(`${name} is finished. Now earn ${sector.cost - S.funds} more funds to open ${sector.name}. Side operations that pay funds are the quickest way.`, 'Go to Campaign', 'goOps');
}

// Anything that keeps someone from working, in a few words.
const state = c => c.out ? `Away, ${some(c.out, 'day')}${c.hurt ? ', wounded' : ''}` : c.hurt ? `Wounded, ${some(c.hurt, 'day')}` : '';
const star = c => G.veteran(c) ? ' <span class="vet" role="img" aria-label="Veteran" title="Veteran">★</span>' : '';
function crewRow(c, button) {
  const top = Math.max(...c.apt);
  return `<li><span>${esc(c.name)}${star(c)}${G.ready(c) || c.id === undefined ? '' : `<span class="hurt">${state(c)}</span>`}</span>${c.apt.map((a, d) => `<b class="${a === top ? 'top' : ''}" title="${G.DEPTS[d].name}">${G.GRADES[a]}</b>`).join('')}${button}</li>`;
}
const crewHead = `<li aria-hidden="true"><span class="muted">Grades, E to S</span>${ART.map((_, d) => icon(d)).join('')}<span></span></li>`;

const stepList = () => S.won ? '' : `<h2 class="band">Chapter ${S.sectors.length} of ${G.SECTORS.length}: ${G.SECTORS[S.sectors.length - 1].name}</h2><div class="steps"><p>${G.plotOf(S.sectors.length - 1)}</p><ol>${G.steps(S).map((q, i, a) => `<li class="${q.done ? 'ok' : a.findIndex(w => !w.done) === i ? 'now' : ''}">${q.text}${q.done ? ' <b>Done</b>' : ''}</li>`).join('')}</ol>${G.canOpen(S).ok ? `<div class="acts"><button class="go" data-k="next" data-do="openNext">Open ${G.SECTORS[S.sectors.length].name}</button></div>` : ''}</div>`;
// Everyone waiting, as the Barracks list shows them, and how many of them there are beds for.
const waiting = () => { const n = G.idle(S).length, beds = G.freeBeds(S), hurt = S.crew.filter(c => c.hurt && !c.out).length; return `${n} crew ${n > 1 ? 'are' : 'is'} waiting in the barracks, and ${beds} platform bed${beds > 1 ? 's are' : ' is'} empty.${hurt ? ` ${hurt} more ${hurt > 1 ? 'are' : 'is'} there healing.` : ''}`; };
// Auto fills empty beds with the best fit. Manual lists who is waiting, to be sent by hand.
const assign = '<button class="go" data-k="post" data-do="post">Auto assign</button><button data-k="byhand" data-do="byHand">Manual assign</button>';
const postButton = () => { const n = guiding() ? G.postable(S) : 0; return n ? `${report() ? `<p>${waiting()}</p>` : ''}<div class="acts">${assign}</div>` : ''; };

// Recruits there was no room for, each with a choice to make.
function offer() {
  const all = G.extras(S), room = G.spare(S) > 0;
  return all.length ? `<h3 class="band">${room ? 'Waiting to join' : 'No room'}</h3><p>${room ? `You have room now, so ${all.length > 1 ? 'these recruits' : 'this recruit'} can join.` : `Your crew is full. Take ${S.extra.pay} funds from ${all.length > 1 ? 'each recruit' : 'this recruit'} for passage, or let someone go to make room.`}</p>
    ${all.map(c => `<ul class="crew">${crewHead}${crewRow({ ...c, id: undefined }, '<span></span>')}</ul><div class="acts"><button data-k="pass${c.id}" data-do="passage" data-v="${c.id}">Take ${S.extra.pay} funds</button>${room ? `<button class="go" data-k="join${c.id}" data-do="welcome" data-v="${c.id}">Let them join</button>` : `<button class="go" data-k="trade${c.id}" data-do="trade" data-v="${c.id}">Let someone go</button>`}</div>`).join('')}
    <p class="muted">If you don’t choose, they pay when you finish your next operation or rest.</p>` : '';
}
// Choosing who leaves for them.
function parting() {
  const c = G.extras(S).find(q => q.id === trade.id), posts = new Map(G.platforms(S).flatMap(q => q.pl.crew.map(id => [id, q.pl.dept])));
  const list = bySkill(S.crew.filter(G.ready), trade.by, trade.up), gone = trade.gone === null ? null : G.crewById(S, trade.gone), busy = S.crew.length - list.length;
  return `<h2>Make room for ${esc(c.name)}</h2><p>Choose who leaves. They go for good, along with their experience.</p><ul class="crew">${crewHead}${crewRow({ ...c, id: undefined }, '<span></span>')}</ul>
    <h3 class="band">Who leaves?</h3>
    <div class="staff"><div class="head"><small>Tap a skill to sort</small>${skills('tradeSort', trade.by, trade.up)}</div>${list.map(q => person(q, posts.get(q.id), 'leaver', trade.gone === q.id, [trade.by])).join('') || '<p>Nobody is here to let go.</p>'}</div>
    ${busy ? `<p class="muted">${busy} more ${busy > 1 ? 'are' : 'is'} away or wounded, so can’t leave now.</p>` : ''}
    <div class="sendoff"><button class="go" data-k="part" data-do="part" ${gone ? '' : 'disabled'}>${gone ? `Let ${esc(gone.name)} go` : 'Nobody chosen'}</button><button data-k="stayall" data-do="untrade">Back</button></div>`;
}

// past is true for an old report opened from the list, which leaves out what to do next.
function summary(r, past = false) {
  const story = r.kind === 'story', raid = r.kind === 'raid', plus = n => `+${n}`;
  const got = [];
  if (r.cash) got.push(`${plus(r.cash)} funds`);
  if (r.rp) got.push(`${plus(r.rp)} research`);
  if (r.recruits.length) got.push(`${plus(r.recruits.length)} recruit${r.recruits.length > 1 ? 's' : ''}`);
  const m = r.missed, missed = m ? [m.cash && `${m.cash} funds`, m.rp && `${m.rp} research`, m.crew && some(m.crew, 'recruit')].filter(Boolean) : [];
  const joined = past ? r.joined || [] : r.recruits.map(id => G.crewById(S, id)).filter(Boolean), open = G.canOpen(S);
  return `<div class="verdict ${r.won ? 'won' : 'lost'}"><h2>${raid ? r.won ? 'Attack repelled' : 'The attack got through' : r.won ? 'Operation complete' : 'Operation failed'}</h2><p>${r.name}${raid ? '' : `, ${story ? 'story' : 'side'} operation`}</p>${got.length ? `<p class="gains">${got.join('<br>')}</p>` : missed.length ? `<p class="missed">Reward missed</p><p class="gains">${missed.join('<br>')}</p>` : ''}</div>
    ${past ? '' : `<p>${raid ? r.won ? 'Your base is safe, and everyone at work has learned from it.' : `The platform is out of action for ${G.RULES.raidOut} days. It produces nothing until it is repaired. On the board, yellow bridges are the ones you had left.` : r.won ? story ? S.won ? 'The last blockade is broken. You have won the campaign.' : r.finale ? 'That was the last operation of this chapter. The waters ahead are open to you.' : 'That moves the campaign forward. The next story operation needs more side wins first.' : 'This job is finished. A new set of side operations is ready.'
      : `${story ? 'You can try this story operation again for the same reward, with a new puzzle.' : 'This job is gone. New side operations have arrived.'}${S.mission ? ' On the board, red crosses mark any wrong bridges and yellow bridges are the ones you had left.' : ''}`}</p>`}
    ${r.team?.length ? `<p><b>Team:</b> ${r.team.map(esc).join(', ')}. ${past ? 'Away' : 'They are away'} for ${some(r.away, 'day')}.</p>` : ''}
    ${r.vets?.length ? `<p><b>★ New veteran${r.vets.length > 1 ? 's' : ''}:</b> ${r.vets.map(esc).join(', ')}.</p>` : ''}
    ${r.hurt.length ? `<p><b>Wounded:</b> ${r.hurt.map(esc).join(', ')}. ${r.team?.length ? `${some(r.heal, 'day')} to heal once back.</p>` : `${past ? 'Out for' : 'Resting in the barracks for'} ${some(r.heal, 'day')}.</p>`}` : ''}
    ${past ? r.lost ? `<p>You had no room for ${some(r.lost, 'recruit')}.</p>` : '' : offer()}
    ${joined.length ? `<h3 class="band">New recruits</h3><ul class="crew">${crewHead}${joined.map(c => crewRow(c, '<span></span>')).join('')}</ul>${past ? '' : postButton()}` : ''}
    ${r.up?.length ? `<h3 class="band">${r.up.length} promotion${r.up.length > 1 ? 's' : ''}</h3><ul class="ups">${r.up.slice(0, 8).map(u => `<li>${icon(u.dept)}<span>${esc(u.name)}</span><b>${G.DEPTS[u.dept].name} ${G.GRADES[u.grade - 1]} to ${G.GRADES[u.grade]}</b></li>`).join('')}</ul>${r.up.length > 8 ? `<p class="muted">And ${r.up.length - 8} more.</p>` : ''}` : ''}
    <h3 class="band">Your base after day ${r.day}</h3>
    <table class="change"><tbody>${Object.keys(r.after).map(q => { const d = r.after[q] - r.before[q]; return `<tr><th>${q}</th><td>${r.before[q]}</td><td>${r.after[q]}</td><td class="${d < 0 ? 'down' : ''}">${d ? (d > 0 ? '+' : '−') + Math.abs(d) : 'Same'}</td></tr>`; }).join('')}</tbody></table>
    <p class="muted">Includes the day’s income of ${r.income} funds${r.study ? ` and ${r.study} research` : ''}.</p>
    ${past ? '' : `${guiding() ? `${joined.length && postButton() ? '' : `<h3 class="band">What to do next</h3>${postButton() || `<p>${next().text}</p>`}`}${stepList()}` : ''}`}`;
}

// One box for each bed: solid for crew, hollow for empty.
function boxes(ids, cap) {
  return `<span class="boxes ${cap > 48 ? 'most' : cap > 24 ? 'many' : ''}" aria-hidden="true">${Array.from({ length: cap }, (_, q) => `<i class="${q < ids.length ? 'on' : ''}"></i>`).join('')}</span>`;
}
// Side wins towards the next story operation.
const meter = (n, of) => `<span class="meter" role="img" aria-label="${n} of ${of} side wins">${Array.from({ length: of }, (_, q) => `<i class="${n > q ? 'on' : ''}"></i>`).join('')}</span>`;
const blank = '<span class="blank"></span>';

// What holds some platforms back: empty beds, crew who are away, wounded or settling in, or damage. Nothing if they are making all they can.
function missing(qs) {
  let hurt = 0, gone = 0, fresh = 0, empty = false;
  const out = qs.filter(q => q.pl.out).length;
  for (const q of qs) {
    const absent = G.away(S, q.k, q.i), beds = q.cap - q.pl.crew.length, here = Math.min(beds, absent.length), trip = Math.min(here, absent.filter(c => c.out).length);
    gone += trip; hurt += here - trip;
    fresh += q.pl.crew.filter(id => G.settling(G.crewById(S, id), q.pl.dept)).length;
    if (beds > absent.length) empty = true; // beds that would still be empty with everyone back
  }
  const why = [[gone, 'when they’re back'], [hurt, 'when healed'], [out, 'when repaired'], [fresh, 'tomorrow']].filter(([n]) => n);
  if (!why.length && !empty) return null;
  return { hurt, gone, fresh, out, about: empty ? 'about ' : '', when: empty ? 'when full' : why.length > 1 ? 'at full strength' : why[0][1] };
}
// The same as small print, with what they would make otherwise.
function held(qs, value, still = false) {
  const q = missing(qs);
  if (!q) return '';
  const why = [q.gone && `${q.gone} away`, q.hurt && `${q.hurt} wounded`, q.fresh && `${q.fresh} settling in`, q.out && qs.length > 1 && `${q.out} damaged`].filter(Boolean).join(', ');
  return `<br><small>${why ? `<span class="hurt">${why}</span>` : ''}${still ? 'still ' : q.about}${value} ${q.when}</small>`;
}
// What all the sectors make together.
// Keeps big totals from pushing the top bar onto two lines.
const short = n => n < 1e4 ? n : `${Math.floor(n / (n < 1e5 ? 100 : 1000)) / (n < 1e5 ? 10 : 1)}k`;
const planText = () => G.planLimit(S) > 1 ? `${G.planLimit(S)} bridges at once` : 'one bridge at a time';
function whole() {
  const t = G.totals(S), full = G.baseWhenFull(S), all = G.platforms(S);
  const lvl = G.planLimit(S), fullLvl = G.intelFrom(full.out[1]);
  const row = (d, name, value) => {
    const q = all.filter(w => w.pl.dept === d), ids = q.flatMap(w => w.pl.crew), cap = q.reduce((n, w) => n + w.cap, 0);
    if (d === null && !q.length) return '';
    const inner = `${d === null ? blank : icon(d)}<span><b>${name}</b> <small>${q.length ? `${ids.length} of ${cap} beds` : 'No platforms'}</small>${boxes(ids, cap)}</span><span><b>${value}</b>${d === null ? '' : held(q, d === 0 ? full.power : d === 1 ? fullLvl : d === 3 ? G.RULES.baseFunds + G.worth(3, full.out[3]) : G.worth(d, full.out[d]), d === 1 && fullLvl === lvl)}</span>`;
    return `<div>${inner}</div>`;
  };
  // Every box says the same things in the same order, each on its own line: the total, what it does, where it
  // comes from, and what one person adds.
  const mean = (d, title, does, from) => `<div>${icon(d)}<span><b>${title}</b><em>${does}</em>${from.map(q => `<small>${q}</small>`).join('')}</span></div>`;
  const adds = (unit, base, crew, ups = 0) => `${base ? `You start with ${base}. ` : ''}Crew add ${crew} ${unit}.${ups ? ` Upgrades add ${ups}.` : ''}`;
  const each = (n = 1, to = '') => `Each person adds ${n} (E) to ${n * 6} (S)${to}.`;
  const extra = t.power - t.out[0];
  const cure = G.RULES.healAt.find(n => t.out[4] < n);
  return `<section class="whole"><h2>Whole base</h2>
    <div class="plats">${G.DEPTS.map((d, i) => row(i, d.name, i === 0 ? `${t.power} power` : i === 1 ? `Intel ${lvl}` : i === 3 ? `${t.income} funds a day` : makes(i, t.out[i]))).join('')}${row(null, 'No department', 'Nothing')}</div>
    <h3 class="band">What this gets you</h3>
    <div class="means">
      ${mean(0, `${t.power} power`, 'More undos, and harder operations to launch.', [adds('power', 0, t.out[0], extra), each()])}
      ${mean(1, `Intel ${lvl}`, `Plan ${planText()}.`, [adds('Intel', G.RULES.baseIntel, lvl - G.RULES.baseIntel), each(1, ' points')])}
      ${mean(2, `${t.out[2]} research a day`, 'Buys upgrades in the Lab.', [adds('research', 0, t.out[2]), each()])}
      ${mean(3, `${t.income} funds a day`, 'Pays for new sectors.', [adds('funds', G.RULES.baseFunds, G.worth(3, t.out[3])), each(G.RULES.fundsPer)])}
      ${mean(4, `${t.out[4]} healing`, `Wounded crew recover in ${some(t.heal, 'day')}.${t.heal > 1 && cure ? `<br>Add ${cure - t.out[4]} healing to save 1 day.` : ''}`, [adds('healing', 0, t.out[4]), each()])}
    </div></section>`;
}

const makes = (d, out, s, i) => `${s ? G.platWorth(S, s, i, d, out) : G.worth(d, out)} ${G.MAKES[d].unit}${G.MAKES[d].daily ? ' a day' : ''}`;

// An operation at a glance: difficulty, with the size and help that decide it, and reward.
const box = (cls, label, value, more) => `<div class="${cls}"><span>${label}</span><b>${value}</b><small>${more}</small></div>`;
const pays = { funds: ['💰', 'pay3', 'funds'], rp: ['🔬', 'pay2', 'research'], crew: ['👥', 'pay1', 'recruit'] };
const some = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const atOnce = () => G.planLimit(S) > 1 ? `${G.planLimit(S)} bridges at once` : '1 bridge at a time';
// The undos an operation would give, and the power that would bring one more.
function undoLine(o) {
  const step = G.RULES.undoAt.find(([r]) => G.totals(S).power < o.diff * r);
  return `You get ${some(G.undos(S, o), 'undo')}${step ? `, or ${step[1] + G.bonus(S, 'undos')} with ${Math.ceil(o.diff * step[0])} power. You have ${G.totals(S).power}` : ', the most your power can give'}.`;
}
function facts(o) {
  const power = G.totals(S).power, need = Math.ceil(o.diff * G.RULES.minPower);
  const hard = power < need ? ['no', '⛔', 'Too hard', `needs ${need} power`] 
    : [...[['easy', '🟢', 'Easy'], ['fair', '🟠', 'Medium'], ['hard', '🔴', 'Hard']][G.hardness(S, o)], `${atOnce()}<br>${some(G.undos(S, o), 'undo')}`];
  const [face, cls, unit] = pays[o.kind] || pays.funds;
  return `<div class="facts pairs">${box(hard[0], `${hard[1]} Difficulty`, hard[2], `${o.n} platforms${o.fog ? ', some hidden' : ''}<br>${hard[3]}`)}${
    box(cls, `${face} Reward`, o.kind === 'story' ? o.cash : o.reward, o.kind === 'crew' && o.reward > 1 ? 'recruits' : unit)}${
    o.kind === 'story' ? box('pay1', '👥 Reward', o.reward, o.reward > 1 ? 'recruits' : 'recruit') : ''}</div>`;
}
function raidFacts(o) {
  const n = G.raidSpare(S, o), step = G.RULES.raidSteps.find(r => G.totals(S).power < o.diff * r), steps = G.RULES.raidSteps.filter(r => G.totals(S).power >= o.diff * r).length;
  return `<div class="facts">${box('', '🧩 Size', o.n, 'platforms')}${box(['hard', 'fair', 'easy', 'easy'][steps], `${['🔴', '🟠', '🟢', '🟢'][steps]} Spare moves`, n, step ? `${n + 1} at ${Math.ceil(o.diff * step)} power` : 'the most your power can give')}${box('pay3', '💰 Reward', o.cash, 'funds, and experience')}</div>`;
}

// Every Intel level, and which ones the whole base has reached.
function ladder() {
  const lvl = G.intelLevel(G.totals(S).out[1]);
  return `<h3 class="band">Your Intel is ${G.planLimit(S)}</h3><p>You can plan ${planText()} in an operation. You always have ${G.RULES.baseIntel}, and your Intel crew add the rest. More of them, and better grades, raise it. Each point also adds something:</p>
    <ul class="ladder">${G.INTEL.map((l, i) => `<li class="${i < lvl ? 'on' : i === lvl ? 'next' : ''}"><b>${G.RULES.baseIntel + 1 + i}</b><span>${l.does}</span><i>${i < lvl ? 'Active' : i === lvl ? 'Next' : ''}</i></li>`).join('')}</ul>`;
}

// Details of the platform selected on the sea chart. Sits under the chart, apart from the base-wide tabs.
function platCard() {
  const s = S.sectors[view], pl = s.plats[sel];
  if (!pl) return '';
  const cap = s.p.isl[sel][2], m = G.matching(s, sel), idle = G.idle(S), d = pl.dept, n = pl.crew.length;
  const hurt = G.away(S, view, sel).length, fresh = pl.crew.filter(id => G.settling(G.crewById(S, id), d)).length, gain = Math.round(G.linkRate(S) * 100);
  if (d !== null) idle.sort((a, b) => b.apt[d] - a.apt[d]);
  return `<div class="card"><div class="split"><h2>${d === null ? 'Empty platform' : G.DEPTS[d].name}</h2><button data-k="shut" data-do="shut">Close</button></div>
    ${boxes(pl.crew, cap)}
    ${pl.out ? `<div class="alarm"><h3>Damaged</h3><p>Repairs take ${pl.out} more day${pl.out > 1 ? 's' : ''}. Until then this platform makes nothing.</p></div>` : ''}
    ${d === null ? `<p>Room for ${cap} crew. Choose a department. The figures show what it would make here when full.</p>` : `<p>${G.DEPTS[d].does}</p>
    <div class="levels"><div><span>Empty</span><b>0</b></div><div class="now"><span>Now, ${n} of ${cap} beds</span><b>${makes(d, G.output(S, s, sel), s, sel)}</b></div><div><span>Full, ${cap} crew</span><b>${n + hurt >= cap ? '' : 'about '}${makes(d, G.whenFull(S, s, sel), s, sel)}</b></div></div>
    ${fresh ? `<p>${fresh} crew ${fresh > 1 ? 'are' : 'is'} settling in after changing department, and will start tomorrow.</p>` : ''}
    ${hurt ? `<p>${hurt} crew ${hurt > 1 ? 'are' : 'is'} away or wounded. They come back here when they can, if there is still a bed.</p>` : ''}
    <p class="muted">${m ? `Includes +${m * gain}% from ${m} bridge${m > 1 ? 's' : ''} to other ${G.DEPTS[d].name} platforms.` : `Make a platform next to this one ${G.DEPTS[d].name} too, and each bridge between them adds ${gain}% to both.`}</p>
    <div class="acts"><button class="go" data-k="fill" data-do="fill" ${idle.length && n < cap ? '' : 'disabled'}>${n === cap ? 'Full' : idle.length ? 'Fill with best fit' : 'No idle crew'}</button><button data-k="manual" data-do="manual" aria-expanded="${manual}">${manual ? 'Hide crew' : 'Choose crew'}</button><button data-k="close" data-do="dept" data-v="">Clear platform</button></div>
    ${manual ? `${n ? `<h3 class="band">Stationed here</h3><ul class="crew">${crewHead}${pl.crew.map(id => crewRow(G.crewById(S, id), `<button data-k="u${id}" data-do="out" data-v="${id}">Recall</button>`)).join('')}</ul>` : ''}
    <h3 class="band">In barracks</h3>${idle.length ? `<ul class="crew scrolls" data-s="idle">${crewHead}${idle.map(c => crewRow(c, `<button data-k="a${c.id}" data-do="in" data-v="${c.id}" ${n < cap ? '' : 'disabled'}>Send</button>`)).join('')}</ul>` : '<p class="muted">Everyone has a post. Recall someone from another platform to move them here.</p>'}` : ''}<h3 class="band">Change department</h3>`}
    <div class="depts">${G.DEPTS.map((q, i) => `<button class="bd${i}" data-k="d${i}" data-do="dept" data-v="${i}" aria-pressed="${d === i}">${icon(i)}<b>${q.name}</b><span>${G.platWorth(S, s, sel, i, G.whenFull(S, s, sel, i))} ${G.MAKES[i].unit}</span></button>`).join('')}</div>
    ${d === null ? '' : '<p class="muted">Figures show what each would make here when full.</p>'}${d === 1 ? ladder() : ''}</div>`;
}

// Teams. A place shows the grades that one person has to have, in red if nobody has them.
const opOf = v => v === 'story' ? G.storyOp(S) : S.ops[+v];
const inWords = place => place.map(([d, g]) => `${G.GRADES[g]} in ${G.DEPTS[d].name}`).join(' and ');
const needs = (place, now = true) => `<span class="need ${S.crew.some(c => (!now || G.ready(c)) && G.meets(c, place)) ? '' : 'none'}" role="img" aria-label="${inWords(place)}">${place.map(([d, g]) => `${icon(d)}<b>${G.GRADES[g]}</b>`).join('<i>+</i>')}</span>`;
function teamLine(o) {
  const away = some(G.awayFor(S, o), 'day');
  return `<div class="team"><span>Team, away ${away}</span>${o.team.map(p => needs(p)).join('')}</div>${G.pickTeam(S, o) ? '' : `<p class="muted">${whyNot(o).join('<br>')}</p>`}`;
}
// Why there is no team: people to train or recruit, or people to wait for.
function whyNot(o) {
  const short = o.team.filter(p => !S.crew.some(c => G.ready(c) && G.meets(c, p)));
  if (short.length) return [...new Set(short.map(p => S.crew.some(c => G.meets(c, p)) ? `Your crew with ${inWords(p)} are away or wounded.` : `Nobody in your crew has ${inWords(p)}.`))];
  return [G.pickTeam({ crew: S.crew.map(c => ({ ...c, hurt: 0, out: 0 })) }, o) ? 'Some of the people you need are away or wounded.' : 'You need more people with these grades. One person can’t fill two places.'];
}
// Each place starts sorted by the skill it needs, lowest first, because a higher grade than it asks for doesn't help.
const unsort = () => { squad.by = undefined; squad.up = true; };
// Choosing who goes.
function muster() {
  const o = opOf(squad.v), { ids, at } = squad, place = o.team[at], who = ids.filter(Boolean), full = !ids.includes(null);
  const t = G.without(S, []), u = G.without(S, who), days = some(G.awayFor(S, o), 'day'), posts = new Map(G.platforms(S).flatMap(q => q.pl.crew.map(id => [id, q.pl.dept])));
  const able = S.crew.filter(c => G.meets(c, place) && (ids[at] === c.id || !ids.includes(c.id))), sum = c => place.reduce((n, [d]) => n + c.apt[d], 0);
  const by = squad.by === undefined ? place.length > 1 ? null : place[0][0] : squad.by;
  const list = bySkill(able.filter(G.ready).sort((a, b) => (sum(a) - sum(b) || total(a) - total(b)) * (squad.up || by === null ? 1 : -1)), by, squad.up), busy = able.length - list.length;
  const best = list.length ? null : S.crew.filter(c => G.ready(c) && !ids.includes(c.id)).sort((a, b) => sum(b) - sum(a))[0];
  return `<h2>${o.name}</h2><p>Choose who goes. They are away for ${days}, win or lose, and their posts make nothing until they are back. A win teaches them the skills they went for. If you fail, they are the ones who get hurt.</p>
    <ol class="places" id="places">${o.team.map((p, n) => `<li><button data-k="place${n}" data-do="place" data-v="${n}" aria-pressed="${n === at}">${needs(p)}<span>${ids[n] ? esc(G.crewById(S, ids[n]).name) : 'Choose'}</span></button></li>`).join('')}</ol>
    <h3 class="band">${inWords(place)}, or better</h3>
    ${list.length ? `<p class="muted">A higher grade than this doesn’t help, so the list starts with the lowest.</p><div class="staff"><div class="head"><small>Tap a skill to sort</small>${skills('order', by, squad.up)}</div>${list.map(c => person(c, posts.get(c.id), 'join', ids[at] === c.id, place.map(([d]) => d))).join('')}</div>`
      : `<p>Nobody else ready can do this.${best ? ` The closest is ${esc(best.name)}, with ${place.map(([d]) => `${G.GRADES[best.apt[d]]} in ${G.DEPTS[d].name}`).join(' and ')}.` : ''}</p>`}
    ${busy ? `<p class="muted">${busy} more could, but ${busy > 1 ? 'are' : 'is'} away or wounded.</p>` : ''}
    <h3 class="band">Your base while they’re away</h3>
    <table class="change"><tbody>${[['Power', 'power'], ['Intel', 'intel'], ['Research a day', 'study'], ['Funds a day', 'income'], ['Healing', 'healing']].map(([n, k]) => { const d = u[k] - t[k]; return `<tr><th>${n}</th><td>${t[k]}</td><td>${u[k]}</td><td class="${d < 0 ? 'down' : ''}">${d ? `−${-d}` : 'Same'}</td></tr>`; }).join('')}</tbody></table>
    <h3 class="band">Help on this operation</h3>
    <p>You can plan ${planText()}. ${undoLine(o)}</p><p class="muted">Sending this team doesn’t lower either one.</p>
    <div class="sendoff"><button class="go" data-k="launch" data-do="launch" ${full ? '' : 'disabled'}>${full ? 'Launch' : `${who.length} of ${ids.length} chosen`}</button><button data-k="disband" data-do="disband">Back</button></div>`;
}
// The skills along the top of a list of crew. Tapping one sorts by it: best first, then lowest first, then as it was.
// full has how many crew each department has, and how many beds. Best is someone's highest grade in anything.
const BEST = G.DEPTS.length, best = c => Math.max(...c.apt), total = c => c.apt.reduce((a, b) => a + b);
const arrow = (on, up) => `<span aria-hidden="true">${on ? up ? '▲' : '▼' : ''}</span>`;
const skills = (act, by, up, full) => `<button data-k="sort${BEST}" data-do="${act}" data-v="${BEST}" aria-pressed="${by === BEST}" aria-label="Sort by highest grade in any skill${by === BEST ? up ? ', lowest first' : ', best first' : ''}">${full ? '<b></b>' : ''}<strong>Best</strong>${arrow(by === BEST, up)}</button>` + G.DEPTS.map((d, i) => { const on = by === i, how = `Sort by ${d.name}${on ? up ? ', lowest first' : ', best first' : ''}${full ? `. ${full[i].join(' of ')} beds taken` : ''}`; return `<button data-k="sort${i}" data-do="${act}" data-v="${i}" aria-pressed="${on}" aria-label="${how}" title="${how}">${full ? `<b class="${full[i].join('/').length > 4 ? 'long' : ''}" aria-hidden="true">${full[i].join('/')}</b>` : ''}${icon(i)}${arrow(on, up)}</button>`; }).join('');
// Once nobody in the barracks is left to assign, the Crew screen goes back to showing everyone.
const emptied = () => { if (show === 'idle' && !G.idle(S).length) show = 'all'; };
const nextSort = (by, up, d) => by !== d ? [d, false] : up ? [null, false] : [d, true];
const bySkill = (list, d, up) => d === null ? list : list.sort((a, b) => (d === BEST ? best(b) - best(a) || total(b) - total(a) : b.apt[d] - a.apt[d]) * (up ? -1 : 1));
// Someone in a list: their job, experience and grades. by marks the skills that matter.
function person(c, d, act, on, by = []) {
  const top = Math.max(...c.apt);
  const job = `<small><u class="${d >= 0 ? `bd${d}` : ''}">${d >= 0 ? G.DEPTS[d].name : c.out ? 'Away' : 'Barracks'}${c.apt[d] === top ? ' ✓' : ''}</u>${d >= 0 ? ` ${c.apt[d] < 6 ? `${Math.floor(c.xp[d])}/${G.RULES.grow[c.apt[d]]}` : 'Top grade'}` : ''}${G.ready(c) ? d >= 0 && G.settling(c, d) ? ' <em>Starts tomorrow</em>' : '' : ` <em>${state(c).replace(/^Away, (\d+ days?)/, '$1 left')}</em>`}${star(c)}</small>`, marks = `<i class="best ${by.includes(BEST) ? 'by' : ''}" title="Best">${G.GRADES[top]}</i>` + c.apt.map((a, k) => `<i class="${a === top ? 'top' : ''} ${by.includes(k) ? 'by' : ''} ${d === k ? `bd${k}` : ''}" title="${G.DEPTS[k].name}">${G.GRADES[a]}</i>`).join('');
  if (act !== 'pick') return `<button data-k="c${c.id}" data-do="${act}" data-v="${c.id}" aria-pressed="${on}"><span><b>${esc(c.name)}</b>${job}</span>${marks}</button>`;
  // On the Crew screen the name opens their record, and the rest of the row selects them.
  return `<div class="who ${on ? 'on' : ''}"><span><button class="tag" data-k="n${c.id}" data-do="file" data-v="${c.id}" aria-expanded="${filed === c.id}"><b>${esc(c.name)}</b></button>${job}</span><button class="marks" data-k="c${c.id}" data-do="pick" data-v="${c.id}" aria-pressed="${on}" aria-label="Select ${esc(c.name)}. ${c.apt.map((a, k) => `${G.DEPTS[k].name} ${G.GRADES[a]}`).join(', ')}">${marks}</button></div>${filed === c.id ? record(c, on) : ''}`;
}
// What someone has done, and how far they are from their next grade in every department.
function record(c, on) {
  const { won, lost, hurt } = c.rec, left = G.RULES.veteran - won;
  return `<div class="file"><div class="facts">${box('', 'Won', won, won === 1 ? 'time' : 'times')}${box('', 'Failed', lost, lost === 1 ? 'time' : 'times')}${box('', 'Wounded', hurt, hurt === 1 ? 'time' : 'times')}</div>
    <p>${left > 0 ? `<b>${some(left, 'more win')}</b> to become a veteran.` : '<b>★ Veteran.</b> Not wounded when an operation fails, unless the whole team are veterans.'}</p>
    <ul class="skill">${G.DEPTS.map((q, d) => { const a = c.apt[d], need = G.RULES.grow[a], n = Math.floor(c.xp[d]); return `<li>${icon(d)}<b>${q.name}</b><b>${G.GRADES[a]}</b>${a < 6 ? `<s aria-hidden="true"><i style="width:${Math.min(100, n / need * 100)}%"></i></s><span>${n}/${need} to ${G.GRADES[a + 1]}</span>` : '<s></s><span>Top grade</span>'}</li>`; }).join('')}</ul>
    <button class="${on ? '' : 'go'}" data-k="move${c.id}" data-do="pick" data-v="${c.id}">${on ? 'Don’t move' : `Move ${esc(c.name)}`}</button></div>`;
}

// A price that fits on a small platform, such as 840, 1.1k or 38k.
const price = n => n < 1000 ? n : `${n < 1e4 ? Math.round(n / 100) / 10 : Math.round(n / 1000)}k`;

const PANELS = {
  ops() {
    if (past()) return summary(past(), true);
    if (squad) return muster();
    const ready = S.sectors[0].solved, st = G.storyOp(S);
    if (!ready) return '<h2>Campaign</h2><p>Corrigan’s ships have closed the strait. Build a base, gather a crew and break the blockade, one sector at a time.</p>' + stepList();
    const row = (o, id) => {
      const ok = G.strong(S, o), team = !!G.pickTeam(S, o);
      return `<li class="row op"><h3>${o.name}${o.good ? ' <b class="goodtag">Well paid</b>' : ''}${o.fog ? ' <b class="fogtag">Fog</b>' : ''}</h3>${o.text ? `<p>${o.text}</p>` : ''}${facts(o)}${teamLine(o)}
        <div class="launch"><button class="${ok && !team ? 'none' : id === 'story' ? 'go' : ''}" data-k="op${id}" data-do="op" data-v="${id}" ${ok ? '' : 'disabled'}>${ok ? team ? 'Choose team' : 'No team available' : o.locked ? `Locked until you win ${wins(o.locked)}` : `Needs ${Math.ceil(o.diff * G.RULES.minPower)} power, you have ${G.totals(S).power}`}</button></div></li>`;
    };
    const heal = G.strikeHeal(S), rest = st ? G.laterOps(S) : [];
    const full = G.beds(S) + G.barracks(S) - S.crew.length;
    if (G.raidDue(S)) { const o = G.raidOp(S); return `<h2>Under attack</h2><p><b>${o.name}.</b> You can’t launch anything else until you have dealt with this.</p>${raidFacts(o)}<p class="muted">You can still move crew first.</p><div class="acts"><button class="go" data-k="defend" data-do="defend">Defend</button></div>${postButton()}`; }
    const warn = G.raidSeen(S) ? `<div class="alarm"><h3>Attack expected ${soon()}</h3><p>The target is ${S.sectors[S.raid.k].plats[S.raid.i].dept === null ? 'an empty platform' : G.DEPTS[S.sectors[S.raid.k].plats[S.raid.i].dept].name} at ${G.SECTORS[S.raid.k].name}. ${G.totals(S).power < G.raidOp(S).diff ? `More power gives you more spare moves, up to ${Math.ceil(G.raidOp(S).diff * G.RULES.raidSteps.at(-1))}.` : 'Your power is good for the defence.'}</p></div>` : '';
    return `<h2>Campaign</h2>${warn}${S.won ? '<p>The strait is open. You won the campaign, and your base is yours to keep running.</p>' : ''}${full > 0 || G.extras(S).length ? '' : '<p class="muted">You have no room for recruits. A new one has to replace someone, or pay for passage.</p>'}${offer()}
      ${postButton()}
      ${heal ? `<div class="acts"><button class="${G.canLaunchAny(S) ? '' : 'go'}" data-k="heal" data-do="heal">Rest ${heal} day${heal > 1 ? 's' : ''} until Strike is all back</button></div>` : ''}
      ${stepList()}
      ${st ? `<h2 class="band sub">Chapter ${st.k + 1}: Story operation ${st.i + 1} of ${st.of}</h2>${st.locked ? `<div class="lock"><b>Win ${wins(st.locked)} to unlock this</b>${meter(S.side, G.storyNeed(S))}</div>` : ''}<ul class="list">${row(st, 'story')}</ul>${rest.length ? `<div class="acts"><button data-k="later" data-do="later" aria-expanded="${later}">${later ? 'Hide later teams' : 'Teams you will need later'}</button></div>${later ? `<ul class="later">${rest.map((o, n) => `<li><span>${st.i + 2 + n}. ${o.name} <small>${some(G.awayFor(S, o), 'day')}</small></span><div class="team">${o.team.map(p => needs(p, false)).join('')}</div></li>`).join('')}</ul><p class="muted">Red means nobody in your crew can do it yet.</p>` : ''}` : ''}` : ''}
      <h2 class="band">Side operations</h2><p class="muted">Optional jobs that build up your base. You do one a day, then a new set arrives.</p>
      <ul class="list">${S.ops.map((o, i) => row(o, i)).join('')}</ul>
      <div class="acts"><button data-k="rest" data-do="rest">Rest for a day</button></div>
      ${S.log.length ? `<h2 class="band">Reports</h2><ul class="log">${S.log.slice(0, older ? S.log.length : 6).map((l, i) => { const line = `<span><b class="odds ${l.good ? '' : 'low'}">Day ${l.day}</b> ${esc(l.text)}</span>`; return `<li>${l.report ? `<button data-k="log${i}" data-do="past" data-v="${i}">${line}<i aria-hidden="true">›</i></button>` : line}</li>`; }).join('')}</ul>${S.log.length > 6 ? `<div class="acts"><button data-k="older" data-do="older">${older ? 'Show fewer' : 'Show older reports'}</button></div>` : ''}` : ''}`;
  },
  base() {
    const s = S.sectors[view];
    const base = phone.matches || !S.sectors[0].solved ? '' : whole();
    if (s && !s.solved) return `<h2>How to build ${G.SECTORS[view].name}</h2>
      <ul><li>Give each platform as many bridges as its number.</li><li>Tap the gap between two platforms, or drag from one to the next. Go again for a double bridge, and again to remove it.</li><li>Bridges can’t cross, and every platform must join up into one base.</li></ul>
      <p class="muted">Try things out freely. Mistakes cost nothing here.</p>${base}`;
    return `${base}${s ? `<h2${base ? ' class="band"' : ''}>${G.SECTORS[view].name} platforms</h2><p class="muted">Each box is a bed. Tap a platform to change its department or crew.</p>
      <div class="plats">${s.plats.map((pl, i) => {
        const d = pl.dept, cap = s.p.isl[i][2];
        return `<button data-k="p${view}-${i}" data-do="show" data-v="${view}-${i}" aria-pressed="${sel === i}">${d === null ? blank : icon(d)}<span><b>${d === null ? 'No department' : G.DEPTS[d].name}</b> <small>${pl.crew.length} of ${cap} beds</small>${boxes(pl.crew, cap)}</span><span>${d === null ? 'Nothing' : `<b>${pl.out ? 'Damaged' : makes(d, G.output(S, s, i), s, i)}</b>${held([{ pl, cap, k: view, i }], G.platWorth(S, s, i, d, G.whenFull(S, s, i)))}`}</span></button>`;
      }).join('')}</div>` : ''}`;
  },
  crew() {
    const posts = new Map(G.platforms(S).flatMap(q => q.pl.crew.map(id => [id, q.pl.dept])));
    const room = G.beds(S) + G.barracks(S) - S.crew.length, all = G.platforms(S);
    const gap = c => posts.has(c.id) ? Math.max(...c.apt) - c.apt[posts.get(c.id)] : 0; // grades below their best skill
    const inList = { all: () => true, idle: c => !posts.has(c.id) && !c.out, gone: c => c.out, hurt: c => c.hurt, ready: G.ready, misfit: c => gap(c) > 0 }, is = v => inList[v] || (c => posts.get(c.id) === +v);
    const views = [['all', 'All'], ...G.DEPTS.map((d, i) => [`${i}`, d.name]), ['idle', 'Barracks'], ['gone', 'Away'], ['hurt', 'Wounded'], ['ready', 'Available'], ['misfit', 'Better at another job']];
    const list = S.crew.filter(is(show));
    if (show === 'misfit') list.sort((a, b) => gap(b) - gap(a));
    bySkill(list, sortBy, sortUp);
    const beds = d => all.filter(q => q.pl.dept === d).reduce((n, q) => n + q.cap - q.pl.crew.length, 0);
    return `<h2>Crew</h2><p>You have ${S.crew.length} crew, and room for ${room} more.</p>
      ${postButton()}
      <h3 class="band" id="showing">Filter crew</h3><div class="chips" role="group" aria-labelledby="showing">${views.map(([v, n]) => `<button class="${v >= 0 ? `bd${v}` : v === 'misfit' ? 'wide' : ''}" data-k="f${v}" data-do="crewOf" data-v="${v}" aria-pressed="${show === v}">${n} <b>${S.crew.filter(is(v)).length}</b></button>`).join('')}</div>
      <h3 class="band">Crew list</h3><p class="muted">Tap a skill to sort by it, and again for lowest first. <b>Best</b> is someone’s highest grade in any skill. Tap a name to see their record. <b>To move people, tap anywhere else on their row</b>, then choose where they go. The numbers above the skills are beds taken, such as 3/4. The coloured grade is for the job they have now, and a tick means it’s their best skill. Numbers such as 5/16 are experience towards their next grade.</p>
      <p class="muted"><b>Changing department costs a day.</b> People make nothing on their first day in a new one.</p>
      <div class="staff"><div class="head"><button data-k="pickall" data-do="pickAll" ${list.length ? '' : 'disabled'}>${list.length && list.every(c => picked.has(c.id)) ? 'Select none' : 'Select all'}</button>${skills('sort', sortBy, sortUp, G.DEPTS.map((_, d) => all.filter(q => q.pl.dept === d).reduce(([n, m], q) => [n + q.pl.crew.length, m + q.cap], [0, 0])))}</div>
      ${list.map(c => person(c, posts.get(c.id), 'pick', picked.has(c.id), sortBy === null ? [] : [sortBy])).join('') || '<p>Nobody here.</p>'}</div>
      ${picked.size ? `<div class="mover" role="group" aria-label="Move selected crew"><div class="split"><b>Move ${picked.size} crew to</b><button data-k="unpick" data-do="unpick">Cancel</button></div><div class="to">${G.DEPTS.map((d, i) => { const has = all.some(q => q.pl.dept === i), n = beds(i); return `<button class="bd${i}" data-k="to${i}" data-do="moveTo" data-v="${i}" ${has ? '' : 'disabled'}>${icon(i)}<b>${d.name}</b><span>${has ? n ? `${n} free` : 'Swap' : 'None'}</span></button>`; }).join('')}<button data-k="toidle" data-do="moveTo" data-v="">${blank}<b>Barracks</b><span>Rest</span></button></div></div>` : ''}`;
  },
  lab() {
    return `<h2>Lab</h2><p>You have <b>${Math.floor(S.rp)} research</b>, and your Lab crew add ${G.totals(S).out[2]} a day. Each branch is unlocked from left to right. Tap a platform to see what it does.</p>
      ${G.BRANCHES.map((b, d) => {
        const row = G.branch(b.id), next = row.find(t => G.open(S, t)), t = row.find(q => q.id === looking[b.id]) || next || row.at(-1);
        const mine = G.has(S, t.id), ready = G.open(S, t), short1 = t.rp - Math.floor(S.rp);
        return `<section class="branch"><div class="split band"><h3>${icon(d)}${b.name}</h3><small>${row.filter(q => G.has(S, q.id)).length} of ${row.length}</small></div><p class="muted">${b.does}</p>
          <div class="tree">${row.map(q => { const got = G.has(S, q.id), on = G.open(S, q); return `<button class="${got ? 'got' : on ? 'on' : ''}" data-k="t${q.id}" data-do="look" data-v="${q.id}" aria-pressed="${q === t}" aria-label="${q.name}, ${got ? 'ready' : `${q.rp} research${on ? '' : ', locked'}`}">${got ? '✓' : price(q.rp)}</button>`; }).join('<i aria-hidden="true"></i>')}</div>
          <div class="tech"><div><b>${t.name}</b><p>${t.does}</p></div>${mine ? '<span class="odds">Ready</span>' : ready ? `<button class="go" data-k="buy${b.id}" data-do="tech" data-v="${t.id}" ${short1 > 0 ? 'disabled' : ''}>${short1 > 0 ? `Needs ${t.rp}` : `Spend ${t.rp}`}</button>` : `<span class="muted">${t.rp} research, after ${G.after(t).name}</span>`}</div></section>`;
      }).join('')}`;
  },
};

// The enemy's approach: one cell for each move they have left at the start.
const track = m => `<div class="track" aria-hidden="true">${Array.from({ length: m.total }, (_, c) => `<i class="${c < m.total - m.foe ? 'gone' : ''}">${c === m.total - m.foe ? '<svg viewBox="0 0 40 30"><path d="M3 17H37L32 27H9Z" fill="#8f1030"/><path d="M12 9H25V17H12Z" fill="#0b3038"/><path d="M18 2V9M25 13H34" stroke="#0b3038" stroke-width="3"/></svg>' : ''}</i>`).join('')}<b></b></div>`;

const raidBrief = m => `<h2>${m.op.name}</h2><p><b>Reach the red platform before the enemy does.</b> You don’t have to finish the board.</p>
  <ul><li>Build outwards from the blue platform. Each new bridge must touch one you hold, shown in white.</li><li>The numbers follow the usual rules, so work out where bridges must go. One bridge per gap is enough here.</li><li>Every bridge you build moves the enemy one step closer. A wrong one collapses and still costs the move.</li><li>Plan several in a row, and Build puts them up in that order, stopping at the first wrong one.</li><li>Tap a planned gap, or one you can’t reach yet, to mark it with a cross.</li></ul>
  <p class="muted">The shortest route takes ${m.route} moves. There is no time limit, and you can close the game and come back.</p>`;

const briefing = m => m.raid ? raidBrief(m) : `<h2>${m.op.name}</h2>${m.op.text ? `<p>${m.op.text}</p>` : ''}
  <p><b>One wrong bridge fails the operation.</b> Built bridges are final.</p>
  <ul><li>Tap gaps, or drag between platforms, to plan bridges in yellow, anywhere on the board. ${m.cap > 1 ? `You can plan ${m.cap} at once, so build some to make room for more.` : 'You can plan one at a time, so build it before you plan the next.'}</li><li>Go again for two bridges, then for a cross that notes “no bridge here”, then to clear it.</li><li>Taking away a planned bridge uses an undo. Your power decides how many you get. Changing the gap you have just tapped is free until you touch another one, and so are crosses.</li><li>Press Build to commit the whole plan.</li>${m.p.fog?.length ? '<li>Fog hides the number on some platforms, marked “?”. Each still has a number of its own, and the rest of the board is enough to work out every bridge.</li>' : ''}</ul>
  <p class="muted">Giving up counts as a failure. You can close the game and come back to this.</p>`;

function render() {
  const key = document.activeElement?.dataset?.k, tops = [...document.querySelectorAll('.scrolls')].map(q => [q.dataset.s, q.scrollTop]);
  const t = G.totals(S), s = S.sectors[view];
  $('stats').innerHTML = [['Day', S.day], ['Power', t.power], ['Intel', G.planLimit(S)], ['Research', short(S.rp)], ['Funds', short(S.funds)], ['Crew', `${S.crew.length}/${G.beds(S) + G.barracks(S)}`]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const g = goal();
  if ($('say').textContent !== g.text) $('say').textContent = g.text;
  $('goal').hidden = !g.text;
  $('jump').innerHTML = g.act === 'post' && g.label ? `<div class="acts">${assign.replace(/data-k="/g, '$&top')}</div>` : g.label ? `<button class="go" data-k="jump" data-do="${g.act}" data-v="${g.v ?? ''}">${g.label}</button>` : '';
  $('goal').classList.toggle('alert', !report() && !past() && (!!S.mission?.raid || G.raidDue(S)));
  $('sectors').innerHTML = G.SECTORS.map((c, i) => `<button data-k="s${i}" data-do="sector" data-v="${i}" aria-label="${c.name}" title="${c.name}" aria-pressed="${view === i}" ${i > S.sectors.length ? 'disabled' : ''}>${S.sectors[i] ? mini(S.sectors[i]) : `<span class="shut">${i + 1}</span>`}</button>`).join('');
  const m = S.mission, n = m ? G.plannedCount(m) : 0;
  const r = report();
  document.body.classList.toggle('away', !!(m || r));
  document.body.classList.toggle('report', !!r);
  document.body.classList.toggle('reading', !!(r || past()));
  // On a phone the sea chart only shows on the Base screen and during a mission.
  $('whole').innerHTML = phone.matches && !m && !r && tab === 'base' && S.sectors[0].solved ? whole() : '';
  $('sector').innerHTML = m || r || !s ? '' : `<h2>${G.SECTORS[view].name}</h2>${s.solved ? `<span>${s.plats.reduce((n, q) => n + q.crew.length, 0)} of ${s.p.isl.reduce((n, q) => n + q[2], 0)} beds</span>` : ''}`;
  document.body.classList.toggle('chart', !!m || (tab === 'base' && !r));
  if (m) $('board').innerHTML = (m.raid ? track(m) : '') + drawBoard(m, m.op.n);
  else if (s) $('board').innerHTML = drawBoard(s, view);
  else {
    const c = G.SECTORS[view], o = G.canOpen(S);
    $('board').innerHTML = `<div class="contract"><h2>${c.name}</h2><p>${c.n} platforms on open water. Building rights cost ${c.cost} funds.</p>${o.ok ? '' : `<p>${o.why}</p>`}<button class="go" data-k="open" data-do="open" ${o.ok ? '' : 'disabled'}>Open sector</button></div>`;
  }
  // Puzzle messages sit beside the board, everything else at the top of the screen.
  const beside = m || (tab === 'base' && s && !s.solved);
  $('note').textContent = beside ? '' : msg;
  const say = msg && beside ? `<p role="status">${esc(msg)}</p>` : '';
  $('tools').innerHTML = r ? '' : m ? `${m.raid ? '' : `<div class="stock"><span class="${n >= m.cap ? 'out' : ''}"><b>${n} of ${m.cap}</b> planned</span><span class="${m.undos ? '' : 'out'}"><b>${m.undos}</b> undo${m.undos === 1 ? '' : 's'} left</span></div>`}${say}<button class="go" data-k="build" data-do="build" ${n ? '' : 'disabled'}>${n ? `Build ${n} bridge${n > 1 ? 's' : ''}` : 'Plan some bridges'}</button><button data-k="undo" data-do="undo" ${undo.length ? '' : 'disabled'}>Undo</button>${m.raid ? `<button data-k="clear" data-do="clear" ${n ? '' : 'disabled'}>Clear plan</button>` : ''}${confirmQuit ? '<button data-k="quit2" data-do="quit2">Yes, give up</button><button data-k="stay" data-do="stay">Keep going</button>' : '<button data-k="quit" data-do="quit">Give up</button>'}`
    : !s || s.solved ? say
    : `${say}<button data-k="undo" data-do="undo" ${undo.length ? '' : 'disabled'}>Undo</button><button data-k="clear" data-do="clear" ${s.vals.some(v => v) ? '' : 'disabled'}>Clear</button>`;
  $('card').innerHTML = !m && !r && s?.solved ? platCard() : '';
  $('tabs').innerHTML = m && !r ? '' : [['ops', 'Campaign'], ['base', 'Base'], ['crew', 'Crew'], ['lab', 'Lab']].map(([id, n]) => `<button data-k="tab${id}" data-do="tab" data-v="${id}" aria-pressed="${r ? id === 'ops' : tab === id}">${TABS[id]}${n}</button>`).join('');
  if (trade && (!G.extras(S).some(c => c.id === trade.id) || (m && !r))) trade = null;
  $('panel').innerHTML = trade ? parting() : r ? summary(r) : m ? briefing(m) : PANELS[tab]();
  $('menubox').innerHTML = menu();
  $('panel').dataset.tab = r ? 'report' : m ? 'mission' : tab;
  for (const [id, y] of tops) { const l = document.querySelector(`[data-s="${id}"]`); if (l) l.scrollTop = y; }
  if (key) document.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
}
const menu = () => `<div class="split"><h2>Menu</h2><button data-k="unmenu" data-do="unmenu">Close</button></div>
  <a class="button" href="handbook.html">Handbook</a>
  <h3 class="band">Your games</h3><div class="slots">${$('menubox').open ? SLOTS.map((_, i) => {
    const s = i === slot ? S : load(i);
    return `<div><span><b>Slot ${i + 1}</b><small>${s ? `Day ${+s.day}, chapter ${s.sectors.length}, ${s.crew.length} crew` : 'Empty'}</small></span>${i === slot ? '<b class="now">Playing</b>' : `<button ${s ? '' : 'class="go"'} data-k="slot${i}" data-do="slot" data-v="${i}">${s ? 'Play' : 'New game'}</button>`}</div>`;
  }).join('') : ''}</div>
  ${confirmNew ? `<p><b>Start slot ${slot + 1} again from day 1?</b> This erases its base, crew and progress for good.</p><div class="acts"><button class="go" data-k="new2" data-do="new2">Erase and start again</button><button data-k="keep" data-do="keep">Keep playing</button></div>` : `<button data-k="new" data-do="new">Start slot ${slot + 1} again</button>`}
  ${moving ? `<h3 class="band">Move your save</h3>${moveNote ? `<p role="status"><b>${moveNote}</b></p>` : ''}
    ${incoming ? `<p>That save is on day ${+incoming.day} with ${incoming.crew.length} crew. Loading it replaces the game in slot ${slot + 1}, which is on day ${S.day} with ${S.crew.length} crew.</p><div class="acts"><button class="go" data-k="useSave" data-do="useSave">Load it</button><button data-k="dropSave" data-do="dropSave">Cancel</button></div>`
    : `<p>Copy the code here, then open the game in the other place and load it there.</p><button data-k="copySave" data-do="copySave">Copy save code</button>
    ${codeShown ? `<textarea readonly rows="3" aria-label="Your save code">${codeShown}</textarea>` : ''}
    <label for="code">Paste a save code</label><textarea id="code" rows="3" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><button data-k="readSave" data-do="readSave">Check this code</button>`}`
    : '<button data-k="move" data-do="move">Move your save</button>'}
  <p class="muted">Your games save after every move, in this browser only.</p>`;
const update = () => {
  save(); render();
  leap();
};
function leap() {
  if (jump) $(jump).scrollIntoView({ block: jump === 'card' ? 'nearest' : 'start' });
  jump = '';
}

const TABS = {
  ops: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2v20M5 3h14l-4 5 4 5H5"/></svg>',
  base: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h4l2 2v4L8 11H4L2 9V5zM16 13h4l2 2v4l-2 2h-4l-2-2v-4zM10 7h8v6"/></svg>',
  crew: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4.5"/><path d="M3 22c0-6 4-8 9-8s9 2 9 8"/></svg>',
  lab: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2h6M10 2v7L4 20q0 2 2 2h12q2 0 2-2L14 9V2M7 15h10"/></svg>',
};
const phone = matchMedia('(max-width:879px)');
phone.addEventListener('change', () => S && render());
const people = ids => ids.length === 1 ? G.crewById(S, ids[0]).name : `${ids.length} crew`;

function setBridge(e, v) {
  const s = S.sectors[view];
  if (!s || s.solved) return;
  msg = ''; tab = 'base';
  if (v > 0 && blocked(s.p, s.vals, e)) { msg = 'Another bridge is in the way.'; return render(); }
  undo.push([...s.vals]);
  s.vals[e] = v;
  settle();
}
function settle() {
  const s = S.sectors[view], st = G.checkSector(S, view);
  if (st.solved) {
    undo = []; sel = s.p.isl.reduce((b, q, i, a) => q[2] > a[b][2] ? i : b, 0);
    msg = `${G.SECTORS[view].name} is built, with room for ${s.p.isl.reduce((n, q) => n + q[2], 0)} crew.${st.settlers ? ` ${st.settlers} people have moved in.` : ''}`;
  } else if (st.counts) msg = 'Every number is met, but the base is in separate pieces. All platforms must connect.';
  update();
}
const keepPlan = () => ({ plan: { ...S.mission.plan }, order: [...S.mission.order || []], no: [...S.mission.no] });
function cycle(e) {
  if (!S.mission) return setBridge(e, (S.sectors[view].vals[e] + 1) % 3);
  const m = S.mission, was = m.raid ? keepPlan() : G.planStep(m, e), done = G.plan(S, e);
  if (done) undo.push(was);
  msg = !m.raid && m.why ? WHY[m.why](m) : done ? '' : m.raid ? 'You can’t build there.'   : blocked(m.p, G.withPlan(m), e) ? 'Another bridge is in the way.' : 'No more bridges fit there.';
  update();
}

// Back to the first screen, after the whole game has been replaced.
function fresh() {
  old = null; older = false; squad = trade = null; later = false;
  view = 0; sel = null; tab = 'ops'; undo = []; msg = ''; confirmQuit = false; show = 'all'; sortBy = null; sortUp = false; picked.clear(); incoming = null;
  document.body.style.minHeight = '';
  ACT.unmenu(); scrollTo(0, 0);
}
const ACT = {
  sector: v => { view = +v; sel = null; undo = []; msg = ''; },
  tab: v => { squad = trade = null; looking = {}; if (report()) ACT.home(); document.body.style.minHeight = ''; tab = v; picked.clear(); filed = null; msg = ''; if (phone.matches) scrollTo(0, 0); },
  open: () => { if (G.openSector(S)) { undo = []; msg = ''; tab = 'base'; } },
  openNext: () => {
    if (!G.openSector(S)) return;
    S.mission = S.report = null;
    ACT.goSector(S.sectors.length - 1);
  },
  undo: () => {
    const m = S.mission;
    if (m && !m.raid) {
      if (undo.length && G.takeBack(S, undo.at(-1))) { undo.pop(); msg = ''; } else msg = m.why ? WHY[m.why](m) : '';
      return;
    }
    if (m) { Object.assign(m, undo.pop()); msg = ''; return; }
    if (undo.length) { S.sectors[view].vals = undo.pop(); msg = ''; }
  },
  clear: () => {
    if (S.mission) { undo.push(keepPlan()); S.mission.plan = {}; S.mission.order = []; msg = ''; return; }
    const s = S.sectors[view]; undo.push([...s.vals]); s.vals = s.vals.map(() => 0); msg = '';
  },
  op: v => { const op = opOf(v); if (op && G.strong(S, op)) { logY = scrollY; squad = { v, ids: op.team.map(() => null), at: 0 }; unsort(); msg = ''; scrollTo(0, 0); } },
  place: v => { squad.at = +v; unsort(); },
  join: v => {
    const { ids, at } = squad, on = ids[at] !== +v;
    ids[at] = on ? +v : null;
    if (on && ids.includes(null)) { squad.at = ids.indexOf(null); unsort(); jump = 'places'; }
  },
  passage: v => { const c = G.extras(S).find(q => q.id === +v); msg = `${c.name} paid ${G.takePassage(S, +v)} funds for passage.`; },
  welcome: v => { const c = G.extras(S).find(q => q.id === +v); if (G.takeOn(S, +v)) msg = `${c.name} joined, and is waiting in the barracks.`; },
  trade: v => { logY = scrollY; trade = { id: +v, gone: null, by: BEST, up: true }; msg = ''; scrollTo(0, 0); },
  untrade: () => { trade = null; requestAnimationFrame(() => scrollTo(0, logY)); },
  leaver: v => { trade.gone = trade.gone === +v ? null : +v; },
  tradeSort: v => { // never unsorted: it goes back to the weakest first
    const was = trade.by;
    [trade.by, trade.up] = nextSort(was, trade.up, +v);
    if (trade.by === null) [trade.by, trade.up] = [BEST, was !== BEST];
  },
  part: () => {
    const c = G.extras(S).find(q => q.id === trade.id), old = G.crewById(S, trade.gone), post = G.postOf(S, old.id);
    if (!G.takeOn(S, trade.id, trade.gone)) return;
    msg = `${c.name} joined, and is waiting in the barracks. ${old.name} left the base.${post && post.pl.dept !== null ? ` There is a free bed in ${G.DEPTS[post.pl.dept].name}.` : ''}`;
    trade = null; requestAnimationFrame(() => scrollTo(0, logY));
  },
  disband: () => { squad = null; requestAnimationFrame(() => scrollTo(0, logY)); },
  launch: () => { if (G.startOp(S, opOf(squad.v), squad.ids)) { squad = null; msg = ''; undo = []; confirmQuit = false; scrollTo(0, 0); } },
  later: () => { later = !later; },
  build: () => {
    const n = G.build(S)?.misses;
    undo = [];
    if (S.mission.over) { msg = ''; scrollTo(0, 0); return; }
    msg = S.mission.raid ? n ? 'That bridge was wrong. It collapsed, and the enemy moved closer.' : '' : 'Every bridge you built is right.';
  },
  quit: () => { confirmQuit = true; },
  stay: () => { confirmQuit = false; },
  quit2: () => { G.abandon(S); confirmQuit = false; scrollTo(0, 0); },
  post: () => { G.postIdle(S); emptied(); msg = report() ? '' : 'Everyone who fits has a post.'; },
  byHand: () => { ACT.tab('crew'); show = 'idle'; jump = 'showing'; msg = 'Tap the people you want to move, then choose where they go.'; },
  past: v => { logY = scrollY; old = +v; scrollTo(0, 0); },
  back: () => { requestAnimationFrame(() => scrollTo(0, logY)); },
  older: () => { older = !older; },
  home: () => {
    S.mission = S.report = null;
    undo = []; msg = ''; tab = 'ops';
    view = Math.min(S.sectors.length - 1, view);
    scrollTo(0, 0);
  },
  rest: () => { G.endDay(S); msg = 'A quiet day. The crew rested and the stores filled up.'; },
  defend: () => { if (G.startRaid(S)) { msg = ''; undo = []; confirmQuit = false; scrollTo(0, 0); } },
  goSector: v => { ACT.sector(v); tab = 'base'; jump = 'sectors'; },
  goOps: () => ACT.tab('ops'),
  goPlat: () => {
    const q = G.platforms(S).filter(w => w.pl.dept === null).sort((a, b) => b.cap - a.cap)[0] || G.platforms(S).sort((a, b) => b.cap - a.cap)[0];
    view = q.k; sel = q.i; tab = 'base'; msg = ''; jump = 'card';
  },
  show: v => { [view, sel] = v.split('-').map(Number); undo = []; msg = ''; tab = 'base'; jump = 'card'; },
  crewOf: v => { if (tab !== 'crew') ACT.tab('crew'); show = show === v ? 'all' : v; picked.clear(); msg = ''; },
  sort: v => { [sortBy, sortUp] = nextSort(sortBy, sortUp, +v); },
  order: v => {
    const place = opOf(squad.v).team[squad.at], own = place.length > 1 ? null : place[0][0];
    if (own === +v && squad.by === undefined) { squad.by = own; squad.up = false; return; } // already lowest first
    [squad.by, squad.up] = nextSort(squad.by === undefined ? own : squad.by, squad.up, +v);
    if (squad.by === null) unsort();
    else if (squad.by === own && squad.up) unsort();
  },
  file: v => { filed = filed === +v ? null : +v; },
  pick: v => { if (!picked.delete(+v)) picked.add(+v); msg = ''; },
  pickAll: () => {
    const ids = [...document.querySelectorAll('[data-do=pick]')].map(q => +q.dataset.v), all = ids.every(id => picked.has(id));
    picked = new Set(all ? [] : ids);
  },
  unpick: () => picked.clear(),
  moveTo: v => {
    const d = v === '' ? null : +v, r = G.transfer(S, [...picked], d), name = d === null ? 'the barracks' : G.DEPTS[d].name;
    msg = r.moved.length ? `${people(r.moved)} moved to ${name}.${r.swapped.length ? ` It was full, so ${people(r.swapped)} swapped out.` : ''}` : r.stuck.length ? '' : `Already in ${name}.`;
    if (r.resting.length) msg = `${r.moved.length ? `${msg} ` : ''}${people(r.resting)} ${r.resting.length > 1 ? 'are' : 'is'} away or wounded, so can’t be moved yet.`;
    if (d !== null && [...r.moved, ...r.swapped].some(id => { const q = G.postOf(S, id); return q && G.settling(G.crewById(S, id), q.pl.dept); })) msg += ' Anyone new to a department starts tomorrow.';
    if (r.stuck.length) msg += ` ${name} has no room for ${r.moved.length ? `the other ${r.stuck.length}` : people(r.stuck)}.`;
    msg = msg.trim();
    picked.clear(); emptied();
  },
  move: () => { moving = true; moveNote = ''; },
  copySave: () => {
    const code = G.saveCode(S), tell = (text, shown = '') => { moveNote = text; codeShown = shown; render(); };
    const failed = () => tell('Your browser blocked copying. Select the code below and copy it yourself.', code);
    try { navigator.clipboard.writeText(code).then(() => tell('Save code copied.'), failed); } catch { failed(); }
  },
  readSave: () => { incoming = G.readSave($('code').value); moveNote = incoming ? '' : 'That isn’t a complete save code. Copy it again and paste all of it.'; codeShown = ''; },
  dropSave: () => { incoming = null; },
  useSave: () => { S = incoming; fresh(); view = Math.min(S.sectors.length - 1, G.SECTORS.length - 1); msg = 'Your save is loaded.'; },
  menu: () => { moving = false; incoming = null; codeShown = ''; confirmNew = false; $('menubox').showModal(); },
  unmenu: () => { confirmNew = false; $('menubox').close(); },
  shut: () => { sel = null; },
  manual: () => { manual = !manual; },
  heal: () => { G.restUntilHealed(S); msg = G.raidDue(S) ? 'An attack cut your rest short.' : 'Strike is back at full strength.'; },
  dept: v => { G.setDept(S, view, sel, v === '' ? null : +v); msg = ''; },
  fill: () => G.fill(S, view, sel),
  in: v => G.assign(S, view, sel, +v),
  out: v => G.unassign(S, +v),
  look: v => { looking[G.TECH.find(t => t.id === v).in] = v; },
  tech: v => { if (G.research(S, v)) delete looking[G.TECH.find(t => t.id === v).in]; },
  new: () => { confirmNew = true; },
  keep: () => { confirmNew = false; },
  slot: v => {
    if (!save()) { msg = 'Your browser won’t let the game save, so it can’t swap slots.'; ACT.unmenu(); return; }
    slot = +v;
    localStorage.setItem('bridge-base-slot', SLOTS[slot]);
    S = load() || G.newGame();
    fresh();
    view = S.sectors.length - 1;
    msg = `You are playing slot ${slot + 1}.`;
  },
  new2: () => { S = G.newGame(); fresh(); },
};

document.addEventListener('click', ev => {
  // On the Crew screen, anywhere on a row but the name selects that person.
  const b = ev.target.closest('button[data-do]') || ev.target.closest('.who')?.querySelector('.marks');
  if (b && !b.disabled) {
    // Changing sector must not move the page, even if something above it grows or the page gets shorter.
    const y = b.dataset.do === 'sector' ? $('sectors').getBoundingClientRect().top : null;
    if (y !== null) document.body.style.minHeight = `${scrollY + innerHeight}px`;
    if (!['past', 'menu', 'unmenu'].includes(b.dataset.do)) old = null; // anything else closes an old report
    ACT[b.dataset.do](b.dataset.v); update();
    if (y !== null) {
      const to = scrollY + $('sectors').getBoundingClientRect().top - y;
      document.body.style.minHeight = `${to + innerHeight}px`;
      scrollTo(0, to);
    }
    return;
  }
  if (ev.detail === 0) activate(ev.target); // assistive technology clicks; pointers are handled below
});
$('menubox').addEventListener('click', ev => { if (ev.target === ev.currentTarget) ACT.unmenu(); });
function activate(t) {
  const e = t.closest?.('[data-e]'), i = t.closest?.('[data-i]');
  if (e) cycle(+e.dataset.e);
  else if (i && current()?.solved) { sel = +i.dataset.i; jump = 'card'; render(); leap(); }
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
  const { t, x, y } = from, s = current(), dx = ev.clientX - x, dy = ev.clientY - y, far = Math.hypot(dx, dy) > 14;
  from = null;
  const isl = t.closest('[data-i]');
  if (!far) {
    if (isl && s && !s.solved) { msg = 'Drag from a platform towards the next one, or tap the gap between them.'; render(); } else activate(t);
    return;
  }
  if (!isl || !s || s.solved || s.over) return;
  const i = +isl.dataset.i, flat = Math.abs(dx) > Math.abs(dy), dir = Math.sign(flat ? dx : dy), [ax, ay] = s.p.isl[i];
  const e = links(s.p).at[i].find(k => {
    const [u, v] = s.p.isl[s.p.edges[k][0] === i ? s.p.edges[k][1] : s.p.edges[k][0]];
    return flat ? v === ay && Math.sign(u - ax) === dir : u === ax && Math.sign(v - ay) === dir;
  });
  if (e !== undefined) cycle(e);
});

function start(kept) {
  S = kept?.S?.v === 2 ? G.migrate(kept.S) : load() || G.newGame();
  view = Math.min(kept?.view ?? S.sectors.length - 1, S.sectors.length);
  tab = PANELS[kept?.tab] ? kept.tab : 'ops';
  render();
}
// The header stays pinned, so scrolling to something has to stop below it.
new ResizeObserver(([q]) => document.documentElement.style.setProperty('--note', `${q.target.textContent ? q.target.offsetHeight + 12 : 0}px`)).observe($('note'));
// The bar over a report is pinned as well, under the header.
new ResizeObserver(([q]) => document.documentElement.style.setProperty('--goal', `${q.target.offsetHeight}px`)).observe($('goal'));
new ResizeObserver(([q]) => document.documentElement.style.setProperty('--head', `${q.target.offsetHeight}px`)).observe(document.querySelector('header'));
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S, view, tab }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
