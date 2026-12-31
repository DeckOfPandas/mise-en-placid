// The probe's estimate of when a roast reaches its take-out temperature: three real roasts, minute by minute,
// then made-up readings for each rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estimate } from '../../js/model/estimate.js';

const ROASTS = ['turkey-crown', 'half-ham', 'whole-ham']
  .map((f) => ({ file: f, ...JSON.parse(readFileSync(new URL(`../fixtures/probe/${f}.json`, import.meta.url), 'utf8')) }));

// The function's own answer at every whole minute of a roast's readings.
const minutes = (r) => Array.from({ length: Math.floor(r.readings.at(-1)[0] / 60) + 1 }, (_, m) => ({ m, ...estimate(r.readings, m * 60, r.targetC) }));
const estimates = (r) => {
  const est = minutes(r).filter((o) => o.state === 'estimate');
  assert.ok(est.length > 30, `expected ${r.file} to have estimates to check, and it has ${est.length}`);
  return est;
};

for (const r of ROASTS) {
  test(`${r.file}: every minute matches the reference`, () => {
    assert.ok(r.expected.length >= 100 && r.expected.some((e) => e.state === 'estimate'), 'expected a list with estimates in it');
    for (const e of r.expected) {
      const got = estimate(r.readings, e.atMin * 60, r.targetC);
      assert.equal(got.state, e.state, `state at minute ${e.atMin}`);
      if (e.state !== 'estimate') continue;
      for (const k of ['point', 'lo', 'hi']) assert.ok(Math.abs(got[k] - e[k]) <= 0.2, `expected ${k} at minute ${e.atMin} within 0.2 of ${e[k]}, and it is ${got[k]}`);
    }
  });

  test(`${r.file}: once an estimate is given, it is never too early again`, () => {
    const all = minutes(r), first = estimates(r)[0].m;
    assert.deepEqual(all.filter((o) => o.m > first && o.state === 'tooEarly').map((o) => o.m), []);
  });

  test(`${r.file}: the time it reached its temperature is inside every range`, () => {
    for (const o of estimates(r)) assert.ok(o.lo <= r.reachedAtMin && r.reachedAtMin <= o.hi, `expected ${r.reachedAtMin} between ${o.lo} and ${o.hi} at minute ${o.m}`);
  });

  test(`${r.file}: the point is never more than 8 minutes out, and never more than 4 in the last 15`, () => {
    const est = estimates(r), late = est.filter((o) => o.m >= r.reachedAtMin - 15);
    assert.ok(late.length >= 10, `expected estimates in the last 15 minutes, and there are ${late.length}`);
    for (const o of est) assert.ok(Math.abs(o.point - r.reachedAtMin) <= 8, `expected ${o.point} at minute ${o.m} within 8 of ${r.reachedAtMin}`);
    for (const o of late) assert.ok(Math.abs(o.point - r.reachedAtMin) <= 4, `expected ${o.point} at minute ${o.m} within 4 of ${r.reachedAtMin}`);
  });

  test(`${r.file}: the first estimate comes at least 35 minutes before`, () => {
    const first = estimates(r)[0].m;
    assert.ok(first <= r.reachedAtMin - 35, `expected the first estimate, at minute ${first}, 35 minutes before ${r.reachedAtMin}`);
  });
}

// A made-up roast: a reading every 15 seconds for `mins` minutes, the core closing on steady oven air at `rate` a minute.
const madeUp = ({ mins, air = 180, from = 10, rate = 0.004, every = 15 }) =>
  Array.from({ length: Math.floor(mins * 60 / every) + 1 }, (_, i) => [i * every, air - (air - from) * Math.exp(-rate * i * every / 60), air]);
const withAir = (readings, air) => readings.map(([t, c]) => [t, c, air]);
// A core climbing in a straight line to `to` at the last reading.
const climb = ({ mins, to, slope, air }) => Array.from({ length: mins * 4 + 1 }, (_, i) => [i * 15, to - slope * (mins - i / 4), air]);
const state = (...args) => estimate(...args).state;
// This one reaches 65° at about minute 98.
const hour = madeUp({ mins: 60 });

test('under 12 minutes of readings is too early, and so is under 14: the two minutes before need 12 of their own', () => {
  assert.equal(state(madeUp({ mins: 11.75 }), 705, 65), 'tooEarly');
  assert.equal(state(madeUp({ mins: 13.75 }), 825, 65), 'tooEarly');
  assert.equal(state(madeUp({ mins: 14 }), 840, 65), 'estimate');
});

test('five readings in the 20 minutes is too early, and six is not', () => {
  // A reading every 4 minutes puts five in the window a minute ago, across 16 minutes. Every 3 minutes puts seven.
  assert.equal(state(madeUp({ mins: 40, every: 240 }), 2400, 65), 'tooEarly');
  assert.equal(state(madeUp({ mins: 42, every: 180 }), 2520, 65), 'estimate');
});

test('a core that is not rising is too early', () => {
  const flat = hour.map(([t, , a]) => [t, 40, a]), falling = hour.map(([t, , a]) => [t, 60 - t / 600, a]);
  assert.equal(state(hour, 3600, 65), 'estimate');
  assert.equal(state(flat, 3600, 65), 'tooEarly');
  assert.equal(state(falling, 3600, 65), 'tooEarly');
  // Ten minutes short of 65° on both methods: at 0.02° a minute that is an estimate, at 0.005° the line has no answer.
  assert.equal(state(climb({ mins: 30, to: 64.8, slope: 0.02, air: 68 }), 1800, 65), 'estimate');
  assert.equal(state(climb({ mins: 30, to: 64.95, slope: 0.005, air: 68 }), 1800, 65), 'tooEarly');
});

test('a curve that puts the core past the target, with the last reading under it, answers "now"', () => {
  const dipped = madeUp({ mins: 100 }).map((r, i, all) => (i === all.length - 1 ? [r[0], 64.9, r[2]] : r));
  const got = estimate(dipped, 6000, 65);
  assert.equal(got.state, 'estimate');
  assert.ok(got.lo < 97 && got.point < 100, `expected the line's answer before now, and the range is from ${got.lo} around ${got.point}`);
  assert.equal(got.hi, 103);
});

test('oven air within 2° of the target is too early', () => {
  // The core is heading for 68° and passes 65° at about minute 55.
  const slow = madeUp({ mins: 45, air: 68, from: 20, rate: 0.05 });
  assert.equal(state(slow, 2700, 65), 'estimate');
  assert.equal(state(withAir(slow, 67.5), 2700, 65), 'estimate');
  assert.equal(state(withAir(slow, 67), 2700, 65), 'tooEarly');
  assert.equal(state(withAir(slow, 66), 2700, 65), 'tooEarly');
});

test('241 seconds of silence is no reading, and 240 is not', () => {
  assert.equal(state(hour, 3600 + 240, 65), 'estimate');
  const [, core] = hour.at(-1);
  assert.deepEqual(estimate(hour, 3600 + 241, 65), { state: 'noReading', lastAt: 60, lastCore: core });
});

test('a reading at the target is take out, also after a silence', () => {
  const [, core] = hour.at(-1), under = [...hour, [3615, 64.9, 180]], at = [...hour, [3615, 65, 180]];
  assert.ok(core < 64.9, 'expected the made-up roast to be short of its target');
  assert.equal(state(under, 3615, 65), 'estimate');
  assert.deepEqual(estimate(at, 3615, 65), { state: 'takeOut' });
  assert.deepEqual(estimate(at, 3615 + 241, 65), { state: 'takeOut' });
  assert.deepEqual(estimate(at, 36000, 65), { state: 'takeOut' });
  assert.equal(state(under, 3615 + 241, 65), 'noReading');
});

test('shuffled and repeated readings give the same answer as clean ones', () => {
  // The same shuffle every run.
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const messy = (readings) => {
    const all = [...readings, ...readings.filter((_, i) => i % 3 === 0), ...readings.slice(-5)].map((r) => [...r]);
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    return all;
  };
  const ham = ROASTS[1];
  for (const [readings, target, clocks] of [[hour, 65, [600, 840, 2000, 3600, 3840, 3841]], [ham.readings, ham.targetC, [0, 1800, 3840, 4800, 6000, 6105, 9000]]]) {
    const mixed = messy(readings);
    assert.notDeepEqual(mixed.slice(0, 20), readings.slice(0, 20), 'expected the shuffle to move readings');
    for (const now of clocks) assert.deepEqual(estimate(mixed, now, target), estimate(readings, now, target), `at ${now} seconds`);
  }
  // Two that differ at one time: whichever arrives first, the answer is the same.
  const a = [...hour, [3600, 66, 180]], b = [[3600, 66, 180], ...hour];
  assert.deepEqual(estimate(a, 3600, 65), estimate(b, 3600, 65));
});

test('readings later than now are ignored', () => {
  const ham = ROASTS[1];
  for (const now of [900, 3840, 4800]) {
    assert.deepEqual(estimate(ham.readings, now, ham.targetC), estimate(ham.readings.filter((r) => r[0] <= now), now, ham.targetC), `at ${now} seconds`);
  }
  assert.deepEqual(estimate(hour, -1, 65), { state: 'tooEarly' });
  assert.deepEqual(estimate([], 600, 65), { state: 'tooEarly' });
});

test('calling twice gives the same answer, and leaves the readings as they were', () => {
  const ham = ROASTS[1], before = JSON.stringify(ham.readings);
  for (const now of [1800, 4800, 6105, 9000]) {
    const once = estimate(ham.readings, now, ham.targetC);
    estimate(hour, 3600, 65);
    assert.deepEqual(estimate(ham.readings, now, ham.targetC), once, `at ${now} seconds`);
  }
  assert.equal(JSON.stringify(ham.readings), before);
  assert.ok(Object.isFrozen(Object.freeze(hour)) && estimate(hour, 3600, 65).state === 'estimate', 'expected frozen readings to be read, not sorted in place');
});
