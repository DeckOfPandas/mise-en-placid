// Cook mode as HTML: which rows are in the list, in what order, and what they say. What only a drawn page shows is in
// tests/browser/test_cook.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hm } from '../../js/model/time.js';
import { compute } from '../../js/model/compute.js';
import { confirmAll, dueTimes, tick, untick } from '../../js/model/progress.js';
import { applyFix, movedBetween, proposeFix, undoFix } from '../../js/model/fix.js';
import { columnHTML, cookCards, cookDayHTML, cookRows, cookSlot, nextCourse } from '../../js/views/cook.js';
import { cookKeyHTML, stepSheetHTML } from '../../js/views/sheet.js';
import { christmas, planOf, realDay, OFF_DAY } from '../helpers.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const rowsOf = (html) => html.split('<li class="ckrow').slice(1).map((h) => ({ html: h, id: h.match(/data-id="([^"]+)"/)[1], due: +h.match(/data-due="(\d+)"/)[1], text: text('<li' + h), time: h.match(/<time class="time">([\d:]+)/)[1] }));
const list = (plan, P, opts) => rowsOf(cookDayHTML(plan, P, opts).rows);
const inOrder = (rows) => rows.every((r, i) => !i || rows[i - 1].due <= r.due);
const fresh = (time) => { const d = realDay(), P = d.at(time); return { ...d, P }; };
const wrong = () => { const doc = christmas(), plan = planOf(doc, 'wrong'); doc.currentPlanId = 'wrong'; const P = compute(doc, plan, OFF_DAY); return { doc, plan, P, fix: proposeFix(doc, plan, OFF_DAY, P) }; };

test('after any tick the rows are in the order of the plan’s times, and the ticked one keeps its own', () => {
  const before = list(fresh('13:20').plan, fresh('13:20').P, { showing: true }), ids = before.map((r) => r.id);
  assert.ok(ids.length > 30);
  for (const id of ids) {
    const d = fresh('13:20'), was = dueTimes(d.P).get(id);
    tick(d.plan, d.P, id, { yes: true });
    const rows = list(d.plan, d.at('13:20'), { showing: true });
    assert.ok(inOrder(rows), `out of order after ticking ${id}`);
    assert.equal(rows.find((r) => r.id === id)?.due, was, `${id} changed its time`);
    // Those whose time is as it was are in the order they were in.
    const same = (xs, ys) => xs.filter((x) => ys.some((y) => y.id === x.id && y.due === x.due)).map((x) => x.id);
    assert.deepEqual(same(rows, before), same(before, rows), `reordered by ticking ${id}`);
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

test('the fold counts what’s done and what’s assumed finished, and Show puts them back in order', () => {
  const d = fresh('13:20'), fold = (opts) => cookDayHTML(d.plan, d.at('13:20'), opts).rows.match(/<button[^>]*ckfold.*?<\/button>/s)?.[0];
  const count = (s) => { const { folded } = cookRows(d.plan, d.at('13:20')); return folded.filter((r) => !!r.unconfirmed === s).length; };
  assert.equal(text(fold()), `? ${count(true)} not confirmed Show`);
  assert.ok(count(true) > 5 && count(false) === 0);
  const some = cookRows(d.plan, d.at('13:20')).folded.slice(0, 2);
  for (const r of some) tick(d.plan, d.at('13:20'), r.tick, { yes: true });
  const done = count(false), unsure = count(true);
  assert.ok(done >= 2 && unsure > 0);
  assert.equal(text(fold()), `✓ ${done} finished · ? ${unsure} not confirmed Show`);
  confirmAll(d.plan, d.at('13:20'));
  assert.equal(text(fold()), `✓ ${count(false)} finished Show`);
  const shut = list(d.plan, d.at('13:20')), open = list(d.plan, d.at('13:20'), { showing: true });
  assert.equal(open.length, shut.length + count(false));
  assert.ok(inOrder(open));
  assert.match(text(fold({ showing: true })), /Hide$/);
});

test('titles say the food first, reminders too', () => {
  const { plan, P } = fresh('11:00'), said = text(columnHTML(plan, P));
  assert.match(said, /Turkey: baste/);
  assert.doesNotMatch(said + list(plan, P, { showing: true }).map((r) => r.text).join(), /Baste: |Turn the |Turkey out of/);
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
  for (const r of rows) if (/class="tick t-started/.test(r.html)) assert.match(r.text, /stays where it is/);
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
  assert.match(text(said(0, false)), /not confirmed Everything up to now went to plan/);
  assert.match(text(said(1, false)), /not confirmed All to plan/);
});

test('a job at stake is the first card, and says what’s at stake', () => {
  const { plan, P } = fresh('13:20'), first = columnHTML(plan, P).match(/<li class="ckcard.*?<\/li>/s)[0];
  assert.match(first, /class="ckcard stake"/);
  assert.match(text(first), /10:25 Turkey: roast .*If it hasn’t started, the main will be 2 hours 50 mins late\. Not started/);
});

test('at the foot: the next course, and nothing once they’re all served', () => {
  const { plan, at } = realDay();
  assert.match(text(columnHTML(plan, at('14:30'))), /Main on the table 14:30$/);
  assert.match(text(columnHTML(plan, at('14:31'))), /Pudding on the table 16:30$/);
  assert.equal(nextCourse(plan, 1000), null);
});

test('on another day: the plan’s date, a way to rehearse, and every tick off', () => {
  const { doc, plan } = realDay(), P = compute(doc, plan, OFF_DAY), column = columnHTML(plan, P, { shown: OFF_DAY.minutes });
  assert.match(text(column), /Not today\. This plan is for 25 Dec\. Rehearse it/);
  const ticks = (column + cookDayHTML(plan, P).rows).match(/<button[^>]*class="tick[^>]*>/g);
  assert.ok(ticks.length > 20 && ticks.every((b) => b.includes(' disabled')));
});

test('the fold’s rows and the last line add up', () => {
  const { plan, P } = fresh('13:20');
  const left = cookRows(plan, P).rows.filter((r) => r.state !== 'done' && r.due < 870).length;
  assert.equal(text(cookDayHTML(plan, P).last), `${left} to go before the main goes out`);
  assert.equal(text(cookDayHTML(plan, P, { undo: '<b>Ticked</b>' }).last), 'Ticked');
});

test('held cards: none comes or goes, and a ticked one shows its new tick and asks nothing more', () => {
  const d = fresh('13:20'), held = cookCards(d.plan, d.P).map((c) => ({ ...c, tall: 100 })), ids = (html) => [...html.matchAll(/<li class="ckcard[^"]*" data-id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(held.length, 3);
  assert.ok(held[0].stake);
  untick(d.plan, d.P, held[0].id, 'notStarted');
  tick(d.plan, d.P, held[1].id);
  const P = d.at('13:20'), let_go = columnHTML(d.plan, P), holding = columnHTML(d.plan, P, { held: { cards: held } });
  assert.deepEqual(ids(holding), held.map((c) => c.key));
  assert.ok(!ids(let_go).includes(held[0].key) && !ids(let_go).includes(held[1].key));
  const [first, second] = holding.split('<li class="ckcard').slice(1);
  assert.ok(!first.startsWith(' stake') && !first.includes('data-act="untick"') && !first.includes('If it hasn’t started'));
  assert.match(first, /class="tick t-notStarted"/);
  assert.match(second, /class="tick t-done"/);
  assert.equal(holding.match(/style="height:100px"/g).length, 3);
});

test('in cook mode a step’s sheet changes nothing, and asks what its tick asks only while that’s not confirmed', () => {
  const d = fresh('13:20'), roast = d.block(d.P, 'Turkey', null, 'oven');
  const plan = stepSheetHTML(d.P, roast.key), cook = stepSheetHTML(d.P, roast.key, { cook: true });
  assert.match(plan, /data-act="pin"/);
  assert.equal(plan.match(/data-act="nudge"/g).length, 4);
  assert.doesNotMatch(cook, /data-act="(pin|nudge)"|<a /);
  assert.match(text(cook), /^Close Turkey: roast .*Yes, it’s started Not started It’s finished$/);
  tick(d.plan, d.P, roast.step.id, { yes: true });
  const P = d.at('13:20'), sure = stepSheetHTML(P, d.block(P, 'Turkey', null, 'oven').key, { cook: true });
  assert.equal(sure.match(/<button/g).length, 1);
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
    .map((h) => ({ html: h, key: h.match(/data-id="([^"]+)"/)[1], cls: h.match(/class="([^"]+)"/)[1], tick: h.match(/class="tick (t-\w+)/)?.[1], tall: /^<div data-id="[^"]+" style="height:60px"/.test(h), text: text(h) }));
  return { ...d, P, ids, slot, blocks, held: () => blocks({ held: { slot } }) };
};

test('a held late card stays where it is, the same shape and height, with its new tick', () => {
  const d = lateDay(1), [id] = d.ids;
  assert.deepEqual(d.blocks().map((b) => [b.key, b.cls, b.tick]), [['late ' + id, 'latecard lateband', 't-notStarted']]);
  tick(d.plan, d.P, id);
  assert.deepEqual(d.blocks(), [], 'let go, it leaves');
  const [card, ...rest] = d.held();
  assert.deepEqual([card.key, card.cls, card.tall, rest.length], ['late ' + id, 'latecard lateband', true, 0]);
  assert.notEqual(card.tick, 't-notStarted');
  assert.match(card.text, /Late Lay the table Should have started 13:10/);
});

test('held late bands keep their places and stay bands, whichever is ticked', () => {
  for (const n of [0, 1]) {
    const d = lateDay(2), keys = d.blocks().map((b) => b.key);
    assert.deepEqual(keys.toSorted(), d.ids.map((id) => 'late ' + id).toSorted());
    assert.deepEqual(d.blocks().map((b) => b.cls), ['ckband lateband', 'ckband lateband']);
    tick(d.plan, d.P, keys[n].slice(5));
    assert.deepEqual(d.blocks().map((b) => [b.key, b.cls]), [[keys[1 - n], 'latecard lateband']], 'let go, the other has the card');
    const held = d.held();
    assert.deepEqual(held.map((b) => [b.key, b.cls, b.tall]), keys.map((k) => [k, 'ckband lateband', true]));
    assert.notEqual(held[n].tick, 't-notStarted');
    assert.equal(held[1 - n].tick, 't-notStarted');
  }
});

test('held with a third late job: the second band still counts the ones it stands for', () => {
  // With the third late the meal is broken too: the box is at the top, live, and never a fixed height.
  const d = lateDay(3), [box, first, more] = d.blocks(), shown = first.key.slice(5), rest = d.ids.filter((id) => id !== shown);
  assert.deepEqual([box.key, first.cls, more.key, more.text], ['broken', 'ckband lateband', 'more', '? and 2 more late']);
  tick(d.plan, d.P, shown);
  let held = d.held();
  assert.deepEqual(held.map((b) => [b.key, b.tall]), [['broken', false], [first.key, true], ['more', true]]);
  assert.notEqual(held[1].tick, 't-notStarted');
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
  assert.deepEqual(b.blocks().map((x) => x.cls), ['ckband lateband', 'ckband lateband', 'band small']);
  assert.deepEqual(b.held().map((x) => x.cls), ['latecard lateband', 'ckband lateband', 'band small']);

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
