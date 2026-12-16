"""Ticks on the day, as taps: what the model tests can't see."""
import json

import pytest

from .conftest import ON_THE_DAY, ROOT, plan_of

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
    assert 'undoAll' not in plan_of(json.loads(a.saved(page)))


def reload(page):
    page.reload()
    page.wait_for_function("document.querySelector('#clockTime').textContent !== '--:--'")


def test_confirming_everything_can_be_undone_until_the_next_tick_and_after_a_reload(day):
    a, page = day
    before = progress(a, page)
    page.locator('[data-act=confirmall]').click()
    page.clock.run_for(60_000)
    reload(page)
    assert 'All ticked.' in page.locator('#undoBar').inner_text()
    page.locator('#anytime [data-act=tick]').click()
    assert 'Ticked.' in page.locator('#undoBar').inner_text()
    page.locator(UNDO).click()
    assert 'All ticked.' in page.locator('#undoBar').inner_text(), 'a tick taken back ends nothing'
    page.locator(UNDO).click()
    assert progress(a, page) == before
    page.locator('[data-act=confirmall]').click()
    page.locator('#anytime [data-act=tick]').click()
    page.clock.run_for(9_000)
    assert page.locator(UNDO).count() == 0


def test_changing_the_plan_ends_the_undo_for_everything(day):
    a, page = day
    page.locator('[data-act=confirmall]').click()
    page.evaluate("location.hash = '#food'")
    page.locator('[data-field=servedAt]').first.fill('15:00')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert page.locator(UNDO).count() == 0


def test_still_going_is_one_tap_from_the_flag(day):
    a, page = day
    page.locator('#dayRows .drow:has-text("Trim and halve") .tick, #dayRows .drow:has-text("Sprouts") .tick').first.click()
    page.clock.run_for(40 * 60_000)
    still = page.locator('#dayRows .drow.unticked [data-to=started]')
    assert still.count() == 1 and still.inner_text() == 'Still going'
    still.click()
    assert page.locator('#dayRows .drow.unticked [data-to=started]').count() == 0
    assert 'running over' in page.locator('#nextUp').inner_text()


def test_a_serving_time_typed_by_hand_moves_its_jobs_once(app, calm):
    """A time field says it has changed for every time it passes: 14:30, 01:30, 15:30."""
    a = app(calm)
    page = a.open('#food')
    was = {j['name']: j['doneBy'] for j in plan_of(json.loads(a.saved(page)))['jobs']}
    box = page.locator('[data-field=servedAt]').first
    box.focus()
    for at in ('01:30', '00:30', '15:30'):
        box.evaluate("(el, at) => { el.value = at; el.dispatchEvent(new Event('change', { bubbles: true })); }", at)
        page.clock.run_for(50)
    now = {j['name']: j['doneBy'] for j in plan_of(json.loads(a.saved(page)))['jobs']}
    later = lambda at: at and f'{int(at[:2]) + 1:02}{at[2:]}'
    assert now == {name: later(at) for name, at in was.items()}


def test_on_the_day_a_serving_time_changed_by_hand_leaves_what_has_happened(app, calm):
    a = app(calm, at=ON_THE_DAY)
    page = a.open('#plan')
    rows = lambda: page.locator('#dayRows .drow.unticked').evaluate_all("(els) => els.map((e) => e.dataset.start + ' ' + e.querySelector('.dtitle').textContent)")
    page.locator('[data-act=zoom][data-v=all]').click()
    before = rows()
    assert len(before) > 8
    page.evaluate("location.hash = '#food'")
    page.locator('[data-field=servedAt]').first.fill('15:00')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    page.evaluate("location.hash = '#plan'")
    assert rows() == before
    assert a.errors == []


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


@pytest.fixture
def wrong(app, example):
    example = json.loads(json.dumps(example))
    example['currentPlanId'] = 'wrong'
    a = app(example)
    return a, a.open('#plan')


def times(a, page):
    return [c['servedAt'] for c in plan_of(json.loads(a.saved(page)))['courses']]


def test_a_fix_can_be_undone_even_after_a_reload(wrong):
    a, page = wrong
    before = json.loads(a.saved(page))
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    assert times(a, page) == ['14:50', '16:50']
    assert 'Plan changed.' in page.locator('#undoBar').inner_text()
    page.clock.run_for(60_000)
    page.reload()
    page.wait_for_function("document.querySelector('#clockTime').textContent !== '--:--'")
    page.locator(UNDO).click()
    assert plan_of(json.loads(a.saved(page))) == plan_of(before)
    assert page.locator(UNDO).count() == 0
    assert page.locator('[data-act=fixme]').count() == 1


def test_the_next_change_ends_the_offer_to_undo_a_fix(wrong):
    a, page = wrong
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    page.locator('#mealPick input').fill('Goose')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert page.locator(UNDO).count() == 0
    assert 'undo' not in plan_of(json.loads(a.saved(page)))


def test_a_tick_does_not_end_the_undo_of_a_fix(wrong):
    a, page = wrong
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    page.locator('#dayRows .tick.t-notStarted').first.click()
    page.clock.run_for(9_000)
    assert 'Plan changed.' in page.locator('#undoBar').inner_text()
    ticked = [x for x in plan_of(json.loads(a.saved(page)))['rehearsalProgress'].values() if not x.get('assumed')]
    page.locator(UNDO).click()
    assert times(a, page) == ['14:30', '16:30']
    kept = plan_of(json.loads(a.saved(page)))['rehearsalProgress'].values()
    assert all(x in kept for x in ticked)


def test_looking_at_another_plan_does_not_end_the_undo_of_a_fix(wrong):
    a, page = wrong
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    page.evaluate("location.hash = '#food'")
    page.locator('[data-plan-pick]').select_option('calm')
    assert page.locator(UNDO).count() == 0
    page.locator('[data-plan-pick]').select_option('wrong')
    assert 'Plan changed.' in page.locator('#undoBar').inner_text()


def test_undoing_a_tick_made_after_a_fix_leaves_the_fix_undoable(wrong):
    a, page = wrong
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    page.locator('#dayRows .tick.t-notStarted').first.click()
    assert 'Ticked.' in page.locator('#undoBar').inner_text()
    page.locator(UNDO).click()
    assert 'Plan changed.' in page.locator('#undoBar').inner_text()
    page.locator(UNDO).click()
    assert times(a, page) == ['14:30', '16:30']


def test_a_proposal_survives_a_redraw_and_not_now_puts_it_away(wrong):
    a, page = wrong
    page.locator('[data-act=fixme]').click()
    page.clock.run_for(31_000)
    assert page.locator('[data-act=fixdo]').count() == 1
    page.locator('[data-act=fixno]').click()
    assert page.locator('[data-act=fixdo]').count() == 0
    assert times(a, page) == ['14:30', '16:30']
    assert a.errors == []


def test_each_tap_works_the_plan_out_once(app, calm, base):
    a = app(calm, at=ON_THE_DAY)
    source = (ROOT / 'js/model/compute.js').read_text()
    name = 'export function compute(doc, plan, clock, { budget = BUDGET } = {}) {'
    assert name in source
    a.context.route('**/js/model/compute.js', lambda r: r.fulfill(
        body=source.replace(name, name + ' globalThis.worked = (globalThis.worked || 0) + 1;'), content_type='text/javascript'))
    page = a.open('#cook')
    for what in ('#dayRows .tick.t-notStarted', '#dayRows .tick.t-started', '[data-to=notStarted]', '[data-act=confirmall]', UNDO):
        page.evaluate('globalThis.worked = 0')
        page.locator(what).first.click()
        assert page.evaluate('globalThis.worked') == 1, what


def test_a_tick_is_made_at_the_time_it_is_not_when_the_page_was_drawn(app, calm):
    a = app(calm, at=ON_THE_DAY)
    page = a.open('#cook')
    page.clock.pause_at(ON_THE_DAY.replace(second=50))
    page.locator('#anytime [data-act=tick]').click()
    page.clock.pause_at(ON_THE_DAY.replace(minute=21, second=5))
    page.locator('#anytime [data-act=tick]').click()
    job = next(j['id'] for j in plan_of(calm)['jobs'] if not j['doneBy'])
    assert progress(a, page)[job] == {'state': 'done', 'startedAt': 800, 'doneAt': 801}


def test_clearing_a_serving_time_shows_the_old_one_again(app, calm):
    a = app(calm)
    page = a.open('#food')
    box = page.locator('[data-field=servedAt]').first
    box.fill('')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert box.input_value() == '14:30'
    assert plan_of(json.loads(a.saved(page)))['courses'][0]['servedAt'] == '14:30'
