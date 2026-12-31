// When a roast will reach its take-out temperature, from an oven probe's readings so far.
// A reading is [seconds from the first reading, core °C, oven air °C]. Times in are seconds on that clock and
// times out are minutes on it. Pure: no page, no clock of its own, and nothing kept between calls.
// The constants, the thresholds inside two() and the order of the checks are the Python reference's, which made
// the answers in tests/fixtures/probe/. Change one and those answers no longer hold.

export const WINDOW_MIN = 20; // how far back each fit looks
export const MIN_SPAN_MIN = 12; // a fit needs readings across at least this much of the window
export const MIN_READINGS = 6;
export const AGREE_MIN = 20; // the two methods must be within this of each other
export const AGREE_FOR = 3; // ... now, 1 minute ago and 2 minutes ago
export const PAD_MIN = 3; // added to each end of the range
export const SILENT_S = 240; // no reading for this long is "no reading"

const sum = (xs) => xs.reduce((a, x) => a + x, 0);

// Least squares: [slope, intercept], or null when every x is the same.
function fit(xs, ys) {
  const n = xs.length, mx = sum(xs) / n, my = sum(ys) / n;
  const sxx = sum(xs.map((x) => (x - mx) ** 2));
  if (sxx === 0) return null;
  const slope = sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / sxx;
  return [slope, my - slope * mx];
}

// [straight line, cooling law]: each a finish time in minutes, or null where that method has no answer.
function two(readings, nowMin, target) {
  const w = readings.map(([t, c, a]) => [t / 60, c, a]).filter(([m]) => nowMin - WINDOW_MIN <= m && m <= nowMin);
  if (w.length < MIN_READINGS || w[w.length - 1][0] - w[0][0] < MIN_SPAN_MIN) return [null, null];
  const ms = w.map((x) => x[0]), cs = w.map((x) => x[1]);
  let lin = null, newt = null;
  const f = fit(ms, cs);
  if (f && f[0] > 0.01) lin = nowMin + (target - (f[0] * nowMin + f[1])) / f[0];
  const air = sum(w.map((x) => x[2])) / w.length;
  // The logarithm needs every core reading under the air's average.
  if (air > target + 2 && cs.every((c) => c < air)) {
    const g = fit(ms, cs.map((c) => Math.log(air - c)));
    if (g && -g[0] > 1e-5) {
      const cur = air - Math.exp(g[0] * nowMin + g[1]);
      newt = cur < target ? nowMin + Math.log((air - cur) / (air - target)) / -g[0] : nowMin;
    }
  }
  return [lin, newt];
}

// In time order, exact repeats dropped. Two readings at one time that differ are both kept, the lower core first,
// so the order readings arrive in never changes the answer.
const inOrder = (readings) => [...readings].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
  .filter((r, i, all) => !i || r.some((v, k) => v !== all[i - 1][k]));

// { state: 'takeOut' }, { state: 'noReading', lastAt, lastCore }, { state: 'estimate', point, lo, hi } or
// { state: 'tooEarly' }, checked in that order. Readings later than nowS are ignored.
export function estimate(readings, nowS, target) {
  const seen = inOrder(readings).filter((r) => r[0] <= nowS);
  if (!seen.length) return { state: 'tooEarly' };
  const last = seen[seen.length - 1];
  if (last[1] >= target) return { state: 'takeOut' };
  if (nowS - last[0] > SILENT_S) return { state: 'noReading', lastAt: last[0] / 60, lastCore: last[1] };
  const nowMin = nowS / 60;
  for (let back = 0; back < AGREE_FOR; back++) {
    const m = nowMin - back;
    const [lin, newt] = two(seen.filter((r) => r[0] / 60 <= m), m, target);
    if (lin == null || newt == null || Math.abs(lin - newt) > AGREE_MIN) return { state: 'tooEarly' };
  }
  const [lin, newt] = two(seen, nowMin, target);
  return { state: 'estimate', point: (lin + newt) / 2, lo: Math.min(lin, newt) - PAD_MIN, hi: Math.max(lin, newt) + PAD_MIN };
}
