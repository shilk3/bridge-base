// Campaign rules: crew, departments, operations, research. No DOM.
import { blocked, count, generate, links, reach, status } from './puzzle.js';

export const DEPTS = [
  { id: 'strike', name: 'Strike', does: 'Adds its full output to operation power.' },
  { id: 'intel', name: 'Intel', does: 'Adds half its output to power, scouts extra side operations and spots attacks sooner.' },
  { id: 'lab', name: 'Lab', does: 'Its output becomes research every day.' },
  { id: 'supply', name: 'Supply', does: 'Earns 5 funds a day for each point of output.' },
  { id: 'medical', name: 'Medical', does: 'Gets wounded crew back sooner.' },
];
// Numbers shared by the rules and handbook.html.
export const RULES = {
  startFunds: 150, startCrew: 6, volunteers: 1,
  link: 0.15, trussLink: 0.25, barracks: 8, bunks: 16,
  baseFunds: 40, fundsPer: 5, scoutPer: 25, maxScouts: 3, healDays: 4, healPer: 10,
  evenOdds: 0.7, slope: 0.8, minOdds: 0.05, maxOdds: 0.97, hurtOnWin: 0.2,
  minPower: 0.75, easiest: 0.2, spareAt: [1, 1.5], simShare: 0.5, choices: 80,
  raidFrom: 2, raidEvery: [4, 6], warn: 1, warnPer: 30, maxExtraWarn: 2,
  raidDiff: 0.7, raidMoves: 1, raidSteps: [0.75, 1, 1.5], raidOut: 3,
  suits: 8, hover: 35, sideMin: 0.45, sideMax: 0.95,
};
export const oddsFor = (power, diff) => clamp(RULES.evenOdds + (power / diff - 1) * RULES.slope, RULES.minOdds, RULES.maxOdds);
export const storyReward = n => ({ reward: 5 + n * 3, cash: 150 + n * 150 });
// Side operation pay after n story wins; f is how hard the job is, from sideMin to sideMax.
export const sideReward = (kind, n, f) => kind === 'funds' ? Math.round((110 + 95 * n) * (0.6 + f) / 10) * 10
  : kind === 'crew' ? 4 + n * 2 + (f > 0.7 ? 1 : 0)
  : Math.round((14 + 14 * n) * (0.6 + f));

export const GRADES = ' EDCBAS';

export const SECTORS = [
  { name: 'Anchor Shoal', n: 7, cost: 0 },
  { name: 'Gannet Reach', n: 10, cost: 250 },
  { name: 'Long Bank', n: 13, cost: 600 },
  { name: 'Copper Deep', n: 16, cost: 1200 },
  { name: 'The Narrows', n: 19, cost: 2000 },
  { name: 'Storm Shelf', n: 23, cost: 3000 },
  { name: 'Far Light', n: 28, cost: 4200 },
];

export const STORY = [
  { name: 'Cut the tow line', diff: 16, text: 'The Corrigan Line is dragging a seized rig past the shoal. Free it and its crew.' },
  { name: 'Borrow a lighthouse', diff: 34, text: 'Corrigan patrols steer by one light. Hold it for a night and send them the long way round.' },
  { name: 'The quiet harbour', diff: 80, text: 'Dock workers want out of their contracts. Slip in without lights and bring them home.' },
  { name: 'Sink the ledger', diff: 150, text: 'Every debt in the strait is written in one floating office. Make it stop floating.' },
  { name: 'Hold the Narrows', diff: 250, text: 'Corrigan is sending a convoy straight through your new bridges. Turn it around.' },
  { name: 'Eye of the storm', diff: 380, text: 'Their flagship is hiding in bad weather. So can you.' },
  { name: 'Open water', diff: 540, text: 'One last blockade stands across the strait. Break it, and the sea belongs to nobody again.' },
];

export const TECH = [
  { id: 'suits', name: 'Night suits', rp: 25, does: '+8 operation power' },
  { id: 'spotter', name: 'Spotter planes', rp: 40, does: 'One more side operation to choose from each day' },
  { id: 'bunks', name: 'Double bunks', rp: 60, does: 'Barracks hold 16 instead of 8' },
  { id: 'truss', name: 'Steel trusses', rp: 110, does: 'Each link between matching departments gives 25% instead of 15%' },
  { id: 'radio', name: 'Pirate radio', rp: 160, does: 'One more recruit from every success' },
  { id: 'surgeon', name: 'Field surgeons', rp: 220, does: 'Wounds heal 1 day sooner' },
  { id: 'hover', name: 'Armoured hovercraft', rp: 380, does: '+35 operation power' },
];

const SIDE = {
  funds: ['Raid a payroll boat', 'Escort a trawler fleet', 'Salvage a sunken freighter', 'Sell weather reports',
    'Tow a stranded tanker', 'Auction a seized yacht', 'Guard a pearl harvest', 'Deliver medicine by night', 'Win a smugglers’ regatta', 'Ransom a cargo of rum'],
  crew: ['Free a prison hulk', 'Rescue a drifting lifeboat', 'Poach a Corrigan crew', 'Meet volunteers at dawn',
    'Empty a debtors’ dock', 'Pick up a lighthouse crew', 'Break a press gang', 'Hire a retired captain', 'Find a lost diving team', 'Shelter a striking crew'],
  rp: ['Photograph a prototype', 'Recover a lost torpedo', 'Copy the shipyard plans', 'Tap an undersea cable',
    'Borrow a radar manual', 'Raise a sunken laboratory', 'Follow a test submarine', 'Decode a signal buoy', 'Interview a defector', 'Chart a hidden trench'],
};
const FIRST = `Copper Quiet Salt Lucky Iron Velvet Crooked Early Tin Amber Stubborn Paper Silver Rusty Polite Midnight Loud Gentle
Brass Hollow Sunday Crimson Frosty Clever Drowsy Electric Feral Golden Humble Indigo Jolly Lonesome Marble Nimble Odd Patient
Reckless Scarlet Thunder Umber Vagrant Wandering Wooden Zesty Ashen Bitter Cobalt Dapper Emerald Faded Grumpy Hasty Ivory Jagged
Kindly Lanky Mellow Noble Opal Plucky Restless Sable Tangled Uneasy Violet Wicked Woolly Barefoot Candid Dusty Elder Flint
Gravel Honest Idle Juniper Laughing Misty Neon Olive Pepper Quartz Ragged Smoky Tidy Unlucky Wry Winter Bold Cinder`.split(/\s+/);
const LAST = `Gannet Walrus Heron Otter Marlin Puffin Barnacle Pelican Squid Tern Lobster Seal Cormorant Urchin Narwhal Petrel Eel Crab
Albatross Badger Condor Dolphin Egret Falcon Gecko Hornet Ibis Jackal Kestrel Lynx Magpie Newt Osprey Panther Quail Raven
Stingray Toucan Viper Wolf Yak Zebra Anchovy Bison Cobra Dingo Ermine Ferret Gull Hare Iguana Jellyfish Koala Lemur
Mongoose Nautilus Octopus Porcupine Rook Sturgeon Tortoise Vulture Weasel Beetle Cuttlefish Dragonfly Finch Grouper Hedgehog Kingfisher Limpet Moth
Orca Plover Ram Salamander Turbot Wren Adder Bittern Coyote Dory Fox Goose Halibut Jaguar Mackerel Ocelot Piranha Stork`.split(/\s+/);

const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A name made from the words the current crew uses least, so nothing repeats until every word is taken.
function newName(names) {
  const rarest = (words, k) => {
    const uses = new Map(words.map(w => [w, 0]));
    for (const n of names) { const w = n.split(' ')[k]; if (uses.has(w)) uses.set(w, uses.get(w) + 1); }
    const least = Math.min(...uses.values());
    return words.filter(w => uses.get(w) === least);
  };
  const first = rarest(FIRST, 0), last = rarest(LAST, 1);
  let name;
  // The least used words can all be paired already, so fall back to any words.
  for (let t = 0; t < 400; t++) { name = t < 200 ? `${pick(first)} ${pick(last)}` : `${pick(FIRST)} ${pick(LAST)}`; if (!names.includes(name)) break; }
  return name;
}

export function recruit(S) {
  const ceil = 2.2 + S.story * 0.35, star = Math.floor(Math.random() * 5);
  const apt = DEPTS.map((_, d) => clamp(Math.round(0.6 + Math.random() * ceil + (d === star ? 1.4 : 0)), 1, 6));
  return { id: S.nextId++, name: newName(S.crew.map(c => c.name)), apt, hurt: 0 };
}

export function newGame(seed = Math.floor(Math.random() * 1e9)) {
  const S = { v: 1, renamed: true, seed, day: 1, funds: RULES.startFunds, rp: 0, story: 0, won: false, sectors: [], crew: [], tech: [], ops: [], mission: null, report: null, raid: null, log: [], nextId: 1 };
  for (let i = 0; i < RULES.startCrew; i++) S.crew.push(recruit(S));
  // Guarantee a playable opening: two people who can fight.
  S.crew[0].apt[0] = 4; S.crew[1].apt[0] = 3;
  openSector(S);
  rollOps(S);
  return S;
}

// Grid shape for a puzzle with n platforms, never wider than a phone can show.
export const gridFor = n => {
  const w = Math.min(10, Math.ceil(Math.sqrt(n * 3.8) * 0.93));
  return [w, Math.ceil(n * 3.8 / w)];
};
export const puzzleOf = (n, seed) => generate(...gridFor(n), n, seed, RULES.choices);

// Bring a save from an older version up to date.
// A save as text that can be copied to another browser or icon, and back. readSave returns null for anything else.
export const saveCode = S => {
  let raw = '';
  for (const b of new TextEncoder().encode(JSON.stringify(S))) raw += String.fromCharCode(b);
  return `BB1:${btoa(raw)}`;
};
export function readSave(code) {
  try {
    const raw = atob(code.replace(/\s+/g, '').replace(/^BB1:/, ''));
    const S = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
    // Text from a save is drawn as HTML, and the game's own never has these characters.
    const clean = v => typeof v === 'string' ? !/[<>"&]/.test(v) : !v || typeof v !== 'object' || Object.entries(v).every(q => q.every(clean));
    if (S.v !== 1 || !S.sectors.length || !S.crew.length || !S.ops || !clean(S)) return null;
    migrate(S); totals(S); steps(S);
    return S;
  } catch { return null; }
}

export function migrate(S) {
  delete S.hints;
  S.tech = S.tech.map(t => t === 'sonar' ? 'spotter' : t);
  S.mission ??= null;
  S.report ??= null;
  S.raid ??= null;
  if (!S.renamed) {
    // Older crews shared a handful of words. The first person with each word keeps their name.
    const words = new Set(), again = [];
    for (const c of S.crew) {
      const w = c.name.split(' ');
      if (w.some(q => words.has(q))) again.push(c); else w.forEach(q => words.add(q));
    }
    again.forEach(c => { c.name = ''; });
    again.forEach(c => { c.name = newName(S.crew.map(q => q.name)); });
    S.renamed = true;
  }
  if (S.mission?.over && !S.mission.over.after) S.mission = null; // already settled, before reports existed
  const m = S.mission;
  if (m && !m.plan) { m.plan = m.draft ? { [m.draft.e]: m.draft.add } : {}; delete m.draft; }
  if (typeof m?.bad === 'number') m.bad = [m.bad];
  for (const o of S.ops) o.n ??= sideSize(S.story, 0.7);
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
  const p = puzzleOf(c.n, S.seed + k * 7919);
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
export function matching(s, i, d = s.plats[i].dept) {
  return d === null ? 0 : s.p.edges.reduce((n, [a, b], e) => {
    const j = a === i ? b : b === i ? a : -1;
    return j >= 0 && s.plats[j].dept === d ? n + s.vals[e] : n;
  }, 0);
}
export const linkRate = S => has(S, 'truss') ? RULES.trussLink : RULES.link;

export function output(S, s, i) {
  const pl = s.plats[i];
  if (pl.dept === null || pl.out) return 0;
  const raw = pl.crew.reduce((n, id) => { const c = crewById(S, id); return n + (c && !c.hurt ? c.apt[pl.dept] : 0); }, 0);
  return raw * (1 + linkRate(S) * matching(s, i));
}

// What an amount of output is worth in each department, and the words for it.
export const MAKES = [
  { per: 1, unit: 'power' }, { per: 0.5, unit: 'power' }, { per: 1, unit: 'research', daily: true },
  { per: RULES.fundsPer, unit: 'funds', daily: true }, { per: 1, unit: 'healing' },
];
export const worth = (d, out) => Math.round(out * MAKES[d].per);

// What a platform would make with every bed full and nobody wounded, as department d.
// Empty beds are filled with the best idle crew, then with people of average skill.
export function whenFull(S, s, i, d = s.plats[i].dept) {
  const beds = s.p.isl[i][2], here = s.plats[i].crew.map(id => crewById(S, id).apt[d]);
  const spare = idle(S).map(c => c.apt[d]).sort((a, b) => b - a), mean = S.crew.reduce((n, c) => n + c.apt[d], 0) / S.crew.length;
  while (here.length < beds) here.push(spare.length ? spare.shift() : mean);
  return here.reduce((a, b) => a + b, 0) * (1 + linkRate(S) * matching(s, i, d));
}

const powerOf = (S, t) => t[0] + Math.round(t[1] / 2) + (has(S, 'suits') ? RULES.suits : 0) + (has(S, 'hover') ? RULES.hover : 0);

// The same for the whole base: every platform with a department full, repaired and healthy.
// Each idle person fills only one bed.
export function baseWhenFull(S) {
  const pool = idle(S), out = [0, 0, 0, 0, 0];
  for (const { s, i, pl, cap } of platforms(S)) {
    const d = pl.dept;
    if (d === null) continue;
    let sum = pl.crew.reduce((n, id) => n + crewById(S, id).apt[d], 0);
    for (let n = pl.crew.length; n < cap; n++) {
      pool.sort((a, b) => b.apt[d] - a.apt[d]);
      sum += pool.length ? pool.shift().apt[d] : S.crew.reduce((a, c) => a + c.apt[d], 0) / S.crew.length;
    }
    out[d] += sum * (1 + linkRate(S) * matching(s, i));
  }
  const t = out.map(Math.round);
  return { out: t, power: powerOf(S, t) };
}
export function totals(S) {
  const out = [0, 0, 0, 0, 0];
  for (const q of platforms(S)) if (q.pl.dept !== null) out[q.pl.dept] += output(S, q.s, q.i);
  const t = out.map(Math.round);
  return {
    out: t,
    power: powerOf(S, t),
    income: RULES.baseFunds + t[3] * RULES.fundsPer,
    scouts: Math.min(RULES.maxScouts, Math.floor(t[1] / RULES.scoutPer)) + (has(S, 'spotter') ? 1 : 0),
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

export const postOf = (S, id) => platforms(S).find(q => q.pl.crew.includes(id)) || null;

// Moves crew to a department, or to the barracks when d is null. Free beds fill first, best fit first.
// When there are none, each newcomer swaps places with the weakest person there.
// Returns who moved, who was swapped out and who had nowhere to go.
export function transfer(S, ids, d) {
  const done = { moved: [], swapped: [], stuck: [] };
  const movers = ids.map(id => crewById(S, id)).filter(c => c && (d === null ? postOf(S, c.id) : postOf(S, c.id)?.pl.dept !== d));
  if (d === null) { for (const c of movers) { unassign(S, c.id); done.moved.push(c.id); } return done; }
  const there = platforms(S).filter(q => q.pl.dept === d), keep = new Set(ids);
  const rate = q => (q.pl.out ? 0 : 100) + matching(q.s, q.i);
  for (const c of movers.sort((a, b) => fit(b, d) - fit(a, d))) {
    const from = postOf(S, c.id), free = there.filter(q => q.pl.crew.length < q.cap).sort((a, b) => rate(b) - rate(a))[0];
    if (free) { assign(S, free.k, free.i, c.id); done.moved.push(c.id); continue; }
    const weak = there.flatMap(q => q.pl.crew.filter(id => !keep.has(id)).map(id => ({ q, c: crewById(S, id) }))).sort((a, b) => a.c.apt[d] - b.c.apt[d])[0];
    if (!weak) { done.stuck.push(c.id); continue; }
    unassign(S, weak.c.id);
    assign(S, weak.q.k, weak.q.i, c.id);
    if (from) assign(S, from.k, from.i, weak.c.id);
    done.moved.push(c.id); done.swapped.push(weak.c.id);
  }
  return done;
}

// When power is too low to launch, the fewest crew to move into empty Strike beds to fix it.
// Returns null when that isn't the problem or wouldn't help.
export function reinforcement(S) {
  const story = storyOp(S), op = story || [...S.ops].sort((a, b) => a.diff - b.diff)[0];
  if (S.mission || canLaunch(S, op) || (!story && canLaunchAny(S))) return null;
  const T = structuredClone(S), moves = [], before = totals(S).power;
  const spots = platforms(T).filter(q => q.pl.dept === 0 && !q.pl.out).sort((a, b) => matching(b.s, b.i) - matching(a.s, a.i));
  const busy = new Map(platforms(T).flatMap(q => q.pl.crew.map(id => [id, q.pl.dept])));
  const gain = c => c.apt[0] - (busy.get(c.id) === 1 ? c.apt[1] / 2 : 0);
  const free = T.crew.filter(c => !c.hurt && busy.get(c.id) !== 0 && gain(c) > 0).sort((a, b) => gain(b) - gain(a));
  for (const q of spots) while (q.pl.crew.length < q.cap && free.length && !canLaunch(T, op)) {
    const c = free.shift();
    assign(T, q.k, q.i, c.id);
    moves.push([q.k, q.i, c.id]);
  }
  const power = totals(T).power;
  return power > before ? { moves, power, op, need: Math.ceil(op.diff * RULES.minPower), enough: canLaunch(T, op) } : null;
}
export function reinforce(S) {
  const r = reinforcement(S);
  r?.moves.forEach(([k, i, id]) => assign(S, k, i, id));
  return r;
}

// Crew without a post who could fill an empty bed right now, without moving anyone else.
export const openBeds = S => platforms(S).filter(q => q.pl.dept !== null && !q.pl.out && q.pl.crew.length < q.cap);
export const postable = S => Math.min(idle(S).length, openBeds(S).reduce((n, q) => n + q.cap - q.pl.crew.length, 0));
export function postIdle(S) {
  for (const c of idle(S)) {
    const q = openBeds(S).sort((a, b) => c.apt[b.pl.dept] - c.apt[a.pl.dept])[0];
    if (q) q.pl.crew.push(c.id);
  }
}

// The three steps that lead from the newest sector to the next one.
export function steps(S) {
  const k = S.sectors.length - 1, next = SECTORS[k + 1];
  const list = [
    { text: `Solve the ${SECTORS[k].name} puzzle`, done: S.sectors[k].solved },
    { text: `Win the story operation “${STORY[k].name}”`, done: S.story > k },
  ];
  if (next) list.push({ text: `Open ${next.name} for ${next.cost} funds (you have ${S.funds})`, done: false });
  return list;
}

// Empty every platform, then place everyone where they are most useful.
export function autoStaff(S) {
  const all = platforms(S).filter(q => q.pl.dept !== null), spots = all.filter(q => !q.pl.out);
  all.forEach(q => { q.pl.crew = []; });
  const pairs = [];
  for (const q of spots) {
    const mult = 1 + linkRate(S) * matching(q.s, q.i);
    for (const c of S.crew) pairs.push([fit(c, q.pl.dept) + mult * 0.5, c.id, q]);
  }
  pairs.sort((a, b) => b[0] - a[0]);
  const placed = new Set();
  for (const [, id, q] of pairs) if (!placed.has(id) && q.pl.crew.length < q.cap) { q.pl.crew.push(id); placed.add(id); }
}

// Puzzle sizes: bigger as the campaign goes on, and for harder operations.
export const sideSize = (n, f) => Math.round(8 + n * 1.7 + f * 6);
export const storySize = n => 14 + n * 2;

export function rollOps(S) {
  const base = STORY[Math.min(S.story, 6)].diff, kinds = Object.keys(SIDE), n = S.story;
  for (let k = totals(S).scouts; k > 0; k--) kinds.push(pick(['funds', 'crew', 'rp']));
  const used = S.ops.map(o => o.name); // yesterday's jobs don't come straight back
  S.ops = kinds.map(kind => {
    const f = RULES.sideMin + Math.random() * (RULES.sideMax - RULES.sideMin);
    const name = pick(SIDE[kind].filter(q => !used.includes(q)));
    used.push(name);
    return { kind, name, diff: Math.round(base * f), reward: sideReward(kind, n, f), n: sideSize(n, f) };
  });
  // Never leave a working base with nothing it can launch: ease the recruiting job if need be.
  const power = totals(S).power;
  if (power && !canLaunchAny(S)) S.ops[1].diff = Math.max(Math.round(base * RULES.easiest), Math.min(S.ops[1].diff, Math.floor(power / RULES.minPower)));
}

export const storyOp = S => S.story < STORY.length && S.sectors[S.story]?.solved
  ? { kind: 'story', ...STORY[S.story], ...storyReward(S.story), n: storySize(S.story) } : null;

export const chance = (S, op) => oddsFor(totals(S).power, op.diff);
export const canLaunch = (S, op) => totals(S).power >= op.diff * RULES.minPower;
// How many wrong bridges the squad can survive.
export const spare = (S, op) => RULES.spareAt.filter(r => totals(S).power >= op.diff * r).length;

function note(S, text, good) { S.log.unshift({ day: S.day, text, good }); S.log.length = Math.min(S.log.length, 30); }

function addCrew(S, n) {
  const joined = [];
  const room = beds(S) + barracks(S);
  for (let i = 0; i < n && S.crew.length < room; i++) { const c = recruit(S); S.crew.push(c); joined.push(c); }
  return joined;
}

function wound(S, n, ids = platforms(S).filter(q => q.pl.dept === 0).flatMap(q => q.pl.crew)) {
  const fit = S.crew.filter(c => ids.includes(c.id) && !c.hurt), names = [];
  const days = totals(S).heal;
  while (n-- > 0 && fit.length) {
    const c = fit.splice(Math.floor(Math.random() * fit.length), 1)[0];
    c.hurt = days + 1; // endDay takes one off straight away
    names.push(c.name);
  }
  return names;
}

// Settle an operation. share is the part of the reward paid; hurt is how many people a success wounded.
export function finishOp(S, op, won, share = 1, hurtCount = 0) {
  const now = () => ({ Funds: S.funds, Research: S.rp, Crew: S.crew.length, Power: totals(S).power });
  const r = { won, name: op.name, kind: op.kind, day: S.day, before: now(), cash: 0, rp: 0, recruits: [], lost: 0, hurt: [] };
  let text;
  const part = v => Math.ceil(v * share);
  if (won) {
    const extra = has(S, 'radio') ? 1 : 0, gains = [];
    const cash = part(op.kind === 'funds' ? op.reward : op.cash || 0);
    r.cash = cash;
    if (cash) { S.funds += cash; gains.push(`${cash} funds`); }
    if (op.kind === 'rp') { r.rp = part(op.reward); S.rp += r.rp; gains.push(`${part(op.reward)} research`); }
    const want = part(['crew', 'story', 'raid'].includes(op.kind) ? op.reward : 0) + extra
      + (share === 1 && (op.kind === 'funds' || op.kind === 'rp') ? RULES.volunteers : 0);
    if (want) {
      r.recruits = addCrew(S, want).map(c => c.id);
      const got = r.recruits.length;
      r.lost = want - got;
      gains.push(got ? `${got} recruit${got > 1 ? 's' : ''}` : 'recruits, but no bunk was free');
    }
    const hurt = r.hurt = wound(S, hurtCount);
    if (op.kind === 'story') { S.story++; if (S.story === STORY.length) S.won = true; }
    text = `${op.name}: success. You gained ${gains.join(' and ')}.${hurt.length ? ` Wounded: ${hurt.join(', ')}.` : ''}`;
  } else if (op.kind === 'raid') {
    const pl = S.sectors[op.k].plats[op.i];
    const hurt = r.hurt = wound(S, Math.ceil(pl.crew.length / 2), pl.crew);
    pl.out = RULES.raidOut + 1; // endDay takes one off straight away
    text = `${op.name}: the attack got through. The platform is out of action for ${RULES.raidOut} days.${hurt.length ? ` Wounded: ${hurt.join(', ')}.` : ''}`;
  } else {
    const hurt = r.hurt = wound(S, 1 + Math.min(2, Math.floor(S.story / 2)));
    text = `${op.name}: failed.${hurt.length ? ` Wounded: ${hurt.join(', ')}.` : ' Everyone got back unhurt.'}`;
  }
  if (op.kind === 'raid') S.raid = null;
  note(S, text, won);
  const t = totals(S);
  r.income = t.income; r.study = t.out[2]; r.heal = t.heal;
  endDay(S);
  r.after = now();
  r.text = text;
  return r;
}

// Leave a side operation to the dice, for part of the reward.
export function simulate(S, op) {
  if (op.kind === 'story' || S.mission || S.report || raidDue(S)) return null;
  const won = Math.random() < chance(S, op);
  return S.report = finishOp(S, op, won, RULES.simShare, won && Math.random() < RULES.hurtOnWin ? 1 : 0);
}

// Launch an operation as a puzzle. plan maps gaps to bridges the player means to add; no holds their notes.
export function startOp(S, op) {
  if (S.mission || raidDue(S) || !canLaunch(S, op)) return false;
  const p = puzzleOf(op.n, Math.floor(Math.random() * 1e9));
  S.mission = { op, p, vals: p.edges.map(() => 0), no: [], plan: {}, spare: spare(S, op), misses: 0, over: null };
  return true;
}

// Bridges on the board counting both built and planned ones.
export const withPlan = m => m.vals.map((v, e) => v + (m.plan[e] || 0));
export const plannedCount = m => Object.values(m.plan).reduce((a, b) => a + b, 0);

// Step a gap through: one more bridge, two more, "no bridge" note, nothing.
export function plan(S, e) {
  const m = S.mission;
  if (!m || m.over) return false;
  if (m.raid) return planRaid(m, e);
  const all = withPlan(m), now = m.plan[e] || 0;
  if (blocked(m.p, all, e)) return false;
  if (m.no.includes(e)) { m.no = m.no.filter(q => q !== e); return true; }
  const room = Math.min(2 - all[e], ...m.p.edges[e].map(i => m.p.isl[i][2] - count(m.p, all, i)));
  if (room > 0) m.plan[e] = now + 1;
  else { delete m.plan[e]; m.no.push(e); }
  return true;
}

// Build every planned bridge. Right ones stay. Each gap with too many is a mistake, and its planned bridges collapse.
export function build(S) {
  const m = S.mission;
  if (!m || m.over || !plannedCount(m)) return null;
  if (m.raid) return buildRaid(S);
  const bad = [];
  for (const [key, add] of Object.entries(m.plan)) {
    const e = +key;
    if (m.vals[e] + add > m.p.sol[e]) bad.push(e); else m.vals[e] += add;
  }
  m.plan = {};
  m.misses += bad.length;
  if (m.misses > m.spare) { m.bad = bad; return close(S, false); }
  return status(m.p, m.vals).solved ? close(S, true) : { misses: bad.length };
}
export const abandon = S => S.mission && !S.mission.over ? close(S, false) : null;
function close(S, won) {
  const m = S.mission;
  m.plan = {};
  m.order = [];
  m.over = finishOp(S, m.op, won, 1, m.raid ? 0 : m.misses);
  return m.over;
}

// Attacks. S.raid holds the next one: { day, k, i }, aimed at platform i of sector k.
export const raidDue = S => !!S.raid && S.day >= S.raid.day;
export const raidWarning = S => RULES.warn + Math.min(RULES.maxExtraWarn, Math.floor(totals(S).out[1] / RULES.warnPer));
export const raidSeen = S => !!S.raid && S.day >= S.raid.day - raidWarning(S);
export const raidPrize = n => ({ cash: 80 + n * 60, reward: 1 + Math.floor(n / 2) });
export const raidSize = n => Math.round(11 + n * 1.5);
export function raidOp(S) {
  const { k, i } = S.raid, d = S.sectors[k].plats[i].dept;
  return { kind: 'raid', name: `Defend ${d === null ? 'the empty platform' : DEPTS[d].name} at ${SECTORS[k].name}`, k, i,
    diff: Math.round(STORY[Math.min(S.story, 6)].diff * RULES.raidDiff), n: raidSize(S.story), ...raidPrize(S.story) };
}
// Moves you can waste and still win.
export const raidSpare = (S, op) => RULES.raidMoves + RULES.raidSteps.filter(r => totals(S).power >= op.diff * r).length;

function scheduleRaid(S) {
  if (S.raid || S.won || S.sectors.filter(s => s.solved).length < RULES.raidFrom) return;
  const all = platforms(S).filter(q => !q.pl.out), used = all.filter(q => q.pl.crew.length), q = pick(used.length ? used : all);
  const [a, b] = RULES.raidEvery;
  if (q) S.raid = { day: S.day + a + Math.floor(Math.random() * (b - a + 1)), k: q.k, i: q.i };
}

// Steps from one platform to every other along the solution.
function distances(p, from) {
  const far = p.isl.map(() => -1), todo = [from];
  far[from] = 0;
  for (const i of todo) for (const e of links(p).at[i]) if (p.sol[e]) {
    const j = p.edges[e][0] === i ? p.edges[e][1] : p.edges[e][0];
    if (far[j] < 0) { far[j] = far[i] + 1; todo.push(j); }
  }
  return far;
}

export function startRaid(S) {
  if (S.mission || S.report || !raidDue(S)) return false;
  const op = raidOp(S), p = puzzleOf(op.n, Math.floor(Math.random() * 1e9));
  let start = 0, end = 0, route = 0;
  p.isl.forEach((_, i) => distances(p, i).forEach((d, j) => { if (d > route) { route = d; start = i; end = j; } }));
  const foe = route + raidSpare(S, op);
  S.mission = { raid: true, op, p, vals: p.edges.map(() => 0), no: [], plan: {}, order: [], start, end, route, foe, total: foe, misses: 0, over: null };
  return true;
}

// In an attack, bridges can only grow out from the start, and the order they were planned in matters.
function planRaid(m, e) {
  const all = withPlan(m);
  if (m.vals[e] || blocked(m.p, all, e)) return false;
  if (m.no.includes(e)) { m.no = m.no.filter(q => q !== e); return true; }
  const held = reach(m.p, all, m.start), full = m.p.edges[e].some(i => m.p.isl[i][2] <= count(m.p, all, i));
  if (!m.plan[e] && !full && m.p.edges[e].some(i => held.has(i))) { m.plan[e] = 1; m.order.push(e); return true; }
  delete m.plan[e];
  m.no.push(e);
  // Dropping a link can strand the ones planned after it.
  const keep = m.order.filter(q => m.plan[q]);
  m.plan = {}; m.order = [];
  for (const q of keep) if (m.p.edges[q].some(i => reach(m.p, withPlan(m), m.start).has(i))) { m.plan[q] = 1; m.order.push(q); }
  return true;
}

function buildRaid(S) {
  const m = S.mission, { order } = m;
  m.plan = {}; m.order = [];
  for (const e of order) {
    m.foe--;
    if (!m.p.sol[e]) {
      m.misses++;
      m.no.push(e);
      return m.foe > 0 ? { misses: 1 } : close(S, false);
    }
    m.vals[e] = 1;
    if (reach(m.p, m.vals, m.start).has(m.end)) return close(S, true);
    if (m.foe <= 0) return close(S, false);
  }
  return { misses: 0 };
}

// Days until all of Strike is working again, counting wounds and damaged platforms.
export const strikeHeal = S => Math.max(0, ...platforms(S).filter(q => q.pl.dept === 0).flatMap(q => [q.pl.out || 0, ...q.pl.crew.map(id => crewById(S, id).hurt)]));
export const canLaunchAny = S => [storyOp(S), ...S.ops].some(o => o && canLaunch(S, o));
export function restUntilHealed(S) { for (let n = strikeHeal(S); n > 0 && !raidDue(S); n--) endDay(S); }

export function endDay(S) {
  const t = totals(S);
  S.day++;
  S.funds += t.income;
  S.rp += t.out[2];
  for (const c of S.crew) if (c.hurt) c.hurt--;
  for (const q of platforms(S)) if (q.pl.out) q.pl.out--;
  scheduleRaid(S);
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
