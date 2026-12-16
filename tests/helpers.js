import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { load } from '../js/model/store.js';
import { compute, applyPicks } from '../js/model/compute.js';
import { toMin } from '../js/model/time.js';

const here = new URL('.', import.meta.url);
// The app ships the example too, as "Load the Christmas example".
export const fixtureText = readFileSync(new URL('../js/data/christmas-example.json', here), 'utf8');

// The Christmas example as a schema 1 document, fresh each call.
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
