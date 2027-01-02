"""Grill and microwave steps, as taps: an oven told what it can do on Kitchen, a step of each kind added on Food, and
its bar and row seen and ticked in cook mode."""
import copy
import json
import sys

import pytest

from .conftest import ON_THE_DAY, ROOT, App, plan_of

sys.path.insert(0, str(ROOT / 'tools'))
import shots  # noqa: E402

SINGLE = '.oven.open:has(.ohead textarea)'
PUDDING = '.dish:has(.dn[data-value="Christmas pudding"])'


def single_oven(a, page):
    doc = json.loads(a.saved(page))
    home = next(k for k in doc['kitchens'] if k['id'] == plan_of(doc)['kitchenId'])
    return next(o for o in home['ovens'] if o['name'] == 'Single oven')


def pudding_steps(a, page):
    plan = plan_of(json.loads(a.saved(page)))
    return next(i for i in plan['items'] if i['name'] == 'Christmas pudding')['parts'][0]['steps']


def test_an_oven_is_told_it_grills_and_microwaves_on_kitchen(app, calm):
    a = app(calm)
    page = a.open('#kitchen')
    page.locator('[data-act=oventoggle][data-id=single]').click()
    oven = page.locator(SINGLE)
    assert oven.locator('.ohead textarea').input_value() == 'Single oven'
    before = single_oven(a, page)
    assert (before['kind'], before['grills'], before['microwaves'], before['microwaveWatts']) == ('fan', False, False, None)
    assert oven.locator('[data-field=microwaveWatts]').count() == 0, 'no power to give until it microwaves'
    assert 'under the grill' not in oven.inner_text()

    oven.locator('[data-field=grills]').check()
    # The page redraws a moment after the change, so wait for the line.
    oven.get_by_text('The top shelf is the one under the grill.').wait_for()
    oven.locator('[data-field=microwaves]').check()
    watts = oven.locator('[data-field=microwaveWatts]')
    assert watts.input_value() == '', 'blank until someone knows it'
    watts.fill('800')
    watts.blur()
    now = single_oven(a, page)
    assert (now['kind'], now['grills'], now['microwaves'], now['microwaveWatts']) == ('fan', True, True, 800)
    assert now['setups'] == before['setups'], 'its shelves are untouched'

    watts = oven.locator('[data-field=microwaveWatts]')
    watts.fill('')
    watts.blur()
    assert single_oven(a, page)['microwaveWatts'] is None
    assert a.errors == []


@pytest.fixture
def kitchen(browser, base):
    """The calm day, seen on another day, in a kitchen whose single oven also grills and microwaves at 800 W. Then the
    same browser at 16:14 on the day itself: make(saved) opens it."""
    doc = copy.deepcopy(shots.example_doc(browser, base))
    doc['currentPlanId'] = 'calm'
    plan = plan_of(doc)
    plan.update(rehearsalTime=None, rehearsalProgress={}, progress={})
    ovens = {o['name']: o for k in doc['kitchens'] if k['id'] == plan['kitchenId'] for o in k['ovens']}
    ovens['Single oven'].update(grills=True, microwaves=True, microwaveWatts=800)
    pudding = next(i for i in plan['items'] if i['name'] == 'Christmas pudding')
    # It steams for 15 minutes less, which leaves room for the two steps the test adds after it.
    pudding['parts'][0]['steps'][0]['mins'] -= 15
    doc['ui']['openItems'] = {pudding['id']: True}
    made = [App(browser, base, json.dumps(doc))]

    def on_the_day(saved):
        made.append(App(browser, base, saved, at=ON_THE_DAY.replace(hour=16, minute=14)))
        return made[-1]
    yield made[0], on_the_day
    errors = [e for a in made for e in a.errors]
    for a in made: a.context.close()
    assert errors == []


def add_step(page, kind, mins):
    dish = page.locator(PUDDING)
    dish.locator('.pfoot [data-act=addstep]').click()
    editor = dish.locator('.editor')
    editor.locator('[data-field=kind]').select_option(kind)
    took = editor.locator('[data-field=mins]')
    took.fill(str(mins))
    took.blur()
    return editor


def test_a_step_of_each_kind_is_added_on_food_seen_in_cook_mode_and_ticked(kitchen):
    a, on_the_day = kitchen
    page = a.open('#food')

    editor = add_step(page, 'microwave', 5)
    fields = editor.locator('[data-field]').evaluate_all('(els) => els.map((e) => e.dataset.field)')
    assert fields == ['kind', 'label', 'mins', 'earliestFrom', 'ovenId'], 'a microwave step has no temperature and no kit'
    ovens = editor.locator('[data-field=ovenId] option').all_inner_texts()
    assert ovens == ['Placido decides', 'Single oven (800 W)', 'Microwave combi'], 'only the ovens that microwave, with their power'
    assert 'Cooks in:' in editor.inner_text()
    editor.locator('[data-act=done]').click()

    editor = add_step(page, 'grill', 10)
    fields = editor.locator('[data-field]').evaluate_all('(els) => els.map((e) => e.dataset.field)')
    assert fields == ['kind', 'label', 'mins', 'earliestFrom', 'ovenId', 'kitId', 'needs', 'minSize'], 'a grill step has kit, and no temperature or crisping'
    assert editor.locator('[data-field=ovenId] option').all_inner_texts() == ['Placido decides', 'Single oven'], 'only the oven that grills'
    assert 'Cooks in: Single oven, upper shelf' in ' '.join(editor.inner_text().split())
    editor.locator('[data-act=done]').click()

    steps = pudding_steps(a, page)
    assert [s['kind'] for s in steps] == ['hob', 'microwave', 'grill']
    microwave, grill = steps[1], steps[2]
    assert 'kitId' not in microwave and 'tempC' not in microwave
    assert (grill['ovenId'], grill['kitId']) == ('auto', 'auto') and 'tempC' not in grill
    lines = page.locator(PUDDING).locator('.prow')
    assert lines.locator('.sw.k-microwave').count() == 1 and lines.locator('.sw.k-grill').count() == 1
    # A mark is a picture of a bar, so it keeps the full-size pulses: four whole ones, drawn to the mark's height.
    swatch = lines.locator('.sw.k-microwave .dbar').evaluate('''(e) => {
        const b = getComputedStyle(e, '::before');
        return { wide: e.getBoundingClientRect().width, pulses: parseFloat(b.width), mask: b.maskImage || b.webkitMaskImage };
    }''')
    assert swatch['wide'] == 40 and swatch['pulses'] == 32 and 'width=%2748%27' in swatch['mask'].replace("'", '%27'), swatch

    # Cook mode at 16:14 on the day: everything up to now went to plan, and the two new steps are next.
    a = on_the_day(a.saved(page))
    page = a.open('#cook')
    page.locator('[data-act=confirmall]').click()
    page.clock.run_for(8_500)
    for kind, step, words in (('microwave', microwave, 'Christmas pudding: microwave'), ('grill', grill, 'Christmas pudding: grill')):
        row = page.locator(f'.cklist .ckrow.k-{kind}')
        assert row.count() == 1
        assert row.get_attribute('data-id') == step['id']
        assert words in row.inner_text()
        bar = row.locator('.dbar').evaluate('''(e) => {
            const s = getComputedStyle(e), box = e.getBoundingClientRect(), b = getComputedStyle(e, '::before');
            return { wide: box.width, tall: box.height, fill: s.backgroundImage, marks: e.querySelectorAll('.mk-in, .mk-out').length,
              pulses: parseFloat(b.width), mask: b.maskImage || b.webkitMaskImage, small: getComputedStyle(document.body).getPropertyValue('--pulses-small').trim() };
        }''')
        assert bar['marks'] == 0, 'neither has in and out markers'
        if kind == 'microwave':
            # Five minutes: too short for three 8px pulses, so half-size ones, as many as fit whole in a bar as wide as its minutes.
            assert 12 < bar['wide'] < 32, f"expected 5 minutes to come to about 14px, got {bar['wide']}px"
            assert bar['mask'].startswith('url(') and 'width=%2724%27' in bar['mask'].replace("'", '%27'), f"the half-size tile: {bar['mask'][:90]}"
            assert bar['pulses'] == 10, f"two pulses 4px wide and 2px apart: {bar['pulses']}px"
            # The same bar at other widths: whole pulses only, never fewer than one, half-size under 32px.
            widths = [3, 9, 10, 16, 31.5, 32, 43.5, 44, 100]
            drawn = row.locator('.dbar').evaluate('''(e, widths) => widths.map((w) => {
                const copy = e.parentNode.appendChild(e.cloneNode(true));
                copy.style.setProperty('--w', w + 'px');
                const b = getComputedStyle(copy, '::before'), mask = b.maskImage || b.webkitMaskImage;
                const got = [copy.getBoundingClientRect().width, parseFloat(b.width), /width=(%27|')24/.test(mask) ? 'small' : 'full'];
                copy.remove();
                return got;
            })''', widths)
            assert drawn == [[4, 4, 'small'], [9, 4, 'small'], [10, 10, 'small'], [16, 16, 'small'], [31.5, 28, 'small'],
                             [32, 32, 'full'], [43.5, 32, 'full'], [44, 44, 'full'], [100, 92, 'full']], drawn
            assert 'Single oven · 800 W' in row.inner_text() or 'Microwave combi' in row.inner_text()
        else:
            assert bar['fill'].startswith('linear-gradient'), 'half filled'
            assert 'Single oven, upper shelf · grill ·' in row.inner_text()
    assert page.locator('.cknext .ckcard h3').first.inner_text() == 'Christmas pudding: microwave'

    for kind, step in (('microwave', microwave), ('grill', grill)):
        page.locator(f'.cklist .ckrow.k-{kind} .stop[data-to=started]').click()
        said = plan_of(json.loads(a.saved(page)))['progress'][step['id']]
        assert said['state'] == 'started', kind
        assert page.locator(f'.cklist .ckrow[data-id="{step["id"]}"] .stop[data-to=started][aria-pressed=true]').count() == 1
    page.locator('#cookLast [data-act=undo]').click()
    assert grill['id'] not in plan_of(json.loads(a.saved(page)))['progress'], 'Undo takes the last tick back'
    assert plan_of(json.loads(a.saved(page)))['progress'][microwave['id']]['state'] == 'started'


def test_the_grill_row_is_turned_on_and_ticked_like_the_other_oven_rows(browser, base):
    doc = copy.deepcopy(shots.example_doc(browser, base))
    doc['currentPlanId'] = 'calm'
    shots.grilling(until=shots.NOW + 50)(doc, 'calm')
    a = App(browser, base, json.dumps(doc), at=ON_THE_DAY.replace(hour=14, minute=10))
    page = a.open('#cook')
    row = page.locator('.cklist .ckrow.k-heat', has_text='Single oven: turn the grill on')
    assert row.count() == 1
    assert 'Pigs in blankets go in at 14:15' in ' '.join(row.inner_text().split())
    id = row.get_attribute('data-id')
    assert id.startswith('grill:')
    assert row.locator('.stop').count() == 2, 'turning it on takes no time: Not started and Finished'
    row.locator('.stop[data-to=done]').click()
    assert plan_of(json.loads(a.saved(page)))['progress'][id]['state'] == 'done'
    errors = a.errors
    a.context.close()
    assert errors == []
