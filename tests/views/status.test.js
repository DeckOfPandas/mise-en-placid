// Each status has one look, a row shows one, and no status symbol is written outside its badge or tick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { compute } from '../../js/model/compute.js';
import { untick } from '../../js/model/progress.js';
import { hm } from '../../js/model/time.js';
import { badge, clashHTML, dayHTML, keyHTML, nextHTML, planRows, rowStatus } from '../../js/views/plan.js';
import { answerHTML, fixHTML, noticeHTML, stepSheetHTML, undoHTML } from '../../js/views/sheet.js';
import { foodHTML } from '../../js/views/food.js';
import { christmas, OFF_DAY, realDay } from '../helpers.js';

const ALL = { planOrder: 'time', planWindow: 'all' };
const rowsIn = (html) => html.split('<div class="drow').slice(1);

// Every example plan as it opens, and the calm day for real at a few times, with and without a step said not to have started.
function scenes() {
  const out = [], doc = christmas();
  for (const plan of doc.plans) out.push({ name: plan.id, doc, plan, P: compute(doc, plan, OFF_DAY) });
  for (const time of ['10:40', '13:20', '14:20', '17:00']) for (const said of [false, true]) {
    const day = realDay();
    if (said) untick(day.plan, day.at('13:20'), day.block(day.at('13:20'), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
    out.push({ name: `calm, ${time}${said ? ', parboil not started' : ''}`, doc: day.doc, plan: day.plan, P: day.at(time) });
  }
  return out;
}

test('a row has one status: broken, then late, then not confirmed, then done, then worth a look, then under way', () => {
  const all = { broken: {}, late: true, unconfirmed: true, worth: true, state: 'started' };
  const order = [['broken', {}], ['late', { broken: null }], ['unconfirmed', { late: false }], ['worth', { unconfirmed: false }], ['underway', { worth: false }], ['', { state: 'notStarted' }]];
  let row = all;
  for (const [want, less] of order) {
    row = { ...row, ...less };
    assert.equal(rowStatus(row, 800), want);
  }
  assert.equal(rowStatus({ overdue: true, state: 'started' }, 800), 'late');
  assert.equal(rowStatus({ state: 'done', worth: true }, 800), 'done');
  assert.equal(rowStatus({ state: 'done', broken: {}, worth: true }, 800), 'broken');
  assert.equal(rowStatus({ end: 700 }, 800), 'done', 'a course that has been served');
});

test('no row drawn shows two statuses, or the badge of another', () => {
  const seen = new Set();
  const wants = { broken: 'b-broken', late: 'b-ask', unconfirmed: 'b-ask', worth: 'b-ask' };
  for (const { name, plan, P } of scenes()) for (const row of rowsIn(dayHTML(plan, P, ALL).rows)) {
    const statuses = row.slice(0, row.indexOf('"')).match(/\bs-\w+/g) || [];
    assert.ok(statuses.length <= 1, `${name}: ${statuses}`);
    const status = (statuses[0] || 's-').slice(2);
    seen.add(status);
    assert.deepEqual(row.match(/\bb-(?:broken|ask|fine)\b/g) || [], wants[status] ? [wants[status]] : [], `${name}: ${status}`);
  }
  assert.deepEqual([...seen].sort(), ['', 'broken', 'done', 'late', 'unconfirmed', 'underway', 'worth']);
});

test('what a row says about its status', () => {
  const says = (P, plan, status) => rowsIn(dayHTML(plan, P, ALL).rows).filter((r) => r.startsWith(' k-') && r.includes(`s-${status}"`)).map((r) => r.match(/class="dstat">(.*?)<\/span>/)?.[1].replace(/<[^>]+>/g, ''));
  const doc = christmas(), wrong = doc.plans.find((p) => p.id === 'wrong');
  assert.ok(says(compute(doc, wrong, OFF_DAY), wrong, 'broken').includes('Ready 14:50, needed 14:30'));
  const day = realDay(), id = day.block(day.at('13:20'), 'Roast potatoes', 'Parboil').step.id;
  assert.deepEqual([...new Set(says(day.at('13:20'), day.plan, 'unconfirmed'))].sort(), ['Not confirmed · taken as done', 'Not confirmed · taken as started']);
  untick(day.plan, day.at('13:06'), id, 'started');
  assert.ok(says(day.at('13:06'), day.plan, 'late').includes('Started 12:55 · should be done by 13:05'), 'late, though the meal is fine');
  assert.deepEqual(day.at('13:06').late, []);
});

test('the hazard stripe starts at the bar\'s own course', () => {
  const doc = christmas(), plan = doc.plans.find((p) => p.id === 'wrong'), P = compute(doc, plan, OFF_DAY);
  const rows = planRows(plan, P), past = rows.filter((r) => r.serve != null && r.end > r.serve), main = 870;
  assert.ok(past.length > 0);
  assert.ok(rows.some((r) => r.kind === 'hob' && r.serve > main && r.end > main), 'expected the pudding to cook after the main is served');
  assert.equal((dayHTML(plan, P, ALL).rows.match(/class="over"/g) || []).length, past.length);
  assert.ok(past.every((r) => r.serve === main), past.map((r) => `${r.title} ${hm(r.end)}`).join());
});

// A symbol on its own as the whole of some element's words, outside a badge or a tick.
const bare = (html) => html.replace(/<span class="badge [^>]*>[!?✓]<\/span>/g, '').replace(/<(button|i)\b[^>]*class="tick[^>]*>✓?<\/\1>/g, '').match(/<[^>]*>\s*[!?✓✔✗✘❗❓]\s*<[^>]*>|✓|✔/g) || [];

test('no status symbol is drawn outside its badge or its tick', () => {
  assert.deepEqual(bare(badge('broken') + badge('ask', { big: true }) + badge('fine')), []);
  for (const html of ['<b class="ico">!</b>', '<span> ? </span>', '<p>All done ✓</p>']) assert.equal(bare(html).length, 1, html);
  let badges = 0;
  for (const { name, doc, plan, P } of scenes()) {
    const open = { openItems: Object.fromEntries(plan.items.map((i) => [i.id, true])) };
    const drawn = { day: dayHTML(plan, P, ALL).rows, next: nextHTML(plan, P), food: foodHTML(doc, plan, P, open, null), clash: clashHTML(P), fix: fixHTML(P, null), sheets: P.blocks.map((b) => stepSheetHTML(P, b.key)).join('') };
    for (const [where, html] of Object.entries(drawn)) {
      assert.deepEqual(bare(html), [], `${name}: ${where}`);
      badges += (html.match(/class="badge /g) || []).length;
    }
  }
  assert.ok(badges > 100, `expected to have looked at plenty of badges, got ${badges}`);
  for (const html of [keyHTML(), undoHTML('Ticked'), noticeHTML({ unread: true, paused: true, cantSave: true })]) assert.deepEqual(bare(html), []);
});

test('the symbols are written once each, in js/views/plan.js, and never in the wording', () => {
  const sources = ['index.html', 'js/app.js', 'js/strings.js', ...readdirSync('js/views').map((f) => `js/views/${f}`)];
  const found = sources.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//') && /[✓✔]|>\s*[!?]\s*</.test(l)).map((l) => `${f}: ${l.trim().split(' = ')[0]}`));
  assert.deepEqual(found, ['js/views/plan.js: const SYMBOLS', 'js/views/plan.js: const tickLook']);
});

test('the answer box offers what fits the kind of job, with the likely answer first', () => {
  const answers = (x, moment = false) => [...answerHTML(x, 'x', 'Turkey: roast', moment).matchAll(/<button class="btn (\w+)" type="button" data-act="(tick|untick)" data-id="x"([^>]*)>([^<]*)</g)]
    .map(([, look, act, data, words]) => `${look} ${act}${data.replace(/ data-/g, ' ').replace(/"/g, '')}: ${words}`);
  assert.deepEqual(answers({ state: 'started', due: 795 }), ['primary tick yes=1: Yes, it’s started', 'secondary untick to=notStarted: Not started', 'secondary tick finish=1: It’s finished']);
  assert.deepEqual(answers({ state: 'done', due: 795 }), ['primary tick yes=1: Yes, it’s done', 'secondary untick to=started: Still going', 'secondary untick to=notStarted: Not started']);
  assert.deepEqual(answers({ state: 'done', at: 795 }, true), ['primary tick yes=1: Yes, it’s done', 'secondary untick to=notStarted: Not done']);
  assert.match(answerHTML({ state: 'started', due: 795 }, 'x', 'Turkey: roast', false), /Due at 13:15\. Nobody has confirmed it, so the plan takes it as started\./);
});

test('the Key has every mark the timeline can draw, in four groups', () => {
  const key = keyHTML();
  assert.deepEqual([...key.matchAll(/<h4>([^<]*)/g)].length, 4);
  const drawn = new Set(scenes().flatMap(({ plan, P }) => [...dayHTML(plan, P, ALL).rows.matchAll(/class="([^"]*)"/g)].flatMap(([, c]) => c.split(' '))));
  const marks = [...drawn].filter((c) => /^(k-|mk-|t-|s-|b-|over$|dwin$|imp$)/.test(c) && !['s-done', 's-unconfirmed', 's-worth'].includes(c));
  assert.ok(marks.length > 18, marks.join());
  assert.deepEqual(marks.filter((c) => !new RegExp(`class="[^"]*(?<![\\w-])${c}(?![\\w-])`).test(key)), []);
  for (const c of ['f-now', 'f-serve', 'vl now', 'vl serve', 'b-fine', 'off']) assert.ok(key.includes(c), c);
  // Its button on the day bar opens and closes it: it has none of its own.
  assert.doesNotMatch(key, /<button/);
});

test('each pair of bars and each pair of statuses differs in more than its colour', () => {
  const css = readFileSync('css/app.css', 'utf8');
  for (const [sel, shape] of [['.k-rest .dbar', '--dots'], ['.k-wash .dbar', 'dashed'], ['.k-job .dbar', 'dotted'], ['.k-hob .dbar', 'repeating-linear-gradient(0deg'], ['.dbar .over', '--hazard'], ['.k-heat .dbar', 'height: 8px'], ['.k-off .dbar', 'width: 4px']]) {
    const rule = css.split('\n').find((l) => l.startsWith(`${sel} {`));
    assert.ok(rule?.includes(shape), `expected ${sel} to have ${shape}`);
  }
});
