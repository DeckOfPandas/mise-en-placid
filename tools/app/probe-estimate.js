// Shows what the estimate says through one recorded roast: node tools/app/probe-estimate.js <roast.json>
//   node tools/app/probe-estimate.js tests/fixtures/probe/half-ham.json
//
// The file has "readings", each [seconds from the first reading, core °C, oven air °C], and "targetC".
// With "reachedAtMin", when the core really got there, each estimate also says how far its point is from it.
// One line every 5 minutes: the state and, for an estimate, the point and the range, in minutes from the first reading.
import { readFileSync } from 'node:fs';
import { estimate } from '../../js/model/estimate.js';

const [path] = process.argv.slice(2);
if (!path) {
  console.error('usage: node tools/app/probe-estimate.js <roast.json>');
  process.exit(2);
}
const roast = JSON.parse(readFileSync(path, 'utf8'));
const { readings, targetC, reachedAtMin } = roast;
const one = (n) => n.toFixed(1), signed = (n) => (n < 0 ? '−' : '+') + one(Math.abs(n));

console.log(`${roast.name ?? path}: ${readings.length} readings, aiming at ${targetC}°`
  + (reachedAtMin == null ? '' : `, reached at minute ${reachedAtMin}`));
console.log(' min  state      point  range');
for (let m = 0; m <= Math.floor(Math.max(...readings.map((r) => r[0])) / 60); m += 5) {
  const e = estimate(readings, m * 60, targetC);
  let line = String(m).padStart(4) + '  ' + e.state.padEnd(9);
  if (e.state === 'estimate') {
    line += `  ${one(e.point).padStart(5)}  ${one(e.lo)} to ${one(e.hi)}`;
    if (reachedAtMin != null) line += `  (${signed(e.point - reachedAtMin)} from ${reachedAtMin})`;
  }
  if (e.state === 'noReading') line += `  last reading ${e.lastCore}° at minute ${one(e.lastAt)}`;
  console.log(line.trimEnd());
}
