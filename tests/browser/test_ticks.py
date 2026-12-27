"""Ticks on the day, as taps: what the model tests can't see."""
import json

import pytest

from .conftest import ON_THE_DAY, ROOT, plan_of

UNDO = '#undoBar [data-act=undo]'
OPEN = '.drow.s-unconfirmed'


def answer(page, words, tick=f'#dayRows {OPEN} .tick'):
    page.locator(tick).first.click()
    page.locator('.modal .answers button', has_text=words).click()


def progress(a, page):
    return plan_of(json.loads(a.saved(page)))['progress']


@pytest.fixture
def day(app, calm):
    a = app(calm, at=ON_THE_DAY)
    return a, a.open('#plan')


def test_a_tick_can_be_taken_back_in_one_tap(day):
    a, page = day
    before = progress(a, page)
    page.locator(f'#dayRows {OPEN} .tick').first.click()
    assert progress(a, page) == before, 'a tap on a dotted tick only asks'
    page.locator('.modal .answers .btn.primary').click()
    assert page.locator('.modal').is_hidden()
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
    assert page.locator(OPEN).count() > 8
    page.locator('[data-act=confirmall]').click()
    assert page.locator(OPEN).count() == 0
    assert page.locator('[data-act=confirmall]').count() == 0
    page.locator(UNDO).click()
    assert page.locator(OPEN).count() > 8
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
    assert 'Everything up to 13:20 went to plan' in page.locator('#undoBar').inner_text()
    page.locator('#nextUp .anyjob [data-act=tick]').click()
    assert 'Ticked: ' in page.locator('#undoBar').inner_text()
    page.locator(UNDO).click()
    assert 'Everything up to 13:20 went to plan' in page.locator('#undoBar').inner_text(), 'a tick taken back ends nothing'
    page.locator(UNDO).click()
    assert progress(a, page) == before
    page.locator('[data-act=confirmall]').click()
    page.locator('#nextUp .anyjob [data-act=tick]').click()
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


def test_still_going_is_an_answer_and_makes_it_late(day):
    a, page = day
    page.locator('#dayRows .drow:has-text("Trim and halve") .tick').first.click()
    page.clock.run_for(40 * 60_000)
    answer(page, 'Still going', '#dayRows .drow.s-unconfirmed:has-text("Trim and halve") .tick')
    row = page.locator('#dayRows .drow:has-text("Trim and halve")')
    assert 's-late' in row.get_attribute('class') and 'should be finished by' in row.inner_text()
    assert 'should be finished by' in page.locator('#nextUp .lateband').inner_text()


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
    rows = lambda: page.locator(f'#dayRows {OPEN}').evaluate_all("(els) => els.map((e) => e.dataset.start + ' ' + e.querySelector('.dtitle').textContent)")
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


def test_not_started_is_an_answer_and_can_be_undone(day):
    a, page = day
    answer(page, 'Not started', '.drow.s-unconfirmed:has-text("Parboil") .tick')
    late = page.locator('#nextUp .lateband', has_text='Roast potatoes')
    assert late.count() == 1
    assert 'should have started' in late.inner_text()
    page.locator(UNDO).click()
    assert late.count() == 0


def test_the_next_line_takes_not_started_in_one_tap(day):
    a, page = day
    line = page.locator('#nextUp .nextline')
    assert 'Turkey: roast' in line.inner_text() and 'If it hasn’t started' in line.inner_text()
    line.locator('[data-to=notStarted]').click()
    assert 'Turkey: roast' in page.locator('#nextUp .lateband').inner_text()


def test_nothing_covers_a_tick_while_undo_shows(app, calm):
    """Undo takes the foot of the page: the list ends above it, and nothing is over a tick."""
    for size in ((1366, 1024), (1024, 1366), (390, 844)):
        a = app(calm, at=ON_THE_DAY, size=size)
        page = a.open('#plan')
        page.locator('#nextUp .anyjob [data-act=tick]').click()
        assert page.locator(UNDO).count() == 1
        bar = page.locator('#undoBar').bounding_box()
        assert round(bar['x']) == 0 and round(bar['width']) == size[0] and round(bar['y'] + bar['height']) == size[1], bar
        page.evaluate("scrollBy(0, [...document.querySelectorAll('#dayRows .drow')].at(-1).getBoundingClientRect().bottom - document.querySelector('#undoBar').getBoundingClientRect().top + 1)")
        page.wait_for_timeout(100)
        seen, covered = page.evaluate("""() => {
            const top = document.querySelector('.daytop'), from = getComputedStyle(top).position === 'sticky' ? top.getBoundingClientRect().bottom : 0;
            const ticks = [...document.querySelectorAll('#dayRows .tick')].map((e) => [e, e.getBoundingClientRect()]).filter(([, b]) => b.top > from && b.top < innerHeight);
            const over = ticks.filter(([e, b]) => [[b.left + 1, b.top + 1], [b.right - 1, b.top + 1], [b.left + 1, b.bottom - 1], [b.right - 1, b.bottom - 1], [b.left + b.width / 2, b.top + b.height / 2]]
                .some(([x, y]) => { const at = document.elementFromPoint(x, y); return !at || at.closest('.undobar, .keybox') || (x === b.left + b.width / 2 && !e.contains(at)); }));
            return [ticks.length, over.map(([e]) => e.ariaLabel)];
        }""")
        assert seen >= 3 and covered == [], size
        page.evaluate('scrollTo(0, document.documentElement.scrollHeight)')
        page.wait_for_timeout(100)
        last = page.locator('#dayRows .drow').last.bounding_box()
        assert last['y'] + last['height'] <= bar['y'], 'the whole list can be scrolled clear of it'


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
    job = page.locator('#nextUp .anyjob [data-act=tick]')
    job.click()
    job.click()
    assert '✓' in job.inner_text()


def test_undo_goes_when_the_plan_changes_some_other_way(day):
    """Or it would take the other change back with it."""
    a, page = day
    answer(page, 'Yes')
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
    assert 'Placido’s fix is in. Main at 14:50' in page.locator('#undoBar').inner_text()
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
    assert 'Placido’s fix is in. Main at 14:50' in page.locator('#undoBar').inner_text()
    made = lambda: [{k: v for k, v in x.items() if k != 'due'} for x in plan_of(json.loads(a.saved(page)))['rehearsalProgress'].values() if not x.get('assumed')]
    ticked = made()
    page.locator(UNDO).click()
    assert times(a, page) == ['14:30', '16:30']
    assert all(x in made() for x in ticked)


def test_looking_at_another_plan_does_not_end_the_undo_of_a_fix(wrong):
    a, page = wrong
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    page.evaluate("location.hash = '#food'")
    page.locator('[data-plan-pick]').select_option('calm')
    assert page.locator(UNDO).count() == 0
    page.locator('[data-plan-pick]').select_option('wrong')
    assert 'Placido’s fix is in. Main at 14:50' in page.locator('#undoBar').inner_text()


def test_undoing_a_tick_made_after_a_fix_leaves_the_fix_undoable(wrong):
    a, page = wrong
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    page.locator('#dayRows .tick.t-notStarted').first.click()
    assert 'Ticked: ' in page.locator('#undoBar').inner_text()
    page.locator(UNDO).click()
    assert 'Placido’s fix is in. Main at 14:50' in page.locator('#undoBar').inner_text()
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
    page = a.open('#plan')
    for what in ('#dayRows .tick.t-notStarted', '#nextUp [data-to=notStarted]', '.answers .btn.primary', '[data-act=confirmall]', UNDO):
        if 'answers' in what:
            page.locator(f'#dayRows {OPEN} .tick').first.click()
        page.evaluate('globalThis.worked = 0')
        page.locator(what).first.click()
        assert page.evaluate('globalThis.worked') == 1, what


def test_a_tick_is_made_at_the_time_it_is_not_when_the_page_was_drawn(app, calm):
    a = app(calm, at=ON_THE_DAY)
    page = a.open('#plan')
    page.clock.pause_at(ON_THE_DAY.replace(second=50))
    page.locator('#nextUp .anyjob [data-act=tick]').click()
    page.clock.pause_at(ON_THE_DAY.replace(minute=21, second=5))
    page.locator('#nextUp .anyjob [data-act=tick]').click()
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
