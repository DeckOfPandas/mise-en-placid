// The saved document: load, migrate, import the prototype's v4 exports, serialise, skeleton.
// Unknown fields are always kept: a plan saved today must load next Christmas.
import { t } from '../strings.js';
import { uid, dropSeconds } from './time.js';
import { isWhole, isUndo, isUndoAll, isIds } from './damage.js';
import { accepts, SIZES, PREVIOUS } from './planner.js';

export const APP = 'mise-en-placid';
export const SCHEMA = 7;
export const STORAGE_KEY = 'mise-en-placid';

// What an oven of each old kind could do: how it roasted, and whether it microwaved.
const WAS = { combi: ['fan', true], microwave: ['none', true] };

const ovens = (doc, change) => (!Array.isArray(doc.kitchens) ? doc.kitchens : doc.kitchens.map((k) => (!Array.isArray(k?.ovens) ? k : {
  ...k, ovens: k.ovens.map((o) => (!o || typeof o !== 'object' ? o : change(o))),
})));

// For migration 3. In one part, or one food's finishing steps: an oven or grill step left to Placido follows the dish
// before it where that dish can suit it too, by kind and size. The dish before is the nearest earlier step's: a hob
// step's unless it's a pan, an oven or grill step's own piece of kit, or whatever Placido may choose for one left to
// him. Changes the plan it's given. What isn't a list is left for isWhole() to refuse.
function followDishes(doc, plan) {
  const list = (x) => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : []);
  const without = Array.isArray(plan.withoutKit) ? plan.withoutKit : [];
  const kit = list(doc.kit).filter((x) => (!Array.isArray(x.onlyFor) || x.onlyFor.includes(plan.id)) && !without.includes(x.id));
  const suits = (step, x) => accepts(step.needs || 'any', x.kind) && SIZES.indexOf(x.size) >= SIZES.indexOf(step.minSize || 'small');
  for (const item of list(plan.items)) for (const part of list([...list(item.parts), item.finish])) {
    // The dishes the nearest step before with a dish could be in.
    let before = null;
    for (const s of list(part.steps)) {
      const own = kit.find((x) => x.id === s.kitId);
      if (s.kind === 'hob') { if (own && own.kind !== 'pan') before = [own]; continue; }
      if (s.kind !== 'oven' && s.kind !== 'grill') continue;
      if (s.kitId !== 'auto') { before = own ? [own] : []; continue; }
      const both = (before || []).filter((x) => suits(s, x));
      if (both.length) s.kitId = PREVIOUS;
      before = both.length ? both : kit.filter((x) => suits(s, x));
    }
  }
  return plan;
}

// For migration 5. Every hob step is left to Placido, and stays on the zone it had unless two clash there: that zone
// becomes where he last put it. A step on a bridge stays set by hand, since he never chooses one. A step on a zone
// its kitchen doesn't have is his, with nowhere it was. Its pan is as it was. Changes the plan it's given. What isn't
// a list is left for isWhole() to refuse.
function leaveHobToPlacido(doc, plan) {
  const list = (x) => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : []);
  const kitchens = list(doc.kitchens), kitchen = kitchens.find((k) => k.id === plan.kitchenId) || kitchens[0];
  const zones = list(kitchen?.hobZones);
  for (const item of list(plan.items)) for (const part of list([...list(item.parts), item.finish])) for (const s of list(part.steps)) {
    if (s.kind !== 'hob' || s.hobZoneId === 'auto') continue;
    const zone = zones.find((z) => z.id === s.hobZoneId);
    if (zone && Array.isArray(zone.occupies) && zone.occupies.length) continue;
    s.hobZoneId = 'auto';
    if (zone) s.lastPlacement = `${zone.id}||${typeof s.kitId === 'string' ? s.kitId : ''}`;
    else delete s.lastPlacement;
  }
  return plan;
}

// MIGRATIONS[n] turns a schema n document into schema n + 1. Each one is pure and tested.
export const MIGRATIONS = {
  // An oven's shelves become its one shelf setup. What isn't a list of ovens is left for isWhole() to refuse.
  1: (doc) => ({
    ...doc,
    schema: 2,
    kitchens: ovens(doc, (o) => {
      if ('setups' in o) return o;
      const { shelves, ...oven } = o;
      return { ...oven, setups: [{ id: 's1', name: '', how: '', shelves }] };
    }),
  }),
  // An oven's kind says only how it roasts; whether it grills and microwaves are its own fields. A "combi" was a fan
  // oven that microwaves, and a "microwave" one that doesn't roast. Nothing grilled.
  2: (doc) => ({
    ...doc,
    schema: 3,
    kitchens: ovens(doc, (o) => {
      if ('grills' in o || 'microwaves' in o) return o;
      const [kind, microwaves] = WAS[o.kind] || [o.kind, false];
      return { ...o, kind, grills: false, microwaves, microwaveWatts: null };
    }),
  }),
  // "Same dish as the step before" is something a step can say. Food stays in its dish through a part, so a step that
  // could already have shared the dish before it now says so.
  3: (doc) => ({
    ...doc,
    schema: 4,
    plans: !Array.isArray(doc.plans) ? doc.plans : doc.plans.map((p) => (!p || typeof p !== 'object' ? p : followDishes(doc, structuredClone(p)))),
  }),
  // An oven says how long it takes to heat from cold. One that never said takes 10 minutes.
  4: (doc) => ({
    ...doc,
    schema: 5,
    kitchens: ovens(doc, (o) => ('heatMins' in o ? o : { ...o, heatMins: 10 })),
  }),
  // Placido chooses the hob zone. A plan made before this has every hob step left to him, on the zone it was on.
  5: (doc) => ({
    ...doc,
    schema: 6,
    plans: !Array.isArray(doc.plans) ? doc.plans : doc.plans.map((p) => (!p || typeof p !== 'object' ? p : leaveHobToPlacido(doc, structuredClone(p)))),
  }),
  // A part can say what it's needed for: a step of another part of its food. One that never said is needed for
  // serving, so nothing but the number changes.
  6: (doc) => ({ ...doc, schema: 7 }),
};

export class LoadError extends Error {}

export function load(input) {
  let x = input;
  if (typeof input === 'string') {
    try { x = JSON.parse(input); } catch (e) { throw new LoadError(t('store.badJson', { why: e.message })); }
  }
  x = structuredClone(x);
  if (x && x.v === 4 && Array.isArray(x.meals)) x = importV4(x);
  if (!x || typeof x !== 'object' || x.app !== APP || !Number.isInteger(x.schema) || !Array.isArray(x.plans)) throw new LoadError(t('store.notAPlan'));
  if (x.schema > SCHEMA) throw new LoadError(t('store.futureSchema', { found: x.schema, known: SCHEMA }));
  while (x.schema < SCHEMA) {
    const step = MIGRATIONS[x.schema];
    if (!step) throw new LoadError(t('store.notAPlan'));
    x = step(x);
  }
  if (!isWhole(x)) throw new LoadError(t('store.damaged'));
  if ('lastDownloaded' in x && !isStamp(x.lastDownloaded)) delete x.lastDownloaded;
  x.ui ||= { planOrder: 'time', planWindow: 'near', openItems: {}, kitchenShown: null };
  for (const piece of x.kit) if ('onlyFor' in piece && !isIds(piece.onlyFor)) delete piece.onlyFor;
  for (const plan of x.plans) {
    tidyTimes(plan);
    if ('withoutKit' in plan && !isIds(plan.withoutKit)) delete plan.withoutKit;
    if ('undo' in plan && !isUndo(plan.undo)) delete plan.undo;
    if ('undoAll' in plan && !isUndoAll(plan.undoAll)) delete plan.undoAll;
  }
  return x;
}

// "2026-12-16T14:05", local time.
const isStamp = (x) => typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x) && !Number.isNaN(new Date(x).getTime());

function tidyTimes(plan) {
  const tidy = (o, field) => { if (o[field]) o[field] = dropSeconds(o[field]); };
  for (const c of plan.courses) tidy(c, 'servedAt');
  for (const j of plan.jobs) tidy(j, 'doneBy');
  for (const i of plan.items) for (const part of [...i.parts, i.finish]) for (const s of part?.steps || []) tidy(s, 'earliestFrom');
}

export const serialize = (doc) => JSON.stringify(doc, null, 1);

export const downloadName = (today, original = false) => `mise-en-placid-${original ? 'original-' : ''}${today}.json`;

/* ---------- the prototype's v4 export ---------- */

const KIT_KINDS = { tin: 'roastingTin', tray: 'bakingTray', dish: 'ovenproofDish', casserole: 'casserole', plates: 'plates', pan: 'pan' };
const NEEDS = { tin: 'roastingTin', 'tin-or-tray': 'tinOrTray', tray: 'bakingTray', dish: 'ovenproofDish', casserole: 'casserole', plates: 'plates', any: 'any' };
const STEP_KINDS = { hands: 'handsOn', oven: 'oven', hob: 'hob', passive: 'rest' };
const STATES = { todo: 'notStarted', started: 'started', done: 'done' };

// Blank numbers are 0, except where blank means "none".
const n0 = (v) => +v || 0;
const nOrNull = (v) => (v === '' || v == null ? null : +v);
const strOrNull = (v) => (v ? v : null);

// Moves an old key to a new one, keeping every field it doesn't know about.
function rename(o, map, drop = []) {
  const out = {};
  for (const [k, v] of Object.entries(o)) if (!(k in map) && !drop.includes(k)) out[k] = v;
  for (const [from, [to, fn]] of Object.entries(map)) if (from in o) out[to] = fn ? fn(o[from]) : o[from];
  return out;
}

// The prototype writes "once" as '' or 0.
const reminderV4 = (c) => rename(c, { label: ['label'], after: ['afterMins', n0], every: ['everyMins', (v) => +v || null] }, ['who']);

function stepV4(s) {
  const kind = STEP_KINDS[s.kind] || s.kind;
  const common = { kind: ['kind', () => kind], mins: ['mins', n0], from: ['earliestFrom', strOrNull], checks: ['reminders', (cs) => (cs || []).map(reminderV4)] };
  const map = kind === 'oven'
    ? { ...common, oven: ['ovenId'], kit: ['kitId'], temp: ['tempC', n0], need: ['needs', (v) => NEEDS[v] || v], size: ['minSize'], crisp: ['wantsCrisping', (v) => !!v], pick: ['lastPlacement'] }
    : kind === 'hob' ? { ...common, hob: ['hobZoneId'], kit: ['kitId', strOrNull] } : common;
  const out = rename(s, map, ['who']);
  out.earliestFrom ??= null;
  out.reminders ??= [];
  if (kind === 'oven') out.wantsCrisping ??= false;
  return out;
}

const partV4 = (c) => rename(c, {
  hold: ['holdMins', n0], early: ['readyEarlyMins', n0], height: ['heightCm', nOrNull], where: ['whereToFind'], madeAhead: ['madeAheadAs'],
  steps: ['steps', (ss) => ss.map(stepV4)],
}, ['bring']);

function itemV4(d) {
  const finish = d.finish && d.finish.length ? { holdMins: n0(d.hold), readyEarlyMins: n0(d.early), steps: d.finish.map(stepV4) } : null;
  const out = rename(d, { course: ['courseId'], recipe: ['recipeUrl'], components: ['parts', (cs) => cs.map(partV4)] }, ['finish', 'hold', 'early']);
  out.finish = finish;
  return out;
}

const ticksV4 = (ticks) => Object.fromEntries(Object.entries(ticks || {}).map(([id, x]) =>
  [id, { state: STATES[x.st] || 'notStarted', startedAt: x.start ?? null, doneAt: x.done ?? null }]));

function planV4(m) {
  const out = rename(m, {
    title: ['name'], kitchen: ['kitchenId'], sim: ['rehearsalTime', (v) => v ?? null],
    progress: ['progress', ticksV4], rehearsal: ['rehearsalProgress', ticksV4],
    courses: ['courses', (cs) => cs.map((c) => rename(c, { at: ['servedAt'] }))],
    dishes: ['items', (ds) => ds.map(itemV4)],
    tasks: ['jobs', (ts) => ts.map((x) => rename(x, { by: ['doneBy', strOrNull], mins: ['mins', n0] }))],
  }, ['jobs']);
  out.date ??= '';
  out.cooks = Math.max(1, +m.cooks || 1);
  out.rehearsalTime ??= null;
  out.progress ??= {};
  out.rehearsalProgress ??= {};
  out.jobs ??= [];
  return out;
}

const kitchenV4 = (k) => rename(k, {
  ovens: ['ovens', (os) => os.map((o) => rename(o, {
    w: ['widthCm', n0], d: ['depthCm', n0],
    shelves: ['shelves', (ss) => (ss || []).map((s) => rename(s, { headroom: ['headroomCm', n0], crisp: ['crisps', (v) => !!v] }))],
  }))],
  hobs: ['hobZones'],
}, ['kit']);

const kitV4 = (x) => rename(x, { kind: ['kind', (v) => KIT_KINDS[v] || v], w: ['widthCm', n0], d: ['depthCm', n0], h: ['heightCm', n0] }, ['bring']);

export function importV4(x) {
  const top = rename(x, {}, ['v', 'kitchens', 'kit', 'meals', 'mealId', 'dayOrder', 'dayZoom', 'open', 'setupK', 'sim', 'jobs', 'copy', 'packed']);
  // Older exports keep one rehearsal time for every plan.
  const meals = x.meals.map((m) => ('sim' in m || !('sim' in x) ? m : { ...m, sim: x.sim }));
  return {
    ...top,
    app: APP,
    schema: 1,
    currentPlanId: x.mealId ?? meals[0]?.id ?? null,
    kitchens: Object.values(x.kitchens || {}).map(kitchenV4),
    kit: (x.kit || []).map(kitV4),
    plans: meals.map(planV4),
    ui: { planOrder: x.dayOrder === 'kit' ? 'oven' : 'time', planWindow: x.dayZoom === 'all' ? 'all' : 'near', openItems: x.open || {}, kitchenShown: x.setupK ?? null },
  };
}

/* ---------- a fresh browser ---------- */

export function skeletonPlan(kitchen) {
  const step = (kind, label, mins, more = {}) => ({ id: uid('s'), kind, label: t(label), mins, earliestFrom: null, reminders: [], ...more });
  return {
    id: uid('p'), name: t('skeleton.plan'), date: '', kitchenId: kitchen?.id ?? null, cooks: 1,
    rehearsalTime: null, progress: {}, rehearsalProgress: {},
    courses: [{ id: 'main', name: t('skeleton.course'), servedAt: '13:00' }],
    items: [{
      id: uid('i'), name: t('skeleton.item'), courseId: 'main', serveIn: '', recipeUrl: '', notes: '', finish: null,
      parts: [{ id: uid('c'), name: '', holdMins: 0, readyEarlyMins: 0, heightCm: null, whereToFind: '', madeAheadAs: '', steps: [
        step('handsOn', 'skeleton.peel', 20),
        step('hob', 'skeleton.parboil', 10, { hobZoneId: 'auto', kitId: null }),
        step('rest', 'skeleton.steamDry', 10),
        step('oven', 'skeleton.roast', 50, { ovenId: 'auto', kitId: 'auto', tempC: 200, needs: 'roastingTin', minSize: 'medium', wantsCrisping: true,
          reminders: [{ id: uid('r'), label: t('skeleton.shake'), afterMins: 25, everyMins: null }] }),
      ] }],
    }],
    jobs: [{ id: uid('j'), name: t('skeleton.table'), doneBy: '12:45', mins: 15, note: '' }],
  };
}

export function skeleton() {
  const kitchen = {
    id: 'mine', name: t('skeleton.kitchen'),
    ovens: [{ id: 'oven', name: t('skeleton.oven'), kind: 'fan', grills: false, microwaves: false, microwaveWatts: null, widthCm: 46, depthCm: 40, maxDialC: null, heatMins: 10, setups: [{ id: 's1', name: '', how: '', shelves: [
      { id: 'up', name: t('skeleton.upper'), headroomCm: 18, crisps: true },
      { id: 'low', name: t('skeleton.lower'), headroomCm: 22, crisps: true },
    ] }] }],
    hobZones: [1, 2, 3, 4].map((n) => ({ id: 'h' + n, name: t('skeleton.zone', { n }), note: '' })),
  };
  const kit = [
    { id: 'large', name: t('skeleton.kitLarge'), kind: 'roastingTin', size: 'large', widthCm: 44, depthCm: 32, heightCm: 7 },
    { id: 'medium', name: t('skeleton.kitMedium'), kind: 'roastingTin', size: 'medium', widthCm: 37, depthCm: 27, heightCm: 6 },
    { id: 'baking', name: t('skeleton.kitBaking'), kind: 'bakingTray', size: 'medium', widthCm: 39, depthCm: 29, heightCm: 2 },
    { id: 'bigpan', name: t('skeleton.kitBigPan'), kind: 'pan', size: 'large' },
    { id: 'medpan', name: t('skeleton.kitMedPan'), kind: 'pan', size: 'medium' },
  ];
  const plan = skeletonPlan(kitchen);
  return { app: APP, schema: SCHEMA, currentPlanId: plan.id, kitchens: [kitchen], kit, plans: [plan],
    ui: { planOrder: 'time', planWindow: 'near', openItems: { [plan.items[0].id]: true }, kitchenShown: kitchen.id } };
}
