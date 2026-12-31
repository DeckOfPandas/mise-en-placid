// Is a document that says it's ours whole enough to show? Only what a page can't draw without counts;
// tests/model/damage.test.js breaks every field in turn.

const isObject = (x) => x != null && typeof x === 'object' && !Array.isArray(x);
const list = (x, whole, least = 0) => Array.isArray(x) && x.length >= least && x.every((y) => isObject(y) && whole(y));
const text = (x) => x == null || typeof x === 'string';
const simple = (x) => x == null || typeof x !== 'object';
const id = (x) => typeof x.id === 'string';
const has = (o, ...fields) => fields.every((f) => o[f] != null);

// No lists or objects where a page expects words or numbers, and words where it handles them as words.
const tidy = (o) => Object.entries(o).every(([k, v]) => !KNOWN.has(k) || (WORDS.has(k) ? text(v) : simple(v)));
const WORDS = new Set(['name', 'label', 'servedAt', 'earliestFrom', 'doneBy', 'date', 'where', 'recipeUrl', 'notes', 'note', 'kind', 'needs', 'minSize', 'size', 'lastPlacement', 'how']);
const KNOWN = new Set([...WORDS, 'mins', 'tempC', 'holdMins', 'readyEarlyMins', 'heightCm', 'whereToFind', 'madeAheadAs', 'serveIn', 'courseId', 'ovenId', 'kitId',
  'hobZoneId', 'kitchenId', 'cooks', 'rehearsalTime', 'widthCm', 'depthCm', 'headroomCm', 'crisps', 'wantsCrisping', 'afterMins', 'everyMins', 'maxDialC', 'grills', 'microwaves', 'microwaveWatts', 'heatMins']);

const KINDS = ['handsOn', 'oven', 'grill', 'microwave', 'hob', 'rest'];
const NEEDS = ['roastingTin', 'tinOrTray', 'bakingTray', 'ovenproofDish', 'casserole', 'plates', 'any'];
const STATES = ['notStarted', 'started', 'done'];

const step = (s) => id(s) && tidy(s) && has(s, 'mins') && KINDS.includes(s.kind) && (s.needs == null || NEEDS.includes(s.needs))
  && list(s.reminders, (r) => id(r) && tidy(r) && has(r, 'label', 'afterMins'));
const named = (x) => id(x) && tidy(x) && has(x, 'name');
const steps = (x) => list(x.steps, step) && tidy(x);
const item = (i) => named(i) && list(i.parts, (p) => id(p) && steps(p), 1) && (i.finish == null || (isObject(i.finish) && steps(i.finish)));
const ticks = (x) => x == null || (isObject(x) && Object.values(x).every((y) => isObject(y) && STATES.includes(y.state)
  && (y.state === 'started' ? Number.isFinite(y.startedAt) : simple(y.startedAt)) && simple(y.doneAt) && simple(y.saidAt) && simple(y.due) && simple(y.until) && simple(y.endsAt) && (y.asked == null || isObject(y.asked))));
const plan = (p) => named(p) && list(p.courses, named, 1) && list(p.items, item)
  && list(p.jobs, named) && ticks(p.progress) && ticks(p.rehearsalProgress);
const setup = (x) => id(x) && tidy(x) && list(x.shelves, named);
const kitchen = (k) => named(k) && list(k.ovens, (o) => named(o) && list(o.setups, setup, 1)) && list(k.hobZones, named);

// Which plans a piece of kit is for, or which kit a plan does without.
export const isIds = (x) => Array.isArray(x) && x.every((y) => typeof y === 'string');

// What undoing a fix puts back (undo.js). One that isn't whole is dropped rather than the plan refused.
export const isUndo = (u) => isObject(u) && ['servedAt', 'readyEarlyMins', 'placements', 'progress', 'rehearsalProgress'].every((k) => isObject(u[k]))
  && Object.values(u.servedAt).every(text) && Object.values(u.readyEarlyMins).every(simple) && Object.values(u.placements).every(text)
  && (u.doneBy == null || (isObject(u.doneBy) && Object.values(u.doneBy).every(text)))
  && ticks(u.progress) && ticks(u.rehearsalProgress) && (u.due == null || (isObject(u.due) && Object.values(u.due).every(Number.isFinite)))
  && (u.then == null || (isObject(u.then) && ticks(u.then.progress) && ticks(u.then.rehearsalProgress)));
// What undoing "Everything up to now went to plan" puts back.
export const isUndoAll = (u) => isObject(u) && isObject(u.progress) && ticks(u.progress) && simple(u.at);

export const isWhole = (doc) => list(doc.plans, plan, 1) && list(doc.kitchens, kitchen, 1) && list(doc.kit, named)
  && (doc.ui == null || (isObject(doc.ui) && (doc.ui.openItems == null || isObject(doc.ui.openItems))));
