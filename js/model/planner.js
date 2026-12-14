// Placido: oven, shelf and kit for every oven step at once, by bounded branch and bound.
// The costs are tuning (docs/PLANNER.md); change one only with a test that shows why.
import { overlap } from './time.js';
import { fits } from './geometry.js';
import { timeBlocks, unitsOf } from './schedule.js';

export const SIZES = ['small', 'medium', 'large'];
export const BUDGET = 25000;

export const accepts = (needs, kind) =>
  needs === 'any' ? kind !== 'pan' : needs === 'tinOrTray' ? kind === 'roastingTin' || kind === 'bakingTray' : needs === kind;

export const pickOf = (c) => `${c.oven.id}|${c.shelf.id}|${c.kit.id}`;

export function candidates(kitchen, kit, block) {
  const s = block.step, min = SIZES.indexOf(s.minSize || 'small'), height = block.unit.heightCm || 0;
  const ovens = s.ovenId === 'auto' ? kitchen.ovens.filter((o) => o.kind !== 'microwave') : kitchen.ovens.filter((o) => o.id === s.ovenId);
  const kits = s.kitId && s.kitId !== 'auto' ? kit.filter((x) => x.id === s.kitId)
    : kit.filter((x) => accepts(s.needs || 'any', x.kind) && SIZES.indexOf(x.size) >= min);
  // A started or done step stays where it was.
  const fixed = block.state && block.state !== 'notStarted' && s.lastPlacement ? s.lastPlacement.split('|') : null;
  const out = [];
  for (const oven of ovens) for (const shelf of oven.shelves || []) for (const k of kits) {
    if (fixed && (oven.id !== fixed[0] || shelf.id !== fixed[1] || k.id !== fixed[2])) continue;
    if (Math.max(height, +k.heightCm || 0) > (+shelf.headroomCm || 0)) continue;
    if (!fits([k], +oven.widthCm, +oven.depthCm)) continue;
    out.push({ oven, shelf, kit: k });
  }
  return out;
}

// [hard, soft] for putting block b at candidate c, given what's already placed.
export function costOf(kitById, b, c, placed) {
  let hard = 0, soft = 0;
  const T = +b.step.tempC || 0, sameShelf = [];
  for (const p of placed) {
    const a = p.b, ov = overlap(a, b);
    if (p.kitId === c.kit.id) {
      if (ov) hard++;
      else if (!c.kit.noWash) {
        soft += 2;
        const gap = a.end <= b.start ? b.start - a.end : a.start - b.end;
        if (gap < 10) soft += 5;
      }
    }
    if (!p.oven || p.oven !== c.oven) continue;
    const at = +a.step.tempC || 0;
    if (ov) {
      const d = Math.abs(at - T);
      if (d > 15) hard++;
      else if (d > 0) soft += 10;
      if (p.shelf === c.shelf) { soft += 4; sameShelf.push(p); } else soft += 1;
    } else if (at !== T && ((a.end <= b.start && a.end > b.start - 10) || (b.end <= a.start && b.end > a.start - 10))) soft += 3;
  }
  if (sameShelf.length) {
    const here = [...sameShelf, { b, kitId: c.kit.id }];
    const moments = [b.start, ...sameShelf.map((p) => p.b.start).filter((x) => x > b.start && x < b.end)];
    for (const m of moments) {
      const inside = here.filter((p) => p.b.start <= m && m < p.b.end).map((p) => kitById.get(p.kitId));
      if (inside.length > 1 && !fits(inside, +c.oven.widthCm, +c.oven.depthCm)) { hard++; break; }
    }
  }
  if (b.step.wantsCrisping && !c.shelf.crisps) soft += 8;
  soft += 0.3 * Math.max(0, SIZES.indexOf(c.kit.size) - SIZES.indexOf(b.step.minSize || 'small'));
  if (b.step.lastPlacement && b.step.lastPlacement !== pickOf(c)) soft += 0.5;
  return [hard, soft];
}

// place: Map(stepId → {oven, shelf, kit} | null). Cost is hard × 1000 + soft, so fewer hard always wins.
export function solve(kitchen, kit, blocks, budget = BUDGET) {
  const kitById = new Map(kit.map((x) => [x.id, x]));
  const placed = blocks.filter((b) => b.step.kind === 'hob' && b.step.kitId).map((b) => ({ b, oven: null, shelf: null, kitId: b.step.kitId }));
  const order = blocks.filter((b) => b.step.kind === 'oven').map((b) => ({ b, c: candidates(kitchen, kit, b) }))
    .sort((x, y) => x.c.length - y.c.length || (y.b.end - y.b.start) - (x.b.end - x.b.start));
  const choice = new Map();
  let best = null, nodes = 0;
  (function dfs(i, h, s) {
    if (best && h * 1000 + s >= best.cost) return;
    if (++nodes > budget && best) return;
    if (i === order.length) { best = { cost: h * 1000 + s, hard: h, soft: s, place: new Map(choice) }; return; }
    const { b, c } = order[i];
    if (!c.length) { choice.set(b.step.id, null); dfs(i + 1, h + 5, s); choice.delete(b.step.id); return; }
    const opts = c.map((x) => { const [dh, ds] = costOf(kitById, b, x, placed); return { x, v: dh * 1000 + ds, dh, ds }; }).sort((p, q) => p.v - q.v);
    for (const { x, dh, ds } of opts) {
      placed.push({ b, oven: x.oven, shelf: x.shelf, kitId: x.kit.id });
      choice.set(b.step.id, x);
      dfs(i + 1, h + dh, s + ds);
      placed.pop();
      choice.delete(b.step.id);
      if (nodes > budget && best) break;
    }
  })(0, 0, 0);
  return { ...(best || { cost: 0, hard: 0, soft: 0, place: new Map() }), nodes };
}

// When nothing fits: the smallest single "ready earlier" that helps. best is null when none does.
export function suggest(plan, kitchen, kit) {
  const base = solve(kitchen, kit, timeBlocks(plan).blocks);
  if (!base.hard) return null;
  let best = null;
  for (const unit of unitsOf(plan)) {
    if (!unit.steps.some((s) => s.kind === 'oven')) continue;
    for (let d = 5; d <= unit.holdMins - unit.readyEarlyMins; d += 5) {
      const r = solve(kitchen, kit, timeBlocks(plan, { [unit.id]: d }).blocks, 3000);
      if (r.hard < base.hard) {
        if (!best || r.hard < best.hard || (r.hard === best.hard && (d < best.mins || (d === best.mins && r.soft < best.soft)))) best = { unit, mins: d, hard: r.hard, soft: r.soft };
        break;
      }
    }
  }
  return { base, best };
}
