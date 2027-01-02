// Early windows, and fitting hands-on steps to the cooks you can count on. Greedy, latest first.
import { toMin } from './time.js';
import { t } from '../strings.js';

const label = (b) => b.step.label || t('step.handsOn');

// A step's early window, where its start is now: none unless it opens before that.
const setWindow = (b) => { const from = toMin(b.step.earliestFrom); b.from = from != null && from < b.start ? from : null; };

// ticks: the plan's, by id. A step someone has finished, or started at another time than the plan's, is left out of
// every message here. It still takes its place among the rest: a tick never moves where another step is fitted.
// A part needed for a step (`needing`, see timeBlocks) follows it: when the step is fitted sooner, or pushed sooner
// by a later step of its part, every step of that part goes as much sooner, and its unit's `needed`, `ready` and
// `start` with them; so do the parts needed for those steps. While every such step has a cook at its latest start
// and stays there, steps are fitted exactly as if no part followed anything. A step that has begun is fitted like
// any other: project() puts its parts back as far as it didn't go, and the function this gives says the plan's
// by-hand steps over again for where they are then.
export function fitHands(plan, blocks, issue, ticks = {}) {
  // Its planned start is `latest` once there is one: project() overwrites `start` with what really happened.
  const over = (b) => { const x = ticks[b.step.id]; return !!x && !x.assumed && (x.state === 'done' || (x.state === 'started' && x.startedAt !== (b.latest ?? b.start))); };
  const cooks = Math.max(1, +plan.cooks || 1);
  for (const b of blocks) setWindow(b);
  const hands = blocks.filter((b) => b.step.kind === 'handsOn');
  const at = (p, list) => list.filter((o) => o.start <= p && p < o.end);
  const load = (s, e, list) => Math.max(0, ...[s, ...list.map((o) => o.start).filter((x) => x > s && x < e)].map((p) => at(p, list).length));
  const follows = blocks.some((b) => b.needing), chains = new Map();
  const stepsOf = (unit) => chains.get(unit) || chains.set(unit, blocks.filter((x) => x.unit === unit)).get(unit);

  // One "Check this" for each group of hands-on steps that are more than the cooks at once. among(b): those there
  // when b starts that count.
  const crowds = (list, among) => {
    const seen = new Set(), out = [];
    for (const b of list) {
      const here = among(b);
      if (here.length <= cooks) continue;
      const group = here.map((x) => x.key).sort().join();
      if (seen.has(group)) continue;
      seen.add(group);
      out.push(['warn', t('issue.handsCrowded', { at: b.start, cooks: t('issue.cooks', { n: cooks }), list: [...new Set(here.map((x) => x.unit.title))].join(', ') }), here.map((x) => x.key)]);
    }
    return out;
  };

  // What moves when chain[i] starts `dt` minutes sooner, and by how many minutes (`by`): the steps before it that it
  // would overlap, and every step of the parts that follow one of those (`parts`: each such unit, and how far).
  const moved = (chain, i, dt) => {
    const by = new Map(), parts = new Map();
    if (!dt) return { dt, by, parts };
    by.set(chain[i], dt);
    for (let j = i - 1, next = chain[i].start - dt; j >= 0; j--) {
      const overlap = chain[j].end - next;
      if (overlap <= 0) break;
      by.set(chain[j], overlap);
      next = chain[j].start - overlap;
    }
    const follow = (block, mins) => {
      for (const unit of block.needing || []) {
        parts.set(unit, mins);
        for (const x of stepsOf(unit)) { by.set(x, mins); follow(x, mins); }
      }
    };
    if (follows) for (const [block, mins] of [...by]) follow(block, mins);
    return { dt, by, parts };
  };
  // The units that go wherever this step goes: those needed for it, and those needed for their steps.
  const tied = (block, units = new Set()) => {
    for (const unit of block.needing || []) { units.add(unit); for (const x of stepsOf(unit)) tied(x, units); }
    return units;
  };

  // One pass over the windowed steps, latest first. waits: Map(step → the steps to fit before it). A step already
  // fitted can't follow: where one would have to, the pass stops and gives { wait: [[it, the step that moves]] },
  // unless `last`. Else { crowd, said }: what to say, as issue()'s arguments.
  const fit = (waits, last) => {
    const fixed = hands.filter((b) => b.from == null), taken = [...fixed], said = [], fitted = new Set(), short = new Set();
    const counted = fixed.filter((b) => !over(b));
    let crowd = crowds(counted, (b) => at(b.start, counted)), went = false;
    const queue = hands.filter((x) => x.from != null).sort((x, y) => y.start - x.start), order = [];
    while (queue.length) order.push(...queue.splice(Math.max(0, queue.findIndex((x) => !(waits.get(x) || []).some((w) => queue.includes(w)))), 1));

    // Whether each hands-on step of the parts that would follow has a cook where it would end up: the fixed ones,
    // and one whose window would be shut by then. A step still to be fitted finds its own place later.
    const room = (m, b) => {
      const shut = [...m.by.keys()].filter((x) => m.parts.has(x.unit) && x.step.kind === 'handsOn' && x.from != null && !fitted.has(x) && x.from >= x.start - m.by.get(x));
      const all = [...taken, b, ...shut].map((o) => { const mins = m.by.get(o) || 0; return { start: o.start - mins, end: o.end - mins, o }; });
      return all.filter((x) => m.parts.has(x.o.unit)).every((x) => load(x.start, x.end, all.filter((y) => y !== x)) < cooks);
    };

    for (const b of order) {
      // Its part has followed another since, to where its window is shut: it counts as fixed there.
      if (b.from == null) continue;
      const d = b.end - b.start, chain = stepsOf(b.unit), i = chain.indexOf(b);
      // The first start with a cook free for it and for the parts that follow; failing that, the first with one
      // free for it. The parts that follow count where they would be then, and the rest where they are. but: units
      // left out of the count.
      const seek = (but) => {
        let first = null;
        for (let dt = 0; b.start - dt >= b.from; dt += 5) {
          const m = follows ? moved(chain, i, dt) : null, start = b.start - dt;
          const there = but ? taken.filter((o) => !but.has(o.unit)) : taken;
          const others = m?.parts.size ? there.map((o) => (m.parts.has(o.unit) ? { start: o.start - m.by.get(o), end: o.end - m.by.get(o) } : o)) : there;
          if (load(start, start + d, others) >= cooks) continue;
          first ||= m || moved(chain, i, dt);
          if (!m?.parts.size || room(m, b)) return m || first;
        }
        return first;
      };
      let found = seek(null);
      // No start will do while a by-hand step of a part tied to it is in its way: that step goes wherever it goes.
      // So it moves as if those parts weren't there, and the clash between them is said with the groups.
      if (!found && b.needing) {
        const alone = seek(tied(b));
        if (alone?.dt) { found = alone; went = true; }
      }
      if (!found) {
        if (!over(b)) said.push(['warn', t('issue.handsShort', { unit: b.unit.title, step: label(b), from: b.from, to: b.start }), [b.key]]);
        taken.push(b); fitted.add(b); short.add(b);
        continue;
      }
      const again = [...found.by.keys()].filter((x) => found.parts.has(x.unit) && fitted.has(x));
      if (again.length && !last) return { wait: again.map((x) => [x, b]) };
      for (const [x, mins] of found.by) { x.start -= mins; x.end -= mins; }
      for (const [unit, mins] of found.parts) { unit.needed -= mins; unit.ready -= mins; unit.start -= mins; }
      for (const x of found.by.keys()) {
        if (!found.parts.has(x.unit)) continue;
        const open = x.from != null && !fitted.has(x);
        setWindow(x);
        if (open && x.from == null && x.step.kind === 'handsOn') taken.push(x);
      }
      went ||= found.parts.size > 0;
      taken.push(b); fitted.add(b);
      if (b.start - b.from < 5) {
        b.critical = true;
        if (!over(b)) said.push(['warn', t('issue.noSlack', { unit: b.unit.title, step: label(b), at: b.start }), [b.key]]);
      }
    }
    // Once a part has followed, the groups are counted afresh where every hands-on step ended up, the windowed
    // ones too: nothing was fitted round a step where it is now. One that has said it has no cook is left out.
    if (went) {
      const all = hands.filter((b) => !over(b) && !short.has(b));
      crowd = crowds(all, (b) => at(b.start, all));
    }
    return { crowd, said, short };
  };

  // A pass that stops is run again from the start, with the step that had to follow now fitted after the one that
  // moved it. Each time adds a pair that wasn't there, so it ends; the count is a guard all the same.
  const parts = [...new Set(blocks.flatMap((b) => b.needing || []))];
  const was = follows && { blocks: blocks.map((b) => [b.start, b.end]), parts: parts.map((u) => [u.needed, u.ready, u.start]) };
  const waits = new Map();
  let out = fit(waits, !follows);
  for (let n = 1; out.wait; n++) {
    blocks.forEach((b, i) => { [b.start, b.end] = was.blocks[i]; delete b.critical; setWindow(b); });
    parts.forEach((u, i) => { [u.needed, u.ready, u.start] = was.parts[i]; });
    for (const [x, b] of out.wait) waits.set(x, [...(waits.get(x) || []), b]);
    out = fit(waits, n >= hands.length * hands.length);
  }
  for (const said of [...out.crowd, ...out.said]) issue(...said);
  for (const b of blocks) { b.latest = b.start; b.dur = b.end - b.start; }

  // back: Map(unit → the minutes project() put it back). Its by-hand steps are at their `latest` now, not where
  // they were fitted: each one's window is read from there, what was said of it where it was fitted is dropped, and
  // the groups are counted afresh over every by-hand step's planned place. Gives issue()'s arguments, to be said in
  // place of what was said above.
  return (back) => {
    const put = hands.filter((b) => back.has(b.unit)), keys = new Set(put.map((b) => b.key)), again = [];
    for (const b of put) {
      const from = toMin(b.step.earliestFrom);
      b.from = from != null && from < b.latest ? from : null;
      delete b.critical;
      if (b.from == null || b.latest - b.from >= 5) continue;
      b.critical = true;
      if (!over(b)) again.push(['warn', t('issue.noSlack', { unit: b.unit.title, step: label(b), at: b.latest }), [b.key]]);
    }
    const all = hands.filter((b) => !over(b) && !(out.short.has(b) && !keys.has(b.key))).map((b) => ({ key: b.key, unit: b.unit, start: b.latest, end: b.latest + b.dur }));
    return [...crowds(all, (x) => at(x.start, all)), ...out.said.filter((said) => !keys.has(said[2][0])), ...again];
  };
}
