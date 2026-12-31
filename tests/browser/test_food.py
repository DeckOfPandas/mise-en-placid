"""The Food page's card, as taps and keys: one thing open at a time, tabs from the keyboard, names typed where they're
read, arrows that move a food, a part or a step and keep the focus, and where the editor sits on a narrow screen."""
import json

import pytest

from .conftest import ON_THE_DAY, plan_of

CABBAGE = 'Cabbage with pancetta and chestnuts'
OPEN = '.dish.open'
ACTIVE = "() => { const a = document.activeElement; return { act: a.dataset.act, kind: a.dataset.kind, id: a.dataset.id, v: a.dataset.v, field: a.dataset.field, role: a.getAttribute('role'), off: a.getAttribute('aria-disabled') }; }"
BOX = "(e) => { const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; }"
SIDEWAYS = 'document.documentElement.scrollWidth - document.documentElement.clientWidth'


def item_of(doc, name):
    return next(i for i in plan_of(doc)['items'] if i['name'] == name)


def saved_item(a, page, name):
    return item_of(json.loads(a.saved(page)), name)


@pytest.fixture
def food(app, calm):
    """The calm day's Food page with these foods open."""
    def make(*names, size=(1366, 1024), change=None):
        calm['ui']['openItems'] = {item_of(calm, n)['id']: True for n in names}
        if change: change(calm)
        a = app(calm, size=size)
        return a, a.open('#food')
    return make


def test_one_thing_is_open_at_a_time_and_done_gives_the_focus_back_to_its_row(food):
    a, page = food(CABBAGE, 'Roast potatoes')
    cabbage, spuds = page.locator(f'{OPEN}:has(.dn[data-value="{CABBAGE}"])'), page.locator(f'{OPEN}:has(.dn[data-value="Roast potatoes"])')
    assert page.locator('.editor').count() == 0 and page.locator('.panel.editing').count() == 0
    row = cabbage.locator('.prow:not(.pabout)').first
    row.click()
    assert page.locator('.editor').count() == 1 and cabbage.locator('.panel.editing .editor').count() == 1
    assert row.get_attribute('aria-expanded') == 'true'
    # The editor is beside the rows, which are a column; the open row runs into it, over the gap between them.
    rows, editor, shut = row.evaluate(BOX), cabbage.locator('.editor').evaluate(BOX), cabbage.locator('.prow:not(.is-open)').first.evaluate(BOX)
    assert shut['width'] <= 300 and editor['left'] > shut['right'] and rows['left'] == shut['left']
    assert editor['left'] >= rows['right'] - 4 and editor['top'] <= rows['top']
    cabbage.locator('.prow.pabout').click()
    assert page.locator('.editor').count() == 1 and cabbage.locator('.editor.about').count() == 1
    # Opening something in another food closes this one.
    spuds.locator('.prow:not(.pabout)').nth(1).click()
    assert page.locator('.editor').count() == 1 and spuds.locator('.editor').count() == 1
    assert cabbage.locator('.panel.editing').count() == 0
    opened = spuds.locator('.prow[aria-expanded=true]').get_attribute('data-id')
    assert page.locator('.btn.primary:visible').count() == 1, 'Done is the one main button on the page'
    spuds.locator('[data-act=done]').click()
    assert page.locator('.editor').count() == 0
    assert page.evaluate(ACTIVE)['id'] == opened and page.evaluate(ACTIVE)['act'] == 'open'
    # The same row, pressed twice, opens and closes.
    row.click()
    row.click()
    assert page.locator('.editor').count() == 0
    assert a.errors == []


def test_tabs_work_from_the_keyboard(food):
    a, page = food(CABBAGE)
    tabs = page.locator(f'{OPEN} [role=tab]')
    chosen = lambda: tabs.evaluate_all("(els) => els.map((e) => [e.getAttribute('aria-selected') === 'true', e.tabIndex])")
    assert tabs.count() == 4
    assert chosen() == [[True, 0], [False, -1], [False, -1], [False, -1]]
    ids = tabs.evaluate_all('(els) => els.map((e) => e.dataset.id)')
    panel = page.locator(f'{OPEN} [role=tabpanel]')
    tabs.first.focus()
    for key, at in (('ArrowRight', 1), ('End', 3), ('ArrowRight', 0), ('ArrowLeft', 3), ('Home', 0), ('ArrowRight', 1)):
        page.keyboard.press(key)
        assert [c[0] for c in chosen()].index(True) == at, key
        assert chosen()[at][1] == 0 and sum(c[1] == 0 for c in chosen()) == 1, 'only the chosen tab is in the Tab order'
        now = page.evaluate(ACTIVE)
        assert (now['role'], now['id']) == ('tab', ids[at]), f'{key}: the focus goes with the choice'
        assert panel.get_attribute('aria-labelledby') == 'tab-' + ids[at]
    assert 'Pancetta' in panel.locator('.pabout').inner_text() or 'pancetta' in panel.locator('.pabout').inner_text()
    # F2 renames the chosen tab where it is; Enter keeps it and gives the focus back to the tab.
    page.keyboard.press('F2')
    assert page.evaluate(ACTIVE)['field'] == 'name' and page.locator('.tnamein').count() == 1
    assert page.evaluate('[document.activeElement.selectionStart, document.activeElement.selectionEnd]') == [0, len('Pancetta')]
    page.keyboard.type('Bacon')
    page.keyboard.press('Enter')
    page.clock.run_for(50)
    assert page.locator('.tnamein').count() == 0
    assert saved_item(a, page, CABBAGE)['parts'][1]['name'] == 'Bacon'
    assert tabs.nth(1).locator('.tname').inner_text() == 'Bacon'
    now = page.evaluate(ACTIVE)
    assert (now['role'], now['id']) == ('tab', ids[1])
    # Escape drops what was typed.
    page.keyboard.press('F2')
    page.keyboard.type('Lardons')
    page.keyboard.press('Escape')
    page.clock.run_for(50)
    assert page.locator('.tnamein').count() == 0 and saved_item(a, page, CABBAGE)['parts'][1]['name'] == 'Bacon'
    assert page.evaluate(ACTIVE)['role'] == 'tab'
    # "Finish and serve" has no name to change.
    page.keyboard.press('End')
    page.keyboard.press('F2')
    assert page.locator('.tnamein').count() == 0
    assert a.errors == []


def test_the_chosen_tabs_name_is_typed_where_it_is_read(food):
    a, page = food(CABBAGE)
    tab = page.locator(f'{OPEN} [role=tab][aria-selected=true]')
    name = tab.locator('.tname')
    assert name.evaluate('(e) => [getComputedStyle(e).borderBottomStyle, getComputedStyle(e).borderBottomWidth]') == ['solid', '2px']
    # Measured from the tab's own corner: giving the field the focus may scroll the page.
    within = "(e) => { const b = e.getBoundingClientRect(), t = e.closest('.ptabw').getBoundingClientRect(); return { left: b.left - t.left, middle: (b.top + b.bottom) / 2 - t.top }; }"
    read = name.evaluate(within)
    look = "(e) => { const s = getComputedStyle(e); return [s.fontSize, s.fontWeight, s.fontFamily]; }"
    font = name.evaluate(look)
    tab.click()
    field = page.locator('.tnamein')
    assert page.evaluate(ACTIVE)['field'] == 'name'
    typed = field.evaluate(within)
    assert field.evaluate(look) == font
    text_left = typed['left'] + field.evaluate('(e) => parseFloat(getComputedStyle(e).paddingLeft)')
    assert abs(text_left - read['left']) <= 1, 'the text starts where it was read'
    assert abs(typed['middle'] - read['middle']) <= 2, 'and on the same line'
    assert field.evaluate('(e) => getComputedStyle(e).borderBottomStyle') == 'solid'
    # Leaving it puts the tab back, with what was typed.
    field.fill('Nuts')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert page.locator('.tnamein').count() == 0
    assert page.locator(f'{OPEN} [role=tab][aria-selected=true] .tname').inner_text() == 'Nuts'
    assert saved_item(a, page, CABBAGE)['parts'][0]['name'] == 'Nuts'
    # With its About open, pressing the tab goes to the name there.
    page.locator(f'{OPEN} .prow.pabout').click()
    page.locator(f'{OPEN} [role=tab][aria-selected=true]').click()
    assert page.locator('.tnamein').count() == 0
    assert page.evaluate("document.activeElement.matches('.editor [data-edit=part][data-field=name]')")
    assert a.errors == []


@pytest.mark.parametrize('size', [(1366, 1024), (390, 844)])
def test_a_foods_name_is_a_field_in_the_same_place_at_the_same_size(food, size):
    a, page = food(size=size)
    look = "(e) => { const s = getComputedStyle(e); return [s.fontSize, s.fontFamily, s.letterSpacing]; }"
    card = page.locator(f'.dish:has(.dn:text-is("{CABBAGE}"))')
    # Where the words start, measured from the card's own corner: opening it may scroll the page.
    within = "(e) => { const b = e.getBoundingClientRect(), c = e.closest('.dish').getBoundingClientRect(); return [b.left - c.left, b.top - c.top + parseFloat(getComputedStyle(e).paddingTop)]; }"
    folded, font = card.locator('.dn').evaluate(within), card.locator('.dn').evaluate(look)
    card.locator('[data-act=toggle]').click()
    name = page.locator(f'{OPEN} [data-edit=item][data-field=name]')
    opened, at = name.evaluate(BOX), name.evaluate(within)
    assert name.evaluate(look) == font
    assert abs(at[0] - folded[0]) <= 1 and abs(at[1] - folded[1]) <= 3
    # As big as what's in it, on as many lines: nothing of the name is out of sight.
    # (Chromium counts the display face's tall line as a few pixels of overflow; a hidden line would be 30.)
    assert name.evaluate('(e) => [e.scrollWidth <= e.clientWidth + 1, e.scrollHeight <= e.clientHeight + 6]') == [True, True]
    assert (opened['height'] > 70) == (size[0] == 390), 'two lines on a phone, one on an iPad'
    # A solid underline, like a field's: dashes mean add.
    assert name.evaluate('(e) => [getComputedStyle(e).borderBottomStyle, getComputedStyle(e).borderBottomWidth]') == ['solid', '2px']
    # It grows as it's typed in, and Enter keeps the name without adding a line.
    name.fill('Cab')
    short = name.evaluate(BOX)['width']
    name.press('End')
    page.keyboard.type('bage and more')
    # On a phone it has the whole row from the start.
    assert name.evaluate(BOX)['width'] > short + 40 or size[0] == 390
    page.keyboard.press('Enter')
    page.clock.run_for(50)
    assert [i['name'] for i in plan_of(json.loads(a.saved(page)))['items']].count('Cabbage and more') == 1
    assert page.locator(f'{OPEN} [data-act=toggle]').get_attribute('aria-label') == 'Close Cabbage and more'
    assert page.evaluate(SIDEWAYS) <= 0
    assert a.errors == []


def test_an_open_foods_header_stays_at_the_top_while_its_card_scrolls(food):
    a, page = food(CABBAGE)
    page.locator(f'{OPEN} .prow:not(.pabout)').first.click()
    page.locator(f'{OPEN} .itemacts').evaluate("(e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 300)")
    head = page.locator(f'{OPEN} .dhead').evaluate(BOX)
    assert page.evaluate('scrollY') > 200 and abs(head['top']) <= 1
    assert page.evaluate("(() => { const b = document.querySelector('.dish.open .dhead').getBoundingClientRect(); return document.elementFromPoint(b.left + 80, b.top + b.height / 2).closest('.dhead') !== null; })()")


def test_arrows_move_a_step_and_keep_the_focus(food):
    a, page = food('Roast potatoes')
    was = [s['id'] for s in saved_item(a, page, 'Roast potatoes')['parts'][0]['steps']]
    page.locator(f'{OPEN} .prow:not(.pabout)').nth(1).click()
    title = page.locator('#edTitle')
    assert title.inner_text() == 'Step 2 of the roast potatoes: Parboil'
    down = page.locator('.editor [data-act=move][data-v="1"]')
    down.click()
    assert [s['id'] for s in saved_item(a, page, 'Roast potatoes')['parts'][0]['steps']] == [was[0], was[2], was[1], was[3]]
    assert title.inner_text() == 'Step 3 of the roast potatoes: Parboil', 'still open, and renumbered'
    now = page.evaluate(ACTIVE)
    assert (now['act'], now['kind'], now['id'], now['v'], now['off']) == ('move', 'step', was[1], '1', None)
    # From the keyboard, to the end: the button turns off, keeps the focus, and does nothing more.
    page.keyboard.press('Enter')
    assert title.inner_text() == 'Step 4 of the roast potatoes: Parboil'
    now = page.evaluate(ACTIVE)
    assert (now['act'], now['v'], now['off']) == ('move', '1', 'true')
    page.keyboard.press('Enter')
    assert [s['id'] for s in saved_item(a, page, 'Roast potatoes')['parts'][0]['steps']] == [was[0], was[2], was[3], was[1]]
    assert page.locator('.editor [data-act=move][data-v="-1"]').get_attribute('aria-disabled') is None
    assert down.evaluate('(e) => getComputedStyle(e).borderTopStyle') == 'solid', 'off is not dashed'
    assert a.errors == []


def test_arrows_move_a_food_and_a_part_and_the_button_stays_under_the_finger(food):
    a, page = food(CABBAGE)
    names = lambda: [i['name'] for i in plan_of(json.loads(a.saved(page)))['items']]
    was, at = names(), names().index(CABBAGE)
    up = page.locator(f'{OPEN} .dhead [data-act=move][data-v="-1"]')
    # Scrolled down a little, so the page has somewhere to go when the card moves up.
    page.evaluate('window.scrollTo(0, 300)')
    top = up.evaluate(BOX)['top']
    page.evaluate('document.activeElement.blur()')
    up.dispatch_event('click')
    assert names().index(CABBAGE) == at - 1 and sorted(names()) == sorted(was)
    now = page.evaluate(ACTIVE)
    assert (now['act'], now['kind'], now['v']) == ('move', 'item', '-1')
    assert abs(page.locator(f'{OPEN} .dhead [data-act=move][data-v="-1"]').evaluate(BOX)['top'] - top) <= 1
    # A part moves along the tabs, and stays the chosen one.
    parts = lambda: [p['name'] for p in saved_item(a, page, CABBAGE)['parts']]
    page.locator(f'{OPEN} .prow.pabout').click()
    assert page.locator('.editor [data-act=move][data-v="-1"]').get_attribute('aria-disabled') == 'true'
    page.locator('.editor [data-act=move][data-v="1"]').click()
    assert parts() == ['Pancetta', 'Chestnuts', 'Cabbage']
    tabs = page.locator(f'{OPEN} [role=tab]')
    assert [' '.join(t.split()[:2]) for t in tabs.all_inner_texts()][:3] == ['1 Pancetta', '2 Chestnuts', '3 Cabbage']
    assert tabs.nth(1).get_attribute('aria-selected') == 'true' and page.locator('#edTitle').inner_text() == 'About the chestnuts'
    now = page.evaluate(ACTIVE)
    assert (now['act'], now['kind'], now['v']) == ('move', 'part', '1')
    assert a.errors == []


def test_a_new_oven_step_after_a_dish_starts_in_the_same_dish_until_it_has_none_before_it(food):
    a, page = food('Roast potatoes')
    page.locator(f'{OPEN} .pfoot [data-act=addstep]').click()
    assert page.evaluate(ACTIVE)['field'] == 'label', 'its name is ready to type'
    editor = page.locator('.editor')
    editor.locator('[data-field=kind]').select_option('oven')
    page.clock.run_for(50)
    cooks = editor.locator('[data-field=kitId]')
    assert cooks.input_value() == 'previous'
    assert cooks.locator('option').first.inner_text().startswith('Same dish as step 4: ')
    assert editor.locator('[data-field=needs], [data-field=minSize]').count() == 0, 'what kind and how big are the first dish\'s to say'
    steps = saved_item(a, page, 'Roast potatoes')['parts'][0]['steps']
    assert steps[4]['kitId'] == 'previous' and steps[3]['kitId'] == 'auto'
    assert 'Goes in:' in editor.inner_text()
    # Moved before the roast, the only dish before it is a saucepan, which isn't one to stay in.
    editor.locator('[data-act=move][data-v="-1"]').click()
    steps = saved_item(a, page, 'Roast potatoes')['parts'][0]['steps']
    assert [s['kind'] for s in steps][3:] == ['oven', 'oven'] and steps[3]['kitId'] == 'auto'
    assert cooks.input_value() == 'auto'
    assert cooks.locator('option').first.inner_text() == 'Placido decides'
    assert editor.locator('[data-field=needs]').count() == 1 and editor.locator('[data-field=minSize]').count() == 1
    assert a.errors == []


def test_undo_changes_puts_the_step_back_as_it_was_opened(food):
    a, page = food('Turkey')
    before = saved_item(a, page, 'Turkey')['parts'][0]['steps'][1]
    page.locator(f'{OPEN} .prow:has(.k-oven)').click()
    undo = page.locator('.editor [data-act=undochanges]')
    assert undo.get_attribute('aria-disabled') == 'true'
    undo.dispatch_event('click')
    label = page.locator('.editor [data-edit=step][data-field=label]')
    label.fill('Roast it hard')
    label.press('Tab')
    page.clock.run_for(50)
    assert undo.get_attribute('aria-disabled') is None
    page.locator('.editor [data-act=addreminder]').click()
    page.locator('.editor [data-field=tempC]').fill('230')
    page.locator('.editor [data-field=tempC]').press('Tab')
    page.clock.run_for(50)
    changed = saved_item(a, page, 'Turkey')['parts'][0]['steps'][1]
    assert (changed['label'], changed['tempC'], len(changed['reminders'])) == ('Roast it hard', 230, len(before['reminders']) + 1)
    undo.click()
    after = saved_item(a, page, 'Turkey')['parts'][0]['steps'][1]
    strip = lambda s: {k: v for k, v in s.items() if k != 'lastPlacement'}
    assert strip(after) == strip(before)
    assert label.input_value() == before['label'] and undo.get_attribute('aria-disabled') == 'true'
    assert page.evaluate(ACTIVE)['act'] == 'undochanges', 'the focus stays on it'
    assert a.errors == []


def test_add_a_part_on_a_food_of_one_part_adds_a_second_and_opens_its_about_with_the_cursor_in_its_name(food):
    a, page = food('Roast potatoes')
    before = saved_item(a, page, 'Roast potatoes')['parts']
    assert len(before) == 1 and page.locator(f'{OPEN} [role=tab]').count() == 0
    assert page.locator(f'{OPEN} .itemacts [data-act=addpart]').inner_text() == '+ Add a part'
    assert page.locator('[data-act=split]').count() == 0 and 'Split into parts' not in page.locator('#v-food').inner_text()
    page.locator(f'{OPEN} .itemacts [data-act=addpart]').click()
    page.clock.run_for(50)
    # Two tabs, the new part's chosen, its About open and the cursor in its name.
    tabs = page.locator(f'{OPEN} [role=tab]')
    assert tabs.count() == 2 and [t.get_attribute('aria-selected') for t in tabs.all()] == ['false', 'true']
    assert page.locator('.editor.about').count() == 1
    parts = saved_item(a, page, 'Roast potatoes')['parts']
    assert page.evaluate("document.activeElement.matches('.editor [data-edit=part][data-field=name]')")
    assert page.evaluate('document.activeElement.dataset.id') == parts[1]['id']
    # The steps the food had are its first part, as they were, with no name; the new part has one empty step.
    strip = lambda part: {**part, 'steps': [{k: v for k, v in s.items() if k != 'lastPlacement'} for s in part['steps']]}
    assert strip(parts[0]) == strip(before[0]) and parts[0]['name'] == '' and len(parts[0]['steps']) == 4
    assert parts[1]['name'] == '' and len(parts[1]['steps']) == 1
    page.keyboard.type('Gravy')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert [p['name'] for p in saved_item(a, page, 'Roast potatoes')['parts']] == ['', 'Gravy']
    assert tabs.nth(1).locator('.tname').inner_text() == 'Gravy'
    # The button follows the tabs now, where it is for any food with parts, and adds a third.
    assert page.locator(f'{OPEN} .itemacts [data-act=addpart]').count() == 0
    page.locator(f'{OPEN} .ptabadd [data-act=addpart]').click()
    page.clock.run_for(50)
    assert tabs.count() == 3 and page.evaluate("document.activeElement.matches('.editor [data-edit=part][data-field=name]')")
    # "+ Add a finishing step" follows the tabs too, and opens the new step in a last tab.
    page.locator(f'{OPEN} .ptabadd [data-act=addstep]').click()
    assert page.locator(f'{OPEN} [role=tab]').count() == 4
    assert page.locator(f'{OPEN} [role=tab]').last.get_attribute('aria-selected') == 'true'
    assert page.locator('#edTitle').inner_text().startswith('Step 1 of finishing')
    assert page.locator(f'{OPEN} .ptabadd [data-act=addstep]').count() == 0
    assert a.errors == []


@pytest.mark.parametrize('which', ['first', 'last'])
def test_each_add_a_food_adds_one_food_at_the_end_with_its_name_ready(food, which):
    a, page = food()
    buttons = page.locator('#v-food [data-act=additem]')
    assert buttons.count() == 2 and [b.inner_text() for b in buttons.all()] == ['+ Add a food', '+ Add a food']
    # The first is in the menu's heading, the second after the last food and before the jobs.
    boxes = [b.evaluate(BOX) for b in buttons.all()]
    assert boxes[0]['bottom'] <= page.locator('.dish').first.evaluate(BOX)['top'] and boxes[1]['top'] >= page.locator('.dish').last.evaluate(BOX)['bottom']
    assert boxes[1]['bottom'] <= page.locator('[data-act=addjob]').evaluate(BOX)['top'] and boxes[1]['left'] == page.locator('.dish').last.evaluate(BOX)['left']
    count = len(plan_of(json.loads(a.saved(page)))['items'])
    getattr(buttons, which).click()
    page.clock.run_for(50)
    items = plan_of(json.loads(a.saved(page)))['items']
    assert len(items) == count + 1 and items[-1]['name'] == 'New food'
    assert page.evaluate(ACTIVE)['field'] == 'name' and page.evaluate('document.activeElement.dataset.id') == items[-1]['id']
    assert page.locator('#v-food [data-act=additem]').count() == 2
    assert a.errors == []


def test_a_pinned_step_is_a_link_in_the_verdict_that_opens_it(food):
    def pin(doc):
        next(s for s in item_of(doc, 'Sprouts')['parts'][0]['steps'] if s['kind'] == 'oven')['kitId'] = 'enamel'
    a, page = food(change=pin)
    verdict = page.locator('.says.verdict')
    said = ' '.join(verdict.inner_text().split())
    assert 'One is pinned: Sprouts, roast is staying in enamel tray.' in said and 'nothing clashes' in said
    assert page.locator('.says').count() == 1, 'one bubble'
    verdict.locator('[data-act=open]').click()
    assert page.locator(f'{OPEN} .dn').get_attribute('data-value') == 'Sprouts'
    assert page.locator('#edTitle').inner_text() == 'Step 2 of the sprouts: Roast'
    assert page.evaluate(ACTIVE)['act'] == 'open' and page.evaluate("document.activeElement.matches('.prow[aria-expanded=true]')")
    box = page.locator('.editor').evaluate(BOX)
    assert box['top'] >= 0 and box['bottom'] <= 1024 + 1, 'the editor is brought into sight'
    page.evaluate('window.scrollTo(0, 0)')
    verdict.locator('[data-act=autoall]').click()
    assert verdict.locator('.pins').count() == 0
    assert next(s for s in saved_item(a, page, 'Sprouts')['parts'][0]['steps'] if s['kind'] == 'oven')['kitId'] == 'auto'
    assert a.errors == []


def test_a_jobs_course_is_picked_in_the_table_and_a_bare_cross_removes_it(food):
    a, page = food()
    jobs = lambda: plan_of(json.loads(a.saved(page)))['jobs']
    first = page.locator('.jobs tbody tr').first
    name = jobs()[0]['name']
    pick = first.locator('[data-field=courseId]')
    assert pick.locator('option').all_inner_texts() == ['Whichever is next', 'Main', 'Pudding'] and pick.input_value() == ''
    pick.select_option('pud')
    page.clock.run_for(50)
    assert jobs()[0]['courseId'] == 'pud'
    pick.select_option('')
    page.clock.run_for(50)
    assert 'courseId' not in jobs()[0]
    cross = first.locator('td.x button')
    assert cross.inner_text().strip() == '✕' and cross.get_attribute('aria-label') == f'Remove “{name}”'
    cross.click()
    page.locator('.modal [data-act=delyes]').click()
    assert name not in [j['name'] for j in jobs()]
    assert a.errors == []


# 1366 is the iPad, where the card is as wide as it gets. At 1180 the card is narrower and the tabs have to give way.
@pytest.mark.parametrize('width', [1366, 1180])
def test_at_1366_wide_four_tabs_and_the_add_button_fit_and_the_strip_does_not_scroll(food, width):
    a, page = food(CABBAGE, size=(width, 1024))
    strip, tabs = page.locator(f'{OPEN} .ptabs'), page.locator(f'{OPEN} [role=tab]')
    assert tabs.count() == 4, 'three parts and the finishing steps'
    assert strip.evaluate('(e) => e.scrollWidth - e.clientWidth') <= 0, 'the tabs give way before the strip scrolls'
    within, add = strip.evaluate(BOX), page.locator(f'{OPEN} [data-act=addpart]').evaluate(BOX)
    assert add['right'] <= within['right'] and add['left'] >= within['left'], '"+ Add a part" ends inside the strip'
    widths = [tabs.nth(i).evaluate(BOX)['width'] for i in range(4)]
    assert all(216 <= w <= 248 for w in widths) and max(widths) - min(widths) < 1, widths
    assert width > 1300 or max(widths) < 248, 'narrower than they like to be, before the strip scrolls'
    last = tabs.last.evaluate(BOX)
    assert last['right'] <= add['left'], 'and no tab lies under it'
    assert a.errors == []


# Where each dot in a row sits, beside the words before it: a dot in the text itself, and one drawn between two details.
DOTS = """(row) => {
  const top = (r) => Math.round(r.top), out = { lines: 0, apart: [] };
  const words = row.querySelector('.rtext');
  out.lines = new Set([...words.querySelectorAll('.rn, .rmins, .rd')].flatMap((e) => [...e.getClientRects()].map(top))).size;
  const walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    for (let i = n.data.indexOf('·'); i > -1; i = n.data.indexOf('·', i + 1)) {
      let j = i - 1;
      while (j >= 0 && /\\s/.test(n.data[j])) j--;
      if (j < 0) { out.apart.push('a dot starts its text: ' + n.data); continue; }
      const at = (k) => { const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + 1); return top(r.getClientRects()[0]); };
      if (at(i) !== at(j)) out.apart.push(n.data);
    }
  }
  const drawn = (e) => getComputedStyle(e, '::before').content.includes('·') && getComputedStyle(e).display !== 'none';
  for (const e of words.querySelectorAll('.rds, .rd')) {
    if (!drawn(e) || getComputedStyle(e).display === 'block') continue;
    let before = e.previousElementSibling;
    while (before && !before.getClientRects().length) before = before.previousElementSibling;
    if (!before) { out.apart.push('a dot with nothing before it: ' + e.textContent); continue; }
    if (top(e.getClientRects()[0]) !== top([...before.getClientRects()].at(-1))) out.apart.push(before.textContent + ' | ' + e.textContent);
  }
  return out;
}"""


@pytest.mark.parametrize('size, opened', [((1366, 1024), True), ((1366, 1024), False), ((390, 844), False), ((320, 700), False)])
def test_a_dot_in_a_steps_row_stays_with_the_words_before_it_when_the_row_wraps(food, size, opened):
    def long_names(doc):
        for x in doc['kit']:
            x['name'] = 'MC 42 shallow (1) ' + x['name']
        for item in plan_of(doc)['items']:
            for part in item['parts']:
                for i, s in enumerate(part['steps']):
                    s['reminders'] = s.get('reminders') or [{'id': f"r-{s['id']}", 'label': 'Shake the tray and turn each one over', 'afterMins': 5}]
                    # A first step can't start early here, so a by-hand one has its reminder as its only detail.
                    if i: s['earliestFrom'] = '09:00'
                    else: s.pop('earliestFrom', None)
    a, page = food('Roast potatoes', 'Turkey', 'Sprouts', CABBAGE, size=size, change=long_names)
    if opened: page.locator(f'{OPEN} .prow:not(.pabout)').first.click()
    rows = page.locator(f'{OPEN} .prow:not(.pabout)')
    found = [rows.nth(i).evaluate(DOTS) for i in range(rows.count())]
    assert len(found) >= 8 and sum(1 for f in found if f['lines'] > 1) >= 3, 'some rows wrap, or this proves nothing'
    assert [f['apart'] for f in found if f['apart']] == []
    assert a.errors == []


@pytest.mark.parametrize('width', [900, 1366])
@pytest.mark.parametrize('kind', ['about', 'step'])
def test_from_900_wide_the_open_row_runs_into_its_editor(food, width, kind):
    """The open row is joined to its editor: its box reaches the editor, over the gap between the two columns. It is a
    button the width of its column, so only its right edge is anywhere else than a shut row's."""
    a, page = food(CABBAGE, size=(width, 1100))
    row = page.locator(f'{OPEN} .prow.pabout' if kind == 'about' else f'{OPEN} .prow:not(.pabout)').first
    row.click()
    assert row.get_attribute('aria-expanded') == 'true'
    box, pbox, editor = row.evaluate(BOX), row.locator('.pbox').evaluate(BOX), page.locator('.editor').evaluate(BOX)
    assert pbox['right'] >= editor['left'], f'the open row stops {editor["left"] - pbox["right"]}px short of its editor'
    assert pbox['right'] <= editor['left'] + 4, 'and goes no further than the editor\'s own edge'
    assert page.evaluate(SIDEWAYS) <= 0 and page.evaluate('scrollX') == 0, 'the page never scrolls sideways'
    # Held at its column's width, as a shut row is, it is the same on its left, its top and its bottom.
    held = page.add_style_tag(content='.editing .prow.is-open { width: 100% !important; }')
    narrow, shut = row.evaluate(BOX), page.locator(f'{OPEN} .prow:not(.is-open)').first.evaluate(BOX)
    held.evaluate('(e) => e.remove()')
    assert [narrow[k] for k in ('left', 'top', 'bottom')] == [box[k] for k in ('left', 'top', 'bottom')]
    assert narrow['right'] == shut['right'] and abs(box['left'] - shut['left']) < 0.01 and box['right'] > shut['right']
    # It lies over the editor where the two meet, so the editor cuts neither it nor its focus ring.
    row.focus()
    over = "([x, y]) => document.elementFromPoint(x, y)?.closest('.prow, .editor')?.className"
    assert 'is-open' in page.evaluate(over, [box['right'] - 1, (box['top'] + box['bottom']) / 2])
    assert row.evaluate("(e) => getComputedStyle(e).zIndex") == '1' and page.locator('.editor').evaluate("(e) => getComputedStyle(e).zIndex") == 'auto'
    assert a.errors == []


@pytest.mark.parametrize('width', [820, 390])
def test_below_900_wide_the_editor_opens_under_its_row_and_tabs_scroll_in_their_strip(food, width):
    a, page = food(CABBAGE, size=(width, 1100))
    row = page.locator(f'{OPEN} .prow:not(.pabout)').first
    row.click()
    rows, editor = row.evaluate(BOX), page.locator('.editor').evaluate(BOX)
    assert abs(editor['top'] - rows['bottom']) <= 2 and abs(editor['left'] - rows['left']) <= 1 and abs(editor['right'] - rows['right']) <= 1
    strip = page.locator(f'{OPEN} .ptabs')
    assert strip.evaluate('(e) => e.scrollWidth > e.clientWidth'), 'four tabs are wider than the card'
    assert page.evaluate(SIDEWAYS) <= 0, 'and the page itself never scrolls sideways'
    # The last tab is reached by scrolling the strip, or from the keyboard, and the page stays where it is.
    page.locator(f'{OPEN} [role=tab]').first.focus()
    page.keyboard.press('End')
    last = page.locator(f'{OPEN} [role=tab]').last
    assert last.get_attribute('aria-selected') == 'true'
    box, within = last.evaluate(BOX), strip.evaluate(BOX)
    assert box['left'] >= within['left'] - 1 and box['right'] <= within['right'] + 1, 'the chosen tab is in sight'
    assert page.evaluate(SIDEWAYS) <= 0 and page.evaluate('scrollX') == 0
    assert a.errors == []


def test_a_field_in_the_editor_keeps_the_cursor_while_its_change_is_drawn(food):
    """Changing the kind of step redraws the whole editor: the field that did it is still the one with the focus."""
    a, page = food('Roast potatoes')
    page.locator(f'{OPEN} .prow:not(.pabout)').first.click()
    kind = page.locator('.editor [data-field=kind]')
    kind.focus()
    kind.select_option('hob')
    page.clock.run_for(50)
    assert page.evaluate(ACTIVE)['field'] == 'kind'
    assert page.locator('.editor .gname').all_inner_texts() == ['WHAT', 'HOB', 'KIT'] or [x.upper() for x in page.locator('.editor .gname').all_inner_texts()] == ['WHAT', 'HOB', 'KIT']
    takes = page.locator('.editor [data-field=mins]')
    takes.click()
    takes.press('End')
    page.keyboard.type('5')
    typed = takes.input_value()
    page.clock.run_for(31_000)
    assert takes.input_value() == typed and page.evaluate(ACTIVE)['field'] == 'mins'
    assert a.errors == []


def test_a_hob_steps_zone_and_pan_are_left_to_placido_and_the_result_line_says_where_it_goes(food):
    """"Which zone" and "Cooks in" each redraw the editor: the field stays the one with the focus, "At least" comes and
    goes with "Placido decides", and "Goes on" says his choice."""
    a, page = food('Roast potatoes')
    page.locator(f'{OPEN} .prow:has(.k-hob)').first.click()
    editor = page.locator('.editor')
    zone, pan, least = (editor.locator(f'[data-field={f}]') for f in ('hobZoneId', 'kitId', 'minSize'))
    goes = lambda: ' '.join(editor.locator('.goes').inner_text().split())
    step = lambda: saved_item(a, page, 'Roast potatoes')['parts'][0]['steps'][1]
    assert zone.locator('option').all_inner_texts()[:2] == ['Placido decides', 'Zone 1 (high)']
    assert pan.locator('option').all_inner_texts()[:2] == ['Nothing', 'Placido decides']
    assert zone.input_value() == 'auto' and least.count() == 0
    assert goes().endswith('Goes on: Zone 1, in the big saucepan')
    # A zone by hand is where it goes.
    zone.focus()
    zone.select_option('z4')
    page.clock.run_for(50)
    assert page.evaluate(ACTIVE)['field'] == 'hobZoneId'
    assert goes().endswith('Goes on: Zone 4, in the big saucepan') and step()['hobZoneId'] == 'z4'
    # Both left to him: "At least" shows, on Small, and the line says the zone and the pan he chose.
    zone.select_option('auto')
    page.clock.run_for(50)
    pan.focus()
    pan.select_option('auto')
    page.clock.run_for(50)
    assert page.evaluate(ACTIVE)['field'] == 'kitId'
    assert least.count() == 1 and least.input_value() == 'small'
    assert editor.locator('.gname').last.locator('xpath=..').locator('[data-field]').evaluate_all('(els) => els.map((e) => e.dataset.field)') == ['kitId', 'minSize']
    said = goes()
    assert said.endswith('Goes on: Zone 1, in the big saucepan'), said
    saved = step()
    assert [saved['hobZoneId'], saved['kitId'], saved['minSize'], saved['lastPlacement']] == ['auto', 'auto', 'small', 'z1||bigpan']
    # The row above the editor says the same.
    assert 'Zone 1 · big saucepan' in ' '.join(page.locator(f'{OPEN} .prow:has(.k-hob)').first.inner_text().split())
    # A field typed in keeps its text and the focus through a redraw, with "At least" beside it.
    takes = editor.locator('[data-field=mins]')
    takes.click()
    takes.press('End')
    page.keyboard.type('5')
    typed = takes.input_value()
    page.clock.run_for(31_000)
    assert takes.input_value() == typed and page.evaluate(ACTIVE)['field'] == 'mins'
    # With nothing to cook in, "At least" goes and the line is the zone alone.
    pan.select_option('')
    page.clock.run_for(50)
    assert least.count() == 0 and goes().endswith('Goes on: Zone 1')
    assert a.errors == []


@pytest.mark.parametrize('size', [(1366, 1024), (390, 844)], ids=['1366', '390'])
def test_needed_for_is_set_on_a_parts_about_and_its_tab_follows(food, size):
    """The chestnuts, needed for serving and ready 30 minutes early, become needed for the cabbage's steam."""
    a, page = food(CABBAGE, size=size)
    chestnuts = lambda: saved_item(a, page, CABBAGE)['parts'][0]
    steam = saved_item(a, page, CABBAGE)['parts'][2]['steps'][1]
    tab = page.locator(f'{OPEN} [role=tab]').first.locator('.tw')
    assert tab.inner_text() == '13:35 → 13:55' and 'neededFor' not in chestnuts()
    page.locator(f'{OPEN} .prow.pabout').click()
    picker = page.locator('.editor.about select[data-field=neededFor]')
    assert [o.inner_text() for o in picker.locator('option').all()] == ['Serving', 'Pancetta: fry until crisp', 'Cabbage: shred', 'Cabbage: steam']
    assert picker.evaluate('(e) => e.selectedOptions[0].textContent') == 'Serving'
    early = page.locator('.editor.about label:has([data-field=readyEarlyMins])')
    assert early.inner_text().strip() == 'Required this many mins before serving'
    # The list has a row to itself, as wide as the fields are together; on a phone every field has one.
    grid, row, name = page.locator('.editor.about .g2').evaluate(BOX), page.locator('.editor.about label.wide').evaluate(BOX), page.locator('.editor.about label:has([data-field=name])').evaluate(BOX)
    assert abs(row['width'] - grid['width']) <= 1 and row['top'] >= name['bottom'] and row['bottom'] <= early.evaluate(BOX)['top']
    assert (abs(name['width'] - grid['width']) <= 1) == (size[0] == 390), 'the name shares its row but on a phone'

    picker.focus()
    picker.select_option(label='Cabbage: steam')
    page.clock.run_for(50)
    assert chestnuts()['neededFor'] == {'stepId': steam['id']}
    # The steam starts at 14:15: the chestnuts are ready 30 minutes before, and their 20 minutes start at 13:25.
    assert tab.inner_text() == '13:25 → 13:45'
    assert early.inner_text().strip() == 'Required this many mins before it’s needed'
    assert picker.evaluate('(e) => e.selectedOptions[0].textContent') == 'Cabbage: steam'
    assert page.evaluate("document.activeElement.matches('.editor.about select[data-field=neededFor]')"), 'the list keeps the focus'
    assert page.locator(f'{OPEN} .prow.pabout .rd').inner_text().replace('\xa0', ' ').startswith('Needed for cabbage: steam · Ready 30 mins early · holds 60')
    assert page.evaluate(SIDEWAYS) == 0

    # "Undo changes" puts it back, and so does choosing "Serving".
    page.locator('.editor [data-act=undochanges]').click()
    page.clock.run_for(50)
    assert 'neededFor' not in chestnuts() and tab.inner_text() == '13:35 → 13:55'
    picker.select_option(label='Cabbage: steam')
    page.clock.run_for(50)
    assert tab.inner_text() == '13:25 → 13:45'
    picker.select_option(label='Serving')
    page.clock.run_for(50)
    assert 'neededFor' not in chestnuts() and tab.inner_text() == '13:35 → 13:55'
    assert early.inner_text().strip() == 'Required this many mins before serving'
    assert a.errors == []


def test_removing_the_step_a_part_is_needed_for_puts_the_part_back_on_serving(food):
    def needed(doc):
        parts = item_of(doc, CABBAGE)['parts']
        parts[0]['neededFor'] = {'stepId': parts[2]['steps'][1]['id']}
    a, page = food(CABBAGE, change=needed)
    tabs = page.locator(f'{OPEN} [role=tab]')
    assert tabs.first.locator('.tw').inner_text() == '13:25 → 13:45'
    tabs.nth(2).click()
    page.locator(f'{OPEN} .prow:not(.pabout)').nth(1).click()
    page.locator('.editor [data-act=del][data-kind=step]').click()
    page.locator('.modal [data-act=delyes]').click()
    page.clock.run_for(50)
    saved = saved_item(a, page, CABBAGE)
    assert len(saved['parts'][2]['steps']) == 1 and 'neededFor' not in saved['parts'][0]
    assert tabs.first.locator('.tw').inner_text() == '13:35 → 13:55'
    tabs.first.click()
    assert page.locator(f'{OPEN} .prow.pabout .rd').inner_text().startswith('Ready 30 mins early')
    assert a.errors == []


def test_undo_changes_after_removing_a_reminder_puts_back_the_part_that_was_needed_for_it(food):
    """The chestnuts are needed for the steam's "Stir" reminder. Removing the reminder says so, and puts them on
    serving; "Undo changes" in the steam's editor brings back the reminder and what the chestnuts were needed for."""
    def needed(doc):
        parts = item_of(doc, CABBAGE)['parts']
        parts[2]['steps'][1]['reminders'] = [{'id': 'stir', 'label': 'Stir', 'afterMins': 5, 'everyMins': None}]
        parts[0]['neededFor'] = {'stepId': parts[2]['steps'][1]['id'], 'reminderId': 'stir'}
    a, page = food(CABBAGE, change=needed)
    tabs = page.locator(f'{OPEN} [role=tab]')
    chestnuts = lambda: saved_item(a, page, CABBAGE)['parts'][0]
    steam = lambda: saved_item(a, page, CABBAGE)['parts'][2]['steps'][1]
    need = chestnuts()['neededFor']
    assert tabs.first.locator('.tw').inner_text() == '13:30 → 13:50'
    tabs.nth(2).click()
    page.locator(f'{OPEN} .prow:not(.pabout)').nth(1).click()
    undo = page.locator('.editor [data-act=undochanges]')
    assert undo.get_attribute('aria-disabled') == 'true'
    page.locator('.editor [data-act=del][data-kind=reminder]').click()
    said = ' '.join(page.locator('.modal').inner_text().split())
    assert 'The chestnuts are needed for it, and will be needed for serving instead.' in said
    page.locator('.modal [data-act=delyes]').click()
    page.clock.run_for(50)
    assert steam()['reminders'] == [] and 'neededFor' not in chestnuts()
    assert tabs.first.locator('.tw').inner_text() == '13:35 → 13:55'
    assert undo.get_attribute('aria-disabled') is None
    undo.click()
    page.clock.run_for(50)
    assert [r['id'] for r in steam()['reminders']] == ['stir'] and chestnuts()['neededFor'] == need
    assert tabs.first.locator('.tw').inner_text() == '13:30 → 13:50'
    assert undo.get_attribute('aria-disabled') == 'true', 'nothing is left to undo'
    # A step nothing is needed for asks as it always did.
    page.locator(f'{OPEN} .prow:not(.pabout)').first.click()
    page.locator('.editor [data-act=del][data-kind=step]').click()
    assert 'needed for' not in page.locator('.modal').inner_text()
    assert a.errors == []


def test_a_part_is_removed_from_the_foot_of_its_steps_and_the_tab_before_it_takes_the_focus(food):
    """The removal asks first and names what goes. After it the tab before is chosen and has the focus, nothing that
    went is still open, and with no tabs left the focus is on the food's own button."""
    a, page = food(CABBAGE, 'Turkey')
    card, box = page.locator(f'{OPEN}:has(.dn[data-value="{CABBAGE}"])'), page.locator('#modalBox')
    tabs, remove = card.locator('[role=tab]'), card.locator('.pfoot [data-act=del]')
    ids = tabs.evaluate_all('(els) => els.map((e) => e.dataset.id)')
    said = lambda: ' '.join(box.inner_text().split())
    chosen = lambda: tabs.evaluate_all("(els) => els.findIndex((e) => e.getAttribute('aria-selected') === 'true')")
    parts = lambda: [p['id'] for p in saved_item(a, page, CABBAGE)['parts']]
    def focused():
        now = page.evaluate(ACTIVE)
        return now['role'] or now['act'], now['id']
    # The third part, with one of its steps open.
    tabs.nth(2).click()
    card.locator('.prow:not(.pabout)').first.click()
    assert page.locator('.editor').count() == 1 and remove.inner_text() == '✕ Remove this part'
    remove.click()
    assert said().startswith(f'Remove the Cabbage part of {CABBAGE}? All its steps go with it.')
    # "Keep it" keeps it, and gives the focus back to the removal.
    box.locator('[data-act=close]').click()
    assert parts() == ids[:3] and focused() == ('del', ids[2]) and page.locator('.editor').count() == 1
    remove.click()
    box.locator('[data-act=delyes]').click()
    assert parts() == ids[:2] and tabs.count() == 3
    assert chosen() == 1 and focused() == ('tab', ids[1]), 'the tab before it is chosen and has the focus'
    assert page.locator('.editor').count() == 0, 'its open step went with it'
    # With its About open, the removal is the editor's alone. The first part has no tab before it: the next takes its place.
    tabs.first.click()
    card.locator('.prow.pabout').click()
    assert remove.count() == 0
    card.locator('.editor [data-act=del][data-kind=part]').click()
    box.locator('[data-act=delyes]').click()
    assert parts() == ids[1:2] and tabs.count() == 2 and page.locator('.editor').count() == 0
    assert chosen() == 0 and focused() == ('tab', ids[1])
    # The finishing steps go all at once, from the same place. No tabs are left, so the food's own button has the focus.
    tabs.last.click()
    assert remove.inner_text() == '✕ Remove the finishing steps'
    remove.click()
    assert said().startswith(f'Remove the finishing steps of {CABBAGE}? “Finish and serve” has 1 step, and it goes.')
    box.locator('[data-act=delyes]').click()
    item = saved_item(a, page, CABBAGE)
    assert item['finish'] is None and parts() == ids[1:2] and tabs.count() == 0
    assert focused() == ('toggle', item['id'])
    # A food's only part has no removal of its own: the food's is the one there is.
    assert remove.count() == 0 and card.locator('[data-act=del]').all_inner_texts() == [f'✕ Remove {CABBAGE} from the menu']
    # The last finishing step, removed from its own editor, takes the finishing steps and their tab with it in the same way.
    turkey = page.locator(f'{OPEN}:has(.dn[data-value="Turkey"])')
    turkey.locator('[role=tab]').last.click()
    turkey.locator('.prow:not(.pabout)').click()
    page.locator('.editor [data-act=del][data-kind=step]').click()
    box.locator('[data-act=delyes]').click()
    item = saved_item(a, page, 'Turkey')
    assert item['finish'] is None and turkey.locator('[role=tab]').count() == 0 and page.locator('.editor').count() == 0
    assert focused() == ('toggle', item['id'])
    assert a.errors == []


def test_the_parts_removal_and_the_foods_are_apart_on_a_phone_and_on_one_row_with_add_a_step_with_room(food):
    a, page = food('Turkey', CABBAGE, size=(390, 844))
    card, cabbage = page.locator(f'{OPEN}:has(.dn[data-value="Turkey"])'), page.locator(f'{OPEN}:has(.dn[data-value="{CABBAGE}"])')
    card.locator('[role=tab]').last.click()
    boxes = lambda c=card: [c.locator(sel).evaluate(BOX) for sel in ('.panel', '.pfoot [data-act=addstep]', '.pfoot [data-act=del]', '.itemacts [data-act=del]')]
    panel, add, part, whole = boxes()
    # At 390 wide: inside the panel, on a line of its own that it starts; the food's is under the panel and ends its line.
    assert part['top'] >= add['bottom'] and part['left'] == add['left'] and part['bottom'] < panel['bottom']
    assert whole['top'] > panel['bottom'] and whole['left'] > part['left'] + 50 and abs(whole['right'] - panel['right']) <= 1
    # A long name wraps the food's removal onto two lines. Each ends at the right, and the last starts well in from the left.
    panel, add, part, whole = boxes(cabbage)
    assert part['top'] >= add['bottom'] and part['left'] == add['left'] and part['bottom'] < panel['bottom'] < whole['top']
    words = cabbage.locator('.itemacts [data-act=del]').evaluate(
        '(e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].map((x) => [x.top, x.left, x.right]); }')
    tops = [t for i, t in enumerate(sorted(x[0] for x in words)) if i == 0 or t - sorted(x[0] for x in words)[i - 1] >= 8]
    lines = [(min(x[1] for x in words if 0 <= x[0] - t < 8), max(x[2] for x in words if 0 <= x[0] - t < 8)) for t in tops]
    assert len(lines) == 2, lines
    assert all(abs(right - panel['right']) <= 1 for left, right in lines), lines
    assert lines[-1][0] > part['left'] + 50, lines
    assert page.evaluate(SIDEWAYS) == 0
    # With room it is on the row with "+ Add a step", straight after the ready time, on the left. The food's ends at the right.
    for width in (1366, 820):
        page.set_viewport_size({'width': width, 'height': 1024})
        panel, add, part, whole = boxes()
        ready = card.locator('.pfoot .pready').evaluate(BOX)
        assert abs((part['top'] + part['bottom']) / 2 - (add['top'] + add['bottom']) / 2) <= 1, 'on the row with "+ Add a step"'
        assert add['right'] < ready['left'] and 0 < part['left'] - ready['right'] <= 24, (width, ready, part)
        assert part['left'] < (panel['left'] + panel['right']) / 2 and part['bottom'] < panel['bottom'] < whole['top'], (width, part, panel)
        assert abs(whole['right'] - panel['right']) <= 1 and panel['right'] - part['right'] > 100, (width, whole, part)
    page.set_viewport_size({'width': 1366, 'height': 1024})
    # Beside an open editor the foot is a column under the rows, and the removal is in it.
    card.locator('.prow:not(.pabout)').first.click()
    panel, add, part, whole = boxes()
    assert part['top'] >= add['bottom'] and part['left'] == add['left'] and part['right'] < card.locator('.editor').evaluate(BOX)['left']
    assert a.errors == []


def test_a_press_on_the_title_of_a_parts_about_puts_the_cursor_in_its_name_with_the_name_selected(food):
    a, page = food(CABBAGE, 'Sprouts')
    cabbage, sprouts = page.locator(f'{OPEN}:has(.dn[data-value="{CABBAGE}"])'), page.locator(f'{OPEN}:has(.dn[data-value="Sprouts"])')
    title = page.locator('#edTitle')
    button = title.locator('button')
    in_name = "document.activeElement.matches('.editor [data-edit=part][data-field=name]')"
    selected = '[document.activeElement.selectionStart, document.activeElement.selectionEnd]'
    cabbage.locator('.prow.pabout').click()
    # Still the editor's heading, with the button inside it.
    assert title.evaluate('(e) => e.tagName') == 'H4' and page.get_by_role('heading', name='About the chestnuts', exact=True).count() == 1
    assert button.inner_text() == 'About the chestnuts' and button.locator('.editable').inner_text() == 'chestnuts'
    # The name is underlined as the chosen tab's is: solid, 2 px, in the edge colour. Never dashed.
    line = '(e) => { const s = getComputedStyle(e); return [s.borderBottomStyle, s.borderBottomWidth, s.borderBottomColor]; }'
    under = button.locator('.editable').evaluate(line)
    assert under[:2] == ['solid', '2px'] and under == cabbage.locator('.tname.editable').evaluate(line)
    assert button.evaluate(BOX)['height'] >= 48
    button.click()
    page.clock.run_for(50)
    assert page.evaluate(in_name) and page.evaluate(selected) == [0, len('Chestnuts')]
    # And again with the cursor already in the name, at its end.
    page.keyboard.press('End')
    assert page.evaluate(selected) == [len('Chestnuts')] * 2
    button.click()
    page.clock.run_for(50)
    assert page.evaluate(in_name) and page.evaluate(selected) == [0, len('Chestnuts')]
    page.keyboard.type('Nuts')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert saved_item(a, page, CABBAGE)['parts'][0]['name'] == 'Nuts' and title.inner_text() == 'About the nuts'
    # From the keyboard.
    button.focus()
    page.keyboard.press('Enter')
    page.clock.run_for(50)
    assert page.evaluate(in_name) and page.evaluate(selected) == [0, len('Nuts')]
    # With no Name field the title is plain words: the finishing steps, and a food's only part.
    cabbage.locator('[role=tab]').last.click()
    cabbage.locator('.prow.pabout').click()
    assert title.inner_text() == 'About finishing' and button.count() == 0
    sprouts.locator('.prow.pabout').click()
    assert title.inner_text() == 'About the sprouts' and button.count() == 0 and page.locator('.editor [data-field=name]').count() == 0
    # "+ Add a part" still opens with the cursor in an empty Name that shows its example, under a title that goes to it.
    sprouts.locator('.itemacts [data-act=addpart]').click()
    page.clock.run_for(50)
    assert page.evaluate(in_name) and page.evaluate('[document.activeElement.value, document.activeElement.placeholder]') == ['', 'e.g. chestnuts']
    assert button.inner_text() == 'About the sprouts'
    page.keyboard.type('Bacon')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert [p['name'] for p in saved_item(a, page, 'Sprouts')['parts']] == ['', 'Bacon'] and title.inner_text() == 'About the bacon'
    assert a.errors == []


def test_a_press_on_the_title_of_a_parts_about_leaves_the_undo_line_where_it_is(app, calm):
    calm['ui']['openItems'] = {item_of(calm, CABBAGE)['id']: True}
    a = app(calm, at=ON_THE_DAY)
    page = a.open('#plan')
    page.locator('[data-act=stop]:not([disabled]):not(.on)').first.click()
    bar = lambda: ' '.join(page.locator('#undoBar').inner_text().split())
    said = bar()
    assert page.locator('#undoBar [data-act=undo]').count() == 1 and 'Undo' in said
    page.evaluate("location.hash = '#food'")
    page.locator(f'{OPEN} .prow.pabout').click()
    assert bar() == said
    # The press changes nothing in the plan, so it ends neither the Undo line nor what Placido has proposed.
    page.locator('#edTitle button').click()
    page.clock.run_for(50)
    assert page.evaluate("document.activeElement.matches('.editor [data-edit=part][data-field=name]')")
    assert bar() == said and page.locator('#undoBar [data-act=undo]').count() == 1
    assert a.errors == []


def test_an_editors_foot_has_its_removal_at_the_left_end_and_done_last_at_the_right_end_also_when_it_wraps(food):
    a, page = food('Turkey', 'Sprouts')
    turkey, sprouts = page.locator(f'{OPEN}:has(.dn[data-value="Turkey"])'), page.locator(f'{OPEN}:has(.dn[data-value="Sprouts"])')
    foot, buttons = page.locator('.editor .edacts'), page.locator('.editor .edacts button')
    def laid_out():
        box, each = foot.evaluate(BOX), buttons.evaluate_all(f'(els) => els.map({BOX})')
        # In the order they're read, which is the order Tab takes them: each is to the right of the one before, or on a lower line.
        for before, after in zip(each, each[1:]):
            assert after['left'] >= before['right'] or after['top'] >= before['bottom'], (before, after)
        assert abs(each[-1]['right'] - box['right']) <= 1 and abs(each[-1]['bottom'] - box['bottom']) <= 1, '"Done" is last and on the right'
        return box, each
    turkey.locator('.prow:has(.k-oven)').click()
    assert buttons.evaluate_all('(els) => els.map((e) => e.dataset.act)') == ['del', 'undochanges', 'addreminder', 'done']
    assert foot.locator('[tabindex]').count() == 0 and buttons.last.evaluate("(e) => e.matches('.btn.primary')")
    box, each = laid_out()
    assert abs(each[0]['left'] - box['left']) <= 1 and len({b['top'] + b['height'] / 2 for b in each}) == 1, 'one line, the removal at its left end'
    assert each[1]['left'] - each[0]['right'] > 100, 'the removal stands apart from the rest'
    assert [round(after['left'] - before['right']) for before, after in zip(each[1:], each[2:])] == [16, 16], 'the rest are 16 px apart'
    # The About of a food's only part has no removal: "Undo changes" and "Done" are together at the right.
    sprouts.locator('.prow.pabout').click()
    assert buttons.evaluate_all('(els) => els.map((e) => e.dataset.act)') == ['undochanges', 'done']
    box, each = laid_out()
    assert each[0]['left'] - box['left'] > 100
    # On a phone the foot wraps, and an oven step's is two lines: the removal and "Undo changes", then "+ Add a reminder" and "Done".
    page.set_viewport_size({'width': 390, 'height': 844})
    turkey.locator('.prow:has(.k-oven)').click()
    box, each = laid_out()
    assert abs(each[0]['left'] - box['left']) <= 1 and each[-1]['top'] >= each[0]['bottom'], 'the removal starts the foot and "Done" is on a lower line'
    assert each[0]['top'] == each[1]['top'] and each[2]['top'] == each[3]['top'] and len({b['top'] for b in each}) == 2, [(b['left'], b['top']) for b in each]
    assert abs(each[1]['right'] - box['right']) <= 1 and each[1]['left'] - each[0]['right'] >= 8, '"Undo changes" ends the first line, clear of the removal'
    assert page.evaluate(SIDEWAYS) == 0
    assert a.errors == []
