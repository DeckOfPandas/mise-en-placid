// What has changed since the last copy was downloaded. At each download the browser keeps a fingerprint of every
// plan, and one of the kitchens and kit together, under a storage key of its own: they are never in the file.
import { canonical } from './adding.js';
import { kitOf, kitchenOf } from './compute.js';
import { settleDishes, settleNeeds, settleZones } from './edit.js';
import { STORAGE_KEY } from './store.js';

export const COPY_KEY = STORAGE_KEY + '.last-copy';

// Not changes: ticks, a rehearsal's ticks and time, the undo a tick leaves, and where Placido last put things.
const NOT_THE_PLAN = new Set(['progress', 'rehearsalProgress', 'rehearsalTime', 'undo', 'undoAll', 'lastPlacement']);
// Which plans a piece of kit came with changes as plans come and go, with nothing done to the kit.
const NOT_THE_KIT = new Set(['onlyFor']);

// Short enough to keep, and as good as the text itself for telling whether it changed.
function hash(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0');
}

// A plan as the page would leave it: drawing one settles its "same dish" steps, its hob steps set to a zone that
// has gone, and a part needed for something that has gone, which is no change of anyone's.
function printOf(doc, plan) {
  const copy = structuredClone(plan);
  settleDishes(copy, kitOf(doc, plan));
  settleZones(copy, kitchenOf(doc, plan));
  settleNeeds(copy);
  return hash(canonical(copy, NOT_THE_PLAN));
}

// What to keep at a download: { at: the document's lastDownloaded, plans: { id: print }, kitchen: print }.
export const printsOf = (doc) => ({ at: doc.lastDownloaded ?? null, plans: Object.fromEntries(doc.plans.map((p) => [p.id, printOf(doc, p)])),
  kitchen: hash(canonical({ kitchens: doc.kitchens, kit: doc.kit }, NOT_THE_KIT)) });

// kept: what printsOf() gave at the last download, as it was stored, or anything else that was found there.
// Gives { plans: the names of the plans changed or added since, kitchen: whether the kitchens or kit have }, or
// null when the prints aren't of this document's last copy. A plan removed since isn't a change.
export function changedSince(doc, kept) {
  const usable = kept && typeof kept === 'object' && doc.lastDownloaded && kept.at === doc.lastDownloaded
    && kept.plans && typeof kept.plans === 'object' && typeof kept.kitchen === 'string';
  if (!usable) return null;
  const now = printsOf(doc);
  return { plans: doc.plans.filter((p) => kept.plans[p.id] !== now.plans[p.id]).map((p) => p.name), kitchen: kept.kitchen !== now.kitchen };
}
