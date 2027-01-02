// The prototype is the reference implementation: on its own example, the model must agree with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { moments } from '../../js/model/events.js';
import { proposeFix } from '../../js/model/fix.js';
import { t } from '../../js/strings.js';
import { christmas, fixtureText, oldHeat, prototype, OFF_DAY, OLD_TURN } from '../helpers.js';

// The sandbox has its own Array, which strict deep-equal treats as different.
const plain = (x) => JSON.parse(JSON.stringify(x));
const pick = (p) => (p ? `${p.oven.id}|${p.shelf.id}|${p.kit.id}` : null);
const protoPick = (p) => (p ? `${p.o.id}|${p.sh.id}|${p.t.id}` : null);
// The prototype's combi gives its temperatures bare. Here a combi is a fan oven that also microwaves, so it says "fan".
const asFan = (s) => (s.includes('Microwave combi') ? s.replace(/(\d+°C)(?! fan)/g, '$1 fan') : s);
// The prototype lower-cases a whole kit name inside a line. Here a name loses only its first capital.
// And some of the app's words are not the prototype's.
const WORDS = [['blue le creuset', 'blue Le Creuset'], [' has no slack left.', ' has no wiggle room left.'],
  [/\| Out of (.*), needed for (.*)$/, '| (was used for $1, next needed for $2)'], [' Everything else fits.', ' Everything else is fine.'], ['| done by ', '| finished by '],
  // A food's finishing steps go by the food's name alone here: the prototype's "Turkey: finish: carve" is "Turkey: carve".
  [/: finish(?=: )/g, ''],
  // Food goes in and comes out as an instruction here, the same food and the same place: "Turkey out of the Double
  // oven" is "Take the turkey out of the Double oven".
  [/^(\d+) (.+) into the (.+) \| /, (_, at, unit, where) => `${at} ${t('moment.ovenIn', { unit, where })} | `],
  [/^(\d+) (.+) out of the (.+) \| /, (_, at, unit, oven) => `${at} ${t('moment.ovenOut', { unit, oven })} | `]];
const asHere = (s) => WORDS.reduce((x, [was, now]) => (typeof was === 'string' ? x.replaceAll(was, now) : x.replace(was, now)), asFan(s));

for (const planId of ['calm', 'mid', 'wrong', 'xmas-away']) {
  test(`${planId}: blocks, placements, issues and events match the prototype`, () => {
    const proto = prototype(JSON.parse(fixtureText));
    const m = proto.S.meals.find((x) => x.id === planId);
    proto.setMeal(planId);
    const want = proto.compute(m);
    // The prototype heats every oven in 15 minutes, turns one up in 10 and down in 5: the model is given the same.
    const doc = oldHeat(christmas()), plan = doc.plans.find((p) => p.id === planId);
    const got = compute(doc, plan, OFF_DAY, { turn: OLD_TURN });

    const blocks = (bs, pl) => Object.fromEntries(bs.map((b) => [b.key, `${b.start}–${b.end} ${pl(b)}`]));
    assert.deepEqual(blocks(got.blocks, (b) => pick(got.place.get(b.step.id))), blocks(want.blocks, (b) => protoPick(want.place[b.s.id])), 'block times or placements differ');
    assert.deepEqual(got.issues.map((i) => `${i.lvl} ${i.msg}`), plain(want.issues.map((i) => asHere(`${i.lvl} ${i.msg}`))), 'issues differ');
    assert.deepEqual(got.extras.map((x) => `${x.at} ${x.text}`), plain(want.extras.map((x) => asHere(`${x.at} ${x.text}`))), 'heat, off and wash events differ');
    // The app names the food first in a reminder; the prototype names it last.
    const asPrototype = (e) => { const r = got.reminders.find((x) => x.id === e.id); return r ? `${r.reminder.label}: ${r.block.unit.title}` : e.text; };
    assert.deepEqual(moments(plan, got).map((e) => `${e.at} ${asPrototype(e)} | ${e.detail}`), plain(proto.events(m, want).map((e) => asHere(`${e.at} ${e.text} | ${e.detail}`))), 'Next-strip moments differ');
  });
}

// The prototype also moves steps it assumed had happened, and so has to move the carrots. This never does. And
// the prototype leaves the table jobs where they are.
test('it\'s all gone wrong: Placido\'s fix matches the prototype\'s, but for the carrots it has no need to move', () => {
  const proto = prototype(JSON.parse(fixtureText));
  proto.setMeal('wrong');
  const want = proto.proposeFix(proto.S.meals.find((x) => x.id === 'wrong'));
  const doc = oldHeat(christmas());
  assert.equal(proposeFix(doc, doc.plans.find((p) => p.id === 'wrong'), OFF_DAY).text.replace(' 2 table jobs move too.', ''), asHere(want.text.replace(' Honey-roast carrots go in the double oven instead.', '')));
  assert.match(want.text, /Honey-roast carrots/);
});
