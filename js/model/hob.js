// Placido on the hob: a zone for every hob step left to him, and a saucepan for every one that asks for his choice.
// It shares nothing with the oven search, because a pan never goes in an oven: it runs once the ovens are settled.
// The rules are in docs/PLANNER.md, section 2c; change a number only with a test that shows why.
import { SIZES, hasBegun, heldOnHob, lastOnHob, usesKit } from './planner.js';

// How many arrangements each of the two searches may try. The first one tried is the answer in every plan where
// nothing is short, so this only bounds a plan with more to cook at once than the hob or the pans can take.
export const HOB_BUDGET = 2000;

// zone||kit: an oven step's lastPlacement with no shelf, so the kit id stays third.
export const hobPickOf = (c) => `${c.zone?.id ?? ''}||${c.kit?.id ?? ''}`;

// A bridge takes up the zones it names; any other zone takes up itself.
export const isBridge = (zone) => !!zone?.occupies?.length;
export const zonesUnder = (zone) => (isBridge(zone) ? zone.occupies : [zone.id]);

// Whether a hob step's zone is Placido's to choose: it says so, or it names a zone this kitchen doesn't have.
export const zoneIsLeft = (step, kitchen) => !kitchen.hobZones.some((z) => z.id === step.hobZoneId);

// Back-to-back hob steps: each run is the blocks of hob steps next to each other in one part's steps, or in one
// food's finishing steps, with no step of another kind between them.
export function hobRuns(blocks) {
  const runs = [], open = new Map();
  for (const b of blocks) {
    if (b.step.kind !== 'hob') { open.delete(b.unit); continue; }
    if (!open.has(b.unit)) { open.set(b.unit, []); runs.push(open.get(b.unit)); }
    open.get(b.unit).push(b);
  }
  return runs;
}

const spanOf = (list) => ({ start: Math.min(...list.map((b) => b.start)), end: Math.max(...list.map((b) => b.end)) });
const clash = (a, b) => Math.max(a.start, b.start) < Math.min(a.end, b.end);
// Earliest first; two that start together, the one first on the menu.
const inOrder = (a, b) => a.start - b.start || a.blocks[0].n - b.blocks[0].n;

// The cheapest way to give every choice one of its options, or none: fewest steps left with nothing, then the least
// cost, then the first found. Choices are taken in the order given and each tries its options cheapest first, so the
// same plan always comes to the same answer.
// choices: [{ blocks, options: [{ cost, … }] }], each option's cost its own. free(choice, option): whether it can
// have it, given what has been taken. more(choice, option): what else that costs, given the same. take, drop: mark
// it taken, and take that back. Gives the option for each choice, in order; null for one left with nothing.
function search(choices, { free, more = () => 0, take, drop }, budget) {
  // What the choices from each one on must cost at the least, whatever is taken.
  const least = new Array(choices.length + 1).fill(0);
  for (let i = choices.length - 1; i >= 0; i--) least[i] = least[i + 1] + (choices[i].options.length ? Math.min(...choices[i].options.map((o) => o.cost)) : 0);
  const worse = (none, cost, best) => none > best.none || (none === best.none && cost >= best.cost - 1e-9);
  const chosen = [];
  let best = null, nodes = 0;
  (function dfs(i, none, cost) {
    if (best && worse(none, cost + least[i], best)) return;
    if (++nodes > budget && best) return;
    if (i === choices.length) { best = { none, cost, chosen: [...chosen] }; return; }
    const c = choices[i];
    const open = c.options.filter((o) => free(c, o)).map((o) => ({ o, v: o.cost + more(c, o) })).sort((p, q) => p.v - q.v);
    for (const { o, v } of open) {
      take(c, o);
      chosen[i] = o;
      dfs(i + 1, none, cost + v);
      drop(c, o);
      if (best && ((best.none === 0 && best.cost <= 1e-9) || nodes > budget)) return;
    }
    chosen[i] = null;
    dfs(i + 1, none + c.blocks.length, cost);
  })(0, 0, 0);
  return best ? best.chosen : choices.map(() => null);
}

// Zones. Gives Map(block → zone | null) for every hob step, and the steps left with nowhere to go, a run at a time:
// [{ run, blocks, zone: the run's zone that isn't free for them, if it has one }].
function zonesFor(kitchen, runs, budget) {
  const zones = kitchen.hobZones, byId = new Map(zones.map((z) => [z.id, z])), plain = zones.filter((z) => !isBridge(z));
  const at = new Map(), taken = new Map(zones.map((z) => [z.id, []]));
  const spans = (zone) => zonesUnder(zone).map((id) => taken.get(id)).filter(Boolean);
  // By hand, or begun and so staying where it was: where a step is kept, whatever else is there.
  const kept = (b) => byId.get(b.step.hobZoneId) || (hasBegun(b) && byId.get(lastOnHob(b.step).zone)) || null;
  const choices = [];
  for (const run of runs) {
    for (const b of run) if (kept(b)) { at.set(b, kept(b)); for (const list of spans(kept(b))) list.push(b); }
    const left = run.filter((b) => !kept(b)), lead = run.find(kept);
    if (!left.length) continue;
    // A run with a step kept somewhere follows it there, a step at a time. Any other takes one zone for its length.
    if (lead) for (const b of left) choices.push({ run, blocks: [b], ...spanOf([b]), follows: kept(lead), options: [{ zone: kept(lead), cost: 0 }] });
    else {
      // What a zone costs: a step for each one that was last on another.
      const moved = (zone) => left.filter((b) => byId.has(lastOnHob(b.step).zone) && lastOnHob(b.step).zone !== zone.id).length;
      choices.push({ run, blocks: left, ...spanOf(left), follows: null, options: plain.map((zone) => ({ zone, cost: moved(zone) })) });
    }
  }
  choices.sort(inOrder);
  const chosen = search(choices, {
    free: (c, o) => spans(o.zone).every((list) => !list.some((x) => clash(x, c))),
    take: (c, o) => { for (const list of spans(o.zone)) list.push(c); },
    drop: (c, o) => { for (const list of spans(o.zone)) list.pop(); },
  }, budget);
  const nowhere = [];
  choices.forEach((c, i) => {
    for (const b of c.blocks) at.set(b, chosen[i]?.zone || null);
    if (chosen[i]) return;
    // The steps of one run that follow its zone and can't are told as one.
    const same = nowhere.find((x) => x.run === c.run);
    if (same) same.blocks.push(...c.blocks);
    else nowhere.push({ run: c.run, blocks: [...c.blocks], zone: c.follows });
  });
  return { at, nowhere };
}

// What using a pan again costs, as for a tin: washing up between two parts or foods, and more with little time.
const WASH = 2, RUSHED_WASH = 5, SOON = 10, BIGGER = 0.3, ELSEWHERE = 0.5;

// Pans. uses: every block already in a piece of kit, as { unit, start, end, kitId }. piece(id): any piece of kit, the
// plan's own or not, as a step may name one by hand. Gives Map(block → piece | null) for every hob step, and the
// steps left with no pan, a run at a time: [{ blocks, size, any: whether the kit has a pan that big at all }].
function pansFor(kit, kitById, piece, runs, uses, budget) {
  const at = new Map(), inUse = new Map();
  const use = (kitId, x) => { if (!inUse.has(kitId)) inUse.set(kitId, []); inUse.get(kitId).push(x); };
  for (const u of uses) use(u.kitId, u);
  const pans = kit.filter((x) => x.kind === 'pan'), sizeOf = (x) => SIZES.indexOf(x.size);
  const choices = [], without = [];
  for (const run of runs) {
    const held = (b) => heldOnHob(b, kitById), left = run.filter((b) => b.step.kitId === 'auto' && !held(b)), lead = run.find(held);
    for (const b of run) if (!left.includes(b)) at.set(b, piece(held(b)) || null);
    if (!left.length) continue;
    // A run with a step kept to a piece of kit is in that, whatever else needs it: by hand, so a clash is told as one.
    if (lead) { for (const b of left) { at.set(b, piece(held(lead)) || null); use(held(lead), b); } continue; }
    const need = Math.max(...left.map((b) => SIZES.indexOf(b.step.minSize || 'small'))), big = pans.filter((x) => sizeOf(x) >= need);
    const last = left.map((b) => lastOnHob(b.step).kit).filter((id) => kitById.has(id));
    const c = { blocks: left, ...spanOf(left), unit: left[0].unit, need, options: big.map((pan) => ({ pan, cost: BIGGER * (sizeOf(pan) - need) + (last.length && !last.includes(pan.id) ? ELSEWHERE : 0) })) };
    if (big.length) choices.push(c);
    else { for (const b of left) at.set(b, null); without.push({ blocks: left, size: SIZES[need], any: false }); }
  }
  choices.sort(inOrder);
  // The other parts and foods that use a pan, each with how long there is between it and this run.
  const others = (c, pan) => {
    const gaps = new Map();
    for (const x of inUse.get(pan.id) || []) {
      if (x.unit === c.unit) continue;
      const gap = clash(x, c) ? -1 : x.end <= c.start ? c.start - x.end : x.start - c.end;
      gaps.set(x.unit, Math.min(gap, gaps.get(x.unit) ?? Infinity));
    }
    return [...gaps.values()];
  };
  const chosen = search(choices, {
    free: (c, o) => others(c, o.pan).every((gap) => gap >= 0),
    more: (c, o) => (o.pan.noWash ? 0 : others(c, o.pan).reduce((sum, gap) => sum + WASH + (gap < SOON ? RUSHED_WASH : 0), 0)),
    take: (c, o) => use(o.pan.id, c),
    drop: (c, o) => inUse.get(o.pan.id).pop(),
  }, budget);
  choices.forEach((c, i) => {
    for (const b of c.blocks) at.set(b, chosen[i]?.pan || null);
    if (!chosen[i]) without.push({ blocks: c.blocks, size: SIZES[c.need], any: true });
  });
  return { at, without };
}

// Where every hob step cooks. kit: the plan's. place: where solve() put the steps that go in an oven, for the kit
// they use. piece(id): any piece of kit, for one named by hand. Gives { on: Map(stepId → { zone, kit }), either null
// where there is none; nowhere and without, as zonesFor() and pansFor() give them, in the order of the day }.
export function placeHob(kitchen, kit, blocks, { place = new Map(), piece = null, budget = HOB_BUDGET } = {}) {
  const kitById = new Map(kit.map((x) => [x.id, x])), runs = hobRuns(blocks);
  piece ||= (id) => kitById.get(id);
  const uses = [];
  for (const b of blocks) {
    const kitId = b.step.kind === 'hob' ? heldOnHob(b, kitById) : usesKit(b.step) ? place.get(b.step.id)?.kit?.id : null;
    if (kitId) uses.push({ unit: b.unit, start: b.start, end: b.end, kitId });
  }
  const zones = zonesFor(kitchen, runs, budget), pans = pansFor(kit, kitById, piece, runs, uses, budget);
  const on = new Map(runs.flat().map((b) => [b.step.id, { zone: zones.at.get(b) || null, kit: pans.at.get(b) || null }]));
  const byTime = (a, b) => spanOf(a.blocks).start - spanOf(b.blocks).start || a.blocks[0].n - b.blocks[0].n;
  return { on, nowhere: zones.nowhere.sort(byTime), without: pans.without.sort(byTime) };
}
