import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitchenHTML, kitchenRemovalText } from '../../js/views/kitchen.js';
import { christmas } from '../helpers.js';

test('every example kitchen renders, and an oven that only microwaves shows its note instead of shelves', () => {
  const doc = christmas();
  for (const k of doc.kitchens) {
    doc.ui.kitchenShown = k.id;
    const html = kitchenHTML(doc, doc.plans[0]);
    assert.ok(html.includes(`aria-pressed="true"><b>${k.name}`), `expected ${k.name} picked`);
  }
  const k = doc.kitchens[0];
  doc.ui.kitchenShown = k.id;
  Object.assign(k.ovens[0], { kind: 'none', grills: false, microwaves: true });
  const html = kitchenHTML(doc, doc.plans[0]);
  assert.match(html, /Placido never roasts in it/);
  assert.equal((html.match(/data-act="addshelf"/g) || []).length, k.ovens.length - 1);
});

test('removing kit names it and says the steps go back to Placido', () => {
  const doc = christmas(), x = doc.kit[0];
  assert.deepEqual(kitchenRemovalText(doc, doc.kitchens[0].id, 'kit', x.id),
    { what: `${x.name} from your kit`, note: 'Steps that used it go back to letting Placido choose.' });
});
