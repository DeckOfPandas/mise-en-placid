import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { hm } from '../../js/model/time.js';
import { christmas, planOf, itemOf, stepOf, OFF_DAY } from '../helpers.js';

const heat = (P, ovenId) => P.extras.filter((x) => x.oven?.id === ovenId).map((x) => `${hm(x.at)} ${x.text}`);

// One oven, three dishes: 160°C, then 200°C straight after, then 180°C after a long gap, then 180°C again.
function oneOvenPlan() {
  const doc = christmas(), plan = planOf(doc, 'xmas-away');
  plan.items = [];
  const add = (name, servedEarly, mins, tempC) => plan.items.push({
    id: name, name, courseId: 'main', serveIn: '', recipeUrl: '', notes: '', finish: null,
    parts: [{ id: name + '-p', name: '', holdMins: 0, readyEarlyMins: servedEarly, heightCm: null, whereToFind: '', madeAheadAs: '',
      steps: [{ id: name + '-s', kind: 'oven', label: '', mins, earliestFrom: null, reminders: [], ovenId: 'double', kitId: 'auto', tempC, needs: 'any', minSize: 'small', wantsCrisping: false }] }],
  });
  // Main at 13:30.
  add('A', 360, 60, 160); // 06:30–07:30
  add('B', 330, 30, 200); // 07:30–08:00
  add('C', 210, 30, 180); // 09:30–10:00, after 90 idle mins
  add('D', 150, 30, 180); // 10:30–11:00, 30 idle mins
  return { doc, plan };
}

test('ovens go on 10 before unless they say, up 5 before, off after more than 45 idle mins, and off at the end', () => {
  const { doc, plan } = oneOvenPlan();
  const P = compute(doc, plan, OFF_DAY);
  assert.deepEqual(heat(P, 'double'), [
    '06:20 Turn the Double oven on to 160°C fan',
    '07:25 Turn the Double oven up to 200°C fan',
    '08:00 Turn the Double oven off',
    '09:20 Turn the Double oven on to 180°C fan',
    '11:00 Turn the Double oven off',
  ]);
});

test('a conventional oven shows 20°C more in the text, never in the stored data', () => {
  const { doc, plan } = oneOvenPlan();
  for (const item of plan.items) item.parts[0].steps[0].ovenId = 'single'; // the away kitchen's single oven is conventional
  const P = compute(doc, plan, OFF_DAY);
  assert.equal(heat(P, 'single')[0], '06:20 Turn the Single oven on to 180°C (conventional; recipe says 160°C fan)');
  assert.equal(plan.items[0].parts[0].steps[0].tempC, 160, 'expected the stored temperature to stay at 160°C fan');
});

test('kit reused by two different parts gets a wash row between the uses, and a gap under 10 mins is a "Check this"', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY);
  // Chestnuts 13:35–13:55 then sprouts 14:05 on the enamel tray.
  const wash = P.extras.find((x) => x.type === 'wash' && x.kit.id === 'enamel');
  assert.ok(wash, `expected a wash row for the enamel tray; extras: ${P.extras.map((x) => x.text).join(' / ')}`);
  assert.equal(`${hm(wash.at)}–${hm(wash.end)} ${wash.text}`, '13:55–14:05 Wash the enamel tray');

  stepOf(plan, 'Sprouts').kitId = 'enamel';
  stepOf(plan, 'Cabbage with pancetta and chestnuts').kitId = 'enamel';
  itemOf(plan, 'Sprouts').parts[0].readyEarlyMins = 5; // sprouts now 14:00, 5 mins after the chestnuts
  const tight = compute(doc, plan, OFF_DAY);
  assert.ok(tight.issues.some((i) => i.lvl === 'warn' && i.msg === 'Only 5 mins to wash the enamel tray between Chestnuts and Sprouts'),
    `expected a "Check this" about 5 mins to wash; got: ${tight.issues.map((i) => i.msg).join(' / ')}`);
});

test('plates never need washing between uses', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const plates = stepOf(plan, 'Warm the plates');
  const twice = structuredClone(itemOf(plan, 'Warm the plates'));
  twice.id = 'plates2'; twice.parts[0].id = 'plates2-p'; twice.parts[0].steps[0].id = 'plates2-s';
  twice.courseId = 'pud';
  plan.items.push(twice);
  plates.kitId = 'plates'; twice.parts[0].steps[0].kitId = 'plates';
  const P = compute(doc, plan, OFF_DAY);
  assert.equal(P.extras.filter((x) => x.type === 'wash' && x.kit.id === 'plates').length, 0, 'expected no wash row for the plates');
});

test('the hob bridge clashes with either of its zones', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  // Gravy is set to zone 2, 14:10–14:30. Put the pancetta (14:05–14:15 on zone 3) on the bridge (zones 1 and 2) for 40 mins.
  const pancetta = stepOf(plan, 'Cabbage with pancetta and chestnuts', 'Fry until crisp');
  stepOf(plan, 'Gravy', 'Finish with the turkey juices').hobZoneId = 'z2';
  pancetta.hobZoneId = 'bridge';
  pancetta.mins = 40;
  const P = compute(doc, plan, OFF_DAY);
  assert.ok(P.issues.some((i) => i.lvl === 'bad' && /^Hob clash .*Pancetta \(Bridge\) and Gravy \(Zone 2\)|Gravy \(Zone 2\) and Pancetta \(Bridge\)/.test(i.msg)),
    `expected a hob clash between the bridge and zone 2; got: ${P.issues.map((i) => i.msg).join(' / ')}`);
});
