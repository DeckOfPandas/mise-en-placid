import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute } from '../../js/model/compute.js';
import { STRINGS } from '../../js/strings.js';
import { foodHTML } from '../../js/views/food.js';
import { kitchenHTML } from '../../js/views/kitchen.js';
import { dayHTML, kitUsedHTML, mealHTML, nextHTML, planRows, timed, timeHTML } from '../../js/views/plan.js';
import { ovenSheetHTML, laneRowSheetHTML } from '../../js/views/lanes.js';
import { fixHTML, noticeHTML, realTimeHTML, removeHTML, replaceHTML, stepSheetHTML, undoHTML, whenHTML } from '../../js/views/sheet.js';
import { addedHTML, backupHTML, refusedHTML } from '../../js/views/backup.js';
import { welcomeHTML } from '../../js/views/welcome.js';
import { christmas, OFF_DAY } from '../helpers.js';

const boxes = (doc) => ({
  'back up': backupHTML({ plans: 2, kitchens: 1 }) + backupHTML({ plans: 1, kitchens: 1, last: '2026-12-18T16:40', unread: true, pasting: true, said: refusedHTML('No') }),
  'first visit': welcomeHTML({ homeScreen: true }),
  notices: noticeHTML({ unread: true, paused: false, cantSave: false }) + noticeHTML({ unread: false, paused: true, cantSave: true }),
  added: addedHTML({ added: doc.plans, already: [], kitchens: [], kit: [] }),
  when: whenHTML('Roast potatoes', { state: 'started', at: 820, planned: 790 }),
  undo: undoHTML('undo.ticked'),
  'real time': realTimeHTML(3),
  replace: replaceHTML(2),
  'replace with a file': replaceHTML(2, ['Lunch']),
  remove: removeHTML({ what: 'the turkey', note: '' }),
});

// Everything the app draws from the example, by name.
function pages() {
  const doc = christmas(), out = { 'index.html': readFileSync('index.html', 'utf8') };
  for (const plan of doc.plans) {
    const P = compute(doc, plan, OFF_DAY), openItems = Object.fromEntries(plan.items.map((i) => [i.id, true]));
    for (const planOrder of ['time', 'oven']) {
      const d = dayHTML(plan, P, { planOrder, planWindow: 'all' });
      out[`${plan.id}: day by ${planOrder}`] = Object.values(d).filter((v) => typeof v === 'string').join('');
    }
    out[`${plan.id}: top`] = nextHTML(plan, P) + mealHTML(doc, plan) + mealHTML({ ...doc, plans: [plan] }, { ...plan, date: '' }) + mealHTML(doc, plan, { dating: true });
    out[`${plan.id}: kit used`] = kitUsedHTML(P);
    out[`${plan.id}: fix`] = fixHTML(P, null) ?? '';
    const rows = planRows(plan, P);
    out[`${plan.id}: sheets`] = P.blocks.map((b) => stepSheetHTML(P, b.key) + stepSheetHTML(P, b.key, { row: rows.find((r) => r.key === b.key) })).join('')
      + P.kitchen.ovens.map((o) => ovenSheetHTML(plan, P, rows, o.id)).join('') + rows.filter((r) => r.tick && !r.key).map((r) => laneRowSheetHTML(plan, P, rows, r.tick) ?? '').join('');
    out[`${plan.id}: food`] = P.blocks.map((b) => foodHTML(doc, plan, P, { openItems, opened: { kind: 'step', id: b.step.id } }, null)).join('')
      + P.units.map((u) => foodHTML(doc, plan, P, { openItems, opened: { kind: 'about', id: u.id }, naming: u.id }, null)).join('');
  }
  // Kitchen: folded, then every oven open; a new setup being asked about; and the same tin twice, both questions.
  for (const k of doc.kitchens) {
    doc.ui.kitchenShown = k.id;
    const open = Object.fromEntries(k.ovens.map((o) => [o.id, true])), ask = { oven: k.ovens[0].id, stays: [], name: '', how: '' };
    out[`kitchen ${k.name}`] = kitchenHTML(doc, doc.plans[0]) + kitchenHTML(doc, doc.plans[0], { open }) + kitchenHTML(doc, doc.plans[0], { open, asking: ask });
  }
  doc.kit.push({ ...doc.kit[0], id: 'twin', heightCm: doc.kit[0].heightCm + 1 });
  out['kitchen: the same tin twice'] = kitchenHTML(doc, doc.plans[0]) + kitchenHTML(doc, doc.plans[0], { which: true });
  return { ...out, ...boxes(doc) };
}

const classes = (attrs) => (attrs.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean);
const tags = (html) => [...html.matchAll(/<(button|a|label)\b([^>]*)>/g)].map(([tag, name, attrs]) => ({ tag, name, cls: classes(attrs) }));
// Every button inside a toggle.
const segments = (html) => new Set([...html.matchAll(/<(span|div|fieldset)\b[^>]*class="[^"]*\btoggle\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/g)].flatMap((m) => tags(m[2]).map((x) => x.tag)));
// The three stops and a food's tabs have looks of their own.
const OWN = ['stop', 'ptab'];
// A label that stands for a file chooser is a control too.
const FILE = 'filebtn';

test('every button is exactly one of the six control styles', () => {
  let seen = 0;
  for (const [page, html] of Object.entries(pages())) {
    const inToggle = segments(html);
    for (const { tag, name, cls } of tags(html)) {
      if ((name !== 'button' && !cls.includes('btn') && !cls.includes(FILE)) || cls.some((c) => OWN.includes(c))) continue;
      const styles = ['primary', 'secondary', 'add', 'quiet', 'row-btn'].filter((s) => cls.includes(s));
      if (inToggle.has(tag)) styles.push('toggle');
      assert.equal(styles.length, 1, `${page}: ${tag} is ${styles.join(' and ') || 'none of them'}`);
      seen++;
    }
  }
  assert.ok(seen > 500, `expected hundreds of buttons, saw ${seen}`);
});

test('everything that adds looks the same; "Add the built-in Christmas example" is a link in a sentence, the one exception', () => {
  let seen = 0;
  for (const [page, html] of Object.entries(pages()))
    for (const [, attrs, text] of html.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)) {
      const adds = /^(\+|Add\b)/.test(text) && text !== STRINGS['backup.example'];
      assert.equal(classes(attrs).includes('add'), adds, `${page}: “${text}”`);
      if (adds) { assert.match(text, /^\+ /, page); seen++; }
    }
  assert.ok(seen > 100, `expected many adds, saw ${seen}`);
});

test('a confirm box offers to keep things first, in pink, and the other way second', () => {
  const all = boxes(christmas());
  for (const name of ['real time', 'replace', 'replace with a file', 'remove']) {
    const said = [...all[name].matchAll(/<button[^>]*class="([^"]*)"[^>]*>([^<]*)/g)].map((m) => [m[1], m[2]]);
    assert.ok(said.length > 1, name);
    assert.match(said[0][1], /^Keep /, `${name}: expected the first button to keep`);
    assert.match(said[0][0], /\bprimary\b/, name);
    for (const [cls, text] of said.slice(1)) assert.match(cls, /\bsecondary\b/, `${name}: ${text}`);
  }
});

test('the button that goes ahead comes last: "Done" in every editor on Food, after its removal, and "Make this setup" after "Not now" on Kitchen', () => {
  const buttons = (html) => [...html.matchAll(/<button[^>]*class="([^"]*)"[^>]*>(?:<span[^>]*>[^<]*<\/span>)?([^<]*)/g)].map((m) => [m[1], m[2].trim()]);
  let feet = 0, removals = 0, asks = 0;
  for (const [page, html] of Object.entries(pages())) {
    for (const [, foot] of html.matchAll(/<div class="edacts">([\s\S]*?)<\/div>/g)) {
      const said = buttons(foot), at = said.findIndex(([, text]) => /^Remove /.test(text));
      assert.deepEqual(said.at(-1), ['btn primary', 'Done'], `${page}: ${JSON.stringify(said)}`);
      assert.equal(said.filter(([cls]) => cls.includes('primary')).length, 1, page);
      assert.ok(at <= 0, `${page}: expected the removal first, in ${JSON.stringify(said)}`);
      removals += at === 0;
      feet++;
    }
    for (const [, ask] of html.matchAll(/<div class="askacts">([\s\S]*?)<\/div>/g)) {
      assert.deepEqual(buttons(ask), [['btn secondary', 'Not now'], ['btn primary', 'Make this setup']], page);
      asks++;
    }
  }
  assert.ok(feet > 100 && removals > 50 && asks > 0, `expected many editors and a question, saw ${feet}, ${removals} and ${asks}`);
});

test('every removal looks the same, and nothing is "deleted"', () => {
  let seen = 0;
  for (const [page, html] of Object.entries(pages()))
    for (const [tag] of html.matchAll(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Remove(?:(?!<\/button>)[\s\S])*<\/button>/g)) {
      if (page === 'remove') continue; // the confirm box's own button
      assert.match(tag, /class="quiet"[^>]*><span aria-hidden="true">✕<\/span> Remove/, `${page}: ${tag}`);
      seen++;
    }
  assert.ok(seen > 50, `expected many removals, saw ${seen}`);
  assert.deepEqual(Object.entries(STRINGS).filter(([, s]) => /\bdelet/i.test(JSON.stringify(s))), []);
});

test('a standalone time is drawn by one function, hours and minutes only', () => {
  assert.equal(timeHTML(845), '<time class="time">14:05</time>');
  assert.equal(timeHTML(845, 'colon'), '<time class="time">14<span class="colon">:</span>05</time>');
  assert.equal(timed('moment.job', { by: 780 }), 'finished by <time class="time">13:00</time>');
});

test('rows, Next, Kit used, sheets and food headers draw their times that way', () => {
  const all = pages();
  for (const page of ['calm: day by time', 'calm: top', 'calm: kit used', 'calm: sheets', 'calm: food']) assert.match(all[page], /<time class="time[ "]/, page);
  assert.doesNotMatch(all['calm: kit used'].replace(/<time.*?<\/time>/g, ''), /\d\d:\d\d/, 'expected no other time in Kit used');
});
