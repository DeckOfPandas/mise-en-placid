// Placido, please fix this: one proposal, never a list. Started and done steps never move.
import { toMin, hm } from './time.js';
import { t } from '../strings.js';
import { compute, applyPicks } from './compute.js';
import { suggest } from './planner.js';

const PUSH_LIMIT = 180, PUSH_BUDGET = 4000;
const bad = (P) => P.issues.filter((i) => i.lvl === 'bad');

export function proposeFix(doc, plan, clock) {
  const P = compute(doc, plan, clock);
  // What Placido sees is the plan as he last placed it.
  const placed = structuredClone(plan);
  applyPicks(placed, P.picks);

  if (P.late.length) {
    const from = Math.min(...P.late.map((x) => x.serve));
    const before = bad(P).filter((i) => !i.late).length;
    for (let d = 5; d <= PUSH_LIMIT; d += 5) {
      const tried = structuredClone(placed);
      for (const c of tried.courses) { const at = toMin(c.servedAt); if (at != null && at >= from) c.servedAt = hm(at + d); }
      const P2 = compute(doc, tried, clock, { budget: PUSH_BUDGET });
      if (P2.late.length || bad(P2).length > before) continue;
      const changes = plan.courses.map((c, i) => ({ course: c, old: c.servedAt, at: tried.courses[i].servedAt })).filter((x) => x.old !== x.at);
      const [first, ...rest] = changes;
      const moved = [];
      for (const b of P.blocks) {
        if (b.step.kind !== 'oven' || b.state !== 'notStarted') continue;
        const a = P.place.get(b.step.id), z = P2.place.get(b.step.id);
        if (a && z && a.oven.id !== z.oven.id && !moved.some((x) => x.includes(b.unit.title))) {
          const oven = z.oven.name.toLowerCase().startsWith('microwave') ? z.oven.name : z.oven.name.toLowerCase();
          moved.push(t('fix.pushMoved', { unit: b.unit.title, verb: t(/s$/.test(b.unit.title) ? 'fix.verbPlural' : 'fix.verbSingular'), oven }));
        }
      }
      const text = t('fix.push', { course: first.course.name, at: first.at, old: first.old })
        + rest.map((x) => t('fix.pushOther', { course: x.course.name, at: x.at })).join('')
        + moved.slice(0, 2).map((x) => ' ' + x).join('') + t('fix.pushFits');
      return { planId: plan.id, kind: 'push', changes: changes.map((x) => ({ id: x.course.id, at: x.at })), text };
    }
    return { planId: plan.id, kind: 'none', text: t('fix.pushNone') };
  }

  const sg = suggest(placed, P.kitchen, P.kit);
  if (sg && sg.best) {
    const { unit, mins, hard } = sg.best;
    const text = t('fix.shift', { unit: unit.full, mins, hold: unit.holdMins }) + (hard ? t('fix.shiftLeft', { n: hard }) : t('fix.shiftFits'));
    return { planId: plan.id, kind: 'shift', unitId: unit.id, mins, text };
  }
  return { planId: plan.id, kind: 'none', text: t('fix.none') };
}

export function applyFix(plan, fix) {
  if (fix.kind === 'push') {
    for (const c of fix.changes) { const course = plan.courses.find((x) => x.id === c.id); if (course) course.servedAt = c.at; }
  }
  if (fix.kind === 'shift') nudgeReady(plan, fix.unitId, fix.mins);
}

// Have a part (or an item's finish) ready `mins` earlier; never later than just in time.
export function nudgeReady(plan, unitId, mins) {
  const holder = unitId.endsWith('~fin')
    ? plan.items.find((i) => i.id + '~fin' === unitId)?.finish
    : plan.items.flatMap((i) => i.parts).find((p) => p.id === unitId);
  if (holder) holder.readyEarlyMins = Math.max(0, (+holder.readyEarlyMins || 0) + mins);
}
