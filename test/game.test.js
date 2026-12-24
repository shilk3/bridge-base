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
  const S = built(), s = S.sectors[0], e = s.vals.findIndex(v => v === 2) >= 0 ? s.vals.indexOf(2) : s.vals.indexOf(1);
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

test('the campaign can be won', () => {
  for (let i = 0; i < 10; i++) assert.ok(play().S.won);
});
