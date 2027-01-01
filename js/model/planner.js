// Placido: oven, shelf and kit for every step that goes in an oven (to roast, grill or microwave) at once, by bounded
// branch and bound.
// The costs are tuning (docs/PLANNER.md); change one only with a test that shows why.
import { overlap } from './time.js';
import { fits } from './geometry.js';

export const SIZES = ['small', 'medium', 'large'];
export const BUDGET = 25000;

// A saucepan or a frying pan: kit for the hob that never goes in an oven. Of the two, Placido chooses only a 'pan'.
export const isPan = (kind) => kind === 'pan' || kind === 'fryingPan';

export const accepts = (needs, kind) =>
  needs === 'any' ? !isPan(kind) : needs === 'tinOrTray' ? kind === 'roastingTin' || kind === 'bakingTray' : needs === kind;

// oven|shelf|kit; a microwave step has neither shelf nor kit.
export const pickOf = (c) => `${c.oven.id}|${c.shelf?.id ?? ''}|${c.kit?.id ?? ''}`;

// What a step does in an oven, by its kind; null for a step that isn't in one.
const MODES = { oven: 'roast', grill: 'grill', microwave: 'microwave' };
export const modeOf = (step) => MODES[step.kind] || null;
export const inOven = (step) => step.kind in MODES;
// A step with kit that Placido chooses: every one in an oven but a microwave step.
export const usesKit = (step) => step.kind === 'oven' || step.kind === 'grill';
// "Same dish as the step before": what such a step's kitId can be, besides a piece of kit and 'auto'.
export const PREVIOUS = 'previous';
// A step that isn't kept to one piece of kit: Placido chooses it, or it follows the step before.
export const kitIsLeft = (step) => step.kitId === 'auto' || step.kitId === PREVIOUS;
export const can = (oven, mode) => (mode === 'roast' ? !!oven.kind && oven.kind !== 'none' : mode === 'grill' ? !!oven.grills : !!oven.microwaves);
// Whether a step's food is in a dish that can go in an oven: an oven or grill step's is, and a hob step's unless it's
// in a pan, in nothing, or in whichever pan Placido chooses. kitById: a Map of the plan's kit.
export const inDish = (step, kitById) => usesKit(step) || (step.kind === 'hob' && !!step.kitId && !!kitById.get(step.kitId) && !isPan(kitById.get(step.kitId).kind));
// Whether a step has begun: started or done, ticked or assumed.
export const hasBegun = (block) => !!block.state && block.state !== 'notStarted';
// What a hob step's lastPlacement names: "zone||kit", either half empty.
export const lastOnHob = (step) => { const [zone = '', , kit = ''] = String(step.lastPlacement || '').split('|'); return { zone, kit }; };
// The piece of kit a hob step is kept to: the one it names or, for one that has begun with its pan left to Placido,
// the one it was last in. null for a step in nothing, and for one whose pan is still his to choose.
export const heldOnHob = (block, kitById) => {
  const s = block.step;
  if (s.kitId !== 'auto') return s.kitId || null;
  return hasBegun(block) && kitById.has(lastOnHob(s).kit) ? lastOnHob(s).kit : null;
};
// The nearest step before steps[i] that has a dish, or null: by-hand, resting and microwave steps are passed over.
export const dishBefore = (steps, i, kitById) => { for (let k = i - 1; k >= 0; k--) if (inDish(steps[k], kitById)) return steps[k]; return null; };

// Tuning. CLOSE: a grill step, for each spare cm above the food, up to FAR. WARM: a microwave step in an oven that
// roasted or grilled in the JUST minutes before. COLD: a roast with less time to heat than its oven takes from cold,
// after a grill or microwave step.
const CLOSE = 1, FAR = 8, WARM = 2, COLD = 3;
export const JUST = 30, HEAT = 10;
// How long an oven takes to heat from cold: its own minutes, or HEAT for one that doesn't say.
export const heatOf = (oven) => (+oven?.heatMins > 0 ? +oven.heatMins : HEAT);
// Spare is above the food, not its tin: a deeper tin brings nothing closer. A food with no height counts from the
// shelf. Past FAR, a hundredth a cm keeps the least headroom the first choice without being worth a move. The most
// it can come to is under a rushed move's cost, so closeness alone never rushes one.
const closeness = (shelf, tall) => { const spare = Math.max(0, (+shelf.headroomCm || 0) - tall); return CLOSE * Math.min(FAR, spare) + 0.01 * Math.min(50, Math.max(0, spare - FAR)); };

// One dish through a part: what it costs for a step's food to leave the dish the step before it was in.
const CHANGE = 2;

// The costs of moving an oven's shelves: more than sharing a shelf once, less than sharing one twice or a crisping
// miss; and with under SHORT_MOVE minutes to do it in, enough more that a rushed move costs more than that miss.
// `short`, where a function takes it, is that many minutes for a caller that plans by another number.
const MOVE = 5, RUSHED = 4;
export const SHORT_MOVE = 2;

export const setupsOf = (oven) => oven.setups || [];
export const shelvesOf = (oven) => setupsOf(oven).flatMap((x) => x.shelves || []);
export const setupOfShelf = (oven, shelfId) => setupsOf(oven).find((x) => (x.shelves || []).some((s) => s.id === shelfId));

// What the oven's own dial reads for a fan temperature, and whether that's more than it goes up to.
export const dialTemp = (oven, tempC) => (oven.kind === 'conventional' ? tempC + 20 : tempC);
export const tooHot = (oven, tempC) => +oven.maxDialC > 0 && dialTemp(oven, +tempC || 0) > +oven.maxDialC;

// A shelf's name as two shelves are compared by it: capitals and the spaces at its ends make no difference.
export const shelfNameKey = (name) => String(name ?? '').trim().toLowerCase();

// Where a shelf is in its oven. With one setup, each shelf is its own place. With more, a shelf with the same name
// in two setups is in the same place in both, whatever the capitals; two of one name in one setup pair up in order.
export function placesIn(oven, setup) {
  const seen = new Map(), out = new Map();
  for (const shelf of setup.shelves || []) {
    if (setupsOf(oven).length < 2) { out.set(shelf.id, shelf); continue; }
    const name = shelfNameKey(shelf.name), n = seen.get(name) || 0;
    seen.set(name, n + 1);
    out.set(`${name}#${n}`, shelf);
  }
  return out;
}

export const placesOf = (kitchen) => new Map(kitchen.ovens.flatMap((o) => setupsOf(o).map((x) => [x, placesIn(o, x)])));

// Can what's at `place`, needing `need` cm, be in the oven while it's in `setup`? at: Map(setup → its places).
// Under the grill it has to be on the setup's top shelf, which is the first listed.
export const canStay = (at, x, setup) => {
  const shelf = at.get(setup)?.get(x.place);
  return !!shelf && x.need <= (+shelf.headroomCm || 0) && (x.mode !== 'grill' || shelf === setup.shelves[0]);
};
// Of two that go in together, the one first on the menu counts as first.
export const earlier = (a, b) => a.start < b.start || (a.start === b.start && a.n < b.n);

// The times an oven's shelves move, given what's in it: [{ b, setup, from, prev, last }] in order. The oven is set for
// whatever went in last, so the shelves move just before a food that needs them another way. b: that food.
// prev: the food that went in before it. last: the last food out that couldn't have stayed, if there is one.
export function shelfMoves(at, inOven) {
  const list = [...inOven].sort((p, q) => (earlier(p.b, q.b) ? -1 : 1)), out = [];
  for (let i = 1; i < list.length; i++) {
    const q = list[i], from = list[i - 1].setup;
    if (q.setup === from) continue;
    let last = null;
    for (let j = 0; j < i; j++) {
      const r = list[j];
      if (r.b.end <= q.b.start && (!last || r.b.end > last.b.end) && !canStay(at, r, q.setup)) last = r;
    }
    out.push({ b: q.b, setup: q.setup, from, prev: list[i - 1].b, last: last?.b || null });
  }
  return out;
}

const movesCost = (at, inOven, short) => shelfMoves(at, inOven).reduce((sum, m) => sum + MOVE + (m.last && m.b.start - m.last.end < short ? RUSHED : 0), 0);

// options.anyTemp: as if no oven had a maximum, to find out whether that's what leaves a step nowhere.
// options.only: the dishes a "same dish" step may be in. Without them such a step is placed as one left to Placido.
// In an oven with one setup a candidate names its shelf. With more it names the shelf's place, and which setups could
// have it there (`ways`, one per setup, null where it can't be): setupsFor() chooses among them for the whole oven.
export function candidates(kitchen, kit, block, { anyTemp = false, only = null } = {}) {
  const s = block.step, min = SIZES.indexOf(s.minSize || 'small'), height = block.unit.heightCm || 0, mode = modeOf(s);
  const ovens = kitchen.ovens.filter((o) => can(o, mode) && (s.ovenId === 'auto' || o.id === s.ovenId));
  if (mode === 'microwave') {
    // A started or done step stays in its oven.
    const was = block.state && block.state !== 'notStarted' && s.lastPlacement ? s.lastPlacement.split('|')[0] : null;
    return ovens.filter((o) => !was || !ovens.some((x) => x.id === was) || o.id === was).map((oven) => ({ oven, mode }));
  }
  const grill = mode === 'grill';
  const kits = only || (s.kitId && !kitIsLeft(s) ? kit.filter((x) => x.id === s.kitId)
    : kit.filter((x) => accepts(s.needs || 'any', x.kind) && SIZES.indexOf(x.size) >= min));
  // A started or done step stays where it was, unless someone has since pinned it somewhere else.
  const was = block.state && block.state !== 'notStarted' && s.lastPlacement ? s.lastPlacement.split('|') : null;
  const fixed = was && ovens.some((o) => o.id === was[0]) && kits.some((k) => k.id === was[2]) ? was : null;
  const out = [];
  for (const oven of ovens) {
    if (!grill && !anyTemp && tooHot(oven, s.tempC)) continue;
    const setups = setupsOf(oven), inSetup = setups.map((x) => placesIn(oven, x));
    for (const place of new Set(inSetup.flatMap((m) => [...m.keys()]))) for (const k of kits) {
      if (fixed && (oven.id !== fixed[0] || k.id !== fixed[2])) continue;
      const need = Math.max(height, +k.heightCm || 0);
      if (!fits([k], +oven.widthCm, +oven.depthCm)) continue;
      // fit: where it can be while the oven is set each way. ways: which of those it may go in under.
      const fit = inSetup.map((m, i) => { const shelf = m.get(place); return shelf && need <= (+shelf.headroomCm || 0) && (!grill || shelf === setups[i].shelves[0]) ? shelf : null; });
      const ways = fit.map((shelf) => (shelf && (!fixed || shelf.id === fixed[1]) ? shelf : null));
      if (!ways.some(Boolean)) continue;
      if (setups.length < 2) out.push({ oven, setup: setups[0], shelf: ways[0], kit: k, place, need, mode });
      else {
        // own: what going in under each setup costs this step by itself: a crisping miss or a grill too far above, and
        // not being where it was.
        const own = ways.map((shelf) => (!shelf ? Infinity : (grill ? closeness(shelf, height) : s.wantsCrisping && !shelf.crisps ? 8 : 0)
          + (s.lastPlacement && s.lastPlacement !== `${oven.id}|${shelf.id}|${k.id}` ? 0.5 : 0)));
        out.push({ oven, kit: k, place, need, fit, ways, own, mode });
      }
    }
  }
  return out;
}

// The setup an oven is in as each food goes in, for the least cost: [cost, setups], cost being hard × 1000 + soft.
// list: what's in the oven, each { b, fit, own } as candidates() gives them. Hard: a food still in that can't stay
// when another goes in under a different setup. Soft: each move, a rushed one a little more, and each step's own.
// It tries every setup for each food in turn, keeping the best way of reaching each.
export function setupsFor(oven, list, labels = false, short = SHORT_MOVE) {
  const k = setupsOf(oven).length, order = [...list].sort((p, q) => (earlier(p.b, q.b) ? -1 : 1)), from = [];
  let cost = new Array(k).fill(0);
  for (let i = 0; i < order.length; i++) {
    const x = order[i], next = new Array(k), back = new Array(k);
    for (let s = 0; s < k; s++) {
      if (x.own[s] === Infinity) { next[s] = Infinity; continue; }
      let stuck = 0, lastOut = -Infinity;
      for (let j = 0; j < i; j++) {
        const r = order[j];
        if (r.fit[s]) continue;
        if (r.b.end > x.b.start) stuck++;
        else if (r.b.end > lastOut) lastOut = r.b.end;
      }
      const move = i ? MOVE + (x.b.start - lastOut < short ? RUSHED : 0) : 0;
      let best = Infinity;
      for (let was = 0; was < k; was++) {
        const v = cost[was] + (was === s ? 0 : move);
        if (v < best) { best = v; back[s] = was; }
      }
      next[s] = best + x.own[s] + 1000 * stuck;
    }
    cost = next;
    from.push(back);
  }
  let end = 0;
  for (let s = 1; s < k; s++) if (cost[s] < cost[end]) end = s;
  if (!labels) return [order.length ? cost[end] : 0, null];
  const chosen = new Map();
  for (let i = order.length - 1, s = end; i >= 0; s = from[i][s], i--) chosen.set(order[i], s);
  return [order.length ? cost[end] : 0, chosen];
}

// What an oven's steps cost for how it's used between them: a microwave step after roasting or grilling, and a roast
// with too little time to heat after a grill or microwave step. list: [{ b, mode }]. heat: how long the oven takes
// from cold. events.js tells the same story.
export function coldStart(list, r, heat = HEAT) {
  if (list.some((q) => q !== r && q.mode === 'roast' && q.b.start <= r.b.start && r.b.start < q.b.end && earlier(q.b, r.b))) return null;
  let last = null;
  for (const q of list) if (q !== r && q.b.end <= r.b.start && (!last || q.b.end > last.b.end || (q.b.end === last.b.end && q.mode !== 'roast'))) last = q;
  return last && last.mode !== 'roast' && r.b.start - last.b.end < heat ? { after: last.b, gap: r.b.start - last.b.end } : null;
}
const betweenModes = (list, heat) => list.reduce((sum, x) => sum
  + (x.mode === 'microwave' && list.some((r) => r.mode !== 'microwave' && r.b.end <= x.b.start && x.b.start - r.b.end < JUST) ? WARM : 0)
  + (x.mode === 'roast' && coldStart(list, x, heat) ? COLD : 0), 0);

// [hard, soft] for putting block b at candidate c, given what's already placed. base: Map(oven → what its setups
// cost without b), kept by the caller for as long as `placed` stays the same.
export function costOf(kitById, b, c, placed, base = new Map(), short = SHORT_MOVE) {
  let hard = 0, soft = 0, mixed = c.mode !== 'roast';
  const T = +b.step.tempC || 0, sameShelf = [];
  for (const p of placed) {
    const a = p.b, ov = overlap(a, b);
    // Within one part, or one food's finishing steps, the food stays in its dish: that's no wash-up, and no clash.
    const part = a.unit === b.unit;
    if (c.kit && p.kitId === c.kit.id) {
      if (ov && !part) hard++;
      else if (!part && !c.kit.noWash) {
        soft += 2;
        const gap = a.end <= b.start ? b.start - a.end : a.start - b.end;
        if (gap < 10) soft += 5;
      }
    } else if (part && c.kit && p.kitId) {
      // The two of them one after the other, with no dish between: whichever is second leaves the first one's dish.
      const steps = b.unit.steps, i = steps.indexOf(a.step), j = steps.indexOf(b.step), [first, then] = i < j ? [a.step, b.step] : [b.step, a.step];
      if (inDish(first, kitById) && inDish(then, kitById) && dishBefore(steps, Math.max(i, j), kitById) === first) soft += CHANGE;
    }
    if (!p.oven || p.oven !== c.oven) continue;
    if (p.mode !== 'roast') mixed = true;
    // An oven does one thing at a time, and microwaves one thing at a time.
    if (p.mode !== c.mode || c.mode === 'microwave') { if (ov) hard++; continue; }
    if (c.mode === 'grill') { if (ov) { if (p.place === c.place) { soft += 4; sameShelf.push(p); } else soft += 1; } continue; }
    const at = +a.step.tempC || 0;
    if (ov) {
      const d = Math.abs(at - T);
      if (d > 15) hard++;
      else if (d > 0) soft += 10;
      if (p.place === c.place) { soft += 4; sameShelf.push(p); } else soft += 1;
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
  // Only an oven that grills or microwaves today has anything to pay for between its modes.
  if (mixed) {
    const list = placed.filter((p) => p.oven === c.oven);
    soft += betweenModes([...list, { b, mode: c.mode }], heatOf(c.oven)) - betweenModes(list, heatOf(c.oven));
  }
  if (c.mode === 'microwave') return [hard, soft + (b.step.lastPlacement && b.step.lastPlacement !== pickOf(c) ? 0.5 : 0)];
  // How big its dish is isn't a "same dish" step's to choose.
  if (b.step.kitId !== PREVIOUS) soft += 0.3 * Math.max(0, SIZES.indexOf(c.kit.size) - SIZES.indexOf(b.step.minSize || 'small'));
  if (c.shelf) {
    if (c.mode === 'grill') soft += closeness(c.shelf, b.unit.heightCm || 0);
    else if (b.step.wantsCrisping && !c.shelf.crisps) soft += 8;
    if (b.step.lastPlacement && b.step.lastPlacement !== pickOf(c)) soft += 0.5;
    return [hard, soft];
  }
  // An oven with more than one setup: what its setups cost with this step in it, less what they cost without.
  if (!base.has(c.oven)) { const on = placed.filter((p) => p.oven === c.oven && p.own); base.set(c.oven, [on, setupsFor(c.oven, on, false, short)[0]]); }
  const [on, without] = base.get(c.oven), more = setupsFor(c.oven, [...on, { b, fit: c.fit, own: c.own }], false, short)[0] - without;
  const moreHard = Math.floor(more / 1000 + 1e-6);
  return [hard + moreHard, soft + Math.round((more - 1000 * moreHard) * 1e6) / 1e6];
}

// A food that could as well go in after a move as before it goes in after: the shelves move as early as they can,
// which is when the last food that can't stay comes out. Changes `place`; costs nothing, and breaks nothing.
function moveEarly(oven, places, place, blocks, short) {
  const list = blocks.filter((b) => place.get(b.step.id)?.oven === oven && place.get(b.step.id).shelf).map((b) => ({ ...place.get(b.step.id), b })).sort((p, q) => (earlier(p.b, q.b) ? -1 : 1));
  for (let again = true, tries = 0; again && tries < 100; tries++) {
    again = false;
    for (const m of shelfMoves(places, list)) {
      const i = list.findIndex((x) => x.b === m.prev), p = list[i], shelf = places.get(m.setup).get(p.place);
      const begun = p.b.state && p.b.state !== 'notStarted', here = list.filter((r) => r !== p && earlier(r.b, p.b) && r.b.end > p.b.start);
      if (begun || !canStay(places, p, m.setup) || (p.b.step.wantsCrisping && p.shelf.crisps && !shelf.crisps)) continue;
      if (p.mode === 'grill' && (+shelf.headroomCm || 0) > (+p.shelf.headroomCm || 0)) continue;
      if (here.some((r) => r.setup !== m.setup && !canStay(places, r, m.setup))) continue;
      const next = list.map((x) => (x === p ? { ...p, setup: m.setup, shelf } : x));
      if (movesCost(places, next, short) > movesCost(places, list, short)) continue;
      const { b, ...choice } = next[i];
      list[i] = next[i];
      place.set(b.step.id, choice);
      again = true;
      break;
    }
  }
}

// Gives every step in an oven with more than one setup its setup and its shelf there. Changes `place`.
function settleSetups(kitchen, place, blocks, short) {
  const places = placesOf(kitchen);
  for (const oven of kitchen.ovens) {
    if (setupsOf(oven).length < 2) continue;
    const list = blocks.filter((b) => place.get(b.step.id)?.oven === oven && place.get(b.step.id).own).map((b) => ({ ...place.get(b.step.id), b }));
    for (const [x, s] of setupsFor(oven, list, true, short)[1]) {
      place.set(x.b.step.id, { oven, setup: setupsOf(oven)[s], shelf: x.ways[s], kit: x.kit, place: x.place, need: x.need, mode: x.mode });
    }
    moveEarly(oven, places, place, blocks, short);
  }
}

// "Same dish as the step before", a part at a time. Returns the candidates of every step with kit, Map(block → list),
// and Map(block → { kit }) for the steps that share a dish Placido has yet to choose: the search gives it to the first
// of them it places, and holds the rest to it. Each keeps only the dishes that suit every step sharing with it.
// A "same dish" step with no dish before it is placed as one left to Placido. One that none of the dishes before it
// suits has no candidates, and nor has one whose step before has nowhere to go.
function sameDish(kitchen, kit, blocks, kitById) {
  const cands = new Map(), groups = new Map(), runs = [];
  const parts = new Map();
  for (const b of blocks) if (usesKit(b.step) || b.step.kind === 'hob') parts.set(b.unit, [...(parts.get(b.unit) || []), b]);
  for (const [unit, list] of parts) {
    // run: the steps so far that share one dish, and the dishes it could be.
    let run = null;
    for (const b of list.sort((p, q) => unit.steps.indexOf(p.step) - unit.steps.indexOf(q.step))) {
      const s = b.step;
      if (!inDish(s, kitById)) continue;
      if (s.kind === 'hob') { run = { kits: [kitById.get(s.kitId)], steps: [] }; runs.push(run); continue; }
      const follows = s.kitId === PREVIOUS && run, c = candidates(kitchen, kit, b, follows ? { only: run.kits } : {});
      cands.set(b, c);
      if (follows && !c.length) continue;
      if (!follows) { run = { kits: [], steps: [] }; runs.push(run); }
      run.steps.push(b);
      run.kits = [...new Set(c.map((x) => x.kit))];
    }
  }
  for (const { kits, steps } of runs) {
    const ids = new Set(kits.map((k) => k.id)), group = { kit: null };
    for (const b of steps) {
      cands.set(b, cands.get(b).filter((x) => ids.has(x.kit.id)));
      if (steps.length > 1 && ids.size > 1) groups.set(b, group);
    }
  }
  return { cands, groups };
}

// place: Map(stepId → {oven, setup, shelf, kit, place, need, mode} | null); a microwave step's has only its oven and
// mode. Cost is hard × 1000 + soft, so fewer hard always wins.
export function solve(kitchen, kit, blocks, budget = BUDGET, short = SHORT_MOVE) {
  const kitById = new Map(kit.map((x) => [x.id, x]));
  // Kit already in use on the hob. A pan Placido has yet to choose isn't: it never goes in an oven.
  const placed = blocks.filter((b) => b.step.kind === 'hob' && heldOnHob(b, kitById)).map((b) => ({ b, oven: null, shelf: null, kitId: heldOnHob(b, kitById) }));
  const { cands, groups } = sameDish(kitchen, kit, blocks, kitById);
  const order = blocks.filter((b) => inOven(b.step)).map((b) => ({ b, c: cands.get(b) || candidates(kitchen, kit, b), group: groups.get(b) || null }))
    .sort((x, y) => x.c.length - y.c.length || (y.b.end - y.b.start) - (x.b.end - x.b.start));
  const choice = new Map();
  let best = null, nodes = 0;
  (function dfs(i, h, s) {
    if (best && h * 1000 + s >= best.cost) return;
    if (++nodes > budget && best) return;
    if (i === order.length) { best = { cost: h * 1000 + s, hard: h, soft: s, place: new Map(choice) }; return; }
    const { b, group } = order[i], c = group?.kit ? order[i].c.filter((x) => x.kit.id === group.kit) : order[i].c;
    if (!c.length) { choice.set(b.step.id, null); dfs(i + 1, h + 5, s); choice.delete(b.step.id); return; }
    const base = new Map(), first = group && !group.kit;
    const opts = c.map((x) => { const [dh, ds] = costOf(kitById, b, x, placed, base, short); return { x, v: dh * 1000 + ds, dh, ds }; }).sort((p, q) => p.v - q.v);
    for (const { x, dh, ds } of opts) {
      if (first) group.kit = x.kit.id;
      placed.push({ b, oven: x.oven, place: x.place, kitId: x.kit?.id, fit: x.fit, own: x.own, mode: x.mode });
      choice.set(b.step.id, x);
      dfs(i + 1, h + dh, s + ds);
      placed.pop();
      choice.delete(b.step.id);
      if (first) group.kit = null;
      if (nodes > budget && best) break;
    }
  })(0, 0, 0);
  if (best) settleSetups(kitchen, best.place, blocks, short);
  return { ...(best || { cost: 0, hard: 0, soft: 0, place: new Map() }), nodes };
}
