// Ticks on the day. Started and finished steps keep their real times; everything after moves as it must.
// Anything unticked whose time has passed is assumed to have gone to plan. On the day it's also "not confirmed",
// which the views flag; only someone saying "to do" makes it late. A step ticked as started and never as
// finished is the same: assumed to have ended on time, unless someone says it's still going.
import { toMin } from './time.js';
import { t } from '../strings.js';
import { courseOf, neededAt, needName } from './schedule.js';

const NOT_STARTED = { state: 'notStarted' };

// clock: { today: 'YYYY-MM-DD', minutes }. Null when there's no now: real time on another day.
export const nowOf = (plan, clock) => plan.rehearsalTime != null ? plan.rehearsalTime : plan.date === clock.today ? clock.minutes : null;

export const ticksOf = (plan) => (plan.rehearsalTime != null ? plan.rehearsalProgress : plan.progress) || {};

const storeOf = (plan) => plan.rehearsalTime != null ? (plan.rehearsalProgress ||= {}) : (plan.progress ||= {});
export const findTickable = (P, id) => P.blocks.find((b) => b.step.id === id) || P.jobs.find((j) => j.job.id === id)
  || P.extras.find((x) => x.id === id) || P.reminders.find((r) => r.id === id);
export const idOf = (x) => x.step?.id ?? x.job?.id ?? x.id;
const minsOf = (x) => (x?.step ? x.dur : +x?.job?.mins || 0);

// Oven on and off, washing up, reminders, and anything that takes no time: done in one tap.
export const isMoment = (x) => (x.step ? !x.dur : x.job ? !+x.job.mins : true);
// How long one is due for before its time counts as passed.
export const MOMENT_MINS = 5;

export const STOPS = ['notStarted', 'started', 'done'];

// A rest brought forward is worth checking once its food waits this much longer than it can sit for.
const HELD_OVER = 5;

// A tap on one of the three stops puts the job there: to do, going or finished. A stop that's only assumed is
// confirmed by a tap on it, at its planned times. Returns 'none' where nothing can be ticked, 'same' where the job
// is there already, and 'set'.
export function setStop(plan, P, id, to) {
  const cur = findTickable(P, id);
  if (!cur || P.now == null || !STOPS.includes(to) || (to === 'started' && isMoment(cur))) return 'none';
  if (cur.state === to && !cur.implicit) return 'same';
  if (to === 'notStarted') untick(plan, P, id, to);
  else if (cur.state === to) tick(plan, P, id, { yes: true });
  else if (to === 'done') tick(plan, P, id, { finish: true });
  else if (cur.state === 'done') untick(plan, P, id, to);
  else tick(plan, P, id);
  return 'set';
}

// One step on: not started → started now → finished now. What came before it must be finished too. A finished one
// can't step on and returns 'ask'; so does one that's only assumed. yes: it went to plan, at its planned times.
// finish: it's finished now, even if nobody has said it started ("out of the oven").
export function tick(plan, P, id, { finish = false, yes = false } = {}) {
  const cur = findTickable(P, id);
  if (!cur || P.now == null) return 'none';
  const store = storeOf(plan), kept = keptOf(store[id]);
  const under = cur.state === 'started', start = cur.actualStart ?? cur.start;
  if (cur.implicit && !(finish && under)) {
    if (!yes && !finish) return 'ask';
    store[id] = asPlanned(cur);
  } else if (cur.state === 'done') return 'ask';
  else if (under || finish || isMoment(cur)) store[id] = { state: 'done', startedAt: under ? start : P.now, doneAt: P.now };
  else store[id] = { state: 'started', startedAt: P.now, doneAt: null };
  Object.assign(store[id], kept);
  if (cur.step) settleBefore(store, P, cur, store[id].startedAt);
  return 'ticked';
}

// What a tick written over another keeps of it: when it was due, and when a rest brought forward was to end, as
// they stood when the plan last moved (see holdAssumed); and what Placido has asked about its finish time (early.js).
// Never the finish time itself: that goes when the step is said to be finished.
const keptOf = (x) => ({ ...(x?.due != null && { due: x.due }), ...(x?.until != null && { until: x.until }), ...(x?.asked != null && { asked: x.asked }) });

const asPlanned = (x) => ({ state: x.state, startedAt: x.start ?? x.at, doneAt: x.state === 'done' ? (x.start == null ? x.at : x.end) : null });

// The steps before `cur`, the latest first: those of its part and, for a finishing step, of the whole food.
// each(b, end): what to do with one that must be over by `end`.
function before(store, P, cur, by, each) {
  const walk = (chain, end) => {
    for (const b of chain.reverse()) {
      each(b, end);
      end = Math.min(end, store[b.step.id]?.startedAt ?? b.start);
    }
    return end;
  };
  const chain = P.blocks.filter((b) => b.unit === cur.unit);
  const from = walk(chain.slice(0, chain.indexOf(cur)), by);
  if (!cur.unit.finish) return;
  for (const unit of new Set(P.blocks.filter((b) => b.unit.item === cur.unit.item && !b.unit.finish).map((b) => b.unit))) {
    walk(P.blocks.filter((b) => b.unit === unit), from);
  }
}

// The earlier steps are done by `by`. One that nobody said had begun gets no length, so it can't clash with what
// really happened. settled: nobody said when it finished, so it brings no rest forward (see project).
function settleBefore(store, P, cur, by) {
  before(store, P, cur, by, (b, end) => {
    if (b.state === 'done' && !b.unconfirmed && !b.implicit) return;
    const doneAt = Math.min(b.end, end);
    store[b.step.id] = { state: 'done', startedAt: b.state === 'notStarted' ? doneAt : Math.min(b.start, doneAt), doneAt, settled: true, ...keptOf(store[b.step.id]) };
  });
}

// What the "when" line says of a job someone has ticked as going or finished: { state, at, planned }. at: when it
// started or, once it's finished, when it finished. planned: when the plan expected that. Null for anything else.
export function whenOf(plan, P, id) {
  const x = ticksOf(plan)[id], cur = findTickable(P, id);
  if (!cur || !x || x.assumed || x.state === 'notStarted') return null;
  const done = x.state === 'done', due = dueTimes(P).get(id);
  return { state: x.state, at: done ? x.doneAt ?? x.startedAt : x.startedAt, planned: due == null ? null : done ? cur.until ?? due + minsOf(cur) : due };
}

// Says when: `at` is the start of a job that's going, or the finish of one that's finished. Never later than now.
// A finish moved before its start takes the start with it, and the steps before it end by then.
export function setWhen(plan, P, id, at) {
  const cur = findTickable(P, id), store = storeOf(plan), x = store[id];
  if (!whenOf(plan, P, id) || P.now == null || !Number.isFinite(at)) return false;
  at = Math.min(at, P.now);
  if (x.state === 'done') { x.doneAt = at; x.startedAt = Math.min(x.startedAt ?? at, at); delete x.settled; } else x.startedAt = at;
  if (cur.step) {
    before(store, P, cur, x.startedAt, (b, end) => {
      const e = store[b.step.id];
      if (e?.state !== 'done' || e.assumed || !(e.doneAt > end)) return;
      e.doneAt = end;
      e.startedAt = Math.min(e.startedAt ?? end, end);
    });
  }
  return true;
}

// The finish time of a tick: the minute someone expects an oven step that's going to end. Null for any other tick.
const endsAtOf = (x, step) => (step.kind === 'oven' && x?.state === 'started' && !x.assumed && Number.isFinite(x.endsAt) ? x.endsAt : null);

// How far one press moves a finish time.
export const FINISH_STEP = 5;

// An oven step that's going, ticked or only assumed: { at, set, planned, started, early, least }. at: when it ends as
// things stand. set: someone has said so. planned: the end the plan expected for it. early: how many minutes sooner
// than that `at` is, negative for later. least: the earliest it can be set to, which is now. Null for anything else.
export function finishOf(P, id) {
  const b = P.blocks.find((x) => x.step.id === id);
  if (!b || P.now == null || b.step.kind !== 'oven' || b.state !== 'started') return null;
  const planned = dueTimes(P).get(id) + b.dur;
  return { at: b.end, set: b.endsAt != null, planned, started: b.start, early: planned - b.end, least: P.now };
}

// Sets it. One only assumed to be going is confirmed, from when it was assumed to start. Set to the end the step
// would have anyway, it's no finish time at all. False where there's none to set, or `at` is before now.
export function setFinish(plan, P, id, at) {
  const cur = P.blocks.find((x) => x.step.id === id), now = finishOf(P, id);
  if (!now || !Number.isFinite(at) || at < now.least) return false;
  const store = storeOf(plan);
  if (cur.implicit || !store[id]) store[id] = { ...asPlanned(cur), ...keptOf(store[id]) };
  if (at === store[id].startedAt + cur.dur) delete store[id].endsAt;
  else store[id].endsAt = at;
  return true;
}

// One press of "− 5 mins" (dir -1) or "+ 5 mins" (dir 1).
export const stepFinish = (plan, P, id, dir) => { const now = finishOf(P, id); return !!now && setFinish(plan, P, id, now.at + dir * FINISH_STEP); };

// What's assumed takes its times from the plan, so before anything moves the plan they're written down as they
// are. `assumed` keeps them flagged and unconfirmed. What has begun also keeps when it was due: `due`, for dueTimes().
// A rest that has begun keeps when it ends too: `until`. but: the id of something to let go instead.
// A rest that follows an early finish (`follows`, see project) is never written down as begun: where it starts is
// that finish's to say, whatever becomes of it. Only its end is kept, and that only ever comes down.
// whole: the plan moves whole, as in a rehearsal or on another day, where what's only assumed hasn't happened: what
// someone ticked keeps `due` and `until`, such a rest keeps its end, and nothing else is written down.
export function holdAssumed(plan, P, but = null, whole = false) {
  const store = storeOf(plan);
  if (store[but]?.assumed) delete store[but];
  const due = dueTimes(P);
  for (const x of [...P.blocks, ...P.jobs, ...P.extras]) {
    const id = idOf(x), tick = store[id];
    // Any rest that has begun: one the plan doesn't stretch now mustn't be stretched by where it moves to. Its end as
    // it is now: a meal moved earlier has brought it in, and it never goes back out.
    const until = x.step?.kind === 'rest' && x.state !== 'notStarted' && { until: x.until ?? x.actualStart + x.dur };
    // Someone's tick on a rest keeps an end only if the rest is a longer one: that is how project knows it was.
    if (tick && !tick.assumed && x.state !== 'notStarted' && due.has(id)) { tick.due ??= due.get(id); if (x.until != null) tick.until = x.until; }
    if (x.follows) store[id] = { state: 'notStarted', assumed: true, until: Math.min(tick?.until ?? Infinity, x.end) };
    // One ticked as started has its times already: its start, and how long it takes.
    else if (!whole && x.implicit && !x.unfinished && id !== but) store[id] = { state: x.state, startedAt: x.start ?? x.at, doneAt: x.start == null ? x.at : x.end, assumed: true, due: due.get(id), ...until };
  }
}

// What hadn't come due when a change put it in the past: nobody has started it.
export function sayNotStarted(plan, now, ids) {
  for (const id of ids) storeOf(plan)[id] = { state: 'notStarted', saidAt: now };
}

// How many ticks someone has made, not counting what's only assumed.
export const tickCount = (ticks) => Object.values(ticks || {}).filter((x) => !x.assumed).length;

// Everything that's not confirmed: its time has passed with no tick, so it's assumed started or assumed finished.
// Never anything in a rehearsal, or on another day.
export const notConfirmed = (P) => [...P.blocks, ...P.jobs, ...P.extras, ...P.reminders].filter((x) => x.unconfirmed);

// "All of them went to plan": returns how many it confirmed.
// It's undone from the plan, until the next tick or change: there's a lot to check.
// A step it finishes is `settled`: it went to plan, and nobody said when it finished, so it brings no rest forward
// and the press leaves nothing new to confirm.
export function confirmAll(plan, P) {
  plan.undoAll = { progress: structuredClone(plan.progress || {}), at: P.now };
  const store = storeOf(plan), all = notConfirmed(P);
  for (const x of all) store[idOf(x)] = { ...asPlanned(x), ...(x.step && x.state === 'done' && { settled: true }), ...keptOf(store[idOf(x)]) };
  return all.length;
}

// Back to started (keeping its real start) or to not started. Once its time has passed, a step with no tick
// is taken to have happened, so "not started" has to be kept, with when it was said. So does "still going".
export function untick(plan, P, id, to) {
  const cur = findTickable(P, id), store = storeOf(plan);
  if (to === 'started') {
    const startedAt = cur?.actualStart ?? cur?.start ?? P.now;
    const over = (cur?.until != null ? Math.max(cur.until, startedAt + cur.own) : startedAt + minsOf(cur)) < P.now;
    store[id] = { state: 'started', startedAt, doneAt: null, ...keptOf(store[id]), ...(over && plan.rehearsalTime == null && { saidAt: P.now }) };
  }
  else if (cur?.due != null && P.now != null && (cur.due < P.now || plan.rehearsalTime != null)) store[id] = { state: 'notStarted', saidAt: P.now };
  else delete store[id];
}

// Starts at the first step. With no steps, at the first job or serving time; with nothing timed, at the time it is.
export function rehearse(plan, P, clock) {
  const first = [P.blocks.map((b) => b.start), P.jobs.filter((j) => !j.any).map((j) => j.start), plan.courses.map((c) => toMin(c.servedAt))]
    .map((times) => Math.min(...times.filter(Number.isFinite))).find(Number.isFinite) ?? clock.minutes;
  plan.rehearsalTime = Math.floor(first / 5) * 5;
}

export function useRealTime(plan) {
  plan.rehearsalTime = null;
  plan.rehearsalProgress = {};
  if (plan.undo) plan.undo.rehearsalProgress = {};
  if (plan.undo?.then) plan.undo.then.rehearsalProgress = {};
}

// "Not started" holds for the time it was said about: a step the plan has since moved later is due afresh. Not so
// one whose part project() put back (`put` minutes) for a tick on the step it's needed for: said where the part
// was fitted, it holds wherever the part is put back to.
const saidNotStarted = (x, due, put = 0) => x?.state === 'notStarted' && (x.saidAt == null || due - put <= x.saidAt);
// "Still going" holds for the end it was said about, in the same way.
const saidStillGoing = (x, end) => x.saidAt != null && end <= x.saidAt;

export function project(plan, blocks, units, now, issue) {
  const rehearsing = plan.rehearsalTime != null, ticks = ticksOf(plan), calmAt = new Map(), back = new Map();
  // What has happened to something due at `due` for `mins`: its tick or, once its time has passed, its plan.
  // The minute it falls due it's still to do on the day; a rehearsal has it begun.
  // mins: how long it takes, or a function giving that from when it starts. free: a start a hold wrote down for it
  // doesn't count. put: the minutes its part is put back.
  const effective = (id, due, mins, ready, slot = 0, free = false, put = 0) => {
    const x = ticks[id], held = x?.assumed, ends = (from) => from + (typeof mins === 'function' ? mins(from) : mins);
    if (x?.state === 'started' && !held && !rehearsing && now != null && ends(x.startedAt) < now && !saidStillGoing(x, ends(x.startedAt))) {
      return { state: 'done', startedAt: x.startedAt, doneAt: ends(x.startedAt), implicit: true, unfinished: true };
    }
    if (x && !held && (x.state !== 'notStarted' || saidNotStarted(x, due, put))) return x;
    if (now == null || !ready) return NOT_STARTED;
    const asBefore = held && !free && x.startedAt <= now;
    if (!asBefore && !(slot ? due + slot <= now : rehearsing ? due <= now : due < now)) return NOT_STARTED;
    const startedAt = asBefore ? x.startedAt : due, doneAt = ends(startedAt);
    return { state: doneAt <= now ? 'done' : 'started', startedAt, doneAt, implicit: true };
  };
  // early: someone said when the step before finished, and it was sooner than it was due to. Only a rest straight
  // after it starts then (`forward`). That rest, and one someone ticked as going before it was due (`byHand`), still
  // ends when it was going to: `until`, which never grows once its tick holds one, and it never lasts less than its
  // step gives (`own`). Its `dur` is its whole length. A finish worked out from a later tick (`settled`), or only
  // assumed, brings nothing forward: a tick must never move its own row.
  // follows: a rest nobody has ticked, straight after an early finish. It starts at that finish as it stands now,
  // whatever a hold wrote down, and is an ordinary rest again the moment the finish is taken back.
  // ends: a finish time (`endsAt`) on an oven step that's going. The step ends then, whatever its minutes, and is
  // early if that is sooner than it was due to end, though nobody has said it's finished. placeEnd: the end it would
  // have had, for placing to go on reading (compute). asked: Placido has asked about that finish time, so the
  // longer rest after it is his to speak of, and no "Check this".

  // calm: where a step is, or is due, by what has been said and nothing else: a late step counts from when it was
  // due and one running over from its own minutes, not from now. It is kept for a step a part is needed for
  // (`calmAt`), so that time passing alone never moves that part.
  const run = (chain, after, prevDone) => {
    let prevEnd = after, early = false, asked = false, calmEnd = after;
    for (const b of chain) {
      const x = ticks[b.step.id], own = b.dur, rest = b.step.kind === 'rest', forward = rest && early && prevEnd < b.start;
      const calm = Math.max(b.start, calmEnd);
      const follows = rest && early && (!x || !!x.assumed);
      const due = forward ? prevEnd : Math.max(b.start, prevEnd);
      const real = !!x && !x.assumed && x.state !== 'notStarted';
      const byHand = rest && !!x && x.state !== 'notStarted' && Number.isFinite(x.startedAt) && x.startedAt < (x.due ?? due);
      // kept: a rest someone ticked that was a longer one when the plan last moved still ends when it was to then,
      // whatever has become of the finish before it. One that was not has no `until`: it ends by the plan it was
      // held in, its `due` and its own minutes.
      const kept = rest && real && x.until != null, cap = x?.until ?? (real && x.due != null ? x.due + own : Infinity);
      const longer = forward || byHand || kept, until = longer ? Math.min(cap, b.end) : null, ends = endsAtOf(x, b.step);
      const d = (from) => (ends != null ? Math.max(0, ends - from) : longer ? Math.max(own, until - from) : own), e = effective(b.step.id, due, d, prevDone, 0, follows, back.get(b.unit));
      let ps, pe;
      b.late = false; b.overdue = false;
      if (e.state === 'done') { ps = e.startedAt ?? b.start; pe = e.doneAt ?? ps + d(ps); }
      else if (e.state === 'started') { ps = e.startedAt; pe = e.implicit ? e.doneAt : ps + d(ps); if (now != null && now > pe) { b.overdue = true; pe = now; } }
      else { ps = due; if (now != null && ps < now) { b.late = prevDone; ps = now; } pe = ps + d(ps); }
      if (b.needing) calmAt.set(b, e.state === 'notStarted' ? calm : ps);
      calmEnd = e.state === 'notStarted' ? calm + d(calm) : b.overdue ? ps + d(ps) : pe;
      b.state = e.state; b.implicit = !!e.implicit; b.unconfirmed = b.implicit && !rehearsing; b.unfinished = !!e.unfinished;
      b.due = due; b.actualStart = ps; b.start = ps; b.end = pe; b.follows = follows;
      b.endsAt = ends; b.placeEnd = ends != null && pe < ps + own ? ps + own : null;
      if (longer) {
        Object.assign(b, { until, own, dur: d(e.state === 'started' ? ps : due) });
        // The food now waits for as long as the rest could have been shorter, on top of what its part allows for.
        const waits = d(ps) - own + b.unit.readyEarlyMins;
        if (b === chain.at(-1) && e.state !== 'done' && !asked && waits - b.unit.holdMins >= HELD_OVER) b.tooLong = issue('warn', t('issue.heldTooLong', { unit: b.unit.full, early: waits, hold: b.unit.holdMins }), [b.key]);
      }
      early = (ends != null || (e.state === 'done' && !e.implicit && !e.settled)) && pe < (longer ? until : (x?.due ?? due) + own);
      asked = !!x?.asked;
      prevEnd = pe; prevDone = e.state === 'done';
    }
    return { end: prevEnd, done: prevDone };
  };

  const late = [], itemReady = new Map(), ran = new Set();
  for (const item of plan.items) {
    const serve = toMin(courseOf(plan, item.courseId)?.servedAt) ?? 0;
    const mine = units.filter((u) => u.item === item), fin = mine.find((u) => u.finish);
    let ready = -1e9, allDone = true;
    // A part needed for another part's step isn't what the food waits for: the finishing steps go ahead without it.
    // One that followed its step when the steps were fitted (fitHands) goes only as far as that step went: where the
    // step is, or is due, later than it was fitted (`calmAt`), the part's plan goes back by as much, and never past
    // where it was timed. So it's projected after the part it's needed for; the rest keep the menu's order.
    const go = (u) => {
      if (ran.has(u)) return;
      ran.add(u);
      const chain = blocks.filter((b) => b.unit === u), followed = u.need ? u.need.unfitted - u.needed : 0;
      if (followed > 0) {
        go(u.need.unit);
        const to = u.need.block, was = back.get(to.unit) || 0;
        const mins = was + Math.min(Math.max(0, calmAt.get(to) - to.latest), followed - was);
        if (mins) {
          for (const b of chain) { b.start += mins; b.end += mins; b.latest += mins; }
          u.needed += mins; u.ready += mins; u.start += mins;
          back.set(u, mins);
        }
      }
      const r = run(chain, -1e9, true);
      u.projectedReady = r.end;
      if (!u.need) { ready = Math.max(ready, r.end); allDone = allDone && r.done; }
    };
    for (const u of mine.filter((x) => !x.finish)) go(u);
    if (fin) ready = run(blocks.filter((b) => b.unit === fin), ready, allDone).end;
    // It's needed when that step starts, or its reminder first comes, as things stand. Late for that is something to
    // check, and never a late food.
    for (const u of mine.filter((x) => x.need)) {
      u.projectedNeeded = neededAt(u.need.block, u.need.reminder);
      const left = blocks.filter((b) => b.unit === u && b.state !== 'done');
      if (u.projectedReady > u.projectedNeeded && left.length) {
        issue('warn', t('issue.partNotReady', { unit: u.full, ready: u.projectedReady, at: u.projectedNeeded, what: needName(u.need, item, true) }), left.map((b) => b.key));
      }
    }
    itemReady.set(item.id, ready);
    if (ready > serve) {
      late.push({ item, ready, serve, course: courseOf(plan, item.courseId) });
      Object.assign(issue('bad', t('issue.notReady', { item: item.name, ready, serve }), blocks.filter((b) => b.unit.item === item && b.state !== 'done').map((b) => b.key)),
        { late: true, short: t('issue.notReadyShort', { ready, serve }) });
    }
  }
  for (const b of blocks) if (b.late) issue('warn', t('issue.stepLate', { unit: b.unit.title, step: b.step.label || t('step.thisStep'), at: b.due }), [b.key]);

  const jobs = plan.jobs.map((job) => {
    const by = toMin(job.doneBy), mins = +job.mins || 0;
    if (by == null) return { job, any: true, state: (ticks[job.id] || NOT_STARTED).state, start: ticks[job.id]?.startedAt };
    const latest = by - mins;
    const slot = mins ? 0 : MOMENT_MINS, x = effective(job.id, latest, mins, true, slot);
    let ps, pe, isLate = false, overdue = false;
    if (x.state === 'done') { ps = x.startedAt ?? latest; pe = x.doneAt ?? by; }
    else if (x.state === 'started') { ps = x.startedAt; pe = x.implicit ? x.doneAt : ps + mins; if (now != null && now > pe) { overdue = true; pe = now; } }
    else { ps = latest; if (now != null && ps < now && (x !== NOT_STARTED || latest + slot <= now)) { isLate = true; ps = now; } pe = ps + mins; }
    if (isLate) issue('warn', t('issue.jobLate', { job: job.name, at: latest }), ['job:' + job.id]);
    return { job, state: x.state, implicit: !!x.implicit, unconfirmed: !!x.implicit && !rehearsing, unfinished: !!x.unfinished, start: ps, end: pe, due: latest, latest, by, late: isLate, overdue };
  });
  return { late, jobs, itemReady, back };
}

// Oven on and off, washing up and reminders, once the plan has placed them. One ticked keeps its real time; the
// rest follow the steps they're for. A step that's over takes its reminders with it, but one only assumed over
// leaves each of them to be confirmed: nothing not confirmed is dropped.
export function projectMoments(plan, P, back) {
  const now = P.now, ticks = ticksOf(plan), rehearsing = plan.rehearsalTime != null;
  // The minutes a moment's part was put back (`back`, from project()): a reminder's step's part, and for an oven's
  // or a pan's row the part of the step its time is counted from, which its id names third.
  const step = back.size ? new Map(P.blocks.map((b) => [b.step.id, b])) : null;
  const put = (x) => (step ? back.get((x.block ?? step.get(x.id.split(':')[2]))?.unit) || 0 : 0);
  for (const x of [...P.extras, ...P.reminders]) {
    const e = ticks[x.id], held = e?.assumed && now != null && e.startedAt <= now, passed = held || (now != null && x.at + MOMENT_MINS <= now);
    Object.assign(x, { due: x.at, state: 'notStarted', implicit: false, unconfirmed: false, late: false });
    if (x.block?.state === 'done' && !x.block.unconfirmed) x.state = 'done';
    else if (e?.state === 'done' && !e.assumed) {
      x.state = 'done';
      x.doneAt = e.doneAt ?? x.at;
      if (!x.block) { x.at = x.doneAt; x.end = Math.max(x.at, x.end); }
    } else if (saidNotStarted(e, x.due, put(x))) x.late = now != null && x.due < now;
    else if (passed) {
      Object.assign(x, { state: 'done', implicit: true, unconfirmed: !rehearsing });
      if (held && !x.block) { x.at = e.startedAt; x.end = Math.max(x.at, x.end); }
    }
  }
  for (const r of P.reminders) r.text = t('moment.reminder', { label: r.reminder.label || t('moment.reminderDefault'), unit: r.block.unit.title });
}

// When the plan expects each thing, by id, whatever its own tick says: what a row in cook mode is placed by. A step
// that starts late does move those after it, because that's when they can now be done. One that had begun when the plan
// last moved keeps the time it had (see holdAssumed), but a rest that follows an early finish goes by that finish.
export function dueTimes(P) {
  const due = new Map(), step = new Map(P.blocks.map((b) => [b.step.id, b])), ticks = ticksOf(P.plan);
  const kept = (id) => { const x = ticks[id]; return x && x.state !== 'notStarted' && Number.isFinite(x.due) && !step.get(id)?.follows ? x.due : null; };
  for (const b of P.blocks) due.set(b.step.id, kept(b.step.id) ?? b.due);
  for (const j of P.jobs) if (!j.any) due.set(j.job.id, kept(j.job.id) ?? j.due);
  for (const x of P.extras) {
    // Heating is timed from the start of the step it's for, and that may have been ticked early or late. So is
    // setting an oven's shelves before it's turned on. Either stays with its step's row, wherever that is kept.
    const b = x.id.startsWith('heat:') ? step.get(x.id.split(':').at(-1)) : x.fromStart ? step.get(x.fromStart) : null;
    due.set(x.id, kept(x.id) ?? x.due + (b ? due.get(b.step.id) - b.start : 0));
  }
  return due;
}
