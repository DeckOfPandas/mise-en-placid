// Early windows, and fitting hands-on steps to the cooks you can count on. Greedy, latest first.
import { toMin } from './time.js';
import { t } from '../strings.js';

const label = (b) => b.step.label || t('step.handsOn');

// ticks: the plan's, by id. A step someone has finished, or started at another time than the plan's, is left out of
// every message here. It still takes its place among the rest: a tick never moves where another step is fitted.
export function fitHands(plan, blocks, issue, ticks = {}) {
  const over = (b) => { const x = ticks[b.step.id]; return !!x && !x.assumed && (x.state === 'done' || (x.state === 'started' && x.startedAt !== b.start)); };
  const cooks = Math.max(1, +plan.cooks || 1);
  for (const b of blocks) {
    const from = toMin(b.step.earliestFrom);
    b.from = from != null && from < b.start ? from : null;
  }
  const hands = blocks.filter((b) => b.step.kind === 'handsOn');
  const fixed = hands.filter((b) => b.from == null), taken = [...fixed];
  const at = (p, list) => list.filter((o) => o.start <= p && p < o.end);
  const load = (s, e, list) => Math.max(0, ...[s, ...list.map((o) => o.start).filter((x) => x > s && x < e)].map((p) => at(p, list).length));

  const seen = new Set(), counted = fixed.filter((b) => !over(b));
  for (const b of counted) {
    const here = at(b.start, counted);
    if (here.length <= cooks) continue;
    const group = here.map((x) => x.key).sort().join();
    if (seen.has(group)) continue;
    seen.add(group);
    issue('warn', t('issue.handsCrowded', { at: b.start, cooks: t('issue.cooks', { n: cooks }), list: here.map((x) => x.unit.title).join(', ') }), here.map((x) => x.key));
  }

  for (const b of hands.filter((x) => x.from != null).sort((x, y) => y.start - x.start)) {
    const d = b.end - b.start;
    let start = b.start;
    while (start >= b.from && load(start, start + d, taken) >= cooks) start -= 5;
    if (start < b.from) {
      if (!over(b)) issue('warn', t('issue.handsShort', { unit: b.unit.title, step: label(b), from: b.from, to: b.start }), [b.key]);
      taken.push(b);
      continue;
    }
    if (start < b.start) {
      const chain = blocks.filter((x) => x.unit === b.unit), i = chain.indexOf(b), dt = b.start - start;
      b.start -= dt; b.end -= dt;
      for (let j = i - 1; j >= 0; j--) {
        const over = chain[j].end - chain[j + 1].start;
        if (over <= 0) break;
        chain[j].start -= over; chain[j].end -= over;
      }
    }
    taken.push(b);
    if (b.start - b.from < 5) {
      b.critical = true;
      if (!over(b)) issue('warn', t('issue.noSlack', { unit: b.unit.title, step: label(b), at: b.start }), [b.key]);
    }
  }
  for (const b of blocks) { b.latest = b.start; b.dur = b.end - b.start; }
}
