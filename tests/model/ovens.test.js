// The inside of an oven, and what fits where: what Kitchen draws and says, worked out away from the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitsOn, hasShelves, insideOf, ovensFor, placesOfOven, whenMoving } from '../../js/model/ovens.js';
import { fourSetups, homeKit, homeOvens, plainOven } from '../helpers.js';

const drawn = (oven) => insideOf(oven).setups.map((x) => x.shelves.map((s) => `${s.name} ${s.depthCm}${s.stays ? '*' : ''}`).join(', '));
const names = (xs) => xs.map((x) => x.name);
const bottom = () => homeOvens()[1];

test('a shelf is drawn as deep as the headrooms down to it, and one in every setup at its deepest in all of them', () => {
  // With each upper shelf named for itself, as racks on different runners are, only the lower one is shared.
  const apart = fourSetups();
  ['Middle', 'High', 'Low'].forEach((name, i) => { apart.setups[i].shelves[0].name = name; });
  const inside = insideOf(apart);
  assert.equal(inside.heightCm, 27);
  assert.deepEqual(drawn(apart), ['Middle 15, Lower 27*', 'High 5, Lower 27*', 'Low 21, Lower 27*', 'Lower 27*']);
  assert.deepEqual(inside.outOfOrder, []);
  // The space over each shelf is what's drawn; its headroom is what was typed.
  assert.deepEqual(inside.setups[0].shelves.map((s) => [s.spaceCm, s.headroomCm]), [[15, 15], [12, 10]]);
});

test('fourSetups() calls its upper shelf "Upper" in three setups, so that is one place, at its deepest in all three', () => {
  // The planner keeps food on "Upper" in while the shelves move between those three, so it is drawn 21 down in each,
  // and the lower shelf under the tallest space below it: 21 more.
  const inside = insideOf(fourSetups());
  assert.deepEqual(drawn(fourSetups()), ['Upper 21, Lower 42*', 'Upper 21, Lower 42*', 'Upper 21, Lower 42*', 'Lower 42*']);
  assert.deepEqual([inside.heightCm, inside.outOfOrder], [42, []]);
  assert.deepEqual(whenMoving(fourSetups(), 'two', 'two-up'), { kind: 'same', setups: ['Tall below', 'Tall above'] });
});

test('the base shelf of the home kitchen\'s bottom oven sits at 26.5cm in all four setups', () => {
  assert.equal(insideOf(bottom()).heightCm, 26.5);
  assert.deepEqual(drawn(bottom()), ['Middle shelf 15, Base shelf 26.5*', 'Upper shelf 5, Base shelf 26.5*', 'Lower shelf 21, Base shelf 26.5*', 'Base shelf 26.5*']);
  // One rack on one of three runners: nothing is in every setup, and the inside is as tall as the lowest runner.
  const top = homeOvens()[0];
  assert.equal(insideOf(top).heightCm, 16.5);
  assert.deepEqual(drawn(top), ['Lower shelf 16.5', 'Middle shelf 11.5', 'Upper shelf 5.5']);
});

test('an oven with one setup has nothing that stays put, and one with no shelves has no inside', () => {
  const one = plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]]);
  assert.deepEqual(drawn(one), ['Upper 18, Lower 40']);
  assert.equal(insideOf(one).heightCm, 40);
  assert.equal(whenMoving(one, 's1', 'main-upper'), null);
  const none = { ...one, setups: [{ id: 's1', name: '', how: '', shelves: [] }] };
  assert.deepEqual([insideOf(none).heightCm, insideOf(none).setups[0].shelves], [0, []]);
  assert.deepEqual([hasShelves(one), hasShelves({ ...one, kind: 'none' }), hasShelves({ ...one, kind: 'none', grills: true })], [true, false, true]);
});

test('a moving shelf listed under one that stays put keeps its own headroom below it', () => {
  const oven = plainOven('o', 'Oven', []);
  const shelf = (id, name, headroomCm) => ({ id, name, headroomCm, crisps: true });
  oven.setups = [
    { id: 'a', name: 'A', how: '', shelves: [shelf('a1', 'Top', 10), shelf('a2', 'Floor', 6)] },
    { id: 'b', name: 'B', how: '', shelves: [shelf('b1', 'Top', 14)] },
  ];
  // Top is in both, at 14 at its deepest: in A the floor is drawn 6 below that.
  assert.deepEqual(drawn(oven), ['Top 14*, Floor 20', 'Top 14*']);
  assert.equal(insideOf(oven).heightCm, 20);
});

test('a place in two setups of three is drawn at one depth in both, the deepest it comes to, and does not stay put', () => {
  const oven = plainOven('o', 'Oven', []);
  const shelf = (id, name, headroomCm) => ({ id, name, headroomCm, crisps: true });
  oven.setups = [
    { id: 'a', name: 'A', how: '', shelves: [shelf('a1', 'High', 6), shelf('a2', 'Rack', 8), shelf('a3', 'Floor', 16)] },
    { id: 'b', name: 'B', how: '', shelves: [shelf('b1', 'Rack', 19), shelf('b2', 'Floor', 11)] },
    { id: 'c', name: 'C', how: '', shelves: [shelf('c1', 'Floor', 30)] },
  ];
  // Rack has 6 + 8 above it in A and 19 in B: it is 19 down in both. Floor, in all three, is the only one that stays.
  assert.deepEqual(drawn(oven), ['High 6, Rack 19, Floor 35*', 'Rack 19, Floor 35*', 'Floor 35*']);
  const inside = insideOf(oven);
  assert.deepEqual([inside.heightCm, inside.outOfOrder], [35, []]);
  // The space over it is drawn taller in A than its headroom there, which is still what was typed.
  assert.deepEqual(inside.setups[0].shelves.map((s) => [s.name, s.spaceCm, s.headroomCm]), [['High', 6, 6], ['Rack', 13, 8], ['Floor', 16, 16]]);
  assert.deepEqual(whenMoving(oven, 'a', 'a2'), { kind: 'same', setups: ['B'] });
  assert.deepEqual(placesOfOven(oven).map((p) => [p.name, p.depthCm, p.every]), [['High', 6, false], ['Rack', 19, false], ['Floor', 35, true]]);
});

test('two places in two setups of three, listed in opposite orders there, are drawn as listed and named', () => {
  const oven = plainOven('o', 'Oven', []);
  const shelf = (id, name) => ({ id, name, headroomCm: 10, crisps: true });
  oven.setups = [
    { id: 'a', name: 'A', how: '', shelves: [shelf('a1', 'Rack'), shelf('a2', 'Tray'), shelf('a3', 'Floor')] },
    { id: 'b', name: 'B', how: '', shelves: [shelf('b1', 'Tray'), shelf('b2', 'Rack'), shelf('b3', 'Floor')] },
    { id: 'c', name: 'C', how: '', shelves: [shelf('c1', 'Floor')] },
  ];
  const inside = insideOf(oven);
  assert.deepEqual(drawn(oven), ['Rack 10, Tray 20, Floor 30*', 'Tray 10, Rack 20, Floor 30*', 'Floor 30*']);
  assert.deepEqual([...inside.outOfOrder].sort(), ['Rack', 'Tray']);
});

test('two shelves that stay put, listed in opposite orders, are drawn as they are listed and named', () => {
  const oven = plainOven('o', 'Oven', []);
  const shelf = (id, name) => ({ id, name, headroomCm: 10, crisps: true });
  oven.setups = [
    { id: 'a', name: 'A', how: '', shelves: [shelf('a1', 'Rack'), shelf('a2', 'Tray')] },
    { id: 'b', name: 'B', how: '', shelves: [shelf('b1', 'Tray'), shelf('b2', 'Rack')] },
  ];
  const inside = insideOf(oven);
  assert.deepEqual(drawn(oven), ['Rack 10, Tray 20', 'Tray 10, Rack 20']);
  assert.deepEqual([...inside.outOfOrder].sort(), ['Rack', 'Tray']);
  assert.equal(inside.heightCm, 20);
});

test('what becomes of a shelf when the setup changes: it stays put, is in the same place in some, or moves', () => {
  const oven = bottom();
  assert.deepEqual(whenMoving(oven, 'below', 'below-base'), { kind: 'stays', setups: ['Two shelves', 'Tall above', 'One shelf'] });
  assert.deepEqual(whenMoving(oven, 'below', 'below-upper'), { kind: 'moves', setups: [] });
  // A fifth setup with the middle shelf where "Two shelves" has it.
  oven.setups.push({ id: 'five', name: 'Three', how: '', shelves: [{ id: 'five-middle', name: 'Middle shelf', headroomCm: 15, crisps: true }, { id: 'five-base', name: 'Base shelf', headroomCm: 11.5, crisps: false }] });
  assert.deepEqual(whenMoving(oven, 'five', 'five-middle'), { kind: 'same', setups: ['Two shelves'] });
  assert.deepEqual(names(placesOfOven(oven).filter((p) => p.every)), ['Base shelf']);
  assert.deepEqual(placesOfOven(oven).map((p) => [p.name, p.depthCm]), [['Middle shelf', 15], ['Base shelf', 26.5], ['Upper shelf', 5], ['Lower shelf', 21]]);
});

test('for a shelf, every piece of kit but pans fits, is too tall for it, or is too big for the oven', () => {
  const oven = bottom(), kit = homeKit(), shelf = (setup, id) => oven.setups.find((x) => x.id === setup).shelves.find((s) => s.id === id);
  const upper = fitsOn(oven, shelf('below', 'below-upper'), kit);
  assert.deepEqual(names(upper.fits), ['MC 42 medium', 'MC 42 shallow (1)', 'MC 42 shallow (2)']);
  assert.deepEqual(names(upper.tooTall), ['MC 42 deep', 'LC 33 deep', 'LC 40 oval casserole', 'LC 36 oval casserole']);
  assert.deepEqual(names(upper.tooBig), ['LC 37 cast iron']);
  const base = fitsOn(oven, shelf('below', 'below-base'), kit);
  assert.deepEqual([names(base.tooTall), names(base.tooBig), base.fits.length], [[], ['LC 37 cast iron'], 7]);
  // A piece exactly as tall as the headroom fits; a pan is in none of the lists.
  const exact = fitsOn(oven, { headroomCm: 7 }, kit);
  assert.ok(names(exact.fits).includes('MC 42 deep'));
  assert.ok(![...exact.fits, ...exact.tooTall, ...exact.tooBig].some((x) => x.kind === 'pan'));
});

test('for a piece of kit, the ovens where it fits on at least one shelf of one setup, and why if there are none', () => {
  const kitchen = { ovens: homeOvens() }, piece = (name) => homeKit().find((x) => x.name === name);
  const said = (name) => { const f = ovensFor(kitchen, piece(name)); return [names(f.ovens), f.why]; };
  assert.deepEqual(said('LC 33 deep'), [['Top oven', 'Bottom oven', 'Combi microwave'], null]);
  assert.deepEqual(said('LC 40 oval casserole'), [['Bottom oven'], null]);
  assert.deepEqual(said('LC 37 cast iron'), [[], 'big']);
  // Too tall for every shelf, though it would go in on its width and depth.
  assert.deepEqual(ovensFor(kitchen, { ...piece('LC 33 deep'), heightCm: 40 }).why, 'tall');
  // An oven that only microwaves has no shelf to fit on, and isn't one of the ovens counted.
  kitchen.ovens[2].kind = 'none';
  assert.deepEqual([names(ovensFor(kitchen, piece('LC 33 deep')).ovens), ovensFor(kitchen, piece('LC 33 deep')).of], [['Top oven', 'Bottom oven'], 2]);
});
