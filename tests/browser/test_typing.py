"""A redraw never discards text in a field the person hasn't left, and never replaces the field itself."""
import json

import pytest

from .conftest import ON_THE_DAY, plan_of

REFRESH = 31_000
BACK_TO_TAB = "document.dispatchEvent(new Event('visibilitychange'))"
FIELDS = [
    ('#food', '.dish.open [data-edit=item][data-field=name]', None),
    ('#food', '.editor input[data-field=label]', '.dish.open .prow:not(.pabout)'),
    ('#food', '.editor [data-edit=reminder][data-field=label]', '.dish.open .prow:has(.k-oven)'),
    ('#food', '.editor [data-edit=part][data-field=whereToFind]', '.dish.open .prow.pabout'),
    ('#food', '.tnamein', '.dish.open [role=tab][aria-selected=true]'),
    ('#food', '.jobs [data-edit=job][data-field=note]', None),
    ('#food', '[data-edit=plan][data-field=name]', None),
    ('#kitchen', '.khead .autosize textarea', None),
    ('#kitchen', '.oven.open .ohead textarea', '[data-act=oventoggle]'),
    ('#kitchen', '.oven.open .shelftbl [data-kedit=shelf][data-field=name]', '[data-act=oventoggle]'),
    ('#kitchen', '.hobtbl [data-kedit=hob][data-field=note]', None),
    ('#kitchen', '.kittbl [data-kedit=kit][data-field=name]', None),
    ('#plan', '.mealtitle input', None),
]


@pytest.mark.parametrize('how', ['30 seconds', 'back to the tab'])
@pytest.mark.parametrize('hash,field,first', FIELDS, ids=[f'{h} {f}' for h, f, _ in FIELDS])
def test_typing_survives_a_redraw_and_is_saved_on_leaving_the_field(app, calm, hash, field, first, how):
    # On the plan's own day, so there is a "now" and every redraw has something to change.
    a = app(calm, at=ON_THE_DAY)
    page = a.open(hash)
    if first:
        page.locator(first).first.click()
    box = page.locator(field).first
    box.focus()
    page.keyboard.press('End')
    page.keyboard.type(' typed')
    before = box.input_value()
    assert before.endswith(' typed')
    page.evaluate("(s) => { window.mine = document.querySelector(s); }", field)
    if how == '30 seconds':
        page.clock.run_for(REFRESH)
    else:
        page.evaluate(BACK_TO_TAB)
    assert page.locator(field).first.input_value() == before
    assert page.evaluate("(s) => document.querySelector(s) === window.mine && document.activeElement === window.mine", field), \
        'expected the same field, still focused: a replaced one closes its picker'
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    # A name is kept without the spaces around it.
    assert before.strip() in a.saved(page)
    assert a.errors == []


@pytest.mark.parametrize('field', ['input[type=date]', 'input[type=time]', 'select[data-field=kitchenId]'])
def test_a_date_time_or_choice_field_is_never_replaced_while_it_has_focus(app, calm, field):
    page = app(calm, at=ON_THE_DAY).open('#food')
    page.locator(field).first.focus()
    page.evaluate("(s) => { window.mine = document.querySelector(s); }", field)
    page.clock.run_for(REFRESH)
    page.evaluate(BACK_TO_TAB)
    assert page.evaluate("(s) => document.querySelector(s) === window.mine && document.activeElement === window.mine", field)


def test_leaving_one_field_does_not_replace_the_next(app, calm):
    page = app(calm).open('#food')
    page.locator('.dish.open [data-edit=item][data-field=name]').fill('Goose')
    page.keyboard.press('Tab')
    page.evaluate("window.mine = document.activeElement")
    page.clock.run_for(50)
    assert page.locator('.dish.open [data-act=toggle]').get_attribute('aria-label') == 'Close Goose'
    assert page.evaluate("document.activeElement === window.mine && window.mine.isConnected && window.mine.closest('.dish.open') !== null")


def test_a_value_the_app_corrects_is_shown_corrected(app, calm):
    page = app(calm).open('#food')
    cooks = page.locator('[data-field=cooks]')
    cooks.fill('0')
    cooks.press('Enter')
    page.clock.run_for(50)
    assert cooks.input_value() == '1'


def test_a_new_warning_above_the_field_does_not_disturb_it(app, calm):
    """Someone has said the potatoes aren't started, so at 11:45 they go late and their card gains a warning above the part being edited."""
    plan = plan_of(calm)
    potatoes = next(i for i in plan['items'] if i['name'] == 'Roast potatoes')
    calm['ui']['openItems'] = {potatoes['id']: True}
    plan['progress'] = {potatoes['parts'][0]['steps'][0]['id']: {'state': 'notStarted'}}
    page = app(calm, at=ON_THE_DAY.replace(hour=11, minute=44, second=50)).open('#food')
    card = '.dish.open .issuelist'
    page.locator('.dish.open .prow.pabout').click()
    where = page.locator('.dish.open [data-field=whereToFind]')
    where.fill('In the shed')
    assert page.locator(card).count() == 0
    page.clock.run_for(91_000)
    assert page.locator(card).count() == 1, 'expected the potatoes to be late by now'
    assert where.input_value() == 'In the shed'
    assert page.evaluate("document.activeElement.dataset.field") == 'whereToFind'


def test_redrawing_gives_the_same_page_as_drawing_afresh(app, example):
    """Patched through a run of changes, each view ends up as if it had been drawn once."""
    page = app(json.dumps(example)).open('#food')
    for sel in ('[data-act=toggle]', '.prow:not(.pabout)', '[data-act=addstep]', '.prow:has(.k-oven)', '[data-act=addreminder]', '[data-act=move][data-kind=step]:not([aria-disabled])',
                '.prow.pabout', '[data-act=done]', '[data-act=addpart]', '[role=tab][aria-selected=false]', '[data-act=move][data-kind=item]:not([aria-disabled])',
                '[data-act=addjob]', '[data-act=openall]'):
        page.locator(f'#foodBody {sel}').first.click()
        page.clock.run_for(50)
    patched = page.locator('#foodBody').evaluate("(el) => el.innerHTML")
    page.evaluate("document.activeElement.blur(); document.querySelector('#foodBody').innerHTML = ''")
    page.evaluate(BACK_TO_TAB)
    fresh = page.locator('#foodBody').evaluate("(el) => el.innerHTML")
    assert patched == fresh
