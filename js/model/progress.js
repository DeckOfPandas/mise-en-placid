// Ticks on the day. Started and done steps keep their real times; everything after moves as it must.
// In a rehearsal, anything unticked whose previous step is done is assumed to have gone to plan.
import { toMin } from './time.js';
import { t } from '../strings.js';
import { courseOf } from './schedule.js';

const NOT_STARTED = { state: 'notStarted' };

// clock: { today: 'YYYY-MM-DD', minutes }. Null when there's no now: real time on another day.
export const nowOf = (plan, clock) => plan.rehearsalTime != null ? plan.rehearsalTime : plan.date === clock.today ? clock.minutes : null;

export const ticksOf = (plan) => (plan.rehearsalTime != null ? plan.rehearsalProgress : plan.progress) || {};

const storeOf = (plan) => plan.rehearsalTime != null ? (plan.rehearsalProgress ||= {}) : (plan.progress ||= {});
const findTickable = (P, id) => P.blocks.find((b) => b.step.id === id) || P.jobs.find((j) => j.job.id === id);

// A tap on a tick circle: not started → started now → done now. A done one returns 'ask'.
export function tick(plan, P, id) {
  const cur = findTickable(P, id);
  if (!cur || P.now == null) return 'none';
  if (cur.state === 'done') return 'ask';
  storeOf(plan)[id] = cur.state === 'started'
    ? { state: 'done', startedAt: cur.actualStart ?? cur.start, doneAt: P.now }
    : { state: 'started', startedAt: P.now, doneAt: null };
  return 'ticked';
}

// Undo a done tick: back to started (keeping its real start) or to not started.
export function untick(plan, P, id, to) {
  const cur = findTickable(P, id), store = storeOf(plan);
  if (to === 'started') store[id] = { state: 'started', startedAt: cur?.actualStart ?? cur?.start ?? P.now, doneAt: null };
  // A rehearsal assumes unticked steps went to plan, so "not started" must be said.
  else if (plan.rehearsalTime != null) store[id] = { state: 'notStarted' };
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

export function project(plan, blocks, units, now, issue) {
  const rehearsing = plan.rehearsalTime != null, ticks = ticksOf(plan);
  const effective = (id, ps, pe, prevDone) => {
    const x = ticks[id];
    if (x) return x;
    if (!rehearsing || now == null || !prevDone) return NOT_STARTED;
    if (pe <= now) return { state: 'done', startedAt: ps, doneAt: pe, implicit: true };
    if (ps <= now) return { state: 'started', startedAt: ps, implicit: true };
    return NOT_STARTED;
  };
  const run = (chain, after, prevDone) => {
    let prevEnd = after;
    for (const b of chain) {
      const d = b.dur, e = effective(b.step.id, b.start, b.end, prevDone);
      let ps, pe;
      b.late = false; b.overdue = false;
      if (e.state === 'done') { ps = e.startedAt ?? b.start; pe = e.doneAt ?? ps + d; }
      else if (e.state === 'started') { ps = e.startedAt; pe = ps + d; if (now != null && now > pe) { b.overdue = true; pe = now; } }
      else { ps = Math.max(b.start, prevEnd); if (now != null && ps < now) { b.late = prevDone && b.latest < now; ps = now; } pe = ps + d; }
      b.state = e.state; b.implicit = !!e.implicit; b.actualStart = ps; b.start = ps; b.end = pe;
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
  for (const b of blocks) if (b.late) issue('warn', t('issue.stepLate', { unit: b.unit.title, step: b.step.label || t('step.thisStep'), at: b.latest }), [b.key]);

  const jobs = plan.jobs.map((job) => {
    const by = toMin(job.doneBy), mins = +job.mins || 0;
    if (by == null) return { job, any: true, state: (ticks[job.id] || NOT_STARTED).state };
    const latest = by - mins;
    const x = ticks[job.id] || (rehearsing && now != null
      ? (by <= now ? { state: 'done', startedAt: latest, doneAt: by, implicit: true } : latest <= now ? { state: 'started', startedAt: latest, implicit: true } : NOT_STARTED)
      : NOT_STARTED);
    let ps, pe, isLate = false, overdue = false;
    if (x.state === 'done') { ps = x.startedAt ?? latest; pe = x.doneAt ?? by; }
    else if (x.state === 'started') { ps = x.startedAt; pe = ps + mins; if (now != null && now > pe) { overdue = true; pe = now; } }
    else { ps = latest; if (now != null && ps < now) { isLate = true; ps = now; } pe = ps + mins; }
    if (isLate) issue('warn', t('issue.jobLate', { job: job.name, at: latest }), ['job:' + job.id]);
    return { job, state: x.state, implicit: !!x.implicit, start: ps, end: pe, latest, by, late: isLate, overdue };
  });
  return { late, jobs, itemReady };
}
