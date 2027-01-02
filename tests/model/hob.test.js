// Placido on the hob: the zone he chooses for a step left to him, the saucepan he chooses for one that asks, what
// he says when there is none, and what a document saved before he chose becomes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute, applyPicks } from '../../js/model/compute.js';
import { hobRuns } from '../../js/model/hob.js';
import { load, serialize, skeleton, MIGRATIONS, SCHEMA } from '../../js/model/store.js';
import { isWhole } from '../../js/model/damage.js';
import { printsOf, changedSince } from '../../js/model/copy.js';
import { proposeFix, applyFix, undoFix } from '../../js/model/fix.js';
import * as edit from '../../js/model/edit.js';
import * as kitchens from '../../js/model/kitchens.js';
import { hm } from '../../js/model/time.js';
import { christmas, fixtureText, meal, oldSnapshot, piece, OFF_DAY } from '../helpers.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));

const zone = (id, name, occupies) => ({ id, name, note: '', ...(occupies && { occupies }) });
const FOUR = [zone('z1', 'Back left'), zone('z2', 'Front left'), zone('z3', 'Front right'), zone('z4', 'Back right')];
const pan = (id, size, kind = 'pan') => ({ id, name: id, kind, size });
// A frying pan and a casserole come first, and are never his to choose.
const PANS = [pan('fry', 'small', 'fryingPan'), piece('pot', 'casserole', 'small', 12), pan('small', 'small'), pan('medium', 'medium'), pan('large', 'large')];
// A hob step left to Placido, in nothing; `more` says otherwise.
const hob = (label, mins = 10, more = {}) => [label, 'hob', mins, { hobZoneId: 'auto', ...more }];
// A food of one hob step, on the hob for the `mins` before it's served.
const boil = (name, at, more = {}, mins = 10) => [name, at, [hob('Boil ' + name, mins, more)]];
const day = (foods, { zones = FOUR, kit = PANS } = {}) => meal(foods, { zones, kit });
// Where each hob step is, by its label: "z1", or "z1 in small"; "nowhere" with no zone.
const where = (P) => Object.fromEntries(P.blocks.filter((b) => b.step.kind === 'hob').map((b) => {
  const { zone: z, kit: k } = P.onHob(b.step);
  return [b.step.label, `${z ? z.id : 'nowhere'}${k ? ' in ' + k.id : ''}`];
}));
const bad = (P) => P.issues.filter((i) => i.lvl === 'bad').map((i) => i.msg);
// Computes the plan and keeps Placido's choices, as drawing a page does.
const drawn = ({ doc, plan }, clock = OFF_DAY) => { const P = compute(doc, plan, clock); applyPicks(plan, P.picks); return P; };
const stepsOf = (plan) => plan.items.flatMap((i) => [...i.parts.flatMap((p) => p.steps), ...(i.finish?.steps || [])]);
const step = (plan, label) => stepsOf(plan).find((s) => s.label === label);

/* ---------- zones ---------- */

test('1. two steps at once, both left to him, go on different zones, in Kitchen\'s order', () => {
  const P = compute(...Object.values(day([boil('A', '13:00'), boil('B', '13:00'), boil('C', '13:30')])), OFF_DAY);
  assert.deepEqual(where(P), { 'Boil A': 'z1', 'Boil B': 'z2', 'Boil C': 'z1' });
  assert.deepEqual(bad(P), []);
});

test('2. a step set by hand is placed first and never moved; one left to him goes round it', () => {
  const made = day([boil('A', '13:00'), boil('B', '13:00', { hobZoneId: 'z1' })]);
  assert.deepEqual(where(drawn(made)), { 'Boil A': 'z2', 'Boil B': 'z1' });
  // Where he last put it counts for nothing against a step set there by hand.
  step(made.plan, 'Boil A').lastPlacement = 'z1||';
  assert.deepEqual(where(drawn(made)), { 'Boil A': 'z2', 'Boil B': 'z1' });
  assert.equal(step(made.plan, 'Boil B').hobZoneId, 'z1');
  assert.deepEqual(bad(drawn(made)), []);
});

test('3. he never chooses a bridge, and a bridge set by hand keeps him off both its zones', () => {
  const bridged = [zone('bridge', 'Bridge', ['z1', 'z2']), ...FOUR.slice(0, 3)];
  // The bridge is listed first, and three steps want a zone: he fills the three plain ones.
  assert.deepEqual(where(compute(...Object.values(day([boil('A', '13:00'), boil('B', '13:00'), boil('C', '13:00')], { zones: bridged })), OFF_DAY)), { 'Boil A': 'z1', 'Boil B': 'z2', 'Boil C': 'z3' });
  // With a fourth, it has nowhere to go rather than the bridge.
  const four = compute(...Object.values(day([boil('A', '13:00'), boil('B', '13:00'), boil('C', '13:00'), boil('D', '13:00')], { zones: bridged })), OFF_DAY);
  assert.equal(where(four)['Boil D'], 'nowhere');
  // A step set to the bridge by hand takes zones 1 and 2: one left to him has zone 3, and the next nowhere.
  const P = compute(...Object.values(day([boil('A', '13:00'), boil('B', '13:00'), boil('Fish', '13:00', { hobZoneId: 'bridge' })], { zones: bridged })), OFF_DAY);
  assert.deepEqual(where(P), { 'Boil A': 'z3', 'Boil B': 'nowhere', 'Boil Fish': 'bridge' });
  assert.deepEqual(bad(P), ['There are no available hob zones 12:50–13:00 for B: boil b']);
});

test('4. a run of hob steps shares one zone and one pan and is never split; hob, rest, hob is two runs', () => {
  const auto = { kitId: 'auto', minSize: 'small' };
  // Sauce: three hob steps back to back, 12:35–13:00. Another food is set to zone 1 for the middle of it only.
  const run = day([['Sauce', '13:00', [hob('Sweat', 10, auto), hob('Reduce', 5, { ...auto, minSize: 'medium' }), hob('Finish', 10, auto)]], boil('Peas', '12:50', { hobZoneId: 'z1' }, 5)]);
  const P = compute(run.doc, run.plan, OFF_DAY);
  assert.deepEqual(hobRuns(P.blocks).map((r) => r.map((b) => b.step.label)), [['Sweat', 'Reduce', 'Finish'], ['Boil Peas']]);
  // One zone that is free for all of it, and one pan big enough for its biggest step.
  assert.deepEqual(where(P), { Sweat: 'z2 in medium', Reduce: 'z2 in medium', Finish: 'z2 in medium', 'Boil Peas': 'z1' });
  // With a rest in the middle the two hob steps are two runs, and each takes the first zone free for it.
  const two = day([['Sauce', '13:00', [hob('Sweat'), ['Cool', 'rest', 5], hob('Finish')]], boil('Peas', '13:00', { hobZoneId: 'z1' }, 5)]);
  const Q = compute(two.doc, two.plan, OFF_DAY);
  assert.deepEqual(hobRuns(Q.blocks).map((r) => r.map((b) => b.step.label)), [['Sweat'], ['Finish'], ['Boil Peas']]);
  assert.deepEqual(where(Q), { Sweat: 'z1', Finish: 'z2', 'Boil Peas': 'z1' });
});

test('4a. a run with a step set by hand follows it, and a step whose run\'s zone is taken has nowhere to go', () => {
  // Sweat is set to zone 3; Finish, left to him, follows it there though zone 1 is first and free.
  const made = day([['Sauce', '13:00', [hob('Sweat', 10, { hobZoneId: 'z3', kitId: 'fry' }), hob('Finish', 10, { kitId: 'auto', minSize: 'large' })]]]);
  // In the frying pan the run is in by hand, whatever size it asked for.
  assert.deepEqual(where(compute(made.doc, made.plan, OFF_DAY)), { Sweat: 'z3 in fry', Finish: 'z3 in fry' });
  // Another food set to zone 3 while Finish is on: the run isn't split, so Finish has nowhere to go.
  const taken = day([['Sauce', '13:00', [hob('Sweat', 10, { hobZoneId: 'z3' }), hob('Finish')]], boil('Peas', '13:00', { hobZoneId: 'z3' }, 5)]);
  const P = compute(taken.doc, taken.plan, OFF_DAY);
  assert.deepEqual(where(P), { Sweat: 'z3', Finish: 'nowhere', 'Boil Peas': 'z3' });
  assert.deepEqual(bad(P), ['Front right isn’t available 12:50–13:00 for Sauce: finish']);
  assert.deepEqual(P.issues[0].ids, ['part-Sauce/Finish']);
});

test('5. a step that has begun stays on its zone and in its pan, and the rest of its run follows', () => {
  const auto = { kitId: 'auto', minSize: 'small' };
  const make = () => {
    const made = day([['Gravy', '13:00', [hob('Sweat', 20, auto), hob('Finish', 10, auto)]], boil('Peas', '12:45', { hobZoneId: 'z3' }, 5)]);
    step(made.plan, 'Sweat').lastPlacement = 'z3||large';
    return made;
  };
  // Not begun: the peas are set to the zone it was on, so the run moves, and it takes the smallest pan.
  const before = make();
  assert.deepEqual(where(compute(before.doc, before.plan, OFF_DAY)), { Sweat: 'z1 in small', Finish: 'z1 in small', 'Boil Peas': 'z3' });
  // Begun, at 12:35 in a rehearsal: it stays on zone 3 in the large pan, and Finish follows. The peas clash with it.
  const begun = make();
  begun.plan.rehearsalTime = 12 * 60 + 35;
  const P = compute(begun.doc, begun.plan, OFF_DAY);
  assert.equal(P.blocks.find((b) => b.step.label === 'Sweat').state, 'started');
  assert.deepEqual(where(P), { Sweat: 'z3 in large', Finish: 'z3 in large', 'Boil Peas': 'z3' });
  assert.deepEqual(bad(P), ['Hob clash 12:40–12:45: Gravy (Front right) and Peas (Front right)']);
  // Set elsewhere by hand since, it is there.
  step(begun.plan, 'Sweat').hobZoneId = 'z4';
  step(begun.plan, 'Sweat').kitId = 'medium';
  assert.deepEqual(where(compute(begun.doc, begun.plan, OFF_DAY)), { Sweat: 'z4 in medium', Finish: 'z4 in medium', 'Boil Peas': 'z3' });
});

test('6. a step keeps its zone when an earlier zone comes free, and moves only when it has to', () => {
  const made = day([boil('A', '13:00'), boil('B', '13:00'), boil('C', '13:00', { hobZoneId: 'z4' })]);
  assert.deepEqual(where(drawn(made)), { 'Boil A': 'z1', 'Boil B': 'z2', 'Boil C': 'z4' });
  assert.equal(step(made.plan, 'Boil B').lastPlacement, 'z2||');
  // A goes: zone 1 is free, and B stays where it was.
  made.plan.items = made.plan.items.filter((i) => i.name !== 'A');
  assert.deepEqual(where(drawn(made)), { 'Boil B': 'z2', 'Boil C': 'z4' });
  // C is set to B's zone: now B has to move, to the first that's free.
  step(made.plan, 'Boil C').hobZoneId = 'z2';
  assert.deepEqual(where(drawn(made)), { 'Boil B': 'z1', 'Boil C': 'z2' });
  assert.deepEqual(bad(drawn(made)), []);
});

test('7. more steps than zones: one issue names the step and the time, the rest are placed, and the same step is left out every time', () => {
  const made = day([boil('A', '13:00'), boil('B', '13:00'), boil('C', '13:00', {}, 5)], { zones: FOUR.slice(0, 2) });
  for (let n = 0; n < 3; n++) {
    const P = drawn(made);
    assert.deepEqual(where(P), { 'Boil A': 'z1', 'Boil B': 'z2', 'Boil C': 'nowhere' }, `run ${n + 1}`);
    assert.deepEqual(P.issues.map((i) => [i.lvl, i.msg, i.ids]), [['bad', 'There are no available hob zones 12:55–13:00 for C: boil c', ['part-C/Boil C']]]);
  }
  // The one left out is the last to go on; of two that go on together, the one later on the menu.
  const first = day([boil('A', '13:00'), boil('B', '13:00', {}, 15), boil('C', '13:00')], { zones: FOUR.slice(0, 2) });
  assert.deepEqual(where(compute(first.doc, first.plan, OFF_DAY)), { 'Boil A': 'z2', 'Boil B': 'z1', 'Boil C': 'nowhere' });
  // A run with nowhere to go is one issue, from its first start to its last end, with every step's key.
  const run = day([boil('A', '13:00', { hobZoneId: 'z1' }, 30), boil('B', '13:00', { hobZoneId: 'z2' }, 30), ['Sauce', '13:00', [hob('Sweat'), hob('Finish')]]], { zones: FOUR.slice(0, 2) });
  const P = compute(run.doc, run.plan, OFF_DAY);
  assert.deepEqual(P.issues.map((i) => [i.msg, i.ids]), [['There are no available hob zones 12:40–13:00 for Sauce', ['part-Sauce/Sweat', 'part-Sauce/Finish']]]);
  // One step left out rather than a run of two: as few steps as possible have nowhere to go.
  const few = day([['Sauce', '13:00', [hob('Sweat'), hob('Finish')]], boil('A', '13:00', {}, 20)], { zones: FOUR.slice(0, 1) });
  assert.deepEqual(where(compute(few.doc, few.plan, OFF_DAY)), { Sweat: 'z1', Finish: 'z1', 'Boil A': 'nowhere' });
  // A kitchen with no zones at all: every step has nowhere to go, and says so.
  const none = day([boil('A', '13:00')], { zones: [] });
  assert.deepEqual(bad(compute(none.doc, none.plan, OFF_DAY)), ['There are no available hob zones 12:50–13:00 for A: boil a']);
});

test('8. a zone id the kitchen doesn\'t have is planned as "Placido decides", and a page sets it so', () => {
  const made = day([boil('A', '13:00', { hobZoneId: 'portable' }), boil('B', '13:00', { hobZoneId: null })]);
  const P = compute(made.doc, made.plan, OFF_DAY);
  assert.deepEqual(where(P), { 'Boil A': 'z1', 'Boil B': 'z2' });
  assert.deepEqual(P.issues, []);
  assert.deepEqual(stepsOf(made.plan).map((s) => s.hobZoneId), ['portable', null], 'expected the planner to leave the plan alone');
  edit.settleZones(made.plan, made.doc.kitchens[0]);
  assert.deepEqual(stepsOf(made.plan).map((s) => s.hobZoneId), ['auto', 'auto']);
  // Removing a zone on Kitchen leaves the step set to it for him, and so does moving the plan to another kitchen.
  const set = day([boil('A', '13:00', { hobZoneId: 'z3' })]);
  kitchens.remove(set.doc, 'k', 'hob', 'z3');
  assert.deepEqual([where(compute(set.doc, set.plan, OFF_DAY)), bad(compute(set.doc, set.plan, OFF_DAY))], [{ 'Boil A': 'z1' }, []]);
  const moved = day([boil('A', '13:00', { hobZoneId: 'z3' })]);
  moved.doc.kitchens.push({ id: 'other', name: 'Other', ovens: [], hobZones: [zone('r1', 'Ring 1')] });
  moved.plan.kitchenId = 'other';
  assert.deepEqual(where(compute(moved.doc, moved.plan, OFF_DAY)), { 'Boil A': 'r1' });
});

test('a plan doesn\'t count as changed because Placido chose, or because a page settled a zone that has gone', () => {
  const made = day([boil('A', '13:00', { kitId: 'auto', minSize: 'small' }), boil('B', '13:00', { hobZoneId: 'portable' })]);
  made.doc.lastDownloaded = '2026-12-27T10:00';
  const kept = printsOf(made.doc);
  drawn(made);
  edit.settleZones(made.plan, made.doc.kitchens[0]);
  assert.equal(step(made.plan, 'Boil A').lastPlacement, 'z1||small');
  assert.equal(step(made.plan, 'Boil B').hobZoneId, 'auto');
  assert.deepEqual(changedSince(made.doc, kept), { plans: [], kitchen: false });
  step(made.plan, 'Boil A').hobZoneId = 'z2';
  assert.deepEqual(changedSince(made.doc, kept).plans, ['Meal']);
});

/* ---------- pans ---------- */

test('9. he chooses the smallest saucepan that is big enough, never a frying pan or a casserole, and never one another part is using then', () => {
  const auto = (minSize) => ({ kitId: 'auto', minSize });
  const P = compute(...Object.values(day([boil('A', '13:00', auto('small')), boil('B', '13:30', auto('medium')), boil('C', '14:00', auto('large'))])), OFF_DAY);
  assert.deepEqual(where(P), { 'Boil A': 'z1 in small', 'Boil B': 'z1 in medium', 'Boil C': 'z1 in large' });
  // Two at once that would each take the small one: the second takes the next size up.
  const two = compute(...Object.values(day([boil('A', '13:00', auto('small')), boil('B', '13:00', auto('small'))])), OFF_DAY);
  assert.deepEqual([where(two), bad(two)], [{ 'Boil A': 'z1 in small', 'Boil B': 'z2 in medium' }, []]);
  // One set to the small pan by hand, on at the same time: he goes round it.
  const hand = compute(...Object.values(day([boil('A', '13:00', auto('small')), boil('B', '13:00', { kitId: 'small' })])), OFF_DAY);
  assert.deepEqual([where(hand), bad(hand)], [{ 'Boil A': 'z1 in medium', 'Boil B': 'z2 in small' }, []]);
  // A step set to "Nothing" stays on nothing, in a run whose other step is his to choose for.
  const run = day([['Sauce', '13:00', [hob('Sweat', 10, auto('small')), hob('Rest on the heat', 5, { kitId: null }), hob('Finish', 10, auto('medium'))]]]);
  assert.deepEqual(where(compute(run.doc, run.plan, OFF_DAY)), { Sweat: 'z1 in medium', 'Rest on the heat': 'z1', Finish: 'z1 in medium' });
});

test('9a. a clean pan before one that needs washing, more so with under 10 minutes to wash it; and the pan he chose before', () => {
  const auto = { kitId: 'auto', minSize: 'small' };
  // A has the small pan until 13:00. B, half an hour later, takes a clean medium one (0.3) over washing the small (2).
  const clean = compute(...Object.values(day([boil('A', '13:00', auto), boil('B', '13:40', auto)])), OFF_DAY);
  assert.deepEqual(where(clean), { 'Boil A': 'z1 in small', 'Boil B': 'z1 in medium' });
  assert.deepEqual(clean.extras.filter((x) => x.type === 'wash'), []);
  // With only large pans besides, two sizes up (0.6) still beats washing (2).
  const big = compute(...Object.values(day([boil('A', '13:00', auto), boil('B', '13:40', auto)], { kit: [pan('small', 'small'), pan('large', 'large')] })), OFF_DAY);
  assert.equal(where(big)['Boil B'], 'z1 in large');
  // Within one part the pan is used again at no cost: there is nothing to wash.
  const part = day([['Sauce', '13:00', [hob('Sweat', 10, auto), ['Cool', 'rest', 20], hob('Finish', 10, auto)]]]);
  const P = compute(part.doc, part.plan, OFF_DAY);
  assert.deepEqual([where(P), P.extras.filter((x) => x.type === 'wash').length], [{ Sweat: 'z1 in small', Finish: 'z1 in small' }, 0]);
  // The pan he chose before (0.5 to leave it) is kept over a smaller one that has come free (0.3 a size).
  const kept = day([boil('A', '13:00', auto)]);
  step(kept.plan, 'Boil A').lastPlacement = 'z1||medium';
  assert.equal(where(compute(kept.doc, kept.plan, OFF_DAY))['Boil A'], 'z1 in medium');
  step(kept.plan, 'Boil A').lastPlacement = 'z1||large';
  assert.equal(where(compute(kept.doc, kept.plan, OFF_DAY))['Boil A'], 'z1 in small', 'expected two sizes too big (0.6) to be worth leaving (0.5)');
});

test('10. no pan free, and no pan that big at all, are an issue each, and the step keeps its zone', () => {
  const auto = (minSize) => ({ kitId: 'auto', minSize });
  const P = compute(...Object.values(day([boil('A', '13:00', auto('small')), boil('B', '13:00', auto('small'))], { kit: [pan('fry', 'large', 'fryingPan'), pan('medium', 'medium')] })), OFF_DAY);
  assert.deepEqual(where(P), { 'Boil A': 'z1 in medium', 'Boil B': 'z2' });
  assert.deepEqual(P.issues.map((i) => [i.lvl, i.msg, i.ids]), [['bad', 'No small or bigger pan is available 12:50–13:00 for B: boil b', ['part-B/Boil B']]]);
  const Q = compute(...Object.values(day([boil('A', '13:00', auto('large'))], { kit: [pan('fry', 'large', 'fryingPan'), pan('medium', 'medium')] })), OFF_DAY);
  assert.deepEqual(where(Q), { 'Boil A': 'z1' });
  assert.deepEqual(Q.issues.map((i) => [i.lvl, i.msg, i.ids]), [['bad', 'The kit has no large or bigger pan for A: boil a', ['part-A/Boil A']]]);
  // The same step is left without every time.
  const made = day([boil('A', '13:00', auto('small')), boil('B', '13:00', auto('small'))], { kit: [pan('medium', 'medium')] });
  for (let n = 0; n < 3; n++) assert.deepEqual(where(drawn(made)), { 'Boil A': 'z1 in medium', 'Boil B': 'z2' });
});

test('11. a wash row between two parts\' uses of a pan he chose, and "Only 5 mins to wash" when that is all there is', () => {
  const auto = { kitId: 'auto', minSize: 'small' }, one = [pan('only', 'medium')];
  const P = compute(...Object.values(day([boil('A', '13:00', auto), boil('B', '13:40', auto)], { kit: one })), OFF_DAY);
  assert.deepEqual(where(P), { 'Boil A': 'z1 in only', 'Boil B': 'z1 in only' });
  assert.deepEqual(P.extras.filter((x) => x.type === 'wash').map((x) => [x.id, hm(x.at), hm(x.end), x.text, x.detail]), [['wash:only:Boil A', '13:00', '13:30', 'Wash the only', '(was used for A, next needed for B at 13:30)']]);
  assert.deepEqual(P.issues, []);
  const Q = compute(...Object.values(day([boil('A', '13:00', auto), boil('B', '13:15', auto)], { kit: one })), OFF_DAY);
  assert.deepEqual(Q.issues.map((i) => [i.lvl, i.msg]), [['warn', 'Only 5 mins to wash the only between A and B']]);
  // A pan set by hand does the same.
  const hand = compute(...Object.values(day([boil('A', '13:00', { kitId: 'only' }), boil('B', '13:15', { kitId: 'only' })], { kit: one })), OFF_DAY);
  assert.deepEqual(hand.issues.map((i) => i.msg), Q.issues.map((i) => i.msg));
});

test('the same plan always gives the same choices, and a crowded hob costs little', () => {
  // Twelve foods on at once, on four zones with three pans: far more than fit, so the search runs to its budget.
  const foods = Array.from({ length: 12 }, (_, n) => boil('F' + n, '13:00', { kitId: 'auto', minSize: 'small' }, 10 + n));
  const first = day(foods), again = day(foods);
  const t0 = performance.now(), P = compute(first.doc, first.plan, OFF_DAY), ms = performance.now() - t0;
  assert.deepEqual(where(compute(again.doc, again.plan, OFF_DAY)), where(P));
  assert.equal(Object.values(where(P)).filter((x) => x !== 'nowhere').length, 4);
  assert.equal(Object.values(where(P)).filter((x) => x.includes(' in ')).length, 3);
  assert.ok(ms < 100, `expected a crowded hob in under 100 ms, took ${ms.toFixed(0)} ms`);
});

/* ---------- the saved file ---------- */

// A schema 5 document with one plan of hob steps, each [id, hobZoneId, more].
const saved5 = (steps, more = {}) => ({
  app: 'mise-en-placid', schema: 5, currentPlanId: 'p',
  kitchens: [{ id: 'k', name: 'Kitchen', ovens: [], hobZones: [zone('z1', 'One'), zone('z2', 'Two'), zone('bridge', 'Bridge', ['z1', 'z2'])] }, { id: 'other', name: 'Other', ovens: [], hobZones: [zone('r1', 'Ring')] }],
  kit: [pan('small', 'small')],
  plans: [{ id: 'p', name: 'Plan', kitchenId: 'k', courses: [{ id: 'c', name: 'Main', servedAt: '13:00' }], jobs: [], progress: {}, rehearsalProgress: {},
    items: [{ id: 'i', name: 'Food', courseId: 'c', finish: { holdMins: 0, readyEarlyMins: 0, steps: [{ id: 'fin', kind: 'hob', label: 'Finish', mins: 5, reminders: [], hobZoneId: 'z2', kitId: null }] },
      parts: [{ id: 'part', name: '', holdMins: 0, readyEarlyMins: 0, steps: steps.map(([id, hobZoneId, x = {}]) => ({ id, kind: 'hob', label: id, mins: 10, reminders: [], hobZoneId, kitId: null, ...x })) }] }], ...more }],
});
const after = (doc) => Object.fromEntries(stepsOf(MIGRATIONS[5](doc).plans[0]).map((s) => [s.id, [s.hobZoneId, s.kitId, s.lastPlacement, s.minSize]]));

test('12. schema 6: the migration, case by case', () => {
  assert.equal(MIGRATIONS[5](saved5([])).schema, 6);
  assert.deepEqual(after(saved5([
    ['plain', 'z1'], ['panned', 'z2', { kitId: 'small' }], ['bridged', 'bridge', { kitId: 'small' }], ['missing', 'portable', { kitId: 'small', lastPlacement: 'oven|up|tin' }],
    ['none', null], ['already', 'auto', { lastPlacement: 'z2||', kitId: 'auto', minSize: 'large' }],
  ])), {
    // An ordinary step: left to him, on the zone it was on, in the pan it names. No size is added.
    plain: ['auto', null, 'z1||', undefined],
    panned: ['auto', 'small', 'z2||small', undefined],
    // On a bridge: unchanged.
    bridged: ['bridge', 'small', undefined, undefined],
    // A zone the kitchen doesn't have: left to him, with nowhere it was, whatever it said before.
    missing: ['auto', 'small', undefined, undefined],
    none: ['auto', null, undefined, undefined],
    // Already left to him: left alone.
    already: ['auto', 'auto', 'z2||', 'large'],
    // A finishing step is a step like any other.
    fin: ['auto', null, 'z2||', undefined],
  });
  // By the plan's own kitchen, or the first where it names none that is there.
  assert.deepEqual(after(saved5([['a', 'r1'], ['b', 'z1']], { kitchenId: 'other' })), { a: ['auto', null, 'r1||', undefined], b: ['auto', null, undefined, undefined], fin: ['auto', null, undefined, undefined] });
  assert.deepEqual(after(saved5([['a', 'r1'], ['b', 'z1']], { kitchenId: 'gone' })).b, ['auto', null, 'z1||', undefined]);
  // Kit is unchanged, and so is every step that isn't on the hob.
  const doc = saved5([['a', 'z1']]);
  doc.plans[0].items[0].parts[0].steps.push({ id: 'roast', kind: 'oven', label: '', mins: 30, reminders: [], ovenId: 'auto', kitId: 'auto', hobZoneId: 'z1', lastPlacement: 'o|s|k' });
  const out = MIGRATIONS[5](doc);
  assert.deepEqual(out.kit, doc.kit);
  assert.deepEqual(out.plans[0].items[0].parts[0].steps[1], doc.plans[0].items[0].parts[0].steps[1]);
});

test('12a. schema 6: the migration is pure, and leaves a malformed document for load() to refuse', () => {
  const before = JSON.parse(fixture('saved-by-schema-5.json')), frozen = structuredClone(before), out = MIGRATIONS[5](before);
  assert.deepEqual(before, frozen, 'expected the migration to leave what it was given alone');
  assert.equal(out.schema, 6);
  // Nothing but the hob steps changes: each is left to him, where it was, but the one on the bridge.
  const hobs = (d) => d.plans.flatMap((p) => stepsOf(p).filter((s) => s.kind === 'hob'));
  assert.ok(hobs(before).length >= 20 && hobs(before).every((s) => s.hobZoneId !== 'auto' && !('lastPlacement' in s)));
  assert.deepEqual(hobs(out).map((s) => [s.hobZoneId, s.lastPlacement]), hobs(before).map((s) => (s.hobZoneId === 'bridge' ? ['bridge', undefined] : ['auto', `${s.hobZoneId}||${s.kitId ?? ''}`])));
  const rest = (d) => ({ ...d, schema: 0, plans: d.plans.map((p) => ({ ...p, items: p.items.map((i) => ({ ...i, finish: i.finish && { ...i.finish, steps: i.finish.steps.filter((s) => s.kind !== 'hob') }, parts: i.parts.map((c) => ({ ...c, steps: c.steps.filter((s) => s.kind !== 'hob') })) })) })) });
  assert.deepEqual(rest(out), rest(before));
  // What isn't a list is passed through, and refused on loading.
  for (const odd of [{ plans: 'none' }, { plans: [null, 7, 'plan'] }, { kitchens: 'gone' }, { kitchens: [null, { id: 'k', hobZones: 'none' }] }, { plans: [{ id: 'p', items: 'none' }] },
    { plans: [{ id: 'p', items: [null, { id: 'i', parts: 'none', finish: 3 }, { id: 'j', parts: [null, { id: 'c', steps: 'none' }, { id: 'd', steps: [null, 4, { id: 's', kind: 'hob', hobZoneId: 'z1' }] }] }] }] }]) {
    const doc = { ...saved5([['a', 'z1']]), ...odd }, copy = structuredClone(doc);
    const got = MIGRATIONS[5](doc);
    assert.deepEqual(doc, copy);
    assert.equal(got.schema, 6);
    assert.throws(() => load(JSON.stringify(doc)), /damaged|can’t be read|cannot be read|doesn’t look like/i, JSON.stringify(odd));
  }
  assert.equal(MIGRATIONS[5]({ app: 'mise-en-placid', schema: 5, plans: 'none', kitchens: 'gone' }).plans, 'none');
});

test('13. schema 6: a document saved before it loads and plans the same, every hob row on its old zone; saving it again changes nothing', () => {
  const text = fixture('saved-by-schema-5.json'), was = JSON.parse(fixture('plans-on-schema-1.json'));
  assert.equal(JSON.parse(text).schema, 5);
  const doc = load(text);
  assert.equal(doc.schema, SCHEMA);
  assert.deepEqual(doc.plans.map((p) => p.id), Object.keys(was));
  for (const plan of doc.plans) assert.deepEqual(plain(oldSnapshot(doc, plan)), was[plan.id], plan.name);
  // Each hob step is where the file had it.
  const old = JSON.parse(text);
  for (const [n, plan] of doc.plans.entries()) {
    const P = compute(doc, plan, OFF_DAY), set = Object.fromEntries(stepsOf(old.plans[n]).filter((s) => s.kind === 'hob').map((s) => [s.id, [s.hobZoneId, s.kitId]]));
    assert.ok(Object.keys(set).length >= 4);
    assert.deepEqual(Object.fromEntries(P.blocks.filter((b) => b.step.kind === 'hob').map((b) => [b.step.id, [P.onHob(b.step).zone?.id, P.onHob(b.step).kit?.id ?? null]])), set, plan.name);
  }
  const again = serialize(doc);
  assert.equal(serialize(load(again)), again, 'expected saving it again to change nothing');
  assert.equal(serialize(load(fixtureText)), again, 'expected the prototype\'s v4 export to come to the same document');
  for (const name of ['saved-by-schema-1.json', 'saved-by-schema-2.json', 'saved-by-schema-3.json', 'saved-by-schema-4.json']) assert.equal(serialize(load(fixture(name))), again, name);
});

test('a document with a frying pan, an "auto" zone and an "auto" pan is whole, and the starter plan leaves its hob to Placido', () => {
  const made = day([boil('A', '13:00', { kitId: 'auto', minSize: 'medium' })]);
  assert.ok(isWhole(made.doc));
  assert.ok(made.doc.kit.some((x) => x.kind === 'fryingPan'));
  assert.deepEqual(load(serialize(made.doc)), made.doc);
  const parboil = skeleton().plans[0].items[0].parts[0].steps[1];
  assert.deepEqual([parboil.kind, parboil.hobZoneId, parboil.kitId, 'minSize' in parboil], ['hob', 'auto', null, false]);
  const doc = skeleton();
  assert.deepEqual(where(compute(doc, doc.plans[0], OFF_DAY)), { Parboil: 'h1' });
});

/* ---------- Placido's fix ---------- */

test('14. a fix leaves a begun hob step\'s zone and pan alone, and undoing it puts hob choices back', () => {
  // The day itself at 12:40. The sauce's first step was ticked as started at 12:30, on zone 1 in the small pan, where
  // a page had drawn it. The peas and the rice, for 13:30, are both set to zone 2: a hob clash, 13:15–13:30.
  const auto = { kitId: 'auto', minSize: 'small' };
  const made = day([['Sauce', '13:00', [hob('Sweat', 20, auto), hob('Finish', 10, auto)]], boil('Peas', '13:30', { hobZoneId: 'z2' }, 15), boil('Rice', '13:30', { hobZoneId: 'z2' }, 15)], { zones: FOUR.slice(0, 2) });
  const { doc, plan } = made, clock = { today: plan.date, minutes: 12 * 60 + 40 };
  for (const item of plan.items) item.parts[0].holdMins = 20;
  plan.progress = { Sweat: { state: 'started', startedAt: 12 * 60 + 30, doneAt: null } };
  step(plan, 'Sweat').lastPlacement = 'z1||small';
  const P = drawn(made, clock);
  assert.deepEqual(where(P), { Sweat: 'z1 in small', Finish: 'z1 in small', 'Boil Peas': 'z2', 'Boil Rice': 'z2' });
  assert.deepEqual(bad(P), ['Hob clash 13:15–13:30: Peas (Front left) and Rice (Front left)']);
  const was = Object.fromEntries(stepsOf(plan).map((s) => [s.id, s.lastPlacement]));
  assert.deepEqual(was, { Sweat: 'z1||small', Finish: 'z1||small', 'Boil Peas': undefined, 'Boil Rice': undefined });
  const fix = proposeFix(doc, plan, clock, P);
  assert.equal(fix.text, 'Have Peas ready 15 mins earlier (it holds for 20). Everything else is fine.');
  // The step that has begun is where it was, when it was: in what he offers, and once it's made so.
  const sweat = (X) => { const b = X.blocks.find((x) => x.step.id === 'Sweat'); return [b.state, b.start, b.end, X.onHob(b.step).zone.id, X.onHob(b.step).kit.id]; };
  assert.deepEqual(sweat(fix.P), [...sweat(P)]);
  assert.deepEqual(sweat(P), ['started', 750, 770, 'z1', 'small']);
  applyFix(plan, fix, P);
  const then = drawn(made, clock);
  assert.deepEqual([sweat(then), bad(then)], [sweat(P), []]);
  // Undone, every hob step is where the page last drew it before the fix.
  step(plan, 'Finish').lastPlacement = 'z2||large';
  undoFix(doc, plan, clock);
  assert.deepEqual(Object.fromEntries(stepsOf(plan).map((s) => [s.id, s.lastPlacement])), was);
  assert.deepEqual(where(drawn(made, clock)), where(P));
});

test('14a. undoing a fix puts back a hob choice the fix changed, and an undo kept before hob choices were leaves them alone', () => {
  // One zone and one pan short at 13:00: A, B and the sauce are all on at once, with two zones.
  const made = day([boil('A', '13:00', { kitId: 'auto', minSize: 'small' }), boil('B', '13:00', { kitId: 'auto', minSize: 'small' }), boil('C', '13:00')], { zones: FOUR.slice(0, 2), kit: [pan('small', 'small'), pan('medium', 'medium')] });
  for (const item of made.plan.items) item.parts[0].holdMins = 30;
  const P = drawn(made), was = Object.fromEntries(stepsOf(made.plan).map((s) => [s.id, s.lastPlacement]));
  assert.deepEqual(where(P), { 'Boil A': 'z1 in small', 'Boil B': 'z2 in medium', 'Boil C': 'nowhere' });
  const fix = proposeFix(made.doc, made.plan, OFF_DAY, P);
  assert.equal(fix.kind, 'shift');
  applyFix(made.plan, fix, P);
  const then = drawn(made);
  assert.deepEqual(bad(then), []);
  assert.notDeepEqual(Object.fromEntries(stepsOf(made.plan).map((s) => [s.id, s.lastPlacement])), was, 'expected the fix to give the step with nowhere to go a zone');
  assert.ok('Boil C' in made.plan.undo.placements, 'expected the undo to keep where each hob step was');
  undoFix(made.doc, made.plan, OFF_DAY);
  assert.deepEqual(Object.fromEntries(stepsOf(made.plan).map((s) => [s.id, s.lastPlacement])), was);
  assert.deepEqual(where(drawn(made)), where(P));
  // An undo that says nothing of the hob steps, as one kept by the version before would: they stay where they are.
  applyFix(made.plan, proposeFix(made.doc, made.plan, OFF_DAY, drawn(made)), drawn(made));
  drawn(made);
  const now = Object.fromEntries(stepsOf(made.plan).map((s) => [s.id, s.lastPlacement]));
  made.plan.undo.placements = {};
  undoFix(made.doc, made.plan, OFF_DAY);
  assert.deepEqual(Object.fromEntries(stepsOf(made.plan).map((s) => [s.id, s.lastPlacement])), now);
});

/* ---------- editing ---------- */

// One food whose steps are as given, in a kitchen of four zones with the pans above and a tin.
const editing = (steps) => { const made = day([['Food', '13:00', steps]], { kit: [...PANS, piece('tin', 'roastingTin', 'small', 6)] }); return { ...made, kitchen: made.doc.kitchens[0], steps: made.plan.items[0].parts[0].steps }; };
const rekind = ({ plan, kitchen, doc }, s, kind) => edit.setField(plan, 'step', s.id, 'kind', kind, null, kitchen, doc.kit);
const hobFields = (s) => [s.hobZoneId, s.kitId, s.minSize];

test('15. a new hob step starts on zone "Placido decides" and pan "Nothing"', () => {
  const made = editing([['Chop', 'handsOn', 10]]);
  const added = edit.addStep(made.plan, made.plan.items[0].parts[0].id);
  rekind(made, added, 'hob');
  assert.deepEqual(hobFields(added), ['auto', null, undefined]);
  // After a step that isn't on the hob, too; and the first step of a part.
  rekind(made, made.steps[0], 'hob');
  assert.deepEqual(hobFields(made.steps[0]), ['auto', null, undefined]);
  assert.deepEqual(where(compute(made.doc, made.plan, OFF_DAY)), { Chop: 'z1', '': 'z1' });
});

test('15a. an oven step on "Placido decides" kit that becomes a hob step ends on "Nothing", with no size', () => {
  const made = editing([['Chop', 'handsOn', 10], ['Roast', 'oven', 30, { minSize: 'large', needs: 'roastingTin', lastPlacement: 'main|main-upper|tin' }]]);
  const roast = made.steps[1];
  rekind(made, roast, 'hob');
  assert.deepEqual([...hobFields(roast), roast.lastPlacement], ['auto', null, undefined, undefined]);
  // Choosing "Placido decides" for its pan then asks for a small one, not a large.
  edit.setField(made.plan, 'step', roast.id, 'kitId', 'auto', null, made.kitchen, made.doc.kit);
  assert.deepEqual(hobFields(roast), ['auto', 'auto', 'small']);
  edit.setField(made.plan, 'step', roast.id, 'minSize', 'medium', null, made.kitchen, made.doc.kit);
  edit.setField(made.plan, 'step', roast.id, 'kitId', '', null, made.kitchen, made.doc.kit);
  edit.setField(made.plan, 'step', roast.id, 'kitId', 'auto', null, made.kitchen, made.doc.kit);
  assert.deepEqual(hobFields(roast), ['auto', 'auto', 'medium'], 'expected a size it was given to be kept');
  // One kept to a casserole stays in it; one kept to a tin doesn't.
  const pinned = editing([['Braise', 'oven', 30, { kitId: 'pot' }], ['Roast', 'oven', 30, { kitId: 'tin' }]]);
  rekind(pinned, pinned.steps[1], 'hob');
  rekind(pinned, pinned.steps[0], 'hob');
  assert.deepEqual(pinned.steps.map((s) => s.kitId), ['pot', null]);
});

test('15b. a hob step that becomes an oven step is left to Placido, with a tin of the smallest size', () => {
  const made = editing([hob('Boil', 10, { hobZoneId: 'z2', kitId: 'auto', minSize: 'large', lastPlacement: 'z2||large' })]);
  const s = made.steps[0];
  rekind(made, s, 'oven');
  assert.deepEqual([s.ovenId, s.kitId, s.needs, s.minSize, s.tempC, s.lastPlacement], ['auto', 'auto', 'tinOrTray', 'small', 180, undefined]);
  assert.equal(compute(made.doc, made.plan, OFF_DAY).place.get(s.id).kit.id, 'tin');
  // And back: where it was set on the hob is not kept either.
  rekind(made, s, 'hob');
  assert.deepEqual(hobFields(s), ['auto', null, undefined]);
});

test('15c. a step that becomes a hob step straight after a hob step starts in that step\'s pan', () => {
  // The same named pan, frying pan or casserole.
  for (const kitId of ['medium', 'fry', 'pot']) {
    const made = editing([hob('Sweat', 10, { hobZoneId: 'z3', kitId }), ['Stir', 'handsOn', 5]]);
    rekind(made, made.steps[1], 'hob');
    assert.deepEqual(hobFields(made.steps[1]), ['auto', kitId, undefined], kitId);
  }
  // "Placido decides", with the same "At least".
  const auto = editing([hob('Sweat', 10, { kitId: 'auto', minSize: 'large' }), ['Roast', 'oven', 5, { minSize: 'medium' }]]);
  rekind(auto, auto.steps[1], 'hob');
  assert.deepEqual(hobFields(auto.steps[1]), ['auto', 'auto', 'large']);
  assert.deepEqual(where(compute(auto.doc, auto.plan, OFF_DAY)), { Sweat: 'z1 in large', Roast: 'z1 in large' });
  // "Nothing", if that step has nothing: whatever the step itself was kept to.
  const none = editing([hob('Sweat'), ['Braise', 'oven', 5, { kitId: 'pot' }]]);
  rekind(none, none.steps[1], 'hob');
  assert.deepEqual(hobFields(none.steps[1]), ['auto', null, undefined]);
  // Its zone is his to choose, whatever the step before is set to; and a step after anything else starts on nothing.
  const rest = editing([hob('Sweat', 10, { kitId: 'medium' }), ['Cool', 'rest', 5], ['Stir', 'handsOn', 5]]);
  rekind(rest, rest.steps[2], 'hob');
  assert.deepEqual(hobFields(rest.steps[2]), ['auto', null, undefined]);
  // In a food's finishing steps, the same.
  const fin = day([['Food', '13:00', [['Chop', 'handsOn', 5]], { finish: [hob('Warm', 5, { kitId: 'fry' }), ['Toss', 'handsOn', 5]] }]]);
  edit.setField(fin.plan, 'step', 'Toss', 'kind', 'hob', null, fin.doc.kitchens[0], fin.doc.kit);
  assert.deepEqual(hobFields(fin.plan.items[0].finish.steps[1]), ['auto', 'fry', undefined]);
});

test('removing a pan on Kitchen leaves a hob step that named it in nothing, and a frying pan never becomes what an oven step needs', () => {
  const made = editing([hob('Fry', 10, { kitId: 'fry' }), ['Roast', 'oven', 30, { kitId: 'fry', needs: 'roastingTin', minSize: 'large' }]]);
  kitchens.remove(made.doc, 'k', 'kit', 'fry');
  assert.deepEqual(made.steps.map((s) => [s.kitId, s.needs, s.minSize]), [[null, undefined, undefined], ['auto', 'roastingTin', 'large']]);
  assert.ok(isWhole(made.doc));
});
