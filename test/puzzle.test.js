import test from 'node:test';
import assert from 'node:assert/strict';
import { status, blocked, deduce, limit as most, links } from '../js/puzzle.js';
import { SECTORS, RULES, puzzleOf, sideSize, storySize } from '../js/game.js';

// Every visible number met, and everything joined up. Hidden numbers can be anything.
const whole = (p, vals) => status({ ...p, isl: p.isl.map((q, i) => p.fog?.includes(i) ? [q[0], q[1], links(p).at[i].reduce((s, e) => s + vals[e], 0)] : q) }, vals).solved;
// Independent brute-force count, so uniqueness isn't only checked by the generator's own solver.
function solutions(p, limit = 2) {
  const vals = p.edges.map(() => 0), left = p.isl.map((_, i) => most(p, i)), { at } = links(p);
  const last = at.map(es => Math.max(...es));
  let n = 0;
  (function go(e) {
    if (n >= limit) return;
    if (e === vals.length) { if (whole(p, vals)) n++; return; }
    const [a, b] = p.edges[e];
    for (let v = 0; v <= 2; v++) {
      if (v > left[a] || v > left[b] || (v && blocked(p, vals, e))) break;
      vals[e] = v; left[a] -= v; left[b] -= v;
      if (!(last[a] === e && left[a] && !p.fog?.includes(a)) && !(last[b] === e && left[b] && !p.fog?.includes(b))) go(e + 1);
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
  const at = Array.from({ length: 71 }, (_, i) => i / 10);
  const sizes = new Set(at.flatMap(t => [storySize(t, false), storySize(t, true), sideSize(t, RULES.sideMin), sideSize(t, RULES.sideMax)]));
  for (const n of sizes) check(n, 2);
});
test('operation puzzles need real what-if reasoning', () => {
  for (const n of [14, 20, 26]) {
    let steps = 0;
    for (let seed = 1; seed <= 6; seed++) steps += deduce(puzzleOf(n, seed)).tests;
    assert.ok(steps / 6 >= 3, `${n} platforms averaged ${steps / 6}`);
  }
});
test('fog hides numbers but leaves exactly one solution', () => {
  for (const n of [12, 15, 18]) for (let seed = 1; seed <= 3; seed++) {
    const p = puzzleOf(n, seed, RULES.fogHide[1]);
    assert.ok(p.fog.length >= RULES.fogLeast && p.fog.length <= Math.round(n * RULES.fogHide[1]), `${n}/${seed} hid ${p.fog.length}`);
    assert.deepEqual(deduce(p).sol, p.sol);
    assert.equal(solutions(p), 1, `${n} platforms, seed ${seed}`);
  }
});
