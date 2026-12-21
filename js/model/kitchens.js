// Changes made on the Kitchen page. Kitchens hold ovens, each with its shelf setups, and hob zones; kit is shared by
// every kitchen.
import { uid } from './time.js';
import { setupsOf, shelvesOf, usesKit } from './planner.js';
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
  // A maximum of nothing is no maximum, and a power of nothing isn't known.
  obj[field] = field === 'maxDialC' || field === 'microwaveWatts' ? Math.max(0, +raw || 0) || null : NUMBERS.has(field) ? Math.max(0, +raw || 0) : raw;
}

const shelf = (name, headroomCm) => ({ id: uid('h'), name, headroomCm, crisps: true });
const oneSetup = (shelves) => [{ id: uid('u'), name: '', how: '', shelves }];
const fanOven = (name, shelves) => ({ id: uid('o'), name, kind: 'fan', grills: false, microwaves: false, microwaveWatts: null, widthCm: 45, depthCm: 40, maxDialC: null, setups: oneSetup(shelves) });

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
  kitchenOf(doc, kitchenId)?.ovens.push(fanOven(t('oven.newName'), [shelf(t('shelf.newName'), 18)]));
}

// setupId: which setup gets it; the oven's first, if none is named.
export function addShelf(doc, kitchenId, ovenId, setupId = null) {
  const setups = setupsOf(ovenOf(kitchenOf(doc, kitchenId), ovenId) || {});
  (setups.find((x) => x.id === setupId) || setups[0])?.shelves.push(shelf(t('shelf.newName'), 18));
}

// A copy of the oven's last setup, so that its shelves keep their names and are the same shelves in both. Every
// setup needs a name once there are two.
export function addSetup(doc, kitchenId, ovenId) {
  const setups = setupsOf(ovenOf(kitchenOf(doc, kitchenId), ovenId) || {}), from = setups.at(-1);
  if (!from) return;
  setups.forEach((x, i) => { if (!String(x.name ?? '').trim()) x.name = t('setup.newName', { n: i + 1 }); });
  setups.push({ ...structuredClone(from), id: uid('u'), name: t('setup.newName', { n: setups.length + 1 }), how: '', shelves: from.shelves.map((s) => ({ ...structuredClone(s), id: uid('h') })) });
}

export function addHob(doc, kitchenId) {
  kitchenOf(doc, kitchenId)?.hobZones.push({ id: uid('z'), name: t('hob.newName'), note: '' });
}

export function addKit(doc, kind) {
  doc.kit.push(kind === 'pan'
    ? { id: uid('k'), name: t('kit.newPan'), kind: 'pan', size: 'medium' }
    : { id: uid('k'), name: t('kit.newTin'), kind: 'roastingTin', size: 'medium', widthCm: 35, depthCm: 25, heightCm: 6 });
}

const everyStep = (doc) => doc.plans.flatMap((p) => p.items.flatMap((i) => [...i.parts.flatMap((c) => c.steps), ...(i.finish?.steps || [])]));

// kind: kitchen, oven, setup and shelf (with ovenId), hob, kit. An oven keeps its last setup. Steps pinned to an oven or zone that goes stay
// pinned, and the plan flags them; steps that used kit that goes ask Placido for the same kind and size.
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
        if (piece.kind !== 'pan') { step.needs = piece.kind; step.minSize = piece.size; }
      } else step.kitId = null;
    }
  }
}
