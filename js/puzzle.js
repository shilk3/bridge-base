// Bridges (Hashiwokakero) puzzles: generation, deduction and checking. No DOM.
// Puzzle: { w, h, isl: [[x, y, n]], edges: [[a, b]], sol: [0|1|2] }

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every pair of platforms that can see each other along a row or column.
export function findEdges(isl) {
  const out = [];
  isl.forEach(([x, y], a) => {
    let right = -1, down = -1;
    isl.forEach(([u, v], b) => {
      if (v === y && u > x && (right < 0 || u < isl[right][0])) right = b;
      if (u === x && v > y && (down < 0 || v < isl[down][1])) down = b;
    });
    if (right >= 0) out.push([a, right]);
    if (down >= 0) out.push([a, down]);
  });
  return out;
}

const cache = new WeakMap();
// Lookup tables: edges at each platform, and edges that cross each edge.
export function links(p) {
  if (cache.has(p)) return cache.get(p);
  const at = p.isl.map(() => []);
  p.edges.forEach(([a, b], e) => { at[a].push(e); at[b].push(e); });
  const cross = p.edges.map(() => []);
  const horiz = e => p.isl[p.edges[e][0]][1] === p.isl[p.edges[e][1]][1];
  for (let e = 0; e < p.edges.length; e++) for (let f = 0; f < p.edges.length; f++) {
    if (!horiz(e) || horiz(f)) continue;
    const [a, b] = p.edges[e].map(i => p.isl[i]), [c, d] = p.edges[f].map(i => p.isl[i]);
    if (c[0] > a[0] && c[0] < b[0] && a[1] > c[1] && a[1] < d[1]) { cross[e].push(f); cross[f].push(e); }
  }
  const r = { at, cross };
  cache.set(p, r);
  return r;
}

export function connected(p, vals) {
  const { at } = links(p), seen = new Set([0]), todo = [0];
  while (todo.length) {
    const i = todo.pop();
    for (const e of at[i]) if (vals[e] > 0) {
      const j = p.edges[e][0] === i ? p.edges[e][1] : p.edges[e][0];
      if (!seen.has(j)) { seen.add(j); todo.push(j); }
    }
  }
  return seen.size === p.isl.length;
}

export const count = (p, vals, i) => links(p).at[i].reduce((s, e) => s + vals[e], 0);
export const blocked = (p, vals, e) => links(p).cross[e].some(f => vals[f] > 0);

export function status(p, vals) {
  const counts = p.isl.every((q, i) => count(p, vals, i) === q[2]);
  const crossing = p.edges.some((_, e) => vals[e] > 0 && blocked(p, vals, e));
  const joined = connected(p, vals);
  return { counts, joined, solved: counts && joined && !crossing };
}

// Tighten the lower and upper bounds until nothing changes. False on contradiction.
function propagate(p, lo, hi) {
  const { at, cross } = links(p);
  for (let changed = true; changed;) {
    changed = false;
    for (let e = 0; e < lo.length; e++) {
      if (lo[e] > 0) for (const f of cross[e]) if (hi[f] > 0) { hi[f] = 0; changed = true; }
      if (lo[e] > hi[e]) return false;
    }
    for (let i = 0; i < p.isl.length; i++) {
      const n = p.isl[i][2];
      let min = 0, max = 0;
      for (const e of at[i]) { min += lo[e]; max += hi[e]; }
      if (min > n || max < n) return false;
      for (const e of at[i]) {
        const l = n - (max - hi[e]), h = n - (min - lo[e]);
        if (l > lo[e]) { min += l - lo[e]; lo[e] = l; changed = true; }
        if (h < hi[e]) { max -= hi[e] - h; hi[e] = h; changed = true; }
        if (lo[e] > hi[e]) return false;
      }
    }
  }
  return connected(p, hi);
}

// Solve by deduction only: rule out a value when it leads straight to a contradiction.
// If this pins every bridge down, the puzzle has exactly one solution and needs no guessing.
export function deduce(p) {
  const lo = p.edges.map(() => 0), hi = p.edges.map(() => 2);
  if (!propagate(p, lo, hi)) return null;
  let tests = 0;
  for (let changed = true; changed;) {
    changed = false;
    for (let e = 0; e < lo.length; e++) while (lo[e] < hi[e]) {
      const fails = v => {
        const l = [...lo], h = [...hi];
        l[e] = h[e] = v;
        return !propagate(p, l, h);
      };
      if (fails(lo[e])) lo[e]++;
      else if (fails(hi[e])) hi[e]--;
      else break;
      tests++; changed = true;
      if (!propagate(p, lo, hi)) return null;
    }
  }
  return lo.every((v, e) => v === hi[e]) ? { sol: lo, tests } : null;
}

function attempt(w, h, n, rand) {
  const pick = k => Math.floor(rand() * k);
  const cell = Array.from({ length: h }, () => Array(w).fill(0)); // 0 sea, 1 platform, 2 bridge
  const isl = [[pick(w), pick(h), 0]];
  cell[isl[0][1]][isl[0][0]] = 1;
  const free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && cell[y][x] === 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let tries = 0; isl.length < n && tries < 400; tries++) {
    const from = isl[pick(isl.length)], [dx, dy] = dirs[pick(4)], len = 2 + pick(3);
    const x = from[0] + dx * len, y = from[1] + dy * len;
    let ok = free(x, y) && !dirs.some(([a, b]) => cell[y + b]?.[x + a] === 1);
    for (let k = 1; ok && k < len; k++) ok = free(from[0] + dx * k, from[1] + dy * k);
    if (!ok) continue;
    for (let k = 1; k < len; k++) cell[from[1] + dy * k][from[0] + dx * k] = 2;
    cell[y][x] = 1;
    isl.push([x, y, 0]);
    from.next = [...(from.next || []), isl.length - 1];
  }
  if (isl.length < n) return null;
  const tree = new Set();
  isl.forEach((q, a) => (q.next || []).forEach(b => tree.add(a + '-' + b).add(b + '-' + a)));
  const order = isl.map((_, i) => i).sort((a, b) => isl[a][1] - isl[b][1] || isl[a][0] - isl[b][0]);
  const p = { w, h, isl: order.map(i => [isl[i][0], isl[i][1], 0]), edges: [], sol: [] };
  p.edges = findEdges(p.isl);
  p.sol = p.edges.map(([a, b]) => tree.has(order[a] + '-' + order[b]) ? 1 + pick(2) : 0);
  // Close a few loops so the base is a web, not a tree.
  p.edges.forEach((_, e) => { if (!p.sol[e] && !blocked(p, p.sol, e) && rand() < 0.45) p.sol[e] = 1 + pick(2); });
  p.isl.forEach((q, i) => { q[2] = count(p, p.sol, i); });
  return p;
}

export function generate(w, h, n, seed) {
  const rand = rng(seed);
  for (let t = 0; t < 20000; t++) {
    const p = attempt(w, h, n, rand);
    if (!p) continue;
    const xs = p.isl.map(q => q[0]), ys = p.isl.map(q => q[1]);
    if (Math.max(...xs) - Math.min(...xs) < w - 1 || Math.max(...ys) - Math.min(...ys) < h - 1) continue;
    if (deduce(p)) return p;
  }
  throw new Error('No puzzle found');
}

// The next useful step for a player: a wrong bridge to remove, or one that must be built.
export function hint(p, vals) {
  const bad = vals.findIndex((v, e) => v > p.sol[e]);
  if (bad >= 0) return { e: bad, to: p.sol[bad], why: 'This crossing has more bridges than the plan allows, so the extra one came down.' };
  const { at } = links(p);
  const room = i => p.isl[i][2] - count(p, vals, i);
  for (let i = 0; i < p.isl.length; i++) {
    if (!room(i)) continue;
    const can = at[i].map(e => {
      const j = p.edges[e][0] === i ? p.edges[e][1] : p.edges[e][0];
      return blocked(p, vals, e) ? 0 : Math.min(2 - vals[e], room(j));
    });
    const total = can.reduce((a, b) => a + b, 0);
    for (let k = 0; k < can.length; k++) {
      const must = room(i) - (total - can[k]);
      if (must > 0) return { e: at[i][k], to: vals[at[i][k]] + must, i,
        why: `The marked ${p.isl[i][2]} still needs ${room(i)}, and its other sides can take only ${total - can[k]}. So it has to build here.` };
    }
  }
  const e = vals.findIndex((v, k) => v < p.sol[k]);
  return e < 0 ? null : { e, to: vals[e] + 1, why: 'Without this bridge, part of the base ends up cut off or short of its number.' };
}
