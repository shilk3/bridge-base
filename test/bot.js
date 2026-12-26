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

// skill is the chance of solving an operation puzzle without failing it.
export function play(skill = 0.8, maxDays = 400) {
  const S = G.newGame(), marks = [];
  let puzzles = 0, stuck = 0, raids = 0;
  while (!S.won && S.day < maxDays) {
    const last = S.sectors.at(-1);
    if (!last.solved) { last.vals = [...last.p.sol]; G.checkSector(S, S.sectors.length - 1); puzzles++; }
    if (G.openSector(S)) { marks.push(S.day); continue; }
    plan(S);
    G.autoStaff(S);
    for (const t of G.TECH) G.research(S, t.id);
    if (G.raidDue(S)) { G.finishOp(S, G.raidOp(S), Math.random() < skill); puzzles++; raids++; continue; }
    const story = G.storyOp(S);
    let op = story && G.canLaunch(S, story) ? story : null;
    if (!op) {
      const full = S.crew.length >= G.beds(S) + 2;
      const worth = o => o.kind === 'crew' ? (full ? 0 : 3) : o.kind === 'funds' ? (story ? 1 : 3) : 1.2;
      op = S.ops.filter(o => G.canLaunch(S, o)).sort((a, b) => worth(b) - worth(a))[0];
    }
    if (op) { G.finishOp(S, op, Math.random() < skill); puzzles++; } else { G.endDay(S); stuck++; }
  }
  return { S, marks, puzzles, stuck, raids };
}
