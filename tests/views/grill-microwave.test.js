// Grill and microwave steps as HTML: their rows and bars on Plan and in cook mode, the Key, the sheet, Food's step
// editor and Kitchen's fields.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import { moments } from '../../js/model/events.js';
import { tick } from '../../js/model/progress.js';
import { toMin, hm } from '../../js/model/time.js';
import { barHTML, dayHTML, keyHTML, kitUsedHTML, nextHTML, planRows } from '../../js/views/plan.js';
import { cookCards, cookDayHTML } from '../../js/views/cook.js';
import { stepSheetHTML } from '../../js/views/sheet.js';
import { foodHTML } from '../../js/views/food.js';
import { ovenSheetHTML } from '../../js/views/lanes.js';
import { kitchenHTML } from '../../js/views/kitchen.js';
import { roasts, fourSetups, plainOven, OFF_DAY } from '../helpers.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const count = (html, what) => html.split(what).length - 1;
// The top oven roasts, grills and microwaves at 800 W; the main oven only roasts; the combi's power isn't known.
const top = () => ({ ...fourSetups(), id: 'top', name: 'Top oven', grills: true, microwaves: true, microwaveWatts: 800 });
const main = () => plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]]);
const combi = () => plainOven('combi', 'Combi', [['Shelf', 20]], { microwaves: true });
const FOODS = [['Ham', '11:00', '12:00', { cm: 9 }], ['Toast', '12:30', '12:40', { kind: 'grill', cm: 4, minSize: 'small' }], ['Peas', '12:50', '12:55', { kind: 'microwave' }]];
function day(foods = FOODS, ovens = [main(), top()], time = null) {
  const { doc, plan } = roasts(foods, ovens), P = compute(doc, plan, time ? { today: plan.date, minutes: toMin(time) } : OFF_DAY);
  applyPicks(plan, P.picks);
  return { doc, plan, P, rows: planRows(plan, P) };
}
const rowOf = (rows, name) => rows.find((r) => r.name === name);

test('a grill step\'s row: "Top oven, upper · grill · small1"; a microwave step\'s: "Top oven · 800 W", or just the oven when its power isn\'t known', () => {
  const { rows } = day();
  const toast = rowOf(rows, 'Toast: grill'), peas = rowOf(rows, 'Peas: microwave');
  assert.deepEqual([toast.kind, toast.detail, toast.sub, toast.lane], ['grill', 'Top oven, upper · grill · small1', 'Grill · Top oven, upper · grill · small1', 'shelf:top:below-up']);
  assert.deepEqual([peas.kind, peas.detail, peas.sub, peas.lane], ['microwave', 'Top oven · 800 W', 'Microwave · Top oven · 800 W', 'oven:top']);
  const blank = rowOf(day([['Peas', '12:50', '12:55', { kind: 'microwave' }]], [combi()]).rows, 'Peas: microwave');
  assert.deepEqual([blank.detail, blank.sub], ['Combi', 'Microwave · Combi']);
  const big = rowOf(day([['Peas', '12:50', '12:55', { kind: 'microwave' }]], [{ ...combi(), microwaveWatts: 1000 }]).rows, 'Peas: microwave');
  assert.equal(big.detail, 'Combi · 1,000 W');
  // With nowhere to go, each says what it's short of: a shelf that doesn't fit is a roast's reason, not a grill's.
  const none = day([FOODS[1], FOODS[2]], [main()]).rows;
  assert.deepEqual([rowOf(none, 'Toast: grill').detail, rowOf(none, 'Peas: microwave').detail], ['Nowhere to grill yet', 'No microwave yet']);
  assert.deepEqual([rowOf(none, 'Toast: grill').sub, rowOf(none, 'Peas: microwave').sub], ['Grill · nowhere to grill yet', 'Microwave · no microwave yet']);
});

test('names inside a row: a tin called "QZ 90 shallow (1)" keeps its capitals, and "Small roasting tin" loses its first', () => {
  const named = (name) => {
    const { doc, plan } = roasts([FOODS[1]], [top()]);
    for (const k of doc.kit) if (k.id.startsWith('small')) k.name = name;
    const P = compute(doc, plan, OFF_DAY), toast = rowOf(planRows(plan, P), 'Toast: grill');
    return [toast.detail, text(stepSheetHTML(P, P.blocks.find((b) => b.step.id === 'Toast').key))];
  };
  const [caps, sheet] = named('QZ 90 shallow (1)');
  assert.equal(caps, 'Top oven, upper · grill · QZ 90 shallow (1)');
  assert.match(sheet, /in the QZ 90 shallow \(1\)/);
  const [plain, sheet2] = named('Small roasting tin');
  assert.equal(plain, 'Top oven, upper · grill · small roasting tin');
  assert.match(sheet2, /in the small roasting tin/);
});

test('the grill\'s own row is worded and ticked like the other oven rows: "Top oven: turn the grill on", and "Turn the grill on" under its oven', () => {
  const { rows } = day([FOODS[1]]);
  const on = rows.find((r) => r.kind === 'heat'), off = rows.find((r) => r.kind === 'off');
  assert.deepEqual([on.name, on.sub, on.title, on.detail, on.tick, hm(on.start), on.lane], ['Top oven: turn the grill on', 'Turn the grill on', 'Top oven', 'Toast goes in at 12:30', 'grill:top:Toast', '12:25', 'temp:top']);
  assert.deepEqual([off.name, off.tick, hm(off.start)], ['Top oven: turn off', 'off:top:Toast', '12:40']);
  assert.ok(on.moment, 'expected a row with no length, ticked once');
});

test('bars: neither has in and out markers; a microwave bar gives its width to the stylesheet, which keeps whole pulses', () => {
  const { rows } = day(), pct = (m) => `${m}%`;
  const bar = (name) => barHTML(rowOf(rows, name), pct, 240, 600);
  assert.match(bar('Ham: roast'), /mk-in.*mk-out/);
  assert.doesNotMatch(bar('Toast: grill'), /mk-in|mk-out/);
  assert.doesNotMatch(bar('Peas: microwave'), /mk-in|mk-out/);
  assert.match(bar('Toast: grill'), /style="left:750%;width:calc\(4\.167% - 2px\);"/);
  // The whole width of its minutes, with no 2px taken off: the pulses end in a gap of their own.
  assert.match(bar('Peas: microwave'), /style="left:770%;--w:2\.083%;"/);
  // Reminders still sit on either.
  const { doc, plan } = roasts([FOODS[1]], [top()]);
  plan.items[0].parts[0].steps[0].reminders.push({ id: 'r', label: 'Turn', afterMins: 5, everyMins: null });
  const P = compute(doc, plan, OFF_DAY);
  assert.match(barHTML(rowOf(planRows(plan, P), 'Toast: grill'), pct, 240, 600), /mk-ck/);
});

test('the Key shows both, after "In the oven"', () => {
  const key = keyHTML();
  assert.match(text(key), /In the oven Under the grill In the microwave Oven changing temperature/);
  assert.equal(count(key, 'class="sw k-grill"'), 1);
  assert.equal(count(key, 'class="sw k-microwave"'), 1);
  assert.doesNotMatch(key.match(/<span class="sw k-grill">.*?<\/span><\/span>/)[0], /mk-in/);
});

test('Plan ordered by oven has both as bars in their oven\'s lane, and the oven\'s sheet has its rows', () => {
  const { plan, P } = day();
  const html = dayHTML(plan, P, { planOrder: 'oven', planWindow: 'all' }).rows;
  const lanes = html.split('<div class="lane ovenlane').slice(1).map((l) => [text(l.slice(l.indexOf('>', l.indexOf('<button')) + 1, l.indexOf('</button>'))), [...l.matchAll(/class="lbar row-btn k-(\w+)/g)].map((m) => m[1])]);
  assert.deepEqual(lanes, [['Main oven', ['oven']], ['Top oven', ['grill', 'microwave']]]);
  assert.match(html, /aria-label="Toast: grill, 12:30 to 12:40, Top oven, [^"]*"/);
  assert.match(html, /aria-label="Peas: microwave, 12:50 to 12:55, Top oven"/);
  const sheet = ovenSheetHTML(plan, P, planRows(plan, P), 'top');
  assert.deepEqual([...sheet.matchAll(/class="srow k-(\w+)/g)].map((m) => m[1]), ['setup', 'heat', 'off']);
});

test('Kit used and the wash-up rows include a grill step\'s tin; a microwave step has none', () => {
  const { P, rows } = day([['Toast', '12:30', '12:40', { kind: 'grill', cm: 4, minSize: 'small', kitId: 'small1' }], ['Pie', '13:00', '13:30', { cm: 4, kitId: 'small1' }], FOODS[2]]);
  const used = text(kitUsedHTML(P));
  assert.match(used, /small1 Toast 12:30 – 12:40 · Pie 13:00 – 13:30/);
  assert.doesNotMatch(used, /Peas/);
  assert.deepEqual(rows.filter((r) => r.kind === 'wash').map((r) => `${hm(r.start)} ${r.name} | ${r.detail}`), ['12:40 Wash the small1 | Needed for Pie at 13:00']);
});

test('the Next lines: "Put the toast under the Top oven grill", "Put the peas into the Top oven to microwave", and each "out of the Top oven"', () => {
  const { plan, P } = day();
  const lines = moments(plan, P).map((m) => `${hm(m.at)} ${m.text}${m.detail ? ' | ' + m.detail : ''}`);
  for (const line of ['12:25 Turn the Top oven grill on', '12:30 Put the toast under the Top oven grill | Upper · small1 · 10 mins', '12:40 Take the toast out of the Top oven', '12:40 Turn the Top oven off',
    '12:50 Put the peas into the Top oven to microwave | 800 W · 5 mins', '12:55 Take the peas out of the Top oven']) assert.ok(lines.includes(line), `expected "${line}" among\n${lines.join('\n')}`);
  const blank = day([FOODS[2]], [combi()]);
  assert.ok(moments(blank.plan, blank.P).some((m) => m.text === 'Put the peas into the Combi to microwave' && m.detail === '5 mins'));
  assert.match(text(nextHTML(plan, P)), /Put the ham into the Main oven, upper/);
});

test('cook mode: each is a row with its bar and its stops, and a Next card going in and coming out', () => {
  const before = day(FOODS, [main(), top()], '12:26');
  const html = cookDayHTML(before.plan, before.P).rows;
  for (const kind of ['grill', 'microwave']) assert.equal(count(html, `class="ckrow k-${kind}`), 1, kind);
  assert.match(html, /<li class="ckrow k-grill" data-id="Toast"[^>]*><span class="stops" role="group" aria-label="Toast: grill">(<button[^>]*data-act="stop" data-id="Toast"[^>]*>.*?<\/button>){3}<\/span>/);
  assert.match(text(html), /Toast: grill Top oven, upper · grill · small1/);
  assert.match(text(html), /Peas: microwave Top oven · 800 W/);
  // In a kitchen that does neither, each row is broken and says its clash, which is the same reason at length.
  const none = day([FOODS[1], FOODS[2]], [main()], '12:26'), short = text(cookDayHTML(none.plan, none.P).rows);
  assert.match(short, /Toast: grill Nowhere to grill Toast: no oven in this kitchen grills/);
  assert.match(short, /Peas: microwave Nowhere to microwave Peas: no oven in this kitchen microwaves/);
  assert.doesNotMatch(short, /shelf fits/i);
  const cards = (d) => cookCards(d.plan, d.P).map((c) => `${c.name} | ${c.detail}`);
  assert.ok(cards(before).includes('Toast: grill | Top oven, upper · grill · small1'), cards(before).join('\n'));

  // Under way, each says when someone said it started and when it comes out, and its card is for taking it out.
  const { doc, plan } = roasts(FOODS, [main(), top()]), clock = (time) => ({ today: plan.date, minutes: toMin(time) });
  const at = (time) => { const P = compute(doc, plan, clock(time)); applyPicks(plan, P.picks); return P; };
  for (const id of P_IDS(at('11:00'))) tick(plan, at('11:00'), id);
  tick(plan, at('12:00'), 'Ham', { finish: true });
  tick(plan, at('12:30'), 'Toast');
  const grilling = at('12:31');
  assert.match(text(cookDayHTML(plan, grilling).rows), /Toast: grill Started 12:30 · out at 12:40 · Top oven, upper · grill · small1/);
  assert.ok(cookCards(plan, grilling).some((c) => c.name === 'Take the toast out from under the grill'));
  tick(plan, at('12:40'), 'Toast', { finish: true });
  tick(plan, at('12:50'), 'Peas');
  const waving = at('12:51');
  assert.match(text(cookDayHTML(plan, waving).rows), /Peas: microwave Started 12:50 · out at 12:55 · Top oven · 800 W/);
  assert.ok(cookCards(plan, waving).some((c) => c.name === 'Take the peas out of the microwave'));
});
// What's due by then: the ham going in, and the oven's row before it.
const P_IDS = (P) => [...P.extras.filter((x) => x.at <= P.now).map((x) => x.id), ...P.blocks.filter((b) => b.start <= P.now).map((b) => b.step.id)];

test('the step sheet says where each is, with the microwave\'s power, and offers "Keep it here"', () => {
  const { P } = day();
  const key = (name) => P.blocks.find((b) => b.step.id === name).key;
  const toast = text(stepSheetHTML(P, key('Toast'))), peas = text(stepSheetHTML(P, key('Peas')));
  assert.match(toast, /Grill: Top oven, upper, under the grill, 10 mins, in the small1 12:30 – 12:40/);
  assert.match(toast, /Grill Top oven, upper · Placido decides Kit small1 · Placido decides/);
  assert.doesNotMatch(toast, /Temperature/);
  assert.match(peas, /Microwave: Top oven, 800 W, 5 mins 12:50 – 12:55/);
  assert.match(peas, /Microwave Top oven · Placido decides Power 800 W/);
  for (const name of ['Toast', 'Peas']) assert.match(stepSheetHTML(P, key(name)), /data-act="pin"/, name);
});

test('Food: the step editor offers both kinds with only their fields, and only the ovens that can do it', () => {
  const { doc, plan, P } = day(FOODS, [main(), top(), { ...combi(), microwaveWatts: 1000 }]);
  const opened = (name) => ({ openItems: { ['i-' + name]: true }, opened: { kind: 'step', id: name } });
  const editor = (name) => { const html = foodHTML(doc, plan, P, opened(name)); return html.slice(html.indexOf('<section class="editor"'), html.indexOf('class="edacts"')); };
  const fields = (html) => [...html.matchAll(/data-field="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(fields(editor('Ham')), ['kind', 'label', 'mins', 'earliestFrom', 'ovenId', 'tempC', 'wantsCrisping', 'kitId', 'needs', 'minSize']);
  assert.deepEqual(fields(editor('Toast')), ['kind', 'label', 'mins', 'earliestFrom', 'ovenId', 'kitId', 'needs', 'minSize']);
  assert.deepEqual(fields(editor('Peas')), ['kind', 'label', 'mins', 'earliestFrom', 'ovenId']);
  const options = (html, field) => [...html.match(new RegExp(`data-field="${field}">(.*?)</select>`, 's'))[1].matchAll(/<option[^>]*>(.*?)<\/option>/g)].map((m) => m[1]);
  assert.deepEqual(options(editor('Ham'), 'kind'), ['By hand', 'In the oven', 'Under the grill', 'In the microwave', 'On the hob', 'Resting or waiting']);
  assert.deepEqual(options(editor('Ham'), 'ovenId'), ['Placido decides', 'Main oven', 'Top oven', 'Combi']);
  assert.deepEqual(options(editor('Toast'), 'ovenId'), ['Placido decides', 'Top oven']);
  assert.deepEqual(options(editor('Peas'), 'ovenId'), ['Placido decides', 'Top oven (800 W)', 'Combi (1,000 W)']);
  assert.match(text(editor('Toast')), /Cooks in: Top oven, upper, small1/);
  // The top oven has just grilled the toast, so the peas go in the other one.
  assert.match(text(editor('Peas')), /Cooks in: Combi, 1,000 W/);
  // A pin to an oven that can't do it stays on show, so that it can be seen and changed.
  plan.items[2].parts[0].steps[0].ovenId = 'main';
  const pinned = foodHTML(doc, plan, compute(doc, plan, OFF_DAY), opened('Peas'));
  assert.match(pinned, /<option value="main" selected>Main oven<\/option>/);
  assert.match(text(pinned), /Peas is pinned to the Main oven, which can’t microwave/);
});

test('Food: a step\'s row names where each goes, and Placido\'s count of choices includes the grill step and not the microwave step', () => {
  const { doc, plan, P } = day();
  const html = foodHTML(doc, plan, P, { openItems: { 'i-Toast': true, 'i-Peas': true } });
  assert.match(text(html), /I chose an oven, shelf and kit for 2 steps, and nothing clashes\./);
  assert.match(text(html), /Grill 10 mins Top oven, upper · small1/);
  assert.match(text(html), /Microwave 5 mins Top oven · 800 W/);
  assert.equal(count(html, 'class="sw smark k-grill"'), 1);
  assert.equal(count(html, 'class="sw smark k-microwave"'), 1);
  // With no oven that grills or microwaves, each row says so, and so does "Cooks in" when no clash says why.
  const none = day([FOODS[1], FOODS[2]], [main()]);
  const short = text(foodHTML(none.doc, none.plan, none.P, { openItems: { 'i-Toast': true, 'i-Peas': true } }));
  assert.match(short, /Grill 10 mins nowhere to grill yet/);
  assert.match(short, /Microwave 5 mins no microwave yet/);
  assert.doesNotMatch(short, /shelf fits/i);
});

test('Kitchen: each oven has "Grills" and "Microwaves" ticks; the power field shows for one that microwaves, and the grill\'s line for one that grills', () => {
  const { doc, plan } = roasts(FOODS, [main(), top(), plainOven('mw', 'Microwave', [['Turntable', 20]], { kind: 'none', microwaves: true })]);
  const html = kitchenHTML(doc, plan, { open: { main: true, top: true, mw: true } }), ovens = html.split('<article class="oven open">').slice(1);
  assert.equal(ovens.length, 3);
  const has = (o, what) => o.includes(what);
  const ticked = (o, field) => new RegExp(`data-field="${field}" checked`).test(o);
  assert.deepEqual(ovens.map((o) => [ticked(o, 'grills'), ticked(o, 'microwaves'), has(o, 'data-field="microwaveWatts"'), has(o, 'The top shelf is the one under the grill.'), has(o, 'data-act="addshelf"')]), [
    [false, false, false, false, true],
    [true, true, true, true, true],
    [false, true, true, false, false],
  ]);
  assert.match(ovens[1], /Microwave power \(W\)<input [^>]*data-field="microwaveWatts"[^>]* value="800"/);
  assert.match(ovens[2], /data-field="microwaveWatts" placeholder="not known" value=""/);
  assert.match(text(ovens[2]), /Microwave only: Placido never roasts in it\./);
  for (const o of ovens) assert.deepEqual([...o.match(/data-field="kind">(.*?)<\/select>/s)[1].matchAll(/<option[^>]*>(.*?)<\/option>/g)].map((m) => m[1]), ['Fan', 'Conventional', 'Doesn’t roast']);
  // One that does nothing yet says what to tick.
  const idle = roasts(FOODS, [plainOven('x', 'New', [['Shelf', 18]], { kind: 'none' })]);
  assert.match(text(kitchenHTML(idle.doc, idle.plan)), /Say what this oven does: roast, grill or microwave\./);
});
