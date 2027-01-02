// A finish time in cook mode, as HTML: the "In the oven" cards, the row's line and its link, the bar's ghost, the
// line at the foot, and Placido's question. What only a drawn page shows is in tests/browser/test_finish_time.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setStop } from '../../js/model/progress.js';
import { finishOf, setFinish } from '../../js/model/progress.js';
import { question, saidOf } from '../../js/model/early.js';
import { toMin as T } from '../../js/model/time.js';
import { planRows } from '../../js/views/plan.js';
import { columnHTML, cookDayHTML, cookOvens, cookSlot, MOST_OVENS, OVEN_MINS } from '../../js/views/cook.js';
import { finishHTML, stepSheetHTML } from '../../js/views/sheet.js';
import { roastDay } from '../helpers.js';

const text = (html) => html.replace(/<\/?time[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const cardsOf = (html) => html.split('<li class="ckoven"').slice(1).map((h) => '<li' + h.split('</li>')[0]);
const rowOf = (plan, P, name, opts) => cookDayHTML(plan, P, opts).rows.split('<li class="ckrow').slice(1).map((h) => '<li' + h).find((h) => text(h).includes(name));
// The turkey going since 10:30, seen at `now`.
function day(options, now = '12:30') {
  const d = roastDay(options);
  d.going();
  return { ...d, P: d.at(now), column: (more) => columnHTML(d.plan, d.at(now), more) };
}

test('"In the oven" has a card for an oven step that’s going and takes 60 minutes, and none for one of 59', () => {
  assert.equal(OVEN_MINS, 60);
  for (const [mins, cards] of [[60, 2], [59, 1]]) {
    const d = roastDay({ potatoMins: mins });
    d.going();
    setStop(d.plan, d.at(T('14:30') - mins), 'Roast in hot fat', 'started');
    const html = columnHTML(d.plan, d.at('13:25'));
    assert.equal(cardsOf(html).length, cards, `${mins} minutes`);
    assert.equal(/Roast potatoes: roast in hot fat Set finish time to/.test(text(html)), cards === 2);
  }
});

test('the block is above Next, headed like it; the card that finishes first is on top, two at most, and with none there is no block', () => {
  const d = roastDay({ potatoMins: 90, crisp: true, sausagesAt: '11:30' });
  assert.doesNotMatch(columnHTML(d.plan, d.at('10:20')), /ckovens|In the oven/);
  d.going();
  setStop(d.plan, d.at('13:00'), 'Roast in hot fat', 'started');
  const html = columnHTML(d.plan, d.at('13:05'));
  assert.match(html, /<section class="ckovens"><h2 class="ckcaps">In the oven<\/h2><ol><li class="ckoven"/);
  assert.ok(html.indexOf('class="ckovens"') < html.indexOf('class="cknext"'));
  assert.deepEqual(cardsOf(html).map((c) => text(c).split(' Set ')[0]), ['Turkey: roast', 'Roast potatoes: roast in hot fat']);
  assert.equal(MOST_OVENS, 2);
  assert.ok(cookOvens(d.plan, d.at('13:05')).length <= MOST_OVENS);
  // A step that's only assumed to be going has its card too: setting its time is what confirms it.
  const assumed = roastDay();
  assert.equal(cardsOf(columnHTML(assumed.plan, assumed.at('11:00'))).length, 1);
  // Off the day there is no clock to set a time by.
  assert.equal(cookOvens(assumed.plan, { ...assumed.at('11:00'), now: null }).length, 0);
});

test('the card: its title, the label, the two buttons with the time between them, and how that compares with the plan', () => {
  const d = day();
  const [card] = cardsOf(d.column());
  assert.equal(text(card), 'Turkey: roast Set finish time to − 5 mins 13:30 + 5 mins As planned 13:30. As planned');
  assert.match(card, /<h3>Turkey: roast<\/h3><p class="d">Set finish time to<\/p><div class="finset">/);
  assert.match(card, /<button type="button" class="btn secondary finstep" data-act="finishstep" data-id="Roast" data-d="-1" aria-label="Set the turkey’s finish time 5 minutes earlier">− 5 mins<\/button><span class="fintime"><time class="time">13:30<\/time><\/span><button type="button" class="btn secondary finstep" data-act="finishstep" data-id="Roast" data-d="1" aria-label="Set the turkey’s finish time 5 minutes later">\+ 5 mins<\/button>/);
  // Read out after a change: the time, then the line.
  assert.match(card, /<span class="vh" role="status">13:30\. As planned<\/span>/);
  // Nothing on it is pink.
  assert.doesNotMatch(card, /primary|pink/);
  d.finishAt('12:30', '13:05');
  assert.match(text(cardsOf(d.column())[0]), /− 5 mins 13:05 \+ 5 mins Planned 13:30 · 25 mins early 13:05\. Planned 13:30 · 25 mins early$/);
  d.finishAt('12:30', '13:45');
  assert.match(text(cardsOf(d.column())[0]), /− 5 mins 13:45 \+ 5 mins Planned 13:30 · 15 mins late /);
  d.finishAt('12:30', '13:31');
  assert.match(text(cardsOf(d.column())[0]), /Planned 13:30 · 1 min late /);
});

test('"− 5 mins" is off where it would put the time before now, and a plural food’s buttons say so', () => {
  const d = day({}, '12:30');
  d.finishAt('12:30', '12:34');
  const [card] = cardsOf(d.column());
  assert.match(card, /data-d="-1" aria-label="[^"]+" aria-disabled="true">/);
  assert.doesNotMatch(card, /data-d="1" aria-label="[^"]+" aria-disabled/);
  d.finishAt('12:30', '12:35');
  assert.doesNotMatch(cardsOf(d.column())[0], /aria-disabled/);
  const two = roastDay({ potatoMins: 90 });
  setStop(two.plan, two.at('13:00'), 'Roast in hot fat', 'started');
  assert.match(cardsOf(columnHTML(two.plan, two.at('13:05'))).at(-1), /aria-label="Set the roast potatoes’ finish time 5 minutes earlier"/);
});

test('held, no "In the oven" card comes or goes: one whose step is over leaves a gap its height', () => {
  const d = day();
  const held = { ovens: cookOvens(d.plan, d.P).map((c) => ({ ...c, tall: 190 })) };
  d.finishAt('12:30', '13:05');
  assert.match(d.column({ held }), /<li class="ckoven" data-id="oven Roast" style="height:190px"><h3>Turkey: roast<\/h3>.*13:05/);
  setStop(d.plan, d.at('12:30'), 'Roast', 'done');
  const html = d.column({ held });
  assert.match(html, /<section class="ckovens"><h2 class="ckcaps">In the oven<\/h2><ol><li class="ckgap" aria-hidden="true" data-id="oven Roast" style="height:190px"><\/li><\/ol>/);
  assert.doesNotMatch(d.column(), /ckovens/);
});

test('the row of an oven step that’s going says when it will be ready, and that time is the link to its finish time', () => {
  const d = day();
  const row = rowOf(d.plan, d.P, 'Turkey: roast');
  assert.match(text(row), /Turkey: roast Started 10:30 · ready at 13:30 · Main oven/);
  assert.doesNotMatch(row, /out at/);
  assert.match(row, /<span class="d"><span class="keep">Started <button type="button" class="quiet whenlink" data-act="when" data-id="Roast" aria-label="Started 10:30\. Did it start earlier\?">10:30<\/button> · ready at <button type="button" class="quiet whenlink" data-act="finish" data-id="Roast" aria-label="Ready at 13:30\. Set finish time">13:30<\/button> <\/span>/);
  d.finishAt('12:30', '13:05');
  const set = rowOf(d.plan, d.at('12:30'), 'Turkey: roast');
  assert.match(text(set), /Turkey: roast Started 10:30 · ready at about 13:05 · planned 13:30$/);
  // The plan's time is kept whole, and goes under the rest where the line can't hold both. Its dot is a thing of
  // its own, for the page to leave out where the plan's time starts a line.
  assert.match(set, /<span class="d two"><span class="keep">Started .*data-act="finish" data-id="Roast" aria-label="Ready at 13:05\. Set finish time">13:05<\/button><\/span><span class="keep"><span class="dot"> · <\/span>planned 13:30<\/span><\/span>/);
  // Not confirmed, it has no start to say, and still has the link.
  const assumed = roastDay(), P = assumed.at('11:00');
  assert.match(text(rowOf(assumed.plan, P, 'Turkey: roast')), /Turkey: roast Ready at 13:30 · Main oven/);
  assert.match(rowOf(assumed.plan, P, 'Turkey: roast'), /data-act="finish" data-id="Roast"/);
  // The row the line at the foot is about is marked as the "when" line's is.
  assert.match(rowOf(d.plan, d.at('12:30'), 'Turkey: roast', { when: 'Roast' }), /^<li k-oven s-underway s-when"/);
});

test('only an oven step has the link: a hob step that’s going says when it finishes, as before', () => {
  const d = roastDay({ starter: '13:00' });
  setStop(d.plan, d.at('12:50'), 'Warm', 'started');
  const P = d.at('12:52'), row = rowOf(d.plan, P, 'Soup');
  assert.match(text(row), /Started 12:50 · finishes at 13:00/);
  assert.doesNotMatch(row, /data-act="finish"/);
  assert.equal(finishOf(P, 'Warm'), null);
});

test('the bar ends at the finish time, over a ghost of the bar the plan had; a later time has no ghost', () => {
  const d = day(), bars = (row) => [...row.matchAll(/<span class="dbar( ghost)?" style="left:([\d.-]+)%;width:calc\(([\d.]+)% - 2px\);">/g)].map((m) => ({ ghost: !!m[1], left: +m[2], width: +m[3] }));
  assert.deepEqual(bars(rowOf(d.plan, d.P, 'Turkey: roast')).map((b) => b.ghost), [false]);
  d.finishAt('12:30', '13:05');
  const [ghost, bar] = bars(rowOf(d.plan, d.at('12:30'), 'Turkey: roast'));
  assert.deepEqual([ghost.ghost, bar.ghost], [true, false]);
  assert.equal(ghost.left, bar.left);
  // 10:30 to 13:30 for the ghost, and to 13:05 for the bar.
  assert.ok(Math.abs(ghost.width / bar.width - 180 / 155) < 0.001, `${ghost.width} to ${bar.width}`);
  // The rest that follows is drawn where it now is.
  assert.match(text(rowOf(d.plan, d.at('12:30'), 'Turkey: rest')), /13:05 .*Turkey: rest Until 14:15$/);
  d.finishAt('12:30', '13:45');
  assert.deepEqual(bars(rowOf(d.plan, d.at('12:30'), 'Turkey: roast')).map((b) => b.ghost), [false]);
});

test('Plan’s row and a step’s sheet read the same way, and the sheet has the link', () => {
  const d = day(), stat = (P) => planRows(d.plan, P).find((r) => r.tick === 'Roast').stat;
  assert.equal(stat(d.P), 'Started 10:30 · ready at 13:30');
  d.finishAt('12:30', '13:05');
  const P = d.at('12:30'), row = planRows(d.plan, P).find((r) => r.tick === 'Roast');
  assert.equal(row.stat, 'Started 10:30 · ready at about 13:05 · planned 13:30');
  for (const cook of [true, false]) {
    const sheet = stepSheetHTML(P, row.key, { cook, row });
    assert.match(sheet, /<p class="saidat">Started <button type="button" class="quiet whenlink" data-act="when" data-id="Roast"[^>]*>10:30<\/button> · ready at about <button type="button" class="quiet whenlink" data-act="finish" data-id="Roast" aria-label="Ready at 13:05\. Set finish time">13:05<\/button> · planned <time class="time">13:30<\/time><\/p>/);
  }
});

test('the line at the foot: the food, the two buttons with the time between them, the short comparison, and Close', () => {
  const d = day(), line = (P) => finishHTML('Roast', 'Turkey', finishOf(P, 'Roast'));
  assert.equal(text(line(d.P)), 'Turkey: set finish time to − 5 mins 13:30 + 5 mins As planned Close');
  d.finishAt('12:30', '13:05');
  const html = line(d.at('12:30'));
  assert.equal(text(html), 'Turkey: set finish time to − 5 mins 13:05 + 5 mins 25 mins early Close');
  assert.match(html, /^<span class="whensays"><b>Turkey: set finish time to<\/b><\/span><span class="whenacts finacts"><button type="button" class="btn secondary finstep" data-act="finishstep" data-id="Roast" data-d="-1" aria-label="Set the turkey’s finish time 5 minutes earlier">/);
  assert.match(html, /<span class="fincmp">25 mins early<\/span><button class="btn secondary finclose" type="button" data-act="finishclose">Close<\/button><\/span>$/);
  d.finishAt('12:30', '13:45');
  assert.match(text(line(d.at('12:30'))), /13:45 \+ 5 mins 15 mins late Close$/);
  // In cook mode it takes the last line's place, as the "when" line does.
  assert.equal(cookDayHTML(d.plan, d.at('12:30'), { undo: html }).last, html);
});

// The turkey 25 minutes early at 12:30, and Placido's words about it.
function asked(options) {
  const d = day(options);
  d.finishAt('12:30', '13:05');
  const P = d.at('12:30'), q = question(d.doc, d.plan, d.clock('12:30'), P);
  return { ...d, P: d.at('12:30'), q, said: q && saidOf(q, d.plan) };
}

test('Placido’s question is a bubble in the status slot: every answer an outlined button, then "Decide later" with its line', () => {
  const d = asked(), html = columnHTML(d.plan, d.P, { asking: d.said });
  const bubble = html.match(/<div data-id="early" class="says early" role="status">.*?<\/div><\/div><\/div>/s)[0];
  assert.equal(text(bubble), 'The turkey will be ready at about 13:05, 25 mins early. It was planned to rest for 45 mins, and in theory holds for up to 60 mins. '
    + 'Rest the turkey for longer than ideal Still serve at 14:30. Turkey rests for 70 mins instead of 45. '
    + 'Serve 10 mins earlier Serve at 14:20. Turkey rests for 60 mins instead of 45. 4 other steps move 10 mins sooner. '
    + 'Serve 25 mins earlier Serve at 14:05. Turkey rests for 45 mins as planned. 4 other steps move 25 mins sooner. '
    + 'Decide later Stays as the first answer for now. I’ll ask again at 12:50, the last chance to serve 25 mins earlier.');
  assert.deepEqual([...bubble.matchAll(/<button type="button" class="([^"]+)" data-act="early" data-which="(\w+)">/g)].map((m) => [m[1], m[2]]),
    [['btn secondary earlyans', 'rest'], ['btn secondary earlyans', '10'], ['btn secondary earlyans', '25'], ['quiet', 'later']]);
  // No answer is pink, and there is no preview to say yes or no to.
  assert.doesNotMatch(bubble, /primary|fixdo|fixno/);
  assert.match(bubble, /<p class="head"><b>The turkey will be ready at about <time class="time">13:05<\/time>, 25 mins early\.<\/b><\/p>/);
  // It is in the slot, above Next and the oven cards.
  assert.ok(html.indexOf('data-id="early"') < html.indexOf('class="ckovens"'));
});

test('with nothing to choose he says so, with "OK" and no "Decide later"', () => {
  // The potatoes go in at 12:32: at 12:30 they can't go in even 5 minutes sooner.
  const d = asked({ potatoMins: 118, hold: 30 });
  assert.equal(d.q.none, true);
  const html = columnHTML(d.plan, d.P, { asking: d.said });
  const bubble = html.match(/<div data-id="early".*?<\/div><\/div><\/div>/s)[0];
  assert.match(text(bubble), /^The turkey will be ready at about 13:05, 25 mins early\. Other steps can’t be moved earlier, so the turkey will need to rest for 70 mins rather than 45 mins\. OK$/);
  assert.deepEqual([...bubble.matchAll(/data-act="early" data-which="(\w+)"/g)].map((m) => m[1]), ['ok']);
});

test('his question comes under the broken box, and with it a late job has a band, not the card', () => {
  const d = asked({ starter: '12:00' });
  const said = d.said ?? { head: 'h', facts: 'f', answers: [], later: null, ok: 'OK' };
  const plain = cookSlot(d.plan, d.P, null, null).blocks.map((b) => b.key), withIt = cookSlot(d.plan, d.P, null, said).blocks;
  const at = plain.includes('broken') ? 1 : 0;
  assert.equal(withIt[at].key, 'early');
  assert.deepEqual(withIt.filter((b) => b.key !== 'early').map((b) => b.key), plain);
  assert.ok(withIt.every((b) => !b.card));
});
