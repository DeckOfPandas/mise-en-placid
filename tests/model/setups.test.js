// Shelf setups: an oven's shelves can be set more than one way, and Placido may move them during the cook. And an
// oven's maximum temperature. The four-setup oven is fourSetups() in ../helpers.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute, applyPicks } from '../../js/model/compute.js';
import { load, serialize, SCHEMA } from '../../js/model/store.js';
import { tick, untick, confirmAll, dueTimes } from '../../js/model/progress.js';
import { proposeFix, applyFix } from '../../js/model/fix.js';
import { byHand } from '../../js/model/moving.js';
import { moveCourses } from '../../js/model/schedule.js';
import { canStay, placesOf, SHORT_MOVE } from '../../js/model/planner.js';
import { TURN } from '../../js/model/events.js';
import { toMin, hm } from '../../js/model/time.js';
import { christmas, oldHeat, oldSnapshot, planSnapshot, roasts, fourSetups, plainOven, shelfOf, shelfRows, OFF_DAY, OLD_TURN } from '../helpers.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const planned = (foods, ovens) => { const { doc, plan } = roasts(foods, ovens); return compute(doc, plan, OFF_DAY); };
const bad = (P) => P.issues.filter((i) => i.lvl === 'bad').map((i) => i.msg);
const worth = (P) => P.issues.filter((i) => i.lvl === 'warn').map((i) => i.msg);
// The turkey fits two ways: on the lower shelf with the rack high, or on the upper with it low. Either is a tall setup.
const TALL = ['Tall below, lower, big1', 'Tall above, upper, big1'];
const setupOf = (P, name) => P.place.get(name).setup;
const rowOf = (P, text) => P.extras.find((x) => x.type === 'setup' && x.text.includes(text));

// The plan on its own day. at('12:20') computes it then, and keeps Placido's choices as the page does.
function onTheDay(foods, ovens) {
  const { doc, plan } = roasts(foods, ovens), clock = (time) => ({ today: plan.date, minutes: toMin(time) });
  return { doc, plan, clock, at: (time) => { const P = compute(doc, plan, clock(time)); applyPicks(plan, P.picks); return P; } };
}

const TURKEY_THEN_TINS = [['Turkey', '10:00', '13:00', { cm: 20 }], ['Roast potatoes', '13:10', '14:00', { cm: 6 }], ['Parsnips', '13:10', '14:00', { cm: 6 }]];
// A ham on the lower shelf all morning, a gratin above it, then a goose that needs the lower shelf's height.
const HAM_STAYS = [['Ham', '11:00', '14:00', { cm: 9, minSize: 'small', kitId: 'small1' }], ['Gratin', '12:00', '13:00', { cm: 12 }], ['Goose', '13:10', '14:00', { cm: 20, kitId: 'small2' }]];

test('1. with one setup an oven, the four example plans come out as they did: placements, rows and issues', () => {
  const was = JSON.parse(fixture('plans-on-schema-1.json')), doc = christmas();
  assert.deepEqual(doc.plans.map((p) => p.id), Object.keys(was));
  for (const plan of doc.plans) assert.deepEqual(JSON.parse(JSON.stringify(oldSnapshot(doc, plan))), was[plan.id], plan.name);
  assert.ok(doc.plans.every((plan) => !compute(doc, plan, OFF_DAY).extras.some((x) => x.type === 'setup')), 'expected no shelf rows for ovens with one setup');
});

test('1a. by today\'s shelf numbers the example plans come out as they did, and a plan with setups differs only in its shelf rows and its short moves', () => {
  // The old heating times with today's two shelf numbers: shelves set as the oven goes on, a move short under 2 minutes.
  const today = { ...OLD_TURN, shelves: TURN.shelves, move: TURN.move }, plain = (x) => JSON.parse(JSON.stringify(x));
  const was = JSON.parse(fixture('plans-on-schema-1.json')), doc = oldHeat(christmas());
  for (const plan of doc.plans) assert.deepEqual(plain(planSnapshot(doc, plan, OFF_DAY, { turn: today })), was[plan.id], plan.name);

  // A turkey out at 12:00 and two tins in 3 minutes later: by the old number that move is short, by today's it isn't.
  const { doc: d, plan: p } = roasts([['Turkey', '10:00', '12:00', { cm: 20 }], ['Potatoes', '12:03', '13:30', { cm: 6 }], ['Parsnips', '12:03', '13:30', { cm: 6 }]]);
  const old = plain(planSnapshot(d, p, OFF_DAY, { turn: OLD_TURN })), now = plain(planSnapshot(d, p, OFF_DAY, { turn: today }));
  const rest = (snap) => snap.rows.filter((r) => r.kind !== 'setup'), shelves = (snap) => snap.rows.filter((r) => r.kind === 'setup').map((r) => `${hm(r.start)} ${r.sub}`);
  assert.deepEqual(now.places, old.places);
  assert.deepEqual(rest(now), rest(old), 'expected every row but the shelves\' to be as it was');
  assert.deepEqual([shelves(old), shelves(now)], [['09:45 Set the shelves to tall above', '12:00 Move the shelves to two shelves'], ['09:50 Set the shelves to tall above', '12:00 Move the shelves to two shelves']]);
  assert.deepEqual([old.issues.map((i) => i.msg), now.issues], [['Only 3 mins to move the Bottom oven shelves between Turkey and Potatoes'], []]);
});

test('2. a tall roast until 13:00, then two deep tins from 13:10: a tall setup first, one move, both tins placed', () => {
  const P = planned(TURKEY_THEN_TINS);
  assert.deepEqual(bad(P), []);
  assert.ok(TALL.includes(shelfOf(P, 'Turkey')), shelfOf(P, 'Turkey'));
  assert.deepEqual([shelfOf(P, 'Roast potatoes'), shelfOf(P, 'Parsnips')].map((x) => x.slice(0, -1)).sort(), ['Two shelves, lower, big', 'Two shelves, upper, big']);
  assert.deepEqual(shelfRows(P), [`09:50 Set the Bottom oven shelves to ${setupOf(P, 'Turkey').name.toLowerCase()}`, '13:00 Move the Bottom oven shelves to two shelves']);
  assert.equal(rowOf(P, 'Move').detail, 'Before Roast potatoes go in at 13:10. Upper rack on the middle runner.');
  assert.equal(hm(rowOf(P, 'Move').end), '13:10', 'expected its line to run until the food goes in');
});

test('3. a plan that fits one setup has the "Set" row, at the minute the oven goes on and before that row, and no "Move" row', () => {
  const P = planned([['Potatoes', '12:00', '13:00', { cm: 6 }], ['Parsnips', '12:10', '13:00', { cm: 6 }]]);
  assert.deepEqual(shelfRows(P), ['11:50 Set the Bottom oven shelves to two shelves']);
  assert.deepEqual(P.extras.map((x) => `${hm(x.at)} ${x.type}`).slice(0, 2), ['11:50 setup', '11:50 on'], 'expected the shelves first at that minute');
  assert.equal(rowOf(P, 'Set').fromStart, 'Potatoes', 'expected it to follow its food as the turn-on row does');
  assert.equal(rowOf(P, 'Set').detail, 'Before Potatoes go in at 12:00. Upper rack on the middle runner.');
});

test('4. food on the lower shelf stays in through a move when it fits both headrooms, and blocks the move when it doesn\'t', () => {
  const P = planned(HAM_STAYS);
  assert.deepEqual(bad(P), []);
  assert.deepEqual(['Ham', 'Gratin', 'Goose'].map((n) => shelfOf(P, n)), ['Two shelves, lower, small1', 'Two shelves, upper, big1', 'Tall below, lower, small2']);
  assert.deepEqual(shelfRows(P), ['10:50 Set the Bottom oven shelves to two shelves', '13:00 Move the Bottom oven shelves to tall below'], 'expected the shelves to move when the gratin is out, with the ham still in');

  // A taller ham fits under the upper rack only where it's high: it's in when the gratin needs the rack lower.
  const blocked = planned([['Ham', '11:00', '14:00', { cm: 12 }], ['Gratin', '12:00', '13:00', { cm: 12 }]]);
  assert.equal(bad(blocked).length, 1, 'expected one clash');
  assert.ok(!rowOf(blocked, 'Move'), 'expected no move while the ham is in');
});

test('4a. two foods that no one setup holds together are a clash that says so', () => {
  // The ham is in on the upper shelf. The turkey fits only with the upper rack out.
  const { doc, plan, at } = onTheDay([['Ham', '11:00', '14:00', { cm: 12 }], ['Turkey', '12:00', '13:00', { cm: 24 }]]);
  plan.items[0].parts[0].steps[0].lastPlacement = 'bottom|two-up|big1';
  plan.progress.Ham = { state: 'started', startedAt: toMin('11:00'), doneAt: null };
  const P = at('11:30');
  assert.equal(shelfOf(P, 'Ham'), 'Two shelves, upper, big1');
  assert.deepEqual(bad(P), ['The Bottom oven can’t be set for both Ham and Turkey at 12:00']);
  assert.equal(doc.plans[0], plan);
});

test('5. a tall dish that wants crisping, with a short one that doesn\'t: tall above', () => {
  const P = planned([['Goose', '12:00', '13:00', { cm: 20, crisp: true }], ['Tart', '12:00', '13:00', { cm: 3, needs: 'bakingTray', minSize: 'medium' }]]);
  assert.deepEqual([shelfOf(P, 'Goose'), shelfOf(P, 'Tart')], ['Tall above, upper, big1', 'Tall above, lower, tray']);
  assert.deepEqual(worth(P), []);
});

test('6. a step ticked as started holds its shelf through a re-plan and through the fix, and the oven is never set without it', () => {
  const { doc, plan, at, clock } = onTheDay(HAM_STAYS);
  tick(plan, at('11:00'), 'Ham');
  const held = shelfOf(at('11:05'), 'Ham');
  assert.equal(held, 'Two shelves, lower, small1');

  // A re-plan: the gratin grows too tall for the upper shelf of that setup.
  plan.items[1].parts[0].heightCm = 18;
  const again = at('11:10'), places = placesOf(again.kitchen), ham = again.place.get('Ham');
  assert.equal(shelfOf(again, 'Ham'), held);
  for (const b of again.blocks) assert.ok(canStay(places, ham, again.place.get(b.step.id).setup), `expected the ham's shelf in the setup ${b.step.id} goes in under`);
  plan.items[1].parts[0].heightCm = 12;

  untick(plan, at('12:20'), 'Gratin', 'notStarted');
  const late = at('12:20'), fix = proposeFix(doc, plan, clock('12:20'), late);
  assert.equal(fix.kind, 'push');
  assert.equal(shelfOf(fix.P, 'Ham'), held, 'expected the fix to leave the ham where it is');
  applyFix(plan, fix, late);
  const after = at('12:20');
  assert.equal(shelfOf(after, 'Ham'), held);
  assert.deepEqual(bad(after), []);
  assert.deepEqual(shelfRows(after).slice(1), ['13:20 Move the Bottom oven shelves to tall below'], 'expected the move to wait for the late gratin');
});

test('3a. shelves for a grill step are set at the minute the grill is turned on, before that row', () => {
  const grills = { ...fourSetups(), grills: true };
  const P = planned([['Toast', '12:00', '12:06', { kind: 'grill', cm: 4, minSize: 'small' }]], [grills]);
  assert.deepEqual(P.extras.map((x) => `${hm(x.at)} ${x.type}`), ['11:55 setup', '11:55 grill', '12:06 off']);
  assert.equal(P.extras[0].fromStart, 'Toast');
  // Straight after a roast the grill is turned on as the roast comes out, and the shelves are moved at that minute.
  const after = planned([['Turkey', '10:00', '12:00', { cm: 20 }], ['Toast', '12:00', '12:06', { kind: 'grill', cm: 4, minSize: 'small' }]], [grills]);
  const rows = after.extras.filter((x) => ['setup', 'grill'].includes(x.type)).map((x) => `${hm(x.at)} ${x.type}`);
  assert.deepEqual(rows.slice(-2), setupOf(after, 'Toast') === setupOf(after, 'Turkey') ? ['09:50 setup', '12:00 grill'] : ['12:00 setup', '12:00 grill']);
});

test('3b. a shelf row at the minute its oven is turned on follows its food when the food is ticked early or late, as the turn-on row does', () => {
  const { plan, at } = onTheDay(TURKEY_THEN_TINS);
  const first = at('09:00'), set = rowOf(first, 'Set'), on = first.extras.find((x) => x.type === 'on');
  assert.deepEqual([hm(set.at), hm(on.at), set.fromStart], ['09:50', '09:50', 'Turkey']);
  const due = (P) => { const d = dueTimes(P); return [hm(d.get(set.id)), hm(d.get(on.id))]; };
  assert.deepEqual(due(first), ['09:50', '09:50']);
  // Where the plan now expects the turkey 12 minutes later, both rows are placed 12 minutes later.
  first.blocks[0].due += 12;
  assert.deepEqual(due(first), ['10:02', '10:02']);
  assert.equal(plan.progress[set.id], undefined);
});

test('7. a shelf row\'s tick survives the plan moving 20 minutes, and its id is never built from its time', () => {
  const { doc, plan, at, clock } = onTheDay(TURKEY_THEN_TINS);
  const set = rowOf(at('09:42'), 'Set'), move = rowOf(at('09:42'), 'Move');
  assert.deepEqual([set.id, move.id], [`setup:bottom:Turkey:${setupOf(at('09:42'), 'Turkey').id}`, 'setup:bottom:Roast potatoes:two']);
  assert.equal(tick(plan, at('09:42'), set.id), 'ticked');
  byHand(doc, plan, clock('09:43'), () => moveCourses(plan, Object.fromEntries(plan.courses.map((c) => [c.id, hm(toMin(c.servedAt) + 20)]))));
  const moved = at('09:44');
  assert.equal(hm(moved.blocks[0].start), '10:20');
  assert.deepEqual([rowOf(moved, 'Set').id, rowOf(moved, 'Move').id], [set.id, move.id]);
  assert.equal(`${rowOf(moved, 'Set').state} ${hm(rowOf(moved, 'Set').at)}`, 'done 09:42');
  assert.equal(hm(rowOf(moved, 'Move').at), '13:20');
  assert.equal(tick(plan, at('09:44'), set.id), 'ask', 'expected it to stay ticked');
});

test('7a. if Placido chooses another setup, its row is another row, not the one that was ticked', () => {
  const { plan, at } = onTheDay(TURKEY_THEN_TINS);
  tick(plan, at('09:42'), rowOf(at('09:42'), 'Set').id);
  plan.items[0].parts[0].heightCm = 24;
  const row = rowOf(at('09:44'), 'Set');
  assert.equal(`${row.id} ${row.state}`, 'setup:bottom:Turkey:one notStarted');
});

test('8. on the day: unticked after its time is not confirmed; the answer works; "Everything up to now went to plan" settles it', () => {
  const { plan, at } = onTheDay(TURKEY_THEN_TINS);
  const id = rowOf(at('09:00'), 'Set').id, row = (time) => at(time).extras.find((x) => x.id === id);
  assert.equal(hm(row('09:00').at), '09:50');
  assert.equal(`${row('09:54').state} ${row('09:54').unconfirmed}`, 'notStarted false', 'expected it to be due for 5 minutes');
  assert.equal(`${row('09:55').state} ${row('09:55').unconfirmed}`, 'done true');
  const turkey = at('09:55').blocks[0];
  assert.equal(`${turkey.state} ${hm(turkey.start)}`, 'notStarted 10:00');

  assert.equal(tick(plan, at('09:55'), id), 'ask');
  untick(plan, at('09:55'), id, 'notStarted');
  const late = at('09:55');
  assert.equal(`${late.extras.find((x) => x.id === id).late} ${hm(late.blocks[0].start)}`, 'true 10:00', 'expected a late one to move nothing');
  assert.equal(tick(plan, at('09:56'), id), 'ticked');
  assert.deepEqual(plan.progress[id], { state: 'done', startedAt: toMin('09:56'), doneAt: toMin('09:56') });

  plan.progress = {};
  assert.equal(tick(plan, at('09:55'), id, { yes: true }), 'ticked');
  assert.deepEqual(plan.progress[id], { state: 'done', startedAt: toMin('09:50'), doneAt: toMin('09:50') }, 'expected "Yes" to confirm it at its planned time');

  plan.progress = {};
  assert.ok(confirmAll(plan, at('09:55')) >= 1);
  assert.equal(`${row('09:55').state} ${row('09:55').unconfirmed}`, 'done false');
});

test('9. loading: a document saved before setups loads and plans the same; saving again changes nothing; unknown fields are kept', () => {
  const text = fixture('saved-by-schema-1.json'), was = JSON.parse(fixture('plans-on-schema-1.json'));
  assert.equal(JSON.parse(text).schema, 1);
  const doc = load(text);
  assert.equal(doc.schema, SCHEMA);
  for (const plan of doc.plans) assert.deepEqual(JSON.parse(JSON.stringify(oldSnapshot(doc, plan))), was[plan.id], plan.name);
  const oven = doc.kitchens[0].ovens[0], before = JSON.parse(text).kitchens[0].ovens[0];
  assert.deepEqual(oven.setups, [{ id: 's1', name: '', how: '', shelves: before.shelves }]);
  assert.ok(!('shelves' in oven));

  const saved = serialize(doc);
  assert.equal(serialize(load(saved)), saved);

  const odd = JSON.parse(text);
  Object.assign(odd, { mine: 1 });
  Object.assign(odd.kitchens[0], { door: 'left' });
  Object.assign(odd.kitchens[0].ovens[0], { steam: true });
  Object.assign(odd.kitchens[0].ovens[0].shelves[0], { rails: 3 });
  const kept = load(JSON.stringify(odd)), again = load(serialize(kept));
  for (const x of [kept, again]) {
    assert.deepEqual([x.mine, x.kitchens[0].door, x.kitchens[0].ovens[0].steam, x.kitchens[0].ovens[0].setups[0].shelves[0].rails], [1, 'left', true, 3]);
  }
});

test('10. maximum temperature: as the dial reads, so a conventional oven\'s is compared with fan plus 20', () => {
  const top = (max, kind = 'fan') => plainOven('top', 'Top oven', [['Shelf', 30]], { maxDialC: max, kind });
  // Placed: the hot one never goes in the oven that stops at 200, and one at 200 may.
  const P = planned([['Hot', '12:00', '13:00', { tempC: 220, cm: 5 }], ['Warm', '12:00', '13:00', { tempC: 200, cm: 5 }]], [top(200), fourSetups()]);
  assert.deepEqual([P.place.get('Hot').oven.id, P.place.get('Warm').oven.id], ['bottom', 'top']);
  assert.deepEqual(bad(P), []);

  // Nowhere: the issue says the temperature is why.
  const none = planned([['Hot', '12:00', '13:00', { tempC: 240, cm: 5 }]], [top(220)]);
  assert.equal(none.place.get('Hot'), null);
  assert.deepEqual(bad(none), ['Nowhere fits Hot: no oven with room for it goes up to 240°C fan']);

  // Pinned, and conventional: 200 fan reads 220 on its dial, which it reaches; 210 fan reads 230, which it doesn't.
  const pinned = planned([['At200', '12:00', '13:00', { tempC: 200, cm: 5, ovenId: 'top' }], ['At210', '13:10', '14:00', { tempC: 210, cm: 5, ovenId: 'top' }]], [top(220, 'conventional')]);
  assert.equal(pinned.place.get('At200').oven.id, 'top');
  assert.equal(pinned.place.get('At210'), null);
  assert.deepEqual(bad(pinned), ['At210 is pinned to the Top oven, which only goes up to 220°C, but it needs 230°C (conventional; recipe says 210°C fan)']);

  // The same 210 in a fan oven with the same maximum is fine, and so is any oven with none.
  assert.deepEqual(bad(planned([['At210', '13:10', '14:00', { tempC: 210, cm: 5, ovenId: 'top' }]], [top(220)])), []);
  assert.deepEqual(bad(planned([['At250', '13:10', '14:00', { tempC: 250, cm: 5, ovenId: 'top' }]], [top(null)])), []);
});

/* ---------- tuning: why a move costs 5, and a rushed one 4 more ---------- */

// A goose on the lower shelf and a tart crisping above it: only "Tall below" does both. What comes next decides
// whether the shelves move.
const GOOSE_AND_TART = [['Goose', '10:00', '12:00', { cm: 20 }], ['Tart', '10:00', '12:00', { cm: 3, needs: 'bakingTray', minSize: 'medium', crisp: true }]];
const small = (kitId, more = {}) => ({ cm: 6, minSize: 'small', kitId, ...more });
const moves = (P) => shelfRows(P).filter((r) => r.includes('Move')).length;

test('a move (5) costs more than sharing a shelf once (4), so Placido doesn\'t move the shelves just to spread two dishes out', () => {
  const P = planned([...GOOSE_AND_TART, ['Carrots', '12:30', '13:30', small('small1')], ['Parsnips', '12:30', '13:30', small('small2')]]);
  assert.equal(moves(P), 0);
  assert.deepEqual([shelfOf(P, 'Carrots'), shelfOf(P, 'Parsnips')], ['Tall below, lower, small1', 'Tall below, lower, small2']);
});

test('a move (5) costs less than a crisping miss (8), so he moves them to get potatoes onto a shelf that crisps, and not otherwise', () => {
  const crisp = planned([...GOOSE_AND_TART, ['Potatoes', '12:30', '13:30', { cm: 6, crisp: true }]]);
  assert.equal(shelfOf(crisp, 'Potatoes'), 'Two shelves, upper, big2');
  assert.deepEqual(shelfRows(crisp).slice(1), ['12:00 Move the Bottom oven shelves to two shelves']);
  assert.deepEqual(worth(crisp), []);
  const plain = planned([...GOOSE_AND_TART, ['Potatoes', '12:30', '13:30', { cm: 6 }]]);
  assert.equal(moves(plain), 0);
  assert.equal(shelfOf(plain, 'Potatoes'), 'Tall below, lower, big2');
});

test('he moves them to avoid two lots of sharing a shelf (8), which cost more than a move and two of sharing the oven (7)', () => {
  const others = [['First', '12:30', '13:00', small('small2')], ['Second', '13:10', '13:40', small('small2')]];
  const P = planned([...GOOSE_AND_TART, ['Long', '12:30', '13:40', small('small1')], ...others]);
  assert.equal(moves(P), 1);
  for (const other of ['First', 'Second']) assert.notEqual(P.place.get(other).place, P.place.get('Long').place, `expected ${other} on another shelf from Long`);
  // One lot: the same day without Second. A move and one of sharing the oven (6) cost more than sharing the shelf (4).
  const once = planned([...GOOSE_AND_TART, ['Long', '12:30', '13:40', small('small1')], others[0]]);
  assert.equal(moves(once), 0);
  assert.equal(once.place.get('First').place, once.place.get('Long').place);
});

test('he moves them to avoid a compromise temperature (10), and not when the temperatures match', () => {
  // The squash can join the sprouts in the top oven, or the ham in the bottom one once its upper rack comes down.
  const foods = (sprouts) => [['Ham', '10:00', '14:00', { cm: 9, minSize: 'small', kitId: 'small1', tempC: 190, ovenId: 'bottom' }], ['Goose', '10:00', '12:00', { cm: 20, minSize: 'small', kitId: 'small2', tempC: 190, ovenId: 'bottom' }],
    ['Sprouts', '12:30', '13:30', { cm: 5, tempC: sprouts, ovenId: 'top', kitId: 'big1' }], ['Squash', '12:30', '13:30', { cm: 12, tempC: 190, kitId: 'big2' }]];
  const top = plainOven('top', 'Top oven', [['Upper', 15], ['Lower', 15]]);
  const apart = planned(foods(180), [top, fourSetups()]);
  assert.deepEqual(bad(apart), []);
  assert.equal(shelfOf(apart, 'Squash'), 'Two shelves, upper, big2');
  assert.equal(moves(apart), 1);
  assert.equal(shelfOf(apart, 'Ham'), 'Tall below, lower, small1', 'expected the ham to stay on its shelf through the move');
  const alike = planned(foods(190), [top, fourSetups()]);
  assert.equal(alike.place.get('Squash').oven.id, 'top');
  assert.equal(moves(alike), 0);
});

test('a rushed move (9) costs more than a crisping miss (8): with 1 minute he leaves the shelves and the potatoes miss out; with 2 he moves them', () => {
  const rushed = planned([...GOOSE_AND_TART, ['Potatoes', '12:01', '13:30', { cm: 6, crisp: true }]]);
  assert.equal(moves(rushed), 0);
  assert.equal(shelfOf(rushed, 'Potatoes'), 'Tall below, lower, big2');
  assert.equal(worth(rushed).filter((m) => /Potatoes/.test(m) && /crisp/.test(m)).length, 1, 'expected the crisping miss to be a "Check this"');
  const inTime = planned([...GOOSE_AND_TART, ['Potatoes', '12:02', '13:30', { cm: 6, crisp: true }]]);
  assert.equal(moves(inTime), 1);
  assert.equal(shelfOf(inTime, 'Potatoes'), 'Two shelves, upper, big2');
  assert.deepEqual(worth(inTime), []);
  // By the number the old plans were made with, 2 to 4 minutes were rushed too.
  const { doc, plan } = roasts([...GOOSE_AND_TART, ['Potatoes', '12:04', '13:30', { cm: 6, crisp: true }]]);
  assert.equal(shelfOf(compute(doc, plan, OFF_DAY, { turn: OLD_TURN }), 'Potatoes'), 'Tall below, lower, big2');
  assert.equal(shelfOf(compute(doc, plan, OFF_DAY), 'Potatoes'), 'Two shelves, upper, big2');
});

test('a move with less than 2 minutes costs 4 more: where food can go in first and the shelves move round it, they do', () => {
  // The stuffing fits under either setup. Going in after a move, it would leave 1 minute to make it.
  const P = planned([['Turkey', '10:00', '12:00', { cm: 20 }], ['Stuffing', '12:01', '12:30', { cm: 5 }], ['Potatoes', '12:40', '13:30', { cm: 6 }], ['Parsnips', '12:40', '13:30', { cm: 6 }]]);
  assert.equal(setupOf(P, 'Stuffing'), setupOf(P, 'Turkey'), 'expected the stuffing to go in before the shelves move');
  assert.deepEqual(shelfRows(P).slice(1), ['12:01 Move the Bottom oven shelves to two shelves']);
  assert.deepEqual(worth(P), []);

  // With nothing to go in first, the move is rushed, and that's a "Check this".
  const after = (mins) => planned([['Turkey', '10:00', '12:00', { cm: 20 }], ['Potatoes', `12:0${mins}`, '13:30', { cm: 6 }], ['Parsnips', `12:0${mins}`, '13:30', { cm: 6 }]]);
  assert.deepEqual(shelfRows(after(1)).slice(1), ['12:00 Move the Bottom oven shelves to two shelves']);
  assert.deepEqual(worth(after(1)), ['Only 1 mins to move the Bottom oven shelves between Turkey and Potatoes']);
  for (const mins of [2, 3, 5]) assert.deepEqual(worth(after(mins)), [], `expected ${mins} minutes to be enough`);
  assert.equal(shelfRows(after(0)).length, 2, 'expected a move with no time at all to be planned still');
  assert.deepEqual(worth(after(0)), ['Only 0 mins to move the Bottom oven shelves between Turkey and Potatoes']);
});

test('the number the old plans were made with can be given: a move with under 5 minutes is short', () => {
  const { doc, plan } = roasts([['Turkey', '10:00', '12:00', { cm: 20 }], ['Potatoes', '12:03', '13:30', { cm: 6 }], ['Parsnips', '12:03', '13:30', { cm: 6 }]]);
  assert.deepEqual(worth(compute(doc, plan, OFF_DAY, { turn: OLD_TURN })), ['Only 3 mins to move the Bottom oven shelves between Turkey and Potatoes']);
  assert.deepEqual(worth(compute(doc, plan, OFF_DAY)), []);
  assert.deepEqual([TURN.move, SHORT_MOVE, TURN.shelves, OLD_TURN.move, OLD_TURN.shelves], [2, 2, 0, 5, 5]);
});

test('an oven that goes off before its shelves are needed another way: the move is due at the minute it goes on again, before that row', () => {
  const P = planned([['Turkey', '09:00', '11:00', { cm: 20 }], ['Roast potatoes', '13:10', '14:00', { cm: 6 }], ['Parsnips', '13:10', '14:00', { cm: 6 }]]);
  assert.deepEqual(P.extras.filter((x) => x.oven?.id === 'bottom').sort((a, b) => a.at - b.at).map((x) => `${hm(x.at)} ${x.type}`),
    ['08:50 setup', '08:50 on', '11:00 off', '13:00 setup', '13:00 on', '14:00 off']);
  assert.deepEqual(P.extras.filter((x) => x.type === 'setup').map((x) => [x.move, x.fromStart]), [[false, 'Turkey'], [true, 'Roast potatoes']]);
});

test('shelves of one name are one shelf whatever the capitals and spaces; two of one name in a setup pair up in order', () => {
  const oven = fourSetups();
  oven.setups[1].shelves[1].name = '  LOWER ';
  const P = planned(TURKEY_THEN_TINS, [oven]);
  assert.deepEqual(bad(P), []);
  assert.equal(shelfRows(P).length, 2);
  const twin = fourSetups();
  for (const x of twin.setups) for (const s of x.shelves) s.name = 'Shelf';
  const Q = planned(TURKEY_THEN_TINS, [twin]);
  assert.deepEqual(bad(Q), []);
  assert.notEqual(Q.place.get('Roast potatoes').place, Q.place.get('Parsnips').place, 'expected the two tins on two shelves');
});
