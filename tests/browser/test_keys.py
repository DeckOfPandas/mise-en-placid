"""Entering data from the keyboard: a field's text is selected on the way in, and Enter moves along a row and on to
a new one. And the small things beside them: the logo's link, "It's today", an oven's heating time, and the space
above the header when the app is opened from the Home Screen."""
import copy
import json

import pytest

from .conftest import ON_THE_DAY, plan_of

# What Enter moves between, as js/app.js has it.
TYPED = 'input:not([type=checkbox], [type=radio], [type=file], [type=range], [disabled])'
VALUE = "(s) => document.querySelector(s).value"
ACTIVE = "() => { const a = document.activeElement; return a === document.body ? null : [a.dataset.edit || a.dataset.kedit || '', a.dataset.id || '', a.dataset.field || ''].join(' '); }"
OVEN_STEP = '.dish.open .prow:has(.k-oven)'

ONE_LINE = [
    ('#food', '.dish.open [data-edit=item][data-field=name]', None),
    ('#food', '.editor input[data-field=label]', '.dish.open .prow:not(.pabout)'),
    ('#food', '.editor input[data-field=mins]', '.dish.open .prow:not(.pabout)'),
    ('#food', '.editor [data-edit=reminder][data-field=afterMins]', OVEN_STEP),
    ('#food', '.jobs [data-edit=job][data-field=name]', None),
    ('#food', '.course [data-edit=course][data-field=name]', None),
    ('#kitchen', '.khead .autosize textarea', None),
    ('#kitchen', '.oven.open [data-kedit=oven][data-field=widthCm]', '[data-act=oventoggle]'),
    ('#kitchen', '.oven.open .shelftbl [data-kedit=shelf][data-field=name]', '[data-act=oventoggle]'),
    ('#kitchen', '.hobtbl [data-kedit=hob][data-field=name]', None),
    ('#kitchen', '.kittbl [data-kedit=kit][data-field=widthCm]', None),
    ('#plan', '.mealtitle input', None),
]


def opened(app, doc, hash, first=None, **more):
    a = app(doc, **more)
    page = a.open(hash)
    if first:
        page.locator(first).first.click()
    return a, page


@pytest.mark.parametrize('how', ['Tab', 'click'])
@pytest.mark.parametrize('hash,field,first', ONE_LINE, ids=[f'{h} {f}' for h, f, _ in ONE_LINE])
def test_entering_a_one_line_field_selects_what_is_in_it_so_typing_replaces_it(app, calm, hash, field, first, how):
    a, page = opened(app, calm, hash, first)
    box = page.locator(field).first
    was = box.input_value()
    assert was != '' and was != '7'
    here = "(s) => document.activeElement === document.querySelector(s)"
    if how == 'click':
        box.click()
        # The click is over: WebKit puts its cursor down after it.
        page.clock.run_for(1)
    else:
        # From the field before it in the page, by as many Tabs as this browser takes: WebKit passes over buttons.
        page.evaluate("""(s) => { const all = [...document.querySelectorAll('input:not([type=checkbox], [type=file], [type=range]), select, textarea')].filter((e) => e.checkVisibility() && e.tabIndex >= 0);
            const i = all.indexOf(document.querySelector(s)); if (i > 0) all[i - 1].focus(); else document.activeElement.blur(); }""", field)
        for _ in range(40):
            page.keyboard.press('Tab')
            if page.evaluate(here, field):
                break
        # The focus has settled: WebKit puts a name's cursor back where it was.
        page.clock.run_for(1)
    assert page.evaluate(here, field)
    page.keyboard.type('7')
    assert box.input_value() == '7', f'expected typing to replace {was!r}'
    assert a.errors == []


@pytest.mark.parametrize('hash,field,first', [ONE_LINE[0], ONE_LINE[9], ONE_LINE[6]], ids=['food name', 'hob zone', 'kitchen name'])
def test_a_second_click_in_a_field_puts_the_cursor_down_and_a_drag_keeps_its_own_selection(app, calm, hash, field, first):
    a, page = opened(app, calm, hash, first)
    box = page.locator(field).first
    was = box.input_value()
    box.click()
    page.clock.run_for(1)
    box.click()
    page.clock.run_for(1)
    page.keyboard.type('Z')
    assert len(box.input_value()) == len(was) + 1 and 'Z' in box.input_value(), 'expected the second click to leave the text and put the cursor in it'
    # A redraw puts nothing back in a selection: what is typed next still goes where the cursor is.
    page.clock.run_for(31_000)
    page.keyboard.type('Y')
    assert len(box.input_value()) == len(was) + 2
    assert a.errors == []


def test_a_box_of_several_lines_and_a_time_keep_their_own_ways(app, calm):
    """The one field of several lines is Save's box for pasted text."""
    a, save = opened(app, calm, '#backup', '[data-act=paste]')
    box = save.locator('#importBox')
    box.fill('Line one')
    save.locator('[data-act=paste]').focus()
    box.click()
    save.clock.run_for(1)
    save.keyboard.type('!')
    assert len(box.input_value()) == len('Line one') + 1, 'expected the box to keep its text when it is entered'
    save.keyboard.press('End')
    save.keyboard.press('Enter')
    save.keyboard.type('two')
    assert box.input_value().endswith('\ntwo'), 'expected Enter in the box to start a new line'
    assert save.locator('#importBox').count() == 1 and a.errors == []

    a, page = opened(app, calm, '#food')
    time = page.locator('.course input[type=time]').first
    was = time.input_value()
    time.click()
    page.clock.run_for(50)
    assert time.input_value() == was and page.evaluate("document.activeElement.type") == 'time'
    assert a.errors == []


# Each row Enter moves along: the page, what to click first, the row, and every row of its kind (to count them).
ROWS = [
    ('#kitchen', None, '.kittbl tr[data-row]:not(.pan)', '.kittbl tr[data-row]'),
    ('#kitchen', None, '.kittbl tr.pan', '.kittbl tr[data-row]'),
    ('#kitchen', None, '.hobtbl tr[data-row]', '.hobtbl tr[data-row]'),
    ('#kitchen', '[data-act=oventoggle]', '.oven.open .shelftbl tr[data-row]', '.oven.open .shelftbl tr[data-row]'),
    ('#food', None, '.tbl.jobs tbody tr', '.tbl.jobs tbody tr'),
    ('#food', None, '.course', '.course'),
    ('#food', OVEN_STEP, '.editor .rem', '.editor .rem'),
    ('#food', OVEN_STEP, '.editor', '.dish.open .panel .prow:not(.pabout)'),
]
# The row's typed fields, in order, as "kind id field"; a step's row is its editor without its reminders.
FIELDS_OF = """([row, typed]) => { const r = document.querySelector(row);
    return [...r.querySelectorAll(typed)].filter((x) => (!r.matches('.editor') || !x.closest('.rem')) && x.checkVisibility())
        .map((a) => [a.dataset.edit || a.dataset.kedit || '', a.dataset.id || '', a.dataset.field || ''].join(' ')); }"""


@pytest.mark.parametrize('hash,first,row,rows', ROWS, ids=['kit', 'pan', 'hob zone', 'shelf', 'job', 'course', 'reminder', 'step'])
def test_enter_moves_along_a_row_and_from_its_last_field_adds_one_row_with_the_cursor_in_its_first_field(app, calm, hash, first, row, rows):
    a, page = opened(app, calm, hash, first, at=ON_THE_DAY)
    fields = page.evaluate(FIELDS_OF, [row, TYPED])
    assert len(fields) >= 1 and len(set(fields)) == len(fields)
    count = page.locator(rows).count()
    page.locator(f'{row} {TYPED}').first.focus()
    assert page.evaluate(ACTIVE) == fields[0]
    if fields[0].endswith(' name') or fields[0].endswith(' label'):
        page.keyboard.type('Typed over')
    for nxt in fields[1:]:
        page.keyboard.press('Enter')
        page.clock.run_for(50)
        assert page.evaluate(ACTIVE) == nxt, 'expected Enter to move to the next field of the row'
        assert page.locator(rows).count() == count, 'expected nothing added before the last field'
        assert page.locator('#modal').is_hidden()
    typed = fields[0].endswith(' name') or fields[0].endswith(' label')
    if typed and len(fields) > 1:
        assert 'Typed over' in a.saved(page), 'expected what was typed to be taken in as Enter moved on'
    if row == '.editor':
        assert page.locator('.editor').count() == 1, 'expected the editor to stay open as Enter moved through it'
    # From the last field: one new row, and the cursor in its first field with its text selected.
    page.keyboard.press('Enter')
    page.clock.run_for(50)
    assert page.locator(rows).count() == count + 1
    assert not typed or 'Typed over' in a.saved(page), 'expected what was typed to be taken in before the row was added'
    now = page.evaluate(ACTIVE)
    assert now is not None and now not in fields, f'expected the cursor in the new row, not {now}'
    kind, _, field = now.split(' ')
    assert kind == fields[0].split(' ')[0] and field == fields[0].split(' ')[2]
    assert page.evaluate("document.activeElement.closest('.modal') === null && document.activeElement.matches('input')")
    page.keyboard.type('Brand new')
    assert page.evaluate('document.activeElement.value') == 'Brand new', 'expected the new row\'s first field to be selected'
    # And along the new row in turn: Enter is still the way on.
    page.keyboard.press('Enter')
    page.clock.run_for(50)
    assert 'Brand new' in a.saved(page)
    assert page.locator(rows).count() == count + (1 if len(fields) > 1 else 2)
    assert a.errors == []


def test_enter_held_down_moves_on_once_and_adds_one_row(app, calm):
    a, page = opened(app, calm, '#kitchen')
    count = page.locator('.hobtbl tr[data-row]').count()
    page.locator('.hobtbl [data-kedit=hob][data-field=name]').first.focus()
    page.keyboard.down('Enter')
    page.keyboard.down('Enter')
    page.keyboard.down('Enter')
    page.keyboard.up('Enter')
    page.clock.run_for(50)
    assert page.evaluate(ACTIVE).endswith(' note') and page.locator('.hobtbl tr[data-row]').count() == count
    page.keyboard.down('Enter')
    for _ in range(4):
        page.keyboard.down('Enter')
    page.keyboard.up('Enter')
    page.clock.run_for(50)
    assert page.locator('.hobtbl tr[data-row]').count() == count + 1
    assert len(json.loads(a.saved(page))['kitchens'][0]['hobZones']) == count + 1
    assert a.errors == []


def test_enter_keeps_its_meaning_in_a_name_edited_in_place_a_list_and_a_parts_details(app, calm):
    a, page = opened(app, calm, '#kitchen', '[data-act=oventoggle]')
    ovens = page.locator('.oven').count()
    name = page.locator('.oven.open .ohead textarea').first
    name.focus()
    page.keyboard.type('Big oven')
    page.keyboard.press('Enter')
    page.clock.run_for(50)
    assert json.loads(a.saved(page))['kitchens'][0]['ovens'][0]['name'] == 'Big oven'
    assert page.evaluate("document.activeElement.matches('textarea')") is False and page.locator('.oven').count() == ovens
    # A list: Enter is the browser's, and nothing moves or is added.
    kinds = page.locator('.kittbl select[data-field=kind]').first
    rows = page.locator('.kittbl tr[data-row]').count()
    kinds.focus()
    page.keyboard.press('Enter')
    page.keyboard.press('Escape')
    page.clock.run_for(50)
    assert page.locator('.kittbl tr[data-row]').count() == rows

    b, food = opened(app, calm, '#food', '.dish.open .prow.pabout')
    steps = food.locator('.dish.open .panel .prow').count()
    food.locator('.editor [data-edit=part][data-field=whereToFind]').first.focus()
    food.keyboard.type('Fridge')
    food.keyboard.press('Enter')
    food.clock.run_for(50)
    assert food.evaluate(ACTIVE).endswith(' whereToFind') and food.locator('.dish.open .panel .prow').count() == steps
    assert food.locator('.editor').count() == 1
    assert a.errors == [] and b.errors == []


def no_date(doc):
    doc = copy.deepcopy(doc)
    plan_of(doc)['date'] = ''
    return doc


def test_with_no_date_cook_mode_offers_its_today_which_sets_the_date_and_starts_for_real(app, calm):
    a = app(no_date(calm), at=ON_THE_DAY)
    page = a.open('#cook')
    banner = page.locator('.notday')
    assert 'This plan has no date yet.' in banner.inner_text()
    assert [b.inner_text() for b in banner.locator('button').all()] == ['Rehearse it', 'This is happening today']
    boxes = [b.bounding_box() for b in banner.locator('button').all()]
    assert all(b['height'] >= 47.5 for b in boxes) and abs(boxes[0]['y'] - boxes[1]['y']) < 1 and boxes[0]['x'] < boxes[1]['x'], 'expected the two buttons side by side'
    assert page.locator('#nowCol .ckcard').count() == 0 or page.locator('#nowCol .stop:not([disabled])').count() == 0
    banner.get_by_text('This is happening today').click()
    plan = plan_of(json.loads(a.saved(page)))
    assert plan['date'] == '2026-12-25' and plan['rehearsalTime'] is None
    assert page.locator('.notday').count() == 0 and page.locator('#nowCol .rehearsal').count() == 0
    assert page.locator('#nowCol .cc').inner_text().replace('\n', '') == '13:20'
    assert page.locator('#nowCol .stop:not([disabled])').count() >= 3, 'expected the stops to work once it is the day'
    # It is the day everywhere, and stays so.
    page.goto(a.base + 'index.html#plan')
    page.wait_for_function("document.querySelector('#clockTime').textContent !== '--:--'")
    assert page.locator('#clockTime').inner_text().replace('\n', '') == '13:20'
    assert a.errors == []


def test_with_a_date_that_is_not_today_the_banner_offers_only_the_rehearsal(app, calm):
    doc = copy.deepcopy(calm)
    plan_of(doc)['date'] = '2026-12-27'
    a = app(doc, at=ON_THE_DAY)
    page = a.open('#cook')
    assert [b.inner_text() for b in page.locator('.notday button').all()] == ['Rehearse it']
    assert plan_of(json.loads(a.saved(page)))['date'] == '2026-12-27'
    assert a.errors == []


@pytest.mark.parametrize('size', [(1366, 1024), (390, 844)])
@pytest.mark.parametrize('hash', ['#food', '#kitchen', '#backup', '#plan'])
def test_the_logo_is_the_pages_heading_and_a_link_to_plan(app, calm, hash, size):
    a = app(calm, size=size)
    page = a.open(hash)
    assert page.locator('header h1').count() == 1 and page.locator('h1').count() == 1
    link = page.locator('header h1 > a')
    assert link.get_attribute('href') == '#plan' and link.get_attribute('aria-label') == 'Mise en Placid'
    assert page.get_by_role('heading', level=1, name='Mise en Placid').count() == 1
    assert page.get_by_role('link', name='Mise en Placid').count() == 1
    box = link.bounding_box()
    assert box['height'] >= 47.5 and box['width'] >= 47.5
    link.click()
    page.wait_for_function("location.hash === '#plan' && document.body.dataset.view === 'plan'")
    assert page.locator('nav.tabs a[aria-current=page]').inner_text() == 'Plan'
    assert a.errors == []


def test_the_logo_is_reached_by_tab_and_enter_follows_it(app, calm):
    a = app(calm)
    page = a.open('#kitchen')
    page.keyboard.press('Tab')
    assert page.evaluate("document.activeElement.matches('header h1 > a')")
    assert page.evaluate("getComputedStyle(document.activeElement).outlineStyle") != 'none', 'expected the link to show its focus'
    page.keyboard.press('Enter')
    page.wait_for_function("location.hash === '#plan' && document.body.dataset.view === 'plan'")
    assert a.errors == []


# The rules for an app opened from the Home Screen, copied out of their media query so that they apply here.
AS_AN_APP = """() => { for (const sheet of document.styleSheets) for (const r of sheet.cssRules) {
    if (!(r instanceof CSSMediaRule) || !r.conditionText.includes('display-mode: standalone')) continue;
    const style = document.createElement('style');
    style.textContent = [...r.cssRules].map((x) => x.cssText).join(' ');
    document.head.append(style);
    return r.cssRules.length;
} return 0; }"""
TOPS = "() => Object.fromEntries(['header', 'header .top', 'header h1', '#nowCol .cktop'].map((s) => [s, document.querySelector(s)?.getBoundingClientRect()]).filter(([, b]) => b && b.height).map(([s, b]) => [s, [b.top, b.height]]))"


@pytest.mark.parametrize('size', [(1366, 1024), (390, 844)])
def test_opened_from_the_home_screen_the_header_and_cook_modes_top_start_16px_lower(app, calm, size):
    """Neither engine here can be told a page is shown as an app of its own, so the rules kept for one are copied
    out of their media query: in a tab they do nothing, and switched on they move what they should."""
    a = app(calm, at=ON_THE_DAY, size=size)
    for hash, moved in [('#plan', 'header h1'), ('#cook', '#nowCol .cktop')]:
        page = a.open(hash)
        assert not page.evaluate("matchMedia('(display-mode: standalone)').matches")
        tab = page.evaluate(TOPS)
        assert page.evaluate(AS_AN_APP) == 2
        home = page.evaluate(TOPS)
        assert round(home[moved][0] - tab[moved][0]) == 16, f'{hash}: {tab} then {home}'
        if hash == '#plan':
            assert round(home['header'][1] - tab['header'][1]) == 16 and home['header'][0] == tab['header'][0] == 0
            assert home['header h1'][1] == tab['header h1'][1]
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.close()
    assert a.errors == []


def test_an_ovens_heating_time_is_10_on_kitchen_and_changing_it_moves_when_the_oven_is_turned_on(app, calm):
    doc = copy.deepcopy(calm)
    doc['ui']['planWindow'] = 'all'
    a = app(doc)
    page = a.open('#kitchen')
    page.locator('[data-act=oventoggle]').first.click()
    field = page.locator('.oven.open [data-kedit=oven][data-field=heatMins]')
    assert field.count() == 1 and field.input_value() == '10'
    assert field.locator('xpath=..').inner_text().strip() == 'Heats up from cold in (mins)'
    oven = json.loads(a.saved(page))['kitchens'][0]['ovens'][0]

    def turned_on():
        """The oven's first "turn on" row on Plan, with its time."""
        plan = a.open('#plan')
        rows = [' '.join(r.split()) for r in plan.locator('.drow.k-heat').all_inner_texts()]
        plan.close()
        return next(r for r in rows if oven['name'] in r and 'urn on to' in r)
    was = turned_on()
    field.fill('25')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert json.loads(a.saved(page))['kitchens'][0]['ovens'][0]['heatMins'] == 25
    assert turned_on() != was
    # With nothing in it the oven goes by the usual 10, which the empty field shows.
    field.fill('')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert json.loads(a.saved(page))['kitchens'][0]['ovens'][0]['heatMins'] is None
    assert field.input_value() == '' and field.get_attribute('placeholder') == '10'
    assert turned_on() == was
    # An oven that doesn't roast has nothing to heat.
    page.locator('.oven.open select[data-field=kind]').select_option('none')
    page.clock.run_for(50)
    assert page.locator('.oven.open [data-kedit=oven][data-field=heatMins]').count() == 0
    assert a.errors == []
