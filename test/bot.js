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

export function play(maxDays = 400) {
  const S = G.newGame(), marks = [];
  while (!S.won && S.day < maxDays) {
    const last = S.sectors.at(-1);
    if (!last.solved) { last.vals = [...last.p.sol]; G.checkSector(S, S.sectors.length - 1); }
    if (G.openSector(S)) { marks.push(S.day); continue; }
    plan(S);
    G.autoStaff(S);
    for (const t of G.TECH) G.research(S, t.id);
    const story = G.storyOp(S);
    if (story && G.chance(S, story) >= 0.6) { G.runOp(S, story); continue; }
    const full = S.crew.length >= G.beds(S) + 2;
    const best = S.ops.map(o => [G.chance(S, o) * (o.kind === 'crew' ? (full ? 0 : 3) : o.kind === 'funds' ? (story ? 1 : 3) : 1.2), o]).sort((a, b) => b[0] - a[0])[0][1];
    G.runOp(S, best);
  }
  return { S, marks };
}
