// Prints how long the bot takes and what its base looks like. Run after changing numbers.
import { play } from './bot.js';
import { beds, totals } from '../js/game.js';
const runs = Array.from({ length: 40 }, () => play());
const days = runs.map(r => r.S.day).sort((a, b) => a - b);
console.log('won', runs.filter(r => r.S.won).length, 'of', runs.length);
console.log('days: min', days[0], 'median', days[20], 'max', days[39]);
for (const { S, marks } of runs.slice(0, 5)) console.log('sectors opened on day', marks.join(' '), '| crew', S.crew.length, 'beds', beds(S), 'power', totals(S).power, 'outputs', totals(S).out.join('/'), 'funds', S.funds, 'tech', S.tech.length);
