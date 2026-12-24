import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, status, blocked, hint, links } from '../js/puzzle.js';
import { SECTORS } from '../js/game.js';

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

test('every campaign size gives a valid puzzle with exactly one solution', () => {
  for (const c of SECTORS) for (let seed = 1; seed <= 25; seed++) {
    const p = generate(c.w, c.h, c.n, seed);
    assert.equal(p.isl.length, c.n);
    assert.ok(status(p, p.sol).solved);
    assert.equal(solutions(p), 1, `${c.name} seed ${seed}`);
  }
});

test('following hints solves any puzzle, even after a mistake', () => {
  for (const c of SECTORS) for (let seed = 1; seed <= 10; seed++) {
    const p = generate(c.w, c.h, c.n, seed), vals = p.edges.map(() => 0);
    vals[0] = 2;
    for (let k = 0; k < 200 && !status(p, vals).solved; k++) { const h = hint(p, vals); vals[h.e] = h.to; }
    assert.ok(status(p, vals).solved, `${c.name} seed ${seed}`);
  }
});
