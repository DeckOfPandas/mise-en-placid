import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { load, SCHEMA } from '../js/model/store.js';
import { compute, applyPicks } from '../js/model/compute.js';
import { toMin, hm } from '../js/model/time.js';
import { planRows } from '../js/views/plan.js';
import { setStop, setFinish } from '../js/model/progress.js';

const here = new URL('.', import.meta.url);
// The app ships the example too, as "Load the Christmas example".
export const fixtureText = readFileSync(new URL('../js/data/christmas-example.json', here), 'utf8');

// The Christmas example as a document of today's schema, fresh each call.
export const christmas = () => load(fixtureText);
export const planOf = (doc, id) => doc.plans.find((p) => p.id === id);
export const itemOf = (plan, name) => plan.items.find((i) => i.name === name);
export const stepOf = (plan, itemName, label) => {
  for (const p of itemOf(plan, itemName).parts) {
    const s = p.steps.find((x) => x.label === label || (label == null && x.kind === 'oven'));
    if (s) return s;
  }
  throw new Error(`No step "${label ?? 'oven'}" in ${itemName}`);
};
export const at = (plan, itemName, label) => (P) => P.blocks.find((b) => b.step === stepOf(plan, itemName, label));

// A clock that is never the plans' own date, so only rehearsal times give a "now".
export const OFF_DAY = { today: '2026-12-14', minutes: 19 * 60 };

// Runs the prototype's planner (docs/prototype-v0.10.html) on a v4 document, in a sandbox.
export function prototype(v4, clock = OFF_DAY) {
  const html = readFileSync(new URL('../docs/prototype-v0.10.html', here), 'utf8');
  const from = html.indexOf('const esc=v=>'), to = html.indexOf('/* ---------- wording ----------');
  if (from < 0 || to < 0) throw new Error('The prototype has moved: its planner code was not found');
  const [y, mo, d] = clock.today.split('-').map(Number);
  const fixed = new Date(y, mo - 1, d, Math.floor(clock.minutes / 60), clock.minutes % 60).getTime();
  const ctx = {
    localStorage: { getItem: () => null, setItem() {} },
    document: { querySelector: () => null },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [fixed])); } },
    input: JSON.stringify(v4),
  };
  vm.createContext(ctx);
  const fix = html.slice(html.indexOf('function proposeFix'), html.indexOf('function fixHTML'));
  vm.runInContext(`${html.slice(from, to)}
    ${fix}
    S = JSON.parse(input);
    this.api = { S, compute, proposeFix, events, setMeal: (id) => { S.mealId = id; } };`, ctx);
  return ctx.api;
}

// The calm day for real: 25 December, no rehearsal, nothing ticked. at('13:20') or at(800) computes it then.
export function realDay() {
  const doc = christmas(), plan = planOf(doc, 'calm');
  doc.currentPlanId = 'calm';
  plan.rehearsalTime = null;
  plan.progress = {};
  plan.rehearsalProgress = {};
  const clock = (time) => ({ today: plan.date, minutes: typeof time === 'string' ? toMin(time) : time });
  const at = (time) => { const P = compute(doc, plan, clock(time)); applyPicks(plan, P.picks); return P; };
  // A food's step by its label, by its kind, or its first.
  const block = (P, item, label = null, kind = null) => P.blocks.find((b) => b.unit.item.name === item && (!label || b.step.label === label) && (!kind || b.step.kind === kind));
  return { doc, plan, at, clock, block };
}

// What a plan comes to, in plain values: where every oven step went, every row, and every issue.
export function planSnapshot(doc, plan, clock = OFF_DAY, options = {}) {
  const P = compute(doc, plan, clock, options);
  const pick = (r) => ({ kind: r.kind, tick: r.tick, start: r.start, end: r.end, due: r.due, title: r.title, sub: r.sub, name: r.name, detail: r.detail, lane: r.lane, state: r.state, stat: r.stat });
  return {
    places: Object.fromEntries(P.blocks.filter((b) => b.step.kind === 'oven').map((b) => { const p = P.place.get(b.step.id); return [b.step.id, p ? `${p.oven.id}|${p.shelf.id}|${p.kit.id}` : null]; })),
    rows: planRows(plan, P).map(pick),
    issues: P.issues.map((i) => ({ lvl: i.lvl, msg: i.msg, ids: i.ids })),
  };
}

// The heating times the prototype plans by, and the plans in tests/fixtures/plans-on-schema-1.json were made with:
// every oven 15 minutes from cold, 10 to turn up and 5 to turn down. The app's own are an oven's heatMins and TURN
// in js/model/events.js. oldHeat(): a copy of a document whose every oven takes 15 minutes.
export const OLD_TURN = { up: 10, down: 5, shelves: 5, move: 5 };
export function oldHeat(doc) {
  const copy = structuredClone(doc);
  for (const k of copy.kitchens) for (const o of k.ovens) o.heatMins = 15;
  return copy;
}
// planSnapshot() by those times.
export function oldSnapshot(doc, plan, clock = OFF_DAY) {
  const old = oldHeat(doc);
  return planSnapshot(old, old.plans.find((p) => p.id === plan.id), clock, { turn: OLD_TURN });
}

// One oven whose upper rack has three positions and comes out: four shelf setups, every headroom made up. The upper
// shelves crisp.
export function fourSetups() {
  const shelves = (id, upper, lower) => [...(upper ? [{ id: id + '-up', name: 'Upper', headroomCm: upper, crisps: true }] : []), { id: id + '-low', name: 'Lower', headroomCm: lower, crisps: false }];
  return { id: 'bottom', name: 'Bottom oven', kind: 'fan', grills: false, microwaves: false, microwaveWatts: null, widthCm: 46, depthCm: 40, maxDialC: null, setups: [
    { id: 'two', name: 'Two shelves', how: 'Upper rack on the middle runner', shelves: shelves('two', 13, 11) },
    { id: 'below', name: 'Tall below', how: 'Upper rack on the top runner', shelves: shelves('below', 4, 20) },
    { id: 'above', name: 'Tall above', how: 'Upper rack on the bottom runner', shelves: shelves('above', 22, 6) },
    { id: 'one', name: 'One shelf', how: 'Upper rack out', shelves: shelves('one', 0, 27) },
  ] };
}

// An invented kitchen of three ovens, every measurement made up: a top oven that grills and microwaves, with one rack
// on one of three runners; a bottom oven whose base shelf is in all four of its setups, at 29.5cm, the deepest any of
// them puts it; and a combi with one shelf and one unnamed setup.
export function homeOvens() {
  const oven = (id, name, widthCm, depthCm, more, setups) => ({ id, name, kind: 'fan', grills: false, microwaves: false, microwaveWatts: null, widthCm, depthCm, maxDialC: null, ...more,
    setups: setups.map(([sid, sname, shelves]) => ({ id: sid, name: sname, how: '', shelves: shelves.map(([shelf, headroomCm, crisps]) => ({ id: `${sid}-${shelf.split(' ')[0].toLowerCase()}`, name: shelf, headroomCm, crisps })) })) });
  return [
    oven('top', 'Top oven', 48, 40, { grills: true, microwaves: true, microwaveWatts: 800, maxDialC: 250 }, [
      ['lower', 'Lower runner', [['Lower shelf', 18, true]]], ['middle', 'Middle runner', [['Middle shelf', 12, true]]], ['upper', 'Upper runner', [['Upper shelf', 6, true]]]]),
    oven('bot', 'Bottom oven', 49, 40, { maxDialC: 220 }, [
      ['two', 'Two shelves', [['Middle shelf', 17, true], ['Base shelf', 11, false]]], ['below', 'Tall below', [['Upper shelf', 6, true], ['Base shelf', 23, false]]],
      ['above', 'Tall above', [['Lower shelf', 23, true], ['Base shelf', 6.5, false]]], ['one', 'One shelf', [['Base shelf', 29, false]]]]),
    oven('combi', 'Combi microwave', 35, 35, { microwaves: true, microwaveWatts: 1000 }, [['only', '', [['Base', 20.5, true]]]]),
  ];
}
// Kit for that kitchen, invented too: [name, kind, size, width, depth, height], and a pan. The deep tin and the trays
// fit the two big ovens, the first casserole only the bottom one, exactly, and the cast iron none.
export const homeKit = () => [['QZ 90 deep', 'roastingTin', 'large', 45, 35, 8], ['WX 30 deep', 'roastingTin', 'medium', 34, 25, 7], ['WX 50 cast iron', 'roastingTin', 'large', 53, 35, 12],
  ['WX 60 oval casserole', 'casserole', 'large', 49, 40, 19], ['WX 70 oval casserole', 'casserole', 'medium', 48, 33, 15],
  ['QZ 90 medium', 'bakingTray', 'large', 45, 35, 5], ['QZ 90 shallow (1)', 'bakingTray', 'large', 45, 34, 3], ['QZ 90 shallow (2)', 'bakingTray', 'large', 45, 34, 3]]
  .map(([name, kind, size, widthCm, depthCm, heightCm], i) => ({ id: 'k' + i, name, kind, size, widthCm, depthCm, heightCm })).concat({ id: 'pan0', name: 'Big saucepan', kind: 'pan', size: 'medium' });

// An oven with one setup: its shelves as [name, headroom]. All of them crisp.
export const plainOven = (id, name, shelves, more = {}) => ({ id, name, kind: 'fan', grills: false, microwaves: false, microwaveWatts: null, widthCm: 46, depthCm: 40, maxDialC: null, ...more,
  setups: [{ id: 's1', name: '', how: '', shelves: shelves.map(([shelf, headroomCm]) => ({ id: `${id}-${shelf.toLowerCase()}`, name: shelf, headroomCm, crisps: true })) }] });

// A plan of foods that each roast once, in a kitchen of the ovens given. Each food: [name, from, to, { cm, tempC,
// crisp, kitId, ovenId, minSize, needs, kind }]. kind: 'grill' or 'microwave', for a food that does that and doesn't
// roast. A big tin fills a shelf of the four-setup oven; two small ones share it.
const LABELS = { grill: 'Grill', microwave: 'Microwave' };
export function roasts(foods, ovens = [fourSetups()]) {
  const tin = (id, size, w, d, h) => ({ id, name: id, kind: 'roastingTin', size, widthCm: w, depthCm: d, heightCm: h });
  const kit = [tin('big1', 'large', 40, 30, 7), tin('big2', 'large', 40, 30, 7), tin('big3', 'large', 40, 30, 7), tin('small1', 'small', 20, 20, 4), tin('small2', 'small', 20, 20, 4),
    { id: 'tray', name: 'tray', kind: 'bakingTray', size: 'medium', widthCm: 38, depthCm: 28, heightCm: 2 }];
  const times = [...new Set(foods.map((f) => f[2]))];
  const plan = {
    id: 'p', name: 'Roasts', date: '2026-12-25', kitchenId: 'k', cooks: 1, rehearsalTime: null, progress: {}, rehearsalProgress: {}, jobs: [],
    courses: times.map((at) => ({ id: 'c' + at, name: 'Course at ' + at, servedAt: at })),
    items: foods.map(([name, from, to, o = {}]) => ({
      id: 'i-' + name, name, courseId: 'c' + to, serveIn: '', recipeUrl: '', notes: '', finish: null,
      parts: [{ id: 'part-' + name, name: '', holdMins: 0, readyEarlyMins: 0, heightCm: o.cm ?? null, whereToFind: '', madeAheadAs: '', steps: [{
        id: name, kind: o.kind || 'oven', label: LABELS[o.kind] || 'Roast', mins: toMin(to) - toMin(from), earliestFrom: null, reminders: [], ovenId: o.ovenId || 'auto',
        ...(o.kind !== 'microwave' && { kitId: o.kitId || 'auto', needs: o.needs || 'roastingTin', minSize: o.minSize || 'large' }),
        ...(!o.kind && { tempC: o.tempC ?? 180, wantsCrisping: !!o.crisp }),
      }] }],
    })),
  };
  const doc = load({ app: 'mise-en-placid', schema: SCHEMA, currentPlanId: 'p', kitchens: [{ id: 'k', name: 'Kitchen', ovens, hobZones: [] }], kit, plans: [plan],
    ui: { planOrder: 'time', planWindow: 'all', openItems: {}, kitchenShown: 'k' } });
  return { doc, plan: doc.plans[0] };
}

// A piece of kit 30 by 20 cm. Two small tins 6 cm deep; a saucepan and a casserole.
export const piece = (id, kind, size, heightCm) => ({ id, name: id, kind, size, widthCm: 30, depthCm: 20, heightCm });
export const TINS = [piece('tin1', 'roastingTin', 'small', 6), piece('tin2', 'roastingTin', 'small', 6)];
export const PANS = [{ id: 'saucepan', name: 'saucepan', kind: 'pan', size: 'medium' }, piece('pot', 'casserole', 'small', 12)];

// A step of meal(): [label, kind, mins, more]. An oven or grill step is left to Placido, and takes any tin or tray.
const step = ([label, kind, mins, more = {}]) => ({
  id: label, kind, label, mins, earliestFrom: null, reminders: [],
  ...((kind === 'oven' || kind === 'grill') && { ovenId: 'auto', kitId: 'auto', needs: 'tinOrTray', minSize: 'small' }),
  ...(kind === 'oven' && { tempC: 180, wantsCrisping: false }),
  ...(kind === 'hob' && { hobZoneId: 'h1', kitId: null }),
  ...more,
});

// Foods: [name, servedAt, steps, { cm, finish }], each of one part. finish: its finishing steps. zones: the hob's.
export function meal(foods, { ovens = [plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]], { grills: true })], kit = TINS, zones = [{ id: 'h1', name: 'Front left', note: '' }] } = {}) {
  const times = [...new Set(foods.map((f) => f[1]))];
  const plan = {
    id: 'p', name: 'Meal', date: '2026-12-25', kitchenId: 'k', cooks: 1, rehearsalTime: null, progress: {}, rehearsalProgress: {}, jobs: [],
    courses: times.map((at) => ({ id: 'c' + at, name: 'Course at ' + at, servedAt: at })),
    items: foods.map(([name, at, steps, o = {}]) => ({
      id: 'i-' + name, name, courseId: 'c' + at, serveIn: '', recipeUrl: '', notes: '',
      finish: o.finish ? { holdMins: 0, readyEarlyMins: 0, steps: o.finish.map(step) } : null,
      parts: [{ id: 'part-' + name, name: '', holdMins: 0, readyEarlyMins: 0, heightCm: o.cm ?? null, whereToFind: '', madeAheadAs: '', steps: steps.map(step) }],
    })),
  };
  const doc = load({ app: 'mise-en-placid', schema: SCHEMA, currentPlanId: 'p', kit, plans: [plan],
    kitchens: [{ id: 'k', name: 'Kitchen', ovens, hobZones: zones }],
    ui: { planOrder: 'time', planWindow: 'all', openItems: {}, kitchenShown: 'k' } });
  return { doc, plan: doc.plans[0] };
}

// Where a food went, and the oven's shelf rows, in words: for a test to read.
export const shelfOf = (P, name) => { const p = P.place.get(name); return p ? `${p.setup.name}, ${p.shelf.name.toLowerCase()}, ${p.kit.id}` : null; };
export const shelfRows = (P) => P.extras.filter((x) => x.type === 'setup').sort((a, b) => a.at - b.at).map((x) => `${hm(x.at)} ${x.text}`);

// A roast that rests, on its own day. Turkey: "Roast" at 160°C from 10:30 to 13:30, "Rest" for 45 minutes, then
// "Carve", a finishing step, 14:15 to 14:30, when the main is served. Roast potatoes: "Roast in hot fat" at 200°C, in
// at 13:20 unless potatoMins says otherwise. Two ovens, a main one and a small one; only the main oven's shelves crisp.
// hold: how long the turkey can sit for. crisp: sausages too, that want a shelf that crisps, 200°C for 30 minutes
// from sausagesAt. pudding: a crumble at 15:30, a second course, in the turkey's tin. starter: a first course at
// that time, of soup on the hob. The turkey is 20 cm tall: only the main oven's lower shelf has room for it.
// at(time) computes the day then, moving a rehearsal's clock there. going(): the turkey said to be going from 10:30.
// finishAt(now, time): its finish time set to `time`, at `now`.
export function roastDay({ hold = 15, potatoMins = 70, crisp = false, sausagesAt = '12:45', pudding = false, starter = null } = {}) {
  const ovens = [plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]]), plainOven('small', 'Small oven', [['Shelf', 18]])];
  for (const shelf of ovens[1].setups[0].shelves) shelf.crisps = false;
  const { doc, plan } = meal([
    ['Turkey', '14:30', [['Roast', 'oven', 180, { tempC: 160, ...(pudding && { kitId: 'tin1' }) }], ['Rest', 'rest', 45]], { finish: [['Carve', 'handsOn', 15]], cm: 20 }],
    ['Roast potatoes', '14:30', [['Roast in hot fat', 'oven', potatoMins, { tempC: 200 }]]],
    ...(crisp ? [['Sausages', '14:30', [['Sausages', 'oven', 30, { tempC: 200, wantsCrisping: true }]]]] : []),
    ...(pudding ? [['Crumble', '15:30', [['Bake', 'oven', 40, { tempC: 180, kitId: 'tin1' }]]]] : []),
    ...(starter ? [['Soup', starter, [['Warm', 'hob', 10]]]] : []),
  ], { ovens, kit: [...TINS, piece('tin3', 'roastingTin', 'small', 6)] });
  itemOf(plan, 'Turkey').parts[0].holdMins = hold;
  if (crisp) itemOf(plan, 'Sausages').parts[0].readyEarlyMins = toMin('14:30') - toMin(sausagesAt) - 30;
  if (starter) plan.courses.sort((a, b) => toMin(a.servedAt) - toMin(b.servedAt));
  for (const c of plan.courses) c.name = c.servedAt === '14:30' ? 'Main' : c.servedAt === '15:30' ? 'Pudding' : 'Starter';
  const mins = (time) => (typeof time === 'string' ? toMin(time) : time);
  const clock = (time) => ({ today: plan.date, minutes: mins(time) });
  const at = (time) => {
    if (plan.rehearsalTime != null) plan.rehearsalTime = mins(time);
    const P = compute(doc, plan, clock(time));
    applyPicks(plan, P.picks);
    return P;
  };
  const of = (P, id) => P.blocks.find((b) => b.step.id === id);
  const going = () => setStop(plan, at('10:30'), 'Roast', 'started');
  const finishAt = (now, time) => { if (!setFinish(plan, at(now), 'Roast', mins(time))) throw new Error(`The finish time can't be ${time} at ${now}`); };
  return { doc, plan, clock, at, of, going, finishAt };
}
