// Grill and microwave steps: what an oven can do, where Placido puts them, and the oven's rows around them.
// The numbered tests are the ones the step asked for; the rest show why each cost is what it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute, applyPicks, pin } from '../../js/model/compute.js';
import { load, serialize, MIGRATIONS, SCHEMA } from '../../js/model/store.js';
import { tick, untick, confirmAll } from '../../js/model/progress.js';
import { proposeFix, applyFix } from '../../js/model/fix.js';
import { snapshot, restore } from '../../js/model/undo.js';
import { setField, letPlacidoChoose } from '../../js/model/edit.js';
import * as kitchens from '../../js/model/kitchens.js';
import { isWhole } from '../../js/model/damage.js';
import { overlap, toMin, hm } from '../../js/model/time.js';
import { christmas, fixtureText, planOf, oldSnapshot, roasts, fourSetups, plainOven, shelfRows, OFF_DAY } from '../helpers.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const planned = (foods, ovens) => { const { doc, plan } = roasts(foods, ovens); return compute(doc, plan, OFF_DAY); };
const bad = (P) => P.issues.filter((i) => i.lvl === 'bad').map((i) => i.msg);
const worth = (P) => P.issues.filter((i) => i.lvl === 'warn').map((i) => i.msg);
// Where a food went, in words: "Top oven: tall below, upper, small1", or just the oven for a microwave step.
const where = (P, name) => {
  const p = P.place.get(name);
  return !p ? null : !p.shelf ? p.oven.name : `${p.oven.name}: ${[p.setup.name.toLowerCase(), p.shelf.name.toLowerCase(), p.kit.id].filter(Boolean).join(', ')}`;
};
// An oven's on, off and grill rows, in order.
const heat = (P) => P.extras.filter((x) => ['on', 'change', 'off', 'grill'].includes(x.type)).sort((a, b) => a.at - b.at).map((x) => `${hm(x.at)} ${x.text}`);

// The top oven roasts, grills and microwaves at 800 W. Its upper rack has three positions and comes out: as listed,
// the top shelf has 13, 4 and 22 cm above it, and with the rack out the top shelf is the lower one, with 27.
const top = (more = {}) => ({ ...fourSetups(), id: 'top', name: 'Top oven', grills: true, microwaves: true, microwaveWatts: 800, ...more });
// The main oven only roasts.
const main = () => plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]]);
// One that roasts and microwaves, with one shelf.
const combi = (id, name, more = {}) => plainOven(id, name, [['Shelf', 20]], { microwaves: true, ...more });
// Cheese on toast: 4 cm tall, in a small tin 4 cm deep, so it needs 4 cm of headroom.
const TOAST = { kind: 'grill', cm: 4, minSize: 'small' };
const PEAS = { kind: 'microwave' };

// The plan on its own day. at('12:20') computes it then, and keeps Placido's choices as the page does.
function onTheDay(foods, ovens) {
  const { doc, plan } = roasts(foods, ovens), clock = (time) => ({ today: plan.date, minutes: toMin(time) });
  return { doc, plan, clock, at: (time) => { const P = compute(doc, plan, clock(time)); applyPicks(plan, P.picks); return P; } };
}

test('1. a document saved on main loads and plans the same: placements, rows and issues; saving it again changes nothing', () => {
  const text = fixture('saved-by-schema-2.json'), was = JSON.parse(fixture('plans-on-schema-1.json'));
  assert.equal(JSON.parse(text).schema, 2);
  const doc = load(text);
  assert.equal(doc.schema, SCHEMA);
  assert.deepEqual(doc.plans.map((p) => p.id), Object.keys(was));
  for (const plan of doc.plans) assert.deepEqual(plain(oldSnapshot(doc, plan)), was[plan.id], plan.name);

  const ids = (d) => d.kitchens.flatMap((k) => k.ovens.flatMap((o) => [o.id, ...o.setups.flatMap((x) => [x.id, ...x.shelves.map((s) => s.id)])]));
  assert.deepEqual(ids(doc), ids(JSON.parse(text)), 'expected every oven, setup and shelf to keep its id');
  const saved = serialize(doc);
  assert.equal(serialize(load(saved)), saved);
  assert.equal(serialize(load(fixtureText)), saved, 'expected the prototype\'s v4 export to come to the same document');

  const odd = JSON.parse(text);
  Object.assign(odd.kitchens[0].ovens[0], { steam: true });
  const kept = load(JSON.stringify(odd)), again = load(serialize(kept));
  assert.deepEqual([kept.kitchens[0].ovens[0].steam, again.kitchens[0].ovens[0].steam], [true, true], 'expected an unknown field to be kept');
});

test('1a. an oven that neither grills nor microwaves gets no new rows and no new issues, and nothing but a roast goes in it', () => {
  const foods = [['Ham', '11:00', '13:00', { cm: 9 }], ['Pie', '13:10', '13:40', { cm: 9, tempC: 200 }]];
  const P = planned(foods, [main()]);
  assert.deepEqual(heat(P), ['10:50 Turn the Main oven on to 180°C fan', '13:05 Turn the Main oven up to 200°C fan', '13:40 Turn the Main oven off']);
  assert.deepEqual(P.issues, []);
  const others = planned([...foods, ['Toast', '12:00', '12:10', TOAST], ['Peas', '12:00', '12:05', PEAS]], [main(), top()]);
  assert.deepEqual([where(others, 'Toast'), where(others, 'Peas')].map((w) => w.split(':')[0]), ['Top oven', 'Top oven']);
  assert.deepEqual(heat(others).filter((x) => x.includes('Main oven')), heat(P));
});

test('2. a "combi" comes through the migration as a fan oven that microwaves, and a "microwave" as one that only microwaves', () => {
  const before = JSON.parse(fixture('saved-by-schema-2.json')), frozen = structuredClone(before), after = MIGRATIONS[2](before);
  assert.deepEqual(before, frozen, 'expected the migration to leave what it was given alone');
  assert.equal(after.schema, 3);
  const BECOMES = { fan: ['fan', false], conventional: ['conventional', false], combi: ['fan', true], microwave: ['none', true] };
  const seen = new Set();
  before.kitchens.forEach((k, i) => k.ovens.forEach((o, j) => {
    const now = after.kitchens[i].ovens[j], [kind, microwaves] = BECOMES[o.kind];
    seen.add(o.kind);
    assert.deepEqual(now, { ...o, kind, grills: false, microwaves, microwaveWatts: null }, o.name);
  }));
  assert.deepEqual([...seen].sort(), Object.keys(BECOMES).sort(), 'expected the example to have an oven of every old kind');
  assert.ok(isWhole(after));

  // What each could do, it still can: the combi roasts and microwaves; the microwave microwaves and never roasts.
  const doc = load(fixture('saved-by-schema-2.json')), calm = planOf(doc, 'calm'), home = doc.kitchens.find((k) => k.id === calm.kitchenId);
  const roastsIn = (P, ovenId) => P.blocks.filter((b) => b.step.kind === 'oven' && P.place.get(b.step.id)?.oven.id === ovenId).map((b) => b.unit.title);
  assert.deepEqual(roastsIn(compute(doc, calm, OFF_DAY), 'combi'), ['Stuffing balls', 'Warm the plates']);
  const step = calm.items[0].parts[0].steps[0];
  setField(calm, 'step', step.id, 'kind', 'microwave', null, home);
  assert.equal(compute(doc, calm, OFF_DAY).place.get(step.id).oven.id, 'combi', 'expected the only oven at home that microwaves');

  const away = doc.plans.find((p) => p.kitchenId !== calm.kitchenId), there = doc.kitchens.find((k) => k.id === away.kitchenId), only = there.ovens.find((o) => o.kind === 'none');
  const roast = away.items.flatMap((i) => i.parts.flatMap((p) => p.steps)).find((s) => s.kind === 'oven');
  const awayP = compute(doc, away, OFF_DAY);
  assert.deepEqual(roastsIn(awayP, only.id), [], 'expected no roast in the microwave');
  roast.ovenId = only.id;
  assert.match(bad(compute(doc, away, OFF_DAY)).join('\n'), new RegExp(`is pinned to the ${only.name}, which can't roast`));
  roast.kind = 'microwave';
  assert.equal(compute(doc, away, OFF_DAY).place.get(roast.id).oven.id, only.id);
});

test('3. a grill step goes to the oven that grills, on the top shelf of the setup with the least headroom that fits, and never under another shelf', () => {
  const at = (cm) => planned([['Toast', '12:00', '12:10', { ...TOAST, cm }]], [main(), top()]);
  assert.equal(where(at(4), 'Toast'), 'Top oven: tall below, upper, small1');
  assert.equal(where(at(12), 'Toast'), 'Top oven: two shelves, upper, small1');
  assert.equal(where(at(20), 'Toast'), 'Top oven: tall above, upper, small1', 'expected the upper shelf with 22 cm, never the lower shelf with 20 cm under the rack');
  assert.equal(where(at(24), 'Toast'), 'Top oven: one shelf, lower, small1', 'expected the lower shelf once the rack above it is out');
  for (let cm = 1; cm <= 27; cm++) {
    const p = at(cm).place.get('Toast'), need = Math.max(cm, 4);
    const tops = top().setups.map((x) => +x.shelves[0].headroomCm).filter((h) => h >= need);
    assert.equal(p.shelf.id, p.setup.shelves[0].id, `${cm} cm: expected the first shelf listed in its setup`);
    assert.equal(+p.shelf.headroomCm, Math.min(...tops), `${cm} cm: expected the least headroom that fits`);
  }
  // With one setup there's one top shelf. Too tall for it is nowhere, however much room the shelf below has.
  const one = planned([['Toast', '12:00', '12:10', { ...TOAST, cm: 20 }]], [plainOven('g', 'Grill oven', [['Upper', 18], ['Lower', 30]], { grills: true })]);
  assert.equal(where(one, 'Toast'), null);
  assert.deepEqual(bad(one), ['Nowhere to grill Toast: no oven top shelf has room for a roasting tin (small or bigger) and 20cm of headroom']);
});

test('4. a grill step and a roast in the same oven at once is a clash that says so', () => {
  const foods = [['Ham', '11:00', '13:00', { cm: 9 }], ['Toast', '12:00', '12:10', TOAST]];
  const P = planned(foods, [top()]);
  assert.deepEqual(bad(P), ['The Top oven can’t grill Toast while Ham roasts']);
  assert.equal(P.solution.hard, 1);
  assert.deepEqual(P.issues[0].ids, P.blocks.map((b) => b.key), 'expected the clash on both rows');
  const plural = planned([['Roast potatoes', '11:00', '13:00', { cm: 6 }], ['Toast', '12:00', '12:10', TOAST]], [top()]);
  assert.deepEqual(bad(plural), ['The Top oven can’t grill Toast while Roast potatoes roast']);
  // On one shelf, with tins that don't fit side by side, it's still the one clash; and the oven goes off once, when
  // the later of the two is out, whatever comes after.
  const late = planned([['Ham', '11:00', '12:15', { cm: 9, kitId: 'big1' }], ['Toast', '12:00', '12:30', { ...TOAST, kitId: 'big2' }], ['Peas', '14:00', '14:05', { kind: 'microwave' }]], [top()]);
  assert.deepEqual(bad(late), ['The Top oven can’t grill Toast while Ham roasts']);
  assert.deepEqual(late.extras.filter((x) => x.type === 'off').map((x) => hm(x.at)), ['12:30']);
  // Back to back is no clash, and with another oven to roast in there's none either.
  assert.deepEqual(bad(planned([['Ham', '11:00', '12:00', { cm: 9 }], ['Toast', '12:00', '12:10', TOAST]], [top()])), []);
  const two = planned(foods, [main(), top()]);
  assert.deepEqual(bad(two), []);
  assert.deepEqual([where(two, 'Ham'), where(two, 'Toast')], ['Main oven: upper, big1', 'Top oven: tall below, upper, small1']);
});

test('5. two grill steps share the shelf when their trays fit side by side, and clash when they don\'t', () => {
  const pair = (size) => planned([['Toast', '12:00', '12:10', { ...TOAST, minSize: size }], ['Crumble', '12:05', '12:15', { ...TOAST, minSize: size }]], [top()]);
  const small = pair('small');
  assert.deepEqual([where(small, 'Toast'), where(small, 'Crumble')], ['Top oven: tall below, upper, small1', 'Top oven: tall below, upper, small2']);
  assert.deepEqual(small.issues, []);
  const big = pair('large');
  assert.deepEqual(bad(big), ['Top oven, upper: Toast (big1) and Crumble (big2) don\'t fit side by side at 12:05']);
  assert.equal(big.solution.hard, 1);
});

test('6. a microwave step never overlaps anything in its oven', () => {
  // Alone in the oven for its length: a roast, a grill step or another microwave step at the same time is a clash.
  assert.deepEqual(bad(planned([['Ham', '11:00', '13:00', { cm: 9 }], ['Peas', '12:00', '12:05', PEAS]], [top()])), ['The Top oven can’t microwave Peas while Ham is in it']);
  assert.deepEqual(bad(planned([['Toast', '12:00', '12:10', TOAST], ['Gravy', '12:05', '12:07', PEAS]], [top()])), ['The Top oven can’t microwave Gravy while Toast is in it']);
  assert.deepEqual(bad(planned([['Gravy', '12:00', '12:05', PEAS], ['Peas', '12:02', '12:07', PEAS]], [top()])), ['The Top oven can’t microwave Gravy while Peas are in it']);
  // Whatever the setup: there is none in which a ham and something to microwave are in together.
  for (const cm of [4, 9, 20, 24]) assert.equal(bad(planned([['Ham', '11:00', '13:00', { cm }], ['Peas', '12:00', '12:05', PEAS]], [top()])).length, 1, `${cm} cm`);

  // With room elsewhere he never overlaps one: every pair that overlaps in time is in two ovens.
  const busy = [['Ham', '11:00', '13:00', { cm: 9 }], ['Toast', '12:00', '12:10', TOAST], ['Gravy', '12:00', '12:05', PEAS], ['Peas', '12:02', '12:07', PEAS], ['Sauce', '12:07', '12:09', PEAS]];
  const free = planned(busy, [top(), combi('combi', 'Combi', { microwaveWatts: 1000 }), main(), plainOven('g', 'Grill oven', [['Upper', 18]], { grills: true })]);
  assert.deepEqual(free.issues, []);
  const ovens = new Set();
  for (const a of free.blocks) for (const b of free.blocks) {
    if (a === b || a.step.kind !== 'microwave' || !overlap(a, b)) continue;
    ovens.add(free.place.get(a.step.id).oven.name);
    assert.notEqual(free.place.get(a.step.id).oven, free.place.get(b.step.id).oven, `${a.unit.title} and ${b.unit.title}`);
  }
  assert.deepEqual([...ovens].sort(), ['Combi', 'Top oven'], 'expected both ovens that microwave to be used');
  // Touching end to start is not overlapping.
  assert.deepEqual(planned([['Gravy', '12:00', '12:05', PEAS], ['Peas', '12:05', '12:07', PEAS]], [top()]).issues, []);
});

test('7. with two microwaves free, he picks the one that hasn\'t just been roasting', () => {
  const ovens = () => [combi('a', 'Oven A'), combi('b', 'Oven B')];
  const after = (ovenId) => planned([['Ham', '11:00', '12:40', { cm: 9, ovenId }], ['Peas', '12:50', '12:55', PEAS]], ovens());
  assert.equal(where(after('a'), 'Peas'), 'Oven B');
  assert.equal(where(after('b'), 'Peas'), 'Oven A');
  assert.equal(after('a').solution.soft, 0);
  // The same after grilling.
  const grilled = planned([['Toast', '12:30', '12:40', { ...TOAST, ovenId: 'a' }], ['Peas', '12:50', '12:55', PEAS]], [combi('a', 'Oven A', { grills: true }), combi('b', 'Oven B')]);
  assert.equal(where(grilled, 'Peas'), 'Oven B');
});

test('a microwave that has just roasted costs 2: he uses it all the same when the other is taken, and after 30 minutes it costs nothing', () => {
  const ovens = () => [combi('a', 'Oven A'), combi('b', 'Oven B')];
  const taken = planned([['Ham', '11:00', '12:40', { cm: 9, ovenId: 'a' }], ['Gravy', '12:48', '12:56', { ...PEAS, ovenId: 'b' }], ['Peas', '12:50', '12:55', PEAS]], ovens());
  assert.equal(where(taken, 'Peas'), 'Oven A');
  assert.deepEqual(taken.issues, [], 'expected a preference, with nothing to look at');
  assert.equal(taken.solution.soft, 2);

  const soft = (hamOut) => planned([['Ham', '11:00', hamOut, { cm: 9, ovenId: 'a' }], ['Peas', '12:50', '12:55', { ...PEAS, ovenId: 'a' }]], ovens()).solution.soft;
  assert.deepEqual([soft('12:50'), soft('12:21'), soft('12:20')], [2, 2, 0], 'expected it to count for the 30 minutes after the roast is out');
  // It costs less than leaving a roast too little time to heat (3): rather than that, he microwaves where the ham was.
  const next = planned([['Ham', '11:00', '12:40', { cm: 9, ovenId: 'a' }], ['Peas', '12:50', '12:55', PEAS], ['Pie', '13:00', '13:30', { cm: 9, ovenId: 'b' }]], ovens());
  assert.equal(where(next, 'Peas'), 'Oven A');
  assert.deepEqual(worth(next), []);
});

test('8. a roast after a grill or microwave step gets its turn-on row no earlier than that step ends, and too little time to heat is a "Check this"', () => {
  const afterGrill = (pieIn) => planned([['Toast', '12:00', '12:10', TOAST], ['Pie', pieIn, '13:30', { cm: 9 }]], [top()]);
  const soon = afterGrill('12:15');
  assert.deepEqual(heat(soon), ['11:55 Turn the Top oven grill on', '12:10 Turn the Top oven on to 180°C fan', '13:30 Turn the Top oven off']);
  assert.deepEqual(worth(soon), ['Only 5 mins to heat the Top oven after Toast']);
  assert.deepEqual(soon.issues[0].ids, soon.blocks.map((b) => b.key));
  // With the oven's 10 minutes there's nothing to look at, and the turn-on row is where it always is.
  const later = afterGrill('12:25');
  assert.deepEqual(heat(later), ['11:55 Turn the Top oven grill on', '12:15 Turn the Top oven on to 180°C fan', '13:30 Turn the Top oven off']);
  assert.deepEqual(later.issues, []);
  assert.deepEqual(afterGrill('12:20').issues, []);
  assert.deepEqual(worth(afterGrill('12:19')), ['Only 9 mins to heat the Top oven after Toast']);
  // An oven that takes longer needs longer.
  assert.deepEqual(worth(planned([['Toast', '12:00', '12:10', TOAST], ['Pie', '12:24', '13:30', { cm: 9 }]], [top({ heatMins: 15 })])), ['Only 14 mins to heat the Top oven after Toast']);
  assert.deepEqual(worth(afterGrill('12:12')), ['Only 2 mins to heat the Top oven after Toast']);
  assert.deepEqual(worth(afterGrill('12:11')), ['Only 1 min to heat the Top oven after Toast']);
  // In as the toast comes out, there is none at all.
  assert.deepEqual(worth(afterGrill('12:10')), ['No time to heat the Top oven after Toast']);

  const afterMicrowave = planned([['Peas', '12:00', '12:05', PEAS], ['Pie', '12:10', '13:00', { cm: 9 }]], [top()]);
  assert.deepEqual(heat(afterMicrowave), ['12:05 Turn the Top oven on to 180°C fan', '13:00 Turn the Top oven off']);
  assert.deepEqual(worth(afterMicrowave), ['Only 5 mins to heat the Top oven after Peas']);
  // The oven counts as off for roasting after one, even at the temperature it was at before.
  const between = planned([['Ham', '11:00', '12:00', { cm: 9 }], ['Peas', '12:20', '12:22', PEAS], ['Pie', '12:30', '13:00', { cm: 9 }]], [top()]);
  assert.deepEqual(heat(between), ['10:50 Turn the Top oven on to 180°C fan', '12:00 Turn the Top oven off', '12:22 Turn the Top oven on to 180°C fan', '13:00 Turn the Top oven off']);
  assert.deepEqual(worth(between), ['Only 8 mins to heat the Top oven after Peas']);
});

test('too little time to heat costs 3: he roasts in the other oven rather than that, and not when the other oven costs more', () => {
  // The pie fits either oven. In the top oven it would have 5 minutes to heat after the toast.
  const P = planned([['Toast', '12:00', '12:10', TOAST], ['Pie', '12:15', '13:00', { cm: 9 }]], [top(), main()]);
  assert.equal(where(P, 'Pie').split(':')[0], 'Main oven');
  assert.deepEqual(P.issues, []);
  // The main oven's shelf doesn't crisp, which costs potatoes 8: more than a slow start.
  const soft = plainOven('main', 'Main oven', [['Upper', 18]]);
  soft.setups[0].shelves[0].crisps = false;
  const crisp = planned([['Toast', '12:00', '12:10', TOAST], ['Potatoes', '12:15', '13:00', { cm: 6, crisp: true }]], [top(), soft]);
  assert.equal(where(crisp, 'Potatoes'), 'Top oven: two shelves, upper, big1');
  assert.deepEqual(worth(crisp), ['Only 5 mins to heat the Top oven after Toast']);
});

// Two setups with one shelf each: near the grill, with 5 cm above it, and `far` cm below it. The ham fits only the
// far one; the toast fits both, and is closer to the grill in the near one.
const nearAndFar = (far) => ({ ...top(), setups: [
  { id: 'near', name: 'Near', how: '', shelves: [{ id: 'near-up', name: 'Upper', headroomCm: 5, crisps: true }] },
  { id: 'far', name: 'Far', how: '', shelves: [{ id: 'far-up', name: 'Upper', headroomCm: far, crisps: true }] },
] });

test('grill closeness is 1 a spare cm: he moves the shelves (5) to bring the food 6 cm closer and not 4, and never in a rush (9) for 6', () => {
  const after = (far, hamOut) => planned([['Ham', '11:00', hamOut, { cm: far }], ['Toast', '12:00', '12:10', TOAST]], [nearAndFar(far)]);
  const six = after(11, '11:50');
  assert.equal(where(six, 'Toast'), 'Top oven: near, upper, small1');
  assert.deepEqual(shelfRows(six), ['10:50 Set the Top oven shelves to far', '11:50 Move the Top oven shelves to near']);
  const four = after(9, '11:50');
  assert.equal(where(four, 'Toast'), 'Top oven: far, upper, small1');
  assert.deepEqual(shelfRows(four), ['10:50 Set the Top oven shelves to far']);
  const rushed = after(11, '11:59');
  assert.equal(where(rushed, 'Toast'), 'Top oven: far, upper, small1', 'expected 6 cm closer not to be worth a move with 1 minute to do it in');
  assert.equal(where(after(11, '11:58'), 'Toast'), 'Top oven: near, upper, small1', 'expected 2 minutes to be time enough');
  assert.deepEqual(rushed.issues, []);
});

test('grill closeness stops at 8, under a rushed move (9): he never rushes a move for closeness alone, however far the food would be', () => {
  // Toast 5 cm tall is right under the grill in the near setup.
  const tall = { ...TOAST, cm: 5 };
  const after = (far, hamOut) => planned([['Ham', '11:00', hamOut, { cm: far }], ['Toast', '12:00', '12:10', tall]], [nearAndFar(far)]);
  for (const far of [13, 15, 40, 200]) assert.equal(where(after(far, '11:59'), 'Toast'), 'Top oven: far, upper, small1', `expected ${far - 5} cm closer not to be worth a rushed move`);
  assert.equal(where(after(40, '11:50'), 'Toast'), 'Top oven: near, upper, small1', 'expected the same move to be made with 10 minutes to do it in');
  // Past 8 cm a shelf costs a hundredth a cm more, for 50 cm: enough to keep the least headroom first, never enough to
  // move for, and never as much as a rushed move.
  const alone = (far) => planned([['Toast', '12:00', '12:10', { ...tall, ovenId: 'top' }]], [{ ...nearAndFar(far), setups: nearAndFar(far).setups.slice(1) }]).solution.soft;
  assert.deepEqual([alone(8), alone(13), alone(14), alone(40), alone(63), alone(200)].map((x) => Math.round(x * 100) / 100), [3, 8, 8.01, 8.27, 8.5, 8.5]);
});

test('grill closeness is measured from the food, not its tin: he never takes a deeper tin to look closer', () => {
  const P = planned([['Toast', '12:00', '12:10', TOAST]], [plainOven('g', 'Grill oven', [['Upper', 18]], { grills: true })]);
  assert.equal(where(P, 'Toast'), 'Grill oven: upper, small1', 'expected the small tin, 4 cm deep, though a big one is 7');
  // A food with no height counts from the shelf, so the least headroom its tin fits under still comes first.
  const none = planned([['Toast', '12:00', '12:10', { kind: 'grill', minSize: 'small' }]], [top()]);
  assert.equal(where(none, 'Toast'), 'Top oven: tall below, upper, small1');
});

test('9. a step pinned to an oven that can\'t do it is a clash that says so', () => {
  const microwave = plainOven('mw', 'Microwave', [['Turntable', 20]], { kind: 'none', microwaves: true });
  const P = planned([['Toast', '12:00', '12:10', { ...TOAST, ovenId: 'main' }], ['Peas', '12:00', '12:05', { ...PEAS, ovenId: 'main' }], ['Pie', '12:00', '12:30', { cm: 4, ovenId: 'mw' }], ['Crumble', '12:20', '12:30', { ...TOAST, ovenId: 'mw' }]],
    [main(), top(), microwave]);
  assert.deepEqual(bad(P), [
    'Toast is pinned to the Main oven, which can’t grill',
    'Peas is pinned to the Main oven, which can’t microwave',
    'Pie is pinned to the Microwave, which can\'t roast',
    'Crumble is pinned to the Microwave, which can’t grill',
  ]);
  assert.deepEqual(P.blocks.map((b) => P.place.get(b.step.id)), [null, null, null, null]);
  // With no pin, a kitchen where nothing can do it says that.
  assert.deepEqual(bad(planned([['Toast', '12:00', '12:10', TOAST], ['Peas', '12:00', '12:05', PEAS]], [main()])),
    ['Nowhere to grill Toast: no oven in this kitchen grills', 'Nowhere to microwave Peas: no oven in this kitchen microwaves']);
});

test('10. both kinds tick, go "not confirmed" and settle with "Everything up to now went to plan", as a roast does', () => {
  const { plan, at } = onTheDay([['Pie', '12:00', '12:10', { cm: 4, minSize: 'small' }], ['Toast', '12:00', '12:10', TOAST], ['Peas', '12:00', '12:10', PEAS]], [main(), top(), combi('combi', 'Combi')]);
  const says = (time) => Object.fromEntries(at(time).blocks.map((b) => [b.step.id, `${b.state}${b.unconfirmed ? ' not confirmed' : ''}${b.unfinished ? ' unfinished' : ''}${b.late ? ' late' : ''}`]));
  const all = (time, state) => assert.deepEqual(says(time), { Pie: state, Toast: state, Peas: state }, time);
  all('11:59', 'notStarted');
  all('12:05', 'started not confirmed');
  all('12:10', 'done not confirmed');
  assert.ok(at('12:05').blocks.every((b) => !b.late && !b.overdue));

  // Ticked as it goes in, and again as it comes out.
  for (const id of ['Pie', 'Toast', 'Peas']) assert.equal(tick(plan, at('12:00'), id), 'ticked', id);
  all('12:05', 'started');
  assert.deepEqual(plan.progress.Toast, plan.progress.Pie);
  assert.deepEqual(plan.progress.Peas, plan.progress.Pie);
  for (const id of ['Pie', 'Toast', 'Peas']) assert.equal(tick(plan, at('12:10'), id), 'ticked', id);
  all('12:10', 'done');

  // Not ticked at all: "Everything up to now went to plan" settles all three as planned.
  plan.progress = {};
  assert.ok(at('12:05').extras.find((x) => x.type === 'grill').unconfirmed, 'expected the grill\'s own row to need confirming too');
  assert.ok(confirmAll(plan, at('12:05')) >= 3);
  all('12:05', 'started');
  const settled = at('12:05');
  assert.ok([...settled.blocks, ...settled.extras].every((x) => !x.unconfirmed), 'expected nothing left to confirm');
  assert.deepEqual([plan.progress.Toast.state, plan.progress.Toast.startedAt], ['started', toMin('12:00')]);
  assert.deepEqual(plan.progress.Pie, plan.progress.Toast);
  assert.deepEqual(plan.progress.Peas, plan.progress.Toast);

  // Said not to have started, each is late in the same way.
  plan.progress = {};
  for (const id of ['Pie', 'Toast', 'Peas']) untick(plan, at('12:05'), id, 'notStarted');
  all('12:05', 'notStarted late');
});

test('both kinds hold where they are once started, catch up with Placido\'s fix, and are put back by its undo', () => {
  const foods = [['Toast', '12:00', '12:10', TOAST], ['Peas', '12:00', '12:10', PEAS], ['Crumble', '12:30', '12:40', TOAST], ['Gravy', '12:30', '12:40', PEAS]];
  const { doc, plan, at, clock } = onTheDay(foods, [top(), combi('a', 'Oven A', { grills: true }), combi('b', 'Oven B', { grills: true })]);
  const first = at('11:50'), was = Object.fromEntries(foods.map(([name]) => [name, where(first, name)]));
  assert.deepEqual(plan.items.map((i) => i.parts[0].steps[0].lastPlacement), ['top|below-up|small1', 'a||', 'top|below-up|small2', 'a||'], 'expected Placido\'s choices to be kept');
  tick(plan, at('12:00'), 'Toast');
  tick(plan, at('12:00'), 'Peas');
  // Started, each stays where it is, though the oven it's in is no longer the first choice.
  doc.kitchens[0].ovens.reverse();
  const moved = at('12:02');
  assert.deepEqual([where(moved, 'Toast'), where(moved, 'Peas')], [was.Toast, was.Peas]);
  doc.kitchens[0].ovens.reverse();

  // The later two are late: the fix serves their course later, and both move with it.
  for (const id of ['Crumble', 'Gravy']) untick(plan, at('12:35'), id, 'notStarted');
  const late = at('12:35'), before = snapshot(plan), fix = proposeFix(doc, plan, clock('12:35'), late);
  assert.equal(fix.kind, 'push');
  applyFix(plan, fix, late);
  const after = at('12:35');
  assert.deepEqual(after.blocks.filter((b) => b.state === 'notStarted').map((b) => `${b.unit.title} ${hm(b.start)}`), ['Crumble 12:35', 'Gravy 12:35']);
  assert.deepEqual(bad(after), []);
  assert.ok(Object.keys(before.placements).length === 4, 'expected undo to keep where all four were');
  restore(plan, before);
  assert.deepEqual(at('12:35').blocks.map((b) => hm(b.start)), late.blocks.map((b) => hm(b.start)));
});

test('"Keep it here" pins a grill step\'s oven and kit and a microwave step\'s oven; "Let Placido choose" unpins both', () => {
  const { doc, plan } = roasts([['Toast', '12:00', '12:10', TOAST], ['Peas', '12:00', '12:05', PEAS]], [main(), top()]);
  const P = compute(doc, plan, OFF_DAY), [toast, peas] = plan.items.map((i) => i.parts[0].steps[0]);
  pin(plan, P, 'Toast');
  pin(plan, P, 'Peas');
  assert.deepEqual([toast.ovenId, toast.kitId, peas.ovenId, 'kitId' in peas], ['top', 'small1', 'top', false]);
  letPlacidoChoose(doc, plan);
  assert.deepEqual([toast.ovenId, toast.kitId, toast.needs, toast.minSize, peas.ovenId, 'kitId' in peas], ['auto', 'auto', 'roastingTin', 'small', 'auto', false]);
});

test('a step that becomes a grill or microwave step gets what it needs, and loses a pin to an oven that can\'t do it', () => {
  const { doc, plan } = roasts([['Pie', '12:00', '12:30', { cm: 4, ovenId: 'main' }]], [main(), top()]);
  const step = plan.items[0].parts[0].steps[0], kitchen = doc.kitchens[0];
  setField(plan, 'step', step.id, 'kind', 'grill', null, kitchen);
  assert.deepEqual([step.kind, step.ovenId, step.kitId, step.needs], ['grill', 'auto', 'auto', 'roastingTin']);
  step.ovenId = 'top';
  setField(plan, 'step', step.id, 'kind', 'microwave', null, kitchen);
  assert.deepEqual([step.kind, step.ovenId], ['microwave', 'top'], 'expected a pin to an oven that can do it to stay');
  const fresh = { id: 's', kind: 'handsOn', label: '', mins: 5, earliestFrom: null, reminders: [] };
  plan.items[0].parts[0].steps.push(fresh);
  setField(plan, 'step', 's', 'kind', 'microwave', null, kitchen);
  assert.deepEqual([fresh.ovenId, 'kitId' in fresh, 'tempC' in fresh], ['auto', false, false]);
  setField(plan, 'step', 's', 'kind', 'grill', null, kitchen);
  assert.deepEqual([fresh.ovenId, fresh.kitId, fresh.needs, fresh.minSize, 'tempC' in fresh, 'wantsCrisping' in fresh], ['auto', 'auto', 'tinOrTray', 'small', false, false]);
  assert.ok(isWhole(doc));
});

test('Kitchen: what an oven can do is saved beside its kind, a blank power is not known, and a new oven only roasts', () => {
  const doc = christmas(), k = doc.kitchens[0], oven = k.ovens[0];
  kitchens.setField(doc, k.id, 'oven', oven.id, 'grills', true);
  kitchens.setField(doc, k.id, 'oven', oven.id, 'microwaves', true);
  kitchens.setField(doc, k.id, 'oven', oven.id, 'microwaveWatts', '800');
  assert.deepEqual([oven.kind, oven.grills, oven.microwaves, oven.microwaveWatts], ['fan', true, true, 800]);
  kitchens.setField(doc, k.id, 'oven', oven.id, 'microwaveWatts', '');
  assert.equal(oven.microwaveWatts, null);
  kitchens.setField(doc, k.id, 'oven', oven.id, 'kind', 'none');
  kitchens.addOven(doc, k.id);
  const added = k.ovens.at(-1);
  assert.deepEqual([added.kind, added.grills, added.microwaves, added.microwaveWatts], ['fan', false, false, null]);
  const again = load(serialize(doc)).kitchens[0].ovens[0];
  assert.deepEqual([again.kind, again.grills, again.microwaves, again.microwaveWatts], ['none', true, true, null]);
});

test('the grill\'s rows: on 5 minutes before the first of a run, off after the last; left on for up to 15 minutes between two', () => {
  const two = (second) => heat(planned([['Toast', '12:00', '12:10', TOAST], ['Crumble', second, '13:00', TOAST]], [top()]));
  assert.deepEqual(heat(planned([['Toast', '12:00', '12:10', TOAST]], [top()])), ['11:55 Turn the Top oven grill on', '12:10 Turn the Top oven off']);
  assert.deepEqual(two('12:05'), ['11:55 Turn the Top oven grill on', '13:00 Turn the Top oven off']);
  assert.deepEqual(two('12:25'), ['11:55 Turn the Top oven grill on', '13:00 Turn the Top oven off']);
  assert.deepEqual(two('12:26'), ['11:55 Turn the Top oven grill on', '12:10 Turn the Top oven off', '12:21 Turn the Top oven grill on', '13:00 Turn the Top oven off']);
  // The rows are ticked like the other oven rows, and a tick is kept by the step, never the time.
  const P = planned([['Toast', '12:00', '12:10', TOAST]], [top()]);
  assert.deepEqual(P.extras.filter((x) => x.type !== 'setup').map((x) => x.id), ['grill:top:Toast', 'off:top:Toast']);
});

test('switching: no turn-off row before a grill step within 45 minutes of a roast; the usual one before a microwave step, and after a grill', () => {
  const then = (next, at, to) => heat(planned([['Ham', '11:00', '12:00', { cm: 9 }], ['Next', at, to, next]], [top()]));
  // Turning the grill on is the switch.
  assert.deepEqual(then(TOAST, '12:00', '12:10'), ['10:50 Turn the Top oven on to 180°C fan', '12:00 Turn the Top oven grill on', '12:10 Turn the Top oven off']);
  assert.deepEqual(then(TOAST, '12:45', '12:55'), ['10:50 Turn the Top oven on to 180°C fan', '12:40 Turn the Top oven grill on', '12:55 Turn the Top oven off']);
  assert.deepEqual(then(TOAST, '12:46', '12:56'), ['10:50 Turn the Top oven on to 180°C fan', '12:00 Turn the Top oven off', '12:41 Turn the Top oven grill on', '12:56 Turn the Top oven off']);
  // Before a microwave step the roast gets its turn-off row when it ends, and the microwave has no rows of its own.
  assert.deepEqual(then(PEAS, '12:00', '12:05'), ['10:50 Turn the Top oven on to 180°C fan', '12:00 Turn the Top oven off']);
  assert.deepEqual(then(PEAS, '12:30', '12:35'), ['10:50 Turn the Top oven on to 180°C fan', '12:00 Turn the Top oven off']);
  assert.deepEqual(heat(planned([['Peas', '12:00', '12:05', PEAS]], [top()])), []);
  // After a grill: the next roast's turn-on row when that comes within 15 minutes, and "turn off" when it doesn't.
  const after = (pieIn) => heat(planned([['Toast', '12:00', '12:10', TOAST], ['Pie', pieIn, '14:00', { cm: 9 }]], [top()]));
  assert.deepEqual(after('12:35'), ['11:55 Turn the Top oven grill on', '12:25 Turn the Top oven on to 180°C fan', '14:00 Turn the Top oven off']);
  assert.deepEqual(after('12:36'), ['11:55 Turn the Top oven grill on', '12:10 Turn the Top oven off', '12:26 Turn the Top oven on to 180°C fan', '14:00 Turn the Top oven off']);
  // A grill step, then a microwave step: the grill goes off when its food is out.
  assert.deepEqual(heat(planned([['Toast', '12:00', '12:10', TOAST], ['Peas', '12:10', '12:15', PEAS]], [top()])), ['11:55 Turn the Top oven grill on', '12:10 Turn the Top oven off']);
});

test('a grill step uses kit like a roast: in two places at once is a clash, and a wash row comes between two uses', () => {
  const twice = planned([['Toast', '12:00', '12:10', { ...TOAST, kitId: 'small1' }], ['Pie', '12:05', '12:30', { cm: 4, kitId: 'small1' }]], [main(), top()]);
  assert.match(bad(twice).join('\n'), /The small1 is needed in two places 12:05–12:10: Toast and Pie/);
  const wash = planned([['Toast', '12:00', '12:10', { ...TOAST, kitId: 'small1' }], ['Pie', '12:30', '13:00', { cm: 4, kitId: 'small1' }]], [main(), top()]);
  assert.deepEqual(wash.extras.filter((x) => x.type === 'wash').map((x) => `${hm(x.at)} ${x.text} | ${x.detail}`), ['12:10 Wash the small1 | (was used for Toast, next needed for Pie at 12:30)']);
  // A microwave step uses none.
  const none = planned([['Peas', '12:00', '12:05', PEAS]], [top()]);
  assert.deepEqual([none.place.get('Peas').kit, none.place.get('Peas').shelf], [undefined, undefined]);
});
