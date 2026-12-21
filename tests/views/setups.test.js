// Shelf setups as HTML: the Kitchen page's fields, and the shelf rows on Plan, in cook mode, in the sheet and the Key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import * as kitchens from '../../js/model/kitchens.js';
import { confirmAll, tick } from '../../js/model/progress.js';
import { toMin } from '../../js/model/time.js';
import { kitchenHTML, kitchenRemovalText } from '../../js/views/kitchen.js';
import { moments } from '../../js/model/events.js';
import { dayHTML, keyHTML, nextHTML, planRows } from '../../js/views/plan.js';
import { cookCards, cookDayHTML, cookRows } from '../../js/views/cook.js';
import { rowSheetHTML } from '../../js/views/sheet.js';
import { christmas, roasts } from '../helpers.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const count = (html, what) => html.split(what).length - 1;
const TURKEY_THEN_TINS = [['Turkey', '10:00', '13:00', { cm: 20 }], ['Roast potatoes', '13:10', '14:00', { cm: 6 }], ['Parsnips', '13:10', '14:00', { cm: 6 }]];
const at = (time) => { const { doc, plan } = roasts(TURKEY_THEN_TINS), P = compute(doc, plan, { today: plan.date, minutes: toMin(time) }); applyPicks(plan, P.picks); return { doc, plan, P }; };
// The same day with everything confirmed up to 12:55, and the turkey out at 12:58: the shelves can move.
function turkeyOut() {
  const { doc, plan, P } = at('12:55'), clock = (time) => ({ today: plan.date, minutes: toMin(time) });
  confirmAll(plan, P);
  tick(plan, compute(doc, plan, clock('12:58')), 'Turkey', { finish: true });
  return { doc, plan, P: compute(doc, plan, clock('12:58')) };
}

test('Kitchen: an oven with one setup looks as it did, with a way to add a setup and a maximum temperature', () => {
  const doc = christmas(), html = kitchenHTML(doc, doc.plans[0]), ovens = doc.kitchens[0].ovens;
  assert.equal(count(html, 'data-kedit="setup"'), 0, 'expected no setup name or "how" fields');
  assert.equal(count(html, 'data-kind="setup"'), 0, 'expected no way to remove the only setup');
  assert.ok(!html.includes('in the same place in both'));
  const roasting = ovens.filter((o) => o.kind !== 'none' || o.grills).length;
  assert.equal(count(html, 'data-act="addsetup"'), roasting);
  assert.equal(count(html, 'data-field="maxDialC"'), roasting);
  assert.equal(count(html, 'data-act="addshelf"'), roasting);
});

test('Kitchen: a second setup copies the first, and then each has its name, how to set it, its shelves and a removal', () => {
  const doc = christmas(), k = doc.kitchens[0], oven = k.ovens[0], was = structuredClone(oven.setups[0].shelves);
  kitchens.addSetup(doc, k.id, oven.id);
  assert.deepEqual(oven.setups.map((x) => x.name), ['Setup 1', 'Setup 2']);
  assert.deepEqual(oven.setups[1].shelves.map(({ id, ...rest }) => rest), was.map(({ id, ...rest }) => rest), 'expected the same shelves, by name and size');
  assert.equal(new Set(oven.setups.flatMap((x) => x.shelves).map((s) => s.id)).size, was.length * 2, 'expected each shelf to have its own id');
  const html = kitchenHTML(doc, doc.plans[0]);
  assert.equal(count(html, 'data-kedit="setup"'), 4);
  assert.equal(count(html, 'data-kind="setup"'), 2);
  assert.equal(count(html, 'A shelf with the same name in two setups is in the same place in both, so food on it can stay in while the others move.'), 1);
  assert.equal(count(html, `data-act="addshelf" data-oven="${oven.id}"`), 2);

  kitchens.setField(doc, k.id, 'setup', oven.setups[1].id, 'how', 'Upper rack on the top runner', oven.id);
  kitchens.addShelf(doc, k.id, oven.id, oven.setups[1].id);
  assert.deepEqual([oven.setups[0].shelves.length, oven.setups[1].shelves.length, oven.setups[1].how], [was.length, was.length + 1, 'Upper rack on the top runner']);

  assert.deepEqual(kitchenRemovalText(doc, k.id, 'setup', oven.setups[1].id, oven.id), { what: `the “Setup 2” shelf setup of the ${oven.name}`, note: 'Its shelves go with it.' });
  kitchens.remove(doc, k.id, 'setup', oven.setups[1].id, oven.id);
  assert.equal(oven.setups.length, 1);
  assert.equal(kitchenRemovalText(doc, k.id, 'setup', oven.setups[0].id, oven.id), null, 'expected no removing the last setup');
  kitchens.remove(doc, k.id, 'setup', oven.setups[0].id, oven.id);
  assert.equal(oven.setups.length, 1);
});

test('Kitchen: a maximum temperature is a number, and blank or nothing is none', () => {
  const doc = christmas(), k = doc.kitchens[0], oven = k.ovens[0];
  kitchens.setField(doc, k.id, 'oven', oven.id, 'maxDialC', '230');
  assert.equal(oven.maxDialC, 230);
  assert.match(kitchenHTML(doc, doc.plans[0]), /data-field="maxDialC" placeholder="none" value="230"/);
  for (const blank of ['', '0']) { kitchens.setField(doc, k.id, 'oven', oven.id, 'maxDialC', blank); assert.equal(oven.maxDialC, null); }
});

test('a shelf row is a row on Plan in both orders, with the oven as its title and its line until the food goes in', () => {
  const { doc, plan, P } = at('09:00'), rows = planRows(plan, P).filter((r) => r.kind === 'setup');
  assert.deepEqual(rows.map((r) => `${r.title} | ${r.sub} | ${r.start}–${r.end} | ${r.lane}`), [
    `Bottom oven | Set the shelves to ${P.place.get('Turkey').setup.name.toLowerCase()} | ${toMin('09:40')}–${toMin('10:00')} | temp:bottom`,
    `Bottom oven | Move the shelves to two shelves | ${toMin('13:00')}–${toMin('13:10')} | temp:bottom`]);
  for (const order of ['time', 'oven']) {
    const html = dayHTML(plan, P, { ...doc.ui, planOrder: order }).rows;
    assert.equal(count(html, 'class="drow k-setup'), 2, order);
    assert.match(text(html), /Bottom oven Move the shelves to two shelves/);
  }
  assert.match(text(nextHTML(plan, P)), /Set the Bottom oven shelves to tall (below|above) Before Turkey goes in at 10:00\. Upper rack on the (top|bottom) runner\./);
});

test('in cook mode a shelf row is a Next card and a row in the list, each with a tick', () => {
  const { plan, P } = turkeyOut(), [first] = cookCards(plan, P);
  assert.equal(first.name, 'Bottom oven: move the shelves to two shelves');
  assert.equal(first.id, 'setup:bottom:Roast potatoes:two');
  assert.equal(text(first.reason), 'Before Roast potatoes go in at 13:10. Upper rack on the middle runner.');
  assert.match(first.reason, /<span class="cut">Before Roast potatoes go in<\/span><span class="keep"> at 13:10\. <\/span><span class="cut spare">Upper rack on the middle runner\.<\/span>/, 'expected the how line to be what is cut first, and the time kept whole');
  assert.match(first.tick, /data-act="tick" data-id="setup:bottom:Roast potatoes:two"/);
  const row = cookDayHTML(plan, P).rows.split('<li class="ckrow').find((h) => h.includes('data-id="setup:bottom:Roast potatoes:two"'));
  assert.match(row, /^ k-setup"/);
  assert.match(row, /data-act="tick"/);
  assert.match(row, /data-act="row" data-id="setup:bottom:Roast potatoes:two"/);
  assert.match(text('<li' + row), /12:58 Bottom oven: move the shelves to two shelves Before Roast potatoes go in at 13:10\. Upper rack on the middle runner\./);
});

test('at one time, for one oven: the food comes out, then the shelves move, then the oven is turned up', () => {
  // The turkey at 160°C is out at 13:00; the tins go in at 200°C at 13:10, so the oven is turned up at 13:00 too.
  const foods = [['Turkey', '10:00', '13:00', { cm: 20, tempC: 160 }], ['Roast potatoes', '13:10', '14:00', { cm: 6, tempC: 200 }], ['Parsnips', '13:10', '14:00', { cm: 6, tempC: 200 }]];
  const { doc, plan } = roasts(foods), P = compute(doc, plan, { today: plan.date, minutes: toMin('09:00') });
  const then = toMin('13:00'), EXPECTED = ['Turkey out of the Bottom oven', 'Move the Bottom oven shelves to two shelves', 'Turn the Bottom oven up to 200°C fan'];
  assert.deepEqual(moments(plan, P).filter((m) => m.at === then && !m.serve).map((m) => m.text), EXPECTED);
  const ROWS = ['Bottom oven: move the shelves to two shelves', 'Bottom oven: turn up to 200°C'];
  assert.deepEqual(planRows(plan, P).filter((r) => r.tick && (r.at ?? r.start) === then).map((r) => r.name), ROWS);
  assert.deepEqual(cookRows(plan, P).rows.filter((r) => r.due === then).map((r) => r.name), ROWS);
});

test('the sheet for a shelf row gives how to set it, what it\'s for, and the setup\'s shelves and headrooms', () => {
  const { plan, P } = at('12:58'), row = planRows(plan, P).find((r) => r.tick === 'setup:bottom:Roast potatoes:two');
  assert.equal(text(rowSheetHTML(row)), 'Close Bottom oven: move the shelves to two shelves 13:00 – 13:10 Before Roast potatoes go in at 13:10. Upper rack on the middle runner. Upper: 15 cm of headroom, crisps well Lower: 10 cm of headroom');
});

test('the Key has a line for the shelf rows, drawn like a change of temperature', () => {
  const html = keyHTML();
  assert.match(html, /<span class="sw k-setup"><span class="dbar"><\/span><\/span><\/span><span>Oven shelves to set or move<\/span>/);
});
