import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { blocked, count } from '../js/puzzle.js';
import { play } from './bot.js';

const built = () => {
  const S = G.newGame(5), s = S.sectors[0];
  s.vals = [...s.p.sol];
  assert.ok(G.checkSector(S, 0).solved);
  return S;
};

test('a platform never holds more crew than its number', () => {
  const S = built();
  while (S.crew.length < 40) S.crew.push(G.recruit(S));
  S.sectors[0].plats.forEach((_, i) => G.setDept(S, 0, i, i % 5));
  G.autoStaff(S);
  for (const q of G.platforms(S)) assert.equal(q.pl.crew.length, q.cap);
  assert.equal(G.assign(S, 0, 0, G.idle(S)[0].id), false);
});

test('bridges between matching departments raise output, doubles twice as much', () => {
  const S = built(), s = S.sectors[0], e = s.vals.indexOf(Math.max(...s.vals));
  const [a, b] = s.p.edges[e];
  G.setDept(S, 0, a, 0);
  G.assign(S, 0, a, S.crew[0].id);
  const alone = G.output(S, s, a);
  G.setDept(S, 0, b, 0);
  assert.ok(Math.abs(G.output(S, s, a) - alone * (1 + 0.15 * s.vals[e])) < 1e-9);
});

test('assigning someone moves them rather than copying them', () => {
  const S = built(), id = S.crew[0].id;
  G.setDept(S, 0, 0, 0); G.setDept(S, 0, 1, 1);
  G.assign(S, 0, 0, id); G.assign(S, 0, 1, id);
  assert.equal(G.platforms(S).flatMap(q => q.pl.crew).filter(c => c === id).length, 1);
});

test('the next sector stays shut until the story operation is won and paid for', () => {
  const S = built();
  S.funds = 9999;
  assert.equal(G.openSector(S), false);
  S.story = 1; S.funds = 0;
  assert.equal(G.openSector(S), false);
  S.funds = 250;
  assert.equal(G.openSector(S), true);
  assert.equal(S.funds, 0);
});

const mission = power => {
  const S = built();
  G.setDept(S, 0, 0, 0);
  for (const c of S.crew) c.apt[0] = 6;
  G.assign(S, 0, 0, S.crew[0].id);
  const op = { kind: 'funds', name: 'Test', reward: 100, n: 10, diff: G.totals(S).power / power };
  let started = G.startOp(S, op);
  // Some small boards use every gap. Deal again so there is always a wrong one to try.
  while (started && wrongGap(S.mission) < 0) { S.mission = null; started = G.startOp(S, op); }
  return { S, op, started };
};
const place = (S, e, n) => { for (let k = 0; k < n; k++) G.plan(S, e); return G.build(S); };
// A gap where one bridge is legal but not in the solution.
const wrongGap = m => m.p.sol.findIndex((v, e) => v === 0 && !m.no.includes(e) && m.p.edges[e].every(i => m.p.isl[i][2] > 0));
const solve = S => { let r; const { sol } = S.mission.p; sol.forEach((v, e) => { if (v) r = place(S, e, v); }); return r; };

test('solving an operation pays the reward and takes a day', () => {
  const { S } = mission(0.8), funds = S.funds, income = G.totals(S).income;
  assert.ok(solve(S).won);
  assert.equal(S.funds, funds + 100 + income);
  assert.equal(S.day, 2);
});
test('planning is free, but one wrong bridge fails an underpowered operation', () => {
  const { S } = mission(0.8), e = wrongGap(S.mission);
  G.plan(S, e);
  assert.equal(S.mission.over, null);
  assert.equal(G.build(S).won, false);
  assert.equal(S.day, 2);
});
test('extra power survives mistakes, and each one wounds someone', () => {
  const { S } = mission(1.5);
  assert.equal(S.mission.spare, 2);
  assert.ok(place(S, wrongGap(S.mission), 1).misses === 1);
  assert.ok(solve(S).won);
  assert.equal(S.crew.filter(c => c.hurt).length, 1);
});
test('a plan can cover the whole board and is built in one go', () => {
  const { S } = mission(0.8), m = S.mission;
  m.p.sol.forEach((v, e) => { for (let k = 0; k < v; k++) assert.ok(G.plan(S, e)); });
  assert.deepEqual(G.withPlan(m), m.p.sol);
  assert.ok(m.vals.every(v => v === 0));
  assert.ok(G.build(S).won);
});
test('a mixed plan keeps the right bridges and counts each wrong gap', () => {
  // Look for a board that has a wrong gap and a right one that don't touch or cross.
  let S, m, bad, good = -1;
  for (let t = 0; good < 0; t++) {
    assert.ok(t < 50);
    ({ S } = mission(1.5));
    m = S.mission; bad = wrongGap(m);
    G.plan(S, bad);
    good = m.p.sol.findIndex((v, e) => v && !m.p.edges[e].some(i => m.p.edges[bad].includes(i)) && !blocked(m.p, G.withPlan(m), e));
  }
  G.plan(S, good);
  assert.equal(G.build(S).misses, 1);
  assert.deepEqual([m.vals[bad], m.vals[good], m.misses, G.plannedCount(m)], [0, 1, 1, 0]);
});
test('planning never overfills a platform or crosses another planned bridge', () => {
  for (let r = 0; r < 10; r++) {
    const { S } = mission(0.8), m = S.mission;
    for (let k = 0; k < 300; k++) {
      G.plan(S, Math.floor(Math.random() * m.vals.length));
      const all = G.withPlan(m);
      m.p.isl.forEach((q, i) => assert.ok(count(m.p, all, i) <= q[2]));
      all.forEach((v, e) => assert.ok(v <= 2 && !(v && blocked(m.p, all, e))));
    }
  }
});
test('moving crew to Strike fixes low power with as few people as possible', () => {
  const S = built(), big = S.sectors[0].p.isl.reduce((b, q, i, a) => q[2] > a[b][2] ? i : b, 0);
  G.setDept(S, 0, big, 0);
  S.crew.forEach(c => { c.apt[0] = 6; });
  const r = G.reinforcement(S);
  assert.ok(r.enough);
  assert.equal(r.moves.length, 2); // 12 power needed, 6 each
  assert.equal(G.totals(S).power, 0, 'only a preview');
  G.reinforce(S);
  assert.equal(G.totals(S).power, r.power);
  assert.equal(G.reinforcement(S), null);
});
test('a mission saved with the old single-bridge plan still loads', () => {
  const { S } = mission(0.8), e = wrongGap(S.mission);
  delete S.mission.plan; S.mission.draft = { e, add: 1 };
  G.migrate(S);
  assert.deepEqual(S.mission.plan, { [e]: 1 });
});
test('the report matches what changed', () => {
  const { S, op } = mission(0.8), { funds, rp } = S, crew = S.crew.length, r = solve(S);
  assert.equal(S.mission.over, r);
  assert.deepEqual([r.won, r.name, r.cash, r.before.Funds, r.after.Funds], [true, op.name, 100, funds, S.funds]);
  assert.equal(S.funds - funds, r.cash + r.income);
  assert.equal(S.rp - rp, r.rp + r.study);
  assert.equal(S.crew.length - crew, r.recruits.length);
});
test('winning the story finishes it, and unlocks paying for the next sector', () => {
  const S = built(), op = G.storyOp(S), r = G.finishOp(S, op, true);
  assert.equal(r.recruits.length, op.reward);
  assert.equal(G.storyOp(S), null);
  assert.deepEqual(G.steps(S).map(q => q.done), [true, true, false]);
  assert.ok(G.canOpen(S).ok);
});
test('side operations are never repeated the next day, or twice in one', () => {
  const S = built();
  S.tech = ['spotter'];
  for (let k = 0; k < 300; k++) {
    const old = S.ops.map(o => o.name);
    G.endDay(S);
    const names = S.ops.map(o => o.name);
    assert.ok(names.every(q => q && !old.includes(q)));
    assert.equal(new Set(names).size, names.length);
  }
});
test('posting idle crew fills beds without moving anyone', () => {
  const S = built();
  G.setDept(S, 0, 0, 0); G.setDept(S, 0, 1, 2);
  G.assign(S, 0, 0, S.crew[0].id);
  const n = G.postable(S), before = G.idle(S).length;
  G.postIdle(S);
  assert.ok(S.sectors[0].plats[0].crew.includes(S.crew[0].id));
  assert.equal(before - G.idle(S).length, n);
  assert.equal(G.postable(S), 0);
});
const underAttack = () => {
  const S = built();
  S.story = 1; S.funds = 9999;
  G.openSector(S);
  const s = S.sectors[1];
  s.vals = [...s.p.sol];
  G.checkSector(S, 1);
  G.setDept(S, 0, 0, 0);
  G.assign(S, 0, 0, S.crew[0].id);
  for (let d = 0; !G.raidDue(S); d++) { assert.ok(d < 9); G.endDay(S); }
  return S;
};
// Gaps along the shortest correct route, in order.
const route = m => {
  const from = new Map([[m.start, null]]), todo = [m.start];
  for (const i of todo) m.p.edges.forEach(([a, b], e) => {
    const j = a === i ? b : b === i ? a : -1;
    if (j >= 0 && m.p.sol[e] && !from.has(j)) { from.set(j, [i, e]); todo.push(j); }
  });
  const out = [];
  for (let i = m.end; from.get(i); i = from.get(i)[0]) out.unshift(from.get(i)[1]);
  return out;
};
test('attacks start after the second sector and block everything else', () => {
  const S = built();
  for (let d = 0; d < 30; d++) G.endDay(S);
  assert.equal(S.raid, null);
  const T = underAttack(), day = T.day;
  assert.equal(G.startOp(T, { ...T.ops[0], diff: 0.01 }), false);
  assert.equal(G.simulate(T, T.ops[0]), null);
  T.crew[0].hurt = 3;
  G.restUntilHealed(T);
  assert.equal(T.day, day);
});
test('the shortest route repels an attack, planned in one go', () => {
  for (let r = 0; r < 8; r++) {
    const S = underAttack(), funds = S.funds;
    assert.ok(G.startRaid(S));
    const m = S.mission, path = route(m);
    assert.equal(path.length, m.route);
    assert.ok(m.foe > m.route);
    for (const e of path) assert.ok(G.plan(S, e) && m.plan[e]);
    const out = G.build(S);
    assert.ok(out.won && out.cash > 0 && S.funds > funds);
    assert.ok(!S.raid || !G.raidDue(S));
  }
});
test('in an attack you can only build from what you hold, and wrong bridges cost a move', () => {
  const S = underAttack();
  G.startRaid(S);
  const m = S.mission, far = m.p.edges.findIndex(ends => !ends.includes(m.start));
  G.plan(S, far);
  assert.deepEqual([m.plan, m.no], [{}, [far]]);
  G.plan(S, far);
  m.p.sol = m.p.sol.map(() => 0); // make every bridge wrong
  const near = m.p.edges.findIndex(ends => ends.includes(m.start)), foe = m.foe;
  G.plan(S, near);
  assert.equal(G.build(S).misses, 1);
  assert.deepEqual([m.foe, m.vals[near], m.no.includes(near)], [foe - 1, 0, true]);
});
test('removing a planned bridge also removes the ones that depended on it', () => {
  const S = underAttack();
  G.startRaid(S);
  const m = S.mission, path = route(m);
  path.slice(0, 3).forEach(e => G.plan(S, e));
  assert.equal(m.order.length, 3);
  G.plan(S, path[0]);
  assert.equal(m.order.length, 0);
});
test('losing an attack puts the platform out of action, then it recovers', () => {
  const S = underAttack(), { k, i } = S.raid, pl = S.sectors[k].plats[i];
  G.startRaid(S);
  assert.equal(G.abandon(S).won, false);
  assert.equal(pl.out, G.RULES.raidOut);
  assert.equal(G.output(S, S.sectors[k], i), 0);
  for (let d = 0; d < G.RULES.raidOut; d++) G.endDay(S);
  assert.equal(pl.out, 0);
});
test('a full-platform estimate matches what filling it really gives', () => {
  const S = built(), s = S.sectors[0], i = s.p.isl.findIndex(q => q[2] >= 2);
  G.setDept(S, 0, i, 3);
  assert.equal(G.output(S, s, i), 0);
  const guess = G.whenFull(S, s, i);
  const best = G.idle(S).sort((a, b) => b.apt[3] - a.apt[3]).slice(0, s.p.isl[i][2]);
  best.forEach(c => G.assign(S, 0, i, c.id));
  assert.equal(G.output(S, s, i), guess);
  assert.equal(G.worth(3, guess), guess * 5);
});
test('solving a side job brings a volunteer, simulating it does not', () => {
  const S = built(), op = { kind: 'funds', name: 'Test', reward: 100, diff: 1 };
  assert.equal(G.finishOp(S, op, true).recruits.length, 1);
  assert.equal(G.finishOp(S, op, true, 0.5).recruits.length, 0);
});
test('a weak base always has something to launch', () => {
  const S = built();
  G.setDept(S, 0, 0, 0);
  S.crew[0].apt[0] = 6;
  G.assign(S, 0, 0, S.crew[0].id);
  S.story = 1;
  for (let k = 0; k < 100; k++) { G.endDay(S); assert.ok(G.canLaunchAny(S)); }
});
test('operations below the minimum power cannot be launched', () => assert.equal(mission(0.7).started, false));
test('simulating pays part of the reward, and never works on the story', () => {
  const { S } = mission(0.7), op = { kind: 'funds', name: 'Test', reward: 100, diff: 0.001 };
  let r, funds, income;
  do { funds = S.funds; income = G.totals(S).income; S.report = null; r = G.simulate(S, op); } while (!r.won);
  assert.equal(S.funds, funds + 50 + income);
  S.report = null;
  assert.equal(G.simulate(S, { ...op, kind: 'story' }), null);
});
test('a wounded Strike team can always rest its way back to work', () => {
  const S = built();
  G.setDept(S, 0, 0, 0);
  G.assign(S, 0, 0, S.crew[0].id);
  S.crew[0].hurt = 4;
  assert.equal(G.canLaunchAny(S), false);
  assert.equal(G.strikeHeal(S), 4);
  G.restUntilHealed(S);
  assert.equal(S.day, 5);
  assert.equal(G.totals(S).out[0], S.crew[0].apt[0]);
});
test('saves from the hint version still load', () => {
  const S = built();
  S.hints = 4; S.tech = ['sonar']; delete S.mission;
  for (const o of S.ops) delete o.n;
  G.migrate(S);
  assert.deepEqual([S.hints, S.tech, S.mission], [undefined, ['spotter'], null]);
  assert.ok(S.ops.every(o => o.n > 8));
});

test('crew names share no words until the lists run out, and are always unique', () => {
  const S = G.newGame(1);
  const spread = n => { while (S.crew.length < n) S.crew.push(G.recruit(S)); return S.crew.map(c => c.name); };
  assert.equal(new Set(spread(90).flatMap(n => n.split(' '))).size, 180);
  assert.equal(new Set(spread(250)).size, 250);
});
test('an older crew full of Rusty Crabs gets distinct names once', () => {
  const S = built(), old = ['Rusty Crab', 'Rusty Eel', 'Tin Crab', 'Salt Seal', 'Rusty Seal', 'Loud Tern'];
  S.crew.forEach((c, i) => { c.name = old[i]; });
  delete S.renamed;
  G.migrate(S);
  const names = S.crew.map(c => c.name);
  assert.deepEqual([names[0], names[3], names[5]], ['Rusty Crab', 'Salt Seal', 'Loud Tern']);
  assert.equal(new Set(names.flatMap(n => n.split(' '))).size, 12);
  G.migrate(S);
  assert.deepEqual(S.crew.map(c => c.name), names);
});

test('the campaign can be won', () => {
  for (let i = 0; i < 3; i++) assert.ok(play().S.won);
});

test('transferring crew fills free beds, then swaps places with the weakest', () => {
  const S = G.newGame(5), s = S.sectors[0];
  s.vals = [...s.p.sol]; G.checkSector(S, 0);
  const caps = s.p.isl.map((q, i) => [q[2], i]).sort((a, b) => a[0] - b[0]), a = caps[0], b = caps.at(-1);
  while (S.crew.length < a[0] + 3) S.crew.push(G.recruit(S));
  assert.deepEqual(G.transfer(S, [S.crew[0].id], 0).stuck, [S.crew[0].id], 'no Strike platform yet');
  G.setDept(S, 0, a[1], 0); G.setDept(S, 0, b[1], 2);
  S.crew.forEach((c, i) => { c.apt[0] = i === 0 ? 1 : 3; });
  const ids = S.crew.map(c => c.id), first = ids.slice(0, a[0]), next = ids[a[0]], last = ids[a[0] + 1];
  assert.equal(G.transfer(S, first, 0).moved.length, a[0]);
  assert.deepEqual(G.transfer(S, first, 0), { moved: [], swapped: [], stuck: [] }, 'already there');
  G.transfer(S, [next], 2);
  assert.deepEqual(G.transfer(S, [next], 0), { moved: [next], swapped: [ids[0]], stuck: [] });
  assert.equal(G.postOf(S, next).pl.dept, 0);
  assert.equal(G.postOf(S, ids[0]).pl.dept, 2, 'they trade places');
  S.crew.find(c => c.id === next).apt[0] = 1;
  G.transfer(S, [last], 0);
  assert.equal(G.postOf(S, next), null, 'swapped with someone from the barracks');
  const many = G.transfer(S, ids, 0);
  assert.equal(S.sectors[0].plats[a[1]].crew.length, a[0], 'never overfilled');
  assert.equal(many.stuck.length, ids.length - a[0]);
  G.transfer(S, ids, null);
  assert.equal(G.idle(S).length, S.crew.length);
});

test('the whole-base estimate matches the real totals once every bed is full', () => {
  const S = G.newGame(5), s = S.sectors[0];
  s.vals = [...s.p.sol]; G.checkSector(S, 0);
  s.plats.forEach((q, i) => G.setDept(S, 0, i, i % 5));
  const now = G.totals(S), full = G.baseWhenFull(S);
  assert.ok(full.power > now.power);
  while (S.crew.length < G.beds(S)) S.crew.push(G.recruit(S));
  s.plats.forEach((q, i) => G.fill(S, 0, i));
  const { out, power } = G.totals(S);
  assert.deepEqual(G.baseWhenFull(S), { out, power });
  S.crew[0].hurt = 2;
  assert.deepEqual(G.baseWhenFull(S), { out, power }, 'wounds do not lower the estimate');
});

test('a save code restores the same game and rejects anything else', () => {
  const S = G.newGame(3), s = S.sectors[0];
  s.vals = [...s.p.sol]; G.checkSector(S, 0); G.setDept(S, 0, 0, 0); G.fill(S, 0, 0); G.rollOps(S);
  const code = G.saveCode(S), back = G.readSave(` ${code.slice(0, 50)}\n${code.slice(50)} `);
  assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(G.migrate(structuredClone(S)))));
  const bad = structuredClone(S); bad.ops[0].name = '<img src=x onerror=alert(1)>';
  for (const q of ['', 'hello', code.slice(0, -40), G.saveCode({ v: 1 }), G.saveCode({ ...S, v: 2 }), G.saveCode(bad)]) assert.equal(G.readSave(q), null);
});
