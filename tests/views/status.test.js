// Each status has one look, a row shows one, and no status symbol is written outside its badge or tick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { compute } from '../../js/model/compute.js';
import { untick } from '../../js/model/progress.js';
import { hm } from '../../js/model/time.js';
import { badge, clashHTML, dayHTML, keyHTML, nextHTML, planRows, rowStatus, stopsHTML } from '../../js/views/plan.js';
import { fixHTML, noticeHTML, stepSheetHTML, undoHTML, whenHTML } from '../../js/views/sheet.js';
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

test('a row has one status: broken, then late, then not confirmed, then done, then "Check this", then under way', () => {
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
  assert.deepEqual([...new Set(says(day.at('13:20'), day.plan, 'unconfirmed'))].sort(), ['Not confirmed · assumed finished', 'Not confirmed · assumed started']);
  untick(day.plan, day.at('13:06'), id, 'started');
  assert.ok(says(day.at('13:06'), day.plan, 'late').includes('Started 12:55 · should be finished by 13:05'), 'late, though the meal is fine');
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

// A symbol on its own as the whole of some element's words, outside a badge or a stop's mark.
const bare = (html) => html.replace(/<span class="badge [^>]*>[!?✓]<\/span>/g, '').replace(/<i class="mark [^>]*>✓?<\/i>/g, '').match(/<[^>]*>\s*[!?✓✔✗✘❗❓]\s*<[^>]*>|✓|✔/g) || [];

test('no status symbol is drawn outside its badge or its stop', () => {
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
  for (const html of [keyHTML(), undoHTML('Ticked'), whenHTML('Peel', { state: 'done', at: 800, planned: 790 }), noticeHTML({ unread: true, paused: true, cantSave: true })]) assert.deepEqual(bare(html), []);
});

test('the symbols are written once each, in js/views/plan.js, and never in the wording', () => {
  const sources = ['index.html', 'js/app.js', 'js/strings.js', ...readdirSync('js/views').map((f) => `js/views/${f}`)];
  const found = sources.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//') && /[✓✔]|>\s*[!?]\s*</.test(l)).map((l) => `${f}: ${l.trim().split(' = ')[0]}`));
  assert.deepEqual(found, ['js/views/plan.js: const SYMBOLS', 'js/views/plan.js: export const markHTML']);
});

// Each stop of a control as "word, pressed or not, what a screen reader calls it, its mark's classes".
const stopsOf = (x, opts, now = 800) => [...stopsHTML({ id: 'x', ...x }, 'Turkey: roast', now, opts).matchAll(/<button type="button" class="stop( on)?" data-act="stop" data-id="x" data-to="(\w+)" aria-pressed="(\w+)"(?: aria-label="([^"]*)")?( disabled)?><i class="mark ([^"]*)" aria-hidden="true">✓?<\/i>(?:<span>([^<]*)<\/span>)?<\/button>/g)]
  .map(([, on, to, pressed, label, off, mark, word]) => ({ on: !!on, to, pressed, label, off: !!off, mark, word }));

test('the three stops are Not started, Going, Finished in that order, with one chosen: by shape and place, and by name', () => {
  for (const state of ['notStarted', 'started', 'done']) {
    const stops = stopsOf({ state });
    assert.deepEqual(stops.map((s) => s.to), ['notStarted', 'started', 'done']);
    assert.deepEqual(stops.map((s) => s.label), ['Not started', 'Going', 'Finished']);
    assert.deepEqual(stops.map((s) => s.pressed), ['notStarted', 'started', 'done'].map((s) => String(s === state)));
    assert.deepEqual(stops.map((s) => s.mark), ['notStarted', 'started', 'done'].map((s) => `m-${s}${s === state ? ' on' : ''}`));
    assert.ok(stops.every((s) => s.on === (s.to === state) && !s.off && s.word === undefined));
  }
  assert.match(stopsHTML({ id: 'x', state: 'started' }, 'Turkey: roast', 800), /^<span class="stops" role="group" aria-label="Turkey: roast"><button/);
});

test('with words, each stop’s name is its word; a dotted stop, in either form, also says what’s assumed', () => {
  assert.deepEqual(stopsOf({ state: 'started' }, { words: true }).map((s) => [s.word, s.label]), [['Not started', undefined], ['Going', undefined], ['Finished', undefined]]);
  assert.match(stopsHTML({ id: 'x', state: 'started' }, 'Turkey: roast', 800, { words: true }), /^<span class="stops worded" role="group"/);
  for (const words of [false, true]) {
    for (const [x, at, says] of [[{ state: 'started', unconfirmed: true }, 1, 'Going: not confirmed, assumed started'], [{ state: 'done', implicit: true }, 2, 'Finished: not confirmed, assumed finished']]) {
      const stops = stopsOf(x, { words });
      assert.equal(stops[at].label, says);
      assert.equal(stops[at].mark, `m-${x.state} on imp`);
      assert.ok(stops.every((s, i) => i === at || !s.mark.includes('imp')), 'only the chosen stop is dotted');
    }
  }
});

test('a job with no length has two stops, and with no now every stop is off', () => {
  assert.deepEqual(stopsOf({ state: 'done', moment: true }).map((s) => [s.to, s.pressed]), [['notStarted', 'false'], ['done', 'true']]);
  assert.match(stopsHTML({ id: 'x', state: 'done', moment: true }, 'Oven on', 800), /^<span class="stops two"/);
  assert.match(stopsHTML({ id: 'x', state: 'done', moment: true }, 'Oven on', 800, { words: true }), /^<span class="stops worded two"/);
  assert.ok(stopsOf({ state: 'started' }, {}, null).every((s) => s.off));
});

test('the "when" line: the job, when, and earlier times to say instead, with the plan’s own only when it’s earlier', () => {
  const text = (html) => html.replace(/<\/?time[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const says = (when) => { const html = whenHTML('Sprouts: trim and halve', when); return [text(html), [...html.matchAll(/data-act="(\w+)"(?: data-(?:at|d)="(\d+)")?/g)].map(([, act, n]) => (n ? `${act} ${n}` : act))]; };
  assert.deepEqual(says({ state: 'started', at: 820, planned: 790 }), ['✓ Sprouts: trim and halve Started 13:40. Did it start earlier? At 13:10, as planned 5 mins earlier 15 mins earlier Undo', ['whenat 790', 'whenback 5', 'whenback 15', 'undo']]);
  assert.deepEqual(says({ state: 'done', at: 820, planned: 805 })[0], '✓ Sprouts: trim and halve Finished 13:40. Did it finish earlier? At 13:25, as planned 5 mins earlier 15 mins earlier Undo');
  for (const planned of [820, 830, null]) assert.deepEqual(says({ state: 'started', at: 820, planned })[1], ['whenback 5', 'whenback 15', 'undo'], `planned ${planned}`);
  assert.match(whenHTML('Peel', { state: 'started', at: 820, planned: 790 }), /Started <time class="time">13:40<\/time>\. Did it start earlier\?/);
});

test('the Key has every mark the timeline can draw, in four groups', () => {
  const key = keyHTML();
  assert.deepEqual([...key.matchAll(/<h4>([^<]*)/g)].length, 4);
  const drawn = new Set(scenes().flatMap(({ plan, P }) => [...dayHTML(plan, P, ALL).rows.matchAll(/class="([^"]*)"/g)].flatMap(([, c]) => c.split(' '))));
  // A reminder's row (k-reminder) draws the reminder's mark, mk-ck, which the Key has.
  const marks = [...drawn].filter((c) => /^(k-|mk-|t-|s-|b-|over$|dwin$|imp$)/.test(c) && !['s-done', 's-unconfirmed', 's-worth', 'k-reminder'].includes(c));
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
