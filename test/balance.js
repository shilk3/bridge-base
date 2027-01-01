// Prints how long the bot takes and what its base looks like. Run after changing numbers.
// Usage: node test/balance.js [chance of solving a puzzle] [campaigns]
import { play } from './bot.js';
import { SECTORS, TECH, beds, totals, veteran } from '../js/game.js';
const N = +process.argv[3] || 15, runs = Array.from({ length: N }, () => play(+process.argv[2] || 0.8));
const mean = f => Math.round(runs.reduce((a, r) => a + f(r), 0) / N);
console.log('won', runs.filter(r => r.S.won).length, 'of', N, '| average days', mean(r => r.S.day));
console.log('puzzles:', ['base', 'story', 'side', 'raid'].map(q => `${q} ${mean(r => r.tally[q])}`).join(', '), '| total', mean(r => r.tally.base + r.tally.story + r.tally.side + r.tally.raid), '| days with nothing to launch', mean(r => r.tally.stuck), '| days a story operation waited for a team', mean(r => r.tally.noTeam));
console.log('upgrades bought by the end:', mean(r => r.S.tech.length), 'of', TECH.length, '| research earned, as a share of the whole tree:', Math.round(mean(r => r.S.rp + TECH.reduce((n, t) => r.S.tech.includes(t.id) ? n + t.rp : n, 0)) / TECH.reduce((n, t) => n + t.rp, 0) * 100) + '%');
console.log('crew who are veterans by the end:', mean(r => r.S.crew.filter(veteran).length / r.S.crew.length * 100) + '%');
console.log('average day each sector opens:', SECTORS.slice(1).map((_, i) => mean(r => r.marks[i])).join(' '));
for (const { S } of runs.slice(0, 4)) console.log('crew', S.crew.length, 'beds', beds(S), 'power', totals(S).power, 'outputs', totals(S).out.join('/'), 'funds', S.funds, 'research', Math.round(S.rp), 'tech', S.tech.length);
