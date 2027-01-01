// A roast that will be ready early: what Placido asks once a finish time is well before the plan. The longer rest
// is what happens unless serving moves, so every answer is fine; he offers only the ones that can happen, each tried
// as his fix tries one. What he has asked is kept with the step's tick (`asked`), so a rehearsal has its own.
import { t } from '../strings.js';
import { toMin, hm } from './time.js';
import { ticksOf, dueTimes } from './progress.js';
import { courseOf } from './schedule.js';
import { tryServing, timesServing, movedBetween, applyFix, SEARCH_BUDGET } from './fix.js';

// He asks from this many minutes early; asks afresh once the finish time is this far from the one he asked about;
// and asks again this long before an answer's last chance. Serving moves in steps of STEP.
export const ASK_FROM = 15, ASK_AFRESH = 10, AHEAD = 5;
const STEP = 5;
// The answer that brings the rest back to what the roast holds is worth offering only as a move of this much or
// more, and this much or more short of the larger answer beside it.
export const APART = 10;

// The facts about an oven step with a finish time, where only resting is left after it in its part, or null:
// { id, title, plural, sit, at, early, planned, most, now, ideal, course }. planned: the minutes it was to wait
// between coming out and being needed; most: the longest it holds; now: what it will wait as things stand; early:
// now less planned. sit: it has no resting step. ideal: `now` is more than `most`. Null under ASK_FROM minutes early.
export function earlyOf(P, id) {
  const b = P.blocks.find((x) => x.step.id === id);
  if (!b || P.now == null || b.endsAt == null || b.state !== 'started') return null;
  const chain = P.blocks.filter((x) => x.unit === b.unit), after = chain.slice(chain.indexOf(b) + 1);
  if (after.some((x) => x.step.kind !== 'rest')) return null;
  const rests = after.reduce((sum, x) => sum + (x.own ?? x.dur), 0);
  const planned = rests + b.unit.readyEarlyMins, most = rests + b.unit.holdMins, now = b.unit.needed - b.end, early = now - planned;
  if (early < ASK_FROM) return null;
  const title = b.unit.title;
  return { id, title, plural: /s$/.test(title), sit: !after.length, at: b.end, early, planned, most, now, ideal: now > most, course: courseOf(P.plan, b.unit.item.courseId) };
}

// The serving times with the roast's course, and every one after it, `mins` earlier: { courseId: "HH:MM" }. Null
// where that would put the course at or before the one before it.
function servedEarlier(plan, course, mins) {
  const at = toMin(course.servedAt), times = plan.courses.map((c) => toMin(c.servedAt)).filter((m) => m != null);
  const before = Math.max(-Infinity, ...times.filter((m) => m < at));
  if (at == null || at - mins <= before) return null;
  return Object.fromEntries(plan.courses.filter((c) => toMin(c.servedAt) != null && toMin(c.servedAt) >= at).map((c) => [c.id, hm(toMin(c.servedAt) - mins)]));
}

// One serving answer, tried: { kind, mins, rest, served, moved, steps, last, tried }, or null if it can't happen.
// rest: what the roast then waits, read from the plan as tried where the roast's part is needed for a step: that
// step is fitted to the cooks afresh when serving moves, and needn't go `mins` sooner. A move the roast would rest
// no less for is no answer, nor is one that has the step before the roast is ready. served: [{ course, at }], the
// roast's course first. steps: { n, mins }, the largest group of steps that move by as much, as his fix counts
// them. last: its last chance, the minute the first step it moves would have to start, or null if it moves none.
// budget: for placing; the whole of it if left out.
function serving(doc, plan, clock, P, q, mins, budget) {
  const servedAt = servedEarlier(plan, q.course, mins), tried = servedAt && tryServing(doc, plan, P, clock, servedAt, budget);
  if (!tried) return null;
  const roast = tried.P.blocks.find((b) => b.step.id === q.id), rest = roast.unit.need ? roast.unit.needed - roast.end : q.now - mins;
  if (rest < 0 || rest >= q.now) return null;
  const moved = movedBetween(P, tried.P), then = dueTimes(tried.P), steps = new Set(tried.P.blocks.map((b) => b.step.id)), jobs = new Set(P.jobs.map((j) => j.job.id));
  const by = new Map();
  for (const [id, d] of moved) if (!jobs.has(id)) by.set(d, (by.get(d) || 0) + 1);
  const [most] = [...by].sort((a, b) => b[1] - a[1]);
  const starts = [...moved.keys()].filter((id) => steps.has(id)).map((id) => then.get(id));
  const served = plan.courses.filter((c) => servedAt[c.id]).map((c) => ({ course: c, at: toMin(servedAt[c.id]) })).sort((a, b) => (b.course === q.course) - (a.course === q.course));
  return { kind: 'serve', mins, rest, served, steps: most ? { n: most[1], mins: Math.abs(most[0]) } : null, last: starts.length ? Math.min(...starts) : null, tried };
}

// What he offers the first time: the moves, in minutes, the smallest first. The whole way if it can happen, or else
// the largest move in STEPs that can (`atMost`); and before it, where the longer rest is more than the roast holds,
// the smallest move that brings it back to that, if it is APART or more and APART or more short of the other.
// Found with a small placing budget, then tried with the whole of it.
// rests(mins): given where the roast's part is needed for a step and a step of the plan can start early, so what a
// move brings the rest to is known only from the plan as moved: the smallest is then the first, from STEP up, whose
// tried plan gives that rest. It says the rest by the steps' times alone, so only a move that gives it is tried.
function offersOf(q, tries, rests) {
  const can = (mins) => !!tries(mins, SEARCH_BUDGET) && !!tries(mins);
  let top = can(q.early) ? q.early : null, atMost = null;
  for (let m = Math.floor((q.early - 1) / STEP) * STEP; top == null && m >= STEP; m -= STEP) if (can(m)) top = atMost = m;
  let part = q.ideal ? Math.ceil((q.now - q.most) / STEP) * STEP : null;
  if (part != null && rests) for (part = STEP; part <= top - APART && !(rests(part) <= q.most && tries(part, SEARCH_BUDGET)?.rest <= q.most); part += STEP);
  const offers = top == null ? [] : part != null && part >= APART && part <= top - APART && can(part) ? [part, top] : [top];
  return { offers, ...(atMost != null && { atMost }), ...(top == null && { none: true }) };
}

const whole = (x) => Array.isArray(x) ? x.filter(Number.isFinite) : [];

// What Placido asks about one step now, or null: the facts of earlyOf(), and
//   none: true where serving can't move at all: he tells, and there's only "OK";
//   answers: [{ kind: 'rest' }, …serving answers, the smallest move first] otherwise;
//   atMost: the largest move, where serving can't move the whole way and that answer is still offered;
//   last: it's the last chance for the largest answer; later: what "Decide later" will say and do: { goes, mins,
//   again }. goes: the answer that goes with it; again: when he'll ask again, about the answer of `mins`.
// Asking is remembered: the first time, and whenever the finish time has moved ASK_AFRESH minutes from the one he
// asked about (or at all, while his question is open), he works out what to offer and writes it down. So call this
// only when the question can be shown. Answers that can no longer happen are left out; with none left, or once he
// has an answer, he says nothing; put off, he says nothing until it's time to ask again.
export function askAbout(doc, plan, clock, P, id) {
  const q = earlyOf(P, id), tick = q && ticksOf(plan)[id];
  if (!tick) return null;
  const tries = (mins, budget) => serving(doc, plan, clock, P, q, mins, budget);
  // What the roast would wait with serving `mins` sooner, as serving() reads it, or NaN where serving can't be then.
  const rests = (mins) => { const at = servedEarlier(plan, q.course, mins), b = at && timesServing(plan, P, at).find((x) => x.step.id === id); return b ? b.unit.needed - b.end : NaN; };
  const fitted = P.blocks.find((b) => b.step.id === id).unit.need && P.blocks.some((b) => b.step.earliestFrom);
  let a = tick.asked;
  const open = a && !a.answer && !a.later;
  if (!a || typeof a !== 'object' || !Number.isFinite(a.at) || Math.abs(a.at - q.at) >= ASK_AFRESH || (open && a.at !== q.at)) a = tick.asked = { at: q.at, ...offersOf(q, tries, fitted ? rests : null) };
  if (a.answer) return null;
  if (a.none) return { ...q, none: true };
  if (a.later && !(Number.isFinite(a.again) && P.now >= a.again)) return null;
  const serve = whole(a.offers).filter((m) => !(a.gone <= m)).map((m) => tries(m)).filter(Boolean);
  delete a.again;
  if (!serve.length) { a.later = true; return null; }
  delete a.later;
  const top = serve.at(-1), next = serve.at(-2), last = top.last != null && P.now >= top.last - AHEAD, about = last ? next : top;
  return { ...q, answers: [{ kind: 'rest' }, ...serve], atMost: serve.some((x) => x.mins === a.atMost) ? a.atMost : null, last,
    later: { goes: last ? top.mins : null, mins: about?.mins ?? null, again: about?.last != null ? about.last - AHEAD : null } };
}

// Where he asks, he is about to ask about every step earlyOf() has the facts of, and his bubble says what "Resting
// too long" would: P's issues without that one, for the rest after each such step, before he has asked as after.
export function hushRests(P) {
  const his = new Set(P.blocks.filter((b) => b.endsAt != null && earlyOf(P, b.step.id)).map((b) => P.blocks.filter((x) => x.unit === b.unit).at(-1).tooLong).filter(Boolean));
  if (his.size) P.issues = P.issues.filter((i) => !his.has(i));
  return P;
}

// The first question there is to ask, of the oven steps with a finish time: the one that finishes first.
export function question(doc, plan, clock, P) {
  for (const b of P.blocks.filter((x) => x.endsAt != null).sort((x, y) => x.end - y.end)) {
    const q = askAbout(doc, plan, clock, P, b.step.id);
    if (q) return q;
  }
  return null;
}

// An answer to q, which askAbout() gave for this P. which: 'rest' or 'ok', which close the question and move
// nothing; 'later', which puts it off; or the minutes of a serving answer, which moves the plan as Placido's fix
// does, to be undone the same way: undoing it opens the question again. False where q has no such answer.
export function answer(plan, P, q, which) {
  const a = ticksOf(plan)[q.id]?.asked;
  if (!a) return false;
  if (which === 'later') {
    if (!q.later) return false;
    a.later = true;
    if (q.later.goes != null) a.gone = q.later.goes;
    if (q.later.again != null) a.again = q.later.again; else delete a.again;
    return true;
  }
  if (which === 'ok' || which === 'rest') {
    if (which === 'ok' ? !q.none : !q.answers) return false;
    a.answer = which;
    return true;
  }
  const chosen = q.answers?.find((x) => x.kind === 'serve' && x.mins === which);
  if (!chosen) return false;
  ticksOf(chosen.tried.plan)[q.id].asked = { ...a, answer: 'serve' };
  applyFix(plan, chosen.tried, P);
  return true;
}

// His words for q: { head, facts, answers: [{ which, title, line }], later: { label, line }, ok }. A question with
// no answers has `ok`, and its sentence is `facts`. time: how a time of day is written.
export function saidOf(q, plan, time = hm) {
  const at = (m) => time(m), food = q.title, way = q.sit ? 'sit' : 'rest';
  const verb = t('early.' + way), verbs = q.plural ? verb : t('early.' + way + 's');
  const ready = t('early.head', { food, at: q.at, n: q.early }, at);
  const planned = t(q.plural ? 'early.factsPlural' : 'early.facts', { verb, planned: q.planned, most: q.most });
  if (q.none) return { head: ready, facts: t(q.ideal ? 'early.cantIdeal' : 'early.cant', { food, verb, now: q.now, planned: q.planned, most: q.most }), answers: [], later: null, ok: t('early.ok') };
  const many = plan.courses.length > 1, top = q.answers.at(-1);
  const answers = q.answers.map((x) => {
    if (x.kind === 'rest') {
      const still = many ? t('early.stillCourse', { course: q.course.name, at: toMin(q.course.servedAt) }, at) : t('early.still', { at: toMin(q.course.servedAt) }, at);
      return { which: 'rest', title: t(`early.${q.ideal ? 'longerIdeal' : 'longer'}.${way}`, { food }), line: `${still} ${t('early.instead', { food, verbs, now: q.now, planned: q.planned })}` };
    }
    const [first, ...others] = x.served;
    const line = [many ? t('early.serveCourse', { course: first.course.name, at: first.at }, at) : t('early.serveAt', { at: first.at }, at),
      ...others.map((o) => t('fix.pushOther', { course: o.course.name, at: at(o.at) }).trim()),
      x.rest === q.planned ? t('early.asPlanned', { food, verbs, planned: q.planned }) : t('early.instead', { food, verbs, now: x.rest, planned: q.planned }),
      ...(x.steps ? [t('early.steps', { n: x.steps.n, m: x.steps.mins })] : [])].join(' ');
    return { which: x.mins, title: t('early.serve', { m: x.mins }), line };
  });
  const l = q.later, again = l.again != null;
  const line = l.goes != null ? (again ? t('early.goesAgain', { m: l.goes, at: l.again, m2: l.mins }, at) : t('early.goes', { m: l.goes, food, verbs }))
    : again ? t('early.laterAgain', { at: l.again, m: l.mins }, at) : t('early.laterOnly');
  const facts = planned + (q.atMost != null ? ' ' + t('early.atMost', { m: q.atMost }) : '');
  return { head: q.last ? t('early.lastHead', { m: top.mins }) : ready, facts: q.last ? `${ready} ${facts}` : facts, answers, later: { label: t('early.later'), line }, ok: null };
}
