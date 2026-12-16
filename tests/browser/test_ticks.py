"""Ticks on the day, as taps: what the model tests can't see."""
import json

import pytest

from .conftest import ON_THE_DAY, plan_of

UNDO = '#undoBar [data-act=undo]'


def progress(a, page):
    return plan_of(json.loads(a.saved(page)))['progress']


@pytest.fixture
def day(app, calm):
    a = app(calm, at=ON_THE_DAY)
    return a, a.open('#cook')


def test_a_tick_can_be_taken_back_in_one_tap(day):
    a, page = day
    before = progress(a, page)
    page.locator('#dayRows .drow.unticked .tick').first.click()
    assert progress(a, page) != before
    page.locator(UNDO).click()
    assert progress(a, page) == before
    assert page.locator(UNDO).count() == 0
    assert a.errors == []


def test_the_offer_to_undo_goes_after_a_few_seconds_and_moves_nothing(day):
    a, page = day
    tick = page.locator('#dayRows .tick.t-notStarted').first
    where = tick.bounding_box()
    tick.click()
    assert page.locator(UNDO).count() == 1
    assert page.locator('#undoBar').evaluate("(el) => getComputedStyle(el).position") == 'fixed'
    assert where['y'] >= 0
    page.clock.run_for(5_000)
    assert page.locator(UNDO).count() == 1
    page.clock.run_for(4_000)
    assert page.locator(UNDO).count() == 0


def test_one_button_confirms_everything_up_to_now(day):
    a, page = day
    assert page.locator('.drow.unticked').count() > 8
    page.locator('[data-act=confirmall]').click()
    assert page.locator('.drow.unticked').count() == 0
    assert page.locator('[data-act=confirmall]').count() == 0
    page.locator(UNDO).click()
    assert page.locator('.drow.unticked').count() > 8


def test_not_started_is_one_tap_from_the_flag(day):
    a, page = day
    row = page.locator('.drow.unticked', has_text='Roast potatoes').last
    row.locator('[data-to=notStarted]').click()
    late = page.locator('.drow.late:not(.unticked)', has_text='Roast potatoes')
    assert late.count() == 1
    assert 'Should have started' in late.inner_text()
    page.locator(UNDO).click()
    assert late.count() == 0


def test_the_next_lines_can_be_ticked_in_one_tap(day):
    """Out of the oven, baste and turn have no row of their own."""
    a, page = day
    out = page.locator('#nextUp .a', has_text='Turkey out of the')
    out.locator('[data-act=tick]').click()
    assert out.count() == 0
    turkey = next(i for i in plan_of(json.loads(a.saved(page)))['items'] if i['name'] == 'Turkey')
    roast = next(s for s in turkey['parts'][0]['steps'] if s['kind'] == 'oven')
    assert progress(a, page)[roast['id']]['state'] == 'done'


def test_an_any_time_job_can_be_ticked(day):
    a, page = day
    job = page.locator('#anytime [data-act=tick]')
    job.click()
    job.click()
    assert '✓' in job.inner_text()


def test_undo_goes_when_the_plan_changes_some_other_way(day):
    """Or it would take the other change back with it."""
    a, page = day
    page.locator('#dayRows .drow.unticked .tick').first.click()
    page.evaluate("location.hash = '#food'")
    page.locator('[data-field=servedAt]').first.fill('15:00')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert page.locator(UNDO).count() == 0
    assert plan_of(json.loads(a.saved(page)))['courses'][0]['servedAt'] == '15:00'
