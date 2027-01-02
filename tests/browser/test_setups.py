"""Shelf setups, as taps: the row that moves the shelves, found and ticked in cook mode. Adding one on Kitchen is in
test_kitchen.py."""
import copy
import json
import re
import sys

import pytest

from .conftest import ON_THE_DAY, ROOT, App, plan_of

sys.path.insert(0, str(ROOT / 'tools'))
import shots  # noqa: E402

MOVE = 'Double oven: move the shelves to two shelves'


def double_oven(a, page):
    doc = json.loads(a.saved(page))
    home = next(k for k in doc['kitchens'] if k['id'] == plan_of(doc)['kitchenId'])
    return next(o for o in home['ovens'] if o['name'] == 'Double oven')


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


def test_the_row_that_moves_the_shelves_is_in_the_oven_and_wash_up_line_in_cook_mode_and_ticks(moving):
    """Food has the cards while any is coming, so an oven's job is counted in the line under them and ticked in its sheet."""
    a, page = moving
    assert MOVE not in page.locator('.cknext ol').inner_text() and page.locator('.cknext .ckcard, .cknext .ckq').count() >= 2
    line = page.locator('#nowCol .ckmore')
    # How many it counts depends on how long the ovens take to heat: the move is the one due since the turkey came out.
    assert re.fullmatch(r'(1 oven and wash-up job, at|\d oven and wash-up jobs, next at) 13:25 ›', ' '.join(line.inner_text().split()))
    line.click()
    card = page.locator('#modalBox .srow').filter(has_text=MOVE)
    assert card.count() == 1 and card.locator('.dtitle').inner_text() == MOVE
    assert 'Before Chestnuts go in at 13:35 · Upper rack on the middle runner' in ' '.join(card.inner_text().split())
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

    assert [b.get_attribute('data-to') for b in card.locator('.stops .stop').all()] == ['notStarted', 'done'], 'moving a shelf takes no time'
    card.locator('.stop[data-to=done]').click()
    said = plan_of(json.loads(a.saved(page)))['progress'][id]
    assert said['state'] == 'done'
    assert page.locator(f'.cklist .ckrow[data-id="{id}"] .stop[data-to=done][aria-pressed=true]').count() == 1, 'the row shows it finished while it can be undone'
    assert page.locator('#modal').is_visible(), 'the sheet stays open while its jobs are ticked'
    page.locator('.modal [data-act=close]').click()
    page.locator('#cookLast [data-act=undo]').click()
    assert id not in plan_of(json.loads(a.saved(page)))['progress']


def test_the_sheet_for_that_row_lists_the_shelves_of_the_setup(moving):
    a, page = moving
    page.locator('.cklist .ckrow.k-setup .ckmain').click()
    words = page.locator('.modal').inner_text()
    assert MOVE in words
    assert 'Upper shelf: 20cm of headroom, crisps well' in words
    assert 'Lower shelf: 22cm of headroom' in words
