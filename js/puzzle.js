// Bridges (Hashiwokakero) puzzles: generation, deduction and checking. No DOM.
// Puzzle: { w, h, isl: [[x, y, n]], edges: [[a, b]], sol: [0|1|2], fog?: [platforms whose number is hidden] }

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

// Platforms that can be walked to from one platform.
export function reach(p, vals, from) {
  const { at } = links(p), seen = new Set([from]), todo = [from];
  while (todo.length) {
    const i = todo.pop();
    for (const e of at[i]) if (vals[e] > 0) {
      const j = p.edges[e][0] === i ? p.edges[e][1] : p.edges[e][0];
      if (!seen.has(j)) { seen.add(j); todo.push(j); }
    }
  }
  return seen;
}
export const connected = (p, vals) => reach(p, vals, 0).size === p.isl.length;

export const count = (p, vals, i) => links(p).at[i].reduce((s, e) => s + vals[e], 0);
export const blocked = (p, vals, e) => links(p).cross[e].some(f => vals[f] > 0);

export const hidden = (p, i) => !!p.fog?.includes(i);
// The most bridges a platform can take, as far as the player can tell.
export const limit = (p, i) => hidden(p, i) ? 2 * links(p).at[i].length : p.isl[i][2];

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
      if (hidden(p, i)) continue; // an unknown number rules nothing out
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
  // Doubles are easy to spot, so harder puzzles keep them rare.
  const strength = () => rand() < 0.2 ? 2 : 1;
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
  p.sol = p.edges.map(([a, b]) => tree.has(order[a] + '-' + order[b]) ? strength() : 0);
  // Close a few loops so the base is a web, not a tree.
  p.edges.forEach((_, e) => { if (!p.sol[e] && !blocked(p, p.sol, e) && rand() < 0.4) p.sol[e] = strength(); });
  p.isl.forEach((q, i) => { q[2] = count(p, p.sol, i); });
  return p;
}

// Hide up to want numbers, keeping only those the rest of the board still pins down.
// The order matters, so try several and keep the one that hides the most.
export function addFog(p, want, seed, tries = 8) {
  const rand = rng(seed);
  let best = [];
  for (; tries > 0 && best.length < want; tries--) {
    const order = p.isl.map((_, i) => [rand(), i]).sort((a, b) => a[0] - b[0]);
    p.fog = [];
    for (const [, i] of order) {
      if (p.fog.length >= want) break;
      p.fog.push(i);
      if (!deduce(p)) p.fog.pop();
    }
    if (p.fog.length > best.length) best = p.fog;
  }
  p.fog = best;
  return p;
}

// Makes several valid puzzles and keeps the one that takes the most what-if reasoning.
export function generate(w, h, n, seed, choices = 1) {
  const rand = rng(seed);
  let best = null, most = -1;
  for (let t = 0; t < 20000 && choices; t++) {
    const p = attempt(w, h, n, rand);
    if (!p) continue;
    const xs = p.isl.map(q => q[0]), ys = p.isl.map(q => q[1]);
    if (Math.max(...xs) - Math.min(...xs) < w - 1 || Math.max(...ys) - Math.min(...ys) < h - 1) continue;
    const d = deduce(p);
    if (!d) continue;
    choices--;
    if (d.tests > most) { best = p; most = d.tests; }
  }
  if (!best) throw new Error('No puzzle found');
  return best;
}
