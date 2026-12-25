// Campaign rules: crew, departments, operations, research. No DOM.
import { generate, status } from './puzzle.js';

export const DEPTS = [
  { id: 'strike', name: 'Strike', does: 'Adds its full output to operation power.' },
  { id: 'intel', name: 'Intel', does: 'Adds half its output to power, and earns puzzle hints each day.' },
  { id: 'lab', name: 'Lab', does: 'Its output becomes research every day.' },
  { id: 'supply', name: 'Supply', does: 'Earns 5 funds a day for each point of output.' },
  { id: 'medical', name: 'Medical', does: 'Gets wounded crew back sooner.' },
];
// Numbers shared by the rules and handbook.html.
export const RULES = {
  startFunds: 150, startCrew: 6, startHints: 3,
  link: 0.15, trussLink: 0.25, barracks: 8, bunks: 16,
  baseFunds: 40, fundsPer: 5, hintPer: 12, maxHints: 9, healDays: 4, healPer: 10,
  evenOdds: 0.7, slope: 0.8, minOdds: 0.05, maxOdds: 0.97, hurtOnWin: 0.2,
  suits: 8, hover: 35, sideMin: 0.45, sideMax: 0.95,
};
export const oddsFor = (power, diff) => clamp(RULES.evenOdds + (power / diff - 1) * RULES.slope, RULES.minOdds, RULES.maxOdds);
export const storyReward = n => ({ reward: 3 + n * 2, cash: 150 + n * 150 });

export const GRADES = ' EDCBAS';

export const SECTORS = [
  { name: 'Anchor Shoal', w: 5, h: 5, n: 5, cost: 0 },
  { name: 'Gannet Reach', w: 6, h: 6, n: 7, cost: 250 },
  { name: 'Long Bank', w: 7, h: 6, n: 9, cost: 600 },
  { name: 'Copper Deep', w: 7, h: 7, n: 11, cost: 1200 },
  { name: 'The Narrows', w: 8, h: 7, n: 13, cost: 2000 },
  { name: 'Storm Shelf', w: 8, h: 8, n: 16, cost: 3000 },
  { name: 'Far Light', w: 9, h: 9, n: 20, cost: 4200 },
];

export const STORY = [
  { name: 'Cut the tow line', diff: 16, text: 'The Corrigan Line is dragging a seized rig past the shoal. Free it and its crew.' },
  { name: 'Borrow a lighthouse', diff: 34, text: 'Corrigan patrols steer by one light. Hold it for a night and send them the long way round.' },
  { name: 'The quiet harbour', diff: 68, text: 'Dock workers want out of their contracts. Slip in without lights and bring them home.' },
  { name: 'Sink the ledger', diff: 118, text: 'Every debt in the strait is written in one floating office. Make it stop floating.' },
  { name: 'Hold the Narrows', diff: 185, text: 'Corrigan is sending a convoy straight through your new bridges. Turn it around.' },
  { name: 'Eye of the storm', diff: 270, text: 'Their flagship is hiding in bad weather. So can you.' },
  { name: 'Open water', diff: 380, text: 'One last blockade stands across the strait. Break it, and the sea belongs to nobody again.' },
];

export const TECH = [
  { id: 'suits', name: 'Night suits', rp: 25, does: '+8 operation power' },
  { id: 'sonar', name: 'Sonar survey', rp: 40, does: 'One more puzzle hint each day' },
  { id: 'bunks', name: 'Double bunks', rp: 60, does: 'Barracks hold 16 instead of 8' },
  { id: 'truss', name: 'Steel trusses', rp: 110, does: 'Each link between matching departments gives 25% instead of 15%' },
  { id: 'radio', name: 'Pirate radio', rp: 160, does: 'One more recruit from every success' },
  { id: 'surgeon', name: 'Field surgeons', rp: 220, does: 'Wounds heal 1 day sooner' },
  { id: 'hover', name: 'Armoured hovercraft', rp: 380, does: '+35 operation power' },
];

const SIDE = {
  funds: ['Raid a payroll boat', 'Escort a trawler fleet', 'Salvage a sunken freighter', 'Sell weather reports'],
  crew: ['Free a prison hulk', 'Rescue a drifting lifeboat', 'Poach a Corrigan crew', 'Meet volunteers at dawn'],
  rp: ['Photograph a prototype', 'Recover a lost torpedo', 'Copy the shipyard plans', 'Tap an undersea cable'],
};
const FIRST = ['Copper', 'Quiet', 'Salt', 'Lucky', 'Iron', 'Velvet', 'Crooked', 'Early', 'Tin', 'Amber', 'Stubborn', 'Paper', 'Silver', 'Rusty', 'Polite', 'Midnight', 'Loud', 'Gentle'];
const LAST = ['Gannet', 'Walrus', 'Heron', 'Otter', 'Marlin', 'Puffin', 'Barnacle', 'Pelican', 'Squid', 'Tern', 'Lobster', 'Seal', 'Cormorant', 'Urchin', 'Narwhal', 'Petrel', 'Eel', 'Crab'];

const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function recruit(S) {
  const ceil = 2.2 + S.story * 0.35, star = Math.floor(Math.random() * 5);
  const apt = DEPTS.map((_, d) => clamp(Math.round(0.6 + Math.random() * ceil + (d === star ? 1.4 : 0)), 1, 6));
  const used = new Set(S.crew.map(c => c.name));
  let name;
  for (let t = 0; t < 40; t++) { name = pick(FIRST) + ' ' + pick(LAST); if (!used.has(name)) break; }
  return { id: S.nextId++, name, apt, hurt: 0 };
}

export function newGame(seed = Math.floor(Math.random() * 1e9)) {
  const S = { v: 1, seed, day: 1, funds: RULES.startFunds, rp: 0, hints: RULES.startHints, story: 0, won: false, sectors: [], crew: [], tech: [], ops: [], log: [], nextId: 1 };
  for (let i = 0; i < RULES.startCrew; i++) S.crew.push(recruit(S));
  // Guarantee a playable opening: two people who can fight.
  S.crew[0].apt[0] = 4; S.crew[1].apt[0] = 3;
  openSector(S);
  rollOps(S);
  return S;
}

export function canOpen(S) {
  const k = S.sectors.length, c = SECTORS[k];
  if (!c) return { ok: false, why: 'Every sector is built.' };
  if (k && !S.sectors[k - 1].solved) return { ok: false, why: `Finish ${SECTORS[k - 1].name} first.` };
  if (S.story < k) return { ok: false, why: `Win “${STORY[k - 1].name}” to open these waters.` };
  if (S.funds < c.cost) return { ok: false, why: `You need ${c.cost - S.funds} more funds.` };
  return { ok: true };
}

export function openSector(S) {
  if (!canOpen(S).ok) return false;
  const k = S.sectors.length, c = SECTORS[k];
  S.funds -= c.cost;
  const p = generate(c.w, c.h, c.n, S.seed + k * 7919);
  S.sectors.push({ p, vals: p.edges.map(() => 0), solved: false, plats: p.isl.map(() => ({ dept: null, crew: [] })) });
  return true;
}

export function checkSector(S, k) {
  const s = S.sectors[k], st = status(s.p, s.vals);
  if (st.solved) s.solved = true;
  return st;
}

export const has = (S, id) => S.tech.includes(id);
export const crewById = (S, id) => S.crew.find(c => c.id === id);
export const platforms = S => S.sectors.flatMap((s, k) => s.solved ? s.plats.map((pl, i) => ({ k, i, s, pl, cap: s.p.isl[i][2] })) : []);
export const beds = S => platforms(S).reduce((a, q) => a + q.cap, 0);
export const barracks = S => has(S, 'bunks') ? RULES.bunks : RULES.barracks;
export const idle = S => {
  const busy = new Set(platforms(S).flatMap(q => q.pl.crew));
  return S.crew.filter(c => !busy.has(c.id));
};

// Bridges that lead to a platform of the same department. Double bridges count twice.
export function matching(s, i) {
  const d = s.plats[i].dept;
  return d === null ? 0 : s.p.edges.reduce((n, [a, b], e) => {
    const j = a === i ? b : b === i ? a : -1;
    return j >= 0 && s.plats[j].dept === d ? n + s.vals[e] : n;
  }, 0);
}
export const linkRate = S => has(S, 'truss') ? RULES.trussLink : RULES.link;

export function output(S, s, i) {
  const pl = s.plats[i];
  if (pl.dept === null) return 0;
  const raw = pl.crew.reduce((n, id) => { const c = crewById(S, id); return n + (c && !c.hurt ? c.apt[pl.dept] : 0); }, 0);
  return raw * (1 + linkRate(S) * matching(s, i));
}

export function totals(S) {
  const out = [0, 0, 0, 0, 0];
  for (const q of platforms(S)) if (q.pl.dept !== null) out[q.pl.dept] += output(S, q.s, q.i);
  const t = out.map(Math.round);
  return {
    out: t,
    power: t[0] + Math.round(t[1] / 2) + (has(S, 'suits') ? RULES.suits : 0) + (has(S, 'hover') ? RULES.hover : 0),
    income: RULES.baseFunds + t[3] * RULES.fundsPer,
    hints: 1 + Math.floor(t[1] / RULES.hintPer) + (has(S, 'sonar') ? 1 : 0),
    heal: clamp(RULES.healDays - Math.floor(t[4] / RULES.healPer) - (has(S, 'surgeon') ? 1 : 0), 1, RULES.healDays),
  };
}

export function unassign(S, id) {
  for (const q of platforms(S)) q.pl.crew = q.pl.crew.filter(c => c !== id);
}
export function assign(S, k, i, id) {
  const s = S.sectors[k], pl = s.plats[i];
  if (pl.dept === null || pl.crew.length >= s.p.isl[i][2]) return false;
  unassign(S, id);
  pl.crew.push(id);
  return true;
}
export function setDept(S, k, i, d) {
  const pl = S.sectors[k].plats[i];
  pl.dept = d;
  if (d === null) pl.crew = [];
}
export function fill(S, k, i) {
  const pl = S.sectors[k].plats[i], cap = S.sectors[k].p.isl[i][2];
  if (pl.dept === null) return;
  const best = idle(S).sort((a, b) => fit(b, pl.dept) - fit(a, pl.dept));
  while (pl.crew.length < cap && best.length) pl.crew.push(best.shift().id);
}
// How suited someone is to a department, discounting people who are better used elsewhere.
const fit = (c, d) => c.apt[d] * 2 - Math.max(...c.apt);

// Empty every platform, then place everyone where they are most useful.
export function autoStaff(S) {
  const spots = platforms(S).filter(q => q.pl.dept !== null);
  spots.forEach(q => { q.pl.crew = []; });
  const pairs = [];
  for (const q of spots) {
    const mult = 1 + linkRate(S) * matching(q.s, q.i);
    for (const c of S.crew) pairs.push([fit(c, q.pl.dept) + mult * 0.5, c.id, q]);
  }
  pairs.sort((a, b) => b[0] - a[0]);
  const placed = new Set();
  for (const [, id, q] of pairs) if (!placed.has(id) && q.pl.crew.length < q.cap) { q.pl.crew.push(id); placed.add(id); }
}

export function rollOps(S) {
  const base = STORY[Math.min(S.story, 6)].diff;
  S.ops = Object.keys(SIDE).map(kind => {
    const f = RULES.sideMin + Math.random() * (RULES.sideMax - RULES.sideMin), n = S.story;
    const reward = kind === 'funds' ? Math.round((110 + 95 * n) * (0.6 + f) / 10) * 10
      : kind === 'crew' ? 2 + n + (f > 0.7 ? 1 : 0)
      : Math.round((14 + 14 * n) * (0.6 + f));
    return { kind, name: pick(SIDE[kind]), diff: Math.round(base * f), reward };
  });
}

export const storyOp = S => S.story < STORY.length && S.sectors[S.story]?.solved
  ? { kind: 'story', ...STORY[S.story], ...storyReward(S.story) } : null;

export const chance = (S, op) => oddsFor(totals(S).power, op.diff);

function note(S, text, good) { S.log.unshift({ day: S.day, text, good }); S.log.length = Math.min(S.log.length, 30); }

function addCrew(S, n) {
  let joined = 0;
  const room = beds(S) + barracks(S);
  for (let i = 0; i < n && S.crew.length < room; i++) { S.crew.push(recruit(S)); joined++; }
  return joined;
}

function wound(S, n) {
  const ids = platforms(S).filter(q => q.pl.dept === 0).flatMap(q => q.pl.crew);
  const fit = S.crew.filter(c => ids.includes(c.id) && !c.hurt), names = [];
  const days = totals(S).heal;
  while (n-- > 0 && fit.length) {
    const c = fit.splice(Math.floor(Math.random() * fit.length), 1)[0];
    c.hurt = days + 1; // endDay takes one off straight away
    names.push(c.name);
  }
  return names;
}

export function runOp(S, op) {
  const won = Math.random() < chance(S, op);
  let text;
  if (won) {
    const extra = has(S, 'radio') ? 1 : 0, gains = [];
    const cash = op.kind === 'funds' ? op.reward : op.cash || 0;
    if (cash) { S.funds += cash; gains.push(`${cash} funds`); }
    if (op.kind === 'rp') { S.rp += op.reward; gains.push(`${op.reward} research`); }
    const want = (op.kind === 'crew' || op.kind === 'story' ? op.reward : 0) + extra;
    if (want) {
      const got = addCrew(S, want);
      gains.push(got ? `${got} recruit${got > 1 ? 's' : ''}` : 'recruits, but no bunk was free');
    }
    if (op.kind === 'story') { S.story++; if (S.story === STORY.length) S.won = true; }
    const hurt = Math.random() < RULES.hurtOnWin ? wound(S, 1) : [];
    text = `${op.name}: success. You gained ${gains.join(' and ')}.${hurt.length ? ` ${hurt[0]} was wounded.` : ''}`;
  } else {
    const hurt = wound(S, 1 + Math.min(2, Math.floor(S.story / 2)));
    text = `${op.name}: failed.${hurt.length ? ` Wounded: ${hurt.join(', ')}.` : ' Everyone got back unhurt.'}`;
  }
  note(S, text, won);
  endDay(S);
  return { won, text };
}

export function endDay(S) {
  const t = totals(S);
  S.day++;
  S.funds += t.income;
  S.rp += t.out[2];
  S.hints = Math.min(RULES.maxHints, S.hints + t.hints);
  for (const c of S.crew) if (c.hurt) c.hurt--;
  rollOps(S);
}

export function research(S, id) {
  const t = TECH.find(q => q.id === id);
  if (!t || has(S, id) || S.rp < t.rp) return false;
  S.rp -= t.rp;
  S.tech.push(id);
  note(S, `${t.name} is ready: ${t.does[0].toLowerCase() + t.does.slice(1)}.`, true);
  return true;
}
