// Loading a file adds its plans, and the kitchens and kit they need, to what's here. Nothing here is changed:
// - a plan that's already here, the same, isn't added again; one that differs goes in beside it, "(loaded)"
// - a kitchen with the same ovens, shelves and hob is the same kitchen; one that differs goes in beside it
// - kit with the same name and kind is the same piece, at the size it has here, or Placido would count on two
// - the starter plan gives way, with its kitchen and its tins, if nobody has touched it
import { uid } from './time.js';
import { t } from '../strings.js';
import { compute, applyPicks } from './compute.js';
import { skeleton } from './store.js';

const stepsOf = (plan) => plan.items.flatMap((i) => [...i.parts.flatMap((p) => p.steps), ...(i.finish?.steps || [])]);
const NO_DAY = { today: '', minutes: 0 };

// Compares what matters: in any order, without the fields named, and with blanks the same as missing.
const text = (x, without) => JSON.stringify(x, (k, v) => (without.has(k) ? undefined
  : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, y]) => y != null).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const same = (a, b, without) => text(a, without) === text(b, without);

const LOOKING = ['lastPlacement', 'rehearsalTime', 'rehearsalProgress', 'undo'];
const ANY_STARTER = new Set([...LOOKING, 'id', 'ui', 'currentPlanId', 'lastDownloaded']);
export const isStarter = (doc) => same(doc, skeleton(), ANY_STARTER);

const key = (name) => name.trim().toLowerCase();
// A name without the "(loaded)" or "(loaded 2)" an earlier load gave it.
const plain = (name) => key(name).replace(new RegExp(` \\(${t('add.loaded')}( \\d+)?\\)$`), '');
function freeName(name, list) {
  const taken = new Set(list.map((x) => key(x.name)));
  for (let n = 0; ; n++) {
    const tried = n ? `${name} (${t('add.loaded')}${n > 1 ? ' ' + n : ''})` : name;
    if (!taken.has(key(tried))) return tried;
  }
}

// Puts x in the list, with an id of its own if its one is taken.
function put(list, x, prefix) {
  if (list.some((y) => y.id === x.id)) x.id = uid(prefix);
  list.push(x);
  return x;
}

// Changes doc, and returns what it did: the names of plans added and already here, and of kitchens and kit added.
export function addFrom(doc, from) {
  const file = structuredClone(from), did = { added: [], already: [], kitchens: [], kit: [] };
  for (const plan of file.plans) delete plan.undo;
  if (isStarter(doc)) {
    for (const k of Object.keys(doc)) delete doc[k];
    Object.assign(doc, file);
    return { ...did, added: file.plans.map((p) => p.name) };
  }

  const kitchenFor = (id) => {
    const k = file.kitchens.find((x) => x.id === id) || file.kitchens[0];
    const alike = doc.kitchens.filter((x) => same(x, k, new Set(['name'])) || (same({ ...x, id: k.id }, k, new Set(['name'])) && plain(x.name) === plain(k.name)));
    const here = alike.find((x) => x.id === k.id) || alike[0];
    if (here) return here.id;
    const added = put(doc.kitchens, { ...structuredClone(k), name: freeName(k.name, doc.kitchens) }, 'kn');
    did.kitchens.push(added.name);
    return added.id;
  };
  const kitFor = (id) => {
    const x = file.kit.find((y) => y.id === id);
    if (!x) return id;
    const alike = doc.kit.filter((y) => key(y.name) === key(x.name) && y.kind === x.kind), here = alike.find((y) => y.id === id) || alike[0];
    if (here) return here.id;
    did.kit.push(x.name);
    return put(doc.kit, structuredClone(x), 'k').id;
  };

  const mapped = (find) => { const ids = new Map(); return (id) => { if (!ids.has(id)) ids.set(id, find(id)); return ids.get(id); }; };
  const kitchen = mapped(kitchenFor), kit = mapped(kitFor), already = new Map(), added = new Map();
  for (const plan of file.plans) {
    // Where Placido would put things there decides which tins it needs, and is where they should go here.
    applyPicks(plan, compute(file, plan, NO_DAY).picks);
    const was = plan.id;
    // A plan that's already here needs nothing added, so look for it before adding anything.
    const here = doc.plans.find((p) => plain(p.name) === plain(plan.name) && sameMeal(doc, p, file, plan));
    if (here) { did.already.push(here.name); already.set(was, here.id); continue; }
    plan.kitchenId = kitchen(plan.kitchenId);
    for (const s of stepsOf(plan)) {
      if (s.kitId && s.kitId !== 'auto') s.kitId = kit(s.kitId);
      if (s.lastPlacement) { const [oven, shelf, tin] = s.lastPlacement.split('|'); s.lastPlacement = [oven, shelf, kit(tin)].join('|'); }
    }
    plan.name = freeName(plan.name, doc.plans);
    added.set(was, put(doc.plans, plan, 'p').id);
    did.added.push(plan.name);
  }
  // Opens the plan that was open in the file if it's new here, or the first that is.
  doc.currentPlanId = added.get(from.currentPlanId) ?? [...added.values()][0] ?? already.get(from.currentPlanId) ?? doc.currentPlanId;
  return did;
}

// The same plan, in the same kitchen, with the same kit: ids may differ from one browser to another.
function sameMeal(docA, a, docB, b) {
  const named = (doc, plan) => {
    const copy = structuredClone(plan), kitchen = doc.kitchens.find((k) => k.id === plan.kitchenId) || doc.kitchens[0];
    const tin = (id) => { const x = doc.kit.find((y) => y.id === id); return x ? `${key(x.name)}|${x.kind}` : id; };
    for (const s of stepsOf(copy)) if (s.kitId && s.kitId !== 'auto') s.kitId = tin(s.kitId);
    return { ...copy, id: '', name: '', kitchenId: text(kitchen, new Set(['id', 'name'])) };
  };
  return same(named(docA, a), named(docB, b), new Set(LOOKING));
}
