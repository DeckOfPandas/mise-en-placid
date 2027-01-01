"""Where the focus is once something is removed, on Food and on Kitchen: on the nearest thing left of its kind, or on
the "+ Add" button for that kind, and always on a button. A field would bring up the keyboard on an iPad."""
import pytest

from .conftest import plan_of
from .test_kitchen import four_setups

ACTIVE = """() => { const a = document.activeElement; return { tag: a.tagName, id: a.id, act: a.dataset.act, kind: a.dataset.kind, did: a.dataset.id,
    owner: a.dataset.owner, oven: a.dataset.oven, chosen: a.getAttribute('aria-selected') }; }"""
IDS = '(els) => els.map((e) => e.dataset.id)'


@pytest.fixture
def removed():
    """Remove what a button removes, through the box that asks first: what has the focus after it, as the values
    of these keys of ACTIVE."""
    def remove(page, button, *keys):
        button.click()
        page.locator('#modalBox [data-act=delyes]').click()
        page.clock.run_for(50)
        now = page.evaluate(ACTIVE)
        assert now['tag'] == 'BUTTON', f'the focus is on a button, neither lost nor in a field: {now}'
        return tuple(now[k] for k in keys or ('act', 'kind', 'did'))
    return remove


def test_on_food_the_focus_after_a_removal_is_on_the_nearest_thing_left_or_on_its_add_button(app, calm, removed):
    plan = plan_of(calm)
    potatoes, turkey = (next(i for i in plan['items'] if i['name'] == name) for name in ('Roast potatoes', 'Turkey'))
    part, steps = potatoes['parts'][0]['id'], [s['id'] for s in potatoes['parts'][0]['steps']]
    roast = next(s for s in turkey['parts'][0]['steps'] if s['reminders'])
    roast['reminders'].append({**roast['reminders'][0], 'id': 'again', 'label': 'Turn', 'afterMins': 30})
    by_hand = next(s for s in turkey['parts'][0]['steps'] if s['kind'] == 'handsOn')
    by_hand['reminders'] = [{'id': 'left', 'label': 'Wash hands', 'afterMins': 5, 'everyMins': None}]
    calm['ui']['openItems'] = {potatoes['id']: True, turkey['id']: True}
    a = app(calm)
    page = a.open('#food')
    row = lambda id: page.locator(f'.prow[data-kind=step][data-id="{id}"]')
    step, reminder = page.locator('.editor [data-act=del][data-kind=step]'), page.locator('.editor .rem [data-act=del]')

    # A step: the one that took its place, or the one before when it was the last, and "+ Add a step" after the only one.
    assert len(steps) == 4
    row(steps[1]).click()
    assert removed(page, step) == ('open', 'step', steps[2]), 'the step that took its place'
    assert page.locator('.editor').count() == 0
    row(steps[3]).click()
    assert removed(page, step) == ('open', 'step', steps[2]), 'the last step: the one before it'
    row(steps[0]).click()
    assert removed(page, step) == ('open', 'step', steps[2])
    row(steps[2]).click()
    assert removed(page, step, 'act', 'owner') == ('addstep', part), 'no step left'

    # A reminder: "+ Add a reminder" whichever went, so that no field has the focus.
    row(roast['id']).click()
    assert reminder.count() == 2
    assert removed(page, reminder.first, 'act', 'did') == ('addreminder', roast['id']), 'with a reminder after it'
    assert removed(page, reminder.first, 'act', 'did') == ('addreminder', roast['id']), 'the only one'
    assert reminder.count() == 0
    # A step by hand has no "+ Add a reminder": a reminder it was left with hands the focus to "Done".
    row(by_hand['id']).click()
    assert reminder.count() == 1 and page.locator('.editor [data-act=addreminder]').count() == 0
    assert removed(page, reminder, 'act') == ('done',)
    page.locator('.editor [data-act=done]').click()

    # A food: the button that opens the next one, or the one before.
    foods = page.locator('[data-act=toggle]').evaluate_all(IDS)
    card = lambda id: page.locator(f'.dish:has([data-act=toggle][data-id="{id}"]) .itemacts [data-act=del]')
    assert foods.index(potatoes['id']) == 1
    assert removed(page, card(foods[1]), 'act', 'did') == ('toggle', foods[2])
    page.locator(f'[data-act=toggle][data-id="{foods[-1]}"]').click()
    assert removed(page, card(foods[-1]), 'act', 'did') == ('toggle', foods[-2])

    # A course: the removal of the one in its place. One course has no removal, so "+ Add a new course" has it.
    page.locator('[data-act=addcourse]').click()
    courses = page.locator('[data-act=del][data-kind=course]').evaluate_all(IDS)
    course = lambda id: page.locator(f'[data-act=del][data-kind=course][data-id="{id}"]')
    assert len(courses) == 3
    assert removed(page, course(courses[1])) == ('del', 'course', courses[2])
    assert removed(page, course(courses[2]), 'act') == ('addcourse',)

    # A table job: the removal of the one in its place, or of the one before, then "+ Add a job".
    jobs = page.locator('[data-act=del][data-kind=job]').evaluate_all(IDS)
    job = lambda id: page.locator(f'[data-act=del][data-kind=job][data-id="{id}"]')
    assert len(jobs) == 5
    assert removed(page, job(jobs[0])) == ('del', 'job', jobs[1])
    assert removed(page, job(jobs[4])) == ('del', 'job', jobs[3])
    assert removed(page, job(jobs[1])) == ('del', 'job', jobs[2])
    assert removed(page, job(jobs[3])) == ('del', 'job', jobs[2])
    assert removed(page, job(jobs[2]), 'act') == ('addjob',)

    # A plan: the removal of the plan now shown, and "+ New plan" once that is the only one.
    plans = page.locator('[data-act=del][data-kind=plan]')
    assert removed(page, plans)[:2] == ('del', 'plan')
    assert removed(page, plans)[:2] == ('del', 'plan')
    assert removed(page, plans, 'act') == ('newplan',) and plans.count() == 0
    assert a.errors == []


def test_on_kitchen_the_focus_after_a_removal_is_on_the_nearest_thing_left_or_on_its_add_button(app, calm, removed):
    four_setups(calm)
    a = app(calm)
    page = a.open('#kitchen')
    for closed in page.locator('[data-act=oventoggle][aria-expanded=false]').evaluate_all(IDS):
        page.locator(f'[data-act=oventoggle][data-id="{closed}"]').click()
    kdel = lambda kind, id, more='': page.locator(f'[data-act=kdel][data-kind={kind}][data-id="{id}"]{more}')

    # A shelf, which has its oven's shelves alone to go to: the single oven's two, both ovens having an "up" and a "low".
    assert removed(page, kdel('shelf', 'up', '[data-oven=single]'), 'act', 'kind', 'did', 'oven') == ('kdel', 'shelf', 'low', 'single')
    assert removed(page, kdel('shelf', 'low', '[data-oven=single]'), 'act', 'oven') == ('addshelf', 'single')

    # A shelf setup: the tab before it is chosen and has the focus, or the one that took its place when it was the
    # first. With one setup left there are no tabs, and "+ Add a shelf setup" has it.
    tabs, setup = page.locator('[data-act=picksetup][data-oven=double]'), page.locator('[data-act=kdel][data-kind=setup][data-oven=double]')
    assert tabs.evaluate_all(IDS) == ['two', 'below', 'above', 'one']
    tabs.nth(2).click()
    assert removed(page, setup, 'id', 'chosen') == ('stab-double-below', 'true')
    tabs.nth(0).click()
    assert removed(page, setup, 'id', 'chosen') == ('stab-double-below', 'true')
    assert tabs.evaluate_all(IDS) == ['below', 'one']
    tabs.nth(1).click()
    assert removed(page, setup, 'act', 'oven') == ('asksetup', 'double') and tabs.count() == 0

    # A cooking zone and a piece of kit: the removal of the row that took its place, or of the one before.
    zones = page.locator('[data-act=kdel][data-kind=hob]').evaluate_all(IDS)
    assert len(zones) > 3
    assert removed(page, kdel('hob', zones[0])) == ('kdel', 'hob', zones[1])
    assert removed(page, kdel('hob', zones[-1])) == ('kdel', 'hob', zones[-2])
    for id in zones[1:-2]:
        removed(page, kdel('hob', id))
    assert removed(page, kdel('hob', zones[-2]), 'act') == ('addhob',)
    kit = page.locator('[data-act=kdel][data-kind=kit]').evaluate_all(IDS)
    assert len(kit) > 3 and page.locator(f'.kittbl tr.pan [data-act=kdel][data-id="{kit[-1]}"]').count() == 1
    assert removed(page, kdel('kit', kit[1])) == ('kdel', 'kit', kit[2])
    assert removed(page, kdel('kit', kit[-1])) == ('kdel', 'kit', kit[-2])
    # The last piece of all was a pan, or a tin: the button that adds another of those.
    for id in kit[2:-2]:
        removed(page, kdel('kit', id))
    assert removed(page, kdel('kit', kit[0])) == ('kdel', 'kit', kit[-2])
    assert removed(page, kdel('kit', kit[-2]), 'act', 'kind') == ('addkit', 'pan')
    page.locator('[data-act=addkit][data-kind=tin]').click()
    tin = page.locator('[data-act=kdel][data-kind=kit]').evaluate_all(IDS)
    assert len(tin) == 1
    assert removed(page, kdel('kit', tin[0]), 'act', 'kind') == ('addkit', 'tin')

    # An oven: the button that folds the next one, or the one before, then "+ Add an oven".
    assert page.locator('[data-act=oventoggle]').evaluate_all(IDS) == ['single', 'double', 'combi']
    assert removed(page, kdel('oven', 'single'), 'act', 'did') == ('oventoggle', 'double')
    assert removed(page, kdel('oven', 'combi'), 'act', 'did') == ('oventoggle', 'double')
    assert removed(page, kdel('oven', 'double'), 'act') == ('addoven',)

    # A kitchen: the tab of the kitchen now shown, which is the one its plans went to.
    page.locator('[data-act=newkitchen]').click()
    assert page.locator('.ktab').count() == 3
    assert removed(page, page.locator('[data-act=kdel][data-kind=kitchen]'), 'id', 'chosen') == ('ktab-home', 'true')
    assert removed(page, page.locator('[data-act=kdel][data-kind=kitchen]'), 'id', 'chosen') == ('ktab-away', 'true')
    assert a.errors == []
