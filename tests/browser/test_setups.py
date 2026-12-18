"""Shelf setups, as taps: one added on Kitchen, and the row that moves the shelves seen and ticked in cook mode."""
import copy
import json
import sys

import pytest

from .conftest import ON_THE_DAY, ROOT, App, plan_of

sys.path.insert(0, str(ROOT / 'tools'))
import shots  # noqa: E402

DOUBLE = '.oven:has(input.name[value="Double oven"])'
MOVE = 'Double oven: move the shelves to two shelves'


def double_oven(a, page):
    doc = json.loads(a.saved(page))
    home = next(k for k in doc['kitchens'] if k['id'] == plan_of(doc)['kitchenId'])
    return next(o for o in home['ovens'] if o['name'] == 'Double oven')


def test_a_shelf_setup_is_added_named_and_removed_on_kitchen(app, calm):
    a = app(calm)
    page = a.open('#kitchen')
    oven = page.locator(DOUBLE)
    assert oven.locator('.setup').count() == 1
    assert oven.locator('[data-kedit=setup]').count() == 0, 'one setup has no name to give'
    assert oven.locator('[data-kind=setup]').count() == 0, 'and can\'t be removed'
    before = double_oven(a, page)

    oven.locator('[data-act=addsetup]').click()
    assert oven.locator('.setup').count() == 2
    assert oven.locator('[data-kedit=setup][data-field=name]').count() == 2
    assert 'same name in two setups' in oven.inner_text()
    now = double_oven(a, page)
    first, second = now['setups']
    assert first['shelves'] == before['setups'][0]['shelves'], 'the shelves it had are untouched'
    assert [s['name'] for s in second['shelves']] == [s['name'] for s in first['shelves']], 'the new one copies the one above it'
    ids = [s['id'] for x in now['setups'] for s in x['shelves']]
    assert len(set(ids)) == len(ids), 'a shelf id names one shelf of one setup'

    name = oven.locator('.setup').nth(1).locator('[data-kedit=setup][data-field=name]')
    name.fill('Tall')
    name.blur()
    how = oven.locator('.setup').nth(1).locator('[data-kedit=setup][data-field=how]')
    how.fill('Upper rack out')
    how.blur()
    second = double_oven(a, page)['setups'][1]
    assert (second['name'], second['how']) == ('Tall', 'Upper rack out')

    oven.locator('.setup').nth(1).locator('[data-kind=setup]').click()
    assert 'Tall' in page.locator('.modal').inner_text()
    page.locator('.modal [data-act=delyes]').click()
    assert oven.locator('.setup').count() == 1
    left = double_oven(a, page)['setups']
    assert [x['shelves'] for x in left] == [x['shelves'] for x in before['setups']], 'what is left is the setup it started with'
    assert a.errors == []


@pytest.fixture
def moving(browser, base):
    """Cook mode at 13:27 on the day, the turkey out, in a kitchen whose double oven has two shelf setups."""
    doc = copy.deepcopy(shots.example_doc(browser, base))
    doc['currentPlanId'] = 'calm'
    shots.moving_shelves(until=shots.NOW + 7)(doc, 'calm')
    a = App(browser, base, json.dumps(doc), at=ON_THE_DAY.replace(minute=27))
    yield a, a.open('#cook')
    errors = a.errors
    a.context.close()
    assert errors == []


def test_the_row_that_moves_the_shelves_is_the_first_card_in_cook_mode_and_ticks(moving):
    a, page = moving
    card = page.locator('.cknext .ckcard').first
    assert card.locator('h3').inner_text() == MOVE
    assert 'Before Chestnuts go in at 13:35. Upper rack on the middle runner.' in ' '.join(card.inner_text().split())
    row = page.locator('.cklist .ckrow.k-setup')
    assert row.count() == 1, 'the shelves that were set this morning are in the fold'
    assert MOVE in row.inner_text()
    # On one line, the how line gives way first: what it's for and the time are whole.
    cut = row.locator('.d span').evaluate_all('''(spans) => spans.map((e) => {
        const words = document.createRange();
        words.selectNodeContents(e);
        return [e.className, words.getBoundingClientRect().width > e.getBoundingClientRect().width + 0.01, e.getBoundingClientRect().right <= e.parentElement.getBoundingClientRect().right + 1];
    })''')
    assert cut == [['cut', False, True], ['keep', False, True], ['cut spare', True, True]]
    id = row.get_attribute('data-id')
    oven = double_oven(a, page)
    assert id.startswith(f"setup:{oven['id']}:") and id.endswith(':two')
    assert id not in plan_of(json.loads(a.saved(page)))['progress']

    card.locator('.tick').click()
    said = plan_of(json.loads(a.saved(page)))['progress'][id]
    assert said['state'] == 'done'
    assert page.locator(f'.cklist .ckrow[data-id="{id}"] .tick.t-done').count() == 1, 'the row shows the tick while it can be undone'
    page.locator('#cookLast [data-act=undo]').click()
    assert id not in plan_of(json.loads(a.saved(page)))['progress']


def test_the_sheet_for_that_row_lists_the_shelves_of_the_setup(moving):
    a, page = moving
    page.locator('.cklist .ckrow.k-setup .ckmain').click()
    words = page.locator('.modal').inner_text()
    assert MOVE in words
    assert 'Upper shelf: 20 cm of headroom, crisps well' in words
    assert 'Lower shelf: 22 cm of headroom' in words
