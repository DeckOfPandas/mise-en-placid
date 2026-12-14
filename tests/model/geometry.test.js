import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fits, fitsUncached } from '../../js/model/geometry.js';

const piece = (widthCm, depthCm) => ({ widthCm, depthCm });
const large = piece(44, 32), small = piece(29, 21), enamel = piece(31, 23);

test('a large roasting tin fits a 46×40 shelf alone, but two of them do not', () => {
  assert.equal(fits([large], 46, 40), true, 'expected one 44×32 tin to fit a 46×40 shelf');
  assert.equal(fits([large, large], 46, 40), false, 'expected two 44×32 tins not to fit a 46×40 shelf');
});

test('the small tin and the enamel tray share a 46×40 shelf only when turned so their short sides sit side by side', () => {
  // 21 + 2 cm gap + 23 = 46 exactly; facing the other way they need 29 + 2 + 31 = 62.
  assert.equal(fits([small, enamel], 46, 40), true, 'expected 29×21 and 31×23 to share a 46×40 shelf');
  assert.equal(fits([small, enamel], 45, 40), false, 'expected them not to fit once the shelf is 1 cm narrower');
});

test('the 2 cm gap is between pieces only, never against the oven walls', () => {
  assert.equal(fits([piece(46, 40)], 46, 40), true, 'expected a tin exactly the shelf size to fit');
  assert.equal(fits([piece(22, 40), piece(22, 40)], 46, 40), true, 'expected 22 + 2 + 22 = 46 to fit');
  assert.equal(fits([piece(23, 40), piece(22, 40)], 46, 40), false, 'expected 23 + 2 + 22 = 47 not to fit');
});

test('memoised answers match unmemoised ones', () => {
  const sets = [[large], [large, large], [small, enamel], [small, small, enamel], [enamel, enamel, enamel], [piece(20, 18), piece(20, 18), piece(20, 18), piece(20, 18)]];
  for (const shelf of [[46, 40], [48, 42], [34, 34], [44, 38]]) {
    for (const set of sets) {
      assert.equal(fits(set, ...shelf), fitsUncached(set, ...shelf), `memo disagrees for ${set.map((p) => p.widthCm + '×' + p.depthCm).join(', ')} on ${shelf.join('×')}`);
    }
  }
});
