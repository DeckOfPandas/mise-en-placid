"""Where the focus is once something is removed, on Food, Kitchen and Save: on the nearest thing left of its kind, or
on the "+ Add" button for that kind, always on a button and always on the screen. A field would bring up the keyboard
on an iPad. The page moves only for what is wholly out of sight. Enter held on "Remove" until it repeats removes one
thing and presses nothing else."""
import copy

import pytest

from .conftest import KEY, plan_of
from .test_kitchen import four_setups

ACTIVE = """() => { const a = document.activeElement, b = a.getBoundingClientRect(); return { tag: a.tagName, id: a.id, act: a.dataset.act,
    kind: a.dataset.kind, did: a.dataset.id, owner: a.dataset.owner, oven: a.dataset.oven, chosen: a.getAttribute('aria-selected'),
    seen: b.top > -1 && b.bottom < innerHeight + 1, top: b.top, asking: !document.querySelector('#modal').hidden }; }"""
IDS = '(els) => els.map((e) => e.dataset.id)'


@pytest.fixture
def removed():
    """Remove what a button removes, through the box that asks first: what has the focus after it, as the values
    of these keys of ACTIVE. held: by Enter, held on "Remove" for three repeats, with another key tapped between
    them. A key that is down and goes down again is a repeat."""
    def remove(page, button, *keys, held=False):
        if held:
            button.focus()
            page.keyboard.press('Enter')
            page.locator('#modalBox [data-act=delyes]').focus()
            page.keyboard.down('Enter')
            page.keyboard.down('Enter')
            page.keyboard.press('Shift')
            page.keyboard.down('Enter')
            page.keyboard.down('Enter')
            page.keyboard.up('Enter')
        else:
            button.click()
            page.locator('#modalBox [data-act=delyes]').click()
        now = page.evaluate(ACTIVE)
        assert now['tag'] == 'BUTTON', f'the focus is on a button, neither lost nor in a field: {now}'
        assert now['seen'] and not now['asking'], f'what has the focus is on the screen, to a pixel, and the box that asks is shut: {now}'
        return tuple(now[k] for k in keys or ('act', 'kind', 'did'))
    return remove


def test_on_food_the_focus_after_a_removal_is_on_the_nearest_thing_left_or_on_its_add_button(app, calm, removed):
    plan = plan_of(calm)
    potatoes, turkey = (next(i for i in plan['items'] if i['name'] == name) for name in ('Roast potatoes', 'Turkey'))
    part, steps = potatoes['parts'][0]['id'], [s['id'] for s in potatoes['parts'][0]['steps']]
    roast = next(s for s in turkey['parts'][0]['steps'] if s['reminders'])
    by_hand = next(s for s in turkey['parts'][0]['steps'] if s['kind'] == 'handsOn')
    by_hand['reminders'] = [{'id': 'left', 'label': 'Wash hands', 'afterMins': 5, 'everyMins': None}]
    calm['ui']['openItems'] = {potatoes['id']: True, turkey['id']: True}
    # The last plan, which is the one shown once the others are removed: the calm day with one food, and that open.
    # Its roast has a dozen reminders, so that "+ Add a reminder" is a screen below the first of them.
    only_food = copy.deepcopy(turkey)
    next(s for s in only_food['parts'][0]['steps'] if s['id'] == roast['id'])['reminders'] = [
        {'id': f'r{n}', 'label': f'Baste {n}', 'afterMins': 10 * n + 10, 'everyMins': None} for n in range(12)]
    calm['plans'][-1] = {**copy.deepcopy(plan), 'id': 'one', 'name': 'One food', 'items': [only_food]}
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
    # With Enter held, the repeats don't press "+ Add a step": no step is added and none is open.
    assert removed(page, step, 'act', 'owner', held=True) == ('addstep', part), 'no step left'
    assert page.locator(f'.prow[data-kind=step][data-id="{steps[2]}"]').count() == 0 and page.locator('.editor').count() == 0

    # A reminder: "+ Add a reminder" whichever went, so that no field has the focus. With Enter held, the reminder
    # goes and the repeats add none. The next press of Enter is a press of its own: held on "+ Add a reminder" it
    # repeats as it always did, and adds one each time.
    row(roast['id']).click()
    assert reminder.count() == 1
    assert removed(page, reminder, 'act', 'did', held=True) == ('addreminder', roast['id']) and reminder.count() == 0
    page.keyboard.down('Enter')
    page.keyboard.down('Enter')
    page.keyboard.up('Enter')
    assert reminder.count() == 2 and page.evaluate(ACTIVE)['act'] == 'addreminder'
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
    # With Enter held, the repeats don't press the next row's removal: the box doesn't open again, and four are left.
    assert removed(page, job(jobs[0]), held=True) == ('del', 'job', jobs[1]) and page.locator('[data-act=del][data-kind=job]').count() == 4
    assert removed(page, job(jobs[4])) == ('del', 'job', jobs[3])
    assert removed(page, job(jobs[1])) == ('del', 'job', jobs[2])
    assert removed(page, job(jobs[3])) == ('del', 'job', jobs[2])
    assert removed(page, job(jobs[2]), 'act') == ('addjob',)

    # A plan: the removal of the plan now shown, and "+ New plan" once that is the only one.
    plans = page.locator('[data-act=del][data-kind=plan]')
    assert removed(page, plans)[:2] == ('del', 'plan')
    assert removed(page, plans)[:2] == ('del', 'plan')
    assert removed(page, plans, 'act') == ('newplan',) and plans.count() == 0

    # On a short screen, what takes the focus a screen away is brought into view. Below: "+ Add a reminder", under
    # a dozen reminders, after the first of them goes. Both engines do that by themselves, so for this one removal
    # focus() is made not to scroll, as WebKit's doesn't in the case after it: the app's rule alone brings it in.
    page.set_viewport_size({'width': 1100, 'height': 744})
    row(roast['id']).click()
    assert reminder.count() == 12
    reminder.first.scroll_into_view_if_needed()
    assert page.locator('.editor [data-act=addreminder]').evaluate('(e) => e.getBoundingClientRect().top - innerHeight') > 0
    page.evaluate("""() => { const focus = HTMLElement.prototype.focus;
        HTMLElement.prototype.focus = function () { focus.call(this, { preventScroll: true }); };
        window.scrollAgain = () => { HTMLElement.prototype.focus = focus; }; }""")
    assert removed(page, reminder.first, 'act', 'did') == ('addreminder', roast['id'])
    page.evaluate('window.scrollAgain()')
    # Above: "+ Add a food", after the only food goes from the foot of a long page.
    only = page.locator('.dish.open .itemacts [data-act=del]')
    assert page.locator('[data-act=toggle]').count() == 1 and only.count() == 1
    only.scroll_into_view_if_needed()
    assert page.locator('[data-act=additem]').first.evaluate('(e) => e.getBoundingClientRect().bottom') < 0
    assert removed(page, only, 'act') == ('additem',)
    assert a.errors == []


def test_on_save_the_focus_after_an_unreadable_copy_is_forgotten_is_on_the_next_ones_removal_or_on_download(app, removed):
    """Saved data that can't be read, and an older unreadable copy kept beside it: Save shows one at a time."""
    a = app('{"this is not": "a plan"')
    a.seeded.evaluate('(k) => localStorage.setItem(k, "nor is this")', KEY + '.kept-1')
    page = a.open('#backup')
    unreadable, forget = page.locator('.unreadable'), page.locator('[data-act=forget]')
    assert unreadable.count() == 1
    assert removed(page, forget, 'act') == ('forget',) and unreadable.count() == 1, 'the older copy is there now, with its own removal'
    assert 'this is not' not in a.saved(page) and a.saved(page, KEY + '.kept-1') == 'nor is this'
    assert removed(page, forget, 'act') == ('download',) and unreadable.count() == 0
    assert a.saved(page, KEY + '.kept-1') is None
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
    # The tab that takes the focus is a fraction of a pixel over the top of the window, as a browser leaves a thing it
    # has lined up with the edge. That is in sight: the page stays where it is, but for the pixel that lines a chosen
    # tab up with the window.
    over = page.locator('#stab-double-below').evaluate('(e) => { scrollBy(0, Math.ceil(e.getBoundingClientRect().top)); return e.getBoundingClientRect().top; }')
    scrolled = page.evaluate('scrollY')
    assert -1 < over < 0 < scrolled
    assert removed(page, setup, 'id', 'chosen') == ('stab-double-below', 'true') and abs(page.evaluate('scrollY') - scrolled) <= 1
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
    # The row in its place is on the screen already, so the page stays where it is.
    kdel('kit', kit[1]).scroll_into_view_if_needed()
    scrolled = page.evaluate('scrollY')
    assert removed(page, kdel('kit', kit[1])) == ('kdel', 'kit', kit[2]) and page.evaluate('scrollY') == scrolled > 0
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
