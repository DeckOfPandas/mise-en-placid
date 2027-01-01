import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import { hobPickOf } from '../../js/model/hob.js';
import { christmas, planOf, stepOf, OFF_DAY } from '../helpers.js';
import { overlap } from '../../js/model/time.js';

const placeOf = (P, step) => { const p = P.place.get(step.id); return p ? `${p.oven.id}|${p.shelf.id}|${p.kit.id}` : null; };

test('with nothing pinned, the turkey goes on the double oven\'s lower shelf, the only one with 28 cm of headroom', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY);
  assert.match(placeOf(P, stepOf(plan, 'Turkey')), /^double\|low\|/);
});

test('with nothing pinned, everything fits and no two items share a shelf at the same time', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY);
  assert.equal(P.solution.hard, 0, `expected no hard costs; issues: ${P.issues.map((i) => i.msg).join(' / ')}`);
  const oven = P.blocks.filter((b) => P.place.get(b.step.id));
  for (const a of oven) for (const b of oven) {
    if (a === b || !overlap(a, b)) continue;
    const pa = P.place.get(a.step.id), pb = P.place.get(b.step.id);
    assert.ok(pa.oven !== pb.oven || pa.shelf !== pb.shelf, `${a.unit.full} and ${b.unit.full} share the ${pa.oven.name}, ${pa.shelf.name.toLowerCase()} at the same time`);
  }
});

test('pinning the potatoes (200°C) into the turkey\'s oven (160°C) clashes', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  // Turkey roasts 10:25–13:25 at 160°C; the potatoes roast 13:15–14:15 at 200°C: 10 mins together.
  stepOf(plan, 'Roast potatoes').ovenId = 'double';
  const P = compute(doc, plan, OFF_DAY);
  assert.ok(P.issues.some((i) => i.lvl === 'bad' && /Double oven: Turkey at 160°C and Roast potatoes at 200°C overlap 13:15–13:25/.test(i.msg)),
    `expected a temperature clash in the double oven; got: ${P.issues.map((i) => i.msg).join(' / ')}`);
});

test('a pinned oven or kit is never moved', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const carrots = stepOf(plan, 'Honey-roast carrots'), sprouts = stepOf(plan, 'Sprouts');
  carrots.ovenId = 'single';
  sprouts.kitId = 'baking';
  const P = compute(doc, plan, OFF_DAY);
  assert.equal(P.place.get(carrots.id).oven.id, 'single', 'expected the carrots to stay in the oven they are pinned to');
  assert.equal(P.place.get(sprouts.id).kit.id, 'baking', 'expected the sprouts to stay on the baking tray they are pinned to');
});

test('a step wanting crisping goes on a crisping shelf when one is free', () => {
  const doc = christmas(), plan = planOf(doc, 'xmas-away');
  // The away kitchen's double oven lower shelf doesn't crisp; the potatoes want crisping and have the day to themselves.
  const P = compute(doc, plan, OFF_DAY);
  const p = P.place.get(stepOf(plan, 'Roast potatoes').id);
  assert.equal(p.shelf.crisps, true, `expected a crisping shelf, got the ${p.oven.name}, ${p.shelf.name.toLowerCase()}`);
});

test('lastPlacement keeps an unchanged plan\'s choices when the solver runs again', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const first = compute(doc, plan, OFF_DAY);
  applyPicks(plan, first.picks);
  const again = compute(doc, plan, OFF_DAY);
  const hob = new Set(again.blocks.filter((b) => b.step.kind === 'hob').map((b) => b.step.id));
  assert.ok(Object.keys(first.picks).some((id) => hob.has(id)) && Object.keys(first.picks).some((id) => !hob.has(id)), 'expected choices in the ovens and on the hob');
  for (const [id, pick] of Object.entries(first.picks)) {
    const p = again.place.get(id), h = again.blocks.find((b) => b.step.id === id).step;
    assert.equal(hob.has(id) ? hobPickOf(again.onHob(h)) : `${p.oven.id}|${p.shelf.id}|${p.kit.id}`, pick, `step ${id} moved on a second run with nothing changed`);
  }
});

test('a step whose kit is too tall for every shelf is a "Nowhere fits" clash, not a crash', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  plan.items.find((i) => i.name === 'Stuffing balls').parts[0].heightCm = 50;
  const P = compute(doc, plan, OFF_DAY);
  assert.ok(P.issues.some((i) => i.lvl === 'bad' && i.msg.startsWith('Nowhere fits Stuffing balls: no oven shelf has room for a tin or tray (small or bigger) and 50cm of headroom')),
    `expected "Nowhere fits Stuffing balls"; got: ${P.issues.map((i) => i.msg).join(' / ')}`);
});

test('on a plan that can never fit, the search stops at its node budget with its best arrangement', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  // Three Christmas menus at once: nothing fits, so nothing prunes the search.
  const base = plan.items;
  plan.items = [0, 1, 2].flatMap((n) => base.map((item) => cloneItem(item, n)));
  const P = compute(doc, plan, OFF_DAY);
  assert.ok(P.solution.nodes <= 25001, `expected at most 25,000 nodes, used ${P.solution.nodes}`);
  assert.equal(P.solution.place.size, 24, 'expected every one of the 24 oven steps to have an answer, even an imperfect one');
});

// The fastest of several runs is held to the limit: a busy machine slows some of them, and a planner that has
// become slow slows every one. It stops at the first run inside the limit.
const LIMIT_MS = 200, RUNS = 10;
test('the Christmas day computes in under 200 ms', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  compute(doc, plan, OFF_DAY);
  const took = [];
  while (took.length < RUNS && !(took.at(-1) < LIMIT_MS)) {
    const t0 = performance.now();
    compute(doc, plan, OFF_DAY);
    took.push(performance.now() - t0);
  }
  assert.ok(Math.min(...took) < LIMIT_MS, `expected the calm day in under ${LIMIT_MS} ms, and the fastest of ${took.length} runs took ${Math.min(...took).toFixed(0)} ms (${took.map((ms) => ms.toFixed(0)).join(', ')})`);
});

function cloneItem(item, n) {
  const c = structuredClone(item);
  const re = (o) => { o.id = `${o.id}-${n}`; };
  re(c);
  for (const p of c.parts) { re(p); p.steps.forEach(re); }
  if (c.finish) c.finish.steps.forEach(re);
  return c;
}
