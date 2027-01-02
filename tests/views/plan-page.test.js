// Plan as a page: the lanes as HTML, the sheets a bar opens, and the day bar, the axis and the Next lines around them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute, applyPicks } from '../../js/model/compute.js';
import { setStop, tick, untick } from '../../js/model/progress.js';
import { hm, toMin } from '../../js/model/time.js';
import { axisHTML, dayHTML, keyHTML, mealHTML, mono, nextHTML, planRows, reminderRows, timeWindow } from '../../js/views/plan.js';
import { cookDayHTML } from '../../js/views/cook.js';
import { lanesHTML, ovenSheetHTML, laneRowSheetHTML, barLabel } from '../../js/views/lanes.js';
import { stepSheetHTML } from '../../js/views/sheet.js';
import { t } from '../../js/strings.js';
import { realDay, roasts, christmas, OFF_DAY } from '../helpers.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const count = (html, what) => html.split(what).length - 1;
const BY_OVEN = { planOrder: 'oven', planWindow: 'all' };

test('by oven: Ovens, Hob, By hand and Resting, each bar a button with everything the lane shows in its label', () => {
  const day = realDay(), P = day.at('13:20'), html = dayHTML(day.plan, P, BY_OVEN).rows;
  assert.deepEqual([...html.matchAll(/<h3 class="lhead">([^<]*)/g)].map((m) => m[1]), ['Ovens', 'Hob', 'By hand', 'Resting']);
  const rows = planRows(day.plan, P), timedRows = rows.filter((r) => r.kind !== 'serve' && r.lane !== 'nowhere' && !r.lane?.startsWith('temp:'));
  // One bar for every row that isn't an oven's shelf or heat row, and no ticks.
  assert.equal(count(html, '<button type="button" class="lbar row-btn'), timedRows.length);
  assert.equal(count(html, 'class="tick'), 0);
  assert.match(html, /aria-label="Roast potatoes: roast in hot fat, 13:15 to 14:15, [^"]*oven, [^"]*shelf[^"]*"/);
  assert.match(html, /aria-label="Roast potatoes: peel and cut, \d\d:\d\d to \d\d:\d\d[^"]*"/);
  // The shelf lines, tints and captions say nothing to a screen reader: the label and the oven's sheet do.
  for (const cls of ['ldraw', 'lcaps']) assert.equal(count(html, `class="${cls}" aria-hidden="true"`), count(html, 'class="lane ovenlane'));
  // An oven's name, and the rest of its lane, open its sheet.
  for (const o of P.kitchen.ovens.filter((x) => html.includes(`data-id="${x.id}"`))) assert.equal(count(html, `data-act="ovensheet" data-id="${o.id}"`), 2, o.name);
});

test('by oven: a bar says its status in words, with its badge before its name', () => {
  const day = realDay(), plan = day.plan;
  // Nothing ticked by 13:20: the turkey is assumed started, and says so.
  const P = day.at('13:20'), rows = planRows(plan, P), turkey = rows.find((r) => r.food === 'Turkey' && r.kind === 'oven');
  assert.match(barLabel(P, turkey, P.now), /^Turkey: roast, 10:25 to 13:25, .*Not confirmed/);
  const doc = christmas(), wrong = doc.plans.find((p) => p.id === 'wrong'), W = compute(doc, wrong, OFF_DAY), html = dayHTML(wrong, W, BY_OVEN).rows;
  const broken = [...html.matchAll(/<button type="button" class="lbar row-btn k-\w+ s-broken"[^>]*aria-label="([^"]*)"[^>]*>(.*?)<\/button>/g)];
  assert.ok(broken.length > 0);
  for (const [, label, inner] of broken) {
    assert.match(label, /, Broken, /);
    if (/class="l(name|chip)/.test(inner)) assert.match(inner, /class="l(?:word|chip)[^"]*"[^>]*><span class="badge[^"]*b-broken/);
  }
  // On a track too narrow for its name, a broken, late or "Check this" bar still has its badge, alone.
  const narrow = dayHTML(wrong, W, { ...BY_OVEN, trackPx: 150 }).rows;
  const flagged = [...narrow.matchAll(/<button type="button" class="lbar row-btn k-\w+ s-(?:broken|late|worth)[^"]*"[^>]*>(.*?)<\/button>/g)];
  assert.ok(flagged.length > 0);
  for (const [, inner] of flagged) assert.match(inner, /class="badge/);
  assert.match(narrow, /class="l(?:name|chip)[^"]* only"[^>]*>(?:<span class="lword">)?<span class="badge[^>]*>[^<]*<\/span>(?:<\/span>)?<\/span>/);
});

test('by oven: a step with nowhere to go is a by-time row above the lanes, with its "!"', () => {
  const { doc, plan } = roasts([['A', '12:00', '13:00', { cm: 4, minSize: 'small' }], ['Tower', '12:30', '13:00', { cm: 60, minSize: 'small' }]]);
  const P = compute(doc, plan, { today: plan.date, minutes: toMin('11:00') });
  applyPicks(plan, P.picks);
  const html = dayHTML(plan, P, BY_OVEN).rows, [above, lanes] = html.split('<div class="lanes">');
  assert.equal(count(above, 'class="drow k-oven s-broken'), 1);
  assert.match(above, /b-broken/);
  assert.match(text(above), /Tower/);
  assert.doesNotMatch(lanes, /Tower/);
});

/* ---------- a row for each reminder, in "Order by time" only ---------- */

const BY_TIME = { planOrder: 'time', planWindow: 'all' };
const dayRows = (html) => html.split('<div class="drow ').slice(1).map((h) => ({ html: h, kind: h.match(/^k-(\w+)/)[1], status: h.match(/^k-\w+ s-(\w+)/)?.[1] ?? '', start: +h.match(/data-start="(\d+)"/)[1],
  key: h.match(/data-act="bar" data-k="([^"]+)"/)?.[1], id: h.match(/data-act="stop" data-id="([^"]+)"/)?.[1], time: h.match(/<time class="time">([\d:]+)/)[1], text: text('<div class="' + h) }));

test('by time: every reminder has a row at its time, with two stops, where its step is and its mark, and its step\'s bar keeps its dots', () => {
  const day = realDay(), P = day.at('13:20'), all = planRows(day.plan, P), html = dayHTML(day.plan, P, BY_TIME).rows, rows = dayRows(html);
  const { lo, hi } = timeWindow(all, P.now, 'all'), mine = rows.filter((r) => r.kind === 'reminder');
  assert.equal(P.reminders.length, 7);
  assert.deepEqual(mine.map((r) => r.id), [...P.reminders].sort((a, b) => a.at - b.at).map((r) => r.id));
  assert.equal(rows.length, all.length + 7, 'the rows there were, and one for each reminder');
  for (const r of P.reminders) {
    const at = rows.findIndex((x) => x.id === r.id && x.kind === 'reminder'), row = rows[at];
    assert.deepEqual([row.start, row.time, row.key], [r.at, hm(r.at), r.block.key], row.text);
    assert.deepEqual([...row.html.matchAll(/data-to="(\w+)"/g)].map((m) => m[1]), ['notStarted', 'done'], 'two stops');
    assert.match(row.html, new RegExp(`<span class="dtrack"><i class="mk-ck" style="left:clamp\\(6px, ${((r.at - lo) / (hi - lo) * 100).toFixed(3)}%, calc\\(100% - 6px\\)\\)"></i></span></button></div>`), row.text);
    // Among the others at its time.
    assert.ok(rows.slice(0, at).every((x) => x.time <= row.time) && rows.slice(at + 1).every((x) => x.time >= row.time), row.text);
  }
  assert.equal(mine[2].text, '✓ 13:35 Roast potatoes Baste and turn · Single oven, upper shelf');
  assert.equal(mine[5].text, '✓ 15:10 Christmas pudding Top up the water · Standalone hob');
  // Not confirmed, it reads as any one-tap row does; said "Not started" after its time, it is late.
  assert.deepEqual(mine.slice(0, 2).map((r) => [r.status, r.text]), [['unconfirmed', '✓ 11:25 ? Turkey Not confirmed · assumed finished Baste · Double oven, lower shelf'], ['unconfirmed', '✓ 12:25 ? Turkey Not confirmed · assumed finished Baste · Double oven, lower shelf']]);
  untick(day.plan, P, mine[1].id, 'notStarted');
  const late = dayRows(dayHTML(day.plan, day.at('13:20'), BY_TIME).rows).find((r) => r.id === mine[1].id && r.kind === 'reminder');
  assert.deepEqual([late.status, late.text], ['late', '✓ 12:25 ? Turkey Should have been finished at 12:25 Baste · Double oven, lower shelf']);
  // Each step's bar has a dot for each of its reminders, as it had.
  for (const step of all.filter((r) => r.reminders?.length)) {
    const bar = rows.find((r) => r.key === step.key && r.kind !== 'reminder');
    assert.equal(count(bar.html, '<i class="mk-ck" style="left:'), step.reminders.length, step.title);
    assert.equal(count(bar.html, 'title="'), step.reminders.length, step.title);
  }
  assert.equal(count(html, '<i class="mk-ck"'), 14, 'seven dots and seven marks');
});

const lineOf = (row, cls) => text(row.html.match(new RegExp(`<span class="${cls}">(.*?)</span>(?=<span class="d|</span><span class="dtrack">)`))?.[1] ?? '');
const stopsName = (html) => html.match(/role="group" aria-label="([^"]+)"/)[1];

test('by time: a reminder\'s row reads as the rows around it: its step\'s title, then the reminder as typed and where its step is', () => {
  const day = realDay(), P = day.at('13:20'), rows = dayRows(dayHTML(day.plan, P, BY_TIME).rows), mine = rows.filter((r) => r.kind === 'reminder');
  assert.deepEqual(mine.map((r) => [r.time, lineOf(r, 'dtitle'), lineOf(r, 'dsub')]), [
    ['11:25', '? Turkey', 'Baste · Double oven, lower shelf'], ['12:25', '? Turkey', 'Baste · Double oven, lower shelf'],
    ['13:35', 'Roast potatoes', 'Baste and turn · Single oven, upper shelf'], ['13:55', 'Roast potatoes', 'Baste and turn · Single oven, upper shelf'],
    ['14:17', 'Sprouts', 'Shake · Double oven, upper shelf'],
    // A hob step's: the zone it is on.
    ['15:10', 'Christmas pudding', 'Top up the water · Standalone hob'], ['15:50', 'Christmas pudding', 'Top up the water · Standalone hob']]);
  // The top line is the one its step's own row has, whatever that is.
  for (const r of mine) assert.equal(lineOf(r, 'dtitle').replace(/^\? /, ''), lineOf(rows.find((x) => x.key === r.key && x.kind !== 'reminder'), 'dtitle').replace(/^\? /, ''), r.text);
  // Its stops go by the name it has everywhere else, and cook mode's row for the same reminder reads as it did.
  assert.deepEqual(mine.map((r) => stopsName(r.html)), ['Turkey: baste', 'Turkey: baste', 'Roast potatoes: baste and turn', 'Roast potatoes: baste and turn', 'Sprouts: shake', 'Christmas pudding: top up the water', 'Christmas pudding: top up the water']);
  const cook = cookDayHTML(day.plan, P, { showing: true }).rows.split('<li class="ckrow ').slice(1).filter((h) => h.startsWith('k-reminder')).map((h) => [text('<li class="' + h), stopsName(h)]);
  assert.deepEqual(cook, [['✓ 11:25 Turkey: baste Double oven, lower shelf', 'Turkey: baste'], ['✓ 12:25 Turkey: baste Double oven, lower shelf', 'Turkey: baste'],
    ['✓ 13:35 Roast potatoes: baste and turn Single oven, upper shelf', 'Roast potatoes: baste and turn'], ['✓ 13:55 Roast potatoes: baste and turn Single oven, upper shelf', 'Roast potatoes: baste and turn'],
    ['✓ 14:17 Sprouts: shake Double oven, upper shelf', 'Sprouts: shake'],
    ['✓ 15:10 Christmas pudding: top up the water Standalone hob', 'Christmas pudding: top up the water'], ['✓ 15:50 Christmas pudding: top up the water Standalone hob', 'Christmas pudding: top up the water']]);
  assert.deepEqual(reminderRows(P).map((r) => [r.name, r.detail]), P.reminders.map((r, n) => [r.text, cook[n][0].slice(`✓ ${hm(r.at)} ${r.text} `.length)]));
});

test('by time: a reminder with no name says "Check", and one whose step has nowhere says the reminder alone', () => {
  const day = realDay(), kitchen = day.doc.kitchens.find((k) => k.id === day.plan.kitchenId);
  day.block(day.at('13:20'), 'Sprouts', null, 'oven').step.reminders[0].label = '';
  const named = dayRows(dayHTML(day.plan, day.at('13:20'), BY_TIME).rows).find((r) => r.kind === 'reminder' && r.time === '14:17');
  assert.deepEqual([lineOf(named, 'dtitle'), lineOf(named, 'dsub'), stopsName(named.html)], ['Sprouts', 'Check · Double oven, upper shelf', 'Sprouts: check']);
  // No oven for any roast, and no zone on the hob: nowhere to say, and no " · " left hanging.
  kitchen.ovens = [];
  kitchen.hobZones = [];
  const P = day.at('13:20'), mine = dayRows(dayHTML(day.plan, P, BY_TIME).rows).filter((r) => r.kind === 'reminder');
  assert.equal(mine.length, 7);
  assert.deepEqual([...new Set(mine.map((r) => `${lineOf(r, 'dtitle').replace(/^\? /, '')} / ${lineOf(r, 'dsub')}`))], ['Turkey / Baste', 'Roast potatoes / Baste and turn', 'Sprouts / Check', 'Christmas pudding / Top up the water']);
  assert.ok(reminderRows(P).every((r) => r.detail === '' && !r.sub.includes('·')));
});

test('by time: in "Show next 4 hours" a reminder outside the window has its row and no mark, and off the plan\'s day its stops are off', () => {
  const day = realDay(), P = day.at('13:20'), rows = dayRows(dayHTML(day.plan, P, { planOrder: 'time', planWindow: 'near' }).rows).filter((r) => r.kind === 'reminder');
  const { lo, hi } = timeWindow(planRows(day.plan, P), P.now, 'near');
  assert.deepEqual([hm(lo), hm(hi)], ['12:00', '16:00']);
  assert.equal(rows.length, 7);
  for (const r of rows) assert.equal(count(r.html, 'class="mk-ck"'), r.start >= lo && r.start <= hi ? 1 : 0, r.text);
  assert.match(rows[0].html, /<span class="dtrack"><\/span>/);
  // The window is the one the other rows give: a reminder is inside its step, and widens nothing.
  const whole = timeWindow(planRows(day.plan, P), P.now, 'all');
  assert.deepEqual(timeWindow([...planRows(day.plan, P), ...reminderRows(P)], P.now, 'all'), whole);
  const doc = christmas(), away = doc.plans.find((p) => p.id === 'xmas-away'), off = compute(doc, away, OFF_DAY);
  assert.equal(off.now, null);
  const there = dayRows(dayHTML(away, off, BY_TIME).rows).filter((r) => r.kind === 'reminder');
  assert.equal(there.length, 4);
  for (const r of there) assert.ok(count(r.html, ' disabled>') === 2 && count(r.html, 'class="mk-ck"') === 1 && r.status === '', r.text);
});

test('by oven: a plan with reminders has no row, lane or mark for them: the lanes are drawn from planRows(), which has none', () => {
  const day = realDay(), P = day.at('13:20'), rows = planRows(day.plan, P);
  assert.equal(P.reminders.length, 7);
  assert.ok(!rows.some((r) => r.kind === 'reminder' || String(r.tick).startsWith('check:')));
  for (const planWindow of ['all', 'near']) {
    const html = dayHTML(day.plan, P, { planOrder: 'oven', planWindow }).rows, { lo, hi } = timeWindow(rows, P.now, planWindow);
    // The whole of it: the lanes from planRows(), and the lines.
    const lanes = lanesHTML(day.plan, P, rows, { lo, hi, px: 1150, measure: undefined, above: 0 });
    assert.ok(html.startsWith(lanes + '<div class="vlines">'), planWindow);
    assert.doesNotMatch(html, /k-reminder|data-id="check:/);
    // A dot on a step's bar for each reminder in the window, and nothing else of them.
    const inside = rows.flatMap((r) => r.reminders || []).filter((c) => c.at > lo && c.at < hi).length;
    assert.equal(count(html, '<i class="mk-ck"'), inside, planWindow);
  }
});

test('a step\'s sheet on Plan starts with its row, then its stops with their words, then has what it had', () => {
  const day = realDay(), P = day.at('13:20'), rows = planRows(day.plan, P), row = rows.find((r) => r.name === 'Roast potatoes: roast in hot fat');
  const sheet = stepSheetHTML(P, row.key, { row });
  assert.match(sheet, /^<div class="shead"><div class="srow k-oven[^"]* top"><span class="dl">.*?<\/span><span class="stops worded" role="group" aria-label="Roast potatoes: roast in hot fat">/);
  assert.match(text(sheet), /^13:15 .*Roast potatoes .*Roast in hot fat · .*shelf .* 13:15 – 14:15 Not started Going ✓ Finished Ready at 14:15 Close /);
  assert.equal(count(sheet, 'data-act="stop"'), 3);
  assert.equal(count(sheet, 'id="modalTitle"'), 1);
  for (const has of ['data-act="nudge"', 'class="ready"', 'class="issuelist"', 'class="det"']) assert.ok(sheet.includes(has), has);
  // Cook mode's has its title, then the same stops.
  const cook = stepSheetHTML(P, row.key, { cook: true, row });
  assert.doesNotMatch(cook, /class="shead"|class="srow/);
  assert.match(cook, /<h3 id="modalTitle">/);
  assert.equal(count(cook, 'class="stops worded"'), 1);
});

test('an oven\'s sheet has its shelf and heat rows in time order, each with its stops\' shapes, the action first', () => {
  const day = realDay(), P = day.at('13:20'), rows = planRows(day.plan, P), oven = P.kitchen.ovens.find((o) => rows.filter((r) => r.lane === 'temp:' + o.id).length > 2);
  const sheet = ovenSheetHTML(day.plan, P, rows, oven.id), mine = rows.filter((r) => r.lane === 'temp:' + oven.id);
  assert.match(sheet, new RegExp(`^<div class="shead"><h3 id="modalTitle">${oven.name}</h3><button[^>]*data-act="close"`));
  assert.equal(count(sheet, 'class="srow '), mine.length);
  assert.equal(count(sheet, '<span class="stops two" role="group"'), mine.length);
  assert.equal(count(sheet, 'class="stops worded'), 0);
  assert.deepEqual([...sheet.matchAll(/class="dtitle">(?:<span class="badge[^>]*>.*?<\/span>)?([^<]*)/g)].map((m) => m[1]), mine.map((r) => r.sub));
  assert.match(text(sheet), /Turn on to \d+°C .* goes? in at \d\d:\d\d/);
  assert.equal(ovenSheetHTML(day.plan, P, rows, 'no-such-oven'), null);
});

test('a table job\'s or a wash-up\'s sheet is its row, then its stops with their words', () => {
  const day = realDay(), P = day.at('13:20'), rows = planRows(day.plan, P);
  for (const kind of ['job', 'wash']) {
    const row = rows.find((r) => r.kind === kind), sheet = laneRowSheetHTML(day.plan, P, rows, row.tick);
    assert.match(sheet, /^<div class="shead"><div class="srow/);
    assert.equal(count(sheet, 'class="stops worded'), 1, kind);
    assert.equal(count(sheet, '<button'), kind === 'job' ? 4 : 3, kind + ': its stops, and Close');
    assert.ok(text(sheet).includes(row.title), kind);
  }
  // A step isn't one of these: it has its own sheet.
  assert.equal(laneRowSheetHTML(day.plan, P, rows, rows.find((r) => r.key).tick), null);
});

test('a dotted stop in a sheet says what’s assumed, and a tap on it confirms: nothing asks', () => {
  const day = realDay(), P = day.at('13:20'), rows = planRows(day.plan, P), turkey = rows.find((r) => r.food === 'Turkey' && r.kind === 'oven');
  const sheet = stepSheetHTML(P, turkey.key, { row: turkey });
  assert.match(sheet, /data-to="started" aria-pressed="true" aria-label="Going: not confirmed, assumed started"><i class="mark m-started on imp"/);
  assert.equal(setStop(day.plan, P, turkey.tick, 'started'), 'set');
  assert.deepEqual(day.plan.progress[turkey.tick], { state: 'started', startedAt: turkey.start, doneAt: null });
  // Said, it has the time someone gave under its stops, as the way to change it.
  const after = day.at('13:20'), said = stepSheetHTML(after, turkey.key, { row: planRows(day.plan, after).find((r) => r.key === turkey.key) });
  assert.match(said, /<\/span><p class="saidat">Started <button type="button" class="quiet whenlink" data-act="when" data-id="[^"]+"[^>]*>10:25<\/button> · ready at <button type="button" class="quiet whenlink" data-act="finish" data-id="[^"]+"[^>]*>13:25<\/button><\/p>/);
  assert.doesNotMatch(said, /class="mark [^"]* imp"/);
});

test('any-time jobs are in "could do" with their stops and "(any time)", and not in the day bar', () => {
  const day = realDay(), P = day.at('13:20'), next = nextHTML(day.plan, P);
  const any = P.jobs.filter((j) => j.any);
  assert.ok(any.length > 0);
  const could = next.slice(next.indexOf('class="t cdl"'));
  for (const j of any) assert.match(could, new RegExp(`<span class="anyjob"><span class="stops" role="group" aria-label="${j.job.name}">(<button[^>]*data-act="stop" data-id="${j.job.id}"[^>]*>.*?</button>){3}</span>${j.job.name} <span class="cdby">\\(any time\\)</span>`));
  assert.doesNotMatch(readFileSync('index.html', 'utf8'), /id="anytime"/);
});

test('the day bar: the name is a field, the date is words until tapped, and with none it asks for one', () => {
  const doc = christmas(), plan = doc.plans[0];
  plan.date = '2026-12-25';
  const dated = mealHTML(doc, plan);
  assert.match(dated, /<input class="name" data-plan-field="name"/);
  assert.doesNotMatch(dated, /class="pen"|✎/);
  assert.match(dated, /<button type="button" class="row-btn daydate" data-act="givedate" aria-label="Fri 25 Dec: change the date">Fri 25 Dec<\/button>/);
  assert.match(mealHTML(doc, { ...plan, date: '' }), /<button type="button" class="quiet daydate" data-act="givedate">Date<\/button>/);
  assert.match(mealHTML(doc, plan, { dating: true }), /<input type="date" data-edit="plan" data-id="[^"]*" data-field="date" value="2026-12-25">/);
  // The picker of the other plans comes after the date.
  assert.ok(doc.plans.length > 1);
  assert.ok(dated.indexOf('class="mealpick"') > dated.indexOf('daydate'));
  const page = readFileSync('index.html', 'utf8');
  assert.match(page, /<div class="dayleft"><span id="mealPick"><\/span><a class="btn secondary startcook"[^>]*><\/a><span id="clashNote"><\/span><\/div>/);
  assert.match(page, /<div class="dayright">.*data-act="zoom".*\n.*data-act="order".*\n.*data-act="key" aria-pressed="false" aria-controls="keyBox"/);
});

test('the Key has no close button of its own', () => {
  assert.doesNotMatch(keyHTML(), /<button/);
  assert.match(keyHTML(), /<h3>Key<\/h3>/);
});

// What axisHTML() drew: each flag's box in px, and the hours it kept.
function axis(servedAt, now, lo, hi, px) {
  const { html, tiers } = axisHTML(servedAt.map(toMin), now == null ? null : toMin(now), toMin(lo), toMin(hi), px);
  const flags = [...html.matchAll(/<span class="flag f-(\w+)( left)?" style="left:([\d.]+)%;--tier:(\d)">(.*?)<\/span>/g)].map(([, kind, left, pct, tier, inner]) => {
    const x = pct / 100 * px, w = text(inner).length * 7.8 + 16;
    return { kind, tier: +tier, x, x0: left ? x - w : x, x1: left ? x : x + w };
  });
  const labels = [...html.matchAll(/<time class="time[^"]*" style="left:([\d.]+)%">([\d:]+)/g)].map(([, pct, at]) => ({ at, x: pct / 100 * px }));
  return { flags, labels, tiers, html };
}

test('the axis: no two flags overlap, none is cut off at either end, and an hour a flag\'s line would cross is left out', () => {
  const cases = [];
  for (const px of [250, 330, 520, 640, 900, 1150]) for (const gap of [30, 15]) for (const before of [10, 5, 0, -5]) {
    const first = toMin('14:00'), serves = ['14:00', gap === 30 ? '14:30' : '14:15'], now = first - before, hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    cases.push([serves, hm(now), '11:00', '15:00', px], [serves, hm(now), '13:00', '14:30', px], [serves, hm(now), '13:45', '17:45', px]);
  }
  assert.ok(cases.length > 100);
  for (const c of cases) {
    const { flags, labels, tiers } = axis(...c), px = c[4], where = JSON.stringify(c);
    assert.equal(flags.length, 3, where);
    assert.equal(tiers, Math.max(...flags.map((f) => f.tier)), where);
    for (const f of flags) assert.ok(f.x0 >= -0.01 && f.x1 <= px + 0.01, `${where}: the ${f.kind} flag runs ${f.x0.toFixed(0)} to ${f.x1.toFixed(0)}`);
    for (const a of flags) for (const b of flags) if (a !== b && a.tier === b.tier) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0, `${where}: two flags overlap on tier ${a.tier}`);
    for (const l of labels) for (const f of flags) assert.ok(Math.abs(l.x - f.x) > 20 || l.x >= px - 1, `${where}: ${l.at} is under the ${f.kind} line`);
  }
});

test('the axis: one course and a now far from it need one row of flags, and the last hour is drawn inside the end', () => {
  const calm = axis(['14:30'], '11:45', '10:30', '14:30', 1150);
  assert.equal(calm.tiers, 0);
  assert.deepEqual(calm.flags.map((f) => f.kind), ['now', 'serve']);
  // The serving line is on 14:30, so that hour is left out; 14:00 is the last.
  assert.equal(calm.labels.at(-1).at, '14:00');
  const open = axis(['12:00'], null, '10:30', '14:30', 1150);
  assert.match(open.html, /<time class="time half end" style="left:100.000%">14:30/);
  assert.equal(dayHTML(realDay().plan, realDay().at('13:20'), { planOrder: 'time', planWindow: 'near', trackPx: 500 }).tiers >= 0, true);
});

test('times inside sentences are in the mono face; durations are not', () => {
  assert.equal(mono('Turkey goes in at 10:25'), 'Turkey goes in at <time class="time">10:25</time>');
  assert.equal(mono('20 mins · finished by 9:05'), '20 mins · finished by <time class="time">9:05</time>');
  assert.equal(mono('Roast for 1:5 <b>'), 'Roast for 1:5 &lt;b&gt;');
  const day = realDay(), turkey = planRows(day.plan, day.at('10:25')).find((r) => r.food === 'Turkey' && r.kind === 'oven');
  tick(day.plan, day.at('10:25'), turkey.tick);
  const P = day.at('13:20'), html = dayHTML(day.plan, P, { planOrder: 'time', planWindow: 'all' }).rows;
  // A status line that names a time has it marked up.
  const stats = [...html.matchAll(/class="dstat">(.*?)<\/span>/g)].map((m) => m[1]).filter((s) => /\d\d:\d\d/.test(s));
  assert.ok(stats.length > 0);
  for (const s of stats) assert.equal(text(s.replace(/<time class="time">\d\d:\d\d<\/time>/g, '')).match(/\d\d:\d\d/), null, s);
});

test('lanesHTML draws what the model gives and nothing more: one line, gap and caption for each', () => {
  const { doc, plan } = roasts([['Turkey', '10:00', '13:00', { cm: 20 }], ['Roast potatoes', '13:10', '14:00', { cm: 6 }], ['Parsnips', '13:10', '14:00', { cm: 6 }]]);
  const P = compute(doc, plan, { today: plan.date, minutes: toMin('09:00') });
  applyPicks(plan, P.picks);
  const html = lanesHTML(plan, P, planRows(plan, P), { lo: toMin('09:30'), hi: toMin('14:30'), px: 1000 });
  assert.equal(count(html, 'class="lgap"'), 1);
  assert.equal(count(html, 'class="lsay"'), 1);
  assert.equal(count(html, 'class="ltint"'), 1);
  assert.equal(count(html, 'class="lheat"'), 1);
  assert.deepEqual([...html.matchAll(/class="lcap"[^>]*>([^<]*)/g)].map((m) => m[1]), ['Tall above · 180°C', 'Two shelves', 'off']);
  assert.match(html, /<span class="lname"[^>]*><span class="lword"><b>Turkey<\/b><\/span><small>180°C<\/small><\/span>/);
});

test('"Plan to have this ready:" stands over the four buttons that move a food’s time, and names them as a group', () => {
  const day = realDay(), P = day.at('13:20'), rows = planRows(day.plan, P), sheetOf = (name, opts = {}) => { const row = rows.find((r) => r.name === name); return stepSheetHTML(P, row.key, { row, ...opts }); };
  const group = (sheet) => sheet.match(/<p class="nudgelabel" id="(\w+)">([^<]*)<\/p><div class="nudge" role="group" aria-labelledby="(\w+)">(.*?)<\/div>/);
  const buttons = (html) => [...html.matchAll(/<button type="button" class="btn secondary" data-act="nudge" data-u="[^"]+" data-d="(-?\d+)"( disabled)?>([^<]*)<\/button>/g)].map((m) => [m[3], +m[1], !!m[2]]);
  // The roast potatoes are ready 15 minutes early: every button works.
  const [, id, label, by, inside] = group(sheetOf('Roast potatoes: roast in hot fat'));
  assert.deepEqual([id, label, by], ['nudgeLabel', t('sheet.planReady'), 'nudgeLabel']);
  assert.deepEqual(buttons(inside), [[t('sheet.e15'), 15, false], [t('sheet.e5'), 5, false], [t('sheet.l5'), -5, false], [t('sheet.l15'), -15, false]]);
  assert.deepEqual(['sheet.planReady', 'sheet.e15', 'sheet.e5', 'sheet.l5', 'sheet.l15'].map((k) => t(k)), ['Plan to have this ready:', '15 mins earlier', '5 mins earlier', '5 mins later', '15 mins later']);
  // The pigs in blankets are ready just in time: there is nothing to take back, so "later" is off. The plates are
  // ready 5 minutes early: that much can be taken back, and no more.
  const off = (name) => buttons(group(sheetOf(name))[4]).map((b) => b[2]);
  assert.deepEqual([off('Pigs in blankets: roast'), off('Warm the plates: roast')], [[false, false, true, true], [false, false, false, true]]);
  // The label comes after the line that says when it's ready, and cook mode has neither the label nor the buttons.
  const sheet = sheetOf('Roast potatoes: roast in hot fat');
  assert.ok(sheet.indexOf('class="ready"') < sheet.indexOf('class="nudgelabel"'));
  assert.doesNotMatch(sheetOf('Roast potatoes: roast in hot fat', { cook: true }), /nudge/);
});
