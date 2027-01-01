// Campaign rules: crew, departments, operations, research. No DOM.
import { addFog, blocked, count, generate, limit, links, reach, rng, status } from './puzzle.js';
import { CHAPTERS, FOGGED, SIDE } from './story.js';

export const DEPTS = [
  { id: 'strike', name: 'Strike', does: 'Its output is your operation power.' },
  { id: 'intel', name: 'Intel', does: 'Raises your Intel, which is how many bridges you can plan at once. It also finds more side operations and prepares you for attacks.' },
  { id: 'lab', name: 'Lab', does: 'Its output becomes research every day.' },
  { id: 'supply', name: 'Supply', does: 'Earns funds every day.' },
  { id: 'medical', name: 'Medical', does: 'Gets wounded crew back sooner.' },
];
// Numbers shared by the rules and handbook.html.
export const RULES = {
  startFunds: 150, startCrew: 6, settlers: 1, passage: 50,
  link: 0.15, barracks: 8,
  // Points of experience to go from E to D, D to C and so on up to S.
  grow: [0, 8, 16, 28, 45, 70],
  // Story operations in a sector, and side wins needed before each one (by sector). Each is rolled within its spread.
  storyOps: 10, storySpread: 2, sideNeed: [3, 3, 4, 5, 5, 5, 6], sideSpread: 2,
  // Fog jobs: the first sector they appear in, how often, the share of numbers hidden, and what they pay.
  fogFrom: 2, fogChance: 0.35, fogHide: [0.2, 0.4], fogLeast: 3, fogPay: 1.3,
  goodPay: 1.5, // what well-paid jobs pay, once Intel can find them
  baseFunds: 40, fundsPer: 2, healDays: 4,
  healAt: [6, 25, 60], // Medical output that takes 1, 2 and 3 days off healing
  minPower: 0.75, easiest: 0.2, 
  // Undos in an operation, by power compared with its difficulty. Intel is the number of bridges planned at once: baseIntel, which everyone has, plus what the crew add.
  undoAt: [[0.75, 1], [1, 2], [1.5, 3]], baseIntel: 1,
  // The label on an operation: its platforms, plus this much for each hidden number, less Intel and undos. Medium and Hard start at these scores.
  rate: { hidden: 0.5, medium: 10, hard: 13 },
  choices: 80,
  // How talented recruits are overall: each rolls between the lowest and the highest, which both rise from the first sector to the last.
  talentLeast: [0.2, 0.8], talentMost: [0.9, 1.3],
  // Attacks start after this many story wins. The days between them are longer until the second sector is built.
  raidFrom: 4, raidSlow: [6, 8], raidEvery: [3, 5], warn: 1,
  raidDiff: 0.7, raidMoves: 1, raidSteps: [0.75, 1, 1.5], raidOut: 3,
  sideMin: 0.45, sideMax: 0.95,
  // Teams, from the start of the campaign to the end: how many people, and the grade their leader needs. Then the days
  // they are away, and the experience each brings back from a win in the skill they went for.
  teamSize: { side: [2, 4], story: [3, 6] }, teamGrade: [2.3, 6], awayDays: { side: 2, story: 4 }, awaySpread: 1, teamXp: 3,
  veteran: 10, // operations won as part of the team
  // Places that need one person with two skills. Story teams get one more from each of these sectors on, counting from 0.
  // In side teams it is a chance, which grows by this much with every sector.
  bothFrom: [1, 3, 5], bothChance: 0.12,
};
// Rewards and sizes grow with t, the campaign's progress: story wins divided by the ten in each sector, so 0 to 7.
export const storyReward = (t, finale) => ({ reward: finale ? 3 : 1, cash: Math.round((100 + 150 * t) / 10) * 10 * (finale ? 3 : 1) });
// Side operation pay. f is how hard the job is, from sideMin to sideMax.
export const sideReward = (kind, t, f) => kind === 'funds' ? Math.round((110 + 95 * t + 25 * t * t) * (0.6 + f) / 10) * 10
  : kind === 'crew' ? 1 + Math.floor(t / 2) + (f > 0.7 ? 1 : 0)
  : Math.round((14 + 14 * t + 4 * t * t) * (0.6 + f));

export const GRADES = ' EDCBAS';

// diff is how hard the first and last story operations of the sector are.
export const SECTORS = [
  { name: 'Anchor Shoal', n: 7, cost: 0, diff: [12, 27] },
  { name: 'Gannet Reach', n: 10, cost: 5500, diff: [43, 79] },
  { name: 'Long Bank', n: 13, cost: 14000, diff: [119, 183] },
  { name: 'Copper Deep', n: 16, cost: 24000, diff: [235, 287] },
  { name: 'The Narrows', n: 19, cost: 43000, diff: [383, 484] },
  { name: 'Storm Shelf', n: 23, cost: 54000, diff: [592, 668] },
  { name: 'Far Light', n: 28, cost: 73000, diff: [845, 994] },
];
export const plotOf = k => CHAPTERS[k].plot;
export { CHAPTERS };
export { FOGGED, SIDE };

// What Intel platforms' total output has to reach for each point of Intel added. Every point also adds its effects.
const better = { good: 0.15, fog: 0.1 }, betterDoes = 'Better jobs: more well-paid ones, and more with fog';
export const INTEL = [
  { at: 5, fx: { scouts: 1 }, does: 'One more side operation each day' },
  { at: 12, fx: better, does: betterDoes },
  { at: 25, fx: { raidMoves: 1 }, does: 'One more spare move in every attack' },
  { at: 45, fx: { warn: 1 }, does: 'Spot attacks 1 day sooner' },
  { at: 70, fx: { scouts: 1 }, does: 'One more side operation each day' },
  { at: 100, fx: better, does: betterDoes },
  { at: 140, fx: { raidMoves: 1 }, does: 'One more spare move in every attack' },
  { at: 185, fx: { scouts: 1 }, does: 'One more side operation each day' },
  { at: 235, fx: better, does: betterDoes },
  { at: 290, fx: { warn: 1 }, does: 'Spot attacks 1 day sooner' },
];

// Each upgrade adds its fx to the running totals that bonus() reads.
// The research tree has a branch for each department.
const BRANCH = ['More power and more undos', 'More side operations, and better defences', 'Faster learning and stronger links', 'More funds, more people and room for them', 'Fewer wounds and less time away'];
export const BRANCHES = DEPTS.map((d, i) => ({ id: d.id, name: d.name, does: BRANCH[i] }));
// Each branch is bought in the order listed here.
export const TECH = [
  { in: 'strike', id: 'suits', name: 'Night suits', rp: 80, fx: { power: 8 }, does: '+8 operation power' },
  { in: 'strike', id: 'engines', name: 'Quiet engines', rp: 1120, fx: { strike: 0.05 }, does: 'Strike platforms make 5% more' },
  { in: 'strike', id: 'hover', name: 'Armoured hovercraft', rp: 3300, fx: { power: 35 }, does: '+35 operation power' },
  { in: 'strike', id: 'armour', name: 'Ceramic armour', rp: 12800, fx: { strike: 0.08 }, does: 'Strike platforms make 8% more' },
  { in: 'strike', id: 'plans', name: 'Backup plans', rp: 30000, fx: { undos: 2 }, does: 'Two more undos in every operation' },
  { in: 'strike', id: 'flagship', name: 'A flagship of your own', rp: 31000, fx: { power: 120 }, does: '+120 operation power' },
  { in: 'intel', id: 'spotter', name: 'Spotter planes', rp: 160, fx: { scouts: 1 }, does: 'One more side operation to choose from each day' },
  { in: 'intel', id: 'lights', name: 'Searchlights', rp: 1800, fx: { raidMoves: 1 }, does: 'One more spare move in every attack' },
  { in: 'intel', id: 'sonar', name: 'Deep sonar', rp: 4000, fx: { warn: 1 }, does: 'Spot attacks 1 day sooner' },
  { in: 'intel', id: 'decoys', name: 'Decoy boats', rp: 20000, fx: { raidMoves: 1 }, does: 'Another spare move in every attack' },
  { in: 'intel', id: 'tower', name: 'Signal tower', rp: 48000, fx: { intel: 0.2, strike: 0.1 }, does: 'Strike platforms make 10% more, and Intel 20% more' },
  { in: 'lab', id: 'manual', name: 'Drill manual', rp: 600, fx: { train: 0.25 }, does: 'Crew gain experience 25% faster' },
  { in: 'lab', id: 'truss', name: 'Steel trusses', rp: 840, fx: { link: 0.1 }, does: 'Each bridge between matching departments adds 10 points more' },
  { in: 'lab', id: 'press', name: 'Printing press', rp: 2700, fx: { lab: 0.15 }, does: 'Lab platforms make 15% more' },
  { in: 'lab', id: 'academy', name: 'Floating academy', rp: 6800, fx: { train: 0.35 }, does: 'Crew gain experience another 35% faster' },
  { in: 'lab', id: 'exam', name: 'Entrance exam', rp: 8400, fx: { talent: 1 }, does: 'New recruits are one grade better at their best skill' },
  { in: 'lab', id: 'cables', name: 'Suspension cables', rp: 16000, fx: { link: 0.1 }, does: 'Each bridge between matching departments adds another 10 points' },
  { in: 'supply', id: 'bunks', name: 'Double bunks', rp: 260, fx: { barracks: 8 }, does: 'Barracks hold 8 more crew' },
  { in: 'supply', id: 'nets', name: 'Salvage nets', rp: 400, fx: { supply: 0.1 }, does: 'Supply platforms make 10% more' },
  { in: 'supply', id: 'radio', name: 'Pirate radio', rp: 1440, fx: { recruits: 1 }, does: 'One more recruit from every recruiting job' },
  { in: 'supply', id: 'cranes', name: 'Cargo cranes', rp: 4800, fx: { supply: 0.15 }, does: 'Supply platforms make 15% more' },
  { in: 'supply', id: 'hammocks', name: 'Hammock deck', rp: 10400, fx: { barracks: 12 }, does: 'Barracks hold 12 more crew' },
  { in: 'medical', id: 'surgeon', name: 'Field surgeons', rp: 400, fx: { heal: 1 }, does: 'Wounds heal 1 day sooner' },
  { in: 'medical', id: 'water', name: 'Clean water', rp: 2000, fx: { medical: 0.15 }, does: 'Medical platforms make 15% more' },
  { in: 'medical', id: 'medics', name: 'Medics aboard', rp: 9000, fx: { safe: 1 }, does: 'One fewer person is wounded when an operation fails' },
  { in: 'medical', id: 'ship', name: 'Hospital ship', rp: 25000, fx: { home: 1 }, does: 'Teams on story operations are home a day sooner' },
];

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
  const t = tier(S), along = ([a, b]) => a + (b - a) * Math.min(1, t / SECTORS.length), least = along(RULES.talentLeast);
  const talent = least + Math.random() * (along(RULES.talentMost) - least), star = Math.floor(Math.random() * 5);
  const apt = DEPTS.map((_, d) => clamp(Math.round(0.6 + talent * (Math.random() * (2.2 + t * 0.35) + (d === star ? 1.4 : 0))), 1, 6));
  if (bonus(S, 'talent')) { const top = apt.indexOf(Math.max(...apt)); apt[top] = Math.min(6, apt[top] + bonus(S, 'talent')); }
  return { id: S.nextId++, name: newName(S.crew.map(c => c.name)), apt, hurt: 0, xp: [0, 0, 0, 0, 0], rec: { won: 0, lost: 0, hurt: 0 } };
}
export const veteran = c => (c.rec?.won || 0) >= RULES.veteran;

const around = (n, spread) => Math.max(1, n - spread + Math.floor(Math.random() * (2 * spread + 1)));

// Choose a sector's story operations: { ops: places in the chapter, need: side wins before each }.
// done holds the ones already won, which stay as they are.
export function rollChapter(k, done = []) {
  const last = CHAPTERS[k].ops.length - 1, size = Math.max(done.length + 1, around(RULES.storyOps, RULES.storySpread));
  const rest = CHAPTERS[k].ops.map((_, i) => i).filter(i => i < last && !done.includes(i));
  while (rest.length > size - 1 - done.length) rest.splice(Math.floor(Math.random() * rest.length), 1);
  const ops = [...done, ...rest, last];
  return { ops, need: ops.map(() => around(RULES.sideNeed[k], RULES.sideSpread)) };
}

export function newGame(seed = Math.floor(Math.random() * 1e9)) {
  const S = { v: 2, seed, day: 1, funds: RULES.startFunds, rp: 0, story: 0, side: 0, chapters: SECTORS.map((_, k) => rollChapter(k)), recent: [], won: false, sectors: [], crew: [], tech: [], ops: [], mission: null, report: null, raid: null, log: [], nextId: 1 };
  for (let i = 0; i < RULES.startCrew; i++) S.crew.push(recruit(S));
  // One C, in Strike, and everyone else D or E. Two of the Ds can always do the first recruiting job.
  for (const c of S.crew) c.apt = c.apt.map(g => Math.min(g, 2));
  S.crew[0].apt[0] = 3; S.crew[1].apt[0] = 2; S.crew[2].apt[4] = 2;
  openSector(S);
  rollOps(S);
  const first = S.ops[1];
  first.team = [[[4, 2]], [[0, 2]]]; first.diff = Math.round(now(S).diff * RULES.easiest);
  return S;
}

// Grid shape for a puzzle with n platforms, never wider than a phone can show.
export const gridFor = n => {
  const w = Math.min(10, Math.ceil(Math.sqrt(n * 3.8) * 0.93));
  return [w, Math.ceil(n * 3.8 / w)];
};
export const puzzleOf = (n, seed, fog = 0) => {
  if (!fog) return generate(...gridFor(n), n, seed, RULES.choices);
  // Some boards need nearly every number, so deal again until there is real fog.
  let best = null;
  for (let t = 0; t < 4 && !(best?.fog.length >= RULES.fogLeast); t++) {
    const p = addFog(puzzleOf(n, seed + t * 104729), hiddenIn(n, fog), seed);
    if (!best || p.fog.length > best.fog.length) best = p;
  }
  return best;
};

// A save as text that can be copied to another browser or icon, and back. readSave returns null for anything else.
export const saveCode = S => {
  let raw = '';
  for (const b of new TextEncoder().encode(JSON.stringify(S))) raw += String.fromCharCode(b);
  return `BB2:${btoa(raw)}`;
};
export function readSave(code) {
  try {
    const raw = atob(code.replace(/\s+/g, '').replace(/^BB2:/, ''));
    const S = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
    // Text from a save is drawn as HTML, and the game's own never has these characters.
    const clean = v => typeof v === 'string' ? !/[<>"&]/.test(v) : !v || typeof v !== 'object' || Object.entries(v).every(q => q.every(clean));
    if (S.v !== 2 || !S.sectors.length || !S.crew.length || !S.ops || !clean(S)) return null;
    migrate(S); totals(S); steps(S);
    return S;
  } catch { return null; }
}

// Campaigns begun when every sector had the same ten operations: keep what is won, and roll the rest.
export function migrate(S) {
  // An operation launched before undos and plans were limited.
  const m = S.mission;
  if (m && !m.raid && m.undos === undefined) { m.undos = undos(S, m.op); m.cap = planLimit(S); }
  S.side = Math.ceil(S.side || 0); // half wins, from when operations could be simulated
  for (const c of S.crew) if (c.hurt) rest(S, c); // wounded crew used to keep their beds
  // Experience used to be one number for whatever job they had, and changing jobs used to be free.
  const posts = new Map(platforms(S).flatMap(q => q.pl.crew.map(id => [id, q.pl.dept])));
  for (const c of S.crew) if (!Array.isArray(c.xp)) {
    const d = posts.get(c.id) ?? c.post?.[2] ?? c.apt.indexOf(Math.max(...c.apt));
    c.xp = c.apt.map((_, i) => i === d ? c.xp || 0 : 0);
    if (posts.has(c.id)) c.job = d;
  }
  // That could leave someone with more than their next grade takes.
  for (const c of S.crew) c.xp.forEach((n, d) => { if (c.apt[d] < 6 && n >= RULES.grow[c.apt[d]]) { c.apt[d]++; c.xp[d] = 0; } });
  // Records used not to be kept. The saved reports cover the latest part of them.
  for (const c of S.crew) if (!c.rec) {
    const all = S.log.map(l => l.report).filter(Boolean), went = all.filter(r => r.team?.includes(c.name));
    c.rec = { won: went.filter(r => r.won).length, lost: went.filter(r => !r.won).length, hurt: all.filter(r => r.hurt?.includes(c.name)).length };
  }
  if (!S.chapters) rollChapters(S);
  // Operations used to need no team.
  if (S.ops.some(o => !o.team)) { for (const o of S.ops) o.team ||= rollTeam(o.kind, tier(S)); ease(S); }
  return S;
}
function rollChapters(S) {
  const old = [0, 1, 2, 3, 5, 6, 7, 9, 10, 11], k = Math.floor(S.story / 10), won = S.story % 10;
  S.chapters = SECTORS.map((_, q) => q < k ? { ops: old, need: old.map(() => RULES.sideNeed[q]) } : rollChapter(q, q === k ? old.slice(0, won) : []));
  if (S.chapters[k]) S.chapters[k].need[won] = RULES.sideNeed[k];
}

export function canOpen(S) {
  const k = S.sectors.length, c = SECTORS[k];
  if (!c) return { ok: false, why: 'Every sector is built.' };
  if (k && !S.sectors[k - 1].solved) return { ok: false, why: `Finish ${SECTORS[k - 1].name} first.` };
  if (S.story < before(S, k)) return { ok: false, why: `Win all ${S.chapters[k - 1].ops.length} story operations at ${SECTORS[k - 1].name} to open these waters.` };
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
  // People follow a new base out to sea. The first one starts with a crew already.
  if (st.solved && !s.solved) { s.solved = true; if (k) st.settlers = addCrew(S, RULES.settlers * (k + 1)).length; }
  return st;
}

export const has = (S, id) => S.tech.includes(id);
export const branch = id => TECH.filter(t => t.in === id);
// The upgrade that has to come before this one.
export const after = t => { const row = branch(t.in); return row[row.indexOf(t) - 1]; };
export const open = (S, t) => !has(S, t.id) && (!after(t) || has(S, after(t).id));
export const bonus = (S, key) => TECH.reduce((n, t) => t.fx[key] && has(S, t.id) ? n + t.fx[key] : n, 0);
// Story operations in the sectors before k, and the one the campaign has reached: { k, i, of }.
export const before = (S, k) => S.chapters.slice(0, k).reduce((n, c) => n + c.ops.length, 0);
export function stage(S) {
  let k = 0, i = S.story;
  while (k < SECTORS.length && i >= S.chapters[k].ops.length) i -= S.chapters[k++].ops.length;
  return { k, i, of: S.chapters[k]?.ops.length };
}
export const tier = S => { const { k, i, of } = stage(S); return of ? k + i / of : k; };
export const crewById = (S, id) => S.crew.find(c => c.id === id);
export const platforms = S => S.sectors.flatMap((s, k) => s.solved ? s.plats.map((pl, i) => ({ k, i, s, pl, cap: s.p.isl[i][2] })) : []);
export const beds = S => platforms(S).reduce((a, q) => a + q.cap, 0);
export const barracks = S => RULES.barracks + bonus(S, 'barracks');
// Neither wounded nor away on an operation.
export const ready = c => !c.hurt && !c.out;
// Someone who changes department makes nothing until they have spent a day there. A first job needs no settling in.
export const settling = (c, d) => c.job !== undefined && c.job !== d;
// Crew without a post who are ready for one.
export const idle = S => {
  const busy = new Set(platforms(S).flatMap(q => q.pl.crew));
  return S.crew.filter(c => !busy.has(c.id) && ready(c));
};
// Wounded crew and teams give up their beds, and remember the platform they left in post.
export const away = (S, k, i) => S.crew.filter(c => !ready(c) && c.post && c.post[0] === k && c.post[1] === i && S.sectors[k].plats[i].dept === c.post[2]);
function rest(S, c) {
  const q = platforms(S).find(w => w.pl.crew.includes(c.id));
  if (!q) return;
  c.post = [q.k, q.i, q.pl.dept];
  unassign(S, c.id);
}
// They go back to it if it does the same job and still has a free bed. Wounds start to heal once a team is home.
function comeBack(S) {
  for (const c of S.crew) if (!ready(c)) {
    if (c.out) c.out--; else c.hurt--;
    if (!ready(c) || !c.post) continue;
    const [k, i, d] = c.post;
    delete c.post;
    if (S.sectors[k]?.plats[i]?.dept === d) assign(S, k, i, c.id);
  }
}

// Bridges that lead to a platform of the same department. Double bridges count twice.
export function matching(s, i, d = s.plats[i].dept) {
  return d === null ? 0 : s.p.edges.reduce((n, [a, b], e) => {
    const j = a === i ? b : b === i ? a : -1;
    return j >= 0 && s.plats[j].dept === d ? n + s.vals[e] : n;
  }, 0);
}
export const linkRate = S => RULES.link + bonus(S, 'link');
// What a platform's output is multiplied by as department d: its bridges, then upgrades.
const boost = (S, s, i, d) => (1 + linkRate(S) * matching(s, i, d)) * (1 + bonus(S, DEPTS[d].id));

export function output(S, s, i) {
  const pl = s.plats[i];
  if (pl.dept === null || pl.out) return 0;
  const raw = pl.crew.reduce((n, id) => { const c = crewById(S, id); return n + (c && ready(c) && !settling(c, pl.dept) ? c.apt[pl.dept] : 0); }, 0);
  return raw * boost(S, s, i, pl.dept);
}

// What an amount of output is worth in each department, and the words for it.
export const MAKES = [
  { per: 1, unit: 'power' }, { per: 1, unit: 'intel' }, { per: 1, unit: 'research', daily: true },
  { per: RULES.fundsPer, unit: 'funds', daily: true }, { per: 1, unit: 'healing' },
];
export const worth = (d, out) => Math.round(out * MAKES[d].per);
// The Intel that crew add, with its part of the way to the next point, such as 2.3.
export function intelAt(out) {
  const n = intelLevel(out), from = n ? INTEL[n - 1].at : 0;
  return n === INTEL.length ? n : n + (out - from) / (INTEL[n].at - from);
}
// What a platform is worth if it makes out in department d. For Intel that is its share of what the whole crew add.
export function platWorth(S, s, i, d, out) {
  if (d !== 1) return worth(d, out);
  const all = totals(S).out[1] - (s.plats[i].dept === 1 ? output(S, s, i) : 0) + out;
  return out > 0 ? Math.floor(intelAt(all) * out / all * 10 + 1e-6) / 10 : 0;
}

// What a platform would make with every bed full and everyone settled in, as department d.
// Empty beds are filled with their own wounded and absent crew, then the best idle crew, then with people of average skill.
export function whenFull(S, s, i, d = s.plats[i].dept) {
  const beds = s.p.isl[i][2], k = S.sectors.indexOf(s);
  const here = [...s.plats[i].crew.map(id => crewById(S, id)), ...away(S, k, i)].slice(0, beds).map(c => c.apt[d]);
  const spare = idle(S).map(c => c.apt[d]).sort((a, b) => b - a), mean = S.crew.reduce((n, c) => n + c.apt[d], 0) / S.crew.length;
  while (here.length < beds) here.push(spare.length ? spare.shift() : mean);
  return here.reduce((a, b) => a + b, 0) * boost(S, s, i, d);
}

const powerOf = (S, t) => t[0] + bonus(S, 'power');
// How many Intel levels an output reaches, and what they add up to for one effect.
export const intelLevel = out => INTEL.filter(l => out >= l.at).length;
const intelOf = (out, key) => INTEL.reduce((n, l) => out >= l.at ? n + (l.fx[key] || 0) : n, 0);
export const intel = (S, key) => intelOf(totals(S).out[1], key);

// The same for the whole base: every platform with a department full, repaired and healthy.
// Each idle person fills only one bed.
export function baseWhenFull(S) {
  const pool = idle(S), out = [0, 0, 0, 0, 0];
  for (const { s, k, i, pl, cap } of platforms(S)) {
    const d = pl.dept;
    if (d === null) continue;
    const here = [...pl.crew.map(id => crewById(S, id)), ...away(S, k, i)].slice(0, cap);
    let sum = here.reduce((n, c) => n + c.apt[d], 0);
    for (let n = here.length; n < cap; n++) {
      pool.sort((a, b) => b.apt[d] - a.apt[d]);
      sum += pool.length ? pool.shift().apt[d] : S.crew.reduce((a, c) => a + c.apt[d], 0) / S.crew.length;
    }
    out[d] += sum * boost(S, s, i, d);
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
    scouts: intelOf(t[1], 'scouts') + bonus(S, 'scouts'),
    heal: clamp(RULES.healDays - RULES.healAt.filter(n => t[4] >= n).length - bonus(S, 'heal'), 1, RULES.healDays),
  };
}

export function unassign(S, id) {
  for (const q of platforms(S)) q.pl.crew = q.pl.crew.filter(c => c !== id);
}
export function assign(S, k, i, id) {
  const s = S.sectors[k], pl = s.plats[i];
  if (!ready(crewById(S, id)) || pl.dept === null || pl.crew.length >= s.p.isl[i][2]) return false;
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
  const done = { moved: [], swapped: [], stuck: [], resting: [] };
  if (d !== null) done.resting = ids.filter(id => !ready(crewById(S, id)));
  const movers = ids.map(id => crewById(S, id)).filter(c => c && ready(c) && (d === null ? postOf(S, c.id) : postOf(S, c.id)?.pl.dept !== d));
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

// Crew without a post who could fill an empty bed right now, without moving anyone else.
// Beds nobody has a claim to. Anyone away or wounded who would come back to a platform has one there.
const unclaimed = (S, q) => q.pl.dept === null || q.pl.out ? 0 : Math.max(0, q.cap - q.pl.crew.length - away(S, q.k, q.i).length);
export const openBeds = S => platforms(S).filter(q => unclaimed(S, q));
export const freeBeds = S => openBeds(S).reduce((n, q) => n + unclaimed(S, q), 0);
export const postable = S => Math.min(idle(S).length, freeBeds(S));
export function postIdle(S) {
  for (const c of idle(S)) {
    const q = openBeds(S).sort((a, b) => c.apt[b.pl.dept] - c.apt[a.pl.dept])[0];
    if (q) q.pl.crew.push(c.id);
  }
}

// The three steps that lead from the newest sector to the next one.
export function steps(S) {
  const k = S.sectors.length - 1, next = SECTORS[k + 1], of = S.chapters[k].ops.length, won = clamp(S.story - before(S, k), 0, of);
  const list = [
    { text: `Solve the ${SECTORS[k].name} puzzle`, done: S.sectors[k].solved },
    { text: `Win ${of} story operations (${won} so far)`, done: won === of },
  ];
  if (next) list.push({ text: `Open ${next.name} for ${next.cost} funds (you have ${S.funds})`, done: false });
  return list;
}

// Empty every platform, then place everyone where they are most useful. Only for the tests: the game leaves this to the player.
export function autoStaff(S) {
  const all = platforms(S).filter(q => q.pl.dept !== null), spots = all.filter(q => !q.pl.out);
  all.forEach(q => { q.pl.crew = []; });
  const pairs = [];
  for (const q of spots) {
    const mult = 1 + linkRate(S) * matching(q.s, q.i);
    for (const c of S.crew) if (ready(c)) pairs.push([fit(c, q.pl.dept) + mult * 0.5, c.id, q]);
  }
  pairs.sort((a, b) => b[0] - a[0]);
  const placed = new Set();
  for (const [, id, q] of pairs) if (!placed.has(id) && q.pl.crew.length < q.cap) { q.pl.crew.push(id); placed.add(id); }
}

// Puzzle sizes: bigger as the campaign goes on, and for harder operations.
export const sideSize = (t, f) => Math.round(8 + t * 1.7 + f * 6);
export const storySize = (t, finale) => Math.round(14 + t * 1.8 + (finale ? 2 : 0));

// The story operation the campaign has reached, or the last one once it is won.
function now(S) {
  let { k, i, of } = stage(S);
  if (!of) { k--; of = S.chapters[k].ops.length; i = of - 1; }
  const [name, text] = CHAPTERS[k].ops[S.chapters[k].ops[i]], [a, b] = SECTORS[k].diff;
  return { name, text, k, i, of, finale: i === of - 1, diff: Math.round(a + (b - a) * i / (of - 1)) };
}
export function rollOps(S) {
  const base = now(S).diff, kinds = Object.keys(SIDE), n = tier(S);
  const good = intel(S, 'good'), fogs = S.sectors.length >= RULES.fogFrom ? RULES.fogChance + intel(S, 'fog') : 0;
  for (let k = totals(S).scouts; k > 0; k--) kinds.push(pick(['funds', 'crew', 'rp']));
  const used = S.recent; // the last few days' jobs don't come straight back
  S.ops = kinds.map(kind => {
    const f = RULES.sideMin + Math.random() * (RULES.sideMax - RULES.sideMin);
    const fog = Math.random() < fogs, names = (fog ? FOGGED : SIDE)[kind], fresh = names.filter(q => !used.includes(q));
    const name = pick(fresh.length ? fresh : names);
    used.push(name);
    const rich = Math.random() < good, [lo, hi] = RULES.fogHide;
    const pay = (fog ? RULES.fogPay : 1) * (rich ? RULES.goodPay : 1), reward = sideReward(kind, n, f);
    return { kind, name, good: rich, diff: Math.round(base * f), reward: kind === 'crew' ? reward + fog + rich : Math.round(reward * pay), n: sideSize(n, f), team: rollTeam(kind, n, f), shift: rollShift(), fog: fog ? lo + (hi - lo) * Math.random() : 0 };
  });
  S.recent = used.slice(-24);
  ease(S);
}
// Never leave a working base with nothing it can launch: ease the recruiting job if need be.
function ease(S) {
  const power = totals(S).power, op = S.ops[1], free = S.crew.filter(ready);
  if (!power || !op || !free.length || canLaunchAny(S)) return;
  if (!strong(S, op)) op.diff = Math.max(Math.round(now(S).diff * RULES.easiest), Math.min(op.diff, Math.floor(power / RULES.minPower)));
  if (!pickTeam(S, op)) { const c = pick(free), g = Math.max(...c.apt); op.team = [[[c.apt.indexOf(g), g]]]; }
}

// Teams. Each place on one is a list of [department, grade] that the same person has to have.
const LEADS = { funds: 3, crew: 4, rp: 2 }; // the skill each kind of side operation is led by
export function rollTeam(kind, t, f = 0.7, rand = Math.random) {
  const story = kind === 'story', along = ([a, b]) => a + (b - a) * Math.min(1, t / SECTORS.length);
  const any = () => Math.floor(rand() * DEPTS.length), least = 2;
  const top = clamp(Math.round(along(RULES.teamGrade) + (f - 0.7) * 2), least, 6);
  const both = story ? RULES.bothFrom.filter(k => t >= k).length : +(t >= RULES.bothFrom[0] && rand() < RULES.bothChance * t);
  return Array.from({ length: Math.round(along(RULES.teamSize[story ? 'story' : 'side'])) }, (_, n) => {
    // The leader, then someone from Strike, then anyone.
    const d = n === 1 ? 0 : (!n && LEADS[kind]) || any(), g = n ? Math.max(least, top - Math.floor(rand() * 2)) : top;
    return n < both ? [[d, g], [(d + 1 + Math.floor(rand() * 4)) % 5, Math.max(least, g - 1)]] : [[d, g]];
  });
}
// Days more or less than usual that the team is away.
const rollShift = (rand = Math.random) => Math.floor(rand() * (RULES.awaySpread * 2 + 1)) - RULES.awaySpread;
const storyShift = (S, k, i) => rollShift(rng(S.seed + k * 971 + i * 5039 + 2));
// Story teams are settled when the campaign begins, so they can be planned for.
const storyTeam = (S, k, i) => rollTeam('story', k + i / S.chapters[k].ops.length, i === S.chapters[k].ops.length - 1 ? 0.95 : 0.7, rng(S.seed + k * 613 + i * 7193 + 1));
export const laterOps = S => {
  const { k, i, of } = stage(S);
  return Array.from({ length: Math.max(0, (of || 0) - i - 1) }, (_, n) => ({ name: CHAPTERS[k].ops[S.chapters[k].ops[i + 1 + n]][0], team: storyTeam(S, k, i + 1 + n), kind: 'story', shift: storyShift(S, k, i + 1 + n) }));
};
export const meets = (c, place) => place.every(([d, g]) => c.apt[d] >= g);
export const awayFor = (S, op) => RULES.awayDays[op.kind === 'story' ? 'story' : 'side'] + (op.shift || 0) - (op.kind === 'story' ? bonus(S, 'home') : 0);
// A team for the operation from the crew who are ready, best suited first, or null if there isn't one.
export function pickTeam(S, op) {
  const team = op.team || [], free = S.crew.filter(ready), who = new Map();
  const seat = (n, seen) => {
    for (const c of free) if (meets(c, team[n]) && !seen.has(c.id)) {
      seen.add(c.id);
      if (!who.has(c.id) || seat(who.get(c.id), seen)) { who.set(c.id, n); return true; }
    }
    return false;
  };
  if (!team.every((_, n) => seat(n, new Set()))) return null;
  const ids = [];
  who.forEach((n, id) => { ids[n] = id; });
  return ids;
}
const fits = (S, op, ids) => { const team = op.team || []; return ids.length === team.length && new Set(ids).size === ids.length && ids.every((id, n) => { const c = crewById(S, id); return c && ready(c) && meets(c, team[n]); }); };
// What the base would make with these people away.
export function without(S, ids) {
  const gone = S.crew.filter(c => ids.includes(c.id) && !c.out);
  gone.forEach(c => { c.out = 1; });
  const t = totals(S);
  gone.forEach(c => { delete c.out; });
  return { power: t.power, intel: intelFrom(t.out[1]), study: t.out[2], income: t.income, healing: t.out[4] };
}

// The next story operation, once its sector is built. locked is how many side wins it still needs.
export const storyNeed = S => { const { k, i } = now(S); return S.chapters[k].need[i]; };
export function storyOp(S) {
  const o = now(S);
  if (!stage(S).of || !S.sectors[o.k]?.solved) return null;
  return { kind: 'story', ...o, team: storyTeam(S, o.k, o.i), shift: storyShift(S, o.k, o.i), ...storyReward(tier(S), o.finale), n: storySize(tier(S), o.finale), locked: Math.max(0, storyNeed(S) - S.side) };
}

// Unlocked, and the base has the power for it. Launching also takes a team.
export const strong = (S, op) => !op.locked && totals(S).power >= op.diff * RULES.minPower;
export const canLaunch = (S, op) => strong(S, op) && !!pickTeam(S, op);
// Planned bridges the player may take back during an operation, and how many they can have planned at once.
export const undos = (S, op) => RULES.undoAt.reduce((n, [r, v]) => totals(S).power >= op.diff * r ? v : n, RULES.undoAt[0][1]) + bonus(S, 'undos');
export const intelFrom = out => RULES.baseIntel + intelLevel(out);
export const planLimit = S => intelFrom(totals(S).out[1]);
// How many numbers fog aims to hide.
const hiddenIn = (n, fog) => fog ? Math.max(RULES.fogLeast, Math.round(n * fog)) : 0;
// How hard the puzzle should be with the help the base gives now: 0 easy, 1 medium, 2 hard.
export function hardness(S, op) {
  const { hidden, medium, hard } = RULES.rate, score = op.n + hiddenIn(op.n, op.fog) * hidden - planLimit(S) - undos(S, op);
  return score >= hard ? 2 : score >= medium ? 1 : 0;
}

// report is what an operation's own report showed, so it can be opened again later.
function note(S, text, good, report) { S.log.unshift({ day: S.day, text, good, ...report && { report } }); S.log.length = Math.min(S.log.length, 30); }

function addCrew(S, n) {
  const joined = [];
  const room = beds(S) + barracks(S);
  for (let i = 0; i < n && S.crew.length < room; i++) { const c = recruit(S); S.crew.push(c); joined.push(c); }
  return joined;
}

// Recruits there was no room for wait a day in S.extra = { crew, pay }. Each can take someone's place,
// or pay for passage, which they also do if nothing is decided.
export const extras = S => S.extra?.crew || [];
export const spare = S => beds(S) + barracks(S) - S.crew.length;
const settled = (S, id) => { S.extra.crew = S.extra.crew.filter(c => c.id !== id); if (!S.extra.crew.length) delete S.extra; };
export function takePassage(S, id) {
  const c = extras(S).find(q => q.id === id);
  if (!c) return 0;
  const { pay } = S.extra;
  S.funds += pay;
  settled(S, id);
  note(S, `${c.name} paid ${pay} funds for passage.`, true);
  return pay;
}
// gone is who leaves for good. Nobody has to if room has turned up since.
export function takeOn(S, id, gone = null) {
  const c = extras(S).find(q => q.id === id), old = gone === null ? null : crewById(S, gone);
  if (!c || (S.mission && !S.mission.over) || (old ? !ready(old) : gone !== null || spare(S) < 1)) return false;
  if (old) { unassign(S, gone); S.crew = S.crew.filter(q => q.id !== gone); }
  S.crew.push(c);
  settled(S, id);
  note(S, `${c.name} joined${old ? `, and ${old.name} left the base` : ''}.`, true);
  return true;
}
const sendOff = S => { for (const c of extras(S)) takePassage(S, c.id); };

function wound(S, n, ids = platforms(S).filter(q => q.pl.dept === 0).flatMap(q => q.pl.crew)) {
  const fit = S.crew.filter(c => ids.includes(c.id) && !c.hurt), names = [];
  const days = totals(S).heal;
  while (n-- > 0 && fit.length) {
    const c = fit.splice(Math.floor(Math.random() * fit.length), 1)[0];
    c.hurt = days + !c.out; // endDay takes one off straight away, but not while they are away
    c.rec.hurt++;
    rest(S, c);
    names.push(c.name);
  }
  return names;
}

// Everyone at work gains experience from a win, in the job they are doing, and the team in the skills they went for.
// Enough of it raises their grade.
function train(S, op, team) {
  const up = [], learn = (c, d, n) => {
    if (c.apt[d] >= 6) return;
    c.xp[d] += n * (1 + bonus(S, 'train'));
    if (c.xp[d] >= RULES.grow[c.apt[d]]) { c.xp[d] = 0; c.apt[d]++; up.push({ name: c.name, dept: d, grade: c.apt[d] }); }
  };
  team.forEach((id, n) => op.team[n].forEach(([d]) => learn(crewById(S, id), d, RULES.teamXp)));
  for (const q of platforms(S)) if (q.pl.dept !== null && !q.pl.out) for (const id of q.pl.crew) {
    const c = crewById(S, id);
    if (ready(c) && !settling(c, q.pl.dept)) learn(c, q.pl.dept, 1);
  }
  return up;
}

// Settle an operation. team is who went, one for each place in op.team.
export const passage = t => Math.round(RULES.passage * (1 + t) / 10) * 10;
export function finishOp(S, op, won, team = []) {
  sendOff(S);
  const count = () => ({ Power: totals(S).power, Intel: planLimit(S), Research: S.rp, Funds: S.funds, Crew: S.crew.length });
  const r = { won, name: op.name, kind: op.kind, finale: !!op.finale, day: S.day, before: count(), cash: 0, rp: 0, recruits: [], lost: 0, hurt: [], up: [] };
  let extra = null;
  for (const id of team) { const c = crewById(S, id); rest(S, c); c.out = awayFor(S, op) + 1; } // endDay takes one off straight away
  const went = team.map(id => crewById(S, id)), old = went.filter(veteran);
  for (const c of went) c.rec[won ? 'won' : 'lost']++;
  r.vets = went.filter(c => veteran(c) && !old.includes(c)).map(c => c.name);
  r.team = went.map(c => c.name); r.away = awayFor(S, op);
  // What a win pays.
  const cash = op.kind === 'funds' ? op.reward : op.cash || 0, rp = op.kind === 'rp' ? op.reward : 0;
  const want = ['crew', 'story'].includes(op.kind) ? op.reward + (op.kind === 'crew' ? bonus(S, 'recruits') : 0) : 0;
  if (!won) r.missed = { cash, rp, crew: want };
  let text;
  if (won) {
    const gains = [];
    r.rp = rp; S.rp += rp;
    const joined = addCrew(S, want);
    r.recruits = joined.map(c => c.id);
    r.joined = joined.map(c => ({ name: c.name, apt: [...c.apt] })); // as they were on the day
    r.lost = want - r.recruits.length;
    if (r.lost) {
      const from = S.crew.length, pay = passage(tier(S));
      for (let i = 0; i < r.lost; i++) S.crew.push(recruit(S)); // in the crew for a moment, so that names stay unique
      extra = { crew: S.crew.splice(from), pay };
    }
    r.cash = cash; S.funds += cash;
    const got = r.recruits.length;
    if (r.cash) gains.push(`${r.cash} funds`);
    if (r.rp) gains.push(`${r.rp} research`);
    if (got) gains.push(`${got} recruit${got > 1 ? 's' : ''}`);
    if (r.lost) gains.push(`${r.lost} recruit${r.lost > 1 ? 's' : ''} you had no room for`);
    r.up = train(S, op, team);
    if (op.kind === 'story') { S.story++; S.side = 0; if (!stage(S).of) S.won = true; }
    else if (op.kind !== 'raid') S.side++;
    text = `${op.name}: success. You gained ${gains.join(' and ')}.`;
  } else if (op.kind === 'raid') {
    const pl = S.sectors[op.k].plats[op.i];
    const hurt = r.hurt = wound(S, Math.ceil(pl.crew.length / 2), pl.crew);
    pl.out = RULES.raidOut + 1; // endDay takes one off straight away
    text = `${op.name}: the attack got through. The platform is out of action for ${RULES.raidOut} days.${hurt.length ? ` Wounded: ${hurt.join(', ')}.` : ''}`;
  } else {
    // Veterans get away unhurt, unless there is nobody else to look after.
    const green = went.filter(c => !veteran(c)).map(c => c.id);
    const hurt = r.hurt = wound(S, 1 + Math.min(2, Math.floor(tier(S) / 2)) - bonus(S, 'safe'), green.length ? green : team.length ? team : undefined);
    text = `${op.name}: failed.${hurt.length ? ` Wounded: ${hurt.join(', ')}.` : ' Everyone got back unhurt.'}`;
  }
  if (op.kind === 'raid') S.raid = null;
  note(S, text, won, r);
  const t = totals(S);
  r.income = t.income; r.study = t.out[2]; r.heal = t.heal;
  endDay(S);
  if (extra) S.extra = extra;
  r.after = count();
  r.text = text;
  return r;
}


// Launch an operation as a puzzle, with a team of one person for each place. plan maps gaps to bridges the player means to add; no holds their notes.
export function startOp(S, op, team = []) {
  if (S.mission || raidDue(S) || !strong(S, op) || !fits(S, op, team)) return false;
  const p = puzzleOf(op.n, Math.floor(Math.random() * 1e9), op.fog);
  S.mission = { op, team, p, vals: p.edges.map(() => 0), no: [], plan: {}, undos: undos(S, op), cap: planLimit(S), hot: null, why: '', over: null };
  return true;
}

// Bridges on the board counting both built and planned ones.
export const withPlan = m => m.vals.map((v, e) => v + (m.plan[e] || 0));
export const plannedCount = m => Object.values(m.plan).reduce((a, b) => a + b, 0);

// How many more bridges fit in a gap, going by the numbers the player can see.
export const room = (p, all, e) => blocked(p, all, e) ? 0 : Math.min(2 - all[e], ...p.edges[e].map(i => limit(p, i) - count(p, all, i)));

// Set the plan for one gap. Taking planned bridges away costs an undo, but the gap being worked on (m.hot)
// can change freely as long as it ends up with as many as it had when the player came to it.
// full marks a cross that is only there because the plan was full, which goes when the plan is built.
function put(m, e, n, no, full = false) {
  const hot = m.hot?.e === e ? m.hot : { e, had: m.plan[e] || 0, paid: false }, paid = n < hot.had;
  const left = m.undos - paid + hot.paid;
  if (left < 0) return false;
  m.undos = left;
  m.hot = { ...hot, paid };
  if (n) m.plan[e] = n; else delete m.plan[e];
  m.no = m.no.filter(q => q !== e);
  if (no) m.no.push(e);
  m.full = (m.full || []).filter(q => q !== e);
  if (no && full) m.full.push(e);
  return true;
}

// Step a gap through: one more bridge, two more, "no bridge" note, nothing. A gap that already has a built bridge skips the note.
// m.why says what got in the way: 'full' for a full plan, 'undos' for none left.
export function plan(S, e) {
  const m = S.mission;
  if (!m || m.over) return false;
  if (m.raid) return planRaid(m, e);
  const all = withPlan(m), now = m.plan[e] || 0;
  m.why = '';
  if (blocked(m.p, all, e)) return false;
  if (m.no.includes(e)) return put(m, e, 0, false);
  if (room(m.p, all, e) > 0) {
    if (plannedCount(m) < m.cap) return put(m, e, now + 1, false);
    m.why = 'full';
    // Someone coming back for a second bridge shouldn't lose the first. Another tap takes it away.
    if (now && m.hot?.e !== e) { m.hot = { e, had: now, paid: false }; return false; }
  }
  if (!now && (!m.why || m.vals[e])) return false; // nothing fits here and there is nothing to take away
  if (put(m, e, 0, !m.vals[e], m.why === 'full' && !now)) return true;
  m.why = 'undos';
  return m.hot?.e === e && now > m.hot.had && put(m, e, m.hot.had, false);
}

// The Undo button: put a gap back to how it was before a step.
export const planStep = (m, e) => ({ e, n: m.plan[e] || 0, no: m.no.includes(e), full: !!m.full?.includes(e) });
export function takeBack(S, { e, n, no, full }) {
  const m = S.mission;
  m.why = put(m, e, n, no, full) ? '' : 'undos';
  return !m.why;
}

// Build every planned bridge. A gap with too many fails the operation.
export function build(S) {
  const m = S.mission;
  if (!m || m.over || !plannedCount(m)) return null;
  if (m.raid) return buildRaid(S);
  const bad = [];
  for (const [key, add] of Object.entries(m.plan)) {
    const e = +key;
    if (m.vals[e] + add > m.p.sol[e]) bad.push(e); else m.vals[e] += add;
  }
  m.plan = {}; m.hot = null; m.why = '';
  m.no = m.no.filter(e => !m.full?.includes(e)); m.full = [];
  if (bad.length) { m.bad = bad; return close(S, false); }
  return status(m.p, m.vals).solved ? close(S, true) : { misses: 0 };
}
export const abandon = S => S.mission && !S.mission.over ? close(S, false) : null;
function close(S, won) {
  const m = S.mission;
  m.plan = {};
  m.order = [];
  m.over = finishOp(S, m.op, won, m.team);
  return m.over;
}

// Attacks. S.raid holds the next one: { day, k, i }, aimed at platform i of sector k.
export const raidDue = S => !!S.raid && S.day >= S.raid.day;
export const raidWarning = S => RULES.warn + bonus(S, 'warn') + intel(S, 'warn');
export const raidSeen = S => !!S.raid && S.day >= S.raid.day - raidWarning(S);
export const raidPrize = t => ({ cash: Math.round((80 + t * 100) / 10) * 10, reward: 0 });
export const raidSize = t => Math.round(11 + t * 1.5);
export function raidOp(S) {
  const { k, i } = S.raid, d = S.sectors[k].plats[i].dept;
  return { kind: 'raid', name: `Defend ${d === null ? 'the empty platform' : DEPTS[d].name} at ${SECTORS[k].name}`, k, i,
    diff: Math.round(now(S).diff * RULES.raidDiff), n: raidSize(tier(S)), ...raidPrize(tier(S)) };
}
// Moves you can waste and still win.
export const raidSpare = (S, op) => RULES.raidMoves + bonus(S, 'raidMoves') + intel(S, 'raidMoves') + RULES.raidSteps.filter(r => totals(S).power >= op.diff * r).length;

function scheduleRaid(S) {
  if (S.raid || S.won || S.story < RULES.raidFrom) return;
  const all = platforms(S).filter(q => !q.pl.out), used = all.filter(q => q.pl.crew.length), q = pick(used.length ? used : all);
  const [a, b] = S.sectors[1]?.solved ? RULES.raidEvery : RULES.raidSlow;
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

// Days until all of Strike is working again, counting teams, wounds and damaged platforms.
export const strikeHeal = S => Math.max(0, ...platforms(S).filter(q => q.pl.dept === 0).flatMap(q => [q.pl.out || 0, ...away(S, q.k, q.i).map(c => (c.out || 0) + c.hurt)]));
export const canLaunchAny = S => [storyOp(S), ...S.ops].some(o => o && canLaunch(S, o));
export function restUntilHealed(S) { for (let n = strikeHeal(S); n > 0 && !raidDue(S); n--) endDay(S); }

export function endDay(S) {
  sendOff(S);
  const t = totals(S);
  for (const q of platforms(S)) for (const id of q.pl.crew) crewById(S, id).job = q.pl.dept;
  S.day++;
  S.funds += t.income;
  S.rp += t.out[2];
  comeBack(S);
  for (const q of platforms(S)) if (q.pl.out) q.pl.out--;
  scheduleRaid(S);
  rollOps(S);
}

export function research(S, id) {
  const t = TECH.find(q => q.id === id);
  if (!t || !open(S, t) || S.rp < t.rp) return false;
  S.rp -= t.rp;
  S.tech.push(id);
  note(S, `${t.name} is ready: ${t.does[0].toLowerCase() + t.does.slice(1)}.`, true);
  return true;
}
