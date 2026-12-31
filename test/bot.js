// Plays a whole campaign with a sensible but simple strategy.
import * as G from '../js/game.js';

function plan(S) {
  const target = [0.42, 0.17, 0.14, 0.17, 0.1], got = [0, 0, 0, 0, 0];
  const q = G.platforms(S);
  for (const s of q) if (s.pl.dept !== null) got[s.pl.dept] += s.cap;
  for (const s of q.filter(s => s.pl.dept === null).sort((a, b) => b.cap - a.cap)) {
    const total = got.reduce((a, b) => a + b, 0) + s.cap;
    const d = target.map((t, i) => t * total - got[i]).reduce((b, v, i, a) => v > a[b] ? i : b, 0);
    G.setDept(S, s.k, s.i, d);
    got[d] += s.cap;
  }
}

// skill is the chance of solving an operation puzzle without failing it. watch sees each day before it is played.
export function play(skill = 0.8, maxDays = 3000, watch = () => {}) {
  const S = G.newGame(), marks = [], tally = { base: 0, story: 0, side: 0, raid: 0, stuck: 0, noTeam: 0 };
  const settle = (op, type) => { tally[type]++; G.finishOp(S, op, Math.random() < skill, op.kind === 'raid' ? [] : G.pickTeam(S, op)); };
  // For places in the next story teams that nobody can fill, put whoever is closest to work on the skill they lack.
  const school = () => {
    if (S.crew.length < 10) return; // everyone is needed where they are
    const story = G.storyOp(S);
    let used;
    for (const { team } of [story, ...G.laterOps(S).slice(0, 3)].filter(Boolean)) for (const [n, place] of team.entries()) {
      if (!n) used = new Set();
      const able = S.crew.find(c => !used.has(c.id) && G.meets(c, place));
      if (able) { used.add(able.id); continue; }
      const lack = c => place.reduce((n, [d, g]) => n + Math.max(0, g - c.apt[d]), 0);
      const c = S.crew.filter(c => G.ready(c) && !used.has(c.id)).sort((a, b) => lack(a) - lack(b))[0], [d] = c ? place.find(([d, g]) => c.apt[d] < g) : [];
      if (c) used.add(c.id);
      if (c && G.postOf(S, c.id)?.pl.dept !== d) G.transfer(S, [c.id], d);
      return; // one at a time, so trainees don't push each other out
    }
  };
  let staffed = 0;
  const taste = Object.fromEntries(G.TECH.map(t => [t.id, Math.random()])); // which of two upgrades it prefers
  while (!S.won && S.day < maxDays) {
    const k = S.sectors.length - 1, last = S.sectors[k];
    if (!last.solved) { last.vals = [...last.p.sol]; G.checkSector(S, k); tally.base++; staffed = 0; }
    if (G.openSector(S)) { marks.push(S.day); continue; }
    plan(S);
    // Reshuffling everyone is slow, so do it now and then and just post newcomers in between.
    if (S.day - staffed >= (S.crew.length < 20 ? 5 : 20)) { G.autoStaff(S); staffed = S.day; } else G.postIdle(S);
    school();
    for (const t of G.TECH) if (!G.rival(t) || taste[t.id] > taste[G.rival(t).id]) G.research(S, t.id);
    watch(S);
    if (G.raidDue(S)) { settle(G.raidOp(S), 'raid'); continue; }
    const story = G.storyOp(S);
    if (story && G.strong(S, story) && !G.pickTeam(S, story)) tally.noTeam++;
    let op = story && G.canLaunch(S, story) ? story : null;
    if (!op) {
      const room = G.beds(S) - S.crew.length, next = G.SECTORS[k + 1], short = next && S.funds < next.cost;
      const worth = o => o.kind === 'crew' ? (room > 0 ? 3 : 0) : o.kind === 'funds' ? (short ? 2 : 0.5) : 1;
      op = S.ops.filter(o => G.canLaunch(S, o)).sort((a, b) => worth(b) - worth(a))[0];
    }
    if (op) settle(op, op.kind === 'story' ? 'story' : 'side'); else { G.endDay(S); tally.stuck++; }
  }
  return { S, marks, tally };
}
