// Loading a file adds its plans, and the kitchens and kit they need, to what's here. Nothing here is changed, and
// each plan comes out as it did where it came from:
// - a plan that's already here, the same but for its ticks, isn't added again; one that differs goes in beside it
// - a kitchen or a piece of kit that's the same, sizes and all, is the same one; one that differs goes in beside it
// - kit that came with a plan is used only by that plan, which uses none of the kit here that it didn't have
// - the starter plan, kitchen and kit give way, if nobody has touched them
import { uid } from './time.js';
import { t } from '../strings.js';
import { compute, applyPicks, kitOf, kitchenOf } from './compute.js';
import { skeleton, skeletonPlan } from './store.js';
import { PREVIOUS } from './planner.js';

const stepsOf = (plan) => plan.items.flatMap((i) => [...i.parts.flatMap((p) => p.steps), ...(i.finish?.steps || [])]);
const NO_DAY = { today: '', minutes: 0 };
// What a step's kitId says when it names no piece of kit.
const RELATIVE = new Set(['auto', PREVIOUS]);

// Compares what matters: in any order, without the fields named, and with blanks the same as missing.
const text = (x, without) => JSON.stringify(x, (k, v) => (without.has(k) ? undefined
  : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, y]) => y != null).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const same = (a, b, without) => text(a, without) === text(b, without);
export { text as canonical };

const LOOKING = ['lastPlacement', 'rehearsalTime', 'rehearsalProgress', 'undo', 'undoAll'];
const ANY_STARTER = new Set([...LOOKING, 'id', 'ui', 'currentPlanId', 'lastDownloaded']);
const PLAN = new Set([...LOOKING, 'progress', 'withoutKit']);
const PIECE = new Set(['id', 'name', 'onlyFor']);
export const isStarter = (doc) => same(doc, skeleton(), ANY_STARTER);

const key = (name) => name.trim().toLowerCase();
// A name without the "(loaded …)" an earlier load gave it.
const LOADED = new RegExp(` \\(${t('add.loaded')}( [^()]*)?\\)$`, 'i');
export const plainName = (name) => key(name).replace(LOADED, '');
const plain = plainName;
// The name as it's written, without that ending.
export const unloaded = (name) => name.trim().replace(LOADED, '');
// `said`: what goes in the brackets if the name is taken.
function freeName(name, list, said = t('add.loaded')) {
  const taken = new Set(list.map((x) => key(x.name)));
  if (!taken.has(key(name))) return name;
  for (let n = 1; ; n++) {
    const tried = `${unloaded(name)} (${said}${n > 1 ? ' ' + n : ''})`;
    if (!taken.has(key(tried))) return tried;
  }
}

// Puts x in the list, with an id of its own if its one is taken.
function put(list, x, prefix) {
  if (list.some((y) => y.id === x.id)) x.id = uid(prefix);
  list.push(x);
  return x;
}

const samePiece = (a, b) => plain(a.name) === plain(b.name) && same(a, b, PIECE);

// Takes away the starter plan, and the starter kitchen and kit nobody has touched, if that plan is all there is.
function giveWay(doc) {
  if (!doc.plans.every((p) => same(p, skeletonPlan(kitchenOf(doc, p)), ANY_STARTER))) return;
  const starter = skeleton(), untouched = (x, list) => list.some((y) => same(x, y, new Set()));
  doc.plans = [];
  doc.kitchens = doc.kitchens.filter((k) => !untouched(k, starter.kitchens));
  doc.kit = doc.kit.filter((x) => !untouched(x, starter.kit));
}

// Changes doc, and returns what it did: the plans added, as { id, name }, and the names of those already here and
// of kitchens and kit added. when: "16 Dec 18:40", for telling a loaded plan from the one here.
export function addFrom(doc, from, when = '') {
  const file = structuredClone(from), did = { added: [], already: [], kitchens: [], kit: [] };
  for (const plan of file.plans) { delete plan.undo; delete plan.undoAll; }
  if (isStarter(doc)) {
    for (const k of Object.keys(doc)) delete doc[k];
    Object.assign(doc, file);
    return { ...did, added: file.plans.map(({ id, name }) => ({ id, name })) };
  }
  giveWay(doc);
  const stays = doc.plans.length > 0;

  const kitchenFor = (id) => {
    const k = file.kitchens.find((x) => x.id === id) || file.kitchens[0];
    const alike = doc.kitchens.filter((x) => same(x, k, new Set(['name'])) || (same({ ...x, id: k.id }, k, new Set(['name'])) && plain(x.name) === plain(k.name)));
    const here = alike.find((x) => x.id === k.id) || alike[0];
    if (here) return here.id;
    const added = put(doc.kitchens, { ...structuredClone(k), name: freeName(k.name, doc.kitchens) }, 'kn');
    did.kitchens.push(added.name);
    return added.id;
  };
  // Two pieces in the file are never one here, however alike. A piece here that only some plans use is the same one
  // only if it came in the same way.
  const claimed = new Set();
  const kitFor = (id) => {
    const x = file.kit.find((y) => y.id === id);
    const alike = doc.kit.filter((y) => !claimed.has(y.id) && samePiece(x, y)), here = alike.find((y) => y.id === id) || alike.find((y) => !y.onlyFor) || alike[0];
    const piece = here || put(doc.kit, { ...structuredClone(x), name: freeName(x.name, doc.kit), onlyFor: [] }, 'k');
    if (!here) {
      did.kit.push(piece.name);
      if (!stays && !x.onlyFor) delete piece.onlyFor;
    }
    claimed.add(piece.id);
    return piece.id;
  };

  const mapped = (find) => { const ids = new Map(); return (id) => { if (!ids.has(id)) ids.set(id, find(id)); return ids.get(id); }; };
  const kitchen = mapped(kitchenFor), kit = mapped(kitFor), already = new Map(), added = new Map();
  for (const plan of file.plans) {
    // Where Placido would put things there is where they should go here.
    applyPicks(plan, compute(file, plan, NO_DAY).picks);
    const was = plan.id, theirs = kitOf(file, plan);
    // A plan that's already here needs nothing added, so look for it before adding anything.
    const here = doc.plans.find((p) => plain(p.name) === plain(plan.name) && sameMeal(doc, p, file, plan));
    if (here) { did.already.push(here.name); already.set(was, here.id); continue; }
    plan.kitchenId = kitchen(plan.kitchenId);
    const ids = new Map(theirs.map((x) => [x.id, kit(x.id)]));
    for (const s of stepsOf(plan)) {
      if (s.kitId && !RELATIVE.has(s.kitId)) s.kitId = ids.get(s.kitId) ?? s.kitId;
      if (s.lastPlacement) { const [oven, shelf, tin] = s.lastPlacement.split('|'); s.lastPlacement = [oven, shelf, ids.get(tin) ?? tin].join('|'); }
    }
    plan.name = freeName(plan.name, doc.plans, `${t('add.loaded')}${when && ' ' + when}`);
    added.set(was, { plan: put(doc.plans, plan, 'p'), kit: new Set(ids.values()) });
    did.added.push({ id: plan.id, name: plan.name });
  }
  for (const { plan, kit: mine } of added.values()) {
    for (const x of doc.kit) if (x.onlyFor && mine.has(x.id) && !x.onlyFor.includes(plan.id)) x.onlyFor.push(plan.id);
    const without = doc.kit.filter((x) => !x.onlyFor && !mine.has(x.id)).map((x) => x.id);
    if (without.length) plan.withoutKit = without; else delete plan.withoutKit;
  }
  // The plan that's open stays open, unless it was the starter plan: then it's the one the file had open.
  if (!doc.plans.some((p) => p.id === doc.currentPlanId)) doc.currentPlanId = added.get(from.currentPlanId)?.plan.id ?? doc.plans[0].id;
  return did;
}

// The same plan, in the same kitchen, with the same kit: ids may differ from one browser to another. Where Placido
// last put things is left out, but the tins it last chose must be here for the plan to use.
function sameMeal(here, a, file, b) {
  const named = (doc, plan) => {
    const copy = structuredClone(plan);
    const tin = (id) => { const x = doc.kit.find((y) => y.id === id); return x ? plain(x.name) + text(x, PIECE) : id; };
    for (const s of stepsOf(copy)) if (s.kitId && !RELATIVE.has(s.kitId)) s.kitId = tin(s.kitId);
    return { ...copy, id: '', name: '', kitchenId: text(kitchenOf(doc, plan), new Set(['id', 'name'])) };
  };
  const kit = kitOf(here, a), chosen = new Set(stepsOf(b).map((s) => s.lastPlacement?.split('|')[2]));
  return same(named(here, a), named(file, b), PLAN) && file.kit.filter((x) => chosen.has(x.id)).every((x) => kit.some((y) => samePiece(x, y)));
}
