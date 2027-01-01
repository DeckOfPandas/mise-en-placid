"""The Kitchen page, as taps and keys: kitchens and shelf setups as tabs, ovens that fold, arrows that move a shelf and
keep the focus, the question a new setup starts with, the kit's groups, the same tin twice, and tables that become
blocks of labelled fields on a narrow screen. What is open is the page's own, never saved."""
import json

import pytest

ACTIVE = """() => { const a = document.activeElement; return { tag: a.tagName, id: a.id, act: a.dataset.act, did: a.dataset.id, v: a.dataset.v,
    field: a.dataset.field, kedit: a.dataset.kedit, ask: a.dataset.ask, oven: a.dataset.oven, right: a.dataset.right, role: a.getAttribute('role'),
    off: a.getAttribute('aria-disabled'), all: a.select ? a.selectionStart === 0 && a.selectionEnd === a.value.length : null }; }"""
BOX = "(e) => { const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; }"
SIDEWAYS = 'document.documentElement.scrollWidth - document.documentElement.clientWidth'
COLOUR = "(v) => { const e = document.body.appendChild(document.createElement('i')); e.style.background = `var(${v})`; const c = getComputedStyle(e).backgroundColor; e.remove(); return c; }"


def shelf(setup, name, headroom, crisps):
    return {'id': f'{setup}-{name.split()[0].lower()}', 'name': name, 'headroomCm': headroom, 'crisps': crisps}


def four_setups(doc):
    """The home kitchen's double oven with four setups: its base shelf is in all of them, 28cm down, and each
    shelf that moves has a name of its own."""
    double = doc['kitchens'][0]['ovens'][1]
    double['setups'] = [
        {'id': 'two', 'name': 'Two shelves', 'how': '', 'shelves': [shelf('two', 'Middle shelf', 13, True), shelf('two', 'Base shelf', 11, False)]},
        {'id': 'below', 'name': 'Tall below', 'how': '', 'shelves': [shelf('below', 'Upper shelf', 4, True), shelf('below', 'Base shelf', 20, False)]},
        {'id': 'above', 'name': 'Tall above', 'how': '', 'shelves': [shelf('above', 'Lower shelf', 22, True), shelf('above', 'Base shelf', 6, False)]},
        {'id': 'one', 'name': 'One shelf', 'how': '', 'shelves': [shelf('one', 'Base shelf', 27, False)]},
    ]


def twin(doc):
    """The medium roasting tin a second time, a centimetre shallower, with one step that uses the second."""
    at = next(i for i, x in enumerate(doc['kit']) if x['id'] == 'medium')
    doc['kit'].insert(at + 1, {**doc['kit'][at], 'id': 'medium2', 'heightCm': 5})
    step = next(s for p in doc['plans'] for i in p['items'] for part in i['parts'] for s in part['steps'] if s['kind'] == 'oven')
    step['kitId'] = 'medium2'
    return step['id']


@pytest.fixture
def kitchen(app, calm):
    """The calm day's Kitchen page, its double oven with four setups."""
    def make(size=(1366, 1024), change=None):
        four_setups(calm)
        if change: change(calm)
        a = app(calm, size=size)
        return a, a.open('#kitchen')
    return make


def saved(a, page):
    return json.loads(a.saved(page))


def oven_of(doc, id, kitchen=0):
    return next(o for o in doc['kitchens'][kitchen]['ovens'] if o['id'] == id)


def toggle(page, id):
    page.locator(f'[data-act=oventoggle][data-id="{id}"]').click()


def test_kitchens_are_tabs_joined_to_one_panel_and_the_arrow_keys_move_between_them(kitchen):
    a, page = kitchen()
    tabs = page.locator('.kitchens > .ptabs [role=tab]')
    assert [t.replace('\n', ' | ') for t in tabs.all_inner_texts()] == ['Home kitchen | 3 plans cook here', 'Other kitchen | Christmas Day away cooks here']
    assert page.locator('h2:visible').first.inner_text() == 'Kitchen'
    assert tabs.nth(0).get_attribute('aria-selected') == 'true' and page.locator('.khead textarea').input_value() == 'Home kitchen'
    # The chosen tab and its panel are one shape: the tab's foot covers the panel's top edge.
    tab, panel = page.locator('.kitchens .is-chosen .ptab').evaluate(BOX), page.locator('#kpanel').evaluate(BOX)
    assert tab['bottom'] >= panel['top'] + 3 and abs(tab['left'] - panel['left']) < 1
    add = page.locator('.kitchens > .ptabs [data-act=newkitchen]').evaluate(BOX)
    assert add['left'] > tabs.nth(1).evaluate(BOX)['right'] and add['bottom'] <= panel['top'] + 3, '"+ Add a kitchen" follows the tabs'

    tabs.nth(1).click()
    assert page.locator('.khead textarea').input_value() == 'Other kitchen'
    assert page.locator('#kpanel').get_attribute('aria-labelledby') == 'ktab-away'
    assert page.evaluate(ACTIVE)['id'] == 'ktab-away'
    page.keyboard.press('ArrowLeft')
    assert page.evaluate(ACTIVE)['id'] == 'ktab-home' and page.locator('.khead textarea').input_value() == 'Home kitchen'
    page.keyboard.press('End')
    assert page.evaluate(ACTIVE)['id'] == 'ktab-away'
    page.keyboard.press('Home')
    assert page.evaluate(ACTIVE)['id'] == 'ktab-home'
    assert a.errors == []


def test_an_oven_opens_and_folds_more_than_one_can_be_open_and_none_of_it_is_saved(kitchen):
    a, page = kitchen()
    before = saved(a, page)
    assert page.locator('.oven').count() == 3 and page.locator('.oven.open').count() == 0
    # Folded, the whole card is the button, with a small picture of each setup.
    card, button = page.locator('.oven').nth(1), page.locator('[data-act=oventoggle][data-id=double]')
    assert abs(card.evaluate(BOX)['width'] - button.evaluate(BOX)['width']) <= 12
    assert page.locator('.oven').nth(1).locator('.osmall').count() == 4
    assert {round(w) for w in page.locator('.osmall .inside').evaluate_all('(els) => els.map((e) => e.getBoundingClientRect().width)')} == {86}
    assert page.locator('.osmall .ispace').count() == 0

    toggle(page, 'double')
    assert page.locator('.oven.open').count() == 1 and page.locator('.oven.open .ohead textarea').input_value() == 'Double oven'
    active = page.evaluate(ACTIVE)
    assert (active['act'], active['did']) == ('oventoggle', 'double'), 'the focus stays on the button that folds it'
    assert page.locator('.oven.open').evaluate("(e) => getComputedStyle(e).borderTopWidth") == '3px'
    toggle(page, 'single')
    assert page.locator('.oven.open').count() == 2
    page.keyboard.press('Enter')
    assert page.locator('.oven.open').count() == 1 and page.evaluate(ACTIVE)['did'] == 'single'
    page.locator('.oven.open .stabs [role=tab]').nth(2).click()

    now = saved(a, page)
    assert now['ui'] == before['ui'] and now['kitchens'] == before['kitchens'], 'what is open is the page\'s own'
    page.reload()
    page.wait_for_selector('.oven')
    assert page.locator('.oven.open').count() == 0, 'a fresh page starts folded'
    assert a.errors == []


def test_a_new_oven_starts_open_with_its_name_ready_to_type_over_and_so_does_a_kitchens_only_oven(kitchen):
    a, page = kitchen()
    page.locator('[data-act=addoven]').click()
    assert page.locator('.oven').count() == 4 and page.locator('.oven.open').count() == 1
    new = saved(a, page)['kitchens'][0]['ovens'][-1]
    active = page.evaluate(ACTIVE)
    assert (active['kedit'], active['did'], active['field'], active['all']) == ('oven', new['id'], 'name', True)
    page.keyboard.type('Aga')
    page.keyboard.press('Enter')
    assert saved(a, page)['kitchens'][0]['ovens'][-1]['name'] == 'Aga'
    assert page.locator('.oven.open').count() == 1, 'still open once it has its name'

    page.locator('[data-act=newkitchen]').click()
    assert page.locator('.oven').count() == 1 and page.locator('.oven.open').count() == 1
    assert a.errors == []


def test_a_setups_picture_is_its_tab_and_is_drawn_to_scale(kitchen):
    a, page = kitchen()
    toggle(page, 'double')
    oven = page.locator('.oven.open')
    tabs = oven.locator('.stabs [role=tab]')
    assert [t.split('\n')[0] for t in tabs.all_inner_texts()] == ['Two shelves', 'Tall below', 'Tall above', 'One shelf']
    assert tabs.nth(0).get_attribute('aria-selected') == 'true'
    # 28cm at 4px to a centimetre, open at the foot, and hidden from a screen reader.
    inside = oven.locator('.stab .inside')
    assert inside.evaluate_all("(els) => els.map((e) => [e.clientHeight, e.getAttribute('aria-hidden'), ...['Top', 'Left', 'Right', 'Bottom'].map((s) => getComputedStyle(e)[`border${s}Width`])].join(' '))") == ['112 true 2px 2px 2px 0px'] * 4
    assert inside.first.evaluate("(e) => getComputedStyle(e).backgroundColor") == page.evaluate(COLOUR, '--oven-inside')
    assert inside.first.evaluate("(e) => getComputedStyle(e).borderTopColor") == page.evaluate(COLOUR, '--oven')
    # A shelf that moves is a 3px purple line with its foot at its depth; one that stays put is 4px, in ink.
    lines = "(els) => els.map((e) => { const b = e.getBoundingClientRect(), box = e.parentElement.getBoundingClientRect(); return [Math.round(b.bottom - box.top - 2), b.height, getComputedStyle(e).backgroundColor].join(' '); })"
    oven_c, ink = page.evaluate(COLOUR, '--oven'), page.evaluate(COLOUR, '--ink')
    assert oven.locator('.stab .ishelf:not(.stays)').evaluate_all(lines) == [f'52 3 {oven_c}', f'16 3 {oven_c}', f'88 3 {oven_c}']
    assert oven.locator('.stab .ishelf.stays').evaluate_all(lines) == [f'112 4 {ink}'] * 4
    # The 4cm over the upper shelf of Tall below is 16px tall: too small for its words.
    assert [t.replace('\n', ' ') for t in oven.locator('.stab .ispace').all_inner_texts()] == ['Middle 13cm', 'Base 11cm', 'Base 20cm', 'Lower 22cm', 'Base 6cm', 'Base 27cm']
    # Every word is inside its picture.
    def words_inside():
        for words in oven.locator('.stab .ispace > *').all():
            w, box = words.evaluate(BOX), words.evaluate("(e) => { const b = e.closest('.inside').getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; }")
            assert w['left'] >= box['left'] and w['right'] <= box['right'] and w['top'] >= box['top'] - 1 and w['bottom'] <= box['bottom'] + 1, words.inner_text()
    words_inside()

    tabs.nth(1).click()
    assert oven.locator('.shelftbl [data-field=headroomCm]').evaluate_all('(els) => els.map((e) => e.value)') == ['4', '20']
    assert page.evaluate(ACTIVE)['id'] == 'stab-double-below'
    assert oven.locator('.spanel').get_attribute('aria-labelledby') == 'stab-double-below'
    page.keyboard.press('ArrowRight')
    assert page.evaluate(ACTIVE)['id'] == 'stab-double-above' and oven.locator('.setuphead [data-field=name]').input_value() == 'Tall above'
    # The chosen tab and its panel are one shape.
    tab, panel = oven.locator('.stabs .is-chosen .ptab').evaluate(BOX), oven.locator('.spanel').evaluate(BOX)
    assert tab['bottom'] >= panel['top'] + 3
    assert [c.replace('\n', ' ') for c in oven.locator('.shelftbl td.said').all_inner_texts()][0::2] == ['↕ Moves', 'Stays put']
    # A space only just tall enough for its words, at the top of its picture: 5cm is 20px, and the words stay inside.
    tabs.nth(0).click()
    oven.locator('.shelftbl [data-field=headroomCm]').first.fill('5')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    least = oven.locator('.stabs .is-chosen .ispace').first
    assert least.inner_text().replace('\n', ' ') == 'Middle 5cm'
    space, box = least.evaluate(BOX), least.evaluate("(e) => { const b = e.closest('.inside').getBoundingClientRect(); return { top: b.top + e.closest('.inside').clientTop }; }")
    assert (round(space['top'] - box['top']), space['height']) == (0, 20)
    words_inside()
    assert a.errors == []


def test_the_arrows_move_a_shelf_within_its_setup_and_the_focus_stays_on_the_button(kitchen):
    a, page = kitchen()
    toggle(page, 'double')
    order = lambda: [s['id'] for s in oven_of(saved(a, page), 'double')['setups'][0]['shelves']]
    down = page.locator('[data-act=kmove][data-id=two-middle][data-v="1"]')
    assert down.get_attribute('aria-disabled') is None
    assert page.locator('[data-act=kmove][data-id=two-middle][data-v="-1"]').get_attribute('aria-disabled') == 'true'
    down.click()
    assert order() == ['two-base', 'two-middle']
    active = page.evaluate(ACTIVE)
    assert (active['act'], active['did'], active['v'], active['off']) == ('kmove', 'two-middle', '1', 'true'), 'the same button, now with nowhere to go'
    # With nowhere to go it does nothing, and keeps the focus.
    page.keyboard.press('Enter')
    assert order() == ['two-base', 'two-middle'] and page.evaluate(ACTIVE)['did'] == 'two-middle'
    page.locator('[data-act=kmove][data-id=two-middle][data-v="-1"]').click()
    assert order() == ['two-middle', 'two-base']
    assert page.evaluate(ACTIVE)['v'] == '-1'
    # The picture follows: the middle shelf is back at 13cm.
    assert page.locator('.stabs .is-chosen .ispace').first.inner_text().replace('\n', ' ') == 'Middle 13cm'
    assert a.errors == []


def test_a_new_shelf_goes_first_with_half_the_headroom_of_the_one_that_was(kitchen):
    a, page = kitchen()
    toggle(page, 'double')
    page.locator('.oven.open [data-act=addshelf]').click()
    shelves = oven_of(saved(a, page), 'double')['setups'][0]['shelves']
    assert [(s['name'], s['headroomCm']) for s in shelves] == [('Shelf', 6.5), ('Middle shelf', 6.5), ('Base shelf', 11)]
    active = page.evaluate(ACTIVE)
    assert (active['kedit'], active['did'], active['field'], active['all']) == ('shelf', shelves[0]['id'], 'name', True)
    assert page.locator('.shelftbl tbody tr').count() == 3
    # A headroom typed in a table is kept as it's typed, and the picture follows once the field is left.
    box = page.locator(f'.shelftbl [data-id="{shelves[0]["id"]}"][data-field=headroomCm]')
    box.fill('4.5')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert oven_of(saved(a, page), 'double')['setups'][0]['shelves'][0]['headroomCm'] == 4.5
    assert page.locator('.stabs .is-chosen .ispace').first.inner_text().replace('\n', ' ') == 'Shelf 4.5cm'
    # A second new shelf has a name of its own: two called "Shelf" could be taken for one shelf.
    page.locator('.oven.open [data-act=addshelf]').click()
    assert [s['name'] for s in oven_of(saved(a, page), 'double')['setups'][0]['shelves']] == ['Shelf 2', 'Shelf', 'Middle shelf', 'Base shelf']
    assert page.locator('.shelftbl tbody tr input[data-field=name]').first.input_value() == 'Shelf 2'
    assert a.errors == []


def test_adding_a_setup_asks_which_shelves_stay_and_makes_it_with_those(kitchen):
    a, page = kitchen()
    toggle(page, 'double')
    oven, before = page.locator('.oven.open'), oven_of(saved(a, page), 'double')
    oven.locator('[data-act=asksetup]').click()
    ask = oven.locator('.asking')
    assert ask.locator('.askq').inner_text() == 'Which shelves stay where they currently are?'
    assert page.evaluate(ACTIVE)['ask'] == 'stay', 'the question has the focus'
    # One checkbox for each shelf name in the oven; the one in every setup starts ticked, and comes first.
    assert [t.strip() for t in ask.locator('.askstays label').all_inner_texts()] == ['Base shelf', 'Middle shelf', 'Upper shelf', 'Lower shelf']
    assert ask.locator('[data-ask=stay]').evaluate_all('(els) => els.map((e) => e.checked)') == [True, False, False, False]
    # The question is in the panel of a tab of its own, whose picture is what the answer makes.
    assert [t.split('\n')[0] for t in oven.locator('.stabs .tname').all_inner_texts()] == ['Two shelves', 'Tall below', 'Tall above', 'One shelf', 'New kitchen setup']
    assert oven.locator('.stabs [aria-selected=true]').count() == 0 and oven.locator('[data-act=asksetup]').count() == 0
    new = oven.locator('.stabs .is-chosen')
    assert [t.replace('\n', ' ') for t in new.locator('.ispace').all_inner_texts()] == ['Base 28cm']
    assert page.locator('.btn.primary:visible').count() == 1 and page.locator('.btn.primary:visible').inner_text() == 'Make this setup'
    # "Not now" is on the left and "Make this setup" on its right, on one line, in that order in the page.
    assert ask.locator('.askacts button').all_inner_texts() == ['Not now', 'Make this setup']
    sides = ask.locator('.askacts button').evaluate_all('(els) => els.map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top]; })')
    assert sides[0][1] < sides[1][0] and sides[0][2] == sides[1][2]
    assert oven_of(saved(a, page), 'double') == before, 'nothing is made until it is asked for'

    lower = ask.locator('[data-ask=stay]').nth(3)
    lower.check()
    page.clock.run_for(50)
    assert [t.replace('\n', ' ') for t in new.locator('.ispace').all_inner_texts()] == ['Lower 22cm', 'Base 6cm']
    assert ask.locator('[data-ask=stay]').evaluate_all('(els) => els.map((e) => e.checked)') == [True, False, False, True]
    name = ask.locator('[data-ask=name]')
    name.focus()
    page.keyboard.type('Thin')
    # Typing survives the page's own redraw, in the same field.
    page.evaluate("window.mine = document.activeElement")
    page.clock.run_for(31_000)
    assert name.input_value() == 'Thin' and page.evaluate("document.activeElement === window.mine && window.mine.isConnected")
    ask.locator('[data-ask=how]').fill('Both racks in')
    ask.locator('[data-act=makesetup]').click()

    now = oven_of(saved(a, page), 'double')
    assert now['setups'][:4] == before['setups'], 'the setups it had are untouched, ids and all'
    made = now['setups'][4]
    assert (made['name'], made['how'], [(s['name'], s['headroomCm'], s['crisps']) for s in made['shelves']]) == ('Thin', 'Both racks in', [('Lower shelf', 22, True), ('Base shelf', 6, False)])
    ids = [s['id'] for x in now['setups'] for s in x['shelves']] + [x['id'] for x in now['setups']]
    assert len(set(ids)) == len(ids)
    assert page.locator('.asking').count() == 0
    assert page.evaluate(ACTIVE)['id'] == f'stab-double-{made["id"]}' and oven.locator('.setuphead [data-field=name]').input_value() == 'Thin'

    # "Not now" makes nothing, and gives the focus back to the button.
    oven.locator('[data-act=asksetup]').click()
    oven.locator('[data-act=asknot]').click()
    assert page.locator('.asking').count() == 0 and len(oven_of(saved(a, page), 'double')['setups']) == 5
    assert page.evaluate(ACTIVE)['act'] == 'asksetup'
    assert a.errors == []


def test_an_ovens_first_new_setup_names_the_one_already_there_and_with_nothing_ticked_has_one_shelf(kitchen):
    a, page = kitchen()
    toggle(page, 'single')
    oven = page.locator('.oven.open')
    assert oven.locator('[role=tab]').count() == 0 and oven.locator('.stabs .tname').count() == 0 and oven.locator('.stabs .inside').count() == 1
    assert oven.locator('[data-kedit=setup]').count() == 0 and oven.locator('[data-kind=setup]').count() == 0
    assert oven.locator('.shelftbl thead th').all_inner_texts()[:5] == ['Order', 'Shelf', 'Headroom (cm)', 'Crisps well', 'What fits']
    oven.locator('[data-act=asksetup]').click()
    for box in oven.locator('[data-ask=stay]').all():
        box.uncheck()
    page.clock.run_for(50)
    oven.locator('[data-act=makesetup]').click()
    setups = oven_of(saved(a, page), 'single')['setups']
    assert [x['name'] for x in setups] == ['Setup 1', 'Setup 2']
    assert [(s['name'], s['headroomCm']) for s in setups[1]['shelves']] == [('Shelf', 34)], 'one shelf as tall as the inside'
    assert oven.locator('[role=tab]').count() == 2 and oven.locator('.shelftbl thead th').all_inner_texts()[4] == 'When moving'
    # The setup shown can be removed, through the same confirm box as before.
    oven.locator('.setuphead [data-kind=setup]').click()
    assert 'Setup 2' in page.locator('.modal').inner_text()
    page.locator('.modal [data-act=delyes]').click()
    assert len(oven_of(saved(a, page), 'single')['setups']) == 1 and oven.locator('[role=tab]').count() == 0
    assert a.errors == []


def test_a_piece_of_kit_moves_group_when_its_type_changes_and_the_focus_goes_with_it(kitchen):
    a, page = kitchen()
    groups = lambda: page.locator('.kittbl .rowgroup').all_inner_texts()
    group_of = lambda id: page.evaluate("(id) => document.querySelector(`.kittbl [data-kedit=kit][data-id=${id}]`).closest('tbody').querySelector('.rowgroup').textContent", id)
    assert groups() == ['Roasting tins', 'Baking trays', 'Ovenproof dishes', 'Casseroles', 'Plates', 'Pans']
    kind = page.locator('.kittbl [data-kedit=kit][data-id=enamel][data-field=kind]')
    kind.focus()
    kind.select_option('roastingTin')
    page.clock.run_for(50)
    assert group_of('enamel') == 'Roasting tins'
    active = page.evaluate(ACTIVE)
    assert (active['kedit'], active['did'], active['field']) == ('kit', 'enamel', 'kind')
    # A group with nothing left in it isn't shown.
    plates = page.locator('.kittbl [data-kedit=kit][data-id=plates][data-field=kind]')
    plates.focus()
    plates.select_option('casserole')
    page.clock.run_for(50)
    assert groups() == ['Roasting tins', 'Baking trays', 'Ovenproof dishes', 'Casseroles', 'Pans']
    # A pan has a name, a type and a size, and nothing else.
    pan = page.locator('.kittbl tr.pan').first
    assert pan.locator('input, select').evaluate_all('(els) => els.map((e) => e.dataset.field)') == ['name', 'kind', 'size']
    # A new piece has its name ready to type over, and a removal asks by name first.
    page.locator('[data-act=addkit][data-kind=tin]').click()
    new = saved(a, page)['kit'][-1]
    active = page.evaluate(ACTIVE)
    assert (active['did'], active['field'], active['all']) == (new['id'], 'name', True)
    page.locator(f'.kittbl [data-act=kdel][data-id="{new["id"]}"]').click()
    assert new['name'] in page.locator('.modal').inner_text()
    page.locator('.modal [data-act=delyes]').click()
    assert all(x['id'] != new['id'] for x in saved(a, page)['kit'])
    assert a.errors == []


def test_which_ovens_a_piece_fits_follows_the_ovens_as_they_are_typed(kitchen):
    a, page = kitchen()
    fits = lambda id: page.locator(f'.kittbl tr[data-row="{id}"] td.said').inner_text().strip()
    assert fits('small') == 'Every oven' and fits('large') == 'Single oven and Double oven'
    # A tin no oven is wide enough for: a "?" and the reason, in bold.
    width = page.locator('.kittbl [data-id=large][data-field=widthCm]')
    width.fill('60')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert fits('large') == '?\nNo oven here: too big' or fits('large').replace('\n', ' ') == '? No oven here: too big'
    assert page.locator('.kittbl tr[data-row=large] .nofit .badge.b-ask').count() == 1
    height = page.locator('.kittbl [data-id=medium][data-field=heightCm]')
    height.fill('50')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert fits('medium').replace('\n', ' ') == '? No oven here: too tall'
    assert a.errors == []


def test_the_same_tin_twice_is_asked_about_once_and_made_one_with_the_measurements_chosen(kitchen):
    used = {}
    a, page = kitchen(change=lambda doc: used.update(step=twin(doc)))
    band = page.locator('.twice')
    assert band.count() == 1
    assert ' '.join(band.inner_text().split()).startswith('? Medium roasting tin is here twice, 37 × 27 × 6cm and 37 × 27 × 5cm. Is that one tin?')
    assert band.locator('button').all_inner_texts() == ['Make them one', 'They’re two']
    assert band.locator('button.secondary').count() == 2 and page.locator('.btn.primary:visible').count() == 0
    assert band.evaluate("(e) => getComputedStyle(e).backgroundColor") == page.evaluate(COLOUR, '--late-tint')
    # It sits above the kit's table.
    assert band.evaluate(BOX)['bottom'] <= page.locator('.kittbl').evaluate(BOX)['top']

    band.locator('[data-act=twiceone]').click()
    assert band.locator('p').inner_text() == 'Which measurements are right?'
    assert band.locator('button').all_inner_texts() == ['37 × 27 × 6cm', '37 × 27 × 5cm', 'Not now']
    assert page.evaluate(ACTIVE)['act'] == 'twiceright', 'the question has the focus'
    assert len(saved(a, page)['kit']) == len(json.loads(a.saved(page))['kit']) and any(x['id'] == 'medium2' for x in saved(a, page)['kit']), 'nothing is changed until one is chosen'
    band.locator('[data-act=twicenot]').click()
    assert band.locator('button').all_inner_texts() == ['Make them one', 'They’re two'] and page.evaluate(ACTIVE)['act'] == 'twiceone'

    band.locator('[data-act=twiceone]').click()
    band.locator('[data-act=twiceright][data-right=medium2]').click()
    doc = saved(a, page)
    tins = [x for x in doc['kit'] if x['name'].startswith('Medium roasting tin')]
    assert [(x['id'], x['heightCm']) for x in tins] == [('medium', 5)]
    step = next(s for p in doc['plans'] for i in p['items'] for part in i['parts'] for s in part['steps'] if s['id'] == used['step'])
    assert step['kitId'] == 'medium', 'the step that used the other now uses the one that stays'
    assert page.locator('.twice').count() == 0
    active = page.evaluate(ACTIVE)
    assert (active['kedit'], active['did'], active['field']) == ('kit', 'medium', 'name')
    assert a.errors == []


def test_the_second_question_goes_with_the_pair_it_was_asked_about(kitchen):
    a, page = kitchen(change=twin)
    band, name = page.locator('.twice'), page.locator('.kittbl [data-kedit=kit][data-id=medium2][data-field=name]')
    band.locator('[data-act=twiceone]').click()
    assert band.locator('p').inner_text() == 'Which measurements are right?'
    # Named apart, they aren't one tin, and nothing asks.
    name.fill('Another tin')
    name.press('Tab')
    page.clock.run_for(50)
    assert band.count() == 0
    # Named alike again, the band starts from its first question.
    name.fill('Medium roasting tin')
    name.press('Tab')
    page.clock.run_for(50)
    assert band.locator('button').all_inner_texts() == ['Make them one', 'They’re two']
    assert len([x for x in saved(a, page)['kit'] if x['id'] in ('medium', 'medium2')]) == 2 and a.errors == []


def test_two_tins_that_are_two_get_a_name_each(kitchen):
    a, page = kitchen(change=twin)
    page.locator('.twice [data-act=twicetwo]').click()
    assert page.locator('.twice').count() == 0
    names = {x['id']: x['name'] for x in saved(a, page)['kit']}
    assert (names['medium'], names['medium2']) == ('Medium roasting tin', 'Medium roasting tin (2)')
    active = page.evaluate(ACTIVE)
    assert (active['kedit'], active['did'], active['field']) == ('kit', 'medium2', 'name')
    assert page.locator('.kittbl [data-id=medium2][data-field=name]').input_value() == 'Medium roasting tin (2)'
    assert a.errors == []


def test_a_table_has_one_small_bold_header_row_over_a_rule_rows_at_least_52_tall_and_a_bare_remove_48_square(kitchen):
    a, page = kitchen()
    toggle(page, 'double')
    for table in ('.shelftbl', '.hobtbl', '.kittbl'):
        head = page.locator(f'{table} thead th').first
        assert head.evaluate("(e) => [getComputedStyle(e).fontWeight, getComputedStyle(e).borderBottomWidth, getComputedStyle(e).borderBottomColor].join(' ')") == f'700 2px {page.evaluate(COLOUR, "--ink")}', table
        assert head.evaluate("(e) => parseFloat(getComputedStyle(e).fontSize)") < page.locator(f'{table} tbody input').first.evaluate("(e) => parseFloat(getComputedStyle(e).fontSize)"), table
        assert page.locator(f'{table} thead tr').count() == 1
        heights = page.locator(f'{table} tbody tr:not(.rowgroup)').evaluate_all('(els) => els.map((e) => e.getBoundingClientRect().height)')
        assert min(heights) >= 52, (table, min(heights))
        for x in page.locator(f'{table} td.x button').all()[:3]:
            box = x.evaluate(BOX)
            assert box['width'] >= 48 and box['height'] >= 48, table
            assert x.inner_text().strip() == '✕' and x.get_attribute('aria-label').startswith('Remove ')
        # No field has a label of its own: each is named by its column.
        assert page.locator(f'{table} label').count() == 0
        heads = page.locator(f'{table} thead th').all_inner_texts()
        named = page.locator(f'{table} tbody tr:not(.rowgroup)').first.locator('input, select').evaluate_all("(els) => els.map((e) => e.getAttribute('aria-label'))")
        assert named and all(n in heads for n in named), (table, named)
    assert page.evaluate(SIDEWAYS) <= 0
    assert a.errors == []


@pytest.mark.parametrize('width, blocks', [(1366, False), (900, False), (899, True), (820, True), (390, True)])
def test_below_900_wide_a_row_is_a_block_of_labelled_fields(kitchen, width, blocks):
    a, page = kitchen(size=(width, 1000))
    toggle(page, 'double')
    for table, first in (('.shelftbl', 'Order'), ('.hobtbl', 'Zone'), ('.kittbl', 'Name')):
        says = page.locator(f'{table} tbody tr:not(.rowgroup) td').first.evaluate("(e) => getComputedStyle(e, '::before').content")
        assert says == (f'"{first}"' if blocks else 'none'), table
        head = page.locator(f'{table} thead')
        assert (head.evaluate("(e) => e.getBoundingClientRect().width") <= 1) == blocks, table
        assert page.locator(f'{table} tbody tr:not(.rowgroup)').first.evaluate("(e) => getComputedStyle(e).display") == ('flex' if blocks else 'table-row')
        # Nothing in a row is wider than its table.
        wide = page.locator(table).evaluate("(t) => [...t.querySelectorAll('td, th, input, select, button')].filter((e) => e.offsetParent && e.getBoundingClientRect().right > t.getBoundingClientRect().right + 1).length")
        assert wide == 0, table
    assert page.evaluate(SIDEWAYS) <= 0
    # A piece of kit's group is still named, over its blocks.
    assert page.locator('.kittbl .rowgroup th').first.is_visible()
    assert a.errors == []


@pytest.mark.parametrize('size', [(1366, 1024), (820, 1180), (390, 844)])
def test_every_control_in_an_open_oven_and_a_setups_question_is_big_enough_to_tap(kitchen, size):
    a, page = kitchen(size=size)
    toggle(page, 'double')
    small = "() => [...document.querySelectorAll('#v-kitchen button, #v-kitchen input, #v-kitchen select, #v-kitchen textarea')].filter((e) => e.offsetParent).map((e) => { const label = e.type === 'checkbox' && e.closest('label'), own = e.type === 'checkbox' && !label && getComputedStyle(e, '::after'), b = (label || e).getBoundingClientRect(); return [e.dataset.act || e.dataset.field || e.dataset.ask || e.className, Math.round(own ? parseFloat(own.width) : b.width), Math.round(own ? parseFloat(own.height) : b.height)]; }).filter(([, w, h]) => w < 48 || h < 48)"
    assert page.evaluate(small) == []
    page.locator('.oven.open [data-act=asksetup]').click()
    assert page.evaluate(small) == []
    assert page.evaluate(SIDEWAYS) <= 0
    assert a.errors == []


PLACE = """(oven) => {
  const box = (e) => { const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, height: b.height }; };
  const strip = oven.querySelector('.stabs'), add = oven.querySelector('[data-act=asksetup]'), chosen = oven.querySelector('.stabs .is-chosen .ptab');
  chosen.scrollIntoView({ block: 'center' });
  const seen = box(chosen), joined = !!document.elementFromPoint(seen.left + 12, seen.bottom - 1)?.closest('.ptab');
  add.scrollIntoView({ block: 'center' });
  const b = box(add), c = box(chosen);
  return { card: box(oven), strip: box(strip), panel: box(oven.querySelector('.spanel')), add: b, chosen: c, last: box(oven.querySelector('.stabw:last-child')),
    onTop: document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2) === add,
    joined,
    scrolls: strip.scrollWidth > strip.clientWidth, under: add.closest('.setups').classList.contains('addunder') };
}"""


def placed(page):
    return page.locator('.oven.open').evaluate(PLACE)


def beside(at):
    """On the tabs' line, straight after the last tab."""
    return at['strip']['top'] <= at['add']['top'] and at['add']['bottom'] <= at['strip']['bottom'] and 0 <= at['add']['left'] - at['last']['right'] <= 16


def under(at):
    """Under the setup's panel, outside it, at its left edge, and inside the oven's card."""
    return at['add']['top'] >= at['panel']['bottom'] and abs(at['add']['left'] - at['panel']['left']) < 1 and at['add']['bottom'] <= at['card']['bottom']


@pytest.mark.parametrize('size, below, scrolls', [((1366, 1024), False, False), ((820, 1180), True, False), ((390, 844), True, True)])
def test_add_a_shelf_setup_is_never_scrolled_out_of_sight(kitchen, size, below, scrolls):
    a, page = kitchen(size=size)
    toggle(page, 'double')
    oven = page.locator('.oven.open')
    at = placed(page)
    assert at['under'] == below and (under(at) if below else beside(at)), at
    # All of it is on the page and in its oven's card, with nothing over it, and big enough to tap.
    assert at['card']['left'] <= at['add']['left'] and at['add']['right'] <= min(at['card']['right'], size[0]) and at['onTop'] and at['add']['height'] >= 48, at
    # The chosen tab still covers the top edge of its panel.
    assert at['joined'] and at['chosen']['bottom'] > at['panel']['top'], at
    # The strip scrolls by itself only when the tabs alone don't fit, and the button doesn't go with it.
    assert at['scrolls'] == scrolls, at
    if scrolls:
        assert oven.locator('.stabs').evaluate('(e) => { e.scrollLeft = 9999; return e.scrollLeft; }') > 0
        assert placed(page)['add']['left'] == at['add']['left']
    assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), 'the page never scrolls sideways'

    # The question: its tab is in the strip, and in view.
    oven.locator('[data-act=asksetup]').click()
    new, strip = oven.locator('.stabs .is-chosen').evaluate(BOX), oven.locator('.stabs').evaluate(BOX)
    assert oven.locator('.stabs .tname').last.inner_text() == 'New kitchen setup' and oven.locator('[data-act=asksetup]').count() == 0
    assert strip['left'] - 1 <= new['left'] and new['right'] <= strip['right'] + 1, (new, strip)
    # "Make this setup" is to the right of "Not now". At 390 wide, where the two don't fit on one line, it is under it, and still on the right.
    no, make, row = (oven.locator(sel).evaluate(BOX) for sel in ('[data-act=asknot]', '[data-act=makesetup]', '.askacts'))
    if size[0] < 600:
        assert make['top'] >= no['bottom'] and abs(make['right'] - row['right']) <= 1 and abs(no['right'] - row['right']) <= 1, (no, make, row)
    else:
        assert make['left'] > no['right'] and make['top'] == no['top'] and abs(no['left'] - row['left']) <= 1, (no, make, row)
    # "Not now" gives the button back where it was, with the focus.
    oven.locator('[data-act=asknot]').click()
    assert page.evaluate(ACTIVE)['act'] == 'asksetup'
    back = placed(page)
    assert back['under'] == below and (under(back) if below else beside(back)), back
    assert a.errors == []


def test_add_a_shelf_setup_follows_the_width_of_the_page_and_a_redraw(kitchen):
    a, page = kitchen()
    toggle(page, 'double')
    assert beside(placed(page))
    page.set_viewport_size({'width': 820, 'height': 1180})
    page.wait_for_function("document.querySelector('.oven.open .setups').classList.contains('addunder')")
    assert under(placed(page))
    # A redraw, from a headroom typed in the table, leaves it there.
    field = page.locator('.oven.open .shelftbl [data-field=headroomCm]').first
    field.fill('14')
    page.keyboard.press('Tab')
    page.clock.run_for(50)
    assert under(placed(page))
    # Another setup's tab, with the button under its panel too.
    page.locator('.oven.open [role=tab]').nth(3).click()
    assert under(placed(page))
    page.set_viewport_size({'width': 1366, 'height': 1024})
    page.wait_for_function("!document.querySelector('.oven.open .setups').classList.contains('addunder')")
    assert beside(placed(page))
    # An oven with one setup: its one picture and the button fit on a line.
    toggle(page, 'single')
    one = page.locator('.oven.open').last
    assert one.locator('.setups.addunder').count() == 0
    assert a.errors == []
