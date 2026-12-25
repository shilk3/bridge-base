import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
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
  return { S, op, started: G.startOp(S, op) };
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
  assert.ok(place(S, wrongGap(S.mission), 1).miss);
  assert.ok(solve(S).won);
  assert.equal(S.crew.filter(c => c.hurt).length, 1);
});
test('operations below the minimum power cannot be launched', () => assert.equal(mission(0.7).started, false));
test('simulating pays part of the reward, and never works on the story', () => {
  const { S } = mission(0.7), op = { kind: 'funds', name: 'Test', reward: 100, diff: 0.001 };
  let r, funds, income;
  do { funds = S.funds; income = G.totals(S).income; r = G.simulate(S, op); } while (!r.won);
  assert.equal(S.funds, funds + 50 + income);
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

test('the campaign can be won', () => {
  for (let i = 0; i < 3; i++) assert.ok(play().S.won);
});
