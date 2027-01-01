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

test('the next sector stays shut until every story operation is won and it is paid for', () => {
  const S = built();
  S.funds = 9999;
  assert.equal(G.openSector(S), false);
  S.story = G.before(S, 1) - 1;
  assert.equal(G.openSector(S), false);
  S.story = G.before(S, 1); S.funds = 0;
  assert.equal(G.openSector(S), false);
  S.funds = G.SECTORS[1].cost;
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
const solve = S => { let r; S.mission.cap = Math.max(4, S.mission.cap || 0); const { sol } = S.mission.p; sol.forEach((v, e) => { if (v) r = place(S, e, v); }); return r; };

test('solving an operation pays the reward and takes a day', () => {
  const { S } = mission(0.8), funds = S.funds, income = G.totals(S).income;
  assert.ok(solve(S).won);
  assert.equal(S.funds, funds + 100 + income);
  assert.equal(S.day, 2);
});
test('a wrong bridge does nothing until it is built, then fails the operation', () => {
  const { S } = mission(0.8), e = wrongGap(S.mission);
  G.plan(S, e);
  assert.equal(S.mission.over, null);
  assert.equal(G.build(S).won, false);
  assert.equal(S.day, 2);
});
test('power sets the undos, and Intel sets how many bridges can be planned', () => {
  for (const [power, undos] of [[0.8, 1], [1, 2], [1.4, 2], [1.5, 3]]) assert.equal(mission(power).S.mission.undos, undos);
  const { S, op } = mission(1);
  assert.equal(S.mission.cap, G.planLimit(S));
  S.tech = ['plans'];
  assert.equal(G.undos(S, op), 4);
  assert.equal(G.planLimit(withIntel(30)), 4);
});
// Two gaps that can both hold a planned bridge.
const pair = power => {
  for (;;) {
    const { S } = mission(power), m = Object.assign(S.mission, { cap: 4 }), gaps = m.p.sol.map((v, e) => e).filter(e => m.p.sol[e]);
    for (const a of gaps) for (const b of gaps) if (a !== b && m.p.edges[a].every(i => m.p.isl[i][2] >= 3) && !m.p.edges[a].some(i => m.p.edges[b].includes(i))) return { S, m, a, b };
  }
};
test('taking a planned bridge away costs an undo, but slips and crosses are free', () => {
  const { S, m, a, b } = pair(0.8);
  G.plan(S, a); G.plan(S, a); G.plan(S, a); // one, two, cross
  assert.deepEqual([m.plan[a], m.no.includes(a), m.undos], [undefined, true, 1]);
  G.plan(S, a); G.plan(S, a); // nothing, one
  G.plan(S, b);
  assert.deepEqual([m.plan, m.undos], [{ [a]: 1, [b]: 1 }, 1]);
  G.plan(S, a); G.plan(S, a); // two, cross: the bridge from earlier is gone
  assert.equal(m.undos, 0);
  G.plan(S, a); G.plan(S, a); // changed their mind: back to one
  assert.deepEqual([m.plan[a], m.undos], [1, 1]);
});
test('a second bridge planned beside a built one steps back to just the built one', () => {
  const { S, m, a } = pair(1);
  m.vals[a] = 1; // already built
  assert.ok(G.plan(S, a)); assert.equal(m.plan[a], 1);
  assert.ok(G.plan(S, a));
  assert.deepEqual([m.plan, m.no, m.vals[a], m.undos], [{}, [], 1, 2]);
});
test('a gap with no room left cannot be planned or marked', () => {
  const { S, m, a } = pair(1), [i] = m.p.edges[a];
  m.p.isl[i][2] = 0;
  assert.equal(G.room(m.p, G.withPlan(m), a), 0);
  assert.equal(G.plan(S, a), false);
  assert.deepEqual([m.plan, m.no], [{}, []]);
});
test('with no undos left, planned bridges stay but a slip can still be put right', () => {
  const { S, m, a, b } = pair(0.8);
  m.undos = 0;
  G.plan(S, a); G.plan(S, b);
  assert.ok(G.plan(S, a)); assert.equal(m.plan[a], 2);
  assert.ok(G.plan(S, a)); assert.deepEqual([m.plan[a], m.why], [1, 'undos']);
  assert.equal(G.takeBack(S, { e: b, n: 0, no: false }), false);
  assert.deepEqual([m.plan, m.undos], [{ [a]: 1, [b]: 1 }, 0]);
});
test('the Undo button is free for the last gap and costs for earlier ones', () => {
  const { S, m, a, b } = pair(1);
  const steps = [a, b].map(e => { const q = G.planStep(m, e); G.plan(S, e); return q; });
  assert.ok(G.takeBack(S, steps[1])); assert.equal(m.undos, 2);
  assert.ok(G.takeBack(S, steps[0])); assert.deepEqual([m.undos, m.plan], [1, {}]);
});
test('a full plan takes no more bridges, and never removes one by surprise', () => {
  const { S, m, a, b } = pair(1);
  m.cap = 2;
  G.plan(S, a); G.plan(S, b);
  assert.equal(G.plan(S, a), false);
  assert.deepEqual([m.plan, m.why, m.undos], [{ [a]: 1, [b]: 1 }, 'full', 2]);
  const c = m.p.edges.findIndex((q, e) => e !== a && e !== b && !blocked(m.p, G.withPlan(m), e) && q.every(i => m.p.isl[i][2] > count(m.p, G.withPlan(m), i)));
  if (c >= 0) { G.plan(S, c); assert.ok(m.no.includes(c) && G.plannedCount(m) === 2, 'crosses still work'); }
  G.build(S);
  if (!m.over) { assert.equal(G.plannedCount(m), 0); assert.equal(m.undos, 2); }
});
test('a cross from a full plan goes when the plan is built, and a chosen one stays', () => {
  for (let tries = 0, seen = 0; seen < 5; tries++) {
    assert.ok(tries < 200);
    const { S } = mission(3), m = S.mission, n = m.p.edges.length, free = e => G.room(m.p, G.withPlan(m), e) > 0;
    m.cap = 1; m.no = [];
    const mine = m.p.edges.findIndex((_, e) => free(e) && !m.p.sol[e]);
    if (mine < 0) continue;
    G.plan(S, mine); G.plan(S, mine); // a bridge, then a cross
    assert.deepEqual([m.no, m.plan], [[mine], {}]);
    const right = m.p.sol.findIndex(v => v > 0);
    G.plan(S, right);
    const extra = Array.from({ length: n }, (_, e) => e).find(e => e !== mine && e !== right && free(e));
    if (extra === undefined) continue;
    const before = G.planStep(m, extra);
    G.plan(S, extra); assert.ok(m.no.includes(extra)); assert.equal(m.why, 'full');
    const crossed = G.planStep(m, extra);
    G.takeBack(S, before); assert.ok(!m.no.includes(extra));
    G.takeBack(S, crossed); assert.ok(m.no.includes(extra));
    G.build(S); assert.ok(!m.over);
    assert.deepEqual([m.no, m.full], [[mine], []]);
    seen++;
  }
});
test('one wrong bridge fails the operation however strong you are', () => {
  const { S } = mission(3), e = wrongGap(S.mission);
  G.plan(S, e);
  const r = G.build(S);
  assert.equal(r.won, false);
  assert.deepEqual(S.mission.bad, [e]);
  assert.equal(r.hurt.length, 1);
  const T = mission(3).S; T.tech = ['medics'];
  assert.equal(G.abandon(T).hurt.length, 0);
});
test('an operation launched before the limits gets them when loaded', () => {
  const { S } = mission(1), m = S.mission;
  delete m.undos; delete m.cap; delete m.hot; m.spare = 1; m.misses = 1;
  G.migrate(S);
  assert.deepEqual([m.undos, m.cap], [2, G.planLimit(S)]);
  assert.ok(solve(S).won);
});
test('a plan can cover the whole board if the limit allows', () => {
  const { S } = mission(0.8), m = S.mission;
  m.cap = 99;
  m.p.sol.forEach((v, e) => { for (let k = 0; k < v; k++) assert.ok(G.plan(S, e)); });
  assert.deepEqual(G.withPlan(m), m.p.sol);
  assert.ok(m.vals.every(v => v === 0));
  assert.ok(G.build(S).won);
});
test('planning never overfills a platform or crosses another planned bridge', () => {
  for (let r = 0; r < 10; r++) {
    const { S } = mission(0.8), m = S.mission;
    for (let k = 0; k < 300; k++) {
      G.plan(S, Math.floor(Math.random() * m.vals.length));
      const all = G.withPlan(m);
      assert.ok(m.undos >= 0 && G.plannedCount(m) <= m.cap);
      m.p.isl.forEach((q, i) => assert.ok(count(m.p, all, i) <= q[2]));
      all.forEach((v, e) => assert.ok(v <= 2 && !(v && blocked(m.p, all, e))));
    }
  }
});
test('the report matches what changed', () => {
  const { S, op } = mission(0.8), { funds, rp } = S, crew = S.crew.length, r = solve(S);
  assert.equal(S.mission.over, r);
  assert.deepEqual([r.won, r.name, r.cash, r.before.Funds, r.after.Funds], [true, op.name, 100, funds, S.funds]);
  assert.equal(S.funds - funds, r.cash + r.income);
  assert.equal(S.rp - rp, r.rp + r.study);
  assert.equal(S.crew.length - crew, r.recruits.length);
});
test('story operations unlock with side wins, and a full chapter unlocks the next sector', () => {
  const S = built();
  G.setDept(S, 0, 0, 0); S.crew.forEach(c => { c.apt[0] = 6; }); G.assign(S, 0, 0, S.crew[0].id);
  const job = { kind: 'funds', name: 'Test', reward: 10, diff: 1 };
  const size = G.before(S, 1);
  for (let i = 0; i < size; i++) {
    const need = G.storyNeed(S);
    assert.equal(G.storyOp(S).locked, need);
    assert.equal(G.canLaunch(S, { ...G.storyOp(S), diff: 0.1, team: [] }), false);
    G.finishOp(S, job, true);
    G.finishOp(S, job, false);
    assert.equal(G.storyOp(S).locked, need - 1);
    while (G.storyOp(S).locked) G.finishOp(S, job, true);
    S.crew[0].hurt = 0; G.assign(S, 0, 0, S.crew[0].id); // the failed job wounded the only fighter
    assert.ok(G.canLaunch(S, { ...G.storyOp(S), diff: 0.1, team: [] }));
    const r = G.finishOp(S, G.storyOp(S), true);
    assert.equal(r.finale, i === size - 1);
  }
  assert.equal(G.storyOp(S), null);
  assert.deepEqual(G.steps(S).map(q => q.done), [true, true, false]);
  S.funds = 1e6;
  assert.ok(G.canOpen(S).ok);
});
test('a new sector brings settlers when its puzzle is solved', () => {
  const S = built(), n = S.crew.length, first = G.newGame(5);
  first.sectors[0].vals = [...first.sectors[0].p.sol];
  assert.equal(G.checkSector(first, 0).settlers, undefined, 'none for the first sector');
  S.story = G.before(S, 1); S.funds = 1e6;
  G.openSector(S);
  const s = S.sectors[1];
  s.vals = [...s.p.sol];
  assert.equal(G.checkSector(S, 1).settlers, 2);
  G.checkSector(S, 1);
  assert.equal(S.crew.length, n + 2, 'only once');
});
test('winning teaches everyone at work, and enough of it raises a grade', () => {
  const S = built(), [a, b, c] = S.crew, job = { kind: 'funds', name: 'Test', reward: 10, diff: 1 };
  const i = S.sectors[0].p.isl.findIndex(q => q[2] >= 2);
  G.setDept(S, 0, i, 2); G.assign(S, 0, i, a.id); G.assign(S, 0, i, b.id);
  a.apt[2] = 1; b.apt[2] = 1; b.hurt = 99;
  for (let k = 1; k < G.RULES.grow[1]; k++) assert.equal(G.finishOp(S, job, true).up.length, 0);
  G.finishOp(S, job, false);
  assert.equal(a.apt[2], 1);
  assert.deepEqual(G.finishOp(S, job, true).up, [{ name: a.name, dept: 2, grade: 2 }]);
  assert.deepEqual([a.apt[2], ...[a, b, c].map(q => Math.max(...q.xp))], [2, 0, 0, 0]);
});
const crowded = (free = 0, reward = 2) => {
  const S = built();
  while (S.crew.length < G.beds(S) + G.barracks(S) - free) S.crew.push(G.recruit(S));
  S.sectors[0].plats.forEach((_, i) => G.setDept(S, 0, i, i % 5));
  G.autoStaff(S);
  return { S, r: G.finishOp(S, { kind: 'crew', name: 'Test', reward, diff: 1 }, true) };
};
test('recruits with no room wait for a choice, and pay for passage if there is none', () => {
  const { S, r } = crowded(1, 3);
  assert.deepEqual([r.recruits.length, r.lost, r.cash, G.extras(S).length, S.extra.pay], [1, 2, 0, 2, G.passage(0)]);
  assert.equal(new Set([...S.crew, ...G.extras(S)].map(c => c.name)).size, S.crew.length + 2, 'names stay unique');
  assert.match(S.log[0].text, /1 recruit and 2 recruits you had no room for/);
  const back = JSON.parse(JSON.stringify(S)), funds = S.funds, size = S.crew.length;
  assert.ok(G.readSave(G.saveCode(S)).extra, 'a save keeps them');
  assert.equal(G.takePassage(S, G.extras(S)[0].id), G.passage(0));
  assert.equal(S.funds, funds + G.passage(0)); assert.equal(G.extras(S).length, 1);
  const income = G.totals(back).income; G.endDay(back);
  assert.deepEqual([back.funds, back.crew.length, back.extra], [funds + income + 2 * G.passage(0), size, undefined]);
});
test('a recruit can take the place of someone who is home and well', () => {
  const { S } = crowded(), [a, b] = G.extras(S), size = S.crew.length, funds = S.funds;
  const old = S.crew.find(c => G.postOf(S, c.id)), q = G.postOf(S, old.id), n = q.pl.crew.length;
  assert.equal(G.takeOn(S, a.id), false, 'still no room');
  old.hurt = 2; assert.equal(G.takeOn(S, a.id, old.id), false); old.hurt = 0;
  assert.equal(G.takeOn(S, a.id, 99999), false);
  assert.ok(G.takeOn(S, a.id, old.id));
  assert.equal(G.takeOn(S, a.id, S.crew[0].id), false, 'only once');
  assert.deepEqual([S.crew.length, S.funds, q.pl.crew.length, S.crew.includes(a), S.crew.includes(old)], [size, funds, n - 1, true, false]);
  S.crew.splice(S.crew.findIndex(c => !G.postOf(S, c.id)), 1); // room turns up
  assert.ok(G.takeOn(S, b.id)); assert.equal(S.extra, undefined);
});
test('every upgrade changes something', () => {
  for (const t of G.TECH) { const S = built(); S.rp = 1e6; const row = G.branch(t.in); S.tech = row.slice(0, row.indexOf(t)).map(q => q.id); const was = Object.keys(t.fx).map(k => G.bonus(S, k)); assert.ok(G.research(S, t.id)); Object.entries(t.fx).forEach(([k, v], i) => assert.ok(Math.abs(G.bonus(S, k) - was[i] - v) < 1e-9)); assert.equal(G.research(S, t.id), false); }
  const S = built(); G.setDept(S, 0, 0, 3); G.assign(S, 0, 0, S.crew[0].id);
  const was = G.output(S, S.sectors[0], 0); S.tech = ['nets', 'cranes'];
  assert.ok(Math.abs(G.output(S, S.sectors[0], 0) - was * 1.25) < 1e-9);
});
test('chapters and side wins vary within their spread, and always end with the finale', () => {
  const sizes = new Set(), needs = new Set(), all = G.CHAPTERS.flatMap(c => c.ops);
  assert.equal(new Set(all.map(o => o[0])).size, all.length);
  assert.ok(all.every(o => o[1]));
  for (let t = 0; t < 60; t++) G.newGame(5).chapters.forEach((c, k) => {
    sizes.add(c.ops.length);
    if (!k) c.need.forEach(n => needs.add(n));
    assert.equal(c.ops.at(-1), G.CHAPTERS[k].ops.length - 1);
    assert.ok(c.ops.every((o, i) => !i || o > c.ops[i - 1]));
    c.need.forEach(n => assert.ok(n >= 1 && Math.abs(n - G.RULES.sideNeed[k]) <= 2));
  });
  assert.deepEqual([...sizes].sort((a, b) => a - b), [8, 9, 10, 11, 12]);
  assert.deepEqual([...needs].sort(), [1, 2, 3, 4, 5]);
});
test('difficulty and progress climb steadily to the end, whatever the chapter sizes', () => {
  const S = G.newGame(5), total = G.before(S, 7);
  let diff = 0, tier = -1;
  for (; S.story < total; S.story++) {
    const { k } = G.stage(S);
    S.sectors[k] = { solved: true };
    const o = G.storyOp(S);
    assert.ok(o.diff > diff && G.tier(S) > tier); diff = o.diff; tier = G.tier(S);
  }
  assert.equal(diff, G.SECTORS[6].diff[1]);
  assert.equal(G.storyOp(S), null);
  assert.equal(G.tier(S), 7);
});
test('a campaign from before chapters varied keeps its progress', () => {
  for (const story of [0, 3, 9, 10, 25, 69, 70]) {
    const S = built();
    delete S.chapters; S.story = story; S.side = 2;
    G.migrate(S);
    const k = Math.floor(story / 10);
    assert.equal(G.before(S, Math.min(k, 7)) + story % 10, story);
    if (story < 70) { assert.equal(G.stage(S).i, story % 10); assert.equal(G.storyNeed(S), G.RULES.sideNeed[k]); }
    const same = JSON.stringify(S.chapters);
    assert.equal(JSON.stringify(G.migrate(S).chapters), same);
  }
});
test('fog appears from the second sector, and its puzzles can be solved', () => {
  const S = built();
  for (let d = 0; d < 40; d++) { G.rollOps(S); assert.ok(S.ops.every(o => !o.fog)); }
  S.sectors.push(S.sectors[0]);
  let seen = 0;
  for (let d = 0; d < 100; d++) { G.rollOps(S); seen += S.ops.filter(o => o.fog).length; }
  assert.ok(seen > 60 && seen < 150, `${seen} of 300`);
  S.sectors.pop();
  G.setDept(S, 0, 0, 0); S.crew[0].apt[0] = 6; G.assign(S, 0, 0, S.crew[0].id);
  assert.ok(G.startOp(S, { kind: 'funds', name: 'Test', reward: 100, n: 14, diff: 1, fog: 0.4 }));
  const m = S.mission;
  assert.ok(m.p.fog.length);
  assert.ok(solve(S).won);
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
test('beds of people who are coming back are not offered to others', () => {
  const S = built();
  G.setDept(S, 0, 0, 0);
  const pl = S.sectors[0].plats[0], cap = G.platforms(S).find(q => q.pl === pl).cap;
  for (const c of S.crew.slice(0, cap)) G.assign(S, 0, 0, c.id);
  while (G.idle(S).length < 2) S.crew.push(G.recruit(S));
  assert.equal(G.freeBeds(S), 0);
  const c = G.crewById(S, pl.crew[0]);
  pl.crew.shift(); c.hurt = 3; c.post = [0, 0, 0];
  assert.equal(G.freeBeds(S), 0);
  const idle = G.idle(S).length;
  G.postIdle(S);
  assert.equal(G.idle(S).length, idle);
  delete c.post;
  assert.equal(G.freeBeds(S), 1);
});
test('early recruits are mostly D or E, and improve', () => {
  const S = G.newGame(), share = f => Array.from({ length: 4000 }, () => Math.max(...G.recruit(S).apt)).filter(f).length / 4000;
  const e = share(x => x === 1);
  assert.ok(e > 0.15 && e < 0.35, `${e}`);
  assert.ok(share(x => x >= 4) < 0.04);
  S.story = G.before(S, 6);
  assert.equal(share(x => x === 1), 0);
  assert.ok(share(x => x >= 4) > 0.6);
});
test('a new game has one C, the rest D or E, and a recruiting job it can do', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const S = G.newGame(seed), best = S.crew.map(c => Math.max(...c.apt)).sort();
    assert.ok(best.at(-1) === 3 && best.at(-2) <= 2, `${best}`);
    assert.equal(S.ops[1].kind, 'crew');
    assert.ok(G.pickTeam(S, S.ops[1]));
    const s = S.sectors[0]; s.vals = [...s.p.sol]; G.checkSector(S, 0);
    G.setDept(S, 0, 0, 0); G.assign(S, 0, 0, S.crew[0].id);
    assert.ok(G.canLaunch(S, S.ops[1]));
  }
});
test('only operations with fog have it in their name', () => {
  const foggy = /\bfog|mist\b|murk/i, S = built();
  for (const n of [...G.CHAPTERS.flatMap(c => c.ops.map(o => o[0])), ...Object.values(G.SIDE).flat()]) assert.ok(!foggy.test(n), n);
  for (const n of Object.values(G.FOGGED).flat()) assert.ok(foggy.test(n), n);
  while (S.sectors.length < 3) S.sectors.push(structuredClone(S.sectors[0]));
  let fogs = 0;
  for (let i = 0; i < 300; i++) { G.rollOps(S); for (const o of S.ops) { fogs += !!o.fog; assert.ok(o.name); assert.equal(foggy.test(o.name), !!o.fog, o.name); } }
  assert.ok(fogs > 50);
});
test('a failed operation reports the reward it would have paid', () => {
  for (const [op, want] of [[{ kind: 'funds', reward: 130 }, { cash: 130, rp: 0, crew: 0 }], [{ kind: 'rp', reward: 16 }, { cash: 0, rp: 16, crew: 0 }],
    [{ kind: 'crew', reward: 2 }, { cash: 0, rp: 0, crew: 2 }], [{ kind: 'story', reward: 1, cash: 100 }, { cash: 100, rp: 0, crew: 1 }]]) {
    const S = built(), r = G.finishOp(S, { name: 'Test', diff: 1, ...op }, false);
    assert.deepEqual(r.missed, want); assert.deepEqual([r.cash, r.rp, r.recruits.length], [0, 0, 0]);
    const T = built(), w = G.finishOp(T, { name: 'Test', diff: 1, ...op }, true);
    assert.equal(w.missed, undefined); assert.deepEqual([w.cash, w.rp, w.recruits.length + w.lost], Object.values(want));
  }
});
const underAttack = () => {
  const S = built();
  S.story = G.before(S, 1); S.funds = 1e6;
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
  T.crew[0].hurt = 3; G.migrate(T);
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
  assert.equal(G.worth(3, guess), Math.round(guess * G.RULES.fundsPer));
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
test('a wounded Strike team can always rest its way back to work', () => {
  const S = built();
  G.setDept(S, 0, 0, 0);
  G.assign(S, 0, 0, S.crew[0].id);
  S.crew[0].hurt = 4; G.migrate(S);
  assert.equal(G.canLaunchAny(S), false);
  assert.equal(G.strikeHeal(S), 4);
  G.restUntilHealed(S);
  assert.equal(S.day, 5);
  assert.equal(G.totals(S).out[0], S.crew[0].apt[0]);
});

test('crew names share no words until the lists run out, and are always unique', () => {
  const S = G.newGame(1);
  const spread = n => { while (S.crew.length < n) S.crew.push(G.recruit(S)); return S.crew.map(c => c.name); };
  assert.equal(new Set(spread(90).flatMap(n => n.split(' '))).size, 180);
  assert.equal(new Set(spread(250)).size, 250);
});

test('the campaign can be won', () => {
  for (let i = 0; i < 3; i++) assert.ok(play(0.7).S.won);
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
  assert.deepEqual(G.transfer(S, first, 0), { moved: [], swapped: [], stuck: [], resting: [] }, 'already there');
  G.transfer(S, [next], 2);
  assert.deepEqual(G.transfer(S, [next], 0), { moved: [next], swapped: [ids[0]], stuck: [], resting: [] });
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
  S.crew[0].hurt = 2; G.migrate(S);
  assert.deepEqual(G.baseWhenFull(S), { out, power }, 'wounds do not lower the estimate');
});

test('a save code restores the same game and rejects anything else', () => {
  const S = G.newGame(3), s = S.sectors[0];
  s.vals = [...s.p.sol]; G.checkSector(S, 0); G.setDept(S, 0, 0, 0); G.fill(S, 0, 0); G.rollOps(S);
  const code = G.saveCode(S), back = G.readSave(` ${code.slice(0, 50)}\n${code.slice(50)} `);
  assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(S)));
  const bad = structuredClone(S); bad.ops[0].name = '<img src=x onerror=alert(1)>';
  for (const q of ['', 'hello', code.slice(0, -40), G.saveCode({ v: 1 }), G.saveCode({ ...S, v: 1 }), G.saveCode(bad)]) assert.equal(G.readSave(q), null);
});

// A base whose whole Intel output is exactly n, from one platform.
const withIntel = n => {
  const S = built();
  G.setDept(S, 0, 0, 1);
  S.crew[0].apt[1] = n; G.assign(S, 0, 0, S.crew[0].id);
  assert.equal(G.totals(S).out[1], n);
  return S;
};
test('only Strike makes power', () => {
  const S = withIntel(300);
  assert.equal(G.totals(S).power, 0);
  G.setDept(S, 0, 1, 0); G.assign(S, 0, 1, S.crew[1].id);
  assert.equal(G.totals(S).power, S.crew[1].apt[0]);
});
test('Intel levels add side operations, warning and spare moves', () => {
  const none = withIntel(1), all = withIntel(G.INTEL.at(-1).at), sum = key => G.INTEL.reduce((n, l) => n + (l.fx[key] || 0), 0);
  assert.deepEqual([G.intelLevel(4), G.intelLevel(5), G.intelLevel(999)], [0, 1, G.INTEL.length]);
  G.rollOps(none); G.rollOps(all);
  assert.deepEqual([none.ops.length, all.ops.length], [3, 3 + sum('scouts')]);
  assert.equal(G.raidWarning(all) - G.raidWarning(none), sum('warn'));
  assert.equal(G.raidSpare(all, { diff: 9 }) - G.raidSpare(none, { diff: 9 }), sum('raidMoves'));
});
test('well-paid jobs need Intel, and pay more for the same work', () => {
  const none = withIntel(1), all = withIntel(300);
  let good = 0, jobs = 0;
  for (let d = 0; d < 150; d++) {
    G.rollOps(none); G.rollOps(all);
    assert.ok(none.ops.every(o => !o.good));
    jobs += all.ops.length; good += all.ops.filter(o => o.good).length;
    for (const o of all.ops) if (o.kind === 'funds') assert.ok(o.good ? o.reward >= G.sideReward('funds', 0, G.RULES.sideMin) * G.RULES.goodPay : o.reward <= G.sideReward('funds', 0, G.RULES.sideMax));
  }
  assert.ok(Math.abs(good / jobs - 0.45) < 0.08, `${good} of ${jobs}`);
});

test('the Intel number is exactly how many bridges can be planned', () => {
  for (const [out, intel] of [[4, 1], [5, 2], [12, 3], [25, 4], [999, 11]]) assert.equal(G.planLimit(withIntel(out)), intel);
  const { S } = mission(1);
  assert.equal(S.mission.cap, G.planLimit(S));
  assert.deepEqual([G.intelAt(0), G.intelAt(2.5), G.intelAt(12), G.intelAt(999)], [0, 0.5, 2, 10]);
});
test('Intel platforms share out the whole base’s Intel', () => {
  const S = withIntel(12), s = S.sectors[0], out = i => G.output(S, s, i);
  assert.equal(G.platWorth(S, s, 0, 1, out(0)), 2);
  const j = s.plats.findIndex((q, i) => i && G.matching(s, i) === 0 && !s.p.edges.some((e, k) => s.vals[k] && e.includes(0) && e.includes(i)));
  G.setDept(S, 0, j, 1); S.crew[1].apt[1] = 13; G.assign(S, 0, j, S.crew[1].id);
  assert.equal(G.planLimit(S), 4);
  const sum = G.platWorth(S, s, 0, 1, out(0)) + G.platWorth(S, s, j, 1, out(j));
  assert.ok(sum > 2.79 && sum <= 3.001, String(sum));
});
test('with no Intel crew an operation can still be won one bridge at a time', () => {
  const { S } = mission(1), m = S.mission; m.cap = 1;
  m.p.sol.forEach((v, e) => { for (let k = 0; k < v; k++) { assert.ok(G.plan(S, e)); G.build(S); } });
  assert.equal((S.mission?.over && S.mission.over.won) ?? S.report?.won, true);
});

test('an old report keeps what it showed on the day', () => {
  const S = built(), r = G.finishOp(S, { kind: 'crew', name: 'Test', reward: 2, diff: 1 }, true);
  const kept = JSON.parse(JSON.stringify(S.log[0].report));
  assert.deepEqual(kept, JSON.parse(JSON.stringify(r)));
  assert.equal(kept.after.Intel, G.planLimit(S));
  const c = G.crewById(S, r.recruits[0]); c.apt = [6, 6, 6, 6, 6];
  assert.deepEqual(S.log[0].report.joined, kept.joined);
  S.rp = 1e6; G.research(S, 'suits');
  assert.equal(S.log[0].report, undefined);
  for (let i = 0; i < 40; i++) G.finishOp(S, { kind: 'funds', name: 'Test', reward: 2, diff: 1 }, true);
  assert.equal(S.log.length, 30);
  assert.ok(G.readSave(G.saveCode(S)));
});

test('a few Medical crew are enough to save the first day of healing', () => {
  for (const [out, days] of [[0, 4], [5, 4], [6, 3], [24, 3], [25, 2], [60, 1], [500, 1]]) {
    const S = built(); G.setDept(S, 0, 0, 4);
    S.crew[0].apt[4] = out; G.assign(S, 0, 0, S.crew[0].id);
    assert.equal(G.totals(S).heal, days, `${out} healing`);
  }
});

test('half wins left by simulating become whole ones, and a win wounds nobody', () => {
  const S = built(); S.side = 1.5;
  assert.equal(G.migrate(S).side, 2);
  G.setDept(S, 0, 0, 0); G.assign(S, 0, 0, S.crew[0].id);
  assert.deepEqual(G.finishOp(S, { kind: 'funds', name: 'Test', reward: 2, diff: 1 }, true).hurt, []);
  assert.equal(S.side, 3);
});

// A Strike platform with n crew at work.
const squad = n => {
  const S = built(), i = S.sectors[0].p.isl.findIndex(q => q[2] >= n);
  G.setDept(S, 0, i, 0);
  S.crew.slice(0, n).forEach(c => G.assign(S, 0, i, c.id));
  return { S, i, pl: S.sectors[0].plats[i], fail: () => G.finishOp(S, { kind: 'funds', name: 'Test', reward: 2, diff: 1 }, false) };
};
test('wounded crew rest in the barracks and go back when they heal', () => {
  const { S, i, fail } = squad(2), pl = S.sectors[0].plats[i], full = G.baseWhenFull(S);
  fail();
  const c = S.crew.find(q => q.hurt);
  assert.deepEqual([pl.crew.length, pl.crew.includes(c.id), G.away(S, 0, i).length], [1, false, 1]);
  assert.deepEqual(G.baseWhenFull(S), full);
  assert.ok(!G.idle(S).includes(c));
  assert.equal(G.assign(S, 0, i, c.id), false);
  assert.deepEqual(G.transfer(S, [c.id], 0).resting, [c.id]);
  G.autoStaff(S); G.postIdle(S);
  assert.ok(!pl.crew.includes(c.id));
  pl.crew = pl.crew.slice(0, 1);
  while (c.hurt) G.endDay(S);
  assert.ok(pl.crew.includes(c.id));
  assert.equal(c.post, undefined);
});
test('healed crew stay in the barracks if their bed is taken or the job has changed', () => {
  for (const spoil of ['bed', 'job']) {
    const { S, i, fail } = squad(2), pl = S.sectors[0].plats[i], cap = S.sectors[0].p.isl[i][2];
    fail();
    const c = S.crew.find(q => q.hurt);
    if (spoil === 'job') G.setDept(S, 0, i, 2);
    else while (pl.crew.length < cap) { const q = G.recruit(S); S.crew.push(q); G.assign(S, 0, i, q.id); }
    while (c.hurt) G.endDay(S);
    assert.ok(!pl.crew.includes(c.id) && G.idle(S).includes(c), spoil);
    assert.ok(pl.crew.length <= cap);
  }
});
test('wounded crew in an older save move to the barracks', () => {
  const { S, i } = squad(2), c = S.crew[0];
  c.hurt = 2;
  G.migrate(S); G.migrate(S);
  assert.ok(!S.sectors[0].plats[i].crew.includes(c.id));
  assert.deepEqual([G.strikeHeal(S), G.away(S, 0, i)], [2, [c]]);
  G.restUntilHealed(S);
  assert.ok(S.sectors[0].plats[i].crew.includes(c.id));
});

// A base with ten all-round crew at work, two each in every department, and one job for them.
const crewed = (team, kind = 'funds') => {
  const S = built(), s = S.sectors[0], big = [0, 1, 2, 3, 4];
  s.p.isl.forEach(q => { q[2] = 3; });
  while (S.crew.length < 10) S.crew.push(G.recruit(S));
  S.crew.forEach(c => { c.apt = [3, 3, 3, 3, 3]; });
  for (let d = 0; d < 5; d++) { G.setDept(S, 0, big[d], d); for (const c of S.crew.slice(2 * d, 2 * d + 2)) assert.ok(G.assign(S, 0, big[d], c.id)); }
  G.endDay(S);
  return { S, big, ids: S.crew.map(c => c.id), op: { kind, name: 'Test', reward: 10, n: 10, diff: 1, team } };
};
test('a team has to have the right people, all different and all ready', () => {
  const { S, op, ids } = crewed([[[2, 4]], [[0, 3], [4, 4]]]), [a, b, c] = ids;
  assert.equal(G.pickTeam(S, op), null);
  assert.equal(G.canLaunch(S, op), false);
  Object.assign(G.crewById(S, a), { apt: [3, 1, 4, 1, 4] });
  assert.equal(G.pickTeam(S, op), null, 'one person cannot fill two places');
  G.crewById(S, b).apt[2] = 4;
  assert.deepEqual(G.pickTeam(S, op), [b, a]);
  for (const bad of [[], [b], [a, b], [a, a], [b, c], [b, a, c], [b, 999]]) assert.equal(G.startOp(S, op, bad), false);
  G.crewById(S, a).out = 1;
  assert.equal(G.startOp(S, op, [b, a]), false);
  delete G.crewById(S, a).out;
  assert.ok(G.startOp(S, op, [b, a]));
});
test('a team leaves its posts, makes nothing while away, and comes back to them', () => {
  for (const [kind, days] of [['funds', 2], ['story', 4]]) for (const won of [true, false]) {
    const { S, op, ids, big } = crewed([[[2, 3]], [[0, 3]]], kind), team = [ids[4], ids[0]], before = G.totals(S).out, expect = G.without(S, team);
    const r = G.finishOp(S, op, won, team), away = team.map(id => G.crewById(S, id));
    assert.deepEqual(away.map(c => c.out), [days, days]);
    assert.deepEqual([G.totals(S).power, r.study], [expect.power, expect.study]);
    assert.deepEqual([G.totals(S).out[0], G.totals(S).out[2]], [before[0] / 2, before[2] / 2]);
    assert.ok(!G.idle(S).some(c => team.includes(c.id)) && !G.assign(S, 0, big[0], team[0]));
    for (let d = 0; d < days; d++) G.endDay(S);
    assert.ok(away.every(c => !c.out));
    const hurt = away.filter(c => c.hurt);
    assert.equal(hurt.length, won ? 0 : 1);
    if (!won) { assert.ok(!S.crew.some(c => c.hurt && !team.includes(c.id))); assert.equal(hurt[0].hurt, r.heal); for (let d = 0; d < r.heal; d++) G.endDay(S); }
    assert.deepEqual(G.totals(S).out, before);
  }
});
test('looking at what a team would cost changes nothing', () => {
  const { S, ids } = crewed([]), was = JSON.stringify(S);
  assert.ok(G.without(S, ids.slice(0, 2)).power < G.totals(S).power);
  assert.equal(JSON.stringify(S), was);
});
test('changing department costs a day, but not a first job, a change of mind or a move within one', () => {
  const { S, big, ids } = crewed([]), s = S.sectors[0], [a] = ids, lab = () => G.output(S, s, big[2]), full = lab();
  G.assign(S, 0, big[2], a);
  assert.equal(lab(), full);
  G.assign(S, 0, big[0], a);
  assert.equal(G.settling(G.crewById(S, a), 0), false, 'back the same day');
  G.assign(S, 0, big[2], a); G.endDay(S);
  assert.equal(lab(), full * 1.5);
  const c = G.recruit(S); S.crew.push(c); G.unassign(S, ids[9]);
  G.assign(S, 0, big[4], c.id);
  assert.equal(G.settling(c, 4), false, 'first job');
  G.setDept(S, 0, big[1], 3);
  assert.equal(G.output(S, s, big[1]), 0, 'a platform that changes takes its crew with it');
  const xp = G.crewById(S, ids[2]).xp[3];
  G.finishOp(S, { kind: 'funds', name: 'Test', reward: 1, diff: 1 }, true);
  assert.equal(G.crewById(S, ids[2]).xp[3], xp);
});
test('a win teaches the team the skills they went for, and keeps other experience', () => {
  const { S, op, ids } = crewed([[[2, 3], [4, 3]]]), c = G.crewById(S, ids[0]);
  c.xp = [5, 0, G.RULES.grow[3] - G.RULES.teamXp, 0, 0];
  const r = G.finishOp(S, op, true, [c.id]);
  assert.deepEqual([c.apt[2], c.xp], [4, [5, 0, 0, 0, G.RULES.teamXp]]);
  assert.ok(r.up.some(u => u.name === c.name && u.dept === 2));
});
test('teams get bigger and better, and story teams never change', () => {
  const S = G.newGame(11);
  const first = G.laterOps(S), top = t => Math.max(...G.rollTeam('story', t, 0.7).flat().map(q => q[1]));
  assert.deepEqual(G.laterOps(S), first);
  assert.deepEqual([G.rollTeam('funds', 0).length, G.rollTeam('funds', 6.9).length, G.rollTeam('story', 0).length, G.rollTeam('story', 6.9).length], [2, 4, 3, 6]);
  assert.deepEqual([top(0), top(6.9)], [2, 6]);
  assert.equal(first.length, S.chapters[0].ops.length - 1);
  for (let k = 0; k < 7; k++) for (const o of (S.story = G.before(S, k), G.laterOps(S))) {
    assert.equal(o.team.filter(p => p.length === 2).length, G.RULES.bothFrom.filter(f => k >= f).length);
    for (const p of o.team) { assert.ok(p.every(([d, g]) => d >= 0 && d < 5 && g >= 2 && g <= 6)); assert.equal(new Set(p.map(q => q[0])).size, p.length); }
  }
  const next = first[0]; S.story = 1; S.sectors[0].solved = true;
  assert.deepEqual(G.storyOp(S).team, next.team);
});
test('a save from before teams still works', () => {
  const S = built(); G.setDept(S, 0, 0, 0); G.setDept(S, 0, 1, 2);
  S.crew[0].apt[0] = 4; G.assign(S, 0, 0, S.crew[0].id); G.assign(S, 0, 1, S.crew[1].id);
  S.crew.forEach((c, i) => { c.xp = i; delete c.job; }); S.ops.forEach(o => { delete o.team; });
  G.migrate(S);
  assert.deepEqual(S.crew[1].xp, [0, 0, 1, 0, 0]);
  assert.ok(S.ops.every(o => o.team.length) && G.canLaunchAny(S));
  assert.equal(G.totals(S).out[0], 4);
  const same = JSON.stringify(S); G.migrate(S); assert.equal(JSON.stringify(S), same);
});

test('each branch of the research tree is bought in order, and nothing is shut off', () => {
  assert.equal(G.BRANCHES.flatMap(b => G.branch(b.id)).length, G.TECH.length);
  const S = built(); S.rp = 1e6;
  for (const b of G.BRANCHES) {
    const row = G.branch(b.id);
    assert.ok(row.length && row.every((t, i) => !i || t.rp > row[i - 1].rp), b.id);
    for (const t of row.slice(1)) assert.equal(G.research(S, t.id), false, 'not before the one in front');
    S.rp = row[0].rp - 1; assert.equal(G.research(S, row[0].id), false); S.rp = 1e6;
  }
  for (const t of G.TECH) { const rp = S.rp; assert.ok(G.research(S, t.id)); assert.equal(S.rp, rp - t.rp); assert.equal(G.research(S, t.id), false); }
  assert.equal(S.tech.length, G.TECH.length);
});

test('experience past the next grade in a converted save becomes the grade', () => {
  const S = built(), c = S.crew[0]; G.setDept(S, 0, 0, 1); G.assign(S, 0, 0, c.id);
  c.apt[1] = 1; c.xp = 9;
  G.migrate(S);
  assert.deepEqual([c.apt[1], c.xp], [2, [0, 0, 0, 0, 0]]);
});

test('teams are away a day more or less than usual, and story days stay the same', () => {
  const seen = { side: new Set(), story: new Set() };
  for (let seed = 1; seed < 40; seed++) {
    const S = built(); S.seed = seed; G.rollOps(S);
    S.ops.forEach(o => seen.side.add(G.awayFor(S, o)));
    const later = G.laterOps(S).map(o => G.awayFor(S, o)); later.forEach(d => seen.story.add(d));
    S.story++; assert.equal(G.awayFor(S, G.storyOp(S)), later[0]);
  }
  assert.deepEqual([...seen.side].sort(), [1, 2, 3]); assert.deepEqual([...seen.story].sort(), [3, 4, 5]);
});

test('each department has a branch, and a hospital ship brings story teams home sooner', () => {
  assert.deepEqual(G.BRANCHES.map(b => b.name), G.DEPTS.map(d => d.name));
  const S = built(), side = S.ops[0], was = [G.awayFor(S, G.storyOp(S)), G.awayFor(S, side)];
  S.tech = G.branch('medical').map(t => t.id);
  assert.deepEqual([G.awayFor(S, G.storyOp(S)), G.awayFor(S, side)], [was[0] - 1, was[1]]);
});
test('attacks start in the first sector after enough story wins, and come more often from the second', () => {
  const gap = (sectors, story) => {
    const S = built();
    for (let k = 1; k < sectors; k++) S.sectors.push({ ...S.sectors[0] });
    S.story = story; S.raid = null; G.endDay(S); return S.raid && S.raid.day - S.day;
  };
  assert.equal(gap(1, G.RULES.raidFrom - 1), null);
  const slow = Array.from({ length: 60 }, () => gap(1, G.RULES.raidFrom)), fast = Array.from({ length: 60 }, () => gap(2, 12));
  assert.ok(Math.min(...slow) > Math.max(...fast), `${slow} ${fast}`);
  assert.equal(Math.max(...slow) - Math.min(...slow), G.RULES.raidSlow[1] - G.RULES.raidSlow[0]);
});

test('records count wins, failures and wounds, and veterans are spared unless the whole team are', () => {
  const S = built(), team = S.crew.slice(0, 3), ids = team.map(c => c.id), op = { ...S.ops[0], team: ids.map(() => [[0, 1]]) };
  const back = () => S.crew.forEach(c => { c.hurt = 0; delete c.out; });
  team[0].rec.won = G.RULES.veteran - 1;
  assert.equal(G.veteran(team[0]), false);
  G.finishOp(S, op, true, ids); assert.deepEqual([S.log[0].report.vets, team[1].rec.won], [[team[0].name], 1]);
  for (let n = 1; n <= 30; n++) { back(); G.finishOp(S, op, false, ids); assert.equal(team[0].hurt, 0); assert.equal(team[0].rec.lost, n); }
  assert.equal(team[1].rec.hurt + team[2].rec.hurt, 30);
  team.forEach(c => { c.rec.won = G.RULES.veteran; }); back(); G.finishOp(S, op, false, ids);
  assert.equal(team.filter(c => c.hurt).length, 1);
  delete team[1].rec; S.log = [{ day: 1, report: { won: true, team: [team[1].name], hurt: [] } }, { day: 1, report: { won: false, team: [team[1].name], hurt: [team[1].name] } }, { day: 2 }];
  G.migrate(S); assert.deepEqual(team[1].rec, { won: 1, lost: 1, hurt: 1 });
});

test('the difficulty label counts size, fog, Intel and undos', () => {
  const S = G.newGame(4), { medium, hard } = G.RULES.rate, op = (n, more = {}) => ({ n, diff: 1000, fog: 0, ...more });
  const help = G.planLimit(S) + G.undos(S, op(1)), rate = (n, more) => G.hardness(S, op(n, more));
  assert.deepEqual([medium - 1, medium, hard - 1, hard].map(q => rate(q + help)), [0, 1, 1, 2]);
  assert.ok(rate(hard - 1 + help, { fog: 0.4 }) > rate(hard - 1 + help), 'fog makes it harder');
  assert.ok(rate(hard + help, { diff: 0 }) < rate(hard + help), 'more undos make it easier');
  const base = withIntel(30);
  const more = G.planLimit(base); assert.ok(more > 1);
  assert.equal(G.hardness(base, op(hard + more + G.undos(base, op(1)))), 2);
  assert.equal(G.hardness(base, op(hard - 1 + more + G.undos(base, op(1)))), 1);
});
