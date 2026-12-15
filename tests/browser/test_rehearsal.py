"""Starting a rehearsal, and leaving one, on the clock bar."""
import json

import pytest

from .conftest import ANOTHER_DAY, ON_THE_DAY, plan_of

RANGE = '#clockRange'
REAL = '#realBtn'


def saved_plan(a, page):
    return plan_of(json.loads(a.saved(page)))


@pytest.mark.parametrize('how', ['drag', 'keys'])
def test_on_the_day_the_slider_cannot_start_a_rehearsal(app, calm, how):
    a = app(calm, at=ON_THE_DAY)
    page = a.open('#plan')
    assert page.locator(RANGE).is_disabled()
    if how == 'drag':
        box = page.locator(RANGE).bounding_box()
        y = box['y'] + box['height'] / 2
        page.mouse.move(box['x'] + 20, y)
        page.mouse.down()
        page.mouse.move(box['x'] + box['width'] - 40, y, steps=5)
        page.mouse.up()
    else:
        page.evaluate("document.querySelector('#clockRange').focus()")
        page.keyboard.press('ArrowRight')
    assert saved_plan(a, page)['rehearsalTime'] is None
    page.locator(REAL).click()
    assert saved_plan(a, page)['rehearsalTime'] is not None, 'expected Rehearse to start one'
    assert page.locator(RANGE).is_enabled()


def test_on_another_day_the_slider_still_starts_one(app, calm):
    a = app(calm, at=ANOTHER_DAY)
    page = a.open('#plan')
    page.locator(RANGE).fill('800')
    assert saved_plan(a, page)['rehearsalTime'] == 800


def test_going_back_to_real_time_asks_before_dropping_ticks(app, calm):
    plan = plan_of(calm)
    step = plan['items'][0]['parts'][0]['steps'][0]['id']
    plan.update(rehearsalTime=800, progress={step: {'state': 'done', 'startedAt': 500, 'doneAt': 520}},
                rehearsalProgress={step: {'state': 'started', 'startedAt': 700, 'doneAt': None}})
    a = app(calm, at=ON_THE_DAY)
    page = a.open('#plan')
    page.locator(REAL).click()
    assert '1 tick' in page.locator('#modalBox').inner_text()
    page.locator('[data-act=close]').click()
    assert saved_plan(a, page)['rehearsalTime'] == 800
    page.locator(REAL).click()
    page.locator('[data-act=realyes]').click()
    after = saved_plan(a, page)
    assert (after['rehearsalTime'], after['rehearsalProgress']) == (None, {})
    assert after['progress'] == plan['progress'], 'expected real ticks to be left alone'


def test_going_back_with_no_ticks_does_not_ask(app, calm):
    plan_of(calm)['rehearsalTime'] = 800
    a = app(calm)
    page = a.open('#plan')
    page.locator(REAL).click()
    assert page.locator('#modal').is_hidden()
    assert saved_plan(a, page)['rehearsalTime'] is None


def test_rehearsing_an_empty_plan_shows_a_time(app, calm):
    plan_of(calm).update(items=[], jobs=[])
    a = app(calm)
    page = a.open('#plan')
    page.locator(REAL).click()
    assert page.locator('#clockTime').inner_text() == plan_of(calm)['courses'][0]['servedAt']
    assert 'NaN' not in page.locator('body').inner_text()
    assert a.errors == []
