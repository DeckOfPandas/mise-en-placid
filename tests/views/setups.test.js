// Shelf setups as HTML: the Kitchen page's fields, and the shelf rows on Plan, in cook mode, in the sheet and the Key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import * as kitchens from '../../js/model/kitchens.js';
import { confirmAll, setStop, tick } from '../../js/model/progress.js';
import { toMin } from '../../js/model/time.js';
import { kitchenHTML, kitchenRemovalText } from '../../js/views/kitchen.js';
import { moments } from '../../js/model/events.js';
import { placesOfOven } from '../../js/model/ovens.js';
import { dayHTML, keyHTML, nextHTML, planRows } from '../../js/views/plan.js';
import { columnHTML, cookDayHTML, cookNext, cookRows } from '../../js/views/cook.js';
import { kitchenSheetHTML, rowSheetHTML } from '../../js/views/sheet.js';
import { ovenSheetHTML } from '../../js/views/lanes.js';
import { christmas, meal, roasts } from '../helpers.js';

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

const allOpen = (doc) => ({ open: Object.fromEntries(doc.kitchens[0].ovens.map((o) => [o.id, true])) });

test('Kitchen: an oven with one setup has no fields for the setup, a way to add one, and a maximum temperature', () => {
  const doc = christmas(), html = kitchenHTML(doc, doc.plans[0], allOpen(doc)), ovens = doc.kitchens[0].ovens;
  assert.equal(count(html, 'data-kedit="setup"'), 0, 'expected no setup name or "how" fields');
  assert.equal(count(html, 'data-kind="setup"'), 0, 'expected no way to remove the only setup');
  assert.ok(!html.includes('is in every setup'));
  const roasting = ovens.filter((o) => o.kind !== 'none' || o.grills).length;
  assert.equal(count(html, 'data-act="asksetup"'), roasting);
  assert.equal(count(html, 'data-field="maxDialC"'), roasting);
  assert.equal(count(html, 'data-act="addshelf"'), roasting);
});

test('Kitchen: with a second setup, the one shown has its name, how to set it, its shelves and a removal', () => {
  const doc = christmas(), k = doc.kitchens[0], oven = k.ovens[0], was = structuredClone(oven.setups[0].shelves);
  const stays = placesOfOven(oven).map((p) => p.key);
  kitchens.addSetup(doc, k.id, oven.id, { stays });
  assert.deepEqual(oven.setups.map((x) => x.name), ['Setup 1', 'Setup 2']);
  assert.deepEqual(oven.setups[1].shelves.map(({ id, ...rest }) => rest), was.map(({ id, ...rest }) => rest), 'expected the same shelves, by name and size, when all of them stay');
  assert.equal(new Set(oven.setups.flatMap((x) => x.shelves).map((s) => s.id)).size, was.length * 2, 'expected each shelf to have its own id');
  const html = kitchenHTML(doc, doc.plans[0], { open: { [oven.id]: true }, shown: { [oven.id]: oven.setups[1].id } });
  assert.equal(count(html, 'data-kedit="setup"'), 2);
  assert.equal(count(html, 'data-kind="setup"'), 1);
  assert.equal(count(html, `data-kedit="setup" data-id="${oven.setups[1].id}"`), 2);
  assert.equal(count(html, 'in every setup, so food on'), 1);
  assert.equal(count(html, `data-act="addshelf" data-oven="${oven.id}" data-setup="${oven.setups[1].id}"`), 1);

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
  assert.match(kitchenHTML(doc, doc.plans[0], allOpen(doc)), /data-field="maxDialC" placeholder="none" value="230"/);
  for (const blank of ['', '0']) { kitchens.setField(doc, k.id, 'oven', oven.id, 'maxDialC', blank); assert.equal(oven.maxDialC, null); }
});

test('a shelf row is a row on Plan by time and in its oven\'s sheet by oven, with its line until the food goes in', () => {
  const { doc, plan, P } = at('09:00'), rows = planRows(plan, P).filter((r) => r.kind === 'setup');
  assert.deepEqual(rows.map((r) => `${r.title} | ${r.sub} | ${r.start}–${r.end} | ${r.lane}`), [
    `Bottom oven | Set the shelves to ${P.place.get('Turkey').setup.name.toLowerCase()} | ${toMin('09:50')}–${toMin('10:00')} | temp:bottom`,
    `Bottom oven | Move the shelves to two shelves | ${toMin('13:00')}–${toMin('13:10')} | temp:bottom`]);
  const byTime = dayHTML(plan, P, { ...doc.ui, planOrder: 'time' }).rows;
  assert.equal(count(byTime, 'class="drow k-setup'), 2);
  assert.match(text(byTime), /Bottom oven Move the shelves to two shelves/);
  // By oven the lane draws the shelves, and the rows are in the oven's sheet, the action first.
  const byOven = dayHTML(plan, P, { ...doc.ui, planOrder: 'oven' }).rows, sheet = ovenSheetHTML(plan, P, planRows(plan, P), 'bottom');
  assert.equal(count(byOven, 'class="drow k-setup'), 0);
  assert.equal(count(byOven, 'data-act="ovensheet" data-id="bottom"'), 2, 'expected the label and the rest of the lane to open the sheet');
  assert.equal(count(sheet, 'class="srow k-setup'), 2);
  assert.match(text(sheet), /^Bottom oven Close .*13:00 Move the shelves to two shelves Before Roast potatoes go in at 13:10 /);
  assert.match(text(nextHTML(plan, P)), /Set the Bottom oven shelves to tall (below|above) Before Turkey goes in at 10:00 · Upper rack on the (top|bottom) runner /);
});

test('at the minute an oven is turned on the shelves row comes first: on Plan, in the Next lines, in cook mode and in the oven\'s sheet', () => {
  const { doc, plan, P } = at('09:48'), SET = `setup:bottom:Turkey:${P.place.get('Turkey').setup.id}`, ON = 'heat:bottom:Turkey', both = [SET, ON];
  const order = (ids) => ids.filter((id) => both.includes(id));
  const inHTML = (html) => order([...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1]).filter((id, i, all) => all.indexOf(id) === i));
  assert.deepEqual(P.extras.filter((x) => both.includes(x.id)).map((x) => x.at), [toMin('09:50'), toMin('09:50')]);
  assert.deepEqual(order(planRows(plan, P).map((r) => r.tick)), both, 'Plan\'s rows');
  assert.deepEqual(inHTML(dayHTML(plan, P, { ...doc.ui, planOrder: 'time' }).rows), both, 'Plan by time');
  assert.deepEqual(order(moments(plan, P).map((m) => m.id)), both, 'the moments');
  assert.match(text(nextHTML(plan, P)), /09:50 ✓ Set the Bottom oven shelves to tall (above|below) .* 09:50 ✓ Turn the Bottom oven on to 180°C fan/);
  assert.deepEqual(order(cookRows(plan, P, {}).rows.map((r) => r.tick)), both, 'cook mode\'s rows');
  assert.deepEqual(inHTML(cookDayHTML(plan, P).rows), both, 'cook mode\'s list');
  assert.deepEqual(inHTML(ovenSheetHTML(plan, P, planRows(plan, P), 'bottom')), both, 'the oven\'s sheet');
  // The turkey has the card, so both are in the "Oven and wash-up" line and in its sheet, the shelves first.
  const kitchen = cookNext(plan, P).kitchen.map((k) => k.id);
  assert.deepEqual(order(kitchen), both, 'the "Oven and wash-up" line');
  assert.deepEqual(inHTML(kitchenSheetHTML(P, planRows(plan, P), kitchen)), both, 'its sheet');
});

test('in cook mode a shelf row is a kitchen job, with a card only once no food is coming, and a row in the list: each with its two stops', () => {
  const { doc, plan, P } = turkeyOut(), ID = 'setup:bottom:Roast potatoes:two';
  // The tins are still to go in: they have the cards, and the line under them counts the shelves.
  const coming = cookNext(plan, P);
  assert.deepEqual(coming.cards.map((c) => c.id), ['Roast potatoes', 'Parsnips']);
  assert.equal(coming.kitchen[0].id, ID);
  // The line is found by the button it is, whatever its words are: the same look that finds it here misses it below.
  const LINE = /<button[^>]*data-act="kitchensheet"/;
  assert.match(columnHTML(plan, P), LINE);
  assert.match(text(columnHTML(plan, P)), /1 oven and wash-up job, at 12:58 ›/);
  // With the tins in and out again no food is coming, and the kitchen jobs take the cards.
  const clock = { today: plan.date, minutes: toMin('12:58') };
  for (const id of ['Roast potatoes', 'Parsnips']) for (const finish of [false, true]) tick(plan, compute(doc, plan, clock), id, { finish });
  const after = compute(doc, plan, clock), [first] = cookNext(plan, after).cards, card = columnHTML(plan, after).match(/<li class="ckcard.*?<\/li>/s)[0];
  assert.equal(first.name, 'Bottom oven: move the shelves to two shelves');
  assert.equal(first.id, ID);
  assert.match(first.detail, /^Before Roast potatoes go in at \d\d:\d\d · Upper rack on the middle runner$/);
  assert.match(card, /<span class="cut">Before Roast potatoes go in<\/span><span class="keep"> at \d\d:\d\d · <\/span><span class="cut spare">Upper rack on the middle runner<\/span>/, 'expected the how line to be what is cut first, and the time kept whole');
  assert.deepEqual([...card.matchAll(/data-act="stop" data-id="setup:bottom:Roast potatoes:two" data-to="(\w+)"/g)].map((m) => m[1]), ['notStarted', 'done']);
  assert.match(card, /<span class="stops worded two"/);
  assert.doesNotMatch(columnHTML(plan, after), LINE, 'expected no oven and wash-up line once its one job has the card');
  const row = cookDayHTML(plan, P).rows.split('<li class="ckrow').find((h) => h.includes('data-id="setup:bottom:Roast potatoes:two"'));
  assert.match(row, /^ k-setup"/);
  assert.match(row, /<span class="stops two" role="group" aria-label="Bottom oven: move the shelves to two shelves">/);
  assert.match(row, /data-act="row" data-id="setup:bottom:Roast potatoes:two"/);
  assert.match(text('<li' + row), /12:58 Bottom oven: move the shelves to two shelves Before Roast potatoes go in at 13:10 · Upper rack on the middle runner$/);
});

test('at one time, for one oven: the food comes out, then the shelves move, then the oven is turned up', () => {
  // The turkey at 160°C is out at 13:00; the tins go in at 200°C at 13:05, so the oven is turned up at 13:00 too.
  const foods = [['Turkey', '10:00', '13:00', { cm: 20, tempC: 160 }], ['Roast potatoes', '13:05', '14:00', { cm: 6, tempC: 200 }], ['Parsnips', '13:05', '14:00', { cm: 6, tempC: 200 }]];
  const { doc, plan } = roasts(foods), P = compute(doc, plan, { today: plan.date, minutes: toMin('09:00') });
  const then = toMin('13:00'), EXPECTED = ['Take the turkey out of the Bottom oven', 'Move the Bottom oven shelves to two shelves', 'Turn the Bottom oven up to 200°C fan'];
  assert.deepEqual(moments(plan, P).filter((m) => m.at === then && !m.serve).map((m) => m.text), EXPECTED);
  const ROWS = ['Bottom oven: move the shelves to two shelves', 'Bottom oven: turn up to 200°C'];
  assert.deepEqual(planRows(plan, P).filter((r) => r.tick && (r.at ?? r.start) === then).map((r) => r.name), ROWS);
  assert.deepEqual(cookRows(plan, P).rows.filter((r) => r.due === then).map((r) => r.name), ROWS);
});

test('the sheet for a shelf row gives how to set it, what it\'s for, and the setup\'s shelves and headrooms', () => {
  const { plan, P } = at('12:58'), row = planRows(plan, P).find((r) => r.tick === 'setup:bottom:Roast potatoes:two');
  assert.equal(text(rowSheetHTML(row, P)), 'Close Bottom oven: move the shelves to two shelves 13:00 – 13:10 Not started ✓ Finished Before Roast potatoes go in at 13:10 · Upper rack on the middle runner Upper: 13cm of headroom, crisps well Lower: 11cm of headroom');
});

test('the Key has a line for the shelf rows, drawn like a change of temperature', () => {
  const html = keyHTML();
  assert.match(html, /<span class="sw k-setup"><span class="dbar"><\/span><\/span><\/span><span>Oven shelves to set or move<\/span>/);
});

test('what a shelf row is for has no full stop, and "How to set it" follows after a dot, as it was typed', () => {
  const details = (how) => {
    const { doc, plan } = roasts(TURKEY_THEN_TINS);
    for (const setup of doc.kitchens[0].ovens[0].setups) setup.how = how(setup.how);
    return compute(doc, plan, { today: plan.date, minutes: toMin('09:00') }).extras.filter((x) => x.type === 'setup').map((x) => x.detail);
  };
  assert.deepEqual(details((how) => how).map((d) => d.replace(/(top|bottom) runner/, 'high or low runner')), ['Before Turkey goes in at 10:00 · Upper rack on the high or low runner', 'Before Roast potatoes go in at 13:10 · Upper rack on the middle runner']);
  assert.deepEqual(details(() => ''), ['Before Turkey goes in at 10:00', 'Before Roast potatoes go in at 13:10']);
  assert.deepEqual(details(() => '  Rack out. Tray in.  '), ['Before Turkey goes in at 10:00 · Rack out. Tray in.', 'Before Roast potatoes go in at 13:10 · Rack out. Tray in.']);
});

test('only what follows a line’s first time after a dot is cut first: a row’s own line reads whole, its time kept', () => {
  // The turkey, not confirmed at 10:20: "Ready at 13:00", then where it is.
  const { plan, P } = at('10:20'), rows = cookDayHTML(plan, P).rows.split('<li class="ckrow');
  const turkey = rows.find((h) => h.includes('data-id="Turkey"')).match(/<span class="d">(.*?)<\/span><\/span><span class="dtrack/)[1];
  assert.match(turkey, /^<span class="keep">Ready at <button [^>]*data-act="finish"[^>]*>13:00<\/button> <\/span><span class="cut">· Bottom oven, (lower|upper) · 180°C · big1<\/span>$/);
  // A line that is the shelves' own starts with what it is for: the dot stays with the time, and nothing is lost.
  const shelves = rows.find((h) => h.includes('data-id="setup:bottom:Roast potatoes:two"')).match(/<span class="d">(.*?)<\/span><\/span><span class="dtrack/)[1];
  assert.equal(shelves, '<span class="cut">Before Roast potatoes go in</span><span class="keep"> at 13:10 · </span><span class="cut spare">Upper rack on the middle runner</span>');
  assert.equal(text(shelves), 'Before Roast potatoes go in at 13:10 · Upper rack on the middle runner');
  // So is a job that is taken to be going, with where it is after its time.
  const { doc, plan: soup } = meal([['Soup', '13:00', [['Warm', 'hob', 30]]]]), then = () => compute(doc, soup, { today: soup.date, minutes: toMin('12:40') });
  const warm = () => cookDayHTML(soup, then()).rows.match(/data-id="Warm".*?<span class="d">(.*?)<\/span><\/span><span class="dtrack/)[1];
  assert.equal(warm(), '<span class="cut">Finishes</span><span class="keep"> at 13:00 · </span><span class="cut spare">Front left</span>');
  // Once someone has said it started, that time is a link, and the rest of the line is one piece, as it was.
  setStop(soup, then(), 'Warm', 'started');
  assert.match(warm(), /^<span class="keep">Started <button [^>]*data-act="when"[^>]*>12:30<\/button> <\/span><span class="cut">· finishes at 13:00 · Front left<\/span>$/);
});
