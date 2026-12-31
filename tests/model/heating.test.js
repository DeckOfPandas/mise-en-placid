// An oven's own heating time: what a saved document gains, and when the oven's rows fall because of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute } from '../../js/model/compute.js';
import { load, serialize, skeleton, MIGRATIONS, SCHEMA } from '../../js/model/store.js';
import { heatOf, HEAT } from '../../js/model/planner.js';
import { TURN } from '../../js/model/events.js';
import * as kitchens from '../../js/model/kitchens.js';
import { isWhole } from '../../js/model/damage.js';
import { hm } from '../../js/model/time.js';
import { christmas, fixtureText, oldSnapshot, planSnapshot, roasts, plainOven, OFF_DAY, OLD_TURN } from '../helpers.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const ovensOf = (doc) => doc.kitchens.flatMap((k) => k.ovens);
// One oven that roasts and grills, with two shelves; `more` is what the test says about it.
const oven = (more = {}) => plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]], more);
// An oven's rows, in order: "12:50 Turn the Main oven on to 180°C fan".
const rows = (P) => P.extras.filter((x) => ['on', 'change', 'off', 'grill', 'setup'].includes(x.type)).sort((a, b) => a.at - b.at).map((x) => `${hm(x.at)} ${x.text}`);
const planned = (foods, ovens, options) => { const { doc, plan } = roasts(foods, ovens); return compute(doc, plan, OFF_DAY, options); };
const worth = (P) => P.issues.filter((i) => i.lvl === 'warn').map((i) => i.msg);

test('schema 5: the migration gives every oven 10 minutes to heat, and changes nothing else', () => {
  const before = JSON.parse(fixture('saved-by-schema-4.json')), frozen = structuredClone(before), after = MIGRATIONS[4](before);
  assert.deepEqual(before, frozen, 'expected the migration to leave what it was given alone');
  assert.equal(after.schema, 5);
  assert.ok(ovensOf(before).length >= 3 && ovensOf(before).every((o) => !('heatMins' in o)));
  assert.deepEqual(ovensOf(after).map((o) => o.heatMins), ovensOf(before).map(() => 10));
  const without = (doc) => ({ ...doc, schema: 0, kitchens: doc.kitchens.map((k) => ({ ...k, ovens: k.ovens.map(({ heatMins, ...o }) => o) })) });
  assert.deepEqual(without(after), without(before));
});

test('schema 5: the migration keeps a heating time an oven already has, and leaves what is no list of ovens to be refused', () => {
  const doc = { app: 'mise-en-placid', schema: 4, plans: [], kitchens: [{ id: 'k', ovens: [{ id: 'a', heatMins: 25 }, { id: 'b' }, null, 'oven'] }, { id: 'odd', ovens: 'none' }, 7] };
  const after = MIGRATIONS[4](doc);
  assert.deepEqual(after.kitchens, [{ id: 'k', ovens: [{ id: 'a', heatMins: 25 }, { id: 'b', heatMins: 10 }, null, 'oven'] }, { id: 'odd', ovens: 'none' }, 7]);
  assert.equal(MIGRATIONS[4]({ app: 'mise-en-placid', schema: 4, plans: [], kitchens: 'gone' }).kitchens, 'gone');
  assert.throws(() => load(JSON.stringify(doc)), /damaged|can’t be read|cannot be read/i);
});

test('schema 5: a document saved before it loads, and by the old heating times plans the same: placements, rows and issues', () => {
  const text = fixture('saved-by-schema-4.json'), was = JSON.parse(fixture('plans-on-schema-1.json'));
  assert.equal(JSON.parse(text).schema, 4);
  const doc = load(text);
  assert.equal(doc.schema, SCHEMA);
  assert.deepEqual(doc.plans.map((p) => p.id), Object.keys(was));
  for (const plan of doc.plans) assert.deepEqual(plain(oldSnapshot(doc, plan)), was[plan.id], plan.name);
  const saved = serialize(doc);
  assert.equal(serialize(load(saved)), saved, 'expected saving it again to change nothing');
  assert.equal(serialize(load(fixtureText)), saved, 'expected the prototype\'s v4 export to come to the same document');
});

test('schema 5: by the new heating times only the oven\'s own rows move, and no food, placement or clash does', () => {
  const doc = christmas();
  // Everything but the ovens' own rows: turning on, up, down and off.
  const rest = (snap) => ({ ...snap, rows: snap.rows.filter((r) => r.kind !== 'heat') });
  let moved = 0;
  for (const plan of doc.plans) {
    const now = plain(planSnapshot(doc, plan)), was = plain(oldSnapshot(doc, plan));
    assert.deepEqual(now.places, was.places, plan.name);
    assert.deepEqual(now.issues, was.issues, plan.name);
    assert.deepEqual(rest(now).rows, rest(was).rows, plan.name);
    const heat = (snap) => snap.rows.filter((r) => r.kind === 'heat');
    assert.deepEqual(heat(now).map((r) => r.name).sort(), heat(was).map((r) => r.name).sort(), plan.name);
    // Each is turned on 5 minutes later, turned up 5 minutes later, turned down 5 minutes later, or off when it was.
    for (const r of heat(now)) {
      const old = heat(was).find((x) => x.name === r.name && x.end === r.end);
      assert.ok(old, `${plan.name}: ${r.name}`);
      assert.equal(r.start - old.start, / turn (on|up|down) to /.test(r.name) && old.start < old.end ? 5 : 0, `${plan.name}: ${r.name}`);
      moved += r.start !== old.start ? 1 : 0;
    }
  }
  assert.ok(moved > 0, 'expected the ovens\' rows to have moved');
});

test('an oven is turned on its own heating time before its first food: 10 minutes unless it says', () => {
  const FOODS = [['Potatoes', '13:00', '14:00', { cm: 6 }]];
  assert.deepEqual(rows(planned(FOODS, [oven()])), ['12:50 Turn the Main oven on to 180°C fan', '14:00 Turn the Main oven off']);
  assert.deepEqual(rows(planned(FOODS, [oven({ heatMins: 10 })])), rows(planned(FOODS, [oven()])));
  assert.equal(rows(planned(FOODS, [oven({ heatMins: 25 })]))[0], '12:35 Turn the Main oven on to 180°C fan');
  assert.equal(rows(planned(FOODS, [oven({ heatMins: 4 })]))[0], '12:56 Turn the Main oven on to 180°C fan');
  for (const none of [null, 0, '', undefined, 'soon', -5]) assert.equal(heatOf({ heatMins: none }), HEAT, String(none));
  assert.deepEqual([HEAT, heatOf({ heatMins: '12' }), heatOf(null)], [10, 12, 10]);
});

test('each oven goes by its own time, so two ovens for one course are turned on at different moments', () => {
  const slow = { ...oven({ heatMins: 20 }), id: 'slow', name: 'Slow oven' };
  const P = planned([['Potatoes', '13:00', '14:00', { cm: 6, ovenId: 'main' }], ['Parsnips', '13:00', '14:00', { cm: 6, ovenId: 'slow' }]], [oven({ heatMins: 8 }), slow]);
  assert.deepEqual(rows(P).slice(0, 2), ['12:40 Turn the Slow oven on to 180°C fan', '12:52 Turn the Main oven on to 180°C fan']);
});

test('a hot oven is turned up 5 minutes before the next food, and turned down at the moment it goes in', () => {
  const UP = [['Ham', '11:00', '12:30', { cm: 9, tempC: 160 }], ['Potatoes', '12:30', '13:30', { cm: 6, tempC: 200 }]];
  const DOWN = [['Potatoes', '11:00', '12:30', { cm: 6, tempC: 200 }], ['Meringue', '12:30', '13:30', { cm: 6, tempC: 120 }]];
  assert.deepEqual([TURN.up, TURN.down], [5, 0]);
  assert.deepEqual(rows(planned(UP, [oven()])), ['10:50 Turn the Main oven on to 160°C fan', '12:25 Turn the Main oven up to 200°C fan', '13:30 Turn the Main oven off']);
  assert.deepEqual(rows(planned(DOWN, [oven()])), ['10:50 Turn the Main oven on to 200°C fan', '12:30 Turn the Main oven down to 120°C fan', '13:30 Turn the Main oven off']);
  // How long the oven takes from cold has no say in either.
  assert.deepEqual(rows(planned(UP, [oven({ heatMins: 30 })])).slice(1), rows(planned(UP, [oven()])).slice(1));
  assert.deepEqual(rows(planned(DOWN, [oven({ heatMins: 30 })])).slice(1), rows(planned(DOWN, [oven()])).slice(1));
  const down = planned(DOWN, [oven()]).extras.find((x) => x.type === 'change');
  assert.deepEqual([down.at, down.end, down.up], [750, 750, false]);
});

test('the times the prototype plans by can be given: 15 from cold, 10 to turn up, 5 to turn down', () => {
  const FOODS = [['Ham', '10:00', '11:00', { cm: 9, tempC: 160 }], ['Potatoes', '11:00', '12:00', { cm: 6, tempC: 200 }], ['Meringue', '12:00', '13:00', { cm: 6, tempC: 120 }]];
  assert.deepEqual(rows(planned(FOODS, [oven({ heatMins: 15 })], { turn: OLD_TURN })),
    ['09:45 Turn the Main oven on to 160°C fan', '10:50 Turn the Main oven up to 200°C fan', '11:55 Turn the Main oven down to 120°C fan', '13:00 Turn the Main oven off']);
  assert.deepEqual(rows(planned(FOODS, [oven()])),
    ['09:50 Turn the Main oven on to 160°C fan', '10:55 Turn the Main oven up to 200°C fan', '12:00 Turn the Main oven down to 120°C fan', '13:00 Turn the Main oven off']);
});

test('the grill is still turned on 5 minutes before its food, whatever the oven takes to heat', () => {
  const TOAST = [['Toast', '13:00', '13:06', { kind: 'grill', cm: 4, minSize: 'small' }]];
  for (const heatMins of [10, 30]) assert.equal(rows(planned(TOAST, [oven({ grills: true, heatMins })]))[0], '12:55 Turn the Main oven grill on', String(heatMins));
});

test('too little time to heat after a grill step is measured by the oven\'s own time', () => {
  // Toast under the grill until 12:48, then a roast at 13:00: 12 minutes to heat.
  const FOODS = [['Toast', '12:42', '12:48', { kind: 'grill', cm: 4, minSize: 'small' }], ['Potatoes', '13:00', '14:00', { cm: 6 }]];
  const short = (heatMins) => worth(planned(FOODS, [oven({ grills: true, heatMins })])).filter((m) => /to heat/.test(m));
  assert.deepEqual(short(10), []);
  assert.deepEqual(short(12), []);
  assert.deepEqual(short(15), ['Only 12 mins to heat the Main oven after Toast']);
  // With time enough, the oven is turned on its own time before the roast; with too little, as the grill step ends.
  const on = (heatMins) => rows(planned(FOODS, [oven({ grills: true, heatMins })])).find((r) => / on to /.test(r));
  assert.deepEqual([on(10), on(15)], ['12:50 Turn the Main oven on to 180°C fan', '12:48 Turn the Main oven on to 180°C fan']);
});

test('shelves that nothing else decides are set at the minute the oven is turned on, by its own time, and before that row', () => {
  const two = (heatMins) => ({ ...oven({ heatMins }), setups: [
    { id: 'a', name: 'Two shelves', how: '', shelves: [{ id: 'a-up', name: 'Upper', headroomCm: 12, crisps: true }, { id: 'a-low', name: 'Lower', headroomCm: 12, crisps: true }] },
    { id: 'b', name: 'One shelf', how: '', shelves: [{ id: 'b-low', name: 'Lower', headroomCm: 24, crisps: true }] }] });
  const first = (heatMins) => rows(planned([['Turkey', '10:00', '13:00', { cm: 20 }]], [two(heatMins)])).slice(0, 2);
  assert.deepEqual(first(10), ['09:50 Set the Main oven shelves to one shelf', '09:50 Turn the Main oven on to 180°C fan']);
  assert.deepEqual(first(20), ['09:40 Set the Main oven shelves to one shelf', '09:40 Turn the Main oven on to 180°C fan']);
});

test('a new oven, a new kitchen and the starter plan each have an oven that heats in 10 minutes', () => {
  const doc = load(skeleton());
  assert.deepEqual(ovensOf(doc).map((o) => o.heatMins), [10]);
  const k = kitchens.newKitchen(doc);
  assert.deepEqual(k.ovens.map((o) => o.heatMins), [10]);
  assert.equal(kitchens.addOven(doc, k.id).heatMins, 10);
  assert.ok(isWhole(doc));
});

test('Kitchen sets an oven\'s heating time, and with none the oven counts as taking 10 minutes', () => {
  const { doc, plan } = roasts([['Potatoes', '13:00', '14:00', { cm: 6 }]], [oven()]);
  const first = () => rows(compute(doc, plan, OFF_DAY))[0];
  kitchens.setField(doc, 'k', 'oven', 'main', 'heatMins', '22');
  assert.equal(doc.kitchens[0].ovens[0].heatMins, 22);
  assert.equal(first(), '12:38 Turn the Main oven on to 180°C fan');
  for (const none of ['', '0', '-3', 'x']) {
    kitchens.setField(doc, 'k', 'oven', 'main', 'heatMins', none);
    assert.equal(doc.kitchens[0].ovens[0].heatMins, null, none);
    assert.equal(first(), '12:50 Turn the Main oven on to 180°C fan');
  }
  assert.equal(serialize(load(serialize(doc))), serialize(doc));
});

test('a heating time that is a list or an object is damage, and the file is refused', () => {
  for (const odd of [[10], { mins: 10 }]) {
    const doc = christmas();
    doc.kitchens[0].ovens[0].heatMins = odd;
    assert.equal(isWhole(doc), false);
    assert.throws(() => load(serialize(doc)));
  }
});

test('a file saved by this version is refused, in words, by the version before it', () => {
  // What an older load() does with a schema it doesn't know: the same check, with a lower number.
  const saved = JSON.parse(serialize(christmas()));
  assert.equal(saved.schema, SCHEMA);
  assert.throws(() => load(JSON.stringify({ ...saved, schema: SCHEMA + 1 })), new RegExp(`newer version of Mise en Placid \\(schema ${SCHEMA + 1}; this version reads up to ${SCHEMA}\\)`));
});
