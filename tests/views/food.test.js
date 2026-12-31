// The Food page as HTML: Placido's verdict, the plan's panel, a food's card with its tabs, rows and editors, and the
// table of jobs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { proposeFix } from '../../js/model/fix.js';
import { foodHTML, removalText } from '../../js/views/food.js';
import { STRINGS } from '../../js/strings.js';
import { christmas, meal, planOf, itemOf, piece, PANS, TINS, OFF_DAY } from '../helpers.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const count = (html, what) => html.split(what).length - 1;
const CABBAGE = 'Cabbage with pancetta and chestnuts';
const calm = () => { const doc = christmas(), plan = planOf(doc, 'calm'); return { doc, plan, P: compute(doc, plan, OFF_DAY) }; };
const allOpen = (plan) => Object.fromEntries(plan.items.map((i) => [i.id, true]));
// One food's card, with this open in it.
const card = ({ doc, plan, P }, name, ui = {}) => {
  const html = foodHTML(doc, plan, P, { openItems: { [itemOf(plan, name).id]: true }, ...ui }, null);
  return html.slice(html.indexOf('<article class="dish open'), html.indexOf('</article>', html.indexOf('<article class="dish open')));
};
const editor = (html) => html.slice(html.indexOf('<section class="editor'), html.indexOf('</section>'));
const tabs = (html) => [...html.matchAll(/<button type="button" role="tab"[^>]*aria-selected="(\w+)"[^>]*tabindex="(-?\d)"[^>]*>(.*?)<\/button>/gs)].map((m) => [text(m[3]), m[1] === 'true', +m[2]]);
const options = (html, field) => [...html.match(new RegExp(`data-field="${field}"[^>]*>(.*?)</select>`, 's'))[1].matchAll(/<option[^>]*>(.*?)<\/option>/g)].map((m) => m[1]);
const chosen = (html, field) => html.match(new RegExp(`data-field="${field}"[^>]*>.*?<option[^>]*selected>(.*?)</option>`, 's'))?.[1];
const arrows = (html) => [...html.matchAll(/<button[^>]*data-act="move" data-kind="(\w+)"[^>]*data-v="(-?1)" aria-label="([^"]*)"( aria-disabled="true")?>/g)].map((m) => [m[1], +m[2], m[3], !m[4]]);

test('every example plan renders with every item open, and with each step and each part\'s About opened in turn', () => {
  const doc = christmas();
  for (const plan of doc.plans) {
    const P = compute(doc, plan, OFF_DAY), openItems = allOpen(plan);
    for (const b of P.blocks) {
      const html = foodHTML(doc, plan, P, { openItems, opened: { kind: 'step', id: b.step.id } }, null);
      assert.equal(count(html, '<section class="editor'), 1, `${plan.name}: expected ${b.key} open for editing, and nothing else`);
      assert.match(html, new RegExp(`class="row-btn prow is-open" data-act="open" data-kind="step" data-id="${b.step.id}" aria-expanded="true"`), b.key);
    }
    for (const u of P.units) assert.equal(count(foodHTML(doc, plan, P, { openItems, opened: { kind: 'about', id: u.id } }, null), '<section class="editor about'), 1, `${plan.name}: ${u.id}`);
  }
});

/* ---------- Placido's verdict ---------- */

test('the verdict is Placido\'s bubble, in the first person: what he chose, and whether anything clashes', () => {
  const day = calm(), html = foodHTML(day.doc, day.plan, day.P, {}, null), bubble = html.slice(0, html.indexOf('<div class="planbox">'));
  assert.match(bubble, /^<div class="says verdict"><svg class="bot"/);
  assert.match(text(bubble), /^I chose an oven, shelf and kit for 8 steps, and nothing clashes\./);
  assert.doesNotMatch(bubble, /pinned|data-act="autoall"/);
  const doc = christmas(), wrong = planOf(doc, 'wrong'), P = compute(doc, wrong, OFF_DAY), bad = P.issues.filter((i) => i.lvl === 'bad').length;
  assert.ok(bad > 0);
  const broken = foodHTML(doc, wrong, P, {}, null);
  assert.match(text(broken), new RegExp(`^I chose an oven, shelf and kit for 8 steps, but ${bad} thing${bad > 1 ? 's clash' : ' clashes'}\\.`));
  // Under it, the broken box and the list, with their badges.
  assert.match(broken, /<div class="fixbox"><span class="badge b-broken big"/);
  assert.equal(count(broken.slice(0, broken.indexOf('<div class="planbox">')), '<li><span class="badge b-'), P.issues.length);
});

test('the verdict names each pinned step as a link that opens it, up to three, and offers to unpin them', () => {
  const { doc, plan } = calm(), step = (name) => itemOf(plan, name).parts[0].steps.find((s) => s.kind === 'oven');
  const said = () => { const html = foodHTML(doc, plan, compute(doc, plan, OFF_DAY), {}, null); return html.slice(0, html.indexOf('<div class="planbox">')); };
  step('Sprouts').kitId = 'enamel';
  let html = said();
  assert.match(text(html), /for 8 steps, and nothing clashes\. One is pinned: Sprouts, roast is staying in enamel tray\. Unpin it and let me choose/);
  assert.match(html, new RegExp(`<button type="button" class="quiet" data-act="open" data-kind="step" data-id="${step('Sprouts').id}">Sprouts, roast</button>`));
  assert.match(html, /<button type="button" class="quiet unpin" data-act="autoall">Unpin it and let me choose<\/button>/);
  // Kept to an oven, to a piece of kit, or to both. A step with both pinned leaves him nothing to choose.
  step('Turkey').ovenId = 'single';
  step('Stuffing balls').ovenId = 'double';
  step('Stuffing balls').kitId = 'baking';
  html = said();
  assert.match(text(html), /for 7 steps, [^.]*\. 3 are pinned: Turkey, roast is staying in the Single oven; Stuffing balls, roast is staying in the Double oven, in baking tray; Sprouts, roast is staying in enamel tray\. Unpin all 3 and let me choose/);
  step('Pigs in blankets').kitId = 'small';
  step('Honey-roast carrots').kitId = 'medium';
  html = said();
  assert.match(text(html), /5 are pinned: Turkey, roast is staying in the Single oven; .*; Pigs in blankets, roast is staying in small roasting tin; and 2 more\. Unpin all 5 and let me choose/);
  assert.equal(count(html, 'data-act="open" data-kind="step"'), 3);
});

test('a step in the same dish as the one before is not pinned, and a microwave step kept to one oven is', () => {
  const { doc, plan } = meal([['Gratin', '13:00', [['Bake', 'oven', 30], ['Brown', 'grill', 6, { kitId: 'previous' }], ['Zap', 'microwave', 2, { ovenId: 'main' }]], { cm: 4 }]]);
  doc.kitchens[0].ovens[0].microwaves = true;
  const html = text(foodHTML(doc, plan, compute(doc, plan, OFF_DAY), {}, null));
  assert.match(html, /^I chose an oven, shelf and kit for 2 steps, and nothing clashes\. One is pinned: Gratin, zap is staying in the Main oven\. Unpin it/);
});

test('only one bubble at a time: while Placido is proposing a fix, that is the bubble', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong'), P = compute(doc, plan, OFF_DAY);
  const html = foodHTML(doc, plan, P, {}, proposeFix(doc, plan, OFF_DAY, P));
  assert.equal(count(html, 'class="bubble"'), 1);
  assert.doesNotMatch(html, /class="says verdict"/);
  assert.match(html, /data-act="fixdo"/);
  assert.match(html, /<ul class="issuelist">/);
});

/* ---------- the plan's panel, and the menu's header ---------- */

test('the plan panel: name, date, cooks and kitchen, then the courses, and every action it had', () => {
  const { doc, plan, P } = calm(), html = foodHTML(doc, plan, P, {}, null);
  const panel = html.slice(html.indexOf('<div class="planbox">'), html.indexOf('<div class="menuhead">'));
  assert.deepEqual([...panel.matchAll(/<label class="f[^"]*">([^<]+)</g)].map((m) => m[1]), ['Showing', 'Plan', 'Date', 'Cooks to count on', 'Kitchen', 'Course', 'Served at', 'Course', 'Served at']);
  assert.deepEqual([...panel.matchAll(/data-act="(\w+)"/g)].map((m) => m[1]), ['del', 'del', 'addcourse', 'newplan', 'copyplan', 'del']);
  // Plans from a file come in on Save.
  assert.match(panel, /<a class="btn add" href="#backup">\+ Add plans from a file<\/a>/);
  // A course's removal is a bare "✕", with its words spoken.
  assert.match(panel, /<button type="button" class="quiet bare" data-act="del" data-kind="course" data-id="main" aria-label="Remove the Main course"><span aria-hidden="true">✕<\/span><\/button>/);
  assert.match(text(html), /On the menu \+ Add a food Open all food Close all food/);
});

test('"+ Add a food" is there a second time after the last food, whenever the menu has a food, and not when it has none', () => {
  const { doc, plan, P } = calm(), BUTTON = '<button class="btn add" type="button" data-act="additem">+ Add a food</button>';
  const html = foodHTML(doc, plan, P, {}, null), last = html.lastIndexOf('<article class="dish');
  assert.equal(count(html, BUTTON), 2, 'expected the same button, with the same action, twice');
  assert.ok(html.indexOf(BUTTON) < html.indexOf('<article class="dish'), 'expected the first in the heading');
  const after = html.slice(html.indexOf('</article>', last));
  assert.match(after, new RegExp(`^</article></div>\\s*<div class="menufoot">${BUTTON.replace(/[+]/g, '\\+')}</div>`), 'expected the second straight after the last food');
  assert.ok(after.indexOf(BUTTON) < after.indexOf('data-act="addjob"'), 'expected it before the jobs');
  // One food is enough, however short the page.
  plan.items.length = 1;
  assert.equal(count(foodHTML(doc, plan, compute(doc, plan, OFF_DAY), {}, null), BUTTON), 2);
  plan.items.length = 0;
  const none = foodHTML(doc, plan, compute(doc, plan, OFF_DAY), {}, null);
  assert.equal(count(none, BUTTON), 1);
  assert.doesNotMatch(none, /menufoot/);
});

/* ---------- a card ---------- */

test('a folded card is one row to press; open, its name is a field in the same place that wraps as the name does, with arrows to move it', () => {
  const day = calm(), { plan } = day, turkey = itemOf(plan, 'Turkey');
  const folded = foodHTML(day.doc, plan, day.P, {}, null);
  assert.match(folded, new RegExp(`<button type="button" class="dhead row-btn" data-act="toggle" data-id="${turkey.id}" aria-expanded="false"><span class="tri" aria-hidden="true">▸</span><span class="dn">Turkey</span>`));
  const open = card(day, 'Turkey');
  assert.match(open, new RegExp(`<button type="button" class="row-btn fold" data-act="toggle" data-id="${turkey.id}" aria-expanded="true" aria-label="Close Turkey">`));
  assert.match(open, new RegExp(`<span class="dn autosize" data-value="Turkey"><textarea data-edit="item" data-id="${turkey.id}" data-field="name" rows="1" aria-label="Name of this food">Turkey</textarea></span>`));
  // The first food has nowhere to go up, and the last nowhere to go down.
  assert.deepEqual(arrows(open), [['item', -1, 'Move Turkey up the menu', false], ['item', 1, 'Move Turkey down the menu', true]]);
  assert.deepEqual(arrows(card(day, plan.items.at(-1).name)).map((a) => a[3]), [true, false]);
  // Its own details are one row under its name.
  assert.deepEqual([...open.slice(open.indexOf('<div class="details">'), open.indexOf('<div class="parts')).matchAll(/data-field="(\w+)"/g)].map((m) => m[1]), ['courseId', 'serveIn', 'recipeUrl', 'notes']);
});

test('parts are tabs: one each, numbered, with its times and a mark for each step; finishing steps are the last, marked LAST', () => {
  const day = calm(), html = card(day, CABBAGE), cabbage = itemOf(day.plan, CABBAGE);
  assert.match(html, /<div class="ptablist" style="--tabs:4" role="tablist" aria-label="Parts of Cabbage with pancetta and chestnuts">/);
  assert.deepEqual(tabs(html), [['1 Chestnuts 13:35 → 13:55', true, 0], ['2 Pancetta 14:05 → 14:15', false, -1], ['3 Cabbage 14:05 → 14:25', false, -1], ['Last Finish and serve 14:25 → 14:30', false, -1]]);
  assert.deepEqual([...html.matchAll(/<span class="tmarks">(.*?)<\/span><\/span><\/button>/g)].map((m) => [...m[1].matchAll(/smark k-(\w+)/g)].map((k) => k[1])), [['oven'], ['hob'], ['handsOn', 'hob'], ['handsOn']]);
  // The number is outlined, and LAST is in capitals; the panel belongs to the chosen tab.
  assert.match(html, /<span class="pnum">1<\/span>/);
  assert.match(html, /<span class="caps tlast">Last<\/span>/);
  assert.match(html, new RegExp(`<div class="panel" id="panel-${cabbage.id}" role="tabpanel" aria-labelledby="tab-${cabbage.parts[0].id}"`));
  assert.match(html, new RegExp(`id="tab-${cabbage.parts[0].id}" aria-selected="true" aria-controls="panel-${cabbage.id}"`));
  // "+ Add a part" follows the tabs; with finishing steps already, there's no "+ Add a finishing step".
  assert.match(text(html.slice(html.indexOf('<span class="ptabadd">'), html.indexOf('<div class="panel'))), /^\+ Add a part$/);
  // The chosen tab's name can be edited where it is; the others', and "Finish and serve", can't.
  assert.equal(count(html, 'class="tname editable"'), 1);
  assert.match(html, /<span class="tname editable">Chestnuts<\/span>/);
});

test('the chosen tab: the one asked for, or the one with the open step in it; its name becomes a field when it is being renamed', () => {
  const day = calm(), cabbage = itemOf(day.plan, CABBAGE), [, , third] = cabbage.parts;
  assert.deepEqual(tabs(card(day, CABBAGE, { tabs: { [cabbage.id]: third.id } })).map((t) => t[1]), [false, false, true, false]);
  assert.deepEqual(tabs(card(day, CABBAGE, { tabs: { [cabbage.id]: third.id }, opened: { kind: 'step', id: cabbage.finish.steps[0].id } })).map((t) => t[1]), [false, false, false, true]);
  assert.deepEqual(tabs(card(day, CABBAGE, { tabs: { [cabbage.id]: 'gone' } })).map((t) => t[1]), [true, false, false, false]);
  const naming = card(day, CABBAGE, { tabs: { [cabbage.id]: third.id }, naming: third.id });
  assert.match(naming, new RegExp(`</button><input class="tnamein" data-edit="part" data-id="${third.id}" data-field="name" value="Cabbage" placeholder="e.g. chestnuts" aria-label="Name of this part"></div>`));
  assert.equal(count(card(day, CABBAGE, { naming: third.id }), 'class="tnamein"'), 0, 'expected only the chosen tab to be renamed');
});

test('a tab says when its part is broken or has a "Check this", before its name', () => {
  const { doc, plan } = calm(), cabbage = itemOf(plan, CABBAGE);
  cabbage.parts[0].heightCm = 60;
  const html = card({ doc, plan, P: compute(doc, plan, OFF_DAY) }, CABBAGE);
  assert.match(html, /<span class="pnum">1<\/span><span class="badge b-broken" role="img" aria-label="Broken">!<\/span><span class="tname editable">Chestnuts<\/span>/);
  assert.match(html, /<article class="dish open is-broken">/);
});

test('a food of one part has no tabs: only its panel, with "+ Add a part" and "+ Add a finishing step" under it, and no "+ Split into parts"', () => {
  const day = calm(), html = card(day, 'Roast potatoes');
  assert.doesNotMatch(html, /role="tab|class="ptabs"/);
  assert.match(html, /<div class="parts"><div class="panel" id="panel-[^"]+" style/);
  const acts = html.slice(html.indexOf('<div class="itemacts">'));
  assert.match(text(acts), /^\+ Add a part \+ Add a finishing step ✕ Remove Roast potatoes from the menu$/);
  // The same button, with the same action, as a food that has parts already.
  const spuds = day.plan.items.find((i) => i.name === 'Roast potatoes');
  assert.ok(acts.includes(`<button class="btn add" type="button" data-act="addpart" data-id="${spuds.id}">+ Add a part</button>`));
  assert.ok(card(day, 'Turkey').includes(`<span class="ptabadd"><button class="btn add" type="button" data-act="addpart" data-id="${day.plan.items.find((i) => i.name === 'Turkey').id}">+ Add a part</button>`));
  assert.doesNotMatch(foodHTML(day.doc, day.plan, day.P, { openItems: Object.fromEntries(day.plan.items.map((i) => [i.id, true])) }), /Split into parts|data-act="split"/);
  assert.equal(STRINGS['item.split'], undefined);
  // With finishing steps it has two tabs, and "+ Add a part" after them.
  const turkey = card(day, 'Turkey');
  assert.deepEqual(tabs(turkey).map((t) => t[0].replace(/ \d.*/, '')), ['1 Turkey', 'Last Finish and serve']);
  assert.match(text(turkey.slice(turkey.indexOf('<div class="itemacts">'))), /^✕ Remove Turkey from the menu$/);
});

test('a card opens on its steps: "About the …" first, then a row each with its time, mark, name and details', () => {
  const day = calm(), cabbage = itemOf(day.plan, CABBAGE);
  const html = card(day, CABBAGE, { tabs: { [cabbage.id]: cabbage.parts[2].id } });
  const rows = [...html.matchAll(/<button type="button" class="row-btn prow[^"]*"[^>]*aria-expanded="false">(.*?)<\/button>/gs)].map((m) => text(m[1]));
  assert.deepEqual(rows, ['About the cabbage Straight to the finish · Veg drawer ›', '14:05 Step 1: Shred 5 mins can start any time from 12:00 By hand ›', '14:15 Step 2: Steam 10 mins Zone 4 · steamer basket ›']);
  assert.match(html, /<span class="rt"><time class="time">14:05<\/time><\/span><span class="pbox"><span class="sw smark k-handsOn" aria-hidden="true">/);
  // A dot keeps to the words before it: the space before it never breaks, and no space lies between two details.
  const details = [...html.matchAll(/<span class="rds">.*?<\/span><\/span>/gs)].map((m) => m[0]);
  assert.ok(details.some((d) => d.includes('Zone 4\u00a0· steamer basket')) && details.some((d) => d.includes('Straight to the finish\u00a0· Veg drawer')), details.join('\n'));
  for (const d of details) assert.doesNotMatch(d, / ·|<\/span>\s+<span class="rd/, d);
  assert.match(html, /mins<\/span><span class="rds"><span class="rd">can start any time from/);
  assert.match(text(html.slice(html.indexOf('<div class="pfoot">'), html.indexOf('<div class="itemacts">'))), /^\+ Add a step ready 14:25 ✕ Remove this part$/);
  assert.doesNotMatch(html, /class="panel editing/);
  // The first part is ready early and holds; a food of one part says how tall it is and where it is.
  assert.match(text(card(day, CABBAGE)), /About the chestnuts Ready 30 mins early · holds 60 · Vacuum packs, larder/);
  cabbage.parts[0].heightCm = 6;
  assert.match(text(card(day, CABBAGE)), /holds 60 · 6cm tall · Vacuum packs, larder/);
});

test('a panel\'s foot removes its part, or every finishing step; a food\'s only part has no removal there, nor has a part whose About is open', () => {
  const day = calm(), cabbage = itemOf(day.plan, CABBAGE), [chestnuts, , third] = cabbage.parts, fin = cabbage.id + '~fin';
  const foot = (html) => html.slice(html.indexOf('<div class="pfoot">'), html.indexOf('<div class="itemacts">'));
  const PART = 'data-act="del" data-kind="part"', FINISH = 'data-act="del" data-kind="finish"';
  const part = foot(card(day, CABBAGE, { tabs: { [cabbage.id]: third.id } }));
  assert.equal(text(part), '+ Add a step ready 14:25 ✕ Remove this part');
  assert.ok(part.includes(`</span><button type="button" class="quiet" ${PART} data-id="${third.id}"><span aria-hidden="true">✕</span> Remove this part</button></div>`), part);
  const last = foot(card(day, CABBAGE, { tabs: { [cabbage.id]: fin } }));
  assert.equal(text(last), '+ Add a step ready 14:30 ✕ Remove the finishing steps');
  assert.ok(last.includes(`<button type="button" class="quiet" ${FINISH} data-id="${cabbage.id}"><span aria-hidden="true">✕</span> Remove the finishing steps</button>`), last);
  assert.equal(count(last, PART), 0);
  // With a step open the foot still has it. With the part's About open, the editor has the only one.
  const step = card(day, CABBAGE, { opened: { kind: 'step', id: chestnuts.steps[0].id } });
  assert.deepEqual([count(step, PART), count(foot(step), PART), count(editor(step), PART)], [1, 1, 0]);
  const about = card(day, CABBAGE, { opened: { kind: 'about', id: chestnuts.id } });
  assert.deepEqual([count(about, PART), count(foot(about), PART), count(editor(about), PART)], [1, 0, 1]);
  // The finishing steps' About has no removal of its own, so the foot keeps it.
  const aboutLast = card(day, CABBAGE, { opened: { kind: 'about', id: fin } });
  assert.deepEqual([count(aboutLast, FINISH), count(foot(aboutLast), FINISH)], [1, 1]);
  // A food's only part goes when the food does, whether or not it has finishing steps.
  const spuds = card(day, 'Roast potatoes');
  assert.equal(text(foot(spuds)), '+ Add a step ready 14:15');
  assert.deepEqual([count(spuds, PART), count(spuds, FINISH)], [0, 0]);
  const turkey = itemOf(day.plan, 'Turkey');
  assert.deepEqual([turkey.parts.length, !!turkey.finish], [1, true]);
  assert.deepEqual([count(card(day, 'Turkey'), PART), count(card(day, 'Turkey'), FINISH)], [0, 0]);
  assert.deepEqual([count(card(day, 'Turkey', { tabs: { [turkey.id]: turkey.id + '~fin' } }), PART), count(card(day, 'Turkey', { tabs: { [turkey.id]: turkey.id + '~fin' } }), FINISH)], [0, 1]);
});

/* ---------- the editors ---------- */

test('a step\'s editor is headed with the step and its part, and has its mark; one for a finishing step says so', () => {
  const day = calm(), cabbage = itemOf(day.plan, CABBAGE);
  const html = card(day, CABBAGE, { opened: { kind: 'step', id: cabbage.parts[0].steps[0].id } }), ed = editor(html);
  assert.match(html, /<div class="panel editing" /);
  assert.match(ed, /^<section class="editor" aria-labelledby="edTitle"><div class="edhead"><span class="sw smark k-oven" aria-hidden="true"><span class="dbar"><\/span><\/span><h4 id="edTitle">Step 1 of the chestnuts: Roast<\/h4>/);
  assert.match(editor(card(day, CABBAGE, { opened: { kind: 'step', id: cabbage.finish.steps[0].id } })), /<h4 id="edTitle">Step 1 of finishing: Toss together with a knob of butter<\/h4>/);
  // A food of one part is its own part; a step with no name of its own goes by its kind.
  const spuds = itemOf(day.plan, 'Roast potatoes'), turkey = itemOf(day.plan, 'Turkey');
  assert.match(editor(card(day, 'Roast potatoes', { opened: { kind: 'step', id: spuds.parts[0].steps[1].id } })), /<h4 id="edTitle">Step 2 of the roast potatoes: Parboil<\/h4>/);
  assert.match(editor(card(day, 'Turkey', { opened: { kind: 'step', id: turkey.parts[0].steps[1].id } })), /<h4 id="edTitle">Step 2 of the turkey: Roast<\/h4>/);
  // The editor comes straight after its row, and the page has one main button in it: Done.
  assert.match(html, /aria-expanded="true">(?:(?!<button).)*<\/button><section class="editor"/s);
  assert.equal(count(html, 'class="btn primary"'), 1);
  assert.match(ed, /<button class="btn primary" type="button" data-act="done">Done<\/button>/);
});

test('an editor\'s fields are in groups, and a group with nothing in it is left out', () => {
  const { doc, plan } = meal([['Stew', '13:00', [['Chop', 'handsOn', 10], ['Brown', 'hob', 10, { kitId: 'pot' }], ['Braise', 'oven', 60], ['Crisp', 'grill', 5], ['Zap', 'microwave', 2], ['Sit', 'rest', 10]], { cm: 8 }]], { kit: [...TINS, ...PANS] });
  doc.kitchens[0].ovens[0].microwaves = true;
  const day = { doc, plan, P: compute(doc, plan, OFF_DAY) };
  const groups = (id) => { const ed = editor(card(day, 'Stew', { opened: { kind: 'step', id } })); return ed.split('<h5 class="gname">').slice(1).map((g) => [g.slice(0, g.indexOf('<')), ...[...g.matchAll(/data-field="(\w+)"/g)].map((m) => m[1])]); };
  const WHAT = ['What', 'kind', 'label', 'mins', 'earliestFrom'];
  assert.deepEqual(groups('Chop'), [WHAT]);
  assert.deepEqual(groups('Sit'), [WHAT]);
  assert.deepEqual(groups('Brown'), [WHAT, ['Hob', 'hobZoneId'], ['Kit', 'kitId']]);
  assert.deepEqual(groups('Braise'), [WHAT, ['Oven', 'ovenId', 'tempC', 'wantsCrisping'], ['Kit', 'kitId', 'needs', 'minSize']]);
  assert.deepEqual(groups('Crisp'), [WHAT, ['Oven', 'ovenId'], ['Kit', 'kitId', 'needs', 'minSize']]);
  assert.deepEqual(groups('Zap'), [WHAT, ['Oven', 'ovenId']]);
  const ed = (id) => editor(card(day, 'Stew', { opened: { kind: 'step', id } }));
  assert.deepEqual(options(ed('Chop'), 'kind'), ['By hand', 'In the oven', 'Under the grill', 'In the microwave', 'On the hob', 'Resting or waiting']);
  assert.match(text(ed('Crisp')), /Only ovens that grill are listed\./);
  assert.match(text(ed('Zap')), /Only ovens that microwave are listed\./);
  // On the hob: a zone, and pans and casseroles to cook in.
  assert.deepEqual(options(ed('Brown'), 'kitId'), ['Nothing', 'Placido decides', 'saucepan', 'pot']);
  // A by-hand step has no reminders to add.
  assert.equal(count(ed('Chop'), 'data-act="addreminder"'), 0);
  assert.equal(count(ed('Braise'), 'data-act="addreminder"'), 1);
});

test('"Cooks in" is one choice: the same dish as the step before, Placido\'s, or a piece of kit; what kind and how big show only when it is his', () => {
  const { doc, plan } = meal([['Stew', '13:00', [['Chop', 'handsOn', 10], ['Roast', 'oven', 30], ['Stir', 'handsOn', 5], ['Braise', 'oven', 60, { kitId: 'previous' }], ['Crisp', 'grill', 5, { kitId: 'tin2' }]], { cm: 4 }]], { kit: [...TINS, ...PANS] });
  const day = { doc, plan, P: compute(doc, plan, OFF_DAY) }, ed = (id) => editor(card(day, 'Stew', { opened: { kind: 'step', id } }));
  const fields = (html) => [...html.matchAll(/data-field="(\w+)"/g)].map((m) => m[1]);
  // With no dish before it, there's no "same dish" to offer. Pans aren't offered to an oven step.
  assert.deepEqual(options(ed('Roast'), 'kitId'), ['Placido decides', 'tin1', 'tin2', 'pot']);
  assert.deepEqual(fields(ed('Roast')).slice(-3), ['kitId', 'needs', 'minSize']);
  assert.deepEqual([options(ed('Roast'), 'needs').length, options(ed('Roast'), 'minSize')], [7, ['Small', 'Medium', 'Large']]);
  // It names the step, past the by-hand step between them, and the dish Placido put that step in.
  const dish = day.P.place.get('Roast').kit.id;
  assert.deepEqual(options(ed('Braise'), 'kitId'), [`Same dish as step 2: ${dish}`, 'Placido decides', 'tin1', 'tin2', 'pot']);
  assert.equal(chosen(ed('Braise'), 'kitId'), `Same dish as step 2: ${dish}`);
  assert.equal(fields(ed('Braise')).at(-1), 'kitId');
  assert.match(text(ed('Braise')), /Or another dish, or Placido decides\./);
  assert.deepEqual([options(ed('Crisp'), 'kitId')[0], chosen(ed('Crisp'), 'kitId'), fields(ed('Crisp')).at(-1)], [`Same dish as step 4: ${dish}`, 'tin2', 'kitId']);
});

test('"Goes in" is a line under the fields: a tick and where, or the broken badge and why nowhere fits', () => {
  const { doc, plan } = meal([['Gratin', '13:00', [['Bake', 'oven', 30, { kitId: 'tin1' }], ['Brown the top', 'grill', 6, { kitId: 'previous' }], ['Boil', 'hob', 5]], { cm: 4 }]], { kit: [...TINS, piece('tray', 'bakingTray', 'small', 2)] });
  const fits = { doc, plan, P: compute(doc, plan, OFF_DAY) }, goes = (day, id) => { const ed = editor(card(day, 'Gratin', { opened: { kind: 'step', id } })); return ed.includes('<p class="goes">') ? ed.slice(ed.indexOf('<p class="goes">'), ed.indexOf('<div class="edacts">')) : ''; };
  assert.match(goes(fits, 'Brown the top'), /^<p class="goes"><span class="badge b-fine" aria-hidden="true">✓<\/span><span><b>Goes in:<\/b> Main oven, upper, tin1<\/span><\/p>/);
  assert.match(goes(fits, 'Boil'), /^<p class="goes"><span class="badge b-fine" aria-hidden="true">✓<\/span><span><b>Goes on:<\/b> Front left<\/span><\/p>/);
  assert.equal(goes(fits, 'Bake').includes('Goes on'), false);
  doc.kitchens[0].ovens[0].setups[0].shelves[0].headroomCm = 5.5;
  const none = { doc, plan, P: compute(doc, plan, OFF_DAY) };
  assert.match(goes(none, 'Brown the top'), /^<p class="goes"><span class="badge b-broken" aria-hidden="true">!<\/span><span><span class="vh">Clash: <\/span>Nowhere fits Gratin: the tin1 suits bake but not brown the top<\/span><\/p>/);
});

// A kitchen of three zones and a bridge, with a frying pan, a casserole and two saucepans.
const ZONES = [{ id: 'tl', name: 'Top left', note: 'low power' }, { id: 'tr', name: 'Top right', note: '' }, { id: 'both', name: 'Bridge', note: '', occupies: ['tl', 'tr'] }];
const HOB_KIT = [...TINS, { id: 'fry', name: 'Large frying pan', kind: 'fryingPan', size: 'large' }, piece('pot', 'casserole', 'small', 12),
  { id: 'medium', name: 'Medium Ingenio saucepan', kind: 'pan', size: 'medium' }, { id: 'large', name: 'Large stock pot', kind: 'pan', size: 'large' }];
const hobDay = (foods) => { const { doc, plan } = meal(foods, { zones: ZONES, kit: HOB_KIT }); return { doc, plan, P: compute(doc, plan, OFF_DAY) }; };
const goesLine = (day, name, id) => { const ed = editor(card(day, name, { opened: { kind: 'step', id } })); return ed.slice(ed.indexOf('<p class="goes">'), ed.indexOf('<div class="edacts">')).trim(); };

test('the hob groups: "Which zone" starts with "Placido decides", then every zone; "Cooks in" is nothing, his choice, or a pan, frying pan or casserole', () => {
  const day = hobDay([['Sauce', '13:00', [['Sweat', 'hob', 10, { hobZoneId: 'auto', kitId: null }], ['Warm', 'hob', 5, { hobZoneId: 'both', kitId: 'fry' }], ['Roast', 'oven', 20]]]]);
  const ed = (id) => editor(card(day, 'Sauce', { opened: { kind: 'step', id } }));
  const groups = (id) => ed(id).split('<h5 class="gname">').slice(1).map((g) => [g.slice(0, g.indexOf('<')), ...[...g.matchAll(/data-field="(\w+)"/g)].map((m) => m[1])]);
  assert.deepEqual(groups('Sweat').slice(1), [['Hob', 'hobZoneId'], ['Kit', 'kitId']]);
  assert.match(ed('Sweat'), /<label class="f grow">Which zone<select data-edit="step" data-id="Sweat" data-field="hobZoneId"><option value="auto" selected>Placido decides<\/option><option value="tl">Top left \(low power\)<\/option>/);
  // Every zone by its name and note, the bridge too, and no "Choose…".
  assert.deepEqual(options(ed('Sweat'), 'hobZoneId'), ['Placido decides', 'Top left (low power)', 'Top right', 'Bridge']);
  assert.deepEqual([chosen(ed('Sweat'), 'hobZoneId'), chosen(ed('Warm'), 'hobZoneId')], ['Placido decides', 'Bridge']);
  // In the kit's own order. A tin isn't offered on the hob, and a pan or frying pan isn't offered in an oven.
  assert.deepEqual(options(ed('Sweat'), 'kitId'), ['Nothing', 'Placido decides', 'Large frying pan', 'pot', 'Medium Ingenio saucepan', 'Large stock pot']);
  assert.match(ed('Sweat'), /<label class="f grow">Cooks in<select data-edit="step" data-id="Sweat" data-field="kitId"><option value="" selected>Nothing<\/option><option value="auto">Placido decides<\/option>/);
  assert.deepEqual([chosen(ed('Sweat'), 'kitId'), chosen(ed('Warm'), 'kitId')], ['Nothing', 'Large frying pan']);
  // Nor is a frying pan a dish for the oven step after it to stay in.
  assert.deepEqual(options(ed('Roast'), 'kitId'), ['Placido decides', 'tin1', 'tin2', 'pot']);
  // A zone the kitchen doesn't have shows as his to choose, which is how it is planned.
  const gone = hobDay([['Sauce', '13:00', [['Sweat', 'hob', 10, { hobZoneId: 'portable', kitId: null }]]]]);
  assert.equal(chosen(editor(card(gone, 'Sauce', { opened: { kind: 'step', id: 'Sweat' } })), 'hobZoneId'), 'Placido decides');
});

test('"At least" shows beside "Cooks in" only while it says "Placido decides", and there is no "What kind"', () => {
  const day = hobDay([['Sauce', '13:00', [['Sweat', 'hob', 10, { hobZoneId: 'auto', kitId: 'auto', minSize: 'medium' }], ['Warm', 'hob', 5, { hobZoneId: 'auto', kitId: 'medium', minSize: 'large' }], ['Stir', 'hob', 5, { hobZoneId: 'auto', kitId: null, minSize: 'large' }]]]]);
  const ed = (id) => editor(card(day, 'Sauce', { opened: { kind: 'step', id } })), kit = (id) => { const g = ed(id).split('<h5 class="gname">').at(-1); return [...g.matchAll(/data-field="(\w+)"/g)].map((m) => m[1]); };
  assert.deepEqual([kit('Sweat'), kit('Warm'), kit('Stir')], [['kitId', 'minSize'], ['kitId'], ['kitId']]);
  assert.match(ed('Sweat'), /<label class="f">At least<select data-edit="step" data-id="Sweat" data-field="minSize"><option value="small">Small<\/option><option value="medium" selected>Medium<\/option><option value="large">Large<\/option><\/select><\/label>/);
  assert.equal(count(ed('Sweat'), 'data-field="needs"'), 0);
  // Drawn as the oven's kit group draws it: the same label and the same choices.
  const oven = hobDay([['Roast', '13:00', [['Roast', 'oven', 20, { minSize: 'medium' }]]]]);
  const size = (html) => html.match(/<label class="f">At least<select [^>]*data-field="minSize">.*?<\/select><\/label>/)[0].replace(/data-id="[^"]*"/, '');
  assert.equal(size(ed('Sweat')), size(editor(card(oven, 'Roast', { opened: { kind: 'step', id: 'Roast' } }))));
});

test('"Goes on" is the result line of every hob step: the zone, and the pan if it has one, whoever chose', () => {
  const day = hobDay([['Sauce', '13:00', [['Sweat', 'hob', 10, { hobZoneId: 'auto', kitId: 'auto', minSize: 'small' }], ['Cool', 'rest', 5], ['Warm', 'hob', 5, { hobZoneId: 'auto', kitId: null }]]],
    ['Sprouts', '13:00', [['Char', 'hob', 5, { hobZoneId: 'tr', kitId: 'fry' }]]], ['Fish', '13:30', [['Poach', 'hob', 5, { hobZoneId: 'both', kitId: null }]]]]);
  const line = (words) => `<p class="goes"><span class="badge b-fine" aria-hidden="true">✓</span><span><b>Goes on:</b> ${words}</span></p>`;
  assert.equal(goesLine(day, 'Sauce', 'Sweat'), line('Top left, in the medium Ingenio saucepan'));
  assert.equal(goesLine(day, 'Sauce', 'Warm'), line('Top left'));
  assert.equal(goesLine(day, 'Sprouts', 'Char'), line('Top right, in the large frying pan'));
  assert.equal(goesLine(day, 'Fish', 'Poach'), line('Bridge'));
  // Nothing in the editor, or in its row, says who chose.
  for (const [name, id] of [['Sauce', 'Sweat'], ['Sprouts', 'Char']]) assert.doesNotMatch(text(goesLine(day, name, id)), /Placido|pinned|by hand/i);
  const rows = (name) => [...card(day, name).matchAll(/<span class="rd(?: rkind)?">(.*?)<\/span>/g)].map((m) => text(m[1])).filter(Boolean);
  assert.deepEqual([rows('Sauce'), rows('Sprouts')], [['Top left · medium Ingenio saucepan', 'Resting or waiting', 'Top left'], ['Top right · large frying pan']]);
});

test('with nowhere to go or no pan, the issue is in the result line\'s place, and at the top of the food', () => {
  const auto = { hobZoneId: 'auto', kitId: 'auto', minSize: 'large' };
  // The bridge is taken by hand, so nothing else has a zone; and both foods want the one large saucepan.
  const day = hobDay([['Fish', '13:00', [['Poach', 'hob', 10, { hobZoneId: 'both', kitId: null }]]], ['Stock', '13:00', [['Simmer', 'hob', 10, auto]]], ['Ham', '13:30', [['Boil', 'hob', 10, auto], ['Glaze', 'hob', 5, { ...auto, kitId: null }]]],
    ['Pasta', '13:30', [['Cook', 'hob', 10, auto]]]]);
  // The broken badge and the issue's words, with its times as times.
  const said = (line) => { assert.match(line, /^<p class="goes"><span class="badge b-broken" aria-hidden="true">!<\/span><span><span class="vh">Clash: <\/span>.*<\/span><\/p>$/); return bare(line); };
  const bare = (html) => html.replace(/<[^>]+>/g, ''), issue = (words) => `!Clash: ${words}`;
  assert.equal(said(goesLine(day, 'Stock', 'Simmer')), issue('No hob zone is free 12:50–13:00: Stock (simmer)'));
  assert.match(goesLine(day, 'Stock', 'Simmer'), /<time class="time">12:50<\/time>–<time class="time">13:00<\/time>/);
  // It has its zone, and no pan: the pan's issue is what the line says.
  assert.equal(day.P.onHob(itemOf(day.plan, 'Pasta').parts[0].steps[0]).zone.name, 'Top right');
  assert.equal(said(goesLine(day, 'Pasta', 'Cook')), issue('No large or bigger pan is free 13:20–13:30: Pasta (cook)'));
  assert.equal(goesLine(day, 'Ham', 'Glaze'), '<p class="goes"><span class="badge b-fine" aria-hidden="true">✓</span><span><b>Goes on:</b> Top left</span></p>');
  const stock = card(day, 'Stock');
  assert.equal(bare(stock.slice(stock.indexOf('<ul class="issuelist">'), stock.indexOf('<div class="parts'))).trim(), issue('No hob zone is free 12:50–13:00: Stock (simmer)'));
  assert.match(card(day, 'Stock', {}), /^<article class="dish open is-broken">/);
  // Its row says its pan, and nothing of a zone it hasn't got.
  assert.match(stock, /<span class="rds"><span class="rd">large stock pot<\/span><\/span>/);
  // No pan that big at all says so.
  const none = hobDay([['Stock', '13:00', [['Simmer', 'hob', 10, auto]]]]);
  none.doc.kit = none.doc.kit.filter((x) => x.id !== 'large');
  none.P = compute(none.doc, none.plan, OFF_DAY);
  assert.equal(said(goesLine(none, 'Stock', 'Simmer')), issue('The kit has no large or bigger pan: Stock (simmer)'));
});

test('reminders are under the groups, each a row that ends in a bare "✕"', () => {
  const day = calm(), turkey = itemOf(day.plan, 'Turkey'), roast = turkey.parts[0].steps[1];
  assert.ok(roast.reminders.length, 'expected the example\'s turkey to be basted');
  const ed = editor(card(day, 'Turkey', { opened: { kind: 'step', id: roast.id } })), r = roast.reminders[0];
  const after = ed.slice(ed.indexOf('<h5 class="gname">Reminders</h5>'));
  assert.ok(ed.indexOf('<h5 class="gname">Reminders</h5>') > ed.indexOf('<h5 class="gname">Kit</h5>'));
  assert.deepEqual([...after.slice(0, after.indexOf('<p class="goes">')).matchAll(/data-field="(\w+)" data-step/g)].map((m) => m[1]).slice(0, 3), ['label', 'afterMins', 'everyMins']);
  assert.match(after, new RegExp(`<button type="button" class="quiet bare" data-act="del" data-kind="reminder" data-id="${r.id}" data-step="${roast.id}" aria-label="Remove the “${r.label}” reminder">`));
});

test('"Undo changes" is off until something has changed, and still holds the focus', () => {
  const day = calm(), id = itemOf(day.plan, 'Sprouts').parts[0].steps[0].id;
  assert.match(card(day, 'Sprouts', { opened: { kind: 'step', id } }), /<button type="button" class="quiet" data-act="undochanges" aria-disabled="true">Undo changes<\/button>/);
  assert.match(card(day, 'Sprouts', { opened: { kind: 'step', id }, changed: true }), /<button type="button" class="quiet" data-act="undochanges">Undo changes<\/button>/);
});

test('an editor\'s foot: the removal first, then "Undo changes" and "+ Add a reminder", and "Done" last, its one primary button', () => {
  const day = calm(), turkey = itemOf(day.plan, 'Turkey'), [butter, roast] = turkey.parts[0].steps;
  const foot = (id) => { const ed = editor(card(day, 'Turkey', { opened: { kind: 'step', id } })); return ed.slice(ed.indexOf('<div class="edacts">')); };
  const buttons = (html) => [...html.matchAll(/<button[^>]*class="([^"]*)"[^>]*data-act="(\w+)"/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual([butter.kind, roast.kind], ['handsOn', 'oven']);
  assert.equal(text(foot(roast.id)), '✕ Remove this step Undo changes + Add a reminder Done');
  assert.deepEqual(buttons(foot(roast.id)), [['del', 'quiet'], ['undochanges', 'quiet'], ['addreminder', 'btn add'], ['done', 'btn primary']]);
  // A by-hand step has no reminders to add.
  assert.equal(text(foot(butter.id)), '✕ Remove this step Undo changes Done');
  // The removal is the foot's first child, which is what puts it at the left end.
  assert.match(foot(roast.id), /^<div class="edacts"><button type="button" class="quiet" data-act="del" data-kind="step"/);
});

test('a step\'s arrows move it within its part; the first has no way up and the last no way down', () => {
  const day = calm(), steps = itemOf(day.plan, 'Roast potatoes').parts[0].steps;
  const of = (i) => arrows(editor(card(day, 'Roast potatoes', { opened: { kind: 'step', id: steps[i].id } })));
  assert.deepEqual(of(0), [['step', -1, 'Move step 1 earlier', false], ['step', 1, 'Move step 1 later', true]]);
  assert.deepEqual(of(1).map((a) => a[3]), [true, true]);
  assert.deepEqual(of(steps.length - 1).map((a) => a[3]), [true, false]);
});

test('"About the …": the part\'s own details, with arrows to move it; a food of one part has no name for it and no arrows', () => {
  const day = calm(), cabbage = itemOf(day.plan, CABBAGE), fields = (html) => [...html.matchAll(/data-edit="(\w+)"[^>]*data-field="(\w+)"/g)].map((m) => m.slice(1).join('.'));
  const ed = editor(card(day, CABBAGE, { opened: { kind: 'about', id: cabbage.parts[0].id } }));
  // Its title is a heading still, and a button in it that goes to the Name: the name is apart, to look like one typed in place.
  assert.ok(ed.includes(`<h4 id="edTitle"><button type="button" class="row-btn edname" data-act="namepart" data-id="${cabbage.parts[0].id}">About the <span class="editable">chestnuts</span></button></h4>`), ed);
  assert.equal(count(ed, '<button type="button" class="row-btn edname"'), 1);
  assert.deepEqual(fields(ed), ['part.name', 'part.whereToFind', 'part.neededFor', 'part.readyEarlyMins', 'part.holdMins', 'part.madeAheadAs', 'part.heightCm']);
  assert.deepEqual([...ed.matchAll(/<label class="f[^"]*">([^<]+)</g)].map((m) => m[1]), ['Name', 'Where is it?', 'Needed for', 'Required this many mins before serving', 'Can sit for (mins)', 'Made ahead as', 'How tall is it? (cm)']);
  assert.deepEqual(arrows(ed), [['part', -1, 'Move the chestnuts part earlier', false], ['part', 1, 'Move the chestnuts part later', true]]);
  assert.match(text(ed), /✕ Remove this part Undo changes Done$/);
  assert.match(card(day, CABBAGE, { opened: { kind: 'about', id: cabbage.parts[0].id } }), /<div class="panel editing from-top"/);
  const one = editor(card(day, 'Sprouts', { opened: { kind: 'about', id: itemOf(day.plan, 'Sprouts').parts[0].id } }));
  assert.match(one, /<h4 id="edTitle">About the sprouts<\/h4>/);
  assert.doesNotMatch(one, /data-act="namepart"|class="editable"/, 'with no Name field, its title is plain words');
  assert.deepEqual(fields(one), ['part.whereToFind', 'part.readyEarlyMins', 'part.holdMins', 'part.madeAheadAs', 'part.heightCm']);
  assert.deepEqual(arrows(one), []);
  assert.match(text(one), /How tall is it\? \(cm\) Undo changes Done$/);
  // Finishing steps: when they're ready and how long they sit, and nothing to move or remove.
  const fin = editor(card(day, CABBAGE, { opened: { kind: 'about', id: cabbage.id + '~fin' } }));
  assert.match(fin, /<h4 id="edTitle">About finishing<\/h4>/);
  assert.doesNotMatch(fin, /data-act="namepart"|class="editable"/);
  // A part with no name of its own is called by its food's, in the title as on its tab.
  cabbage.parts[1].name = '';
  assert.match(editor(card(day, CABBAGE, { opened: { kind: 'about', id: cabbage.parts[1].id } })), /data-act="namepart" data-id="[^"]+">About the <span class="editable">cabbage with pancetta and chestnuts<\/span><\/button><\/h4>/);
  assert.deepEqual([fields(fin), arrows(fin)], [['finish.readyEarlyMins', 'finish.holdMins'], []]);
});

test('"Needed for" is a list on a part\'s About, on a row of its own: serving, then each other part\'s steps and their reminders, in the food\'s order', () => {
  const day = calm(), cabbage = itemOf(day.plan, CABBAGE), [chestnuts, pancetta, greens] = cabbage.parts, steam = greens.steps[1];
  const about = (part) => editor(card({ ...day, P: compute(day.doc, day.plan, OFF_DAY) }, CABBAGE, { opened: { kind: 'about', id: part.id } }));
  steam.reminders = [{ id: 'stir', label: 'Stir', afterMins: 5, everyMins: null }, { id: 'blank', label: '', afterMins: 8, everyMins: null }];
  assert.deepEqual(options(about(chestnuts), 'neededFor'), ['Serving', 'Pancetta: fry until crisp', 'Cabbage: shred', 'Cabbage: steam', 'Cabbage: steam, at Stir', 'Cabbage: steam, at Check']);
  assert.deepEqual(options(about(greens), 'neededFor'), ['Serving', 'Chestnuts: roast', 'Pancetta: fry until crisp']);
  assert.equal(chosen(about(chestnuts), 'neededFor'), 'Serving');
  // The list has the whole row, between the name and where it is, and the minutes it's required before.
  const ed = about(chestnuts), list = ed.indexOf('<label class="f wide">Needed for<select data-edit="part" data-id="c02346" data-field="neededFor"><option value="" selected>Serving</option>');
  assert.ok(ed.indexOf('data-field="whereToFind"') < list && list < ed.indexOf('</select></label><label class="f">Required this many mins before serving'), ed);
  // A step with no name takes its kind's word, and a part with no name is named as its tab names it: by its food.
  pancetta.steps[0].label = '';
  assert.equal(options(about(chestnuts), 'neededFor')[1], 'Pancetta: on the hob');
  pancetta.name = '';
  assert.equal(options(about(chestnuts), 'neededFor')[1], 'Cabbage with pancetta and chestnuts: on the hob');
  // A food of one part has no list, and nor have finishing steps.
  assert.doesNotMatch(editor(card(day, 'Sprouts', { opened: { kind: 'about', id: itemOf(day.plan, 'Sprouts').parts[0].id } })), /neededFor|Needed for/);
  assert.doesNotMatch(editor(card(day, CABBAGE, { opened: { kind: 'about', id: cabbage.id + '~fin' } })), /neededFor|Needed for/);
});

test('a part needed for another: the list says so, the field after it reads "before it’s needed", and its row and tab follow', () => {
  const day = calm(), cabbage = itemOf(day.plan, CABBAGE), [chestnuts, , greens] = cabbage.parts, steam = greens.steps[1];
  const draw = (ui) => card({ ...day, P: compute(day.doc, day.plan, OFF_DAY) }, CABBAGE, ui), about = () => editor(draw({ opened: { kind: 'about', id: chestnuts.id } }));
  const labels = (html) => [...html.matchAll(/<label class="f[^"]*">([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(tabs(draw())[0], ['1 Chestnuts 13:35 → 13:55', true, 0]);
  steam.reminders = [{ id: 'stir', label: 'Stir', afterMins: 5, everyMins: null }];
  chestnuts.neededFor = { stepId: steam.id, reminderId: 'stir' };
  assert.equal(chosen(about(), 'neededFor'), 'Cabbage: steam, at Stir');
  assert.deepEqual(labels(about()), ['Name', 'Where is it?', 'Needed for', 'Required this many mins before it’s needed', 'Can sit for (mins)', 'Made ahead as', 'How tall is it? (cm)']);
  // The steam starts at 14:15 and is stirred at 14:20: the chestnuts are ready 30 minutes before that.
  assert.deepEqual(tabs(draw())[0], ['1 Chestnuts 13:30 → 13:50', true, 0]);
  assert.match(text(draw()), /About the chestnuts Needed for cabbage: steam, at Stir · Ready 30 mins early · holds 60 · Vacuum packs, larder/);
  chestnuts.readyEarlyMins = 0;
  assert.match(text(draw()), /About the chestnuts Needed for cabbage: steam, at Stir · holds 60 · Vacuum packs, larder/);
  assert.deepEqual(tabs(draw())[0], ['1 Chestnuts 14:00 → 14:20', true, 0]);
  // Needed for a step's start; and "Straight to the finish" is said only of a part needed for serving.
  chestnuts.neededFor = { stepId: steam.id };
  assert.equal(chosen(about(), 'neededFor'), 'Cabbage: steam');
  assert.match(text(draw()), /About the chestnuts Needed for cabbage: steam · holds 60/);
  assert.doesNotMatch(text(draw()).match(/About the chestnuts .*? ›/)[0], /Straight to the finish/);
  delete chestnuts.neededFor;
  assert.match(text(draw()), /About the chestnuts Straight to the finish · holds 60/);
  assert.deepEqual(labels(about())[3], 'Required this many mins before serving');
});

test('a choice that would lead back to the part is left out', () => {
  const day = calm(), cabbage = itemOf(day.plan, CABBAGE), [chestnuts, pancetta, greens] = cabbage.parts;
  const list = (part) => options(editor(card({ ...day, P: compute(day.doc, day.plan, OFF_DAY) }, CABBAGE, { opened: { kind: 'about', id: part.id } })), 'neededFor');
  chestnuts.neededFor = { stepId: greens.steps[1].id };
  assert.deepEqual(list(greens), ['Serving', 'Pancetta: fry until crisp'], 'the chestnuts are needed for the cabbage');
  assert.deepEqual(list(pancetta), ['Serving', 'Chestnuts: roast', 'Cabbage: shred', 'Cabbage: steam']);
  assert.deepEqual(list(chestnuts), ['Serving', 'Pancetta: fry until crisp', 'Cabbage: shred', 'Cabbage: steam']);
  // The pancetta for the chestnuts, the chestnuts for the cabbage: the cabbage can be needed for neither.
  pancetta.neededFor = { stepId: chestnuts.steps[0].id };
  assert.deepEqual(list(greens), ['Serving']);
  assert.deepEqual(list(chestnuts), ['Serving', 'Cabbage: shred', 'Cabbage: steam']);
  assert.deepEqual(list(pancetta), ['Serving', 'Chestnuts: roast', 'Cabbage: shred', 'Cabbage: steam']);
});

/* ---------- table and drinks jobs ---------- */

test('table and drinks jobs are a table: job, for, finished by, takes and note, and a bare "✕" to remove each', () => {
  const { doc, plan } = calm(), [lay] = plan.jobs;
  plan.jobs[1].courseId = 'pud';
  const html = foodHTML(doc, plan, compute(doc, plan, OFF_DAY), {}, null), table = html.slice(html.indexOf('<table class="tbl jobs">'));
  assert.match(text(html.slice(html.lastIndexOf('<div class="menuhead">'), html.indexOf('<table class="tbl jobs">'))), /^Table and drinks jobs \+ Add a job$/);
  assert.deepEqual([...table.matchAll(/<th scope="col">(.*?)<\/th>/g)].map((m) => text(m[1])), ['Job', 'For', 'Finished by', 'Takes (mins)', 'Note', 'Remove']);
  assert.equal(count(table, '<tr>'), plan.jobs.length + 1);
  const first = table.slice(table.indexOf('<tbody>'), table.indexOf('</tr>', table.indexOf('<tbody>')));
  assert.deepEqual([...first.matchAll(/data-field="(\w+)" aria-label="([^"]+)"/g)].map((m) => m.slice(1)), [['name', 'Job'], ['courseId', 'For'], ['doneBy', 'Finished by'], ['mins', 'Takes (mins)'], ['note', 'Note']]);
  assert.match(first, new RegExp(`<td class="x"><button type="button" class="quiet bare" data-act="del" data-kind="job" data-id="${lay.id}" aria-label="Remove “Lay the table”"><span aria-hidden="true">✕</span></button></td>`));
  // "For": the course a job is for. Left at the first choice, it has none of its own.
  const picks = [...table.matchAll(/data-field="courseId"[^>]*>(.*?)<\/select>/gs)].map((m) => [...m[1].matchAll(/<option value="(\w*)"( selected)?>([^<]*)/g)].map((o) => o[3] + (o[2] ? '*' : '')));
  assert.deepEqual(picks.slice(0, 2), [['Whichever is next*', 'Main', 'Pudding'], ['Whichever is next', 'Main', 'Pudding*']]);
});

/* ---------- wording ---------- */

test('nothing on the page says "you" or "your", and a time on the clock is the only thing in mono', () => {
  const doc = christmas();
  for (const plan of doc.plans) {
    const P = compute(doc, plan, OFF_DAY), openItems = allOpen(plan);
    const pages = [foodHTML(doc, plan, P, { openItems }, null), ...P.blocks.map((b) => foodHTML(doc, plan, P, { openItems, opened: { kind: 'step', id: b.step.id } }, null)),
      ...P.units.map((u) => foodHTML(doc, plan, P, { openItems, opened: { kind: 'about', id: u.id } }, null))];
    for (const html of pages) {
      assert.doesNotMatch(text(html.replace(/<input[^>]*>|<option[^>]*>[^<]*/g, '')), /\byou(r|rs)?\b/i, plan.name);
      for (const [, inside] of html.matchAll(/<time class="time">(.*?)<\/time>/g)) assert.match(inside, /^\d\d:\d\d$/);
    }
  }
});

test('a removal names the step, its part and its item, and says what else goes', () => {
  const doc = christmas(), plan = planOf(doc, 'calm'), cabbage = itemOf(plan, CABBAGE);
  assert.ok(cabbage.parts.length > 1, 'expected the example\'s cabbage to have parts');
  const part = cabbage.parts.find((p) => p.name), step = part.steps[0];
  assert.equal(removalText(doc, plan, 'step', step.id).what, `step 1 (“${step.label}”) from ${part.name}`);
  const r = removalText(doc, plan, 'part', part.id);
  assert.equal(r.what, `the ${part.name} part of ${cabbage.name}`);
  assert.ok(r.note, 'expected a part\'s removal to say its steps go too');
});

test('removing the finishing steps names them and their food, and says how many steps go', () => {
  const doc = christmas(), plan = planOf(doc, 'calm'), cabbage = itemOf(plan, CABBAGE), spuds = itemOf(plan, 'Roast potatoes');
  assert.equal(cabbage.finish.steps.length, 1);
  assert.deepEqual(removalText(doc, plan, 'finish', cabbage.id), { what: `the finishing steps of ${CABBAGE}`, note: '“Finish and serve” has 1 step, and it goes.' });
  cabbage.finish.steps.push({ ...structuredClone(cabbage.finish.steps[0]), id: 'second' });
  assert.equal(removalText(doc, plan, 'finish', cabbage.id).note, '“Finish and serve” has 2 steps, and they all go.');
  assert.equal(spuds.finish, null);
  assert.equal(removalText(doc, plan, 'finish', spuds.id), null, 'a food with no finishing steps has none to ask about');
});

test('removing a step, a reminder or a part that another part is needed for says so, naming each part', () => {
  const doc = christmas(), plan = planOf(doc, 'calm'), cabbage = itemOf(plan, CABBAGE), [chestnuts, pancetta, greens] = cabbage.parts, [shred, steam] = greens.steps;
  const note = (kind, id, stepId) => removalText(doc, plan, kind, id, stepId).note;
  steam.reminders = [{ id: 'stir', label: 'Stir', afterMins: 5, everyMins: null }, { id: 'taste', label: 'Taste', afterMins: 8, everyMins: null }];
  // Nothing is needed for anything: a step and a reminder have no note, and a part only its own.
  assert.deepEqual([note('step', steam.id), note('reminder', 'stir', steam.id), note('part', greens.id)], [undefined, undefined, 'All its steps go with it.']);
  pancetta.neededFor = { stepId: steam.id, reminderId: 'stir' };
  const one = 'The pancetta is needed for it, and will be needed for serving instead.';
  assert.equal(note('reminder', 'stir', steam.id), one);
  assert.equal(note('reminder', 'taste', steam.id), undefined, 'the other reminder of the same step');
  assert.equal(note('step', steam.id), one, 'the step goes, and its reminders with it');
  assert.equal(note('step', shred.id), undefined);
  assert.equal(note('part', greens.id), 'All its steps go with it. ' + one);
  assert.equal(note('part', chestnuts.id), 'All its steps go with it.');
  // Several are each named; one whose name ends in "s" reads as several.
  chestnuts.neededFor = { stepId: steam.id };
  const two = 'The chestnuts and the pancetta are needed for it, and will be needed for serving instead.';
  assert.equal(note('step', steam.id), two);
  assert.equal(note('part', greens.id), 'All its steps go with it. ' + two);
  assert.equal(note('reminder', 'stir', steam.id), one, 'only the pancetta is needed for the reminder');
  delete pancetta.neededFor;
  assert.equal(note('step', steam.id), 'The chestnuts are needed for it, and will be needed for serving instead.');
  cabbage.parts.push({ ...structuredClone(pancetta), id: 'butter', name: 'Butter', neededFor: { stepId: shred.id }, steps: [] });
  assert.equal(note('part', greens.id), 'All its steps go with it. The chestnuts and the butter are needed for it, and will be needed for serving instead.');
  // A "needed for" that doesn't count says nothing.
  chestnuts.neededFor = { stepId: steam.id, reminderId: 'gone' };
  assert.equal(note('step', steam.id), undefined);
});

test('time fields never offer seconds', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY), openItems = allOpen(plan);
  const times = foodHTML(doc, plan, P, { openItems, opened: { kind: 'step', id: P.blocks[0].step.id } }, null).match(/<input[^>]*type="time"[^>]*>/g);
  assert.ok(times?.length > 2, 'expected serving, step and job times on the page');
  for (const x of times) assert.match(x, /step="60"/);
});
