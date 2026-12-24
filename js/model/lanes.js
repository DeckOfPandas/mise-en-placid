// "Order by oven" as a picture: what goes where in each lane. Across is minutes; down is pixels, from centimetres at
// each oven's own scale. Plan draws this and works nothing out. No page: the width of the track and how wide words
// are come in as numbers.
import { insideOf } from './ovens.js';
import { setupsOf } from './planner.js';
import { t } from '../strings.js';

// Sizes in px. scale: px to a cm. minSpace: the least an oven's smallest shelf space is drawn. tallest: the most an
// inside is. flat: an oven with one setup of one shelf, which isn't to scale. line: a shelf's line. barMin, microwave:
// bar heights. tempAt: a bar this tall has its temperature under its name. stack: between two foods on a shelf.
// words: a move gap this wide says so. hob, hand: lane and line heights. bar: a bar there. chip: a name beside a bar.
// pad: each side of a name inside a bar. gap: between a bar and its chip. reach: the most that gap grows to pass the
// now line. badge: a badge before a name. dot: a reminder dot, and the least a bar is wide.
export const LANE = { scale: 5, minSpace: 28, tallest: 220, flat: 64, line: 3, barMin: 26, microwave: 28, tempAt: 40, stack: 2, words: 90, hob: 34, hand: 32, bar: 22, chip: 20, pad: 14, chipPad: 4, gap: 6, reach: 40, badge: 28, dot: 6 };

// How wide words are, when nothing can measure them: 14px bold, near enough.
export const roughly = (text) => String(text).length * 7.6;

const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const round = (x) => Math.round(x * 100) / 100;

// The px to a cm for an oven, and how tall its space is. null scale: not to scale.
export function scaleOf(oven) {
  const inside = insideOf(oven), spaces = inside.setups.flatMap((x) => x.shelves.map((s) => s.spaceCm)).filter((cm) => cm > 0);
  if (!inside.heightCm || (inside.setups.length === 1 && inside.setups[0].shelves.length <= 1)) return { scale: null, height: LANE.flat, inside };
  const scale = Math.min(Math.max(LANE.scale, LANE.minSpace / Math.min(...spaces)), LANE.tallest / inside.heightCm);
  return { scale, height: round(inside.heightCm * scale), inside };
}

// rows: planRows(). lo, hi: the window, in minutes. px: how wide the track is. measure(text): how wide words are, in
// px. badged(row): whether its name has a badge before it. above: the height of a label over each hob lane, if any.
// Gives, with every time in minutes and every height in px: { nowhere: [row], ovens: [{ oven, height, scale, tint,
// heat, lines, gaps, bars, captions, rows }], hob: { lanes: [{ zone, name }], bars }, hand: { lines, bars }, rest }.
// A bar: { row, from, to, y0, y1, name: 'in' | 'right' | 'left' | 'above' | 'below' | null, at: where its name
// starts, off: px from the bar to a name outside it, temp: whether it has room for a temperature }.
export function lanesOf(P, rows, { lo, hi, px, measure = roughly, badged = () => false, above = 0 }) {
  const perMin = px / (hi - lo), X = (m) => (m - lo) * perMin, M = (x) => lo + x / perMin;
  const now = P.now != null && P.now > lo && P.now < hi ? P.now : null;
  // In the window: any of it, or all of something with no length.
  const seen = (r) => (r.start < hi && r.end > lo) || (r.start === r.end && r.start >= lo && r.start <= hi);
  const blocks = new Map(P.blocks.map((b) => [b.key, b]));
  const clip = (r) => ({ row: r, from: Math.max(r.start, lo), to: Math.min(r.end, hi) });
  const rect = (b) => ({ x0: X(b.from), x1: Math.max(X(b.to), X(b.from) + LANE.dot), y0: b.y0, y1: b.y1 });
  const wide = (r, text) => measure(text) + (badged(r) ? LANE.badge : 0);

  // Where no words go: the now line, and a little each side of it.
  const line = now == null ? null : X(now);
  const onLine = (x0, x1) => line != null && x0 < line + LANE.chipPad && x1 > line - LANE.chipPad;
  // Inside a bar: the start of the first stretch that holds its name clear of its reminder dots and the now line.
  const within = (row, r, need) => {
    const dots = (row.reminders || []).map((c) => [X(c.at) - 1.5 * LANE.dot, X(c.at) + 1.5 * LANE.dot]);
    const stops = [...dots, ...(line != null ? [[line - LANE.chipPad, line + LANE.chipPad]] : [])].filter(([a, b]) => b > r.x0 && a < r.x1).sort((p, q) => p[0] - q[0]);
    let from = r.x0;
    for (const [a, b] of [...stops, [r.x1, r.x1]]) {
      if (a - from >= need + 2 * LANE.pad) return from;
      from = Math.max(from, b);
    }
    return null;
  };
  // Beside a bar: the left edge of a chip w wide on that side, past the now line when the line is in its way, and
  // null when that leaves it off the track or too far from its bar.
  const beside = (r, w, side) => {
    let x0 = side === 'right' ? r.x1 + LANE.gap : r.x0 - LANE.gap - w;
    if (onLine(x0, x0 + w)) x0 = side === 'right' ? Math.max(x0, line + LANE.gap) : Math.min(x0, line - LANE.gap - w);
    const off = side === 'right' ? x0 - r.x1 : r.x0 - x0 - w;
    return x0 >= 0 && x0 + w <= px && off <= LANE.reach ? x0 : null;
  };
  // A bar's name: inside it where it fits; else on a chip to its right, or to its left; else, where the lane has the
  // height (around), over it or under it; else nowhere. taken: what's already there, which a chip mustn't touch.
  // ceil, floor: the lane's own height.
  const nameIt = (bar, text, taken, [ceil, floor], around = false) => {
    const r = rect(bar), need = wide(bar.row, text), w = need + 2 * LANE.chipPad;
    const at = within(bar.row, r, need);
    if (at != null) return Object.assign(bar, { name: 'in', at: M(at) });
    const mid = Math.min(Math.max((r.y0 + r.y1) / 2, ceil + LANE.chip / 2), floor - LANE.chip / 2) - LANE.chip / 2;
    const tries = [['right', beside(r, w, 'right'), mid], ['left', beside(r, w, 'left'), mid]];
    const over = Math.max(0, Math.min(r.x0, px - w));
    if (around && over + w <= px && !onLine(over, over + w)) tries.push(['above', over, r.y0 - LANE.stack - LANE.chip], ['below', over, r.y1 + LANE.stack]);
    for (const [side, x0, y0] of tries) {
      const chip = { x0, x1: x0 + w, y0, y1: y0 + LANE.chip };
      if (x0 == null || y0 < ceil || chip.y1 > floor || taken.some((o) => hit(chip, o))) continue;
      taken.push(chip);
      return Object.assign(bar, { name: side, at: M(x0), off: round(side === 'right' ? x0 - r.x1 : side === 'left' ? r.x0 - x0 - w : x0 - r.x0), chipY: round(y0 + LANE.chip / 2) });
    }
    return Object.assign(bar, { name: null });
  };

  const ovens = [];
  for (const o of P.kitchen.ovens) {
    const mine = rows.filter((r) => r.lane === 'oven:' + o.id || r.lane?.startsWith('shelf:' + o.id + ':'));
    const events = P.extras.filter((x) => x.oven === o && x.type !== 'wash').sort((a, b) => a.at - b.at);
    if (!mine.length && !events.length) continue;
    const { scale, height, inside } = scaleOf(o), many = setupsOf(o).length > 1;
    const depthOf = (setupId, shelfId) => inside.setups.find((x) => x.id === setupId)?.shelves.find((s) => s.id === shelfId);
    const Y = (cm) => (scale ? round(cm * scale) : height);

    // When it's on: from a "turn on" or "turn the grill on" row to its "turn off" row. A microwave has no rows.
    const heatOn = [], heat = [];
    let since = null;
    for (const x of events) {
      if (x.type === 'off') { if (since != null) heatOn.push({ from: since, to: x.at }); since = null; }
      else if (x.type !== 'setup') { if (since == null) since = x.at; if (x.end > x.at) heat.push({ from: x.at, to: x.end }); }
    }
    if (since != null) heatOn.push({ from: since, to: Infinity });
    const tint = [...heatOn, ...mine.filter((r) => r.kind === 'microwave').map((r) => ({ from: r.start, to: r.end }))].sort((a, b) => a.from - b.from)
      .reduce((all, x) => { const last = all.at(-1); if (last && x.from <= last.to) last.to = Math.max(last.to, x.to); else all.push({ ...x }); return all; }, []);

    // Which setup it's in, and from when: from the end of the row that sets it to the start of the row that moves it.
    const sets = events.filter((x) => x.type === 'setup');
    const periods = many ? sets.map((x, i) => ({ setup: x.setup, from: x.end, to: sets[i + 1]?.at ?? Infinity })) : setupsOf(o).slice(0, 1).map((setup) => ({ setup, from: -Infinity, to: Infinity }));
    const lines = [], gaps = [];
    const shelvesOf = (setup) => inside.setups.find((x) => x.id === setup.id)?.shelves ?? [];
    if (scale) for (const p of periods) for (const s of shelvesOf(p.setup)) for (const on of heatOn) {
      const from = Math.max(p.from, on.from), to = Math.min(p.to, on.to);
      if (to > from) lines.push({ key: s.key, y: Y(s.depthCm), from, to });
    }
    sets.forEach((x, i) => {
      if (!x.move || x.end <= x.at) return;
      gaps.push({ from: x.at, to: x.end });
      // A shelf in the same place before and after runs straight through.
      const before = shelvesOf(sets[i - 1]?.setup ?? {}), after = shelvesOf(x.setup);
      if (scale) for (const s of after) if (before.some((b) => b.key === s.key && b.depthCm === s.depthCm)) lines.push({ key: s.key, y: Y(s.depthCm), from: x.at, to: x.end });
    });

    // Bars: each on its shelf's line, as tall as the food or its dish. Two at once on a shelf stack, the first in
    // at the bottom, or share the space when they're too tall for that.
    const bars = [], floor = [];
    const shelf = new Map();
    for (const r of mine.filter(seen)) {
      const p = P.place.get(r.tick), b = blocks.get(r.key), bar = clip(r);
      if (r.kind === 'microwave' || !p?.shelf) { floor.push(Object.assign(bar, { foot: height, room: height, tall: Math.min(height, LANE.microwave) })); bars.push(bar); continue; }
      const s = depthOf(p.setup?.id, p.shelf.id), foot = (s ? Y(s.depthCm) : height) - (scale ? LANE.line : 0), room = scale && s ? s.spaceCm * scale - LANE.line : height;
      const tall = Math.max(+b?.unit.heightCm || 0, +p.kit?.heightCm || 0) * (scale ?? LANE.scale);
      Object.assign(bar, { foot, room, tall: Math.min(room, Math.max(LANE.barMin, tall)) });
      const key = `${s?.key ?? p.shelf.id}@${foot}`;
      shelf.set(key, [...(shelf.get(key) || []), bar]);
      bars.push(bar);
    }
    // A bar with no shelf, as in the microwave, is on the foot of the space: with whatever is on a shelf down there.
    const low = [...shelf.values()].filter((on) => on[0].foot > height - LANE.microwave).sort((x, y) => y[0].foot - x[0].foot)[0];
    for (const b of low ? floor : []) Object.assign(b, { foot: low[0].foot, room: low[0].room });
    if (low) low.push(...floor); else if (floor.length) shelf.set('', floor);
    for (const on of shelf.values()) {
      on.sort((a, b) => a.row.start - b.row.start || a.row.end - b.row.end);
      // Clusters of bars that overlap in time, each bar on the lowest level free when it goes in.
      let cluster = [], until = -Infinity;
      const settle = () => {
        const levels = Math.max(0, ...cluster.map((b) => b.level + 1)), tallest = (l) => Math.max(...cluster.filter((b) => b.level === l).map((b) => b.tall));
        const room = cluster[0]?.room ?? 0, fits = [...Array(levels).keys()].reduce((sum, l) => sum + tallest(l), 0) + LANE.stack * (levels - 1) <= room;
        const share = (room - LANE.stack * (levels - 1)) / levels;
        for (const b of cluster) {
          const under = fits ? [...Array(b.level).keys()].reduce((sum, l) => sum + tallest(l) + LANE.stack, 0) : b.level * (share + LANE.stack), h = fits ? b.tall : share;
          Object.assign(b, { y1: round(b.foot - under), y0: round(b.foot - under - h) });
        }
        cluster = [];
      };
      for (const b of on) {
        if (b.row.start >= until) settle();
        const used = new Set(cluster.filter((c) => c.row.end > b.row.start).map((c) => c.level));
        b.level = [...Array(cluster.length + 1).keys()].find((l) => !used.has(l));
        cluster.push(b);
        until = Math.max(until, b.row.end);
      }
      settle();
    }
    const taken = bars.map(rect);
    // "Move the shelves" goes in the tallest band of its gap that no bar crosses.
    for (const g of gaps) {
      const across = bars.filter((b) => b.row.start < g.to && b.row.end > g.from).sort((a, b) => a.y0 - b.y0);
      let best = [0, 0], top = 0;
      for (const b of [...across, { y0: height, y1: height }]) { if (b.y0 - top > best[1] - best[0]) best = [top, b.y0]; top = Math.max(top, b.y1); }
      const g0 = X(Math.max(g.from, lo)), g1 = X(Math.min(g.to, hi)), tall = best[1] - best[0];
      const [s0, s1] = line == null || line <= g0 || line >= g1 ? [g0, g1] : line - g0 >= g1 - line ? [g0, line - LANE.chipPad] : [line + LANE.chipPad, g1];
      Object.assign(g, { y0: best[0], y1: best[1], sayFrom: M(s0), sayTo: M(s1), arrow: tall >= LANE.chip && s1 - s0 >= LANE.chip, words: tall >= 2 * LANE.chip && s1 - s0 >= LANE.words });
      if (g.arrow) taken.push({ x0: s0, x1: s1, y0: (best[0] + best[1]) / 2 - LANE.chip, y1: (best[0] + best[1]) / 2 + LANE.chip });
    }
    for (const b of bars) { nameIt(b, b.row.food ?? b.row.title, taken, [0, height], true); b.temp = b.name === 'in' && b.row.kind === 'oven' && b.y1 - b.y0 >= LANE.tempAt; }

    // Captions: one wherever the shelves or the heat change, and one at the left edge for what's already so.
    const said = (x) => (x.type === 'setup' ? x.setup.name : x.type === 'off' ? t('lane.off') : x.type === 'grill' ? t('lane.grill') : t('day.tempShort', { t: (+x.tempC || 0) + (o.kind === 'conventional' ? 20 : 0) }));
    const before = events.filter((x) => x.at < lo), was = [before.findLast((x) => x.type === 'setup'), before.findLast((x) => x.type !== 'setup')].filter((x) => x && x.type !== 'off');
    const marks = [...(was.length ? [{ at: lo, parts: was.map(said), edge: true }] : []), ...events.filter((x) => x.at >= lo && x.at <= hi).map((x) => ({ at: x.at, parts: [said(x)] }))];
    // Side by side where there's room, at the time of each; joined where there isn't. One that would run off the end
    // backs up. One that began before now and would cross its line stands just after it, or is left out.
    const captions = [];
    const fit = (c) => { c.w = measure(c.parts.join(' · ')); c.x0 = Math.max(0, Math.min(X(c.at) + LANE.chipPad, px - c.w)); };
    for (const m of marks) {
      const last = captions.at(-1);
      fit(m);
      if (!last || last.x0 + last.w + LANE.gap <= m.x0) captions.push(m);
      // Two join. A third would put a change far from its time: it is left out, and the oven's sheet has it.
      else if (last.parts.length + m.parts.length <= 2) { last.parts.push(...m.parts); fit(last); }
    }
    const crosses = (c) => onLine(c.x0, c.x0 + c.w);
    const placed = captions.filter((c, i) => {
      if (crosses(c)) c.x0 = line + LANE.gap;
      const next = captions[i + 1], before = captions[i - 1];
      return c.x0 + c.w <= px && (!next || c.x0 + c.w + LANE.gap <= next.x0) && (!before || before.gone || before.x0 + before.w + LANE.gap <= c.x0) || !(c.gone = true);
    });
    ovens.push({ oven: o, scale, height, tint, heat, lines, gaps, bars, captions: placed.map((c) => ({ at: M(c.x0), text: c.parts.join(' · ') })), rows: rows.filter((r) => r.lane === 'temp:' + o.id) });
  }

  // Hob: a lane for each zone used, in the kitchen's order. A bridged zone whose zones are next to each other has no
  // lane: its bar spans theirs.
  const zones = P.kitchen.hobZones, plain = zones.filter((z) => !z.occupies?.length);
  const hobRows = rows.filter((r) => r.kind === 'hob' && seen(r));
  const zoneOf = (r) => zones.find((z) => 'hob:' + z.id === r.lane);
  const spansOf = (z) => {
    const at = (z?.occupies || []).map((id) => plain.findIndex((p) => p.id === id)).sort((a, b) => a - b);
    return at.length > 1 && at[0] >= 0 && at.every((n, i) => !i || n === at[i - 1] + 1) ? at.map((n) => plain[n]) : null;
  };
  const used = new Set(hobRows.flatMap((r) => { const z = zoneOf(r); return spansOf(z) || [z]; }));
  const lanes = [...zones.filter((z) => used.has(z)), ...(used.has(undefined) ? [undefined] : [])].map((zone) => ({ zone, name: zone ? zone.name : t('moment.noHob') }));
  const laneAt = (z) => lanes.findIndex((l) => l.zone === z), pitch = LANE.hob + above;
  const hobBars = hobRows.map((r) => {
    const z = zoneOf(r), over = spansOf(z) || [z], first = Math.min(...over.map(laneAt)), last = Math.max(...over.map(laneAt)), pad = (LANE.hob - LANE.bar) / 2;
    return Object.assign(clip(r), { y0: first * pitch + above + pad, y1: last * pitch + above + LANE.hob - pad });
  });
  const hobTaken = hobBars.map(rect);
  for (const b of hobBars) nameIt(b, b.row.food ?? b.row.title, hobTaken, [0, lanes.length * pitch]);

  // By hand, and Resting: a bar and its name take their line together, on as few lines as hold them.
  const pack = (kinds) => {
    const lines = [], bars = rows.filter((r) => kinds.includes(r.kind) && seen(r)).map(clip);
    for (const b of bars) {
      const r = { x0: X(b.from), x1: Math.max(X(b.to), X(b.from) + LANE.dot) }, need = wide(b.row, b.row.name), w = need + 2 * LANE.chipPad;
      const at = within(b.row, r, need), right = beside(r, w, 'right'), left = beside(r, w, 'left');
      let from = r.x0, to = r.x1;
      if (at != null) Object.assign(b, { name: 'in', at: M(at) });
      else if (right != null) { to = right + w; Object.assign(b, { name: 'right', at: M(right), off: round(right - r.x1) }); }
      else if (left != null) { from = left; Object.assign(b, { name: 'left', at: M(left), off: round(r.x0 - left - w) }); }
      else b.name = null;
      let n = lines.findIndex((end) => end + LANE.gap <= from);
      if (n < 0) n = lines.push(0) - 1;
      lines[n] = to;
      const pad = (LANE.hand - LANE.bar) / 2;
      Object.assign(b, { line: n, y0: n * LANE.hand + pad, y1: (n + 1) * LANE.hand - pad, chipY: (n + 0.5) * LANE.hand });
    }
    return { lines: lines.length, bars };
  };

  return { nowhere: rows.filter((r) => r.lane === 'nowhere'), ovens, hob: { lanes, bars: hobBars }, hand: pack(['handsOn', 'job', 'wash']), rest: pack(['rest']) };
}
