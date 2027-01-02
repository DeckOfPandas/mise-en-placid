// The Plan page: Next strip, the day's rows on one time axis, and Kit used.
// Cook mode (cook.js) is drawn from the same rows, bars, stops and badges. Everything here returns HTML; app.js puts it in place.
import { t, within } from '../strings.js';
import { hm, toMin } from '../model/time.js';
import { moments, wattsText, whereText, kitOfBlock } from '../model/events.js';
import { inOven } from '../model/planner.js';
import { dueTimes, findTickable, finishOf, FINISH_STEP, isMoment, MOMENT_MINS, STOPS, ticksOf } from '../model/progress.js';
import { problems } from '../model/fix.js';
import { courseOf } from '../model/schedule.js';
import { atStake } from '../model/stake.js';
import { lanesHTML } from './lanes.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Every standalone time of day: mono, at the size of the text it sits with. colon: a class for the colon.
export const timeHTML = (mins, colon = '') => `<time class="time">${colon ? hm(mins).replace(':', `<span class="${colon}">:</span>`) : hm(mins)}</time>`;
// A phrase that isn't a sentence, such as "by 14:05": escaped, with its {…|time} drawn as a time.
// Words that came with their times already in them: each time of day goes in the mono face.
export const mono = (text) => esc(text).replace(/\b\d{1,2}:\d\d\b/g, '<time class="time">$&</time>');
export const timed = (key, vars) => esc(t(key, vars, (m) => `\u0001${hm(m)}\u0002`)).replace(/\u0001(.*?)\u0002/g, '<time class="time">$1</time>');

// The one look for removing anything, on every page. attrs: what it removes.
export const removal = (attrs, label) => `<button type="button" class="quiet" ${attrs}><span aria-hidden="true">✕</span> ${esc(label)}</button>`;
// At the end of a row of a table, where the row says what it is: the "✕" alone, with its words spoken.
export const bareRemoval = (attrs, label) => `<button type="button" class="quiet bare" ${attrs} aria-label="${esc(label)}"><span aria-hidden="true">✕</span></button>`;

// The three badges, and the only place their symbols are written. big: in a box or a band. label: what it says to
// someone who can't see it, where no words beside it do.
const SYMBOLS = { broken: '!', ask: '?', fine: '✓' };
export const badge = (kind, { big = false, label = '' } = {}) => `<span class="badge b-${kind}${big ? ' big' : ''}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${SYMBOLS[kind]}</span>`;
// What an issue on Food or in a step's sheet looks like: its badge, then its words.
export const issueHTML = (i) => `${badge(i.lvl === 'bad' ? 'broken' : 'ask')}<span><span class="vh">${esc(t(i.lvl === 'bad' ? 'planner.clash' : 'planner.check'))}</span>${mono(i.msg)}</span>`;

// The mark of one stop: a ring (not started), a ring half filled (going), a disc with a tick (finished). on: the job is
// there, so it's drawn whole; the others are small and pale. assumed: dotted, because nobody has said so.
export const markHTML = (state, { on = true, assumed = false } = {}) => `<i class="mark m-${state}${on ? ' on' : ''}${assumed ? ' imp' : ''}" aria-hidden="true">${state === 'done' ? '✓' : ''}</i>`;

// The three stops, the one control that ticks a job: Not started, Going, Finished, in that order. A tap on a stop puts the
// job there. x: { id, state, implicit or unconfirmed, moment }. One with no length (moment) has no Going. words: each
// stop's word beside its mark. now: null where there's no now to tick at, so the stops are off.
export function stopsHTML(x, title, now, { words = false } = {}) {
  const assumed = !!(x.implicit || x.unconfirmed);
  const stops = STOPS.filter((s) => !x.moment || s !== 'started').map((s) => {
    const on = s === x.state, name = t('stop.' + s), says = on && assumed ? t('stop.assumed', { stop: name, assumed: t('day.assumed.' + s) }) : name;
    return `<button type="button" class="stop${on ? ' on' : ''}" data-act="stop" data-id="${esc(x.id)}" data-to="${s}" aria-pressed="${on}"${words && says === name ? '' : ` aria-label="${esc(says)}"`}${now == null ? ' disabled' : ''}>`
      + `${markHTML(s, { on, assumed: on && assumed })}${words ? `<span>${esc(name)}</span>` : ''}</button>`;
  });
  return `<span class="stops${words ? ' worded' : ''}${x.moment ? ' two' : ''}" role="group" aria-label="${esc(title)}">${stops.join('')}</span>`;
}
// The stops of a step, job or moment as it is now, by its id. One the plan no longer has can't be ticked.
export function stopsOf(P, id, title, opts) {
  const x = findTickable(P, id);
  return stopsHTML({ id, state: x?.state ?? 'done', implicit: x?.implicit, unconfirmed: x?.unconfirmed, moment: !x || isMoment(x) }, title, x ? P.now : null, opts);
}
// A picture of the control, in the Key. off: not the day itself.
export const stopsPicture = (state, { assumed = false, off = false } = {}) => `<span class="stops pic${off ? ' off' : ''}">`
  + `${STOPS.map((s) => `<span class="stop${s === state ? ' on' : ''}">${markHTML(s, { on: s === state, assumed: assumed && s === state })}</span>`).join('')}</span>`;

// A time someone gave, where it's the way back to the "when" line: marked in the words, then made a link.
export const WHEN = (m) => `\u0001${hm(m)}\u0002`;
export const whenLink = (html, id, label) => html.replace(/\u0001(.*?)\u0002/, (_, time) => `<button type="button" class="quiet whenlink" data-act="when" data-id="${esc(id)}" aria-label="${esc(label)}">${time}</button>`).replace(/[\u0001\u0002]/g, '');
// What someone said of a job, with its time as that link: "Started 13:40" or "Finished 13:55". said: { state, at }.
export const saidHTML = (id, said) => whenLink(esc(t(said.state === 'done' ? 'status.done' : 'cook.startedAt', { at: said.at }, WHEN)), id, t('when.' + said.state, { at: said.at }));

// When an oven step that's going will be ready, in words: "Started 10:30 · ready at 13:30" or, once someone has set
// a finish time, "Started 10:30 · ready at about 13:05 · planned 13:30". f: from finishOf(). started: false leaves
// the start out, and the words then begin with a capital. time, ready, planned: how each of its times is written.
export function readyText(f, { started = true, time = hm, ready = hm, planned = hm } = {}) {
  const says = [started ? t('cook.startedAt', { at: f.started }, time) : '', t(f.set ? 'finish.readyAbout' : 'finish.readyAt', { at: f.at }, ready), f.set ? t('finish.planned', { at: f.planned }, planned) : ''].filter(Boolean).join(' · ');
  return says[0].toUpperCase() + says.slice(1);
}
// The ready time, where it's the way to the control that sets it: marked in the words, then made a link.
export const READY = (m) => `\u0003${hm(m)}\u0004`;
export const readyLink = (html, id, at) => html.replace(/\u0003(.*?)\u0004/, (_, time) => `<button type="button" class="quiet whenlink" data-act="finish" data-id="${esc(id)}" aria-label="${esc(t('finish.link', { at }))}">${time}</button>`).replace(/[\u0003\u0004]/g, '');
// How a finish time compares with the plan's: "As planned", "Planned 13:30 · 25 mins early". short: without the
// plan's time.
export const finishCompare = (f, short = false) => (f.early === 0 ? t('finish.asPlanned')
  : t(`finish.${f.early > 0 ? 'early' : 'late'}${short ? 'Short' : ''}`, { n: Math.abs(f.early), at: f.planned }));
// The two buttons that move a finish time, with the time between them. Read aloud, each says what it does in full.
// "−" is off where it would put the time before now. food: the part's name.
export function finishStepper(id, f, food) {
  const plural = /s$/.test(food);
  const btn = (dir) => `<button type="button" class="btn secondary finstep" data-act="finishstep" data-id="${esc(id)}" data-d="${dir}" aria-label="${esc(t(`finish.${dir < 0 ? 'minus' : 'plus'}Label${plural ? 'Plural' : ''}`, { food }))}"${dir < 0 && f.at - FINISH_STEP < f.least ? ' aria-disabled="true"' : ''}>${esc(t(dir < 0 ? 'finish.minus' : 'finish.plus'))}</button>`;
  return `${btn(-1)}<span class="fintime">${timeHTML(f.at)}</span>${btn(1)}`;
}
// A time that is no link, marked in the same words and then set in the mono face.
export const PLAIN = (m) => `\u0005${hm(m)}\u0006`;
export const plainTimes = (html) => html.replace(/\u0005(.*?)\u0006/g, '<time class="time">$1</time>');
// That line as HTML, with the start (if someone gave it) and the ready time as links.
export const readyHTML = (id, f, said) => plainTimes(readyLink(whenLink(esc(readyText(f, { started: !!said, time: WHEN, ready: READY, planned: PLAIN })), id, said ? t('when.' + said.state, { at: said.at }) : ''), id, f.at));

const stepWord = (s) => s.label || t('step.' + s.kind);
export const stepName = (b) => t('moment.step', { unit: b.unit.title, step: stepWord(b.step) });
const tempShort = (oven, tempC) => oven.kind === 'conventional' ? t('day.tempShortConventional', { c: tempC + 20, t: tempC }) : t('day.tempShort', { t: tempC });

// What a row says under its title when nothing's wrong with it.
function progressText(x, oven, latest, dur) {
  const verb = t(oven ? 'status.out' : 'status.doneVerb');
  if (x.late) return t('status.late', { at: latest });
  if (x.overdue) return t('status.overdue', { from: x.actualStart, verb, at: x.actualStart + dur });
  if (x.state === 'started') return t('status.started', { from: x.actualStart, verb: oven ? verb : t('status.endsVerb'), at: x.end });
  if (x.state === 'done' && !x.implicit) return t('status.done', { at: x.end });
  return '';
}

export const momentStatus = (x) => (x.late ? t('status.momentLate', { at: x.due }) : x.doneAt != null ? t('status.done', { at: x.doneAt }) : '');

// One row per step, oven event, wash, timed job and served course, sorted by start.
export function planRows(plan, P) {
  const broken = new Map(), warn = new Set();
  for (const i of problems(P)) for (const id of i.ids) if (!broken.has(id)) broken.set(id, i);
  for (const i of P.issues) if (i.lvl !== 'bad') for (const id of i.ids) warn.add(id);
  const rows = [], due = dueTimes(P), ticks = ticksOf(plan);
  // What someone has ticked it as, going or finished, and the time they gave: { state, at }. Null where nobody has.
  const said = (id, start, end) => { const x = ticks[id]; return x && !x.assumed && x.state !== 'notStarted' ? { state: x.state, at: x.state === 'done' ? x.doneAt ?? end : x.startedAt ?? start } : null; };
  for (const b of P.blocks) {
    const s = b.step, u = b.unit, p = P.place.get(s.id), fin = finishOf(P, s.id);
    let sub, lane, where, dial = null;
    if (s.kind === 'oven') {
      sub = p ? t('day.ovenSub', { step: stepWord(s), where: whereText(p), temp: tempShort(p.oven, +s.tempC || 0), kit: p.kit.name }) : t('day.ovenNowhere', { step: stepWord(s) });
      lane = p ? `shelf:${p.oven.id}:${p.shelf.id}` : 'nowhere';
      dial = p ? (+s.tempC || 0) + (p.oven.kind === 'conventional' ? 20 : 0) : null;
      where = p ? t('cook.ovenDetail', { where: whereText(p), temp: tempShort(p.oven, +s.tempC || 0), kit: p.kit.name }) : t('cook.ovenNowhere');
    } else if (s.kind === 'grill') {
      where = p ? t('cook.grillDetail', { where: whereText(p), kit: p.kit.name }) : t('cook.grillNowhere');
      sub = t('day.stepSub', { step: stepWord(s), where: p ? where : where.toLowerCase() });
      lane = p ? `shelf:${p.oven.id}:${p.shelf.id}` : 'nowhere';
    } else if (s.kind === 'microwave') {
      where = p ? [p.oven.name, wattsText(p.oven)].filter(Boolean).join(' · ') : t('cook.microwaveNowhere');
      sub = t('day.stepSub', { step: stepWord(s), where: p ? where : where.toLowerCase() });
      lane = p ? 'oven:' + p.oven.id : 'nowhere';
    } else if (s.kind === 'hob') {
      const { zone: h, kit: k } = P.onHob(s);
      sub = t('day.hobSub', { step: stepWord(s), hob: h ? h.name : t('moment.noHob'), kit: k ? ' · ' + within(k.name) : '' });
      lane = 'hob:' + (h?.id ?? '');
      where = sub.slice(stepWord(s).length + 3);
    } else { sub = stepWord(s); lane = 'prep'; where = s.kind === 'rest' ? t('cook.restDetail', { at: b.end }) : t('cook.handsDetail'); }
    rows.push({
      name: stepName(b), detail: where, due: due.get(s.id), dial,
      key: b.key, kind: s.kind, start: b.start, end: b.end, at: b.late ? b.due : b.start,
      food: u.title, title: u.full, sub, lane, tick: s.id, moment: isMoment(b), said: said(s.id, b.start, b.end), state: b.state, implicit: b.implicit, unconfirmed: b.unconfirmed, unfinished: b.unfinished, late: b.late, overdue: b.overdue,
      finish: fin, stat: fin && !b.overdue ? readyText(fin) : progressText(b, inOven(s), b.due, b.dur), over: b.late ? P.now - b.due : b.overdue ? P.now - b.actualStart - b.dur : 0,
      from: b.state === 'notStarted' && !b.late && !b.critical ? b.from : null,
      reminders: P.reminders.filter((r) => r.block === b).map((r) => ({ at: r.at, label: r.reminder.label })),
      broken: broken.get(b.key) || broken.get(u.id), worth: warn.has(b.key) || warn.has(u.id), serve: toMin(courseOf(plan, u.item.courseId)?.servedAt),
    });
  }
  for (const x of P.extras) {
    const own = { due: due.get(x.id), tick: x.id, moment: true, said: x.doneAt == null ? null : said(x.id, x.doneAt, x.doneAt), state: x.state, implicit: x.implicit, unconfirmed: x.unconfirmed, late: x.late, stat: momentStatus(x) };
    if (x.type === 'wash') rows.push({ ...own, kind: 'wash', start: x.at, end: x.end, title: x.text, sub: x.detail, name: x.text, detail: t('cook.washFor', x.needed), lane: 'prep' });
    else if (x.type === 'setup') {
      const sub = t(x.move ? 'day.setupMove' : 'day.setupSet', { setup: x.setup.name });
      rows.push({ ...own, kind: 'setup', start: x.at, end: x.end, title: x.oven.name, sub, name: t('cook.ovenName', { oven: x.oven.name, what: sub[0].toLowerCase() + sub.slice(1) }), detail: x.detail, lane: 'temp:' + x.oven.id, setup: x.setup });
    }
    else {
      const temp = x.tempC != null ? tempShort(x.oven, x.tempC) : '';
      const sub = x.type === 'off' ? t('day.turnOff') : x.type === 'grill' ? t('day.grillOn') : x.type === 'on' ? t('day.turnOn', { temp }) : t(x.up ? 'day.turnUp' : 'day.turnDown', { temp });
      const b = x.type === 'off' ? null : P.blocks.find((y) => x.id.endsWith(':' + y.step.id));
      const detail = b ? t(/s$/.test(b.unit.title) ? 'cook.goIn' : 'cook.goesIn', { unit: b.unit.title, at: b.start }) : '';
      rows.push({ ...own, name: t('cook.ovenName', { oven: x.oven.name, what: sub[0].toLowerCase() + sub.slice(1) }), detail, kind: x.type === 'off' ? 'off' : 'heat', start: x.at, end: x.type === 'off' ? x.at : x.end, title: x.oven.name, sub, lane: 'temp:' + x.oven.id });
    }
  }
  for (const j of P.jobs) {
    if (j.any) continue;
    rows.push({
      name: j.job.name, detail: j.job.note || t('cook.jobDetail', { by: j.by }), due: j.due,
      kind: 'job', start: j.start, end: j.end, at: j.late ? j.latest : j.start, title: j.job.name, sub: j.job.note || '', lane: 'prep',
      tick: j.job.id, moment: isMoment(j), said: said(j.job.id, j.start, j.end), state: j.state, implicit: j.implicit, unconfirmed: j.unconfirmed, unfinished: j.unfinished, late: j.late, overdue: j.overdue,
      stat: progressText({ ...j, actualStart: j.start }, false, j.latest, +j.job.mins || 0),
    });
  }
  for (const c of plan.courses) {
    const at = toMin(c.servedAt);
    if (at != null) rows.push({ kind: 'serve', start: at, end: at, title: t('moment.served', { course: c.name }), sub: '', lane: 'serve' });
  }
  // At one time an oven's shelves row comes before its turn up or down, whichever of the two ends first.
  for (const r of rows) if (r.kind === 'setup') r.order = Math.min(r.end, ...rows.filter((h) => h.kind === 'heat' && h.lane === r.lane && when(h) === when(r)).map((h) => h.end - 0.5));
  return rows.sort(byTime);
}
// A reminder's mark on a row's track, from edge to edge.
export const MARK_PX = 12;
const when = (r) => r.at ?? r.start, byTime = (a, b) => when(a) - when(b) || (a.order ?? a.end) - (b.order ?? b.end);

// A row for each reminder, at its time. Cook mode's list and "Order by time" add them to planRows(): nothing else
// that reads planRows() has them, so a reminder is only a dot on its step's bar in a lane, a sheet and a window's
// limits. key: its step's, so that a tap on the row opens the step's sheet. where: the shelf, the microwave or the
// hob's zone its step is on. name and detail are cook mode's words, and the name its stops go by everywhere. title
// and sub are Plan's: its step's row's title, then the reminder as it was typed and where.
export const reminderRows = (P) => P.reminders.map((r) => {
  const s = r.block.step, p = P.place.get(s.id), where = p ? whereText(p) : (s.kind === 'hob' && P.onHob(s).zone?.name) || '';
  const label = r.reminder.label || t('moment.reminderDefault');
  return { kind: 'reminder', tick: r.id, key: r.block.key, name: r.text, title: r.block.unit.full, detail: where, sub: where ? t('day.stepSub', { step: label, where }) : label, due: r.due, start: r.at, end: r.at,
    moment: true, said: null, state: r.state, implicit: r.implicit, unconfirmed: r.unconfirmed, late: r.late, stat: momentStatus(r) };
});

// A row's one status: the worst of what's true of it. `now` is for the rows with no tick, a course being served.
export function rowStatus(r, now) {
  if (r.broken) return 'broken';
  if (r.late || r.overdue) return 'late';
  if (r.unconfirmed) return 'unconfirmed';
  if (r.state ? r.state === 'done' : now != null && r.end < now) return 'done';
  if (r.worth) return 'worth';
  return r.state === 'started' ? 'underway' : '';
}

export const statusText = (r, status) => (status === 'broken' ? r.over > 0 ? t('status.overdueBy', { n: r.over }) : r.broken.short || r.broken.msg
  : status === 'unconfirmed' ? t('status.assumed.' + r.state) : r.stat);

// "Show next 4 hours" starts at the half hour at or before now − 60, within the plan's range.
export function timeWindow(rows, now, mode) {
  const times = rows.flatMap((r) => [r.start, r.end]);
  if (!times.length) return { lo: 0, hi: 60 };
  let lo = Math.floor(Math.min(...times) / 30) * 30, hi = Math.ceil((Math.max(...times) + 5) / 30) * 30;
  if (mode === 'near' && hi - lo > 240) {
    const a = now ?? lo + 60;
    lo = Math.max(lo, Math.min(Math.floor((a - 60) / 30) * 30, hi - 240));
    hi = lo + 240;
  }
  return { lo, hi: hi > lo ? hi : lo + 60 };
}

// Late first; then the one unconfirmed job that keeps the Next line (`line`), and how many there are in all; then the
// next two moments; then up to three things that could be done now. A job keeps the line for JUST_PASSED minutes after
// it came due. One the meal depends on (stake.js) keeps it until someone answers.
const JUST_PASSED = 15;
// ahead: how many moments. only: which of them count.
export function nextStrip(plan, P, { ahead = 2, only = () => true } = {}) {
  const now = P.now, ev = moments(plan, P).filter(only);
  const still = now == null ? [] : ev.filter((e) => e.slot && e.at < now && now < e.at + MOMENT_MINS);
  const next = [...still, ...(now == null ? ev : ev.filter((e) => e.at >= now)).slice(0, ahead)];
  const verb = (b) => t(inOven(b.step) ? 'status.out' : 'status.doneVerb');
  const timeless = [...P.extras, ...P.reminders];
  const late = [
    ...P.blocks.filter((b) => b.late || b.overdue).map((b) => ({
      id: b.step.id, state: b.state, moment: isMoment(b), at: b.late ? b.due : b.actualStart + b.dur, text: stepName(b), over: b.overdue,
      why: b.late ? t('next.late', { at: b.due }) : t('next.overdue', { verb: verb(b), at: b.actualStart + b.dur }),
    })),
    ...P.jobs.filter((j) => j.late || j.overdue).map((j) => ({
      id: j.job.id, state: j.state, moment: isMoment(j), at: j.late ? j.latest : j.start + (+j.job.mins || 0), text: j.job.name, over: j.overdue,
      why: j.late ? t('next.late', { at: j.latest }) : t('next.overdue', { verb: t('status.doneVerb'), at: j.start + (+j.job.mins || 0) }),
    })),
    ...timeless.filter((x) => x.late).map((x) => ({ id: x.id, state: x.state, moment: true, at: x.due, text: x.text, why: t('next.momentLate', { at: x.due }) })),
  ].sort((a, b) => a.at - b.at);
  const unticked = [
    ...P.blocks.filter((b) => b.unconfirmed).map((b) => ({ id: b.step.id, at: b.unfinished ? b.end : b.start, text: stepName(b), state: b.state, moment: isMoment(b), unfinished: b.unfinished })),
    ...P.jobs.filter((j) => j.unconfirmed).map((j) => ({ id: j.job.id, at: j.unfinished ? j.end : j.start, text: j.job.name, state: j.state, moment: isMoment(j), unfinished: j.unfinished })),
    ...timeless.filter((x) => x.unconfirmed).map((x) => ({ id: x.id, at: x.at, text: x.text, state: x.state, moment: true })),
  ].sort((a, b) => b.at - a.at);
  const stake = unticked.length ? atStake(plan, P) : null, atRisk = stake && unticked.find((u) => u.id === stake.step.step.id);
  const line = atRisk ? { ...atRisk, stake } : unticked.find((u) => now - u.at <= JUST_PASSED);
  const could = couldDo(plan, P).filter((b) => !next.some((e) => e.key === b.key)).slice(0, 3);
  return { late, unticked, line, next, could };
}

// Every step that could be started now, ahead of its time: its window is open, and it's neither started nor late. A
// hands-on one counts only while there's a cook free for it. Soonest deadline first.
export function couldDo(plan, P) {
  const now = P.now, cooks = Math.max(1, +plan.cooks || 1);
  if (now == null) return [];
  const busy = P.blocks.filter((b) => b.step.kind === 'handsOn' && b.state === 'started').length + P.jobs.filter((j) => j.state === 'started').length;
  return P.blocks.filter((b) => b.from != null && !b.critical && b.state === 'notStarted' && !b.late && b.from <= now && now < b.latest && (b.step.kind !== 'handsOn' || busy < cooks))
    .sort((a, b) => a.latest - b.latest);
}

function duration(mins) {
  const h = Math.floor(mins / 60), m = mins % 60, hours = t('next.hours', { n: h });
  return !h ? t('next.mins', { n: m }) : m ? t('next.hoursMins', { hours, mins: t('next.mins', { n: m }) }) : hours;
}

export function stakeText({ course, need, mins, spare, late }) {
  if (need) return t(mins != null ? 'next.needStake' : spare ? 'next.needSpare' : 'next.needSpareNone', { part: need.unit.title, late: duration(mins), spare: duration(spare) });
  if (mins != null) return t('next.stake', { course: course.name, late: duration(mins) });
  return t(`next.spare${late ? 'Later' : ''}${spare ? '' : 'None'}`, { course: course.name, spare: duration(spare) });
}

// What a late step of a part needed for another part's step is late for: stakeText()'s minutes and its name, once
// the step has been answered.
export const lateNeedText = ({ need, mins }) => t('late.need', { part: need.unit.title, late: duration(mins) });

const lateHTML = (l, now) => `<div class="lateband">${badge('ask', { big: true })}<b class="caps">${esc(t('day.late'))}</b><span class="a">${esc(l.text)} <span class="d">${mono(l.why)}</span></span>${stopsHTML(l, l.text, now)}</div>`;

// "The band": how many aren't confirmed, and the one button for all of them. small: a broken box and a late band are showing too.
export const bandHTML = (n, small) => `<div class="band${small ? ' small' : ''}">${badge('ask', { big: true })}<b>${esc(t('day.unconfirmed', { n }))}</b>
    <button type="button" class="btn secondary" data-act="confirmall"${small ? ` aria-label="${esc(t('tick.all'))}"` : ''}>${esc(t(small ? 'tick.allShort' : 'tick.all'))}</button></div>`;

// "The Next line": the one unconfirmed job that keeps the first place.
export const lineHTML = (u, now) => `<div class="nextline${u.stake ? ' stake' : ''}"><span class="t">${timeHTML(u.at)}</span><span class="a">${stopsHTML({ ...u, unconfirmed: true }, u.text, now)}${badge('ask')}${esc(u.text)}
    ${u.stake ? `<span class="d">${esc(stakeText(u.stake))}</span>` : ''}</span></div>`;

// The dot between two jobs in "could do" is inside the last words of the job before it, after a space that can't
// break: a line never starts with it. Each job is an item of a row that wraps, so a dot of its own could.
const CD_DOT = '<span class="cdsep" aria-hidden="true">\u00a0· </span>';

export function nextHTML(plan, P) {
  const { late, unticked, line, next, could } = nextStrip(plan, P);
  let html = late.slice(0, 2).map((l) => lateHTML(l, P.now)).join('');
  if (late.length > 2) html += `<span class="t"></span><span class="d">${esc(t('day.moreLate', { n: late.length - 2 }))}</span>`;
  if (unticked.length > (line ? 1 : 0)) html += bandHTML(unticked.length, late.length > 0 && problems(P).length > 0);
  if (line) html += lineHTML(line, P.now);
  if (next.length) html += next.map((e) => `<span class="t">${timeHTML(e.at)}</span><span class="a">${e.id && P.now != null ? stopsOf(P, e.id, e.text) : ''}${esc(e.text)}${e.by != null ? ` <span class="d">${timed('moment.job', { by: e.by })}</span>` : e.detail ? ` <span class="d">${mono(e.detail)}</span>` : ''}</span>`).join('');
  else if (!late.length && !unticked.length) html += `<span class="t"></span><span class="a">${esc(t('day.done'))}</span>`;
  const any = P.jobs.filter((j) => j.any).map((j) => (dot) => `<span class="anyjob">${stopsHTML({ id: j.job.id, state: j.state, moment: isMoment(j) }, j.job.name, P.now)}${esc(j.job.name)} <span class="cdby">${esc(t('day.anyTime'))}${dot}</span></span>`);
  const steps = could.map((b) => (dot) => `<span>${esc(stepName(b))} <span class="cdby">${timed('day.by', { at: b.latest })}${dot}</span></span>`);
  const jobs = [...steps, ...any];
  if (jobs.length) html += `<span class="t cdl">${esc(t('day.could'))}</span><span class="cd">${jobs.map((job, i) => job(i < jobs.length - 1 ? CD_DOT : '')).join('')}</span>`;
  return html;
}

// A row's bar, with everything drawn on it, on an axis from `lo` for `span` minutes. was: where it was, for a ghost there.
export function barHTML(r, pct, span, lo, was = null) {
  // A microwave bar gives its width to the stylesheet as --w, which draws whole pulses in it. It keeps the 2px other
  // bars give up as a gap: its pulses end in one of their own.
  const share = `${((r.end - r.start) / span * 100).toFixed(3)}%`;
  const width = r.kind === 'serve' || r.kind === 'off' ? '' : r.kind === 'microwave' ? `--w:${share};` : `width:calc(${share} - 2px);`;
  const marks = r.kind === 'oven' || r.kind === 'hob' ? '<i class="mk-in"></i><i class="mk-out"></i>' : '';
  const dots = (r.reminders || []).map((c) => `<i class="mk-ck" style="left:${((c.at - r.start) / Math.max(1, r.end - r.start) * 100).toFixed(2)}%" title="${esc(c.label)} ${hm(c.at)}"></i>`).join('');
  const f = r.from != null ? Math.max(r.from, lo) : null;
  const win = f != null && f < r.start ? `<span class="dwin${r.from >= lo ? ' cap' : ''}" style="left:${pct(f)};width:${((r.start - f) / span * 100).toFixed(3)}%"></span>` : '';
  const past = r.serve != null && r.end > r.serve ? `<i class="over" style="left:${(Math.max(0, r.serve - r.start) / (r.end - r.start) * 100).toFixed(2)}%"></i>` : '';
  const ghost = was == null ? '' : `<span class="dbar ghost" style="left:${pct(was)};${width}"></span>`;
  // A finish time sooner than planned: the bar ends there, over a ghost of the bar the plan had.
  const sooner = r.finish?.set && r.finish.planned > r.end ? `<span class="dbar ghost" style="left:${pct(r.start)};width:calc(${((r.finish.planned - r.start) / span * 100).toFixed(3)}% - 2px);"></span>` : '';
  return `${win}${ghost}${sooner}<span class="dbar" style="left:${pct(r.start)};${width}">${past}${marks}${dots}</span>`;
}

// The badge before a row's title, for its one status.
export const rowBadge = (status) => (status === 'broken' ? badge('broken', { label: t('day.clash') }) : status === 'late' ? badge('ask', { label: t('day.late') })
  : status === 'unconfirmed' ? badge('ask') : status === 'worth' ? badge('ask', { label: t('day.worth') }) : '');

export function rowHTML(r, now, pct, span, lo) {
  const status = rowStatus(r, now), says = statusText(r, status), ico = rowBadge(status);
  const tick = r.tick ? stopsHTML({ ...r, id: r.tick }, r.name ?? r.title, now) : '';
  const open = r.key ? `<button type="button" class="dmain row-btn" data-act="bar" data-k="${esc(r.key)}">` : '<div class="dmain">';
  return `<div class="drow k-${r.kind}${status ? ' s-' + status : ''}" data-start="${r.start}" data-end="${r.end}">${tick}${open}`
    + `<span class="dl"><span class="dt">${timeHTML(r.at ?? r.start)}${r.from != null ? `<small class="dfrom">${timed('day.from', { at: r.from })}</small>` : ''}</span>`
    + `<span class="dtitle">${ico}${esc(r.title)}</span>${says ? `<span class="dstat">${mono(says)}</span>` : ''}${r.sub ? `<span class="dsub">${mono(r.sub)}</span>` : ''}</span>`
    + `<span class="dtrack">${r.kind === 'reminder' ? markAt(r.start, lo, span) : barHTML(r, pct, span, lo)}</span>${r.key ? '</button>' : '</div>'}</div>`;
}
// A reminder's mark on its own row's track: the dot it is on its step's bar, at its time. In the window it is drawn
// whole, however near an edge. With its time outside the window it has none: part of one would show at an edge.
const markAt = (m, lo, span) => (m < lo || m > lo + span ? ''
  : `<i class="mk-ck" style="left:clamp(${MARK_PX / 2}px, ${((m - lo) / span * 100).toFixed(3)}%, calc(100% - ${MARK_PX / 2}px))"></i>`);

// A row as "Order by time" draws it, without its bar: the head of a sheet, and each line of an oven's sheet.
// titled: it heads the sheet, so its title is the sheet's and its stops come under it, with their words.
export function sheetRowHTML(r, now, titled = false) {
  const status = rowStatus(r, now), says = statusText(r, status);
  const stops = r.tick ? stopsHTML({ ...r, id: r.tick }, r.name ?? r.title, now, { words: titled }) : '';
  return `<div class="srow k-${r.kind}${status ? ' s-' + status : ''}${titled ? ' top' : ''}">${titled ? '' : stops}`
    + `<span class="dl"><span class="dt">${timeHTML(r.at ?? r.start)}</span><span class="dtitle"${titled ? ' id="modalTitle"' : ''}>${rowBadge(status)}${esc(r.title)}</span>`
    + `${says ? `<span class="dstat">${mono(says)}</span>` : ''}${r.sub ? `<span class="dsub">${mono(r.sub)}</span>` : ''}</span>${titled ? stops + sheetSaid(r) : ''}</div>`;
}
// Under a sheet's stops: what someone said of the job, with the time they gave as the way to change it.
export const sheetSaid = (r) => (r.tick && r.finish && !r.overdue ? `<p class="saidat">${readyHTML(r.tick, r.finish, r.said)}</p>` : r.tick && r.said ? `<p class="saidat">${saidHTML(r.tick, r.said)}</p>` : '');

// Plan's axis: its half-hours, and a flag at the head of each serving line and of the now line. px: how wide it is.
// No two flags overlap and none runs off either end: a flag goes right of its line, or left, or up a tier. A label
// a flag's line would cross is left out. flush: the first label starts at the axis's edge rather than astride it.
// FLAG_PX: a character of a flag, in the mono face; its padding; between two flags; a label.
const FLAG_PX = { char: 7.8, pad: 16, gap: 2, label: 42, clear: 3 };
export function axisHTML(servedAt, now, lo, hi, px, flush = false) {
  const span = hi - lo, X = (m) => (m - lo) / span * px, pct = (m) => ((m - lo) / span * 100).toFixed(3) + '%';
  const flags = [...(now != null && now >= lo && now <= hi ? [{ kind: 'now', m: now, text: t('day.nowFlag'), html: esc(t('day.nowFlag')) }] : []),
    ...servedAt.filter((m) => m >= lo && m <= hi).sort((a, b) => a - b).map((m) => ({ kind: 'serve', m, text: t('day.serveFlag', { at: m }), html: timed('day.serveFlag', { at: m }) }))];
  const placed = [];
  for (const f of flags) {
    const x = X(f.m), w = f.text.length * FLAG_PX.char + FLAG_PX.pad;
    // A tier nothing is on always has room, so this ends.
    place: for (let tier = 0; ; tier++) for (const left of [false, true]) {
      const x0 = left ? x - w : x, x1 = x0 + w, fits = x0 >= 0 && x1 <= px;
      if ((!fits && tier < 3) || placed.some((p) => p.tier === tier && x0 < p.x1 + FLAG_PX.gap && p.x0 < x1 + FLAG_PX.gap)) continue;
      placed.push({ ...f, x, x0, x1, left, tier });
      break place;
    }
  }
  const labels = [];
  for (let m = lo; m <= hi; m += 30) {
    const x = X(m), end = m + 30 > hi && px - x < FLAG_PX.label / 2, start = flush && m === lo;
    const from = end ? x - FLAG_PX.label : start ? x : x - FLAG_PX.label / 2;
    if (placed.some((p) => p.x > from - FLAG_PX.clear && p.x < from + FLAG_PX.label + FLAG_PX.clear)) continue;
    labels.push(timeHTML(m).replace('class="time"', `class="time${m % 60 ? ' half' : ''}${end ? ' end' : start ? ' start' : ''}" style="left:${pct(m)}"`));
  }
  return { html: labels.join('') + placed.map((p) => `<span class="flag f-${p.kind}${p.left ? ' left' : ''}" style="left:${pct(p.m)};--tier:${p.tier}">${p.html}</span>`).join(''), tiers: Math.max(0, ...placed.map((p) => p.tier)) };
}

// Why no tick can be tapped, when there's no now.
const offHTML = (plan) => `<p class="offnote">${esc(plan.date ? t('day.off', { date: new Date(`${plan.date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) }) : t('day.offNoDate'))}</p>`;

// How wide the track is taken to be when nothing has measured it, and how tall a lane's label is above its lane.
const TRACK = 1150, LABEL_ABOVE = 20;
// The axis, the rows (by time) or the lanes (by oven), and the now and served lines. ui: { planOrder, planWindow,
// trackPx: how wide the track is, measure(text): how wide words are, labelsAbove: lane labels sit over their lanes }.
export function dayHTML(plan, P, ui) {
  const now = P.now, rows = planRows(plan, P);
  const { lo, hi } = timeWindow(rows, now, ui.planWindow);
  const span = hi - lo, pct = (m) => ((m - lo) / span * 100).toFixed(3) + '%';
  let body;
  if (ui.planOrder === 'oven') body = lanesHTML(plan, P, rows, { lo, hi, px: ui.trackPx || TRACK, measure: ui.measure, above: ui.labelsAbove ? LABEL_ABOVE : 0 });
  else body = [...rows, ...reminderRows(P)].sort(byTime).map((r) => rowHTML(r, now, pct, span, lo)).join('');
  const servedAt = [...new Set(plan.courses.map((c) => toMin(c.servedAt)).filter((m) => m != null))];
  const axis = axisHTML(servedAt, now, lo, hi, ui.trackPx || TRACK, !!ui.labelsAbove);
  const served = servedAt.map((m) => `<div class="vl serve" style="left:${pct(m)}"></div>`).join('');
  const nowLine = now != null && now >= lo && now <= hi ? `<div class="vl now" style="left:${pct(now)}"></div>` : '';
  return { axis: axis.html, tiers: axis.tiers, rows: (now == null ? offHTML(plan) : '') + body + `<div class="vlines">${served}${nowLine}</div>`, tickWidth: (30 / span * 100).toFixed(4) + '%' };
}

export function kitUsedHTML(P) {
  const uses = new Map();
  for (const b of P.blocks) {
    const id = kitOfBlock(P, b);
    if (!id) continue;
    if (!uses.has(id)) uses.set(id, []);
    uses.get(id).push(b);
  }
  const list = [...uses].map(([id, bs]) => ({ kit: P.kitById(id), bs: bs.sort((a, b) => a.start - b.start) }))
    .filter((x) => x.kit).sort((a, b) => a.bs[0].start - b.bs[0].start);
  return `<h2>${esc(t('used.title'))}</h2><p class="lead">${esc(t('used.lead'))}</p>`
    + `<ul class="kitlist">${list.map((x) => `<li><b>${esc(x.kit.name)}</b><span class="uses">${x.bs.map((b) => `${esc(b.unit.title)} ${timeHTML(b.start)}–${timeHTML(b.end)}`).join(' · ')}</span></li>`).join('')}</ul>`;
}

export function clashHTML(P) {
  const n = P.issues.filter((i) => i.lvl === 'bad').length;
  return n ? `<a class="btn secondary" href="#food">${badge('broken')}${esc(t('day.clashes', { n }))}</a>` : '';
}

// The plan's day, short: "Fri 25 Dec". A date that isn't one is shown as it's written.
const shortDate = (iso) => { const d = new Date(`${iso}T12:00`); return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''); };

// The plan's name and its date, each edited in place, then the picker of the other plans. dating: the date is being
// edited, so it's a field. With no date it's a link that asks for one.
export function mealHTML(doc, plan, { dating = false } = {}) {
  const others = doc.plans.filter((p) => p.id !== plan.id);
  const date = dating ? `<label class="daydate"><span class="vh">${esc(t('meal.date'))}</span><input type="date" data-edit="plan" data-id="${esc(plan.id)}" data-field="date" value="${esc(plan.date ?? '')}"></label>`
    : plan.date ? `<button type="button" class="row-btn daydate" data-act="givedate" aria-label="${esc(t('meal.dateChange', { date: shortDate(plan.date) }))}">${esc(shortDate(plan.date))}</button>`
      : `<button type="button" class="quiet daydate" data-act="givedate">${esc(t('meal.giveDate'))}</button>`;
  return `<label class="mealtitle" title="${esc(t('meal.rename'))}"><span class="vh">${esc(t('meal.meal'))}</span>`
    + `<input class="name" data-plan-field="name" value="${esc(plan.name)}" placeholder="${esc(t('meal.placeholder'))}"></label>${date}`
    + (others.length ? `<select class="mealpick" data-act-change="switch-plan" aria-label="${esc(t('meal.switch'))}"><option value="" selected disabled>${esc(t('meal.switch'))}</option>`
      + others.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') + '</select>' : '');
}

const swatch = (cls, inner = '') => `<span class="sw ${cls}"><span class="dbar">${inner}</span></span>`;
const IN_OUT = '<i class="mk-in"></i><i class="mk-out"></i>';
const KEY = [
  ['key.bars', [[swatch('k-oven', IN_OUT), 'key.oven'], [swatch('k-grill'), 'key.grill'], [swatch('k-microwave'), 'key.microwave'], [swatch('k-heat'), 'key.heat'], [swatch('k-setup'), 'key.setup'], [swatch('k-off'), 'key.off'], [swatch('k-hob', IN_OUT), 'key.hob'], [swatch('k-handsOn'), 'key.hands'],
    [swatch('k-rest'), 'key.rest'], [swatch('k-wash'), 'key.wash'], [swatch('k-job'), 'key.task'], [swatch('k-serve'), 'key.serveDot'], [swatch('k-oven', '<i class="over" style="left:50%"></i>'), 'key.over'],
    ['<span class="sw k-oven"><span class="dbar ghost"></span><span class="dbar" style="width:60%"><i class="mk-out"></i></span></span>', 'key.sooner']]],
  ['key.marks', [[swatch('k-oven', IN_OUT), 'key.inOut'], [swatch('k-oven', '<i class="mk-ck" style="left:50%"></i>'), 'key.check'],
    ['<span class="sw k-handsOn"><span class="dwin cap" style="left:0;width:55%"></span><span class="dbar" style="left:55%;width:45%"></span></span>', 'key.early']]],
  ['key.states', [[null, 'key.stops'], [stopsPicture('notStarted'), 'stop.notStarted'], [stopsPicture('started'), 'stop.started'], [stopsPicture('done'), 'stop.done'],
    [stopsPicture('started', { assumed: true }), 'key.assumed.started'], [stopsPicture('done', { assumed: true }), 'key.assumed.done'], [stopsPicture('notStarted', { off: true }), 'key.tick.off'],
    [badge('broken'), 'key.broken'], ['<span class="edge s-broken"></span>', 'key.brokenRow'], [badge('ask'), 'key.worth'], [`<span class="edge s-late">${badge('ask')}</span>`, 'key.late'],
    ['<span class="edge s-underway"></span>', 'key.underWay'], [badge('fine'), 'key.fine']]],
  ['key.lines', [[() => `<span class="sw line"><span class="flag f-now">${esc(t('day.nowFlag'))}</span><span class="vl now"></span></span>`, 'key.now'],
    [() => `<span class="sw line"><span class="flag f-serve">${timed('day.serveFlag', { at: 870 })}</span><span class="vl serve"></span></span>`, 'key.serve']]],
];
export const keyHTML = ({ head = true } = {}) => (head ? `<div class="keyhead"><h3>${esc(t('key.button'))}</h3></div>` : '') + '<div class="keygroups">'
  + KEY.map(([title, items]) => `<section><h4>${esc(t(title))}</h4><ul>${items.map(([sw, key]) => (sw == null ? `<li class="note">${esc(t(key))}</li>` : `<li><span class="swatch" aria-hidden="true">${typeof sw === 'function' ? sw() : sw}</span><span>${esc(t(key))}</span></li>`)).join('')}</ul></section>`).join('') + '</div>';
