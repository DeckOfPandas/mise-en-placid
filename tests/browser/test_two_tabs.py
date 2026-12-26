"""The app open twice in one browser: neither tab writes over what the other saved."""
import json

from .conftest import ON_THE_DAY, plan_of

COUNT_WRITES = """() => {
  window.writes = 0;
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { window.writes++; return set.call(this, k, v); };
}
"""
NAME = '[data-edit=plan][data-field=name]'
COOKS = '[data-field=cooks]'
DEAF = "addEventListener('storage', (e) => e.stopImmediatePropagation(), true)"


def commit(page, sel, value):
    page.locator(sel).fill(value)
    page.locator(sel).press('Enter')
    page.clock.run_for(50)


def test_an_untouched_tab_writes_nothing(app, calm):
    a = app(calm)
    page = a.open('#food')
    page.reload()
    saved = a.saved(page)
    page.evaluate(COUNT_WRITES)
    page.clock.run_for(95_000)
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    assert page.evaluate('window.writes') == 0
    assert a.saved(page) == saved


def test_edits_in_two_tabs_both_last(app, calm):
    a = app(calm)
    one, two = a.open('#food'), a.open('#food')
    commit(two, NAME, 'Named in tab two')
    one.wait_for_function("(s) => document.querySelector(s).value === 'Named in tab two'", arg=NAME)
    commit(one, COOKS, '5')
    one.clock.run_for(31_000)
    two.clock.run_for(31_000)
    plan = plan_of(json.loads(a.saved(one)))
    assert (plan['name'], plan['cooks']) == ('Named in tab two', 5)
    assert a.errors == []


def test_a_tab_that_heard_nothing_still_adds_to_the_newer_save(app, calm):
    """A tab the browser put to sleep gets no storage event; its first change must not undo the other's."""
    a = app(calm)
    asleep, awake = a.open('#food', before=DEAF), a.open('#food')
    commit(awake, NAME, 'Named while it slept')
    assert asleep.locator(NAME).input_value() != 'Named while it slept', 'expected the sleeping tab not to have heard'
    commit(asleep, COOKS, '5')
    plan = plan_of(json.loads(a.saved(awake)))
    assert (plan['name'], plan['cooks']) == ('Named while it slept', 5)


def test_a_change_in_the_other_tab_leaves_the_field_being_typed_in(app, calm):
    a = app(calm)
    one, two = a.open('#food'), a.open('#food')
    item = one.locator('.dish.open [data-edit=item][data-field=name]')
    item.focus()
    item.press('End')
    one.keyboard.type(' typed')
    typed = item.input_value()
    commit(two, COOKS, '5')
    one.wait_for_function("(s) => document.querySelector(s).value === '5'", arg=COOKS)
    assert item.input_value() == typed
    item.press('Enter')
    one.clock.run_for(50)
    plan = plan_of(json.loads(a.saved(one)))
    assert plan['cooks'] == 5 and typed in [i['name'] for i in plan['items']]


def test_two_tabs_can_show_different_plans(app, calm):
    a = app(calm)
    one, two = a.open('#food'), a.open('#food')
    pick = '[data-plan-pick]'
    two.locator(pick).select_option('mid')
    for page in (two, one, two):
        page.clock.run_for(31_000)
    assert (one.locator(pick).input_value(), two.locator(pick).input_value()) == ('calm', 'mid')


def test_a_stop_tapped_in_one_tab_shows_in_the_other_and_so_does_its_undo(app, calm):
    a = app(calm, at=ON_THE_DAY)
    one, two = a.open('#cook'), a.open('#plan')
    stops = one.locator('.cklist:not(.toconfirm) .ckrow .stops:not(.two):has(.stop[data-to=notStarted][aria-pressed=true])').first
    id = stops.locator('.stop').first.get_attribute('data-id')
    chosen = f'(id) => document.querySelector(`#dayRows .stop[data-id="${{id}}"][aria-pressed=true]`)?.dataset.to'
    assert two.evaluate(chosen, id) == 'notStarted'
    one.locator(f'.ckrow[data-id="{id}"] .stop[data-to=started]').click()
    two.wait_for_function(chosen + " === 'started'", arg=id)
    assert plan_of(json.loads(a.saved(two)))['progress'][id]['state'] == 'started'
    # The time is set from the line in the first tab, and the second shows the plan worked out from it.
    one.locator('#cookLast [data-act=whenback][data-d="5"]').click()
    one.clock.run_for(50)
    assert plan_of(json.loads(a.saved(two)))['progress'][id]['startedAt'] == 13 * 60 + 15
    one.locator('#cookLast [data-act=undo]').click()
    two.wait_for_function(chosen + " === 'notStarted'", arg=id)
    assert id not in plan_of(json.loads(a.saved(one)))['progress']
    assert a.errors == []
