import test from 'node:test';
import assert from 'node:assert/strict';
import { status, blocked, deduce, links } from '../js/puzzle.js';
import { SECTORS, STORY, RULES, PER, puzzleOf, sideSize, storySize } from '../js/game.js';

// Independent brute-force count, so uniqueness isn't only checked by the generator's own solver.
function solutions(p, limit = 2) {
  const vals = p.edges.map(() => 0), left = p.isl.map(q => q[2]), { at } = links(p);
  const last = at.map(es => Math.max(...es));
  let n = 0;
  (function go(e) {
    if (n >= limit) return;
    if (e === vals.length) { if (status(p, vals).solved) n++; return; }
    const [a, b] = p.edges[e];
    for (let v = 0; v <= 2; v++) {
      if (v > left[a] || v > left[b] || (v && blocked(p, vals, e))) break;
      vals[e] = v; left[a] -= v; left[b] -= v;
      if (!(last[a] === e && left[a]) && !(last[b] === e && left[b])) go(e + 1);
      vals[e] = 0; left[a] += v; left[b] += v;
    }
  })(0);
  return n;
}

const check = (n, seeds) => {
  for (let seed = 1; seed <= seeds; seed++) {
    const p = puzzleOf(n, seed);
    assert.equal(p.isl.length, n);
    assert.ok(p.w <= 10, 'fits a phone');
    assert.ok(status(p, p.sol).solved);
    assert.equal(solutions(p), 1, `${n} platforms, seed ${seed}`);
  }
};
test('sector puzzles have exactly one solution', () => { for (const c of SECTORS) check(c.n, 4); });
test('operation puzzles have exactly one solution', () => {
  const sizes = new Set(STORY.flatMap((o, i) => [storySize(i / PER, o.finale), sideSize(i / PER, RULES.sideMin), sideSize(i / PER, RULES.sideMax)]));
  for (const n of sizes) check(n, 2);
});
test('operation puzzles need real what-if reasoning', () => {
  for (const n of [14, 20, 26]) {
    let steps = 0;
    for (let seed = 1; seed <= 6; seed++) steps += deduce(puzzleOf(n, seed)).tests;
    assert.ok(steps / 6 >= 3, `${n} platforms averaged ${steps / 6}`);
  }
});
