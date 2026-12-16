// Ticks on the day. Started and done steps keep their real times; everything after moves as it must.
// Anything unticked whose time has passed is taken to have gone to plan. On the day it's also "unconfirmed",
// which the views flag; only someone saying "not started" makes it late.
import { toMin } from './time.js';
import { t } from '../strings.js';
import { courseOf } from './schedule.js';

const NOT_STARTED = { state: 'notStarted' };

// clock: { today: 'YYYY-MM-DD', minutes }. Null when there's no now: real time on another day.
export const nowOf = (plan, clock) => plan.rehearsalTime != null ? plan.rehearsalTime : plan.date === clock.today ? clock.minutes : null;

export const ticksOf = (plan) => (plan.rehearsalTime != null ? plan.rehearsalProgress : plan.progress) || {};

const storeOf = (plan) => plan.rehearsalTime != null ? (plan.rehearsalProgress ||= {}) : (plan.progress ||= {});
const findTickable = (P, id) => P.blocks.find((b) => b.step.id === id) || P.jobs.find((j) => j.job.id === id);

// A tap on a tick circle: not started → started now → done now. On a step taken to have gone to plan, a tap
// says that it did, at its planned times. A done one returns 'ask'. What came before it must be done too.
export function tick(plan, P, id) {
  const cur = findTickable(P, id);
  if (!cur || P.now == null) return 'none';
  const store = storeOf(plan);
  if (cur.unconfirmed) store[id] = asPlanned(cur);
  else if (cur.state === 'done') return 'ask';
  else if (cur.state === 'started') store[id] = { state: 'done', startedAt: cur.actualStart ?? cur.start, doneAt: P.now };
  else store[id] = { state: 'started', startedAt: P.now, doneAt: null };
  if (cur.step) settleBefore(store, P, cur, store[id].startedAt);
  return 'ticked';
}

const asPlanned = (x) => ({ state: x.state, startedAt: x.start, doneAt: x.state === 'done' ? x.end : null });

// The earlier steps of the same part or, for a finishing step, of the whole food are done by `by`. One that
// nobody said had begun gets no length, so it can't clash with what really happened.
function settleBefore(store, P, cur, by) {
  const settle = (chain, end) => {
    for (const b of chain.reverse()) {
      if (b.state !== 'done' || b.unconfirmed || b.implicit) {
        const doneAt = Math.min(b.end, end);
        store[b.step.id] = { state: 'done', startedAt: b.state === 'notStarted' ? doneAt : Math.min(b.start, doneAt), doneAt };
      }
      end = Math.min(end, store[b.step.id]?.startedAt ?? b.start);
    }
    return end;
  };
  const chain = P.blocks.filter((b) => b.unit === cur.unit);
  const from = settle(chain.slice(0, chain.indexOf(cur)), by);
  if (!cur.unit.finish) return;
  for (const unit of new Set(P.blocks.filter((b) => b.unit.item === cur.unit.item && !b.unit.finish).map((b) => b.unit))) {
    settle(P.blocks.filter((b) => b.unit === unit), from);
  }
}

// "Everything up to now went to plan": returns how many it confirmed.
export function confirmAll(plan, P) {
  const store = storeOf(plan), all = [...P.blocks, ...P.jobs].filter((x) => x.unconfirmed);
  for (const x of all) store[x.step?.id ?? x.job.id] = asPlanned(x);
  return all.length;
}

// Back to started (keeping its real start) or to not started. Once its time has passed, a step with no tick
// is taken to have happened, so "not started" has to be kept, with when it was said.
export function untick(plan, P, id, to) {
  const cur = findTickable(P, id), store = storeOf(plan);
  if (to === 'started') store[id] = { state: 'started', startedAt: cur?.actualStart ?? cur?.start ?? P.now, doneAt: null };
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
}

// "Not started" holds for the time it was said about: a step the plan has since moved later is due afresh.
const saidNotStarted = (x, due) => x?.state === 'notStarted' && (x.saidAt == null || due <= x.saidAt);

export function project(plan, blocks, units, now, issue) {
  const rehearsing = plan.rehearsalTime != null, ticks = ticksOf(plan);
  // What has happened to something due at `due` for `mins`: its tick or, once its time has passed, its plan.
  // The minute it falls due it's still to do on the day; a rehearsal has it begun.
  const effective = (id, due, mins, ready) => {
    const x = ticks[id];
    if (x && (x.state !== 'notStarted' || saidNotStarted(x, due))) return x;
    if (now == null || !ready || !(rehearsing ? due <= now : due < now)) return NOT_STARTED;
    return { state: due + mins <= now ? 'done' : 'started', startedAt: due, doneAt: due + mins, implicit: true };
  };
  const run = (chain, after, prevDone) => {
    let prevEnd = after;
    for (const b of chain) {
      const d = b.dur, due = Math.max(b.start, prevEnd), e = effective(b.step.id, due, d, prevDone);
      let ps, pe;
      b.late = false; b.overdue = false;
      if (e.state === 'done') { ps = e.startedAt ?? b.start; pe = e.doneAt ?? ps + d; }
      else if (e.state === 'started') { ps = e.startedAt; pe = ps + d; if (now != null && now > pe) { b.overdue = true; pe = now; } }
      else { ps = due; if (now != null && ps < now) { b.late = prevDone; ps = now; } pe = ps + d; }
      b.state = e.state; b.implicit = !!e.implicit; b.unconfirmed = b.implicit && !rehearsing;
      b.due = due; b.actualStart = ps; b.start = ps; b.end = pe;
      prevEnd = pe; prevDone = e.state === 'done';
    }
    return { end: prevEnd, done: prevDone };
  };

  const late = [], itemReady = new Map();
  for (const item of plan.items) {
    const serve = toMin(courseOf(plan, item.courseId)?.servedAt) ?? 0;
    const mine = units.filter((u) => u.item === item), fin = mine.find((u) => u.finish);
    let ready = -1e9, allDone = true;
    for (const u of mine.filter((x) => !x.finish)) {
      const r = run(blocks.filter((b) => b.unit === u), -1e9, true);
      u.projectedReady = r.end; ready = Math.max(ready, r.end); allDone = allDone && r.done;
    }
    if (fin) ready = run(blocks.filter((b) => b.unit === fin), ready, allDone).end;
    itemReady.set(item.id, ready);
    if (ready > serve) {
      late.push({ item, ready, serve, course: courseOf(plan, item.courseId) });
      issue('bad', t('issue.notReady', { item: item.name, ready, serve }), blocks.filter((b) => b.unit.item === item && b.state !== 'done').map((b) => b.key)).late = true;
    }
  }
  for (const b of blocks) if (b.late) issue('warn', t('issue.stepLate', { unit: b.unit.title, step: b.step.label || t('step.thisStep'), at: b.due }), [b.key]);

  const jobs = plan.jobs.map((job) => {
    const by = toMin(job.doneBy), mins = +job.mins || 0;
    if (by == null) return { job, any: true, state: (ticks[job.id] || NOT_STARTED).state };
    const latest = by - mins;
    const x = effective(job.id, latest, mins, true);
    let ps, pe, isLate = false, overdue = false;
    if (x.state === 'done') { ps = x.startedAt ?? latest; pe = x.doneAt ?? by; }
    else if (x.state === 'started') { ps = x.startedAt; pe = ps + mins; if (now != null && now > pe) { overdue = true; pe = now; } }
    else { ps = latest; if (now != null && ps < now) { isLate = true; ps = now; } pe = ps + mins; }
    if (isLate) issue('warn', t('issue.jobLate', { job: job.name, at: latest }), ['job:' + job.id]);
    return { job, state: x.state, implicit: !!x.implicit, unconfirmed: !!x.implicit && !rehearsing, start: ps, end: pe, due: latest, latest, by, late: isLate, overdue };
  });
  return { late, jobs, itemReady };
}
