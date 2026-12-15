// Changes made on the Kitchen page. Kitchens hold ovens, shelves and hob zones; kit is shared by every kitchen.
import { uid } from './time.js';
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
    case 'shelf': return ovenOf(kitchen, ovenId)?.shelves.find((s) => s.id === id);
    case 'hob': return kitchen?.hobZones.find((h) => h.id === id);
    case 'kit': return doc.kit.find((x) => x.id === id);
  }
  return null;
}

export function setField(doc, kitchenId, kind, id, field, raw, ovenId = null) {
  const obj = target(doc, kitchenId, kind, id, ovenId);
  if (!obj) return;
  obj[field] = NUMBERS.has(field) ? Math.max(0, +raw || 0) : raw;
}

const shelf = (name, headroomCm) => ({ id: uid('h'), name, headroomCm, crisps: true });

export function newKitchen(doc) {
  const kitchen = {
    id: uid('kn'), name: t('kitchen.newName'),
    ovens: [{ id: uid('o'), name: t('skeleton.oven'), kind: 'fan', widthCm: 45, depthCm: 40,
      shelves: [shelf(t('skeleton.upper'), 18), shelf(t('skeleton.lower'), 20)] }],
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
  kitchenOf(doc, kitchenId)?.ovens.push({ id: uid('o'), name: t('oven.newName'), kind: 'fan', widthCm: 45, depthCm: 40,
    shelves: [shelf(t('shelf.newName'), 18)] });
}

export function addShelf(doc, kitchenId, ovenId) {
  ovenOf(kitchenOf(doc, kitchenId), ovenId)?.shelves.push(shelf(t('shelf.newName'), 18));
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

// kind: kitchen, oven, shelf (with ovenId), hob, kit. Steps pinned to an oven or zone that goes stay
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
    if (oven) oven.shelves = oven.shelves.filter((s) => s.id !== id);
  }
  if (kind === 'hob' && kitchen) kitchen.hobZones = kitchen.hobZones.filter((h) => h.id !== id);
  if (kind === 'kit') {
    const piece = doc.kit.find((x) => x.id === id);
    if (!piece) return;
    doc.kit = doc.kit.filter((x) => x !== piece);
    for (const step of everyStep(doc)) {
      if (step.kitId !== id) continue;
      if (step.kind === 'oven') {
        step.kitId = 'auto';
        if (piece.kind !== 'pan') { step.needs = piece.kind; step.minSize = piece.size; }
      } else step.kitId = null;
    }
  }
}
