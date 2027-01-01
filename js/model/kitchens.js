// Changes made on the Kitchen page. Kitchens hold ovens, each with its shelf setups, and hob zones; kit is shared by
// every kitchen.
import { uid } from './time.js';
import { isPan, setupsOf, shelfNameKey, shelvesOf, usesKit, HEAT } from './planner.js';
import { insideOf, placesOfOven } from './ovens.js';
import { plainName, unloaded } from './adding.js';
import { t } from '../strings.js';

const NUMBERS = new Set(['widthCm', 'depthCm', 'headroomCm', 'heightCm']);

export const kitchenOf = (doc, id) => doc.kitchens.find((x) => x.id === id);

// The kitchen the page shows: the one picked there, else the current plan's.
export function shownKitchen(doc, plan) {
  return kitchenOf(doc, doc.ui.kitchenShown) || kitchenOf(doc, plan?.kitchenId) || doc.kitchens[0];
}

const ovenOf = (kitchen, id) => kitchen?.ovens.find((o) => o.id === id);

function target(doc, kitchenId, kind, id, ovenId) {
  const kitchen = kitchenOf(doc, kitchenId);
  switch (kind) {
    case 'kitchen': return kitchen;
    case 'oven': return ovenOf(kitchen, id);
    case 'setup': return setupsOf(ovenOf(kitchen, ovenId) || {}).find((x) => x.id === id);
    case 'shelf': return shelvesOf(ovenOf(kitchen, ovenId) || {}).find((s) => s.id === id);
    case 'hob': return kitchen?.hobZones.find((h) => h.id === id);
    case 'kit': return doc.kit.find((x) => x.id === id);
  }
  return null;
}

export function setField(doc, kitchenId, kind, id, field, raw, ovenId = null) {
  const obj = target(doc, kitchenId, kind, id, ovenId);
  if (!obj) return;
  // A maximum of nothing is no maximum, a power of nothing isn't known, and a heating time of nothing is the usual one.
  // A name is one line, without the spaces around it.
  const value = field === 'name' && typeof raw === 'string' ? raw.replace(/\s*[\r\n]+\s*/g, ' ').trim() : raw;
  obj[field] = field === 'maxDialC' || field === 'microwaveWatts' || field === 'heatMins' ? Math.max(0, +value || 0) || null : NUMBERS.has(field) ? Math.max(0, +value || 0) : value;
}

// A new oven's one shelf, and a shelf with no inside to go by.
const HEADROOM = 18;
const shelf = (name, headroomCm) => ({ id: uid('h'), name, headroomCm, crisps: true });
// A new shelf's name: "Shelf", then "Shelf 2", "Shelf 3": the first that no shelf in any setup of its oven has. Two
// shelves of one name in two setups are one place (placesIn() in planner.js), and a new shelf is a place of its own.
function newShelfName(oven) {
  const taken = new Set(shelvesOf(oven || {}).map((s) => shelfNameKey(s.name)));
  for (let n = 1; ; n++) {
    const name = n === 1 ? t('shelf.newName') : t('shelf.newNameN', { n });
    if (!taken.has(shelfNameKey(name))) return name;
  }
}
const oneSetup = (shelves) => [{ id: uid('u'), name: '', how: '', shelves }];
const fanOven = (name, shelves) => ({ id: uid('o'), name, kind: 'fan', grills: false, microwaves: false, microwaveWatts: null, widthCm: 45, depthCm: 40, maxDialC: null, heatMins: HEAT, setups: oneSetup(shelves) });

export function newKitchen(doc) {
  const kitchen = {
    id: uid('kn'), name: t('kitchen.newName'),
    ovens: [fanOven(t('skeleton.oven'), [shelf(t('skeleton.upper'), 18), shelf(t('skeleton.lower'), 20)])],
    hobZones: [1, 2, 3, 4].map((n) => ({ id: uid('z'), name: t('skeleton.zone', { n }), note: '' })),
  };
  doc.kitchens.push(kitchen);
  doc.ui.kitchenShown = kitchen.id;
  return kitchen;
}

// Oven, shelf and zone ids stay the same, so a plan moved to the copy keeps its pins.
export function copyKitchen(doc, kitchenId) {
  const from = kitchenOf(doc, kitchenId);
  const copy = { ...structuredClone(from), id: uid('kn'), name: t('kitchen.copyName', { name: from.name }) };
  doc.kitchens.push(copy);
  doc.ui.kitchenShown = copy.id;
  return copy;
}

export function addOven(doc, kitchenId) {
  const oven = fanOven(t('oven.newName'), [shelf(t('shelf.newName'), HEADROOM)]);
  kitchenOf(doc, kitchenId)?.ovens.push(oven);
  return oven;
}

// The new shelf goes first, at the top, with half the headroom of the shelf that was first, which keeps the other
// half: the shelves below stay where they were. In an empty setup it gets the whole inside. setupId: which setup
// gets it; the oven's first, if none is named.
export function addShelf(doc, kitchenId, ovenId, setupId = null) {
  const oven = ovenOf(kitchenOf(doc, kitchenId), ovenId), setups = setupsOf(oven || {});
  const setup = setups.find((x) => x.id === setupId) || setups[0], first = setup?.shelves[0];
  if (!setup) return null;
  const half = first ? Math.round((+first.headroomCm || 0) * 50) / 100 : 0;
  const added = shelf(newShelfName(oven), first ? half : insideOf(oven).heightCm || HEADROOM);
  if (first) first.headroomCm = Math.round(((+first.headroomCm || 0) - half) * 100) / 100;
  setup.shelves.unshift(added);
  return added;
}

const shelvesWith = (kitchen, ovenId, shelfId) => setupsOf(ovenOf(kitchen, ovenId) || {}).find((x) => x.shelves.some((s) => s.id === shelfId))?.shelves;
// Whether a shelf can go one place up (by -1) or down (by 1) within its setup.
export function canMoveShelf(doc, kitchenId, ovenId, shelfId, by) {
  const list = shelvesWith(kitchenOf(doc, kitchenId), ovenId, shelfId), to = list ? list.findIndex((s) => s.id === shelfId) + by : -1;
  return to >= 0 && to < (list?.length ?? 0);
}
// Each shelf keeps its own headroom, so the ones that swap change depth and no other does.
export function moveShelf(doc, kitchenId, ovenId, shelfId, by) {
  if (!canMoveShelf(doc, kitchenId, ovenId, shelfId, by)) return;
  const list = shelvesWith(kitchenOf(doc, kitchenId), ovenId, shelfId), i = list.findIndex((s) => s.id === shelfId);
  [list[i], list[i + by]] = [list[i + by], list[i]];
}

// The shelves a new setup starts with: only those that stay exactly where they are (`stays`: their places, as
// placesOfOven() keys them), each with its name and the headroom that keeps it at its depth. With none, one shelf as
// tall as the inside, with a name no shelf of the oven has.
export function shelvesThatStay(oven, stays = []) {
  const kept = placesOfOven(oven).filter((p) => stays.includes(p.key)).sort((a, b) => a.depthCm - b.depthCm);
  let above = 0;
  const shelves = kept.map((p) => {
    const made = { ...shelf(p.name, Math.round((p.depthCm - above) * 100) / 100), crisps: p.crisps };
    above = p.depthCm;
    return made;
  });
  return shelves.length ? shelves : [shelf(newShelfName(oven), insideOf(oven).heightCm || HEADROOM)];
}

// Every setup needs a name once there are two: one without becomes "Setup 3", and the one already there "Setup 1".
export function addSetup(doc, kitchenId, ovenId, { stays = [], name = '', how = '' } = {}) {
  const oven = ovenOf(kitchenOf(doc, kitchenId), ovenId), setups = setupsOf(oven || {});
  if (!setups.length) return null;
  const shelves = shelvesThatStay(oven, stays);
  setups.forEach((x, i) => { if (!String(x.name ?? '').trim()) x.name = t('setup.newName', { n: i + 1 }); });
  const setup = { id: uid('u'), name: String(name).trim() || t('setup.newName', { n: setups.length + 1 }), how: String(how).trim(), shelves };
  setups.push(setup);
  return setup;
}

export function addHob(doc, kitchenId) {
  const zone = { id: uid('z'), name: t('hob.newName'), note: '' };
  kitchenOf(doc, kitchenId)?.hobZones.push(zone);
  return zone;
}

export function addKit(doc, kind) {
  const piece = kind === 'pan'
    ? { id: uid('k'), name: t('kit.newPan'), kind: 'pan', size: 'medium' }
    : { id: uid('k'), name: t('kit.newTin'), kind: 'roastingTin', size: 'medium', widthCm: 35, depthCm: 25, heightCm: 6 };
  doc.kit.push(piece);
  return piece;
}

const everyStep = (doc) => doc.plans.flatMap((p) => p.items.flatMap((i) => [...i.parts.flatMap((c) => c.steps), ...(i.finish?.steps || [])]));

// kind: kitchen, oven, setup and shelf (with ovenId), hob, kit. An oven keeps its last setup. Steps pinned to an oven
// that goes stay pinned, and the plan flags them. Steps set to a zone that goes are Placido's to place (settleZones()
// in edit.js). Oven and grill steps that used kit that goes ask him for the same kind and size; hob steps cook in
// nothing.
export function remove(doc, kitchenId, kind, id, ovenId = null) {
  const kitchen = kitchenOf(doc, kitchenId);
  if (kind === 'kitchen' && doc.kitchens.length > 1) {
    doc.kitchens = doc.kitchens.filter((x) => x.id !== id);
    for (const plan of doc.plans) if (plan.kitchenId === id) plan.kitchenId = doc.kitchens[0].id;
    if (!kitchenOf(doc, doc.ui.kitchenShown)) doc.ui.kitchenShown = doc.kitchens[0].id;
  }
  if (kind === 'oven' && kitchen) kitchen.ovens = kitchen.ovens.filter((o) => o.id !== id);
  if (kind === 'shelf') {
    const oven = ovenOf(kitchen, ovenId);
    for (const x of setupsOf(oven || {})) x.shelves = x.shelves.filter((s) => s.id !== id);
  }
  if (kind === 'setup') {
    const oven = ovenOf(kitchen, ovenId);
    if (oven && setupsOf(oven).length > 1) oven.setups = oven.setups.filter((x) => x.id !== id);
  }
  if (kind === 'hob' && kitchen) kitchen.hobZones = kitchen.hobZones.filter((h) => h.id !== id);
  if (kind === 'kit') {
    const piece = doc.kit.find((x) => x.id === id);
    if (!piece) return;
    doc.kit = doc.kit.filter((x) => x !== piece);
    for (const step of everyStep(doc)) {
      if (step.kitId !== id) continue;
      if (usesKit(step)) {
        step.kitId = 'auto';
        if (!isPan(piece.kind)) { step.needs = piece.kind; step.minSize = piece.size; }
      } else step.kitId = null;
    }
  }
}

/* ---------- the same tin twice ---------- */

const measures = (x) => [x.widthCm, x.depthCm, x.heightCm];
export const sameMeasures = (a, b) => a.size === b.size && measures(a).every((v, i) => (+v || 0) === (+measures(b)[i] || 0));

// The first two entries that look like one piece of kit: the same kind, and the same name but for capitals, outer
// spaces and the "(loaded …)" a load adds. Loading a file can leave two. null when there are none.
export function twiceInKit(doc) {
  for (const [i, a] of doc.kit.entries()) {
    const b = doc.kit.slice(i + 1).find((x) => x.kind === a.kind && plainName(x.name) === plainName(a.name));
    if (b) return [a, b];
  }
  return null;
}

// Two entries become the first of them, with the measurements of `rightId` (either one's), for every plan. Every
// step that used either uses it, pins and where Placido last put things included, and no plan is kept from it.
export function makeOne(doc, keepId, otherId, rightId = keepId) {
  const keep = doc.kit.find((x) => x.id === keepId), other = doc.kit.find((x) => x.id === otherId);
  if (!keep || !other || keep === other) return null;
  const right = rightId === otherId ? other : keep;
  for (const f of ['size', 'widthCm', 'depthCm', 'heightCm']) if (f in right) keep[f] = right[f]; else delete keep[f];
  keep.name = unloaded(keep.name);
  delete keep.onlyFor;
  doc.kit = doc.kit.filter((x) => x !== other);
  for (const plan of doc.plans) {
    if (!plan.withoutKit) continue;
    plan.withoutKit = plan.withoutKit.filter((id) => id !== keepId && id !== otherId);
    if (!plan.withoutKit.length) delete plan.withoutKit;
  }
  for (const step of everyStep(doc)) {
    if (step.kitId === otherId) step.kitId = keepId;
    if (!step.lastPlacement) continue;
    const [oven, at, tin] = step.lastPlacement.split('|');
    if (tin === otherId) step.lastPlacement = [oven, at, keepId].join('|');
  }
  return keep;
}

// They're two: the second gets a name of its own, "WX 30 deep (2)", so it isn't asked about again.
export function theyAreTwo(doc, keepId, otherId) {
  const keep = doc.kit.find((x) => x.id === keepId), other = doc.kit.find((x) => x.id === otherId);
  if (!keep || !other) return null;
  const taken = new Set(doc.kit.filter((x) => x !== other).map((x) => plainName(x.name))), stem = unloaded(keep.name);
  for (let n = 2; ; n++) {
    const tried = `${stem} (${n})`;
    if (!taken.has(plainName(tried))) { other.name = tried; return other; }
  }
}
