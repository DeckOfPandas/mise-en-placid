// What an oven is like inside, and what fits in it: where each shelf of each setup is drawn, which shelves stay put,
// and which kit goes on which shelf. Kitchen draws its pictures from this and Plan its lanes. No page, no plan.
import { fits } from './geometry.js';
import { can, placesIn, setupsOf } from './planner.js';

const cm = (x) => Math.max(0, +x || 0);
// Sums of headrooms, without the dust floating point leaves: 5.5 + 21 is 26.5.
const tidy = (x) => Math.round(x * 100) / 100;

// An oven with shelves: one that roasts or grills. One that only microwaves has none to draw or to fit kit on.
export const hasShelves = (oven) => can(oven, 'roast') || can(oven, 'grill');

// The places of each setup, as placesIn() names them, in the order listed: [key, shelf] pairs.
const listed = (oven) => setupsOf(oven).map((x) => [...placesIn(oven, x)]);
// The places that are in every setup of an oven that has more than one: those shelves stay put.
function inEvery(oven) {
  const all = listed(oven);
  return all.length < 2 ? [] : all[0].map(([key]) => key).filter((key) => all.every((places) => places.some(([k]) => k === key)));
}

// Where to draw each shelf, in cm down from the top of the inside.
// - A shelf's depth is the headrooms from the top down to it, its own included.
// - A place that is in every setup is drawn at one depth in all of them: the deepest it comes to in any.
// - A shelf listed after one that was drawn deeper than it comes keeps its own headroom below it.
// - Two places that stay put but are listed one way round here and the other way there can't both be at one depth
//   and in order: those are drawn as they come, in the order listed, and `outOfOrder` names them.
// Gives { heightCm, setups: [{ id, name, shelves: [{ id, name, key, depthCm, spaceCm, headroomCm, crisps, stays }] }],
// outOfOrder: [shelf names] }. spaceCm: how tall its space is drawn. stays: it is drawn at one depth in every setup.
export function insideOf(oven) {
  const setups = setupsOf(oven), all = listed(oven);
  const fixed = new Map(inEvery(oven).map((key) => [key, 0])), outOfOrder = [];
  // One pass down every setup: each fixed place is pushed to the deepest it reaches. true if any moved.
  const pass = () => {
    const moved = new Set();
    for (const places of all) {
      let above = 0;
      for (const [key, shelf] of places) {
        const reach = tidy(above + cm(shelf.headroomCm));
        if (fixed.has(key) && reach > fixed.get(key)) { fixed.set(key, reach); moved.add(key); }
        above = fixed.has(key) ? fixed.get(key) : reach;
      }
    }
    return moved;
  };
  // Depths settle within a pass for each fixed place. Any still moving after that are chasing each other.
  for (;;) {
    let moved = new Set();
    for (let n = 0; n <= fixed.size; n++) { moved = pass(); if (!moved.size) break; }
    if (!moved.size) break;
    for (const key of moved) { fixed.delete(key); outOfOrder.push(all[0].find(([k]) => k === key)[1].name); }
    for (const key of fixed.keys()) fixed.set(key, 0);
  }
  const drawn = setups.map((x, i) => {
    let above = 0;
    const shelves = all[i].map(([key, shelf]) => {
      const depthCm = fixed.has(key) ? fixed.get(key) : tidy(above + cm(shelf.headroomCm));
      const out = { id: shelf.id, name: shelf.name, key, depthCm, spaceCm: tidy(depthCm - above), headroomCm: cm(shelf.headroomCm), crisps: !!shelf.crisps, stays: fixed.has(key) };
      above = depthCm;
      return out;
    });
    return { id: x.id, name: x.name, shelves };
  });
  return { heightCm: Math.max(0, ...drawn.flatMap((x) => x.shelves.map((s) => s.depthCm))), setups: drawn, outOfOrder };
}

// What becomes of a shelf when the oven's shelves are moved to another setup: 'stays' when its place is in every
// setup, 'same' when it's in some others (`setups`: their names), 'moves' when it's in this one alone. null in an
// oven with one setup, where nothing moves.
export function whenMoving(oven, setupId, shelfId) {
  const setups = setupsOf(oven), all = listed(oven), i = setups.findIndex((x) => x.id === setupId);
  if (setups.length < 2 || i < 0) return null;
  const key = all[i].find(([, s]) => s.id === shelfId)?.[0];
  if (key == null) return null;
  const others = setups.filter((x, j) => j !== i && all[j].some(([k]) => k === key));
  return { kind: others.length === setups.length - 1 ? 'stays' : others.length ? 'same' : 'moves', setups: others.map((x) => x.name) };
}

// The places of an oven, for choosing which stay when a setup is added: one for each place in any setup, in the
// order they are first listed. { key, name, crisps, depthCm: the deepest it is drawn in any setup, every: it's in
// all of them }. Its name and whether it crisps are the first listed shelf's.
export function placesOfOven(oven) {
  const inside = insideOf(oven), every = new Set(inEvery(oven)), out = new Map();
  for (const x of inside.setups) for (const s of x.shelves) {
    const was = out.get(s.key);
    if (!was) out.set(s.key, { key: s.key, name: s.name, crisps: s.crisps, depthCm: s.depthCm, every: every.has(s.key) });
    else was.depthCm = Math.max(was.depthCm, s.depthCm);
  }
  return [...out.values()];
}

const tins = (kit) => kit.filter((x) => x.kind !== 'pan');
const sits = (oven, piece) => fits([piece], cm(oven.widthCm), cm(oven.depthCm));

// Every piece of kit but pans, for one shelf: { fits, tooTall: for this shelf, tooBig: for this oven }, each in the
// kit's own order. A piece fits when it goes in the oven alone and is no taller than the shelf's headroom.
export function fitsOn(oven, shelf, kit) {
  const out = { fits: [], tooTall: [], tooBig: [] };
  for (const piece of tins(kit)) (!sits(oven, piece) ? out.tooBig : cm(piece.heightCm) > cm(shelf.headroomCm) ? out.tooTall : out.fits).push(piece);
  return out;
}

// For one piece of kit: the ovens of this kitchen where it fits on at least one shelf of one setup. `of`: how many
// ovens have shelves. why: with none, 'big' when no oven is wide and deep enough for it, else 'tall'.
export function ovensFor(kitchen, piece) {
  const withShelves = kitchen.ovens.filter(hasShelves), wide = withShelves.filter((o) => sits(o, piece));
  const ovens = wide.filter((o) => setupsOf(o).some((x) => (x.shelves || []).some((s) => cm(piece.heightCm) <= cm(s.headroomCm))));
  return { ovens, of: withShelves.length, why: ovens.length ? null : wide.length ? 'tall' : 'big' };
}
