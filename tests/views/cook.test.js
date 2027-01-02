// Cook mode as HTML: which rows are in the list, in what order, and what they say. What only a drawn page shows is in
// tests/browser/test_cook.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hm } from '../../js/model/time.js';
import { compute } from '../../js/model/compute.js';
import { confirmAll, dueTimes, MOMENT_MINS, setStop, tick, untick } from '../../js/model/progress.js';
import { applyFix, movedBetween, proposeFix, undoFix } from '../../js/model/fix.js';
import { nextHTML, planRows } from '../../js/views/plan.js';
import { columnHTML, cookAny, cookCards, cookDayHTML, cookNext, cookRows, cookSlot, MOST_CARDS, nextCourse } from '../../js/views/cook.js';
import { fixHTML, kitchenSheetHTML } from '../../js/views/sheet.js';
import { cookKeyHTML, stepSheetHTML } from '../../js/views/sheet.js';
import { t } from '../../js/strings.js';
import { christmas, planOf, realDay, OFF_DAY } from '../helpers.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
// grouped: the row is in the "To confirm" group, which comes first. chosen: the stop it's at. dotted: that one is assumed.
const rowsOf = (html) => html.split('<li class="ckrow').slice(1).map((h) => ({ html: h, id: h.match(/data-id="([^"]+)"/)[1], due: +h.match(/data-due="(\d+)"/)[1], text: text('<li' + h), time: h.match(/<time class="time">([\d:]+)/)[1],
  grouped: /^[^"]* toconfirm/.test(h), chosen: h.match(/data-to="(\w+)" aria-pressed="true"/)?.[1], dotted: /class="mark m-\w+ on imp"/.test(h) }));
const list = (plan, P, opts) => rowsOf(cookDayHTML(plan, P, opts).rows);
const parts = (rows) => [rows.filter((r) => r.grouped), rows.filter((r) => !r.grouped)];
// The group, then the rest: each in the order of the plan's times.
const inOrder = (rows) => parts(rows).every((part) => part.every((r, i) => !i || part[i - 1].due <= r.due)) && rows.every((r, i) => !i || rows[i - 1].grouped || !r.grouped);
const fresh = (time) => { const d = realDay(), P = d.at(time); return { ...d, P }; };
// The real day with everything up to then confirmed as planned.
const settled = (time) => { const d = realDay(); confirmAll(d.plan, d.at(time)); delete d.plan.undoAll; return { ...d, P: d.at(time) }; };
const wrong = () => { const doc = christmas(), plan = planOf(doc, 'wrong'); doc.currentPlanId = 'wrong'; const P = compute(doc, plan, OFF_DAY); return { doc, plan, P, fix: proposeFix(doc, plan, OFF_DAY, P) }; };

test('after any tick the group and the rest are each in the order of the plan’s times, and the ticked one keeps its own', () => {
  const before = list(fresh('13:20').plan, fresh('13:20').P, { showing: true }), ids = before.map((r) => r.id);
  const byTime = before.map((r, i) => [r, i]).sort(([a, i], [b, j]) => a.due - b.due || i - j).map(([r]) => r);
  assert.ok(ids.length > 30);
  assert.ok(inOrder(before));
  for (const id of ids) {
    const d = fresh('13:20'), was = dueTimes(d.P).get(id) ?? d.P.reminders.find((r) => r.id === id).due;
    tick(d.plan, d.P, id, { yes: true });
    const rows = list(d.plan, d.at('13:20'), { showing: true });
    assert.ok(inOrder(rows), `out of order after ticking ${id}`);
    assert.equal(rows.find((r) => r.id === id)?.due, was, `${id} changed its time`);
    // Those whose time is as it was are in the order they were in.
    const same = (xs, ys) => xs.filter((x) => ys.some((y) => y.id === x.id && y.due === x.due)).map((x) => x.id);
    for (const part of parts(rows)) assert.deepEqual(same(part, byTime), same(byTime, part), `reordered by ticking ${id}`);
  }
});

test('while a tick can be undone, no row changes place or folds', () => {
  const d = fresh('13:20'), rows = cookRows(d.plan, d.P).rows, before = rows.map((r) => r.tick), hold = new Map(rows.map((r) => [r.tick, r]));
  for (const id of before) {
    const x = fresh('13:20');
    tick(x.plan, x.P, id, { yes: true, finish: true });
    assert.deepEqual(cookRows(x.plan, x.at('13:20'), { hold }).rows.map((r) => r.tick).slice(0, before.length), before, `moved by ticking ${id}`);
  }
});

test('the fold counts only what’s finished and confirmed, and Show puts them back in order', () => {
  const d = fresh('13:20'), fold = (opts) => cookDayHTML(d.plan, d.at('13:20'), opts).rows.match(/<button[^>]*ckfold.*?<\/button>/s)?.[0];
  const folded = () => cookRows(d.plan, d.at('13:20')).folded, count = () => folded().length;
  assert.equal(fold(), undefined, 'nothing is confirmed, so nothing folds and there is no fold line');
  assert.equal(count(), 0);
  const some = cookRows(d.plan, d.at('13:20')).rows.filter((r) => r.unconfirmed && r.state === 'done').slice(0, 2);
  assert.equal(some.length, 2);
  for (const r of some) tick(d.plan, d.at('13:20'), r.tick, { yes: true });
  assert.ok(count() >= 2 && folded().every((r) => r.state === 'done' && !r.unconfirmed));
  assert.ok(cookRows(d.plan, d.at('13:20')).rows.some((r) => r.unconfirmed && r.state === 'done'), 'what’s assumed finished stays in view');
  assert.equal(text(fold()), `✓ ${count()} finished Show`);
  assert.doesNotMatch(fold(), /not confirmed/);
  confirmAll(d.plan, d.at('13:20'));
  assert.equal(text(fold()), `✓ ${count()} finished Show`);
  const shut = list(d.plan, d.at('13:20')), open = list(d.plan, d.at('13:20'), { showing: true });
  assert.equal(open.length, shut.length + count());
  assert.ok(inOrder(open));
  assert.match(text(fold({ showing: true })), /Hide$/);
});

test('titles say the food first, reminders too', () => {
  const { plan, P } = fresh('11:00'), said = text(columnHTML(plan, P));
  assert.match(said, /Turkey: baste/);
  assert.doesNotMatch(said + list(plan, P, { showing: true }).map((r) => r.text).join(), /Baste: |Turn the /);
  // A step coming out of an oven has cook mode's own sentence, not the one Plan's Next line has, which names the oven.
  const out = fresh('13:20'), here = text(columnHTML(out.plan, out.P)) + list(out.plan, out.P, { showing: true }).map((r) => r.text).join();
  const onPlan = out.P.kitchen.ovens.map((o) => t('moment.ovenOut', { unit: 'Turkey', oven: o.name }));
  assert.ok(here.includes(t('cook.outName', { name: 'Turkey' })));
  assert.ok(onPlan.some((sentence) => text(nextHTML(out.plan, out.P)).includes(sentence)), 'expected Plan to say it with the oven’s name');
  for (const sentence of onPlan) assert.ok(!here.includes(sentence), sentence);
});

test('the preview draws what would move at its new time, with its old one behind it, and moves no row', () => {
  const { plan, P, fix } = wrong(), opts = { before: { plan, P } };
  const was = list(plan, P), rows = list(fix.plan, fix.P, opts), moved = movedBetween(P, fix.P), old = dueTimes(P);
  assert.deepEqual(rows.filter((r) => was.some((w) => w.id === r.id)).map((r) => r.id), was.map((w) => w.id));
  assert.ok(moved.size > 10);
  let ghosts = 0;
  for (const r of rows) {
    const by = moved.get(r.id);
    assert.equal(/ Was \d/.test(r.text), by != null, r.text);
    if (by == null) { assert.doesNotMatch(r.html, /ghost/, r.text); continue; }
    assert.ok(r.text.includes(`Was ${hm(old.get(r.id))}`) && r.time === hm(old.get(r.id) + by), r.text);
    if (!/ghost/.test(r.html)) continue;
    ghosts++;
    const [ghost, bar] = ['ghost', ''].map((k) => +r.html.match(new RegExp(`class="dbar[^"]*${k ? ' ' + k : '(?<!ghost)'}" style="left:([-\\d.]+)%`))[1]);
    assert.ok(Math.abs(bar - ghost - by / 140 * 100) < 0.01, `${r.text}: from ${ghost} to ${bar}`);
  }
  assert.ok(ghosts > 5);
  const going = rows.filter((r) => r.chosen === 'started');
  assert.ok(going.length > 0);
  for (const r of going) assert.match(r.text, /stays where it is/);
});

test('the preview’s flags: the old serving time fades, and the new one is marked', () => {
  const { plan, P, fix } = wrong(), { head, rows } = cookDayHTML(fix.plan, fix.P, { before: { plan, P } });
  assert.match(text(head), /was 14:30/);
  assert.match(text(head), /serve 14:50/);
  assert.equal(head.match(/f-serve gone/g).length, 1);
  assert.equal(rows.match(/class="vl serve gone"/g).length, 1);
  assert.equal(rows.match(/class="vl serve"/g).length, 1);
  assert.doesNotMatch(text(cookDayHTML(plan, P).head), /was/);
});

test('Placido’s two buttons, in cook mode and on Plan: "Not now" then "Make it so", and the one that goes ahead is the pink one', () => {
  const { plan, P, fix } = wrong();
  // Each button of the bubble, in the page's order, which is the screen's: its style, what it does and what it says.
  const acts = (html) => [...html.match(/<div class="fixacts">(.*?)<\/div>/s)[1].matchAll(/<button class="btn (\w+)" type="button" data-act="(\w+)">([^<]*)<\/button>/g)].map((m) => m.slice(1));
  const both = [['secondary', 'fixno', 'Not now'], ['primary', 'fixdo', 'Make it so']];
  assert.deepEqual(acts(columnHTML(plan, P, { proposal: fix })), both);
  assert.deepEqual(acts(fixHTML(P, fix)), both);
  // With nothing he can do there is one button, in both places.
  const none = { ...fix, kind: 'none' };
  assert.deepEqual(acts(columnHTML(plan, P, { proposal: none })), [['secondary', 'fixno', 'OK']]);
  assert.deepEqual(acts(fixHTML(P, none)), [['secondary', 'fixno', 'OK']]);
});

test('Placido says the number that moves, and Was stays on those rows while his fix can be undone', () => {
  const { doc, plan, P, fix } = wrong(), jobs = new Set(P.jobs.map((j) => j.job.id));
  const steps = [...movedBetween(P, fix.P).keys()].filter((id) => !jobs.has(id)).length;
  assert.equal(fix.said.head, 'Serve the main at 14:50, not 14:30.');
  assert.ok(fix.said.rest.startsWith(`Pudding moves to 16:50. ${steps} steps move 20 minutes later. 2 table jobs move too.`), fix.said.rest);
  applyFix(plan, fix, P);
  const after = compute(doc, plan, OFF_DAY), due = plan.undo.due, says = (o) => list(plan, after, o).filter((r) => / Was \d/.test(r.text)).length;
  assert.equal(says({ due }), movedBetween(P, fix.P).size);
  assert.equal(says({}), 0);
});

test('undoing a fix puts a step ticked since back at the time the plan first had', () => {
  const d = realDay(), { plan } = d, clock = d.clock('13:20');
  untick(plan, d.at('13:20'), d.block(d.at('13:20'), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
  const P = d.at('13:20'), fix = proposeFix(d.doc, plan, clock, P), [id, was] = [...movedBetween(P, fix.P).keys()].map((k) => [k, dueTimes(P).get(k)]).find(([k]) => P.blocks.some((b) => b.step.id === k));
  assert.equal(fix.kind, 'push');
  applyFix(plan, fix, P);
  tick(plan, d.at('13:20'), id);
  assert.notEqual(dueTimes(d.at('13:20')).get(id), was);
  undoFix(d.doc, plan, clock);
  assert.equal(dueTimes(d.at('13:20')).get(id), was);
});

test('the status slot: one late job has the card, more have bands, and a third says how many', () => {
  const said = (n, ticked = true) => {
    const d = fresh('13:20');
    if (ticked) { confirmAll(d.plan, d.P); delete d.plan.undoAll; }
    const ids = [d.P.jobs.find((j) => j.job.name === 'Lay the table').job.id, d.block(d.P, 'Pigs in blankets', 'Wrap in bacon').step.id, d.block(d.P, 'Bread sauce', 'Leave to infuse').step.id];
    for (const id of ids.slice(0, n)) untick(d.plan, d.P, id, 'notStarted');
    return columnHTML(d.plan, d.at('13:20'));
  };
  const count = (html, re) => (html.match(re) || []).length;
  for (const [n, cards, bands] of [[0, 0, 0], [1, 1, 0], [2, 0, 2], [3, 0, 2]]) {
    const html = said(n);
    assert.deepEqual([count(html, /class="latecard/g), count(html, /class="ckband/g)], [cards, bands], `${n} late`);
    assert.equal(/and 2 more late/.test(html), n === 3);
  }
  // What's not confirmed has one line here and no button: the jobs, and the button for them all, are in the list.
  for (const n of [0, 1]) {
    assert.match(text(said(n, false)), /\? \d+ jobs to confirm In the oven /);
    assert.doesNotMatch(said(n, false), /data-act="confirmall"/);
  }
  assert.doesNotMatch(said(0), /jobs? to confirm/);
});

test('a job at stake is the first card, and says what’s at stake', () => {
  const { plan, P } = fresh('13:20'), first = columnHTML(plan, P).match(/<li class="ckcard.*?<\/li>/s)[0];
  assert.match(first, /class="ckcard stake"/);
  assert.match(text(first), /10:25 Turkey: roast .*If this hasn’t started, the main will be 2 hours 50 mins late\. Not started Going ✓ Finished$/);
  // Its stops have their words, and the one it's assumed to be at is chosen, dotted.
  assert.match(first, /<span class="stops worded" role="group" aria-label="Turkey: roast">/);
  assert.match(first, /data-to="started" aria-pressed="true" aria-label="Going: not confirmed, assumed started"><i class="mark m-started on imp"/);
});

test('at the foot: the next course, and nothing once they’re all served', () => {
  const { plan, at } = realDay();
  assert.match(text(columnHTML(plan, at('14:30'))), /Main on the table 14:30$/);
  assert.match(text(columnHTML(plan, at('14:31'))), /Pudding on the table 16:30$/);
  assert.equal(nextCourse(plan, 1000), null);
});

test('everything under the pages row is in one box, the one that scrolls in two columns: the top line and the pages are outside it', () => {
  const { doc, plan, P } = fresh('13:20'), halves = (html) => html.split('<div class="ckscroll" id="ckScroll">');
  const [head, under] = halves(columnHTML(plan, P));
  assert.ok(under.trimEnd().endsWith('</div>'));
  for (const stays of ['class="cktop', 'class="ckcontrols', 'data-act="cookkey"']) assert.ok(head.includes(stays) && !under.includes(stays), stays);
  for (const scrolls of ['class="ckslot', 'class="ckcard', 'data-act="anytime"', 'class="ckserve']) assert.ok(under.includes(scrolls) && !head.includes(scrolls), scrolls);
  // What the column says of another day scrolls with the rest.
  const [, off] = halves(columnHTML(plan, compute(doc, plan, OFF_DAY), { shown: OFF_DAY.minutes }));
  assert.match(off, /class="[^"]*notday/);
  // The any-time panel scrolls inside itself, and has no such box.
  assert.doesNotMatch(columnHTML(plan, P, { any: true }), /ckscroll/);
});

test('on another day: the plan’s date, a way to rehearse, and every stop off', () => {
  const { doc, plan } = realDay(), P = compute(doc, plan, OFF_DAY), column = columnHTML(plan, P, { shown: OFF_DAY.minutes });
  assert.match(text(column), /Not today\. This plan is for 25 Dec\. Rehearse it/);
  assert.doesNotMatch(column, /data-act="today"/);
  // With no date the banner offers the rehearsal, then "It's today": the main action there, on the right.
  plan.date = '';
  const undated = columnHTML(plan, compute(doc, plan, OFF_DAY), { shown: OFF_DAY.minutes });
  assert.match(undated, /<div class="notday"><p>This plan has no date yet\.<\/p><div class="notdayacts"><button type="button" class="btn secondary" data-act="realtime">Rehearse it<\/button><button type="button" class="btn primary" data-act="today">This is happening today<\/button><\/div><\/div>/);
  plan.date = '2026-12-25';
  const stops = (column + cookDayHTML(plan, P).rows).match(/<button[^>]*class="stop[^>]*>/g);
  assert.ok(stops.length > 60 && stops.every((b) => b.includes(' disabled')));
  assert.doesNotMatch(cookDayHTML(plan, P).rows, /class="ckgroup|toconfirm/);
});

test('the fold’s rows and the last line add up', () => {
  const { plan, P } = fresh('13:20');
  const left = cookRows(plan, P).rows.filter((r) => r.state !== 'done' && r.due < 870).length;
  assert.equal(text(cookDayHTML(plan, P).last), `${left} to go before the main goes out`);
  assert.equal(text(cookDayHTML(plan, P, { undo: '<b>Ticked</b>' }).last), 'Ticked');
});

test('held cards: none comes or goes, and a ticked one shows the stop it’s at now and nothing at stake', () => {
  const d = fresh('13:20'), held = cookCards(d.plan, d.P).map((c) => ({ ...c, tall: 100 })), ids = (html) => [...html.matchAll(/<li class="ck(?:card|q)[^"]*" data-id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(held.length, MOST_CARDS);
  assert.ok(held[0].stake);
  // The last card is another food's: ticking it settles nothing of the first's.
  const other = held.length - 1;
  untick(d.plan, d.P, held[0].id, 'notStarted');
  tick(d.plan, d.P, held[other].id);
  const P = d.at('13:20'), let_go = columnHTML(d.plan, P), holding = columnHTML(d.plan, P, { held: { cards: held } });
  assert.deepEqual(ids(holding), held.map((c) => c.key));
  assert.ok(!ids(let_go).includes(held[0].key) && !ids(let_go).includes(held[other].key));
  const cards = holding.split(/<li class="ck(?:card|q)/).slice(1), first = cards[0], second = cards[other];
  assert.ok(!first.startsWith(' stake') && !first.includes('If this hasn’t started'));
  assert.match(first, /data-to="notStarted" aria-pressed="true"><i class="mark m-notStarted on"/);
  assert.match(second, /data-to="(started|done)" aria-pressed="true"(?: aria-label="\w+")?><i class="mark m-\1 on"/);
  assert.equal(holding.match(/style="height:100px"/g).length, MOST_CARDS);
});

/* ---------- Next: the full card, the queue, and the kitchen jobs under it ---------- */

const cardsOf = (html) => [...html.matchAll(/<li class="(ckcard|ckq)[^"]*" data-id="([^"]+)" data-at="(\d+)"[^>]*>(.*?)<\/li>/gs)].map((m) => ({ kind: m[1], key: m[2], at: +m[3], html: m[4], text: text(m[4]) }));
const KITCHEN = /^(heat|off|wash|setup|grill|change):/;

test('Next is one full card, then a queue of four at most: the time over the name, and the stops as shapes', () => {
  const { plan, P } = settled('13:20'), cards = cardsOf(columnHTML(plan, P));
  assert.deepEqual(cards.map((c) => c.kind), ['ckcard', 'ckq', 'ckq', 'ckq', 'ckq']);
  assert.equal(cards.length, MOST_CARDS);
  const [full, ...queue] = cards;
  assert.equal(full.text, '13:25 Take the turkey out of the oven Double oven, lower shelf · 160°C · large roasting tin Not started Going ✓ Finished');
  assert.match(full.html, /<span class="stops worded"/);
  assert.deepEqual(queue.map((c) => c.text), ['13:25 Turkey: rest under foil ✓', '13:30 Sprouts: trim and halve ✓', '13:35 Chestnuts: roast ✓', '13:35 Roast potatoes: baste and turn ✓']);
  for (const c of queue) {
    assert.match(c.html, /^<div><time class="time">\d\d:\d\d<\/time><h3>[^<]+<\/h3><\/div><span class="stops(?: two)?" role="group"/, 'expected the time, the name, and stops with no words');
    assert.doesNotMatch(c.html, /class="d\b|worded/);
  }
  assert.ok(cards.every((c, i) => !i || cards[i - 1].at <= c.at), 'in time order');
});

test('the card for a job the meal depends on is still first, and the queue comes after it', () => {
  const { plan, P } = fresh('13:20'), cards = cardsOf(columnHTML(plan, P));
  assert.deepEqual(cards.map((c) => c.kind), ['ckcard', 'ckq', 'ckq', 'ckq', 'ckq']);
  assert.match(cards[0].text, /^10:25 Turkey: roast \? If this hasn’t started, the main will be 2 hours 50 mins late\./);
  assert.deepEqual(cards.slice(1).map((c) => c.text), ['13:25 Take the turkey out of the oven ✓', '13:25 Turkey: rest under foil ✓', '13:30 Sprouts: trim and halve ✓', '13:35 Chestnuts: roast ✓']);
});

test('cards go to food jobs: while one is coming a kitchen job has no card, and the line under the queue counts them', () => {
  const { plan, P } = settled('13:20'), { cards, kitchen } = cookNext(plan, P);
  assert.ok(cards.every((c) => !KITCHEN.test(c.id)), 'no card is the oven or the washing up');
  assert.ok(kitchen.length > 3 && kitchen.every((k) => KITCHEN.test(k.id)));
  // The line counts those due by the time of the last card: the tin to wash and the oven to turn up, and nothing later.
  const upto = cards.at(-1).at, due = kitchen.filter((k) => k.at <= upto);
  assert.deepEqual(due.map((k) => k.id.split(':')[0]), ['wash', 'heat']);
  const column = columnHTML(plan, P);
  assert.match(text(column), /Roast potatoes: baste and turn ✓ 2 oven and wash-up jobs, next at 13:20 › Any time: 1 job ›/);
  assert.match(column, /<button type="button" class="row-btn ckmore" data-act="kitchensheet" data-jobs="[^"]+" data-upto="815">/);
  // A kitchen job keeps its row in the list.
  const rows = list(plan, P);
  assert.ok(kitchen.every((k) => rows.some((r) => r.id === k.id)));
});

test('the oven and wash-up line’s sheet has each of its jobs as a row with its stops', () => {
  const d = settled('13:20'), { cards, kitchen } = cookNext(d.plan, d.P), ids = kitchen.filter((k) => k.at <= cards.at(-1).at).map((k) => k.id);
  const sheet = kitchenSheetHTML(d.P, planRows(d.plan, d.P), ids);
  assert.match(sheet, /^<div class="shead"><h3 id="modalTitle">Oven and wash-up<\/h3>/);
  assert.equal(sheet.split('<div class="srow ').length - 1, 2);
  assert.match(text(sheet), /13:20 Wash the small roasting tin Needed for Pigs in blankets at 14:00/);
  const heat = hm(kitchen.find((k) => k.id === ids[1]).at);
  assert.match(text(sheet), new RegExp(`${heat} Double oven: turn up to 200°C Chestnuts go in at 13:35`));
  for (const id of ids) assert.match(sheet, new RegExp(`data-act="stop" data-id="${id}" data-to="done"`));
  // One finished, the line says "1 job", and the sheet still has the row, at its new stop, for as long as it's open.
  setStop(d.plan, d.P, ids[0], 'done');
  const P = d.at('13:20');
  assert.match(text(columnHTML(d.plan, P)), new RegExp(`1 oven and wash-up job, at ${heat} ›`));
  assert.match(kitchenSheetHTML(P, planRows(d.plan, P), ids), new RegExp(`data-id="${ids[0]}" data-to="done" aria-pressed="true"`));
  assert.equal(kitchenSheetHTML(P, planRows(d.plan, P), ['nothing']), null);
});

test('with no food job coming, kitchen jobs take the cards and there is no line', () => {
  const d = settled('13:20');
  // Everything a cook does to the food is finished: what's left is the ovens, and the washing up.
  let P = d.P;
  for (let n = 0; n < 3; n++) for (const id of [...P.blocks.map((b) => b.step.id), ...P.reminders.map((r) => r.id), ...P.jobs.filter((j) => !j.any).map((j) => j.job.id)]) { setStop(d.plan, P, id, 'done'); P = d.at('13:20'); }
  const { cards, kitchen } = cookNext(d.plan, P);
  assert.ok(cards.length > 1 && cards.every((c) => KITCHEN.test(c.id)), JSON.stringify(cards.map((c) => c.id)));
  assert.deepEqual(kitchen, []);
  assert.doesNotMatch(columnHTML(d.plan, P), /ckmore/);
});

test('held: the queue keeps its cards, and the line counts those of its jobs that are still to do, or leaves a gap', () => {
  const d = settled('13:20'), { cards, kitchen } = cookNext(d.plan, d.P), jobs = kitchen.filter((k) => k.at <= cards.at(-1).at);
  const held = { cards: cards.map((c) => ({ ...c, tall: 80 })), kitchen: { jobs, tall: 44 } };
  assert.match(columnHTML(d.plan, d.P, { held }), /class="row-btn ckmore" data-act="kitchensheet"[^>]* style="height:44px"><span>2 oven and wash-up jobs, next at <time class="time">13:20<\/time>/);
  setStop(d.plan, d.P, jobs[0].id, 'done');
  assert.match(text(columnHTML(d.plan, d.at('13:20'), { held })), new RegExp(`1 oven and wash-up job, at ${hm(jobs[1].at)}`));
  setStop(d.plan, d.at('13:20'), jobs[1].id, 'done');
  const holding = columnHTML(d.plan, d.at('13:20'), { held });
  assert.match(holding, /<div class="ckgap ckmore" aria-hidden="true" style="height:44px"><\/div>/);
  assert.deepEqual(cardsOf(holding).map((c) => c.key), cards.map((c) => c.key));
  // Where there was no line, none comes while the cards are held.
  assert.doesNotMatch(columnHTML(d.plan, d.at('13:20'), { held: { ...held, kitchen: null } }), /ckmore/);
});

/* ---------- Any time ---------- */

test('"Any time" counts every job with no time that isn’t finished, and every step that could start now', () => {
  const d = settled('11:00'), names = () => cookAny(d.plan, d.at('11:00')).map((a) => a.name), says = () => text(columnHTML(d.plan, d.at('11:00')));
  assert.deepEqual(names(), ['Empty the dishwasher', 'Pigs in blankets: wrap in bacon']);
  assert.match(says(), /Any time: 2 jobs › Main on the table 14:30$/);
  assert.match(columnHTML(d.plan, d.P), /<button type="button" class="btn secondary ckanybtn" data-act="anytime" aria-expanded="false">/);
  // Going, a job with no time still counts. A hands-on step counts only while there's a cook free for it.
  setStop(d.plan, d.at('11:00'), 't4', 'started');
  assert.deepEqual(names(), ['Empty the dishwasher']);
  assert.match(says(), /Any time: 1 job ›/);
  // Finished, the job doesn't count, and the cook is free again.
  setStop(d.plan, d.at('11:00'), 't4', 'done');
  assert.deepEqual(names(), ['Pigs in blankets: wrap in bacon']);
  // A step that's started is no longer one that could start. With nothing to count there's no button.
  setStop(d.plan, d.at('11:00'), cookAny(d.plan, d.at('11:00'))[0].id, 'started');
  assert.deepEqual(names(), []);
  assert.doesNotMatch(columnHTML(d.plan, d.at('11:00')), /ckanybtn|Any time/);
});

test('a step with a card is not counted again under "Any time"', () => {
  const d = settled('11:00'), P = d.at('11:00'), wrap = cookAny(d.plan, P).find((a) => a.from != null);
  assert.ok(cookAny(d.plan, P, [{ id: 'nothing' }]).some((a) => a.id === wrap.id));
  assert.ok(!cookAny(d.plan, P, [{ id: wrap.id }]).some((a) => a.id === wrap.id));
});

test('the any-time panel: its head, its sentence, each job a card with its detail and worded stops, and the serving block', () => {
  const d = settled('11:00'), P = d.P, panel = columnHTML(d.plan, P, { any: true });
  assert.match(text(panel), /^Exit cook mode 11 : 00 Cook Plan Food Kitchen Key Can be done any time Close Jobs with no fixed time, and steps that can start early\. Empty the dishwasher 10 mins · any time Not started Going ✓ Finished Pigs in blankets: wrap in bacon 30 mins · can start any time from 09:00 · needed by 13:30 Not started Going ✓ Finished Main on the table 14:30$/);
  assert.doesNotMatch(panel, /class="cknext|class="ckslot|ckanybtn|ckmore/, 'it stands in for the slot, Next and the button');
  assert.match(panel, /<button type="button" class="btn secondary" data-act="anytime" aria-expanded="true">Close<\/button>/);
  assert.equal(panel.split('<li class="anycard').length - 1, 2);
  assert.equal(panel.split('class="stops worded"').length - 1, 2);
  // A job's name opens its sheet, a step's its own.
  assert.match(panel, /<button type="button" class="row-btn anyopen" data-act="row" data-id="t4">Empty the dishwasher<\/button>/);
  assert.match(panel, /<button type="button" class="row-btn anyopen" data-act="bar" data-k="[^"]+">Pigs in blankets: wrap in bacon<\/button>/);
  // Held, a job that's been finished stays in the list, at its height, with the stop it's at now.
  const held = { any: cookAny(d.plan, P).map((a) => ({ ...a, tall: 120 })) };
  setStop(d.plan, P, 't4', 'done');
  const holding = columnHTML(d.plan, d.at('11:00'), { any: true, held });
  assert.equal(holding.split('<li class="anycard').length - 1, 2);
  assert.match(holding, /<li class="anycard" data-id="t4" style="height:120px">/);
  assert.match(holding, /data-id="t4" data-to="done" aria-pressed="true"/);
  assert.equal(columnHTML(d.plan, d.at('11:00'), { any: true }).split('<li class="anycard').length - 1, 1);
});

test('the top of the column: the face, "Exit cook mode" and the clock, then the pages with Cook chosen, and Key', () => {
  const { plan, P } = fresh('13:20'), column = columnHTML(plan, P);
  // Straight after the face, the way out: a secondary button that is a link to Plan.
  assert.match(column, /^<div class="cktop"><span class="cklogo"><svg class="bot"[\s\S]*?<\/svg><\/span><a class="btn secondary ckexit" href="#plan">Exit cook mode<\/a><span class="cc">/);
  assert.equal(column.match(/ckexit/g).length, 1);
  assert.doesNotMatch(column, /ckwm|Mise en/);
  assert.match(column, /<nav class="toggle ckpages" aria-label="Views"><a href="#cook" aria-current="page">Cook<\/a><a href="#plan">Plan<\/a><a href="#food">Food<\/a><a href="#kitchen">Kitchen<\/a><\/nav><button type="button" class="btn secondary" data-act="cookkey">Key<\/button>/);
  // In a rehearsal the line holds its tag too, so the button says "Exit", and is still named in full.
  assert.match(columnHTML({ ...plan, rehearsalTime: 800 }, P), /<\/svg><\/span><a class="btn secondary ckexit" href="#plan">Exit cook mode<\/a><span class="rehearsal">Rehearsal<\/span><span class="cc">/);
  // On another day, and with no date, it is there as on the day.
  const off = christmas(), other = planOf(off, 'calm');
  other.rehearsalTime = null;
  assert.match(columnHTML(other, compute(off, other, OFF_DAY)), /<\/span><a class="btn secondary ckexit" href="#plan">Exit cook mode<\/a><span class="cc">/);
});

test('in cook mode a step’s sheet changes nothing but its stops, which are under its title with their words', () => {
  const d = fresh('13:20'), roast = d.block(d.P, 'Turkey', null, 'oven'), row = (P) => planRows(d.plan, P).find((r) => r.key === roast.key);
  const plan = stepSheetHTML(d.P, roast.key), cook = stepSheetHTML(d.P, roast.key, { cook: true, row: row(d.P) });
  assert.match(plan, /data-act="pin"/);
  assert.equal(plan.match(/data-act="nudge"/g).length, 4);
  assert.doesNotMatch(cook, /data-act="(pin|nudge)"|<a /);
  assert.match(text(cook), /^Close Turkey: roast Double oven, lower shelf, 160°C fan, 180 mins, in the large roasting tin 10:25 – 13:25 Not started Going ✓ Finished Ready at 13:25 Oven /);
  assert.match(cook, /<span class="stops worded" role="group" aria-label="Turkey: roast">.*?data-to="started" aria-pressed="true" aria-label="Going: not confirmed, assumed started"/);
  // Its buttons are Close, the three stops, and the ready time of an oven step that's going, which sets its finish time.
  assert.deepEqual([...cook.matchAll(/data-act="(\w+)"/g)].map((m) => m[1]), ['close', 'stop', 'stop', 'stop', 'finish']);
  tick(d.plan, d.P, roast.step.id, { yes: true });
  // Once someone has said when it started, the time is there too, as the way to change it.
  const P = d.at('13:20'), sure = stepSheetHTML(P, roast.key, { cook: true, row: row(P) });
  assert.match(sure, /data-to="started" aria-pressed="true"><i class="mark m-started on"/);
  assert.match(sure, /<p class="saidat">Started <button type="button" class="quiet whenlink" data-act="when" data-id="[^"]+" aria-label="Started 10:25\. Did it start earlier\?">10:25<\/button> · ready at <button type="button" class="quiet whenlink" data-act="finish" data-id="[^"]+" aria-label="Ready at 13:25\. Set finish time">13:25<\/button><\/p>/);
  for (const b of d.P.blocks) assert.doesNotMatch(stepSheetHTML(d.P, b.key, { cook: true }), /data-act="(pin|nudge)"|<a /);
});

test('the Key has its title, the theme and Close first, and the version last', () => {
  const key = cookKeyHTML('dark');
  assert.match(key, /^<div class="keytop"><h3[^>]*>Key<\/h3>\s*<fieldset.*?<\/fieldset><button[^>]*data-act="close"/s);
  assert.match(key, /id="key-dark" value="dark" checked/);
  assert.match(key, /<p class="version">[^<]+<\/p>$/);
});

// The day with n late jobs and everything else confirmed, and the slot held as it stands.
const lateDay = (n, confirmed = true) => {
  const d = fresh('13:20');
  if (confirmed) { confirmAll(d.plan, d.P); delete d.plan.undoAll; }
  const ids = [d.P.jobs.find((j) => j.job.name === 'Lay the table').job.id, d.block(d.P, 'Pigs in blankets', 'Wrap in bacon').step.id, d.block(d.P, 'Bread sauce', 'Leave to infuse').step.id].slice(0, n);
  for (const id of ids) untick(d.plan, d.P, id, 'notStarted');
  const P = d.at('13:20'), slot = cookSlot(d.plan, P).blocks.map((b) => ({ ...b, tall: 60 }));
  const blocks = (opts) => (columnHTML(d.plan, d.at('13:20'), opts).match(/<div class="ckslot">(.*?)<\/div>\s*<section/s)?.[1] ?? '').split(/(?=<div data-id=)/).filter(Boolean)
    .map((h) => ({ html: h, key: h.match(/data-id="([^"]+)"/)[1], cls: h.match(/class="([^"]+)"/)[1], tick: h.match(/data-to="(\w+)" aria-pressed="true"/)?.[1], words: /class="stops worded/.test(h), tall: /^<div data-id="[^"]+" style="height:60px"/.test(h), text: text(h) }));
  return { ...d, P, ids, slot, blocks, held: () => blocks({ held: { slot } }) };
};

test('a held late card stays where it is, the same shape and height, with the stop it’s at now', () => {
  const d = lateDay(1), [id] = d.ids;
  assert.deepEqual(d.blocks().map((b) => [b.key, b.cls, b.tick, b.words]), [['late ' + id, 'latecard lateband', 'notStarted', true]]);
  tick(d.plan, d.P, id);
  assert.deepEqual(d.blocks(), [], 'let go, it leaves');
  const [card, ...rest] = d.held();
  assert.deepEqual([card.key, card.cls, card.tall, rest.length], ['late ' + id, 'latecard lateband', true, 0]);
  assert.deepEqual([card.tick, card.words], ['started', true]);
  assert.match(card.text, /Late Lay the table Should have started 13:10/);
});

test('held late bands keep their places and stay bands, whichever is ticked', () => {
  for (const n of [0, 1]) {
    const d = lateDay(2), keys = d.blocks().map((b) => b.key);
    assert.deepEqual(keys.toSorted(), d.ids.map((id) => 'late ' + id).toSorted());
    assert.deepEqual(d.blocks().map((b) => [b.cls, b.words]), [['ckband lateband', false], ['ckband lateband', false]], 'a band has its stops’ shapes only');
    tick(d.plan, d.P, keys[n].slice(5));
    assert.deepEqual(d.blocks().map((b) => [b.key, b.cls]), [[keys[1 - n], 'latecard lateband']], 'let go, the other has the card');
    const held = d.held();
    assert.deepEqual(held.map((b) => [b.key, b.cls, b.tall]), keys.map((k) => [k, 'ckband lateband', true]));
    assert.notEqual(held[n].tick, 'notStarted');
    assert.equal(held[1 - n].tick, 'notStarted');
  }
});

test('held with a third late job: the second band still counts the ones it stands for', () => {
  // With the third late the meal is broken too: the box is at the top, live, and never a fixed height.
  const d = lateDay(3), [box, first, more] = d.blocks(), shown = first.key.slice(5), rest = d.ids.filter((id) => id !== shown);
  assert.deepEqual([box.key, first.cls, more.key, more.text], ['broken', 'ckband lateband', 'more', '? and 2 more late']);
  tick(d.plan, d.P, shown);
  let held = d.held();
  assert.deepEqual(held.map((b) => [b.key, b.tall]), [['broken', false], [first.key, true], ['more', true]]);
  assert.notEqual(held[1].tick, 'notStarted');
  assert.match(held[2].text, /and 2 more late/);
  tick(d.plan, d.at('13:20'), rest[0]);
  assert.match(d.held().at(-1).text, /and 1 more late/);
  tick(d.plan, d.at('13:20'), rest[1]);
  const gap = d.held().at(-1);
  assert.deepEqual([gap.key, gap.cls, gap.tall, gap.text], ['more', 'ckgap', true, ''], 'nothing left to count: a gap its height');
});

test('a held slot: what goes leaves a gap, and what’s new comes in without moving what was ticked', () => {
  // The not-confirmed band goes: the cards under it stay where they are.
  const a = lateDay(1, false);
  assert.deepEqual(a.blocks().map((b) => b.key), ['late ' + a.ids[0], 'unconfirmed']);
  confirmAll(a.plan, a.at('13:20'));
  assert.deepEqual(a.held().map((b) => [b.key, b.cls, b.tall]), [['late ' + a.ids[0], 'latecard lateband', true], ['unconfirmed', 'ckgap', true]]);

  // A job that turns late while one is held has a band under it, and the band at the foot stays the last.
  const b = lateDay(1, false);
  untick(b.plan, b.at('13:20'), b.block(b.P, 'Pigs in blankets', 'Wrap in bacon').step.id, 'notStarted');
  assert.deepEqual(b.blocks().map((x) => x.cls), ['ckband lateband', 'ckband lateband', 'band']);
  assert.deepEqual(b.held().map((x) => x.cls), ['latecard lateband', 'ckband lateband', 'band']);

  // Nothing held in the slot: a late job comes in as it would anyway.
  const c = lateDay(0);
  assert.deepEqual(c.slot, []);
  untick(c.plan, c.at('13:20'), c.P.jobs.find((j) => j.job.name === 'Lay the table').job.id, 'notStarted');
  assert.deepEqual(c.held().map((x) => x.cls), ['latecard lateband']);

  // The broken box comes in at the top at once, at its own height.
  const w = wrong(), late = cookSlot(w.plan, w.P).blocks;
  assert.equal(late[0].key, 'broken');
  const top = columnHTML(w.plan, w.P, { held: { slot: late.slice(1).map((x) => ({ ...x, tall: 60 })) } }).match(/<div class="ckslot">(<div[^>]*>)/)[1];
  assert.equal(top, '<div data-id="broken" class="fixbox">');
});

/* ---------- the "To confirm" group ---------- */

const groupHead = (plan, P, opts) => cookDayHTML(plan, P, opts).rows.match(/<div id="ckGroup"[^>]*>.*?<\/div>/s)?.[0];

test('the "To confirm" group: every job that’s not confirmed, at the top in time order, each with a dotted stop', () => {
  const { plan, P } = fresh('13:20'), rows = list(plan, P), [group, rest] = parts(rows);
  const open = [...P.blocks.filter((b) => b.unconfirmed).map((b) => b.step.id), ...P.jobs.filter((j) => j.unconfirmed).map((j) => j.job.id), ...[...P.extras, ...P.reminders].filter((x) => x.unconfirmed).map((x) => x.id)];
  assert.ok(open.length > 10);
  assert.deepEqual(group.map((r) => r.id).toSorted(), open.toSorted());
  assert.ok(inOrder(rows) && rest.length > 10);
  assert.ok(group.every((r) => r.dotted) && rest.every((r) => !r.dotted));
  assert.ok(group.some((r) => r.chosen === 'done') && group.some((r) => r.chosen === 'started'));
  // An ordinary row: no "?" badge, and no "Not confirmed" in its words. The header and the dotted stop say it.
  for (const r of group) assert.doesNotMatch(r.html, /class="badge|Not confirmed/, r.text);
  const html = cookDayHTML(plan, P).rows;
  // All in one box, with the day's lines last in it: they take their height from it.
  assert.match(html, /^<div id="ckAll" class="ckall"><div id="ckGroup" class="ckgroup">.*?<\/div><ol id="ckToConfirm" class="cklist toconfirm">.*?<\/ol><ol id="ckRows" class="cklist">.*<\/ol><div class="vlines">.*?<\/div><\/div>$/s);
  assert.equal(text(groupHead(plan, P)), `? ${open.length} jobs to confirm since ${hm(group[0].due)} Yes, all ${open.length} went to plan`);
  assert.match(groupHead(plan, P), /<button type="button" class="btn secondary" data-act="confirmall">/);
});

test('a reminder that’s not confirmed has a row in the group, with two stops and its dot at its time; confirmed, it folds; said "Not started", it stays', () => {
  const d = fresh('13:20'), { plan, P } = d, reminders = P.reminders.filter((r) => r.unconfirmed), rows = list(plan, P, { start: 11 * 60 });
  assert.deepEqual(reminders.map((r) => `${hm(r.at)} ${r.text}`), ['11:25 Turkey: baste', '12:25 Turkey: baste']);
  for (const r of reminders) {
    const row = rows.find((x) => x.id === r.id);
    assert.ok(row.grouped && row.dotted && row.chosen === 'done', row.text);
    assert.deepEqual([...row.html.matchAll(/data-to="(\w+)"/g)].map((m) => m[1]), ['notStarted', 'done']);
    assert.match(row.html, /<span class="dtrack[^"]*"><i class="mk-ck" style="left:[-\d.]+%"><\/i><\/span>/);
    assert.equal(row.text, `✓ ${hm(r.at)} Turkey: baste Double oven, lower shelf`);
  }
  // Confirmed, it is finished, and folds with the rest. Said "Not started", it is a row still to do, out of the group.
  tick(plan, P, reminders[0].id, { yes: true });
  untick(plan, P, reminders[1].id, 'notStarted');
  const after = cookRows(plan, d.at('13:20'));
  assert.ok(after.folded.some((r) => r.tick === reminders[0].id) && !after.rows.some((r) => r.tick === reminders[0].id));
  const todo = after.rows.find((r) => r.tick === reminders[1].id);
  assert.ok(todo && todo.state === 'notStarted' && todo.late && !todo.grouped && !after.folded.includes(todo));
  assert.equal(list(plan, d.at('13:20')).find((r) => r.id === todo.tick).text, '✓ 12:25 ? Turkey: baste Should have been finished at 12:25');
  // While the tap can be undone, it keeps its row where it was.
  const held = cookRows(plan, d.at('13:20'), { hold: new Map(cookRows(fresh('13:20').plan, P).rows.map((r) => [r.tick, r])) }).rows;
  for (const r of reminders) assert.ok(held.some((x) => x.tick === r.id && x.grouped));
});

test('every reminder has a row: one still ahead is at its time, with two stops and its mark', () => {
  const d = fresh('13:20'), { plan, P } = d, { rows, folded } = cookRows(plan, P);
  assert.equal(P.reminders.length, 7);
  assert.deepEqual([...rows, ...folded].filter((r) => r.kind === 'reminder').map((r) => r.tick).sort(), P.reminders.map((r) => r.id).sort());
  const ahead = P.reminders.filter((r) => r.at > P.now), drawn = list(plan, P, { start: 13 * 60 + 30 });
  assert.deepEqual(ahead.map((r) => `${hm(r.at)} ${r.text}`), ['13:35 Roast potatoes: baste and turn', '13:55 Roast potatoes: baste and turn', '14:17 Sprouts: shake', '15:10 Christmas pudding: top up the water', '15:50 Christmas pudding: top up the water']);
  for (const r of ahead) {
    const at = drawn.findIndex((x) => x.id === r.id), row = drawn[at];
    assert.ok(!row.grouped && !row.dotted && row.chosen === 'notStarted', row.text);
    assert.equal(row.due, r.at);
    assert.deepEqual([...row.html.matchAll(/data-to="(\w+)"/g)].map((m) => m[1]), ['notStarted', 'done']);
    // Among the others at its time: none before it is later, and none after it earlier.
    assert.ok(drawn.slice(0, at).every((x) => x.grouped || x.due <= r.at) && drawn.slice(at + 1).every((x) => x.due >= r.at), row.text);
    // Its mark, at its time: the window here runs from 13:30 to 15:50, and the last of them is whole at its end.
    const mark = row.html.match(/<span class="dtrack[^"]*"><i class="mk-ck" style="left:([-\d.]+)%"><\/i><\/span>/);
    assert.ok(near(+mark[1], Math.min(100 - 6 / 480 * 100, share(r.at, 13 * 60 + 30))), row.text);
  }
  assert.equal(drawn.find((r) => r.id === ahead[0].id).text, '✓ 13:35 Roast potatoes: baste and turn Single oven, upper shelf');
  assert.equal(drawn.find((r) => r.id === ahead[3].id).text, '✓ 15:10 Christmas pudding: top up the water Standalone hob');
  // At one minute the rows are in name order.
  const same = drawn.filter((r) => !r.grouped && r.due === ahead[1].at).map((r) => r.text.replace(/^✓ [\d:]+ (\? )?/, ''));
  assert.ok(same.length > 1 && same.some((x) => x.startsWith('Roast potatoes: baste and turn')), same.join());
  assert.deepEqual(same, [...same].sort((a, b) => a.localeCompare(b)));
});

test('a reminder whose step is over folds with it, and one whose step is only assumed over stays to be confirmed', () => {
  const d = settled('15:00'), { plan, P } = d, { rows, folded } = cookRows(plan, P);
  const of = (name) => P.reminders.filter((r) => r.text === name);
  // The turkey is out and confirmed: both its reminders are finished, and fold.
  for (const r of of('Turkey: baste')) assert.ok(folded.some((x) => x.tick === r.id && x.state === 'done') && !rows.some((x) => x.tick === r.id));
  // The pudding is still steaming: its reminders are rows still to do.
  for (const r of of('Christmas pudding: top up the water')) assert.ok(rows.some((x) => x.tick === r.id && x.state === 'notStarted') && !folded.some((x) => x.tick === r.id));
  // Nobody has said the turkey went in or came out: nothing of it is dropped, and each reminder is in the group.
  const open = fresh('15:00'), unsaid = cookRows(open.plan, open.P);
  for (const r of open.P.reminders.filter((x) => x.text === 'Turkey: baste')) assert.ok(unsaid.rows.some((x) => x.tick === r.id && x.grouped && x.unconfirmed) && !unsaid.folded.some((x) => x.tick === r.id));
});

test('in a rehearsal a reminder is a row still to do until the clock has passed it, then folds as any one-tap row does', () => {
  const doc = christmas(), plan = planOf(doc, 'calm'), at = (m) => { plan.rehearsalTime = m; return compute(doc, plan, OFF_DAY); };
  const shake = at(11 * 60).reminders.find((r) => r.text === 'Sprouts: shake'), heat = at(11 * 60).extras.find((x) => x.type === 'on');
  const where = (P, id) => { const { rows, folded } = cookRows(plan, P); return rows.some((r) => r.tick === id) ? (rows.find((r) => r.tick === id).grouped ? 'group' : 'row') : folded.some((r) => r.tick === id) ? 'folded' : 'none'; };
  // The same on either side of its time as an oven to turn on: a row until its minutes are up, never in a group.
  for (const x of [shake, heat]) {
    assert.deepEqual([x.at - 30, x.at, x.at + MOMENT_MINS - 1, x.at + MOMENT_MINS, x.at + 60].map((m) => where(at(m), x.id)), ['row', 'row', 'row', 'folded', 'folded'], x.id);
  }
  // Back before it, it is a row again.
  assert.equal(where(at(shake.at - 1), shake.id), 'row');
  assert.doesNotMatch(cookDayHTML(plan, at(shake.at + 60)).rows, /class="ckgroup|toconfirm/);
});

test('"to go" counts a reminder that isn’t finished and comes before the course, and none after it', () => {
  const { plan, P } = settled('13:20'), main = 14 * 60 + 30, last = (p) => text(cookDayHTML(plan, p).last);
  const before = P.reminders.filter((r) => r.state !== 'done' && r.at < main), after = P.reminders.filter((r) => r.at >= main);
  assert.deepEqual([before.length, after.length], [3, 2]);
  const steps = planRows(plan, P).filter((r) => r.tick && r.state !== 'done' && r.due < main).length;
  assert.equal(last(P), `${steps + 3} to go before the main goes out`);
  // One of them finished is one fewer; one after the course finished changes nothing.
  const d = settled('13:20');
  setStop(d.plan, d.P, before[0].id, 'done');
  assert.equal(text(cookDayHTML(d.plan, d.at('13:20')).last), `${steps + 2} to go before the main goes out`);
  setStop(d.plan, d.at('13:20'), after[0].id, 'done');
  assert.equal(text(cookDayHTML(d.plan, d.at('13:20')).last), `${steps + 2} to go before the main goes out`);
  // The count is the rows still to do before the course, as the list has them.
  const rows = cookRows(d.plan, d.at('13:20')).rows.filter((r) => r.state !== 'done' && r.due < main);
  assert.equal(rows.length, steps + 2);
  assert.equal(rows.filter((r) => r.kind === 'reminder').length, 2);
});

test('a fix that’s only proposed moves no reminder’s row: it keeps its place, and says its new time', () => {
  const { plan, P, fix } = wrong(), was = list(plan, P, { showing: true }), rows = list(fix.plan, fix.P, { before: { plan, P }, showing: true });
  const moved = P.reminders.filter((r) => fix.P.reminders.find((x) => x.id === r.id).at !== r.at);
  assert.ok(moved.length >= 2, 'the fix moves reminders with their steps');
  assert.deepEqual(rows.map((r) => r.id), was.map((r) => r.id));
  // "Was" is looked for in a row's words, as cook.was has it before a time: a step's row that moves says it.
  const WAS = new RegExp(` ${t('cook.was', { at: 0 }).split('00:00')[0]}\\d`);
  assert.ok(rows.some((x) => WAS.test(x.text)), 'expected a step that moves to say when it was');
  for (const r of moved) {
    const row = rows.find((x) => x.id === r.id), then = fix.P.reminders.find((x) => x.id === r.id).at;
    assert.equal(row.time, hm(then), row.text);
    assert.doesNotMatch(row.html, /ghost/, row.text);
    assert.doesNotMatch(row.text, WAS, row.text);
  }
  // Without the plan as it was, the same rows are in the order of the new times, which is another order.
  assert.notDeepEqual(list(fix.plan, fix.P, { showing: true }).map((r) => r.id), was.map((r) => r.id));
});

test('a job assumed finished stays in the group, unfolded, until it’s confirmed or answered', () => {
  const d = fresh('13:20'), parboil = d.block(d.P, 'Roast potatoes', 'Parboil').step.id;
  for (const time of ['13:20', '14:00', '18:00', '23:00']) {
    const P = d.at(time), { rows, folded } = cookRows(d.plan, P), row = rows.find((r) => r.tick === parboil);
    assert.ok(row && row.grouped && row.unconfirmed && row.state === 'done', time);
    assert.ok(!folded.some((r) => r.unconfirmed), time);
  }
  tick(d.plan, d.at('23:00'), parboil, { yes: true });
  const { rows, folded } = cookRows(d.plan, d.at('23:00'));
  assert.ok(!rows.some((r) => r.tick === parboil) && folded.some((r) => r.tick === parboil), 'confirmed, it folds with what’s finished');
});

test('the group’s header counts what’s left, says "1 job" for one, and goes with the last of them', () => {
  const d = fresh('13:20'), open = () => cookRows(d.plan, d.at('13:20')).rows.filter((r) => r.unconfirmed);
  const first = open()[0];
  tick(d.plan, d.at('13:20'), first.tick, { yes: true });
  const left = open();
  assert.match(text(groupHead(d.plan, d.at('13:20'))), new RegExp(`^\\? ${left.length} jobs to confirm since ${hm(Math.min(...left.map((r) => r.due)))} Yes, all ${left.length} went to plan$`));
  for (const r of left.slice(1)) tick(d.plan, d.at('13:20'), r.tick, { yes: true });
  assert.equal(open().length, 1);
  assert.equal(text(groupHead(d.plan, d.at('13:20'))), `? 1 job to confirm since ${hm(open()[0].due)} Yes, it went to plan`);
  confirmAll(d.plan, d.at('13:20'));
  assert.equal(groupHead(d.plan, d.at('13:20')), undefined);
  assert.doesNotMatch(cookDayHTML(d.plan, d.at('13:20')).rows, /toconfirm/);
});

test('while a tap can be undone the group holds still: the row stays, with its new stop, and the header keeps its place', () => {
  const d = fresh('13:20'), was = cookRows(d.plan, d.P).rows, hold = new Map(was.map((r) => [r.tick, r])), group = was.filter((r) => r.grouped);
  tick(d.plan, d.P, group[0].tick, { yes: true });
  const held = list(d.plan, d.at('13:20'), { hold });
  assert.deepEqual(held.map((r) => r.id), was.map((r) => r.tick));
  const row = held[0];
  // It keeps its place among the group's rows, no longer dotted and no longer tinted as one to confirm.
  assert.ok(!row.dotted && !row.grouped, row.html.slice(0, 200));
  assert.match(cookDayHTML(d.plan, d.at('13:20'), { hold }).rows, new RegExp(`<ol id="ckToConfirm" class="cklist toconfirm"><li class="ckrow[^"]*" data-id="${group[0].tick}"`));
  assert.match(text(groupHead(d.plan, d.at('13:20'), { hold })), new RegExp(`${group.length - 1} jobs to confirm since`));
  // All confirmed while held: every row stays, and the header is an empty line its own height.
  confirmAll(d.plan, d.at('13:20'));
  const all = cookDayHTML(d.plan, d.at('13:20'), { hold }).rows;
  assert.deepEqual(rowsOf(all).map((r) => r.id), was.map((r) => r.tick));
  assert.match(all, /<div id="ckGroup" class="ckgroup" aria-hidden="true"><\/div><ol id="ckToConfirm" class="cklist toconfirm">/);
  assert.ok(rowsOf(all).every((r) => !r.dotted));
});

test('a rehearsal has no group: nothing in it is not confirmed', () => {
  const d = realDay();
  d.plan.rehearsalTime = 800;
  const P = compute(d.doc, d.plan, OFF_DAY), html = cookDayHTML(d.plan, P).rows;
  assert.doesNotMatch(html, /ckgroup|toconfirm/);
  assert.doesNotMatch(columnHTML(d.plan, P), /jobs? to confirm/);
});

test('the row the "when" line is about is marked, and a time someone gave is a link to change it', () => {
  const d = fresh('13:20'), sprouts = d.block(d.P, 'Sprouts', 'Trim and halve').step.id;
  tick(d.plan, d.P, sprouts);
  const rows = list(d.plan, d.at('13:25'), { when: sprouts }), row = rows.find((r) => r.id === sprouts);
  assert.match(row.html, /^[^"]* s-when"/);
  assert.equal(rows.filter((r) => / s-when/.test(r.html.split('"')[0])).length, 1);
  assert.match(row.html, /<span class="d"><span class="keep">Started <button type="button" class="quiet whenlink" data-act="when" data-id="[^"]+" aria-label="Started 13:20\. Did it start earlier\?">13:20<\/button> <\/span><span class="cut">· finishes<\/span><span class="keep"> at 13:35<\/span><\/span>/);
  // The link isn't inside the button that opens the row's sheet.
  assert.doesNotMatch(row.html, /<button[^>]*ckopen[^>]*>(?:(?!<\/button>).)*whenlink/s);
});

/* ---------- the window, dragged sideways ---------- */

const SPAN = 140, share = (m, lo) => (m - lo) / SPAN * 100;
const near = (a, b) => Math.abs(a - b) < 0.002;
const mins = (hhmm) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3);
// What the axis shows: each time with where it is, the serving flags, and the "now" flag, as a span or as a button.
const axisOf = (head) => ({
  times: [...head.matchAll(/<time class="time" style="left:([-\d.]+)%"[^>]*>([\d:]+)<\/time>/g)].map((m) => [mins(m[2]), +m[1]]),
  serves: [...head.matchAll(/<span class="flag f-serve[^"]*" style="left:([-\d.]+)%">serve <time[^>]*>([\d:]+)/g)].map((m) => [mins(m[2]), +m[1]]),
  now: head.match(/<span class="flag f-now[^"]*" style="left:([-\d.]+)%">now<\/span>/)?.[1],
  away: head.match(/<button type="button" class="flag f-now away away-([lr])( low)?" data-act="backnow" aria-label="Return to now">now<\/button>/),
});
const linesOf = (rows, kind) => [...rows.matchAll(new RegExp(`<div class="vl ${kind}" style="left:([-\\d.]+)%">`, 'g'))].map((m) => +m[1]);
const barsOf = (rows) => new Map(rowsOf(rows).map((r) => [r.id, { left: r.html.match(/class="dbar" style="left:([-\d.]+)%/)?.[1], ghost: r.html.match(/class="dbar ghost" style="left:([-\d.]+)%/)?.[1], cut: r.html.match(/class="dtrack((?: cut-[lr])*)"/)[1].trim() }]));
const served = (plan) => plan.courses.map((c) => mins(c.servedAt));

test('the window opens at now, and moved, the axis, the flags, the lines and every bar are placed by where it starts', () => {
  const d = fresh('13:20'), now = 13 * 60 + 20, opens = cookDayHTML(d.plan, d.P, { showing: true });
  assert.equal(opens.lo, now - 20);
  assert.deepEqual(cookDayHTML(d.plan, d.P, { showing: true, start: null }).head, opens.head);
  const all = new Map(cookRows(d.plan, d.P, { showing: true }).rows.map((r) => [r.tick, r]));
  for (const by of [0, 10, 75, 90, -15, -120]) {
    const lo = opens.lo + by, day = cookDayHTML(d.plan, d.P, { showing: true, start: lo }), axis = axisOf(day.head), bars = barsOf(day.rows);
    assert.equal(day.lo, lo);
    // The half-hours in the window, each at its place; none outside it.
    assert.ok(axis.times.length >= 2, `${by}: ${axis.times}`);
    for (const [m, at] of axis.times) assert.ok(m % 30 === 0 && m > lo && m < lo + SPAN && near(at, share(m, lo)), `${by}: ${m} at ${at}`);
    // A serving time in the window has its flag and its line there; one outside has neither.
    const inside = served(d.plan).filter((m) => m >= lo && m <= lo + SPAN);
    assert.deepEqual(axis.serves.map(([m]) => m), inside);
    for (const [m, at] of axis.serves) assert.ok(near(at, share(m, lo)));
    assert.deepEqual(linesOf(day.rows, 'serve').map((x) => x.toFixed(2)), inside.map((m) => share(m, lo).toFixed(2)));
    // Now, while it is in the window: the flag as it always is, and its line.
    const seen = now >= lo && now <= lo + SPAN;
    assert.equal(axis.now != null, seen);
    assert.equal(linesOf(day.rows, 'now').length, seen ? 1 : 0);
    if (seen) assert.ok(near(+axis.now, share(now, lo)) && near(linesOf(day.rows, 'now')[0], share(now, lo)));
    // Every row has its bar or its mark where its time is, and one the window's edge cuts fades there.
    assert.equal(bars.size, all.size);
    for (const [id, bar] of bars) {
      const r = all.get(id);
      if (r.kind !== 'reminder') assert.ok(near(+bar.left, share(r.start, lo)), `${by}: ${r.name} at ${bar.left}`);
      assert.equal(bar.cut, [r.start < lo && r.end > lo ? 'cut-l' : '', r.end > lo + SPAN && r.start < lo + SPAN ? 'cut-r' : ''].filter(Boolean).join(' '), r.name);
    }
    // The list is the same rows in the same order, wherever the window is.
    assert.deepEqual(rowsOf(day.rows).map((r) => r.id), rowsOf(opens.rows).map((r) => r.id));
  }
  // A reminder's mark moves with the window, while its time is in both and at neither's edge.
  const marks = (day) => new Map(rowsOf(day.rows).filter((r) => all.get(r.id).kind === 'reminder').map((r) => [r.id, r.html.match(/class="mk-ck" style="left:([-\d.]+)%/)?.[1]]));
  const there = marks(opens), on = marks(cookDayHTML(d.plan, d.P, { showing: true, start: opens.lo + 10 }));
  const both = [...there].filter(([id, at]) => at != null && on.get(id) != null && all.get(id).due > opens.lo + 12);
  assert.ok(both.length >= 3);
  for (const [id, at] of both) assert.ok(near(+on.get(id), +at - 10 / SPAN * 100), id);
  // One whose time is out of the window has no mark.
  for (const [id, at] of there) assert.equal(at != null, all.get(id).due >= opens.lo && all.get(id).due <= opens.lo + SPAN, id);
});

test('the window goes no further than the day\'s first row and its last end or course, each with 20 minutes of margin', () => {
  const d = fresh('13:20'), opens = cookDayHTML(d.plan, d.P), all = cookRows(d.plan, d.P, { showing: true }).rows;
  const first = Math.min(...all.map((r) => r.start)), last = Math.max(...all.map((r) => r.end), ...served(d.plan));
  assert.deepEqual([opens.min, opens.max], [first - 20, last + 20 - SPAN]);
  assert.ok(opens.min < opens.lo && opens.lo < opens.max);
  // Asked for more, it stops at the end; the folded rows count though they aren't drawn.
  const early = cookDayHTML(d.plan, d.P, { start: -5000 }), late = cookDayHTML(d.plan, d.P, { start: 5000 });
  assert.deepEqual([early.lo, late.lo], [first - 20, last + 20 - SPAN]);
  assert.deepEqual([early.min, early.max, late.min, late.max], [opens.min, opens.max, opens.min, opens.max]);
  assert.ok(near(+barsOf(cookDayHTML(d.plan, d.P, { showing: true, start: -5000 }).rows).get(all.find((r) => r.start === first).tick).left, 20 / SPAN * 100));
  // Where it opens is always within reach: before the first row, and after the last.
  for (const time of ['06:00', '23:00']) {
    const P = d.at(time), day = cookDayHTML(d.plan, P), now = mins(time);
    assert.equal(day.lo, now - 20);
    assert.ok(day.min <= day.lo && day.lo <= day.max, time);
    assert.equal(cookDayHTML(d.plan, P, { start: day.lo }).head, day.head);
  }
});

test('now out of view: its flag at that edge of the axis, a button that says "Return to now"; in view it is no button', () => {
  const d = fresh('13:20'), now = 13 * 60 + 20, at = (start) => cookDayHTML(d.plan, d.P, { start });
  const later = at(now + 30), earlier = at(now - SPAN - 30), seen = at(now - 60);
  assert.deepEqual([later.lo, earlier.lo], [now + 30, now - SPAN - 30]);
  assert.equal(axisOf(later.head).away?.[1], 'l');
  assert.equal(axisOf(earlier.head).away?.[1], 'r');
  for (const day of [later, earlier]) {
    assert.equal(axisOf(day.head).now, undefined);
    assert.equal(day.head.match(/f-now/g).length, 1);
    assert.equal(linesOf(day.rows, 'now').length, 0);
  }
  assert.equal(axisOf(seen.head).away, null);
  assert.ok(near(+axisOf(seen.head).now, 60 / SPAN * 100));
  assert.doesNotMatch(seen.head, /backnow|<button/);
  // At the very edge of the window, now is still in view.
  assert.equal(axisOf(at(now).head).away, null);
  assert.equal(axisOf(at(now - SPAN).head).away, null);
  assert.equal(axisOf(at(now + 1).head).away[1], 'l');
  // The axis takes the focus, and keeps its place in the page whether or not the button is in it.
  for (const day of [later, seen]) assert.match(day.head, /<div class="ax" id="cookAxis" tabindex="0" role="group" aria-label="Timeline\. Use the left and right arrow keys to move it\.">/);
});

test('the flag goes under a serving flag that is in its way, and the axis has no time there', () => {
  const d = fresh('16:00'), [main] = served(d.plan), at = (start) => cookDayHTML(d.plan, d.P, { start });
  assert.ok(main < 16 * 60 - 20);
  // The main's flag is 45 minutes from the right-hand end, where the "now" flag is; then 60, which leaves it room.
  const close = at(main + 45 - SPAN), clear = at(main + 60 - SPAN);
  assert.deepEqual([axisOf(close.head).away?.slice(1), axisOf(clear.head).away?.slice(1)], [['r', ' low'], ['r', undefined]]);
  assert.deepEqual(axisOf(close.head).serves.map(([m]) => m), [main]);
  const half = (day) => axisOf(day.head).times.map(([m]) => m).includes(main + 30);
  assert.deepEqual([half(close), half(clear)], [false, true]);
});

// Every flag in the axis's top row and every one a row down, each as [from, to] in shares of the axis, 480 px wide.
const NOW_W = 52 / 480 * 100, SERVE_W = 128 / 480 * 100;
function flagBoxes(head) {
  const all = [...head.matchAll(/<span class="flag f-(serve|now)([^"]*)" style="left:([-\d.]+)%">/g)].map((m) => {
    const wide = m[1] === 'now' ? NOW_W : SERVE_W, x = +m[3], left = / left\b/.test(m[2]);
    return { kind: m[1], low: / low\b/.test(m[2]), from: left ? x - wide : x, to: left ? x : x + wide, x };
  });
  return { top: all.filter((f) => !f.low), low: all.filter((f) => f.low) };
}
const overlaps = (a, b) => a.from < b.to - 0.001 && b.from < a.to - 0.001;

test('the last course just passed: the "now" flag is a row down, clear of the serve flag, and no time is under it', () => {
  // Ten minutes after the pudding. Its flag has no room left of its line, so "now", which is inside it, goes under.
  const d = fresh('16:40'), [, pudding] = served(d.plan), day = cookDayHTML(d.plan, d.P), { top, low } = flagBoxes(day.head);
  assert.equal(pudding, mins('16:30'));
  assert.deepEqual(top.map((f) => `${f.kind} ${f.x.toFixed(1)}`), [`serve ${share(pudding, day.lo).toFixed(1)}`]);
  assert.deepEqual(low.map((f) => `${f.kind} ${f.x.toFixed(1)}`), [`now ${share(mins('16:40'), day.lo).toFixed(1)}`]);
  assert.match(day.head, /<span class="flag f-now low" style="left:[\d.]+%">now<\/span>/);
  assert.ok(top[0].from >= 0 && top[0].to <= 100 && low[0].from >= 0 && low[0].to <= 100, 'expected neither to run off the axis');
  // The flag is among the axis's times, so the time it would cover is left out: 17:00, and 17:30 is the first.
  assert.deepEqual(axisOf(day.head).times.map(([m]) => hm(m)), ['17:30', '18:00', '18:30']);
  // Before the pudding goes out, "now" is beside its line in the top row, as it always was.
  for (const time of ['16:00', '16:20', '16:29']) assert.equal(flagBoxes(cookDayHTML(d.plan, d.at(time)).head).low.length, 0, time);
});

test('through the whole day no two flags overlap, none runs off the axis, and no time sits under a flag that is a row down', () => {
  const d = realDay();
  let low = 0;
  for (let now = mins('09:00'); now <= mins('17:30'); now += 2) {
    const P = d.at(hm(now));
    for (const start of [null, now - 100, now - 3]) {
      const day = cookDayHTML(d.plan, P, { start }), { top, low: under } = flagBoxes(day.head), where = `${hm(now)} from ${hm(day.lo)}`;
      for (const [i, a] of top.entries()) for (const b of top.slice(i + 1)) assert.ok(!overlaps(a, b), `${where}: ${a.kind} on ${b.kind}`);
      for (const f of [...top, ...under]) assert.ok(f.from >= -0.001 && f.to <= 100.001, `${where}: ${f.kind} runs off`);
      // A flag's line: no other flag in its row covers it.
      for (const a of top) for (const b of top) assert.ok(a === b || !(a.x > b.from + 0.001 && a.x < b.to - 0.001), `${where}: ${b.kind} over the ${a.kind} line`);
      for (const f of under) for (const [m, x] of axisOf(day.head).times) assert.ok(x < f.from - 4 || x > f.to + 4, `${where}: ${hm(m)} under the flag`);
      low += under.length;
    }
  }
  assert.ok(low > 20, 'expected the flag to be a row down for a while after each course');
});

test('on a narrow axis the "now" flag stays left of its line while it fits there, and goes a row down only when it can\'t', () => {
  // 13:20 with the window at home: now is a seventh of the way along, and the main's flag is in the way on its right.
  const d = fresh('13:20'), nowFlag = (width) => cookDayHTML(d.plan, d.P, { width }).head.match(/<span class="flag f-now([^"]*)"/)[1].trim();
  // A laptop window's axis is about 290 px: a seventh of it holds the flag, as it always did.
  assert.equal(nowFlag(290), 'left');
  // At 250 the flag would be cut by the axis's start, so it is a row down, right of its line.
  assert.equal(nowFlag(250), 'low');
  // Where the right is clear the flag is there, at any width.
  for (const width of [290, 250]) assert.equal(cookDayHTML(d.plan, d.at('12:20'), { width }).head.match(/<span class="flag f-now([^"]*)"/)[1].trim(), '');
});

test('a reminder at either end of the window has its mark whole, just inside the track; with its time out of the window it has none', () => {
  const d = fresh('13:20'), reminder = d.P.reminders.find((r) => hm(r.at) === '12:25'), WIDTH = 480, half = 6 / WIDTH * 100;
  const row = (start) => rowsOf(cookDayHTML(d.plan, d.P, { showing: true, start, width: WIDTH }).rows).find((r) => r.id === reminder.id).html;
  const mark = (start) => +row(start).match(/class="mk-ck" style="left:([-\d.]+)%/)[1];
  // In the middle of the window it is at its time.
  assert.ok(near(mark(reminder.at - 60), share(reminder.at, reminder.at - 60)));
  // At the window's first minute and its last, it is half its own width inside.
  assert.ok(near(mark(reminder.at), half), `at the start: ${mark(reminder.at)}`);
  assert.ok(near(mark(reminder.at - SPAN), 100 - half), `at the end: ${mark(reminder.at - SPAN)}`);
  // A minute outside the window, at either end, there is no mark: part of one would show at the edge.
  for (const start of [reminder.at + 1, reminder.at - SPAN - 1]) assert.match(row(start), /<span class="dtrack"><\/span>/);
});

test('a plan with no now, off its day and not rehearsed: the window moves, and there is no flag', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  plan.rehearsalTime = null;
  const P = compute(doc, plan, OFF_DAY), opens = cookDayHTML(plan, P), all = cookRows(plan, P, { showing: true }).rows;
  assert.equal(P.now, null);
  assert.equal(opens.lo, Math.min(...all.map((r) => r.due)) - 20);
  for (const by of [60, 200, 5000]) {
    const day = cookDayHTML(plan, P, { start: opens.lo + by }), lo = Math.min(opens.max, opens.lo + by);
    assert.equal(day.lo, lo);
    assert.doesNotMatch(day.head + day.rows, /f-now|backnow|vl now/);
    // A reminder's row has a mark, not a bar.
    for (const [id, bar] of barsOf(day.rows)) if (bar.left != null) assert.ok(near(+bar.left, share(all.find((r) => r.tick === id).start, lo)));
    assert.deepEqual([...barsOf(day.rows)].filter(([, bar]) => bar.left == null).map(([id]) => id).sort(), P.reminders.map((r) => r.id).sort());
  }
  assert.ok(opens.max > opens.lo + 200);
});

test('Placido\'s fix previewed with the window moved: the old bars and the new are both placed by where it starts', () => {
  const { plan, P, fix } = wrong(), opts = { before: { plan, P }, showing: true };
  const opens = cookDayHTML(fix.plan, fix.P, opts), was = barsOf(opens.rows);
  for (const by of [45, -90]) {
    const day = cookDayHTML(fix.plan, fix.P, { ...opts, start: opens.lo + by }), bars = barsOf(day.rows), moved = by / SPAN * 100;
    assert.equal(day.lo, opens.lo + by);
    let ghosts = 0;
    for (const [id, bar] of bars) {
      // A reminder's row has a mark, not a bar.
      if (bar.left == null) { assert.ok(fix.P.reminders.some((r) => r.id === id), id); continue; }
      assert.ok(near(+bar.left, +was.get(id).left - moved), id);
      assert.equal(bar.ghost == null, was.get(id).ghost == null);
      if (bar.ghost == null) continue;
      ghosts++;
      assert.ok(near(+bar.ghost, +was.get(id).ghost - moved), id);
    }
    assert.ok(ghosts > 5);
    // The serving time that would go, and the one that would come.
    const flag = (head, re) => +head.match(re)[1];
    for (const re of [/f-serve gone[^"]*" style="left:([-\d.]+)%/, /f-serve low[^"]*" style="left:([-\d.]+)%/]) {
      if (re.test(opens.head) && re.test(day.head)) assert.ok(near(flag(day.head, re), flag(opens.head, re) - moved));
    }
    assert.deepEqual(rowsOf(day.rows).map((r) => r.id), rowsOf(opens.rows).map((r) => r.id));
  }
});
