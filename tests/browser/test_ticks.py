"""The three stops on the day, as taps: what the model tests can't see."""
import json

import pytest

from .conftest import KEY, ON_THE_DAY, count_compute, plan_of

UNDO = '#undoBar [data-act=undo]'
OPEN = '.drow.s-unconfirmed'
# The stop a job is at, and the next one along for a job that's still to do.
AT = '.stop[aria-pressed=true]'
GO = '.stop[aria-pressed=true][data-to=notStarted] + .stop'
ANY_TIME = '#nextUp .anyjob .stop'


def progress(a, page):
    return plan_of(json.loads(a.saved(page)))['progress']


@pytest.fixture
def day(app, calm):
    a = app(calm, at=ON_THE_DAY)
    return a, a.open('#plan')


def test_a_tap_on_a_dotted_stop_confirms_it_with_no_box_and_one_tap_takes_it_back(day):
    a, page = day
    before = progress(a, page)
    stop = page.locator(f'#dayRows {OPEN} {AT}').first
    assert stop.locator('.mark.imp').count() == 1 and 'not confirmed' in stop.get_attribute('aria-label')
    stop.click()
    assert page.locator('.modal').is_hidden(), 'no tap on a stop opens a box'
    assert progress(a, page) != before
    page.locator(UNDO).click()
    assert progress(a, page) == before
    assert page.locator(UNDO).count() == 0
    assert a.errors == []


def test_the_offer_to_undo_goes_after_a_few_seconds_and_moves_nothing(day):
    a, page = day
    first = page.locator(f'#dayRows {GO}').first
    stop = page.locator(f'#dayRows .stop[data-id="{first.get_attribute("data-id")}"][data-to={first.get_attribute("data-to")}]')
    stop.scroll_into_view_if_needed()
    where = stop.bounding_box()
    stop.click()
    assert page.locator(UNDO).count() == 1
    assert page.locator('#undoBar').evaluate("(el) => getComputedStyle(el).position") == 'fixed'
    assert stop.bounding_box() == where and stop.get_attribute('aria-pressed') == 'true', 'the stop is where it was, and chosen'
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
    page.locator(f'{ANY_TIME}[data-to=started]').click()
    assert 'Started 13:21. Did it start earlier?' in page.locator('#undoBar').inner_text()
    page.locator(UNDO).click()
    assert 'Everything up to 13:20 went to plan' in page.locator('#undoBar').inner_text(), 'a tap taken back ends nothing'
    page.locator(UNDO).click()
    assert progress(a, page) == before
    page.locator('[data-act=confirmall]').click()
    page.locator(f'{ANY_TIME}[data-to=started]').click()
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


def test_going_on_a_job_assumed_finished_says_it_is_still_going_and_makes_it_late(day):
    a, page = day
    row = page.locator('#dayRows .drow:has-text("Trim and halve")')
    row.locator('.stop[data-to=started]').click()
    page.clock.run_for(40 * 60_000)
    assert 's-unconfirmed' in row.get_attribute('class') and row.locator(f'{AT}[data-to=done] .mark.imp').count() == 1, 'by now it is assumed finished'
    row.locator('.stop[data-to=started]').click()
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


def test_to_do_on_a_job_assumed_finished_says_it_has_not_started_and_can_be_undone(day):
    a, page = day
    page.locator('.drow.s-unconfirmed:has-text("Parboil") .stop[data-to=notStarted]').click()
    late = page.locator('#nextUp .lateband', has_text='Roast potatoes')
    assert late.count() == 1
    assert 'should have started' in late.inner_text()
    page.locator(UNDO).click()
    assert late.count() == 0


def test_the_next_line_takes_to_do_in_one_tap(day):
    a, page = day
    line = page.locator('#nextUp .nextline')
    assert 'Turkey: roast' in line.inner_text() and 'If this hasn’t started' in line.inner_text()
    line.locator('[data-to=notStarted]').click()
    assert 'Turkey: roast' in page.locator('#nextUp .lateband').inner_text()


def test_nothing_covers_a_stop_while_the_when_line_shows(app, calm):
    """The line takes the foot of the page, however tall it is: the list ends above it, and nothing is over a stop."""
    for size in ((1366, 1024), (1024, 1366), (390, 844)):
        a = app(calm, at=ON_THE_DAY, size=size)
        page = a.open('#plan')
        page.locator(f'{ANY_TIME}[data-to=started]').click()
        assert page.locator(UNDO).count() == 1 and page.locator('#undoBar [data-act=whenback]').count() == 2
        bar = page.locator('#undoBar').bounding_box()
        assert round(bar['x']) == 0 and round(bar['width']) == size[0] and round(bar['y'] + bar['height']) == size[1], bar
        page.evaluate("scrollBy(0, [...document.querySelectorAll('#dayRows .drow')].at(-1).getBoundingClientRect().bottom - document.querySelector('#undoBar').getBoundingClientRect().top + 1)")
        page.wait_for_timeout(100)
        seen, covered = page.evaluate("""() => {
            const top = document.querySelector('.daytop'), from = getComputedStyle(top).position === 'sticky' ? top.getBoundingClientRect().bottom : 0;
            const stops = [...document.querySelectorAll('#dayRows .stop')].map((e) => [e, e.getBoundingClientRect()]).filter(([, b]) => b.top > from && b.top < innerHeight);
            const over = stops.filter(([e, b]) => [[b.left + 1, b.top + 1], [b.right - 1, b.top + 1], [b.left + 1, b.bottom - 1], [b.right - 1, b.bottom - 1], [b.left + b.width / 2, b.top + b.height / 2]]
                .some(([x, y]) => { const at = document.elementFromPoint(x, y); return !at || at.closest('.undobar, .keybox') || (x === b.left + b.width / 2 && !e.contains(at)); }));
            return [stops.length, over.map(([e]) => e.ariaLabel)];
        }""")
        assert seen >= 6 and covered == [], size
        page.evaluate('scrollTo(0, document.documentElement.scrollHeight)')
        page.wait_for_timeout(100)
        last = page.locator('#dayRows .drow').last.bounding_box()
        assert last['y'] + last['height'] <= bar['y'], 'the whole list can be scrolled clear of it'


def test_a_next_line_for_a_step_coming_out_shows_it_going_and_finished_takes_one_tap(day):
    """Out of the oven, baste and turn have no row of their own."""
    a, page = day
    out = page.locator('#nextUp .a', has_text='Take the turkey out of the')
    assert out.locator(AT).get_attribute('data-to') == 'started'
    out.locator('.stop[data-to=done]').click()
    assert out.count() == 0
    turkey = next(i for i in plan_of(json.loads(a.saved(page)))['items'] if i['name'] == 'Turkey')
    roast = next(s for s in turkey['parts'][0]['steps'] if s['kind'] == 'oven')
    assert progress(a, page)[roast['id']]['state'] == 'done'


def test_an_any_time_job_has_the_three_stops_and_any_of_them_takes_one_tap(day):
    a, page = day
    job = next(j['id'] for j in plan_of(json.loads(a.saved(page)))['jobs'] if not j['doneBy'])
    at = lambda: page.locator(f'#nextUp .anyjob {AT}').get_attribute('data-to')
    assert at() == 'notStarted' and page.locator(ANY_TIME).count() == 3
    page.locator(f'{ANY_TIME}[data-to=done]').click()
    assert at() == 'done' and progress(a, page)[job] == {'state': 'done', 'startedAt': 800, 'doneAt': 800}, 'finished now, with no length'
    page.locator(f'{ANY_TIME}[data-to=started]').click()
    assert at() == 'started' and progress(a, page)[job] == {'state': 'started', 'startedAt': 800, 'doneAt': None}, 'under way again, with its real start'
    page.locator(f'{ANY_TIME}[data-to=notStarted]').click()
    assert at() == 'notStarted'


def test_undo_goes_when_the_plan_changes_some_other_way(day):
    """Or it would take the other change back with it."""
    a, page = day
    page.locator(f'#dayRows {OPEN} {AT}').first.click()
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
    page.locator(f'#dayRows {GO}').first.click()
    page.clock.run_for(9_000)
    assert 'Placido’s fix is in. Main at 14:50' in page.locator('#undoBar').inner_text()
    # What a move writes on a tick to hold it, `due` and a rest's `until`, is not what was ticked.
    made = lambda: [{k: v for k, v in x.items() if k not in ('due', 'until')} for x in plan_of(json.loads(a.saved(page)))['rehearsalProgress'].values() if not x.get('assumed')]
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
    page.locator(f'#dayRows {GO}').first.click()
    assert 'Did it start earlier?' in page.locator('#undoBar').inner_text()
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
    count_compute(a.context)
    page = a.open('#plan')
    for what in (f'#dayRows {GO}', '#undoBar [data-act=whenback]', '#nextUp [data-to=notStarted]', f'#dayRows {OPEN} {AT}', '[data-act=confirmall]', UNDO):
        page.evaluate('globalThis.worked = 0')
        page.locator(what).first.click()
        assert page.evaluate('globalThis.worked') == 1, what


def test_a_tap_on_a_stop_is_made_at_the_time_it_is_not_when_the_page_was_drawn(app, calm):
    a = app(calm, at=ON_THE_DAY)
    page = a.open('#plan')
    page.clock.pause_at(ON_THE_DAY.replace(second=50))
    page.locator(f'{ANY_TIME}[data-to=started]').click()
    page.clock.pause_at(ON_THE_DAY.replace(minute=21, second=5))
    page.locator(f'{ANY_TIME}[data-to=done]').click()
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


def rest_of(a, page):
    """The turkey's "Rest under foil" as the saved plan has it now: its start and its end, as minutes of the day."""
    return page.evaluate("""async ([base, key]) => {
        const { load } = await import(base + 'js/model/store.js'), { compute } = await import(base + 'js/model/compute.js');
        const doc = load(localStorage.getItem(key)), plan = doc.plans.find((p) => p.id === doc.currentPlanId), d = new Date();
        const rest = compute(doc, plan, { today: plan.date, minutes: d.getHours() * 60 + d.getMinutes() }).blocks.find((b) => b.step.label === 'Rest under foil');
        return [rest.start, rest.end];
    }""", [a.base, KEY])


@pytest.mark.parametrize('ticked', [False, True], ids=['assumed', 'going'])
def test_a_serving_time_changed_and_put_back_in_one_visit_puts_a_rest_brought_forward_back(app, calm, ticked):
    """The turkey out at 12:45, said then: its rest runs 12:45 to 14:10. Only assumed started, or ticked "Going"."""
    roast = next(s for i in plan_of(calm)['items'] if i['name'] == 'Turkey' for p in i['parts'] for s in p['steps'] if s['kind'] == 'oven')
    plan_of(calm)['progress'] = {roast['id']: {'state': 'done', 'startedAt': 625, 'doneAt': 765}}
    a = app(calm, at=ON_THE_DAY)
    page = a.open('#plan')
    page.locator('[data-act=zoom][data-v=all]').click()
    row = page.locator('#dayRows .drow:has-text("Rest under foil")')
    assert [row.get_attribute('data-start'), row.get_attribute('data-end')] == ['765', '850']
    if ticked:
        row.locator('.stop[data-to=started]').click()
        assert row.locator(f'{AT}[data-to=started] .mark.imp').count() == 0, 'it is said to be going'
    assert rest_of(a, page) == [765, 850]
    page.evaluate("location.hash = '#food'")
    box = page.locator('[data-field=servedAt]').first
    box.focus()

    def to(at):
        box.evaluate("(el, at) => { el.value = at; el.dispatchEvent(new Event('change', { bubbles: true })); }", at)
        page.clock.run_for(50)
        return rest_of(a, page)

    def leave():
        # Another control takes the focus. Tab would not do: in Chromium it moves among the box's own hours and minutes.
        page.locator('[data-edit=course][data-field=name]').first.focus()
        assert box.evaluate('(el) => document.activeElement !== el'), 'the box still has the focus'
    # Without leaving the box: each time is worked out from the plan as it was at the first change.
    assert to('14:10') == [765, 830], 'the meal 20 minutes sooner brings the end of the rest in'
    assert to('14:30') == [765, 850], 'and put back in the same visit, the rest ends when it did'
    assert to('14:10') == [765, 830]
    # Once the box has been left, 14:30 is a new change: the rest does not grow again.
    leave()
    box.focus()
    assert to('14:30') == [765, 830]
    leave()
    page.clock.run_for(50)
    assert plan_of(json.loads(a.saved(page)))['courses'][0]['servedAt'] == '14:30'
    page.evaluate("location.hash = '#plan'")
    row = page.locator('#dayRows .drow:has-text("Rest under foil")')
    assert [row.get_attribute('data-start'), row.get_attribute('data-end')] == ['765', '830']
    assert a.errors == []


def test_in_a_rehearsal_a_rest_brought_forward_goes_by_the_roasts_finish_once_the_meal_has_moved(app, calm):
    """The turkey out at 12:45, said then, and its rest going. The main moved to 15:10, then the roast put back."""
    steps = [s for i in plan_of(calm)['items'] if i['name'] == 'Turkey' for p in i['parts'] for s in p['steps']]
    roast, rest = (next(s['id'] for s in steps if s['kind'] == kind) for kind in ('oven', 'rest'))
    plan_of(calm).update(rehearsalTime=770, rehearsalProgress={roast: {'state': 'done', 'startedAt': 625, 'doneAt': 765}})
    a = app(calm)
    page = a.open('#food')
    box = page.locator('[data-field=servedAt]').first
    box.focus()
    box.evaluate("(el) => { el.value = '15:10'; el.dispatchEvent(new Event('change', { bubbles: true })); }")
    page.clock.run_for(50)
    page.locator('[data-edit=course][data-field=name]').first.focus()
    page.clock.run_for(50)
    assert rest_of(a, page) == [765, 850], 'the move leaves the rest as it was'

    def cook(minutes):
        """Cook mode at that time of the rehearsal, with the plan as saved, and every group of rows open."""
        doc = json.loads(a.saved(page))
        plan_of(doc)['rehearsalTime'] = minutes
        b = app(doc)
        p = b.open('#cook')
        fold = p.locator('#cookRows [data-act=fold][aria-expanded=false]')
        if fold.count():
            fold.first.click()
            p.clock.run_for(100)
        return b, p

    def tap(to):
        page.locator(f'#cookRows button.stop[data-id="{roast}"][data-to="{to}"]').first.click()
        page.clock.run_for(200)

    def row(id):
        return page.locator(f'#cookRows li.ckrow[data-id="{id}"]').first.evaluate(
            "(r) => [r.querySelector('time').textContent, r.classList.contains('s-done'), r.querySelector('.stop[aria-pressed=true]').dataset.to]")
    a, page = cook(775)
    assert row(rest) == ['12:45', False, 'started']
    tap('started')
    assert row(roast)[2] == 'started'
    assert row(rest) == ['14:05', False, 'notStarted'], 'to do, after the roast'
    assert rest_of(a, page) == [845, 890]
    a, page = cook(815)
    tap('done')
    assert row(roast)[1:] == [True, 'done']
    assert 'Finished 13:35' in page.locator(f'#cookRows li.ckrow[data-id="{roast}"]').first.inner_text()
    assert row(rest) == ['14:05', False, 'notStarted'], 'not over before the turkey came out'
    assert rest_of(a, page) == [845, 890]
    assert a.errors == []


# ---------- saying when ----------

def test_the_when_line_moves_a_start_earlier_and_each_tap_starts_its_eight_seconds_again(day):
    a, page = day
    job = next(j['id'] for j in plan_of(json.loads(a.saved(page)))['jobs'] if not j['doneBy'])
    before = progress(a, page)
    page.locator(f'{ANY_TIME}[data-to=started]').click()
    bar = page.locator('#undoBar')
    says = lambda: ' '.join(bar.locator('.whensays').inner_text().split())
    assert says() == 'Empty the dishwasher Started 13:20. Did it start earlier?'
    assert [b.inner_text() for b in bar.locator('button').all()] == ['5 mins earlier', '15 mins earlier', 'Undo'], 'a job for any time has no planned time to offer'
    page.clock.run_for(7_000)
    bar.locator('[data-act=whenback][data-d="5"]').click()
    assert says() == 'Empty the dishwasher Started 13:15. Did it start earlier?' and progress(a, page)[job]['startedAt'] == 795
    page.clock.run_for(7_000)
    bar.locator('[data-act=whenback][data-d="15"]').click()
    assert says() == 'Empty the dishwasher Started 13:00. Did it start earlier?' and progress(a, page)[job]['startedAt'] == 780
    page.clock.run_for(7_000)
    assert bar.locator('[data-act=whenback]').count() == 2, 'still there, seven seconds after the last tap'
    page.locator(UNDO).click()
    assert progress(a, page) == before, 'Undo puts back everything from before the tap on the stop'
    assert bar.locator('button').count() == 0


def test_the_when_line_offers_the_plans_time_when_it_is_earlier_and_goes_after_eight_seconds(day):
    a, page = day
    row = page.locator('#dayRows .drow:has-text("Trim and halve")')
    id = row.locator('.stop').first.get_attribute('data-id')
    page.clock.run_for(15 * 60_000)
    # At 13:35 it's assumed started at 13:30. Said to be still to do, then going: it started now.
    row.locator('.stop[data-to=notStarted]').click()
    row.locator('.stop[data-to=started]').click()
    bar = page.locator('#undoBar')
    assert [b.inner_text() for b in bar.locator('button').all()] == ['At 13:30, as planned', '5 mins earlier', '15 mins earlier', 'Undo']
    assert progress(a, page)[id]['startedAt'] == 815
    bar.locator('[data-act=whenat]').click()
    assert progress(a, page)[id]['startedAt'] == 810
    assert [b.inner_text() for b in bar.locator('button').all()] == ['5 mins earlier', '15 mins earlier', 'Undo'], 'at its planned time, that is no longer offered'
    page.clock.run_for(9_000)
    assert bar.locator('button').count() == 0 and progress(a, page)[id]['startedAt'] == 810


def test_the_stop_a_job_is_at_changes_nothing_and_shows_when(day):
    a, page = day
    page.locator(f'{ANY_TIME}[data-to=started]').click()
    page.clock.run_for(9_000)
    was = progress(a, page)
    assert page.locator('#undoBar button').count() == 0
    page.locator(f'{ANY_TIME}[data-to=started]').click()
    assert progress(a, page) == was and page.locator('#undoBar [data-act=whenback]').count() == 2
    page.clock.run_for(9_000)
    # Not started, for a job that's to do: nothing at all.
    row = page.locator(f'#dayRows .drow:has({AT}[data-to=notStarted])').first
    row.locator(AT).click()
    assert progress(a, page) == was and page.locator('#undoBar button').count() == 0


def test_stops_at_the_top_of_a_sheet_have_their_words_and_a_tap_closes_the_sheet(day):
    a, page = day
    row = page.locator('#dayRows .drow.k-hob:has-text("Parboil")')
    row.locator('.dmain').click()
    sheet = page.locator('#modalBox')
    stops = sheet.locator('.shead .stops.worded')
    assert stops.get_attribute('role') == 'group' and stops.get_attribute('aria-label') == 'Roast potatoes: parboil'
    assert [s.inner_text().replace('✓', '').strip() for s in stops.locator('.stop').all()] == ['Not started', 'Going', 'Finished']
    assert stops.locator(AT).get_attribute('aria-label') == 'Finished: not confirmed, assumed finished'
    stops.locator('.stop[data-to=done]').click()
    assert page.locator('#modal').is_hidden(), 'the sheet closes, so the row and the line under it show'
    assert row.locator(f'{AT}[data-to=done] .mark:not(.imp)').count() == 1
    assert 'Finished 13:05. Did it finish earlier?' in ' '.join(page.locator('#undoBar').inner_text().split())
    # Open again: the time someone gave is there, as the way to change it.
    page.clock.run_for(9_000)
    row.locator('.dmain').click()
    link = sheet.locator('.saidat .whenlink')
    assert link.inner_text() == '13:05' and sheet.locator('.saidat').inner_text() == 'Finished 13:05'
    link.click()
    assert page.locator('#modal').is_hidden() and page.locator('#undoBar [data-act=whenback]').count() == 2
    id = row.locator('.stop').first.get_attribute('data-id')
    page.locator('#undoBar [data-act=whenback][data-d="5"]').click()
    assert progress(a, page)[id]['doneAt'] == 780 and progress(a, page)[id]['startedAt'] <= 780, 'a finish moved before its start takes the start with it'
    page.locator(UNDO).click()
    assert progress(a, page)[id]['doneAt'] == 785, 'Undo puts back the time from before the link was tapped'


# The stops in the head of the sheet that's open. apart: each stop's mark and word are on one line and at least 4 px
# inside its own box, clear of the border the chosen one has, and no stop's box reaches out of the control. under: the
# control starts below Close. wide: how far its two edges are from the head's own.
APART = """() => { const head = document.querySelector('#modalBox .shead'), g = head.querySelector('.stops.worded'), box = g.getBoundingClientRect();
    const stops = [...g.querySelectorAll('.stop')].map((s) => { const r = document.createRange(); r.selectNodeContents(s.querySelector('span'));
        const word = r.getBoundingClientRect(), mark = s.querySelector('.mark').getBoundingClientRect(), own = s.getBoundingClientRect();
        return { left: mark.width ? mark.left : word.left, right: word.right, lines: r.getClientRects().length, box: [own.left, own.right] }; });
    const cs = getComputedStyle(head), room = head.getBoundingClientRect(), left = room.left + parseFloat(cs.paddingLeft), right = room.right - parseFloat(cs.paddingRight);
    return { says: stops.length, apart: stops.every((s) => s.lines === 1 && s.left >= s.box[0] + 4 && s.right <= s.box[1] - 4 && s.box[0] >= box.left - .5 && s.box[1] <= box.right + .5),
        under: box.top >= head.querySelector('[data-act=close]').getBoundingClientRect().bottom - 1, wide: [Math.round(box.left - left), Math.round(right - box.right)] }; }"""


@pytest.mark.parametrize('width', [320, 360, 390, 599, 600, 820, 1366])
def test_the_words_of_a_sheets_stops_never_touch_and_on_a_phone_the_stops_take_the_sheets_width(app, calm, width):
    page = app(calm, at=ON_THE_DAY, size=(width, 844)).open('#plan')
    page.evaluate('document.fonts.ready')
    for name in ('Parboil', 'Rest under foil'):
        page.locator(f'#dayRows .drow:has-text("{name}") .dmain').first.dispatch_event('click')
        stops = page.locator('#modalBox .shead .stops.worded')
        assert [s.inner_text().replace('✓', '').strip() for s in stops.locator('.stop').all()] == ['Not started', 'Going', 'Finished']
        got = page.evaluate(APART)
        assert got['says'] == 3 and got['apart'], (name, got)
        # Under 600 the stops are under the title and Close, as wide as the sheet has room.
        assert (got['wide'] == [0, 0]) is (width < 600) and (got['under'] or width >= 600), (name, got)
        page.keyboard.press('Escape')


def test_the_stops_are_buttons_in_a_group_named_for_the_job_and_the_keyboard_works_them(day):
    a, page = day
    row = page.locator('#dayRows .drow:has-text("Trim and halve")')
    stops = row.locator('.stops')
    assert stops.get_attribute('role') == 'group' and stops.get_attribute('aria-label') == 'Sprouts: trim and halve'
    assert [(s.get_attribute('aria-label'), s.get_attribute('aria-pressed')) for s in stops.locator('.stop').all()] == [('Not started', 'true'), ('Going', 'false'), ('Finished', 'false')]
    stops.locator('.stop[data-to=started]').focus()
    page.keyboard.press('Enter')
    assert [s.get_attribute('aria-pressed') for s in stops.locator('.stop').all()] == ['false', 'true', 'false']
    assert page.evaluate("document.activeElement.dataset.to") == 'started', 'the stop keeps the focus across the redraw'


def test_by_time_a_reminder_has_a_row_whose_tap_opens_its_steps_sheet_and_a_tick_on_it_holds(day):
    """Every reminder has a row of its own in "Order by time", with its mark where the dot is on its step's bar. A tap
    on the row opens its step's sheet; a tick on its stops is the reminder's own, and is kept through the half-minute
    redraw and a reload. "Order by oven" has no such row."""
    a, page = day
    rows = page.locator('#dayRows .drow.k-reminder')
    assert rows.count() == 7, 'one for each reminder of the day, whatever has happened to it'
    row = rows.filter(has_text='Baste and turn').first
    id, key = row.locator('.stop').first.get_attribute('data-id'), row.locator('.dmain').get_attribute('data-k')
    assert id.startswith('check:') and row.locator('.stop').count() == 2
    assert row.locator('.dt').inner_text() == '13:35'
    # It reads as the rows around it: the food, then the reminder and where its step is. Its stops keep its whole name.
    assert [row.locator('.dtitle').inner_text(), row.locator('.dsub').inner_text()] == ['Roast potatoes', 'Baste and turn · Single oven, upper shelf']
    assert row.locator('.stops').get_attribute('aria-label') == 'Roast potatoes: baste and turn'
    # Its mark is the dot, at the dot's place: its step's bar has both its dots still, and the first is right above or below.
    middle = "(e) => { const b = e.getBoundingClientRect(); return b.left + b.width / 2; }"
    step = page.locator(f'#dayRows .drow:not(.k-reminder) .dmain[data-k="{key}"]')
    assert row.locator('.dtrack .mk-ck').count() == 1 and row.locator('.dtrack .dbar').count() == 0 and step.locator('.dbar .mk-ck').count() == 2
    assert abs(row.locator('.mk-ck').evaluate(middle) - step.locator('.dbar .mk-ck').first.evaluate(middle)) <= 1
    look = "(e) => { const s = getComputedStyle(e); return [s.width, s.height, s.backgroundColor, s.borderTopWidth, s.borderTopColor, s.borderRadius]; }"
    assert row.locator('.mk-ck').evaluate(look) == step.locator('.dbar .mk-ck').first.evaluate(look), 'drawn as the dot is'
    # A tap on the row opens the sheet of the step it belongs to.
    row.locator('.dtitle').click()
    assert page.locator('#modal').is_visible() and 'Roast potatoes' in page.locator('#modalTitle').inner_text()
    assert page.locator('#modalBox .stops.worded').get_attribute('aria-label') == step.locator('xpath=..').locator('.stops').get_attribute('aria-label'), 'the step\'s own stops, not the reminder\'s'
    page.keyboard.press('Escape')
    assert page.locator('#modal').is_hidden()
    # A tick on the row is the reminder's, and nothing else's.
    before = progress(a, page)
    row.locator('.stop[data-to=done]').click()
    assert page.locator('.modal').is_hidden(), 'no tap on a stop opens a box'
    after = progress(a, page)
    assert after[id]['state'] == 'done' and {k: v for k, v in after.items() if k != id} == before
    assert 'Roast potatoes: baste and turn Finished' in ' '.join(page.locator('#undoBar').inner_text().split())
    # It holds: through the half-minute redraw, and a reload.
    for again in (lambda: page.clock.run_for(31_000), lambda: (page.reload(), page.wait_for_function("document.querySelector('#clockTime').textContent !== '--:--'"))):
        again()
        held = page.locator(f'#dayRows .drow.k-reminder:has(.stop[data-id="{id}"])')
        assert held.count() == 1 and held.locator(AT).get_attribute('data-to') == 'done' and held.locator(f'{AT} .mark.imp').count() == 0
        assert page.locator('#dayRows .drow.k-reminder').count() == 7
    assert progress(a, page)[id]['state'] == 'done'
    # By oven there is no row for a reminder: only the dots on the bars.
    page.locator('[data-act=order][data-v=oven]').click()
    assert page.locator('#dayRows .lanes').count() == 1 and page.locator('#dayRows .k-reminder').count() == 0
    assert page.locator(f'#dayRows [data-id="{id}"]').count() == 0 and page.locator('#dayRows .lbar .mk-ck').count() >= 2
    assert a.errors == []
