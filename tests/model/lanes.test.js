// "Order by oven" as lanes: lanesOf() says what goes where, in minutes across and px down, with no page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import { toMin, hm } from '../../js/model/time.js';
import { lanesOf, scaleOf, roughly, LANE } from '../../js/model/lanes.js';
import { planRows, timeWindow } from '../../js/views/plan.js';
import { roasts, plainOven, fourSetups, realDay } from '../helpers.js';

// A plan's lanes at a time of its own day, for the whole day on a track `px` wide unless told otherwise.
function lanes(doc, plan, time, { px = 1000, window = 'all', ...more } = {}) {
  const P = compute(doc, plan, { today: plan.date, minutes: toMin(time) });
  applyPicks(plan, P.picks);
  const rows = planRows(plan, P), { lo, hi } = timeWindow(rows, P.now, window);
  return { P, rows, lo, hi, px, L: lanesOf(P, rows, { lo, hi, px, ...more }) };
}
const span = (x) => `${hm(x.from)}-${x.to === Infinity ? '' : hm(x.to)}`;
const barOf = (lane, name) => lane.bars.find((b) => b.row.food === name || b.row.name === name);
const box = (b, { lo, hi, px }) => ({ x0: (b.from - lo) / (hi - lo) * px, x1: (b.to - lo) / (hi - lo) * px, y0: b.y0, y1: b.y1 });
const apart = (a, b) => a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;

// An oven like fourSetups(), with each setup's upper shelf its own place: the shelves really move.
function movingOven() {
  const o = fourSetups();
  for (const s of o.setups) for (const shelf of s.shelves.slice(0, -1)) shelf.name = `${s.name} upper`;
  return o;
}
const TURKEY_THEN_TINS = [['Turkey', '10:00', '13:00', { cm: 20 }], ['Roast potatoes', '13:10', '14:00', { cm: 6 }], ['Parsnips', '13:10', '14:00', { cm: 6 }]];

test('an oven is drawn at 5px to a cm: more for a small shelf space, less for a tall inside, and 64px when there is nothing to scale', () => {
  assert.deepEqual([scaleOf(fourSetups()).scale, scaleOf(fourSetups()).height], [5, 210]);
  // Its smallest space is 4 cm: 7px to a cm makes that 28px.
  const small = scaleOf(plainOven('o', 'Oven', [['Top', 4], ['Low', 20]]));
  assert.deepEqual([small.scale, small.height], [7, 168]);
  // 60 cm at 5px would be 300px: it's held to 220.
  const tall = scaleOf(plainOven('o', 'Oven', [['Top', 30], ['Low', 30]]));
  assert.deepEqual([tall.scale.toFixed(3), tall.height], ['3.667', LANE.tallest]);
  // Held to 220 even where that leaves a space under 28px.
  assert.equal(scaleOf(plainOven('o', 'Oven', [['Top', 4], ['Low', 56]])).height, LANE.tallest);
  const flat = scaleOf(plainOven('o', 'Oven', [['Only', 30]]));
  assert.deepEqual([flat.scale, flat.height], [null, LANE.flat]);
});

test('an oven lane: tinted from "turn on" to "turn off", heating until the food goes in, with its shelves as lines', () => {
  const { doc, plan } = roasts(TURKEY_THEN_TINS), { L } = lanes(doc, plan, '09:00'), [o] = L.ovens;
  assert.equal(L.ovens.length, 1);
  assert.deepEqual(o.tint.map(span), ['09:50-14:00']);
  assert.deepEqual(o.heat.map(span), ['09:50-10:00']);
  // Lines run from the start of the row that sets them, once the oven is on, until it goes off: here from "turn
  // on", a quarter of an hour before the turkey goes in.
  assert.deepEqual([...new Set(o.lines.map((l) => l.y))].sort((a, b) => a - b), [110, 210]);
  assert.equal(Math.min(...o.lines.map((l) => l.from)), toMin('09:50'));
  assert.equal(o.tint[0].from, toMin('09:50'));
  assert.equal(Math.max(...o.lines.map((l) => l.to)), toMin('14:00'));
  assert.deepEqual(o.rows.map((r) => r.sub), ['Set the shelves to tall above', 'Turn on to 180°C', 'Move the shelves to two shelves', 'Turn off']);
});

test('a bar sits on its shelf\'s line, as tall as the food or its dish, never under 26px or over its shelf\'s space', () => {
  const { doc, plan } = roasts(TURKEY_THEN_TINS), { L } = lanes(doc, plan, '09:00'), [o] = L.ovens;
  const turkey = barOf(o, 'Turkey'), potatoes = barOf(o, 'Roast potatoes'), parsnips = barOf(o, 'Parsnips');
  // The turkey is 20 cm: 100px, on the line at 110 less the line itself.
  assert.deepEqual([turkey.y0, turkey.y1], [7, 107]);
  // A food 6 cm tall in a tin 7 cm deep is drawn as the tin: 35px.
  assert.deepEqual([potatoes.y1 - potatoes.y0, parsnips.y1 - parsnips.y0], [35, 35]);
  assert.deepEqual([potatoes.y1, parsnips.y1].sort((a, b) => a - b), [107, 207]);
  // Under 26px it's 26; over its shelf's space it's the space.
  const { doc: d2, plan: p2 } = roasts([['Biscuits', '12:00', '12:30', { cm: 1, needs: 'bakingTray', minSize: 'medium' }], ['Goose', '11:00', '12:30', { cm: 22 }]]);
  const { L: L2 } = lanes(d2, p2, '09:00'), [o2] = L2.ovens;
  const biscuits = barOf(o2, 'Biscuits'), goose = barOf(o2, 'Goose');
  assert.equal(biscuits.y1 - biscuits.y0, LANE.barMin);
  assert.equal(goose.y1 - goose.y0, 22 * 5 - LANE.line);
});

test('when the shelves move, the moving ones stop and start again and a shelf that stays runs through the gap', () => {
  const { doc, plan } = roasts(TURKEY_THEN_TINS, [movingOven()]), { L } = lanes(doc, plan, '09:00'), [o] = L.ovens;
  assert.deepEqual(o.gaps.map(span), ['13:00-13:10']);
  const through = o.lines.filter((l) => l.from <= toMin('13:00') && l.to >= toMin('13:10') || (l.from === toMin('13:00') && l.to === toMin('13:10')));
  assert.deepEqual([...new Set(through.map((l) => l.key))], ['lower#0']);
  const upper = o.lines.filter((l) => l.key !== 'lower#0');
  assert.ok(upper.length >= 2);
  // No moving shelf has a line inside the gap, and its depth differs each side of it.
  assert.ok(upper.every((l) => l.to <= toMin('13:00') || l.from >= toMin('13:10')), JSON.stringify(upper));
  assert.notEqual(upper.find((l) => l.to <= toMin('13:00')).y, upper.find((l) => l.from >= toMin('13:10')).y);
  // The first setup's lines start when the oven comes on. After the move: the gap, then the lines.
  assert.equal(Math.min(...upper.map((l) => l.from)), o.tint[0].from);
  assert.ok(upper.filter((l) => l.from >= toMin('13:00')).every((l) => l.from === toMin('13:10')));
  // Nothing is in while they move: the turkey out as the gap starts and the tins in as it ends leave it the whole lane.
  assert.deepEqual([o.gaps[0].y0, o.gaps[0].y1], [0, o.height]);
  // A gap this narrow has "↕" alone.
  assert.deepEqual([o.gaps[0].arrow, o.gaps[0].words], [true, false]);
  const wide = lanes(doc, plan, '09:00', { px: 4000 }).L.ovens[0].gaps[0];
  assert.deepEqual([wide.arrow, wide.words], [true, true]);
});

test('food on a shelf that stays put is drawn across the gap, and the words keep to the band no bar is in', () => {
  // The ham stays in, on the lower shelf, while the upper shelf moves for the tins.
  const { doc, plan } = roasts([['Turkey', '10:00', '13:00', { cm: 20 }], ['Ham', '11:00', '14:00', { cm: 4, minSize: 'small' }], ['Roast potatoes', '13:10', '14:00', { cm: 6 }],
    ['Parsnips', '13:10', '14:00', { cm: 8, minSize: 'small' }]], [movingOven()]);
  const { L } = lanes(doc, plan, '09:00', { px: 4000 }), [o] = L.ovens, [gap] = o.gaps;
  assert.deepEqual(o.gaps.map(span), ['13:00-13:10']);
  const ham = barOf(o, 'Ham');
  assert.ok(ham.from < gap.from && ham.to > gap.to);
  assert.ok(gap.y1 <= ham.y0 || gap.y0 >= ham.y1, `the words at ${gap.y0}-${gap.y1} are over the ham at ${ham.y0}-${ham.y1}`);
});

test('two foods on one shelf: the first in at the bottom with 2px between; three too tall for that share the space', () => {
  const one = () => [plainOven('one', 'One', [['Only', 28]], { microwaves: true, microwaveWatts: 800 })];
  const small = (name, from) => [name, from, '13:00', { cm: 5, minSize: 'small' }];
  const two = roasts([small('A', '12:00'), small('B', '12:20')], one()), { L } = lanes(two.doc, two.plan, '11:00'), [o] = L.ovens;
  const a = barOf(o, 'A'), b = barOf(o, 'B');
  assert.deepEqual([o.scale, o.height], [null, LANE.flat]);
  assert.deepEqual([a.y0, a.y1, b.y0, b.y1], [38, 64, 10, 36]);
  // With something in the microwave at the same time: three bars in 64px, a third each.
  const three = roasts([small('A', '12:00'), small('B', '12:20'), ['Peas', '12:50', '12:55', { kind: 'microwave' }]], one()), [o3] = lanes(three.doc, three.plan, '11:00').L.ovens;
  assert.deepEqual(o3.bars.map((x) => [x.row.food, x.y0, x.y1]), [['A', 44, 64], ['B', 22, 42], ['Peas', 0, 20]]);
});

test('a bar in the microwave is 28px on the foot of the space, and the oven is tinted while it runs', () => {
  const { doc, plan } = roasts([['Peas', '12:50', '12:55', { kind: 'microwave' }]], [plainOven('m', 'Combi', [['Top', 15], ['Low', 15]], { microwaves: true, microwaveWatts: 800 })]);
  const { L } = lanes(doc, plan, '11:00'), [o] = L.ovens, [peas] = o.bars;
  assert.deepEqual([peas.y0, peas.y1], [o.height - LANE.microwave, o.height]);
  assert.deepEqual(o.tint.map(span), ['12:50-12:55']);
  assert.deepEqual(o.lines, []);
});

test('captions: what is already so at the left edge, changes too close joined, and none across the now line', () => {
  const { doc, plan } = roasts(TURKEY_THEN_TINS, [movingOven()]);
  const all = lanes(doc, plan, '09:00').L.ovens[0].captions;
  assert.match(all.map((c) => c.text).join(' | '), /^Tall (above|below) · 180°C \| Two shelves \| off$/);
  // From 12:00 the oven is already on, in its first setup: the caption is at the left edge.
  const late = lanes(doc, plan, '12:30', { window: 'near' }), first = late.L.ovens[0].captions[0];
  assert.match(first.text, /^Tall (above|below) · 180°C$/);
  assert.ok(first.at >= late.lo && first.at - late.lo < 5, hm(Math.round(first.at)));
  // The now line is through where "Two shelves" would start at 13:00: it stands after the line, or is left out.
  const during = lanes(doc, plan, '13:02'), X = (m) => (m - during.lo) / (during.hi - during.lo) * during.px;
  for (const c of during.L.ovens[0].captions) {
    const x0 = X(c.at), x1 = x0 + roughly(c.text);
    assert.ok(x1 <= X(during.P.now) || x0 >= X(during.P.now), `"${c.text}" is across the now line`);
  }
  // No caption runs into the next, or off the end of the track.
  for (const { L, lo, hi, px } of [lanes(doc, plan, '09:00', { px: 300 }), lanes(doc, plan, '09:00'), late]) {
    const at = L.ovens[0].captions.map((c) => [(c.at - lo) / (hi - lo) * px, roughly(c.text)]);
    at.forEach(([x, w], i) => { assert.ok(x >= 0 && x + w <= px + 0.01); if (i) assert.ok(at[i - 1][0] + at[i - 1][1] <= x); });
  }
});

test('captions: "off" joins nothing and is left out with no room; a setup and a heat with no room leave the heat', () => {
  const { doc, plan } = roasts(TURKEY_THEN_TINS, [movingOven()]);
  const texts = (got) => got.L.ovens[0].captions.map((c) => c.text);
  // With room, "off" stands alone at its time.
  assert.deepEqual(texts(lanes(doc, plan, '09:00')), ['Tall below · 180°C', 'Two shelves', 'off']);
  // At 250px "Two shelves" has backed up from the end of the track, and "off" has no room after it.
  assert.deepEqual(texts(lanes(doc, plan, '09:00', { px: 250 })), ['Tall below · 180°C', 'Two shelves']);
  const day = realDay();
  for (const [d, p] of [[doc, plan], [day.doc, day.plan]]) for (const px of [150, 250, 330, 700, 1150]) for (const window of ['near', 'all']) for (const time of ['09:50', '13:20', '14:10']) {
    for (const o of lanes(d, p, time, { px, window }).L.ovens) for (const c of o.captions) assert.ok(c.text === 'off' || !c.text.split(' · ').includes('off'), `${px} ${window} ${time}: "${c.text}"`);
  }
  // At 09:55 the now line is through "Tall below · 180°C", and after the line it would run into "Two shelves":
  // "180°C" alone has room. With 50px more, so has all of it.
  assert.deepEqual(texts(lanes(doc, plan, '09:55', { px: 250 })), ['180°C', 'Two shelves']);
  assert.deepEqual(texts(lanes(doc, plan, '09:55', { px: 300 })), ['Tall below · 180°C', 'Two shelves']);
});

test('captions: what was so before a change is not said after it, and a setup name given up leaves room for the next', () => {
  const { doc, plan } = roasts([...TURKEY_THEN_TINS.map((f) => (f[0] === 'Turkey' ? ['Turkey', '08:00', '13:00', { cm: 20 }] : f)), ['Crumble', '15:30', '16:30', { cm: 6 }]], [movingOven()]);
  // The next four hours at 13:00, as the shelves start to move: 12:00 to 16:00, with the oven already on.
  const got = lanes(doc, plan, '13:00', { px: 400, window: 'near' }), captions = got.L.ovens[0].captions, X = (m) => (m - got.lo) / (got.hi - got.lo) * got.px;
  assert.deepEqual([hm(got.lo), hm(got.hi)], ['12:00', '16:00']);
  // "Tall below · 180°C" would cross the now line, and past it the shelves are no longer tall below. "180°C" has
  // room before the line, and "Two shelves" then has room after it.
  assert.deepEqual(captions.map((c) => c.text), ['180°C', 'Two shelves', 'off', '180°C']);
  assert.ok(X(captions[0].at) + roughly('180°C') < X(got.P.now) && X(captions[1].at) > X(got.P.now));
  // With room for all of it before the line, all of it.
  assert.deepEqual(lanes(doc, plan, '13:00', { px: 1000, window: 'near' }).L.ovens[0].captions.map((c) => c.text), ['Tall below · 180°C', 'Two shelves', 'off', '180°C']);
});

test('a bar whose badge must show always has it: before its name where that has room, alone where it has not', () => {
  const day = realDay(), every = (L) => [...L.ovens.flatMap((o) => o.bars), ...L.hob.bars, ...L.hand.bars, ...L.rest.bars];
  let alone = 0;
  for (const px of [120, 330, 1150]) for (const window of ['near', 'all']) {
    const got = lanes(day.doc, day.plan, '13:20', { px, window, badged: () => true, flagged: () => true });
    const plain = every(lanes(day.doc, day.plan, '13:20', { px, window, badged: () => true }).L), bars = every(got.L);
    assert.ok(bars.every((b) => b.name), `${px} ${window}: a bar has no badge`);
    bars.forEach((b, i) => {
      // Alone only where the name had no room; and a temperature only under a name.
      assert.equal(!!b.only, !plain[i].name, `${px} ${window}: ${b.row.name}`);
      if (!b.only) return;
      alone++;
      assert.ok(!b.temp);
      const x0 = (b.at - got.lo) / (got.hi - got.lo) * px;
      assert.ok(x0 >= -0.01 && x0 + LANE.mark + 2 * LANE.chipPad <= px + 0.01, `${px} ${window}: the badge of ${b.row.name} is off the track`);
    });
    // A badge beside its bar, or over or under it, touches no bar.
    for (const o of got.L.ovens) for (const b of o.bars.filter((x) => x.only && x.name !== 'in')) {
      const x0 = (b.at - got.lo) / (got.hi - got.lo) * px, chip = { x0, x1: x0 + LANE.mark + 2 * LANE.chipPad, y0: b.chipY - LANE.chip / 2, y1: b.chipY + LANE.chip / 2 };
      for (const other of o.bars) assert.ok(apart(chip, box(other, got)), `${px} ${window}: the badge of ${b.row.name} is on ${other.row.name}`);
    }
  }
  assert.ok(alone > 10);
  // Unflagged, a bar with no room for its name has nothing.
  assert.ok(every(lanes(day.doc, day.plan, '13:20', { px: 120, badged: () => true }).L).some((b) => !b.name));
});

test('the hob has a lane for each zone used, in the kitchen\'s order, and a bridged zone\'s bar spans the lanes it covers', () => {
  const day = realDay(), k = day.doc.kitchens.find((x) => x.id === day.plan.kitchenId) ?? day.doc.kitchens[0];
  const plain = lanes(day.doc, day.plan, '13:20').L.hob;
  const used = k.hobZones.filter((z) => plain.bars.some((b) => b.row.lane === 'hob:' + z.id));
  assert.deepEqual(plain.lanes.map((l) => l.name), used.map((z) => z.name));
  assert.ok(plain.bars.every((b) => b.y1 - b.y0 === LANE.bar));
  // Parboiling moves to the bridge over the first two zones: one bar across both their lanes, and no lane of its own.
  const [z1, z2, z3] = k.hobZones, bridge = k.hobZones.find((z) => z.occupies?.length);
  assert.deepEqual(bridge.occupies, [z1.id, z2.id]);
  day.plan.items.flatMap((i) => i.parts).flatMap((p) => p.steps).find((s) => s.label === 'Parboil').hobZoneId = bridge.id;
  const { L } = lanes(day.doc, day.plan, '13:20'), parboil = L.hob.bars.find((b) => b.row.lane === 'hob:' + bridge.id);
  assert.ok(!L.hob.lanes.some((l) => l.name === bridge.name));
  assert.deepEqual(L.hob.lanes.slice(0, 2).map((l) => l.name), [z1.name, z2.name]);
  assert.deepEqual([parboil.y0, parboil.y1], [(LANE.hob - LANE.bar) / 2, 2 * LANE.hob - (LANE.hob - LANE.bar) / 2]);
  // A bridge over zones that aren't next to each other has its own lane.
  bridge.occupies = [z1.id, z3.id];
  assert.ok(lanes(day.doc, day.plan, '13:20').L.hob.lanes.some((l) => l.name === bridge.name));
});

test('By hand and Resting: each bar named with its step, a bar and its name on a line together, nothing overlapping', () => {
  const day = realDay(), kinds = (s) => [...new Set(s.bars.map((b) => b.row.kind))].sort();
  for (const window of ['all', 'near']) for (const px of [330, 700, 1150]) {
    const got = lanes(day.doc, day.plan, '13:20', { px, window }), { L } = got;
    assert.deepEqual(kinds(L.hand), ['handsOn', 'job', 'wash']);
    assert.deepEqual(kinds(L.rest), ['rest']);
    for (const s of [L.hand, L.rest]) {
      assert.equal(s.lines, Math.max(...s.bars.map((b) => b.line)) + 1);
      // What each takes of its line: its bar, and its name where that's beside it.
      const takes = s.bars.map((b) => {
        const r = box(b, got), w = roughly(b.row.name) + 2 * LANE.chipPad;
        return { line: b.line, x0: b.name === 'left' ? r.x0 - b.off - w : r.x0, x1: b.name === 'right' ? r.x1 + b.off + w : Math.max(r.x1, r.x0 + LANE.dot), name: b.row.name };
      });
      for (const a of takes) for (const b of takes) if (a !== b && a.line === b.line) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0, `${px} ${window}: "${a.name}" and "${b.name}" share line ${a.line}`);
      for (const tk of takes) assert.ok(tk.x0 >= -0.01 && tk.x1 <= px + 0.01, `${px} ${window}: "${tk.name}" runs off the track`);
    }
  }
  const { L } = lanes(day.doc, day.plan, '13:20');
  assert.ok(L.hand.bars.some((b) => b.row.name === 'Roast potatoes: peel and cut'));
  // Fewer lines than bars: they're packed.
  assert.ok(L.hand.lines < L.hand.bars.length);
});

test('no bar in an oven\'s lane overlaps another, and each is inside the space', () => {
  const day = realDay();
  for (const time of ['09:00', '13:20', '14:10']) for (const px of [330, 700, 1150]) {
    const got = lanes(day.doc, day.plan, time, { px });
    for (const o of got.L.ovens) {
      const boxes = o.bars.map((b) => ({ ...box(b, got), name: b.row.name }));
      for (const b of boxes) assert.ok(b.y0 >= 0 && b.y1 <= o.height + 0.01 && b.y1 > b.y0, `${o.oven.name}: ${b.name} at ${b.y0}-${b.y1} of ${o.height}`);
      for (const a of boxes) for (const b of boxes) if (a !== b) assert.ok(apart(a, b), `${o.oven.name} at ${time}, ${px}px: ${a.name} and ${b.name}`);
    }
  }
});

test('a step with nowhere to go is listed apart, and has no bar', () => {
  const { doc, plan } = roasts([['A', '12:00', '13:00', { cm: 5, minSize: 'small' }], ['Tower', '12:30', '13:00', { cm: 30, minSize: 'small' }]], [plainOven('one', 'One', [['Only', 28]])]);
  const { L } = lanes(doc, plan, '11:00');
  assert.deepEqual(L.nowhere.map((r) => r.food), ['Tower']);
  assert.deepEqual(L.ovens.flatMap((o) => o.bars.map((b) => b.row.food)), ['A']);
});

test('a name goes inside its bar where it fits, clear of its reminder dots and the now line; else beside it', () => {
  const { doc, plan } = roasts(TURKEY_THEN_TINS);
  // Wide: every name is inside, and a bar 40px tall or more has its temperature too.
  const wide = lanes(doc, plan, '09:00', { px: 3000 }).L.ovens[0];
  assert.deepEqual(wide.bars.map((b) => [b.row.food, b.name, b.temp]), [['Turkey', 'in', true], ['Roast potatoes', 'in', false], ['Parsnips', 'in', false]]);
  // The now line is through the turkey's bar at its start: the name starts after it.
  const during = lanes(doc, plan, '10:02', { px: 3000 }), turkey = barOf(during.L.ovens[0], 'Turkey');
  assert.equal(turkey.name, 'in');
  assert.ok(turkey.at > during.P.now, `${hm(Math.round(turkey.at))} is not after now`);
  // Narrow: a name that doesn't fit inside is beside its bar, over it, under it or left out, and never on another bar.
  const narrow = lanes(doc, plan, '09:00', { px: 330 }), o = narrow.L.ovens[0];
  for (const b of o.bars) assert.ok(['in', 'right', 'left', 'above', 'below', null].includes(b.name));
  assert.ok(o.bars.some((b) => b.name !== 'in'));
  // A badge before the name takes room: the name that just fitted no longer does.
  const fits = (badged) => lanes(doc, plan, '09:00', { px: 1150, badged: () => badged }).L.ovens[0].bars.filter((b) => b.name === 'in').length;
  assert.ok(fits(true) <= fits(false));
});
