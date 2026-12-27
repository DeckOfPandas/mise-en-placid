// Cook mode: the now column on the left, the day on the right, read from a metre away. Its rows, bars, stops and badges
// are Plan's own (plan.js). Everything here returns HTML but fitColumn(), which measures it.
import { t } from '../strings.js';
import { toMin } from '../model/time.js';
import { whereText } from '../model/events.js';
import { problems } from '../model/fix.js';
import { dueTimes } from '../model/progress.js';
import { badge, barHTML, esc, flagsHTML, markHTML, momentStatus, nextStrip, planRows, rowBadge, rowStatus, stakeText, statusText, stepName, stopsHTML, stopsOf, timed, timeHTML, WHEN, whenLink } from './plan.js';
import { BOT } from './sheet.js';

// The axis: this many minutes back from now, and ahead.
export const BACK = 20, AHEAD = 120;
const MOST_CARDS = 3;

const dayShort = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
// Words that may be cut to one line. A time they end with is kept whole, after the cut, with its full stop if it has
// one. A sentence after that time is spare: it's cut first, from its end, before any of the words ahead of it.
function cuttable(s) {
  const [, first, spare] = s.match(/^(.*? \d\d:\d\d\.) (.+)$/s) || [null, s, ''];
  const [, words, time] = first.match(/^(.*?)((?: at)? \d\d:\d\d\.?)?$/s);
  return `<span class="cut">${esc(words)}</span>${time ? `<span class="keep">${esc(time)}${spare ? ' ' : ''}</span>` : ''}${spare ? `<span class="cut spare">${esc(spare)}</span>` : ''}`;
}
const sentence = (s) => (s && !/[.!?]$/.test(s) ? s + '.' : s);

/* ---------- the now column ---------- */

const band = (inner) => `<div class="ckband lateband">${badge('ask', { big: true })}${inner}</div>`;
const moreLate = (n) => band(`<span class="a">${esc(t('cook.moreLate', { n }))}</span>`);

// One late job: the full card, its stops with their words, or a one-line band, with their shapes only.
function lateHTML(l, P, card) {
  if (card) {
    return `<div class="latecard lateband"><div><p class="latehead">${badge('ask', { big: true })}<b class="ckcaps">${esc(t('day.late'))}</b></p><h3>${esc(l.name)}</h3><p class="d">${esc([l.says, l.note].filter(Boolean).map(sentence).join(' '))}</p></div>${stopsOf(P, l.id, l.name, { words: true })}</div>`;
  }
  return band(`<b class="ckcaps">${esc(t('day.late'))}</b><span class="a">${esc(l.name)}</span>${stopsOf(P, l.id, l.name)}`);
}

// How many aren't confirmed: they're in the list, as its "To confirm" group, and so is the button for all of them.
const unconfirmedHTML = (n) => `<div class="band">${badge('ask', { big: true })}<b>${esc(t('toConfirm.column', { n }))}</b></div>`;

// The broken box, or Placido in its place. Its sentence opens the whole list.
function brokenHTML(P, proposal) {
  const bad = problems(P);
  if (!bad.length) return '';
  if (!proposal) {
    return `<div class="fixbox">${badge('broken', { big: true })}<button type="button" class="row-btn problem" data-act="clashes"><b>${esc(bad[0].msg)}</b>${bad.length > 1 ? ` <span class="more">${esc(t('fix.more', { n: bad.length - 1 }))}</span>` : ''}</button>
      <button class="btn primary fixbtn" type="button" data-act="fixme">${esc(t('fix.button'))}</button></div>`;
  }
  const { head, rest } = proposal.said;
  const acts = proposal.kind === 'none' ? `<button class="btn secondary" type="button" data-act="fixno">${esc(t('fix.ok'))}</button>`
    : `<button class="btn primary" type="button" data-act="fixdo">${esc(t('cook.fixDo'))}</button><button class="btn secondary" type="button" data-act="fixno">${esc(t('fix.no'))}</button>`;
  return `<div class="says" role="status">${BOT}<div class="bubble"><p class="head"><b>${esc(head)}</b></p>${rest ? `<p class="d">${esc(rest)}</p>` : ''}<div class="fixacts">${acts}</div></div></div>`;
}

// A Next card: its time, its name and one line of reason, then its stops with their words across its foot.
const card = ({ key, at, name, reason, stake, stops, tall }) => `<li class="ckcard${stake ? ' stake' : ''}" data-id="${esc(key)}"${tall ? ` style="height:${tall}px"` : ''}><div>${timeHTML(at)}<h3>${esc(name)}</h3>${reason}</div>${stops}</li>`;

// What the cards and bands say about a thing, by its id: food first, then what to do.
function wording(plan, P) {
  const rows = new Map(planRows(plan, P).map((r) => [r.tick, r])), soon = new Map(P.reminders.map((r) => [r.id, r]));
  return (x) => {
    const r = rows.get(x.id), reminder = soon.get(x.id);
    if (reminder) return { name: reminder.text, detail: P.place.get(reminder.block.step.id) ? x.detail : '' };
    if (!r) return { name: x.text, detail: '' };
    if (x.finish) return { name: t(OUT[r.kind] || 'cook.outName', { name: r.food }), detail: r.detail };
    if (r.kind === 'wash') return { name: r.name, detail: r.sub };
    return { name: r.name, detail: r.detail, stat: r.stat, note: r.kind === 'job' ? r.sub : '' };
  };
}

// The Next cards, in order. key: a step may have two, one to start it and one to take it out: that one's stops
// show it going. The first may be a job that's not confirmed, with its dotted stop chosen.
export function cookCards(plan, P) {
  const words = wording(plan, P), { line, next } = nextStrip(plan, P, { ahead: MOST_CARDS, only: (e) => e.id }), cards = [];
  const stops = (id, name) => stopsOf(P, id, name, { words: true });
  if (line) {
    const w = words(line);
    cards.push({ key: line.id, id: line.id, at: line.at, name: w.name, stake: !!line.stake, stops: stops(line.id, w.name),
      reason: `<p class="d why">${badge('ask')}<span>${esc(line.stake ? stakeText(line.stake) : t('status.assumed.' + line.state))}</span></p>` });
  }
  for (const e of next) {
    const w = words(e), key = e.id + (e.finish ? ':out' : '');
    if (cards.some((c) => c.key === key)) continue;
    cards.push({ key, id: e.id, at: e.at, name: w.name, reason: w.detail ? `<p class="d reason">${cuttable(w.detail)}</p>` : '', stops: stops(e.id, w.name) });
  }
  return cards.slice(0, MOST_CARDS);
}

// The cards as they were when something was ticked (held), each as it is now if it's still a card, and otherwise as it
// was, with the stops it has now.
function heldCards(held, fresh, P) {
  return held.map((h) => {
    const same = fresh.find((c) => c.key === h.key);
    if (same && !same.stake === !h.stake) return { ...same, tall: h.tall };
    return { ...h, stake: false, reason: h.stake ? '' : h.reason, stops: stopsOf(P, h.id, h.name, { words: true }) };
  });
}

// The status slot's blocks, from the top: the broken box or Placido, the late jobs, the not-confirmed band. One late job
// with nothing broken has the full card; otherwise each has a band, two at most, and from a third the second band
// counts the rest. key: which block it is, to hold it by. lates: every late job, shown by itself or not.
export function cookSlot(plan, P, proposal = null) {
  const words = wording(plan, P), { late, unticked, line } = nextStrip(plan, P, { ahead: MOST_CARDS, only: (e) => e.id });
  const broken = brokenHTML(P, proposal), blocks = broken ? [{ key: 'broken', html: broken }] : [];
  const lates = late.map((l) => { const w = words(l); return { ...l, name: w.name, says: w.stat || t('status.momentLate', { at: l.at }), note: w.note }; });
  for (const l of lates.slice(0, lates.length > 2 ? 1 : 2)) blocks.push({ key: 'late ' + l.id, late: l, card: !broken && lates.length === 1 });
  if (lates.length > 2) blocks.push({ key: 'more', n: lates.length - 1 });
  if (unticked.length > (line ? 1 : 0)) blocks.push({ key: 'unconfirmed', n: unticked.length });
  return { blocks, lates };
}

// The slot as it was when something was ticked (held), so that nothing in it moves under a finger. A late job that was
// there stays in its place and its shape, with the stops it has now. A block with nothing left to say leaves a gap its
// own height. What's new can't wait: the broken box comes in at the top, a newly late job under the late ones, and the
// not-confirmed band at the foot.
function heldSlot(held, { blocks, lates }) {
  const now = (key) => blocks.find((b) => b.key === key), was = (key) => held.some((h) => h.key === key);
  const shown = held.filter((h) => h.late), unshown = lates.filter((l) => !shown.some((h) => h.late.id === l.id));
  const kept = held.map((h) => {
    if (h.late) return { ...h, late: lates.find((l) => l.id === h.late.id) || { ...h.late, over: false } };
    if (h.key === 'more') return unshown.length ? { ...h, n: unshown.length } : { ...h, gone: true };
    if (h.key === 'unconfirmed') return now(h.key) ? { ...h, n: now(h.key).n } : { ...h, gone: true };
    return now(h.key) || { ...h, gone: true };
  });
  const added = was('more') || !unshown.length ? [] : !shown.length ? blocks.filter((b) => b.late || b.key === 'more')
    : shown.length === 1 && unshown.length === 1 ? [{ key: 'late ' + unshown[0].id, late: unshown[0], card: false }] : [{ key: 'more', n: unshown.length }];
  const foot = kept.findIndex((b) => b.key === 'unconfirmed');
  kept.splice(foot < 0 ? kept.length : foot, 0, ...added);
  if (!was('broken') && now('broken')) kept.unshift(now('broken'));
  if (!was('unconfirmed') && now('unconfirmed')) kept.push(now('unconfirmed'));
  return kept;
}

// tall: the height a held block keeps. The broken box says what it has to, at whatever height that takes.
function slotHTML(b, P) {
  const html = b.gone ? '<div class="ckgap" aria-hidden="true"></div>' : b.html ?? (b.late ? lateHTML(b.late, P, b.card) : b.key === 'more' ? moreLate(b.n) : unconfirmedHTML(b.n));
  return html.replace('<div ', `<div data-id="${esc(b.key)}"${b.tall && (b.gone || !b.html) ? ` style="height:${b.tall}px"` : ''} `);
}

// awake: false once the browser has refused to keep the screen on. held: the slot's blocks and the cards from when
// something was ticked, each with its height (tall): until they're let go none of them goes, so none moves under a finger.
export function columnHTML(plan, P, { proposal = null, shown = P.now, awake = true, held = null } = {}) {
  const now = P.now, { could } = nextStrip(plan, P, { ahead: MOST_CARDS, only: (e) => e.id });
  const live = cookSlot(plan, P, proposal), slot = (held?.slot ? heldSlot(held.slot, live) : live.blocks).map((b) => slotHTML(b, P)).join('');

  const fresh = cookCards(plan, P), cards = (held?.cards ? heldCards(held.cards, fresh, P) : fresh).map(card);

  const ahead = [...could.map((b) => `<button type="button" class="row-btn" data-act="bar" data-k="${esc(b.key)}"><b>${esc(stepName(b))}</b> ${timed('day.by', { at: b.latest })}</button>`).slice(0, 1),
    ...P.jobs.filter((j) => j.any && j.state !== 'done' && now != null).map((j) => `<button type="button" class="row-btn" data-act="row" data-id="${esc(j.job.id)}"><b>${esc(j.job.name)}</b> ${esc(t('cook.anytime'))}</button>`)];
  const course = nextCourse(plan, now);

  return `<div class="cktop"><span class="cklogo">${BOT}<span class="ckwm"><b>${esc(t('app.wordmarkA'))}</b><span>${esc(t('app.wordmarkB'))}</span></span></span><span class="cc">${timeHTML(shown, 'colon')}</span></div>
    <div class="ckcontrols">${plan.rehearsalTime != null ? `<span class="rehearsal">${esc(t('cook.rehearsal'))}</span>` : ''}<a class="btn secondary" href="#plan">${esc(t('cook.exit'))}</a><button type="button" class="btn secondary" data-act="cookkey">${esc(t('key.button'))}</button></div>
    ${awake ? '' : `<p class="d asleep">${esc(t('cook.asleep'))}</p>`}
    ${now == null ? `<div class="notday"><p>${esc(plan.date ? t('cook.notToday', { date: dayShort(plan.date) }) : t('cook.notTodayNoDate'))}</p><div class="notdayacts">${plan.date ? '' : `<button type="button" class="btn primary" data-act="today">${esc(t('cook.today'))}</button>`}<button type="button" class="btn secondary" data-act="realtime">${esc(t('cook.rehearse'))}</button></div></div>` : ''}
    ${slot ? `<div class="ckslot">${slot}</div>` : ''}
    <section class="cknext" aria-live="polite"><h2 class="ckcaps">${esc(t('cook.next'))}</h2>${cards.length ? `<ol>${cards.join('')}</ol>` : `<p class="ckdone">${esc(t('day.done'))}</p>`}</section>
    ${ahead.length ? `<section class="ckcould"><h2 class="ckcaps">${esc(t('day.could'))}</h2>${ahead.join('')}</section>` : ''}
    ${course ? `<div class="ckserve"><b>${esc(t('moment.served', { course: course.name }))}</b>${timeHTML(toMin(course.servedAt))}</div>` : ''}`;
}

// What gives way when the column is full: cards from the last, never the first, then "could do" from its last line.
// If one card is still too many, words are cut to one line, in this order and only as far as they must be: the card's
// reason, its title, the late bands'. Returns how many pixels too tall it still is. roomy: nothing has to give way.
const TRIMS = ['trim-reason', 'trim-title', 'trim-late'];
export function fitColumn(col, roomy = false) {
  col.classList.remove(...TRIMS);
  const cards = [...col.querySelectorAll('.ckcard')], could = col.querySelector('.ckcould'), lines = could ? [...could.querySelectorAll('button')] : [];
  for (const el of [...cards, ...lines, ...(could ? [could] : [])]) el.hidden = false;
  if (roomy) return 0;
  const foot = parseFloat(getComputedStyle(col).paddingBottom);
  const over = () => Math.ceil(col.lastElementChild.getBoundingClientRect().bottom - (col.getBoundingClientRect().bottom - foot) - 0.5);
  if (could) could.hidden = true;
  for (let n = cards.length - 1; n > 0 && over() > 0; n--) cards[n].hidden = true;
  for (const trim of TRIMS) if (over() > 0) col.classList.add(trim);
  const left = over();
  if (!could || left > 0) return Math.max(0, left);
  could.hidden = false;
  for (let n = lines.length - 1; n >= 0 && over() > 0; n--) { if (n) lines[n].hidden = true; else could.hidden = true; }
  return 0;
}

/* ---------- the day ---------- */

export const nextCourse = (plan, now) => plan.courses.filter((c) => toMin(c.servedAt) != null && (now == null || toMin(c.servedAt) >= now))
  .sort((a, b) => toMin(a.servedAt) - toMin(b.servedAt))[0] || null;

const isDone = (r) => r.state === 'done';

// A reminder has a row only while it's not confirmed: in the "To confirm" group, or held from when it was there.
const reminderRows = (P, hold) => P.reminders.filter((r) => r.unconfirmed || hold?.has(r.id)).map((r) => {
  const p = P.place.get(r.block.step.id);
  return { kind: 'reminder', tick: r.id, key: r.block.key, name: r.text, title: r.text, detail: p ? whereText(p) : '', due: r.due, start: r.at, end: r.at,
    moment: true, said: null, state: r.state, implicit: r.implicit, unconfirmed: r.unconfirmed, late: r.late, stat: momentStatus(r) };
});

// The day's rows, and which of them are folded away. First the "To confirm" group (grouped): on the day itself, every
// row that's not confirmed, in time order, in view until someone confirms or answers it. Then the rest, in the order
// of the plan's times. Only what's finished and confirmed folds.
// hold: a Map of id to row, the list as it was when something was ticked: until it's let go nothing moves, folds or
// changes group, and what the plan no longer needs, such as heating an oven that's now on already, stays with its
// stops off. showing: the fold is open.
// before: the plan and P from before a fix that's only proposed. They set the order, so that previewing it moves no row.
export function cookRows(plan, P, { hold = null, showing = false, before = null } = {}) {
  const rows = [...planRows(plan, P).filter((r) => r.tick), ...reminderRows(P, hold)];
  const spots = new Map([...(hold?.keys() || [])].map((id, i) => [id, i])), old = before && dueTimes(before.P);
  const place = (r) => old?.get(r.tick) ?? r.due;
  const still = new Set(rows.map((r) => r.tick));
  for (const [id, r] of hold || []) if (!still.has(id)) rows.push({ ...r, gone: true });
  for (const r of rows) r.grouped = hold ? !!hold.get(r.tick)?.grouped : !!r.unconfirmed;
  const spot = (r) => spots.get(r.tick) ?? spots.size;
  // By name at the same time, because the order they come in changes with what's ticked; but an oven's shelves
  // row comes before its turn up or down.
  const named = (r) => (r.kind === 'setup' ? r.title + ': 0' : r.kind === 'heat' ? r.title + ': 1' : r.name);
  rows.sort((a, b) => spot(a) - spot(b) || b.grouped - a.grouped || place(a) - place(b) || named(a).localeCompare(named(b)));
  const folds = (r) => isDone(r) && !r.unconfirmed && !r.grouped && !hold?.has(r.tick);
  return { rows: showing ? rows : rows.filter((r) => !folds(r)), folded: rows.filter(folds) };
}

const IN_OVEN = new Set(['oven', 'grill', 'microwave']);
const OUT = { grill: 'cook.outGrill', microwave: 'cook.outMicrowave' };

// What's under a row's title: one line, about its one status if it has one. A row in the "To confirm" group says
// what any row does: its header and its dotted stop say the rest. A time someone gave is marked (WHEN), to be the
// link that changes it.
function lineOf(r, status, { was, stays, oven }) {
  if (was != null) return t('cook.was', { at: was }) + (oven ? ' · ' + r.detail : '');
  if (status === 'late' || (status === 'unconfirmed' && !r.grouped) || (status === 'broken' && !stays)) return statusText(r, status);
  const started = r.said?.state === 'started' && !stays ? t('cook.startedAt', { at: r.said.at }, WHEN) : '';
  if (r.state === 'done') return r.unconfirmed ? [started, r.detail].filter(Boolean).join(' · ') : r.said ? t('status.done', { at: r.said.at }, WHEN) : r.stat;
  if (r.state === 'started') {
    const ends = t(IN_OVEN.has(r.kind) ? 'cook.outAt' : 'cook.doneAt', { at: r.end });
    return [started, started ? ends.toLowerCase() : ends, stays ? t('cook.stays') : r.kind === 'rest' || r.kind === 'handsOn' || r.kind === 'job' ? '' : r.detail].filter(Boolean).join(' · ');
  }
  return r.detail;
}

// A row's line of detail. A time someone gave comes first and is never cut: it's the link that changes it, with
// room around it to tap. The rest may be cut to the line.
function detailHTML(says, r) {
  const [, lead, rest] = says.match(/^([^\u0001]*\u0001[^\u0002]*\u0002)(.*)$/s) || [null, '', says];
  const link = lead && `<span class="keep">${whenLink(esc(lead), r.tick, t('when.' + r.said.state, { at: r.said.at }))}${rest.startsWith(' ') ? ' ' : ''}</span>`;
  return link + (rest.trim() ? cuttable(rest.trimStart()) : '');
}

// before: see cookRows(). due: when what a fix moved was due before it, while it can be undone. width: the axis,
// in pixels. undo: the Undo line or the "when" line, which takes the last line's place. when: the id of the job the
// "when" line is about.
export function cookDayHTML(plan, P, { hold = null, showing = false, before = null, due = null, width = 480, undo = '', when = null } = {}) {
  const now = P.now, old = before ? dueTimes(before.P) : due && new Map(Object.entries(due));
  const { rows, folded } = cookRows(plan, P, { hold, showing, before });
  const from = now ?? Math.min(...rows.map((r) => r.due), ...plan.courses.map((c) => toMin(c.servedAt)).filter((m) => m != null));
  const lo = (Number.isFinite(from) ? from : 12 * 60) - BACK, span = BACK + AHEAD, hi = lo + span;
  const at = (m) => (m - lo) / span * 100, pct = (m) => at(m).toFixed(3) + '%', inside = (m) => m >= lo && m <= hi;
  const places = before && new Map(planRows(before.plan, before.P).map((r) => [r.tick, r]));

  // The row's title opens its sheet from anywhere on the row; its stops and its time link sit above that.
  const rowHTML = (r) => {
    const status = rowStatus(r, now), then = old?.get(r.tick), toConfirm = r.grouped && r.unconfirmed;
    const was = r.state === 'notStarted' && !r.late && then != null && then !== r.due ? then : null;
    const stays = !!before && r.state === 'started';
    const says = lineOf(r, status, { was, stays, oven: IN_OVEN.has(r.kind) && !!places && places.get(r.tick)?.detail !== r.detail });
    const cut = [r.start < lo && r.end > lo ? ' cut-l' : '', r.end > hi && r.start < hi ? ' cut-r' : ''].join('');
    const act = r.key ? `data-act="bar" data-k="${esc(r.key)}"` : `data-act="row" data-id="${esc(r.tick)}"`;
    // A reminder's mark is the dot it has on its step's bar, at its time.
    const bar = r.kind === 'reminder' ? `<i class="mk-ck" style="left:${pct(r.due)}"></i>` : barHTML(r, pct, span, lo, before && was != null ? places.get(r.tick)?.start : null);
    return `<li class="ckrow k-${r.kind}${status ? ' s-' + status : ''}${toConfirm ? ' toconfirm' : ''}${when === r.tick ? ' s-when' : ''}" data-id="${esc(r.tick)}" data-due="${r.due}"${hold?.get(r.tick)?.tall ? ` style="height:${hold.get(r.tick).tall}px"` : ''}>`
      + `${stopsHTML({ ...r, id: r.tick }, r.name, r.gone ? null : now)}${timeHTML(r.due)}`
      + `<div class="ckmain"><span class="cklabel"><button type="button" class="row-btn ckopen" ${act}><span class="cktitle">${toConfirm ? '' : rowBadge(status)}${esc(r.name)}</span></button>`
      + `${says ? `<span class="d">${detailHTML(says, r)}</span>` : ''}</span>`
      + `<span class="dtrack${cut}">${bar}</span></div></li>`;
  };
  // Each list has a name of its own, so that a redraw changes its rows and never swaps the whole list, which would
  // lose the place it's scrolled to.
  const list = (some, id, cls = '') => (some.length ? `<ol id="${id}" class="cklist${cls}">${some.map(rowHTML).join('')}</ol>` : '');

  // The "To confirm" group: its header counts every job that's not confirmed, since the first of them was due, and has
  // the one button for them all. While the list is held the header keeps its place, with nothing left to say.
  const group = rows.filter((r) => r.grouped), open = rows.filter((r) => r.unconfirmed && !r.gone);
  const head = !group.length ? '' : !open.length ? '<div id="ckGroup" class="ckgroup" aria-hidden="true"></div>'
    : `<div id="ckGroup" class="ckgroup">${badge('ask', { big: true })}<b>${timed('toConfirm.head', { n: open.length, at: Math.min(...open.map((r) => r.due)) })}</b>`
      + `<button type="button" class="btn secondary" data-act="confirmall">${esc(t('toConfirm.all', { n: open.length }))}</button></div>`;

  const fold = folded.length ? `<button type="button" class="row-btn ckfold" data-act="fold" aria-expanded="${showing}">${markHTML('done')}<b>${esc(t('cook.folded', { n: folded.length }))}</b><span>${esc(t(showing ? 'cook.hide' : 'cook.show'))}</span></button>` : '';

  const times = (p) => [...new Set(p.courses.map((c) => toMin(c.servedAt)).filter((m) => m != null && inside(m)))];
  const serves = times(plan), gone = before ? times(before.plan).filter((m) => !serves.includes(m)) : [], fresh = before ? serves.filter((m) => !times(before.plan).includes(m)) : [];
  const size = { now: 52 / width * 100, serve: 128 / width * 100 };
  const standing = serves.filter((m) => !fresh.includes(m));
  // A proposed time hangs a line below the flags, beside the old one that it would replace.
  const low = fresh.map((m) => `<span class="flag f-serve low${at(m) > size.serve ? ' left' : ''}" style="left:${pct(m)}">${timed('day.serveFlag', { at: m })}</span>`).join('');
  const flags = flagsHTML(standing, now, at, size) + (gone.length ? flagsHTML(gone, null, at, size, 'cook.wasFlag').replaceAll('f-serve', 'f-serve gone') : '') + low;
  const near = 26 / width * span, axis = [];
  for (let m = Math.ceil(lo / 30) * 30; m <= hi; m += 30) {
    const hidden = [...serves, ...gone, ...(now == null ? [] : [now])].some((x) => Math.abs(x - m) < near) || fresh.some((x) => m > x - size.serve / 100 * span - near && m < x + near);
    if (m - near >= lo && m + near <= hi && !hidden) axis.push(timeHTML(m).replace('class="time"', `class="time" style="left:${pct(m)}"`));
  }
  const line = (kind, m) => (inside(m) ? `<div class="vl ${kind}" style="left:${pct(m)}"></div>` : '');
  const lines = standing.concat(fresh).map((m) => line('serve', m)).join('') + gone.map((m) => line('serve gone', m)).join('') + (now == null ? '' : line('now', now));

  const course = nextCourse(plan, now), left = planRows(plan, P).filter((r) => r.tick && !isDone(r) && (!course || r.due < toMin(course.servedAt))).length;
  const last = undo || `<span class="togo">${esc(course ? t(left ? 'cook.toGo' : 'cook.noneToGo', { n: left, course: course.name }) : t('cook.toGoEnd', { n: left }))}</span>`;
  return { head: `<h1 class="ckplan">${esc(plan.name)}</h1><div class="ax">${axis.join('')}${flags}</div>`, rows: `${fold}${head}${list(group, 'ckToConfirm', ' toconfirm')}${list(rows.filter((r) => !r.grouped), 'ckRows')}<div class="vlines">${lines}</div>`, last };
}
