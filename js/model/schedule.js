// Working backwards from serving times: each step becomes a block {start, end}.
import { toMin, hm, num } from './time.js';
import { t } from '../strings.js';

const hasFinish = (item) => !!(item.finish && item.finish.steps.length);

// A unit is a chain of steps that comes together at once: a part, or an item's finish.
export function unitsOf(plan) {
  const units = [];
  for (const item of plan.items) {
    const multi = item.parts.length > 1 || hasFinish(item);
    for (const part of item.parts) {
      const named = multi && part.name;
      units.push({
        id: part.id, item, part, finish: false,
        title: named ? part.name : item.name,
        full: named ? t('unit.partOf', { part: part.name, item: item.name }) : item.name,
        holdMins: num(part.holdMins), readyEarlyMins: num(part.readyEarlyMins), heightCm: num(part.heightCm),
        steps: part.steps,
      });
    }
    if (hasFinish(item)) {
      const title = t('unit.finish', { item: item.name });
      units.push({
        id: item.id + '~fin', item, part: null, finish: true, title, full: title,
        holdMins: num(item.finish.holdMins), readyEarlyMins: num(item.finish.readyEarlyMins), heightCm: 0,
        steps: item.finish.steps,
      });
    }
  }
  return units;
}

export const courseOf = (plan, id) => plan.courses.find((c) => c.id === id) || plan.courses[0];

// The course a table job is for: the one it says, or the first served at or after it's done by. Null for an
// any-time job, and for one after the last course.
export function courseOfJob(plan, job) {
  const by = toMin(job.doneBy);
  if (by == null) return null;
  const after = plan.courses.filter((c) => toMin(c.servedAt) >= by).sort((a, b) => toMin(a.servedAt) - toMin(b.servedAt));
  return plan.courses.find((c) => c.id === job.courseId) || after[0] || null;
}

// Moves courses to new times, { courseId: "HH:MM" }, and each one's table jobs by as much. A job that's ticked
// or held as it is (see holdAssumed) stays; a rehearsal's ticks don't count, because the day itself still moves.
export function moveCourses(plan, servedAt) {
  const jobs = plan.jobs.map((job) => [job, courseOfJob(plan, job)]), was = new Map(plan.courses.map((c) => [c, toMin(c.servedAt)]));
  for (const c of plan.courses) if (servedAt[c.id]) c.servedAt = servedAt[c.id];
  for (const [job, c] of jobs) {
    const by = c && was.get(c) != null && toMin(c.servedAt) != null ? toMin(c.servedAt) - was.get(c) : 0;
    if (by && !['started', 'done'].includes(plan.progress?.[job.id]?.state)) job.doneBy = hm(Math.max(0, toMin(job.doneBy) + by));
  }
}

// shift: { unitId: extra mins ready early }, for trying out a fix.
export function timeBlocks(plan, shift = {}) {
  const units = unitsOf(plan), blocks = [];
  const chain = (unit, ready) => {
    let end = ready;
    const out = [];
    for (let i = unit.steps.length - 1; i >= 0; i--) {
      const step = unit.steps[i], d = Math.max(0, num(step.mins));
      out.unshift({ unit, step, start: end - d, end, key: unit.id + '/' + step.id });
      end -= d;
    }
    return [out, end];
  };
  for (const item of plan.items) {
    const served = toMin(courseOf(plan, item.courseId)?.servedAt) ?? 0;
    let needed = served;
    const fin = units.find((u) => u.id === item.id + '~fin');
    if (fin) {
      const ready = served - fin.readyEarlyMins - (shift[fin.id] || 0);
      const [bs, start] = chain(fin, ready);
      blocks.push(...bs);
      needed = start;
      Object.assign(fin, { served, needed: served, ready, start });
    }
    for (const unit of units.filter((u) => u.item === item && !u.finish)) {
      const ready = needed - unit.readyEarlyMins - (shift[unit.id] || 0);
      const [bs, start] = chain(unit, ready);
      blocks.push(...bs);
      Object.assign(unit, { served, needed, ready, start });
    }
  }
  // n: its place in the menu, to order two that start together.
  blocks.forEach((b, n) => { b.n = n; });
  return { blocks, units };
}

// Each reminder is a 5-min moment at start + afterMins, repeating every everyMins until the step ends. Its id
// counts the repeats rather than naming the time, so a tick on it survives the step moving.
export function reminderMoments(block) {
  const out = [];
  for (const reminder of block.step.reminders || []) {
    let n = 0;
    const every = num(reminder.everyMins);
    for (let at = block.start + num(reminder.afterMins); at < block.end; at += every) {
      out.push({ reminder, block, at, end: at + 5, key: `${block.key}#${reminder.id}@${at}`, id: `check:${block.step.id}:${reminder.id}:${n++}` });
      if (!every) break;
    }
  }
  return out;
}
