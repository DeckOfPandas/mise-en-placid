// Cook mode's axis (cookAxisHTML): where each flag goes. No flag covers another flag, a time or an end of the axis,
// at any width and wherever the window is. What the flags measure when drawn is in
// tests/browser/test_cook_window.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hm, toMin as T } from '../../js/model/time.js';
import { cookAxisHTML, cookDayHTML } from '../../js/views/cook.js';
import { realDay } from '../helpers.js';

const SPAN = 140;
// As WebKit draws them, in pixels: a serving flag, an old time's, "now", the "now" button, and a time on the axis.
const DRAWN = { serve: 108.4, was: 91.6, now: 41.2, away: 53.2, time: 42 };

// Everything on the axis, boxed: its row (0 the top, 1 where the times are), from and to in pixels, and for a
// flag where its line is (`pole`).
function boxes(html, W) {
  const out = [];
  for (const m of html.matchAll(/<span class="flag f-(serve|now)([^"]*)" style="left:([-\d.]+)%(?:;--pole:([\d.]+)px)?">(?:(was|serve) <time[^>]*>([\d:]+))?/g)) {
    const cls = m[2], left = / left\b/.test(cls), pin = / pin\b/.test(cls), wide = m[1] === 'now' ? DRAWN.now : m[5] === 'was' ? DRAWN.was : DRAWN.serve, x = +m[3] / 100 * W;
    const from = pin ? (left ? W - wide : 0) : left ? x - wide : x;
    out.push({ what: `${m[5] || 'now'}${m[6] ? ' ' + m[6] : ''}`, cls: cls.trim(), flag: m[5] || 'now', row: / low\b/.test(cls) ? 1 : 0, from, to: from + wide, pole: pin ? (left ? W - +m[4] : +m[4]) : x });
  }
  const away = html.match(/<button type="button" class="flag f-now away away-([lr])( low)?"/);
  if (away) out.push({ what: 'the now button', cls: `away-${away[1]}${away[2] || ''}`, flag: 'away', row: away[2] ? 1 : 0, from: away[1] === 'l' ? 0 : W - DRAWN.away, to: away[1] === 'l' ? DRAWN.away : W });
  for (const m of html.matchAll(/<time class="time" style="left:([-\d.]+)%"[^>]*>([\d:]+)/g)) out.push({ what: m[2], time: true, row: 1, from: +m[1] / 100 * W - DRAWN.time / 2, to: +m[1] / 100 * W + DRAWN.time / 2 });
  return out;
}
// What is wrong with them: one off an end of the axis, two in a row that overlap, a line outside its own flag.
function faults(all, W) {
  const out = [];
  for (const [i, a] of all.entries()) {
    if (a.from < -0.5 || a.to > W + 0.5) out.push(`${a.what} runs off the axis`);
    if (a.pole != null && (a.pole < a.from - 0.5 || a.pole > a.to + 0.5)) out.push(`${a.what} is away from its line`);
    for (const b of all.slice(i + 1)) if (a.row === b.row && a.from < b.to - 0.5 && b.from < a.to - 0.5) out.push(`${a.what} on ${b.what}`);
  }
  return out;
}
const flagsOf = (html, W) => boxes(html, W).filter((b) => !b.time);
const says = (html, W) => flagsOf(html, W).map((b) => `${b.what}: ${b.cls || 'right'}`);
const timesOf = (html, W) => boxes(html, W).filter((b) => b.time).map((b) => b.what);

// The example's two courses; Placido's fix with both moved 20 minutes, and with only the main moved; and three
// courses half an hour apart.
const EXAMPLE = { serves: [T('14:30'), T('16:30')] };
const BOTH_MOVE = { serves: [T('14:50'), T('16:50')], gone: [T('14:30'), T('16:30')], fresh: [T('14:50'), T('16:50')] };
const ONE_MOVES = { serves: [T('14:50'), T('16:30')], gone: [T('14:30')], fresh: [T('14:50')] };
const THREE = { serves: [T('14:00'), T('14:30'), T('15:00')] };
// The axis at 1100, 1133, 1150, 1180 and 1195 wide, on an iPad upright, on a phone, at 1366, and the widest.
const WIDTHS = [196, 229, 246, 276, 291, 342, 390, 398, 480];

test('at any width, wherever the window is and whatever the time, no flag covers another flag, a time or an end of the axis', () => {
  const seen = { flags: 0, low: 0, pinned: 0, button: 0, was: 0 };
  for (const [name, set] of Object.entries({ EXAMPLE, BOTH_MOVE, ONE_MOVES, THREE })) for (const W of [...WIDTHS, 205, 218, 260]) {
    for (const now of [null, ...Array.from({ length: 61 }, (_, i) => T('12:00') + i * 6)]) for (let lo = T('11:30'); lo <= T('17:30'); lo += 3) {
      const all = boxes(cookAxisHTML(lo, W, { ...set, now }), W), wrong = faults(all, W);
      assert.deepEqual(wrong, [], `${name}, ${W} px, now ${now == null ? 'none' : hm(now)}, from ${hm(lo)}`);
      // Now out of view has its button, whatever else there is no room for.
      if (now != null) assert.equal(all.some((b) => b.flag === 'away'), now < lo || now > lo + SPAN, `${name}, ${W} px, now ${hm(now)}, from ${hm(lo)}: the "now" button`);
      seen.flags += all.filter((b) => !b.time).length;
      seen.low += all.filter((b) => b.row && /^(serve|was)/.test(b.flag)).length;
      seen.pinned += all.filter((b) => / ?pin$/.test(b.cls || '')).length;
      seen.button += all.filter((b) => b.flag === 'away').length;
      seen.was += all.filter((b) => b.flag === 'was').length;
    }
  }
  for (const [kind, n] of Object.entries(seen)) assert.ok(n > 1000, `expected to have looked at many of: ${kind}`);
});

test('the example: no serving flag is ever left out; "now" is, only on an axis under 260 px and never where the window opens', () => {
  for (const W of [...WIDTHS, 205, 218, 260]) {
    let nowOut = 0;
    for (const now of Array.from({ length: 73 }, (_, i) => T('12:00') + i * 5)) for (let lo = T('11:30'); lo <= T('17:30'); lo += 3) {
      const flags = flagsOf(cookAxisHTML(lo, W, { ...EXAMPLE, now }), W), inside = (m) => m >= lo && m <= lo + SPAN, where = `${W} px, now ${hm(now)}, from ${hm(lo)}`;
      assert.deepEqual(flags.filter((b) => b.flag === 'serve').map((b) => b.what), EXAMPLE.serves.filter(inside).map((m) => `serve ${hm(m)}`), where);
      // Now in view has its flag; out of view, the button at that edge.
      assert.equal(flags.some((b) => b.flag === 'away'), !inside(now), where);
      assert.ok(!flags.some((b) => b.flag === 'away') || flags.find((b) => b.flag === 'away').cls.startsWith(now < lo ? 'away-l' : 'away-r'), where);
      if (inside(now) && !flags.some((b) => b.flag === 'now')) nowOut++;
    }
    assert.equal(nowOut > 0, W < 260, `${W} px: "now" left out ${nowOut} times`);
    // Where the window opens: twenty minutes back from now.
    for (let now = T('10:00'); now <= T('18:00'); now++) {
      const flags = flagsOf(cookAxisHTML(now - 20, W, { ...EXAMPLE, now }), W), inside = (m) => m >= now - 20 && m <= now + 120;
      assert.equal(flags.length, 1 + EXAMPLE.serves.filter(inside).length, `${W} px, opened at ${hm(now)}`);
    }
  }
});

test('now out of view to the left: its button goes a row down under a serving flag that reaches back to it from the left of its line', () => {
  // On an axis 290 px wide, 14:30 is 180 px along: its flag has no room on its right, and left of its line it
  // comes to within the gap of the button.
  const W = 290, under = cookAxisHTML(T('13:03'), W, { serves: [T('14:30')], now: T('11:40') });
  assert.deepEqual(says(under, W), ['serve 14:30: left', 'the now button: away-l low']);
  assert.deepEqual(faults(boxes(under, W), W), []);
  // The times: none under the button, none at the flag's line.
  assert.deepEqual(timesOf(under, W), ['14:00', '15:00'], '13:30 would be under the button');
  // 14:30 further along, its flag clear of the button: the button is in the top row, and the times are back.
  const clear = cookAxisHTML(T('12:40'), W, { serves: [T('14:30')], now: T('11:40') });
  assert.deepEqual(says(clear, W), ['serve 14:30: left', 'the now button: away-l']);
  assert.deepEqual(timesOf(clear, W), ['13:00', '13:30', '14:00']);
});

test('now out of view to the right: its button goes a row down under a serving flag that reaches it, and stays up beside one that does not', () => {
  const W = 290, at = (lo) => cookAxisHTML(T(lo), W, { serves: [T('14:30')], now: T('17:00') });
  assert.deepEqual(says(at('13:32'), W), ['serve 14:30: right', 'the now button: away-r low']);
  assert.deepEqual(says(at('14:01'), W), ['serve 14:30: right', 'the now button: away-r']);
  // A flag with no room on its right is left of its line, clear of the button, which stays up.
  assert.deepEqual(says(at('12:50'), W), ['serve 14:30: left', 'the now button: away-r']);
  for (const lo of ['13:32', '14:01', '12:50']) assert.deepEqual(faults(boxes(at(lo), W), W), [], lo);
});

test('now out of view: its button is never left out, and where it has room in neither row the later serving flag is left out for it', () => {
  // Two courses half an hour apart on the shortest axis, 196 px, the window from 13:10: 14:30's flag is left of
  // its line in the top row, and 15:00's would reach back over the button in the row below.
  const W = 196, close = { serves: [T('14:30'), T('15:00')] }, left = cookAxisHTML(T('13:10'), W, { ...close, now: T('10:00') });
  assert.deepEqual(says(left, W), ['serve 14:30: left', 'the now button: away-l low']);
  assert.deepEqual(faults(boxes(left, W), W), []);
  // Now off the other end, the window from 14:00: the same.
  const right = cookAxisHTML(T('14:00'), W, { ...close, now: T('19:00') });
  assert.deepEqual(says(right, W), ['serve 14:30: right', 'the now button: away-r low']);
  assert.deepEqual(faults(boxes(right, W), W), []);
  // With a fix showing that moves the main: the pudding's flag has room in neither row beside the button and the
  // proposed time, and it is the one left out.
  const fix = cookAxisHTML(T('14:31'), W, { ...ONE_MOVES, now: T('10:00') });
  assert.deepEqual(says(fix, W), ['serve 14:50: low', 'the now button: away-l']);
  // An old time goes before any of them: both courses moved, the window from 14:20.
  const old = cookAxisHTML(T('14:20'), W, { ...BOTH_MOVE, now: T('10:00') });
  assert.deepEqual(says(old, W), ['was 16:30: gone left', 'serve 14:50: low', 'the now button: away-l'], 'the old 14:30 would be under the button');
  // Whatever the courses, the width and the window, the button is there, at now's end of the axis.
  const four = { serves: [T('13:30'), T('14:00'), T('14:30'), T('15:00')] }, three = { serves: [T('14:20'), T('14:50'), T('15:20')], gone: [T('14:00'), T('14:30'), T('15:00')], fresh: [T('14:20'), T('14:50'), T('15:20')] };
  let looked = 0;
  for (const set of [close, four, three, ONE_MOVES, BOTH_MOVE]) for (const wide of [...WIDTHS, 205, 218, 260]) for (const now of [T('10:00'), T('13:40'), T('15:10'), T('19:00')]) for (let lo = T('11:00'); lo <= T('17:30'); lo += 2) {
    if (now >= lo && now <= lo + SPAN) continue;
    const all = boxes(cookAxisHTML(lo, wide, { ...set, now }), wide), where = `${wide} px, now ${hm(now)}, from ${hm(lo)}`;
    assert.deepEqual(all.filter((b) => b.flag === 'away').map((b) => b.cls.split(' ')[0]), [now < lo ? 'away-l' : 'away-r'], where);
    assert.deepEqual(faults(all, wide), [], where);
    looked++;
  }
  assert.ok(looked > 10000);
});

test('two serving flags with no room side by side: the later is a row down among the times, and the times it would cover are left out', () => {
  // 1150 wide: the axis is 246 px, and the window from 14:30 has the main's flag at its start and the pudding's
  // 211 px along.
  const W = 246, lo = T('14:30'), axis = cookAxisHTML(lo, W, EXAMPLE);
  assert.deepEqual(says(axis, W), ['serve 14:30: right', 'serve 16:30: low left']);
  assert.match(axis, /<span class="flag f-serve low left" style="left:85\.714%">serve <time[^>]*>16:30<\/time><\/span>/);
  assert.deepEqual(timesOf(axis, W), ['15:00'], '15:30 and 16:00 would be under the flag');
  assert.deepEqual(faults(boxes(axis, W), W), []);
  // With now at 14:50, in the main's flag: "now" is a row down as well, and 15:00 would be under it.
  const now = cookAxisHTML(lo, W, { ...EXAMPLE, now: T('14:50') });
  assert.deepEqual(says(now, W), ['serve 14:30: right', 'serve 16:30: low left', 'now: low']);
  assert.deepEqual(timesOf(now, W), []);
  assert.deepEqual(faults(boxes(now, W), W), []);
  // 1100 wide, the axis 196 px: "now" has no room right of its line either, and is pinned at the axis's start.
  const narrow = cookAxisHTML(lo, 196, { ...EXAMPLE, now: T('14:50') });
  assert.deepEqual(says(narrow, 196), ['serve 14:30: right', 'serve 16:30: low left', 'now: low pin']);
  assert.match(narrow, /<span class="flag f-now low pin" style="left:0%;--pole:28\.0px">now<\/span>/);
  assert.deepEqual(faults(boxes(narrow, 196), 196), []);
  // With room side by side, they are: 1180 wide and wider.
  for (const wide of [276, 291, 398]) assert.deepEqual(says(cookAxisHTML(lo, wide, EXAMPLE), wide), ['serve 14:30: right', 'serve 16:30: left'], `${wide} px`);
});

test('it is the later flag that goes down, whatever "now" would rather', () => {
  // The window from 14:13 on a 196 px axis: with the main's flag down, "now" could have stayed in the top row.
  const W = 196, axis = cookAxisHTML(T('14:13'), W, { ...EXAMPLE, now: T('14:50') });
  assert.deepEqual(says(axis, W), ['serve 14:30: right', 'serve 16:30: low left', 'now: low left']);
  // Three courses half an hour apart, on the widest axis: the first is left of its line, and the last goes down.
  const three = cookAxisHTML(T('13:00'), 480, THREE);
  assert.deepEqual(says(three, 480), ['serve 14:00: left', 'serve 14:30: right', 'serve 15:00: low left']);
  assert.deepEqual(faults(boxes(three, 480), 480), []);
});

test('on an axis too short for a flag on either side of its line, the flag is pinned to an end with its line coming out of it', () => {
  // 196 px: a serving flag needs 109 on one side. At 95 px along it has that on neither: it is against the axis's
  // end, with its line 101 px in from there.
  const W = 196, axis = cookAxisHTML(T('13:22'), W, { serves: [T('14:30')] });
  assert.match(axis, /<span class="flag f-serve left pin" style="left:100%;--pole:100\.8px">serve <time[^>]*>14:30<\/time><\/span>/);
  assert.deepEqual(faults(boxes(axis, W), W), []);
  // A little either way and it is beside its line again.
  assert.deepEqual(says(cookAxisHTML(T('13:10'), W, { serves: [T('14:30')] }), W), ['serve 14:30: left']);
  assert.deepEqual(says(cookAxisHTML(T('13:30'), W, { serves: [T('14:30')] }), W), ['serve 14:30: right']);
  // On an axis with room for both sides, no flag is ever pinned.
  for (let lo = T('12:00'); lo <= T('15:00'); lo++) assert.doesNotMatch(cookAxisHTML(lo, 229, EXAMPLE), / pin"/, hm(lo));
});

test('Placido\'s fix showing: the proposed time is a row down, left of its line where it has room, and the old one is in the top row', () => {
  const W = 480, lo = T('13:00'), axis = cookAxisHTML(lo, W, { ...BOTH_MOVE, now: T('13:20') });
  assert.deepEqual(says(axis, W), ['now: right', 'was 14:30: gone', 'serve 14:50: low left']);
  assert.deepEqual(faults(boxes(axis, W), W), []);
  // With room on both sides of its line, it is on the left.
  assert.deepEqual(says(cookAxisHTML(T('13:40'), W, BOTH_MOVE), W), ['was 14:30: gone', 'serve 14:50: low left']);
  // Near the axis's start the proposed time has no room on the left, and is right of its line.
  assert.deepEqual(says(cookAxisHTML(T('14:20'), W, BOTH_MOVE), W), ['was 14:30: gone', 'was 16:30: gone left', 'serve 14:50: low']);
});

test('two proposed times with no room in one row: one takes the top row, an old time is left out for it, and in the example no proposed time ever is', () => {
  // Both courses moved, on the shortest axis, the window from 14:30: 14:50 is 28 px along and 16:50 at the axis's
  // end, each 109 px wide. The old 14:30 and 16:30 have no room beside them.
  const W = 196, axis = cookAxisHTML(T('14:30'), W, BOTH_MOVE);
  assert.deepEqual(says(axis, W), ['serve 14:50: low', 'serve 16:50: left']);
  assert.deepEqual(faults(boxes(axis, W), W), []);
  // With room for both in the row below, that's where they are.
  assert.deepEqual(says(cookAxisHTML(T('14:30'), 480, BOTH_MOVE), 480), ['was 14:30: gone', 'was 16:30: gone left', 'serve 14:50: low', 'serve 16:50: low left']);
  let looked = 0;
  for (const set of [BOTH_MOVE, ONE_MOVES]) for (const wide of [...WIDTHS, 205, 218, 260]) for (let now = T('11:00'); now <= T('18:00'); now += 7) for (let lo = T('11:30'); lo <= T('17:30'); lo += 2) {
    const drawn = flagsOf(cookAxisHTML(lo, wide, { ...set, now }), wide).map((b) => b.what);
    for (const m of set.fresh.filter((x) => x >= lo && x <= lo + SPAN)) { assert.ok(drawn.includes(`serve ${hm(m)}`), `${wide} px, now ${hm(now)}, from ${hm(lo)}: ${hm(m)}`); looked++; }
  }
  assert.ok(looked > 100000);
});

test('when not every flag has room, an old time is left out first, then "now"; a serving time and a proposed one stay', () => {
  // 1100 wide at 13:21, where the window opens: the proposed 14:50 is a row down, "now" is above it, and the old
  // 14:30 has room in neither row.
  const W = 196, open = cookAxisHTML(T('13:01'), W, { ...BOTH_MOVE, now: T('13:21') });
  assert.deepEqual(says(open, W), ['now: right', 'serve 14:50: low left']);
  assert.deepEqual(faults(boxes(open, W), W), []);
  // The example at 1150 wide, the window from 14:10 at 15:27: the two serving flags fill both rows where now is.
  const two = cookAxisHTML(T('14:10'), 246, { ...EXAMPLE, now: T('15:27') });
  assert.deepEqual(says(two, 246), ['serve 14:30: right', 'serve 16:30: low left']);
  // Across every case of the sweep, on an axis of 390 px or more: no serving time and no proposed one is left out.
  for (const set of [BOTH_MOVE, ONE_MOVES, THREE]) for (const wide of [390, 398, 480]) for (const now of [null, T('13:20'), T('14:40'), T('16:35')]) for (let lo = T('11:30'); lo <= T('17:30'); lo += 2) {
    const flags = flagsOf(cookAxisHTML(lo, wide, { ...set, now }), wide), inside = (m) => m >= lo && m <= lo + SPAN;
    assert.deepEqual(flags.filter((b) => b.flag === 'serve').map((b) => b.what).sort(), set.serves.filter(inside).map((m) => `serve ${hm(m)}`).sort(), `${wide} px, now ${now == null ? 'none' : hm(now)}, from ${hm(lo)}`);
  }
});

// Three courses with a fix that moves the last, four with a fix that moves the last two, and the example's fixes.
const LAST_MOVES = { serves: [T('14:00'), T('14:30'), T('15:20')], gone: [T('15:00')], fresh: [T('15:20')] };
const TWO_OF_FOUR = { serves: [T('14:00'), T('14:30'), T('16:50'), T('17:15')], gone: [T('15:05'), T('15:30')], fresh: [T('16:50'), T('17:15')] };

test('what is left out is a strict order: where one flag out is not enough, an old time and "now" both go before a serving time does', () => {
  // 1180 wide at 13:35, the window from 13:00. The serving flags at 14:00 and 14:30 and the proposed 15:20 fill both
  // rows: with the old 15:00 and "now" drawn, as they would be if the costs were added up, 14:30 has nowhere.
  const W = 276, html = cookAxisHTML(T('13:00'), W, { ...LAST_MOVES, now: T('13:35') });
  assert.deepEqual(says(html, W), ['serve 14:00: low left', 'serve 14:30: left', 'serve 15:20: low left']);
  assert.deepEqual(faults(boxes(html, W), W), []);
  // Four courses at 1100 wide: the old 15:30 and "now" go, and both serving flags in view are drawn.
  const four = cookAxisHTML(T('13:10'), 196, { ...TWO_OF_FOUR, now: T('14:05') });
  assert.deepEqual(says(four, 196), ['serve 14:00: right', 'serve 14:30: low left']);
  // Wherever the window is: a flag is out only if it would still be out with every flag that goes before it gone.
  const drawn = (html2, wide) => new Set(flagsOf(html2, wide).map((b) => b.what));
  let outs = 0;
  for (const set of [LAST_MOVES, TWO_OF_FOUR, BOTH_MOVE, ONE_MOVES]) for (const wide of [196, 229, 276, 291, 342, 398]) for (const now of [T('12:30'), T('13:35'), T('14:05'), T('15:05')]) for (let lo = T('11:30'); lo <= T('17:30'); lo += 3) {
    const inside = (m) => m >= lo && m <= lo + SPAN, where = `${wide} px, now ${hm(now)}, from ${hm(lo)}`;
    const all = drawn(cookAxisHTML(lo, wide, { ...set, now }), wide), standing = set.serves.filter((m) => !set.fresh.includes(m) && inside(m));
    // With no old time, and with "now" in view taken away as well: a serving time left out is left out there too.
    const lone = drawn(cookAxisHTML(lo, wide, { serves: set.serves, fresh: set.fresh, gone: [], now: inside(now) ? null : now }), wide);
    for (const m of standing) if (!all.has(`serve ${hm(m)}`)) { outs++; assert.ok(!lone.has(`serve ${hm(m)}`) || standing.some((o) => all.has(`serve ${hm(o)}`) && !lone.has(`serve ${hm(o)}`)), `serve ${hm(m)} is out for an old time or "now": ${where}`); }
    // With only the proposed times: one left out is left out there too.
    const fresh = set.fresh.filter(inside), alone = drawn(cookAxisHTML(lo, wide, { serves: set.fresh, fresh: set.fresh, gone: [], now: inside(now) ? null : now }), wide);
    for (const m of fresh) if (!all.has(`serve ${hm(m)}`)) { outs++; assert.ok(!alone.has(`serve ${hm(m)}`) || fresh.some((o) => all.has(`serve ${hm(o)}`) && !alone.has(`serve ${hm(o)}`)), `the proposed ${hm(m)} is out for another flag: ${where}`); }
    // With no old time: "now" in view and left out is left out there too.
    if (inside(now) && !all.has('now')) { outs++; assert.ok(!drawn(cookAxisHTML(lo, wide, { ...set, gone: [], now }), wide).has('now'), `"now" is out for an old time: ${where}`); }
  }
  assert.ok(outs > 50, `the sweep meets flags left out: ${outs}`);
});

// A character of a time as it's drawn: the least that two times keep clear between them.
const CHAR = DRAWN.time / 5;
const gapsOf = (html, W) => boxes(html, W).filter((b) => b.time).sort((a, b) => a.from - b.from).map((b, i, all) => (i ? b.from - all[i - 1].to : Infinity));

test('on an axis too short for every half-hour, every other time is left out, and the full hours are the ones kept', () => {
  // 1100 wide: the axis is 196 px and half an hour is 42 px of it, a time's own width. "15:30" and "16:00" would touch.
  assert.deepEqual(timesOf(cookAxisHTML(T('14:20'), 196), 196), ['15:00', '16:00']);
  // 1133 wide, 229 px: half an hour is 49 px, which leaves 7 px between two times, less than a character.
  assert.deepEqual(timesOf(cookAxisHTML(T('14:20'), 229), 229), ['15:00', '16:00']);
  // 1150 wide and wider has every half-hour, as does a phone: only those at an end of the axis are left out.
  for (const W of [246, 276, 291, 342]) assert.deepEqual(timesOf(cookAxisHTML(T('14:20'), W), W), ['15:00', '15:30', '16:00'], `${W} px`);
  for (const W of [390, 398, 480]) assert.deepEqual(timesOf(cookAxisHTML(T('14:20'), W), W), ['14:30', '15:00', '15:30', '16:00', '16:30'], `${W} px`);
  // An axis too short even for the hours, which no screen has, would have every other hour.
  assert.deepEqual(timesOf(cookAxisHTML(T('13:20'), 110), 110), ['14:00']);
  assert.deepEqual(timesOf(cookAxisHTML(T('11:20'), 110), 110), ['12:00']);
  assert.deepEqual(timesOf(cookAxisHTML(T('12:10'), 110), 110), [], '13:00 is an odd hour, and 14:00 is at the end');
});

test('at any width, wherever the window is, two times on the axis keep a character clear between them', () => {
  const seen = { pairs: 0, hours: 0, halves: 0 };
  for (const [name, set] of Object.entries({ NONE: {}, EXAMPLE, BOTH_MOVE, THREE })) for (const W of [110, 150, ...WIDTHS, 205, 218, 235, 236, 260]) {
    for (const now of [null, T('13:20'), T('14:50')]) for (let lo = T('11:30'); lo <= T('17:30'); lo += 3) {
      const html = cookAxisHTML(lo, W, { ...set, now }), where = `${name}, ${W} px, now ${now == null ? 'none' : hm(now)}, from ${hm(lo)}`;
      const times = timesOf(html, W), gaps = gapsOf(html, W);
      assert.ok(Math.min(...gaps, Infinity) >= CHAR - 0.01, `${where}: ${times.join(' ')} are ${Math.min(...gaps).toFixed(1)} px apart`);
      // Under 236 px half an hour leaves less than a character: only full hours are drawn. From there on, half-hours are.
      if (W < 236) assert.deepEqual(times.filter((x) => !x.endsWith(':00')), [], where);
      seen.pairs += Math.max(0, times.length - 1);
      seen.hours += W < 236 ? times.length : 0;
      seen.halves += times.filter((x) => x.endsWith(':30')).length;
    }
  }
  for (const [kind, n] of Object.entries(seen)) assert.ok(n > 1000, `expected to have looked at many of: ${kind} (${n})`);
});

test('leaving times out for room never leaves out more than it takes: with no flag, every full hour clear of the ends is there', () => {
  for (const W of [196, 205, 218, 229]) for (let lo = T('11:30'); lo <= T('17:30'); lo++) {
    const near = 26 / W * SPAN, hours = [];
    for (let m = Math.ceil(lo / 60) * 60; m <= lo + SPAN; m += 60) if (m - near >= lo && m + near <= lo + SPAN) hours.push(hm(m));
    assert.deepEqual(timesOf(cookAxisHTML(lo, W), W), hours, `${W} px, from ${hm(lo)}`);
  }
});

test('the day in cook mode draws its axis with the real width, the real courses and the real time', () => {
  const d = realDay(), P = d.at('14:50'), day = cookDayHTML(d.plan, P, { width: 246 });
  assert.equal(day.lo, T('14:30'));
  const axis = day.head.match(/<div class="ax" id="cookAxis"[^>]*>(.*)<\/div>$/s)[1];
  assert.equal(axis, cookAxisHTML(T('14:30'), 246, { ...EXAMPLE, now: T('14:50') }));
  assert.deepEqual(says(axis, 246), ['serve 14:30: right', 'serve 16:30: low left', 'now: low']);
  // A line in the rows for each serving time and for now, whatever became of its flag.
  assert.equal(day.rows.match(/<div class="vl serve"/g).length, 2);
  assert.equal(day.rows.match(/<div class="vl now"/g).length, 1);
});
