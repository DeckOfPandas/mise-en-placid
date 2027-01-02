// A food's finishing steps go by the food's name, and so may a part of it, or another food: nothing finds a unit, a
// step or a row by its words. Each test here has two things of one name, and would fail if something did.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import { setStop } from '../../js/model/progress.js';
import { nudgeReady, proposeFix } from '../../js/model/fix.js';
import { hm, toMin } from '../../js/model/time.js';
import { barLabel } from '../../js/views/lanes.js';
import { lanesOf } from '../../js/model/lanes.js';
import { planRows, stopsHTML } from '../../js/views/plan.js';
import { cookNext, cookRows } from '../../js/views/cook.js';
import { stepSheetHTML } from '../../js/views/sheet.js';
import { meal, piece, plainOven, TINS } from '../helpers.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const TWO_OVENS = () => [plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]]), plainOven('small', 'Small oven', [['Shelf', 18]])];
// meal() names every id after its food or its step: here each food's ids end in its place on the menu.
function day(foods, opts) {
  const { doc, plan } = meal(foods, opts);
  plan.items.forEach((item, i) => { item.id += i; item.parts[0].id += i; for (const s of [...item.parts[0].steps, ...(item.finish?.steps || [])]) s.id += i; });
  const clock = (time) => ({ today: plan.date, minutes: toMin(time) });
  const at = (time) => { const P = compute(doc, plan, clock(time)); applyPicks(plan, P.picks); return P; };
  return { doc, plan, clock, at };
}
// only: the steps to give, where what a tick does to the others is not the test's to say.
const states = (plan, P, only = null) => Object.fromEntries(planRows(plan, P).filter((r) => r.key && (!only || only.includes(r.tick))).map((r) => [r.tick, r.state]));

// One part with no name of its own, and finishing steps: "Warm" is a step of each.
const turkey = () => {
  const d = day([['Turkey', '14:30', [['Warm', 'oven', 60], ['Rest', 'rest', 30]], { finish: [['Warm', 'hob', 10], ['Carve', 'handsOn', 15]] }]]);
  d.plan.items[0].finish.steps[0].id = 'Warm again';
  return d;
};

test('a food’s finishing steps go by its name alone, as its only part does: two units of one name, each with its own id', () => {
  const d = turkey(), P = d.at('09:00');
  assert.deepEqual(P.units.map((u) => [u.id, u.title, u.full, u.finish]), [['part-Turkey0', 'Turkey', 'Turkey', false], ['i-Turkey0~fin', 'Turkey', 'Turkey', true]]);
  const rows = planRows(d.plan, P).filter((r) => r.key);
  assert.deepEqual(rows.map((r) => [hm(r.start), r.tick, r.name, r.title, r.food]), [
    ['12:35', 'Warm0', 'Turkey: warm', 'Turkey', 'Turkey'], ['13:35', 'Rest0', 'Turkey: rest', 'Turkey', 'Turkey'],
    ['14:05', 'Warm again', 'Turkey: warm', 'Turkey', 'Turkey'], ['14:15', 'Carve0', 'Turkey: carve', 'Turkey', 'Turkey']]);
  assert.equal(new Set(rows.map((r) => r.key)).size, 4, 'each row opens its own step');
  // Where each goes is its own too: the oven for one "Turkey: warm", the hob for the other.
  assert.deepEqual(rows.map((r) => r.lane), ['shelf:main:main-upper', 'prep', 'hob:h1', 'prep']);
  assert.equal(P.issues.length, 0);
});

test('a tap on one of two jobs of one name changes that one: its stops, its card and its sheet go by id', () => {
  const d = turkey();
  let P = d.at('12:40');
  const WARM = ['Warm0', 'Warm again'];
  assert.deepEqual(states(d.plan, P, WARM), { Warm0: 'started', 'Warm again': 'notStarted' });
  // Two cards of one name, each with its own key and its own stops.
  const cards = () => cookNext(d.plan, P).cards.map((c) => [c.key, c.id, c.name]);
  assert.deepEqual(cards(), [['Warm0', 'Warm0', 'Turkey: warm'], ['Warm0:out', 'Warm0', 'Take the turkey out of the oven'], ['Rest0', 'Rest0', 'Turkey: rest'], ['Warm again', 'Warm again', 'Turkey: warm'], ['Carve0', 'Carve0', 'Turkey: carve']]);
  const stops = (id) => stopsHTML({ ...planRows(d.plan, P).find((r) => r.tick === id), id }, 'Turkey: warm', P.now);
  assert.match(stops('Warm again'), /^<span class="stops" role="group" aria-label="Turkey: warm"><button type="button" class="stop on" data-act="stop" data-id="Warm again" data-to="notStarted" aria-pressed="true"/);
  // The part's step, said to be finished: the finishing step of that name stays to do, and nobody has said a thing of it.
  setStop(d.plan, P, 'Warm0', 'done');
  P = d.at('12:40');
  assert.deepEqual([d.plan.progress.Warm0.state, d.plan.progress['Warm again']], ['done', undefined]);
  assert.deepEqual(states(d.plan, P, WARM), { Warm0: 'done', 'Warm again': 'notStarted' });
  // Each sheet is its own step's, under the one name.
  const sheet = (id) => text(stepSheetHTML(P, planRows(d.plan, P).find((r) => r.tick === id).key, { cook: true }));
  assert.match(sheet('Warm0'), /^Close Turkey: warm Warm: Main oven, upper, /);
  assert.match(sheet('Warm again'), /^Close Turkey: warm Warm: Front left, 10 mins /);
});

test('a part with its food’s own name is said once, and is neither its food’s finishing steps nor another part', () => {
  const d = day([['Turkey', '14:30', [['Roast', 'oven', 60]], { finish: [['Carve', 'handsOn', 15]] }]]);
  const item = d.plan.items[0];
  item.parts[0].name = 'Turkey';
  item.parts.push({ id: 'stuffing', name: 'Stuffing', holdMins: 0, readyEarlyMins: 0, heightCm: null, whereToFind: '', madeAheadAs: '', steps: [{ id: 'Mix', kind: 'handsOn', label: 'Mix', mins: 10, earliestFrom: null, reminders: [] }] });
  const P = d.at('09:00');
  assert.deepEqual(P.units.map((u) => [u.id, u.title, u.full]), [['part-Turkey0', 'Turkey', 'Turkey'], ['stuffing', 'Stuffing', 'Stuffing (for Turkey)'], ['i-Turkey0~fin', 'Turkey', 'Turkey']]);
  assert.deepEqual(planRows(d.plan, P).filter((r) => r.key).map((r) => [r.tick, r.name, r.title]), [['Roast0', 'Turkey: roast', 'Turkey'], ['Mix', 'Stuffing: mix', 'Stuffing (for Turkey)'], ['Carve0', 'Turkey: carve', 'Turkey']]);
  assert.deepEqual(P.blocks.map((b) => [b.step.id, b.unit.id]), [['Carve0', 'i-Turkey0~fin'], ['Roast0', 'part-Turkey0'], ['Mix', 'stuffing']]);
  // "Ready 5 mins earlier", asked of the finishing steps by their id, reaches them and not the part of that name.
  nudgeReady(d.plan, P.units[2].id, 5);
  assert.deepEqual([item.finish.readyEarlyMins, item.parts[0].readyEarlyMins, item.parts[1].readyEarlyMins], [5, 0, 0]);
});

// Two foods called "Potatoes", and carrots: each is peeled by hand, then roasts, all at once.
const potatoes = () => day([['Potatoes', '14:30', [['Peel', 'handsOn', 20], ['Roast', 'oven', 60]]], ['Potatoes', '14:30', [['Peel', 'handsOn', 20], ['Roast', 'oven', 60]]], ['Carrots', '14:30', [['Peel', 'handsOn', 20], ['Roast', 'oven', 60]]]],
  { ovens: TWO_OVENS(), kit: [...TINS, piece('tin3', 'roastingTin', 'small', 6)] });

test('two foods of one name: each is placed, ticked and drawn as itself, and a list that would name one twice names it once', () => {
  const d = potatoes();
  let P = d.at('13:00');
  assert.deepEqual(P.units.map((u) => [u.id, u.title]), [['part-Potatoes0', 'Potatoes'], ['part-Potatoes1', 'Potatoes'], ['part-Carrots2', 'Carrots']]);
  // Three jobs by hand at once, for one cook: the list says "Potatoes" once.
  assert.deepEqual(P.issues.map((i) => [i.msg, i.ids]), [['More hands-on jobs at 13:10 than the 1 cook can do: Potatoes, Carrots', ['part-Potatoes0/Peel0', 'part-Potatoes1/Peel1', 'part-Carrots2/Peel2']]]);
  const places = () => ['Roast0', 'Roast1', 'Roast2'].map((id) => { const p = P.place.get(id); return `${p.oven.name}, ${p.kit.id}`; });
  assert.equal(new Set(places()).size, 3, 'each has a tin of its own');
  const was = places();
  // One of the two is said to have gone in early, so its own peeling is over: the other's is still to do.
  setStop(d.plan, P, 'Roast1', 'started');
  P = d.at('13:00');
  assert.deepEqual(states(d.plan, P), { Peel0: 'notStarted', Peel1: 'done', Peel2: 'notStarted', Roast0: 'notStarted', Roast1: 'started', Roast2: 'notStarted' });
  assert.deepEqual(places(), was);
  // In a lane each bar is its own, and says which it is by where and when.
  const rows = planRows(d.plan, P), L = lanesOf(P, rows, { lo: toMin('12:30'), hi: toMin('15:00'), px: 1000 });
  const bars = L.ovens.flatMap((o) => o.bars).filter((b) => b.row.food === 'Potatoes');
  assert.deepEqual(bars.map((b) => [b.row.tick, barLabel(P, b.row, P.now)]).sort(), [
    ['Roast0', 'Potatoes: roast, 13:30 to 14:30, Main oven, upper'],
    ['Roast1', 'Potatoes: roast, 13:00 to 14:00, Small oven, shelf, Started 13:00 · ready at 14:00']]);
});

test('in cook mode two rows of one name at one time keep their order, whichever of them is ticked', () => {
  const order = (d, P) => cookRows(d.plan, P, { showing: true }).rows.filter((r) => r.kind === 'oven').map((r) => `${hm(r.due)} ${r.tick} ${r.name}`);
  const want = ['13:30 Roast2 Carrots: roast', '13:30 Roast0 Potatoes: roast', '13:30 Roast1 Potatoes: roast'];
  for (const id of [null, 'Roast0', 'Roast1', 'Roast2']) {
    const d = potatoes();
    if (id) setStop(d.plan, d.at('13:00'), id, 'started');
    const P = d.at('13:00');
    // Started at 13:00, a roast's row comes first of the three in the plan's own order: here it must not.
    if (id) assert.equal(planRows(d.plan, P).filter((r) => r.kind === 'oven')[0].tick, id);
    assert.deepEqual(order(d, P), want, `after ${id ?? 'nothing'} is ticked`);
  }
});

// Two bakes for a first course at 12:30, and a tall turkey for the main at 13:00 that only the main oven holds. Said
// not to have started at 10:30, the turkey makes the main late; serving it later frees the small oven for the bakes.
function lateTurkey(first, second) {
  const d = day([[first, '12:30', [['Bake', 'oven', 45, { tempC: 200 }]]], [second, '12:30', [['Bake', 'oven', 45, { tempC: 200 }]]],
    ['Turkey', '13:00', [['Roast', 'oven', 180, { tempC: 160 }]], { cm: 20 }], ['Sprouts', '13:00', [['Roast', 'oven', 60, { tempC: 200 }]]], ['Parsnips', '13:00', [['Roast', 'oven', 60, { tempC: 200 }]]]],
  { ovens: TWO_OVENS(), kit: ['tin1', 'tin2', 'tin3', 'tin4', 'tin5'].map((id) => piece(id, 'roastingTin', 'small', 6)) });
  setStop(d.plan, d.at('10:20'), 'Roast2', 'notStarted');
  const P = d.at('10:30');
  return { ...d, P, fix: proposeFix(d.doc, d.plan, d.clock('10:30'), P) };
}

test('Placido’s fix names each food that changes oven once: one whose name is part of another’s is not left out', () => {
  const { P, fix } = lateTurkey('Ham hock', 'Ham');
  assert.equal(fix.kind, 'push');
  const oven = (X, id) => X.place.get(id).oven.name;
  assert.deepEqual(['Bake0', 'Bake1'].map((id) => [oven(P, id), oven(fix.P, id)]), [['Main oven', 'Small oven'], ['Main oven', 'Small oven']]);
  assert.equal(fix.text, 'Serve the course at 13:00 at 13:30, not 13:00. Ham hock goes in the small oven instead. Ham goes in the small oven instead. Everything else is fine.');
  // Two foods of one name both move, and the sentence is said once.
  const same = lateTurkey('Tart', 'Tart');
  assert.deepEqual(['Bake0', 'Bake1'].map((id) => oven(same.fix.P, id)), ['Small oven', 'Small oven']);
  assert.equal(same.fix.text, 'Serve the course at 13:00 at 13:30, not 13:00. Tart goes in the small oven instead. Everything else is fine.');
});
