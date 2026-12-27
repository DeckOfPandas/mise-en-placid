"""The first visit, the one-line header and the Save tab, in a real browser."""
import copy
import json

import pytest

from .conftest import KEY, ROOT, plan_of

NAME = '[data-edit=plan][data-field=name]'
WELCOME = '#v-welcome'
# An iPad says it is a Mac with a touch screen; an iPhone says what it is.
IPAD = "Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });"
IPHONE = "Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' });"
HOME_SCREEN = "Object.defineProperty(navigator, 'standalone', { get: () => true });"
NOTE = 'On an iPad? Put this on the Home Screen first.'


def shown(page):
    return page.locator('main > section:not([hidden])').get_attribute('id')


# ---------- when it shows ----------

def test_a_first_visit_opens_with_no_header_and_no_rehearsal_bar(app):
    a = app()
    page = a.open('')
    assert shown(page) == 'v-welcome'
    assert page.locator('header').is_hidden() and page.locator('#clockBar').is_hidden()
    # The logo and its tagline are the page's one heading.
    h1 = page.locator('h1:visible')
    assert h1.count() == 1 and h1.locator('.wm').get_attribute('aria-label') == 'Mise en Placid'
    assert h1.locator('.tag-line').inner_text() == 'When do the potatoes go in?'
    said = page.locator(WELCOME + ' .hello > p').inner_text()
    assert said == 'Hello, I’m Placido. Give me a kitchen, a menu and a time to eat. I’ll work out what goes in which oven, on which shelf, in which tin, and when.'
    assert page.locator(WELCOME + ' .btn.primary').count() == 0
    assert a.errors == []


@pytest.mark.parametrize('hash, view', [('#plan', 'v-plan'), ('#food', 'v-food'), ('#kitchen', 'v-kitchen'), ('#backup', 'v-backup')])
def test_an_address_with_a_page_opens_that_page_untouched_or_not(app, hash, view):
    page = app().open(hash)
    assert shown(page) == view and page.locator('header').is_visible()


def test_once_anything_has_changed_no_address_opens_plan(app):
    a = app()
    page = a.open('#food')
    page.locator(NAME).fill('Sunday lunch')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    again = a.open('')
    assert shown(again) == 'v-plan' and again.locator('header').is_visible()


def test_looking_around_is_not_a_change(app):
    """Opening the pages, and what is open on them, leave it a first visit."""
    a = app()
    page = a.open('#food')
    page.locator('nav.tabs a[href="#kitchen"]').click()
    page.locator('#v-kitchen [data-act=oventoggle]').first.click()
    page.clock.run_for(50)
    assert a.saved(page) is not None, 'expected the starter to be saved once it was looked at'
    again = a.open('')
    assert shown(again) == 'v-welcome'


def test_with_plans_saved_no_address_opens_plan(app, calm):
    page = app(calm).open('')
    assert shown(page) == 'v-plan'


def test_the_home_screen_app_starts_on_the_first_visit(app):
    """The manifest starts the app at its folder, with no page, wherever it was added from."""
    manifest = json.loads((ROOT / 'manifest.webmanifest').read_text())
    assert manifest['start_url'] == './'
    a = app()
    page = a.context.new_page()
    page.add_init_script(IPAD + HOME_SCREEN)
    page.goto(a.base + manifest['start_url'])
    page.locator(WELCOME + ' .hello').wait_for()
    assert shown(page) == 'v-welcome'
    assert NOTE not in page.locator(WELCOME).inner_text()


# ---------- what it offers ----------

@pytest.mark.parametrize('row, hash, title, line', [
    (0, '#kitchen', 'Describe the kitchen', 'Ovens, shelves and tins. Only needed once.'),
    (1, '#food', 'Write the menu', 'Each food, and the steps to cook it'),
    (2, '#plan', 'See the plan', 'Rehearse it, then cook from it'),
])
def test_each_numbered_row_is_one_link_to_its_page(app, row, hash, title, line):
    a = app()
    page = a.open('')
    link = page.locator(WELCOME + ' ol.steps > li > a').nth(row)
    assert [link.locator('.num').inner_text(), link.locator('b').inner_text(), link.locator('small').inner_text()] == [str(row + 1), title, line]
    # The whole row is the link: a tap at its far end, by the chevron, goes too.
    box = link.bounding_box()
    assert box['width'] > page.locator(WELCOME + ' .hello').bounding_box()['width'] * .8
    page.mouse.click(box['x'] + box['width'] - 6, box['y'] + box['height'] / 2)
    page.locator(f'#v-{hash[1:]}:not([hidden])').wait_for()
    assert page.evaluate('location.hash') == hash and page.locator('header').is_visible()
    # The starter plan and kitchen are as they were.
    saved = json.loads(a.saved(page))
    assert len(saved['plans']) == 1 and len(saved['kitchens']) == 1
    page.go_back()
    page.locator(WELCOME + ':not([hidden])').wait_for()
    assert a.errors == []


def test_load_a_saved_plan_goes_to_back_up(app):
    page = app().open('')
    link = page.locator(WELCOME + ' a.btn.secondary', has_text='Load a saved plan')
    link.click()
    page.locator('#v-backup:not([hidden])').wait_for()
    assert page.locator('nav.tabs a[aria-current=page]').inner_text() == 'Save'


def test_look_at_an_example_adds_it_and_opens_plan_with_it_open(app, example):
    a = app()
    page = a.open('')
    button = page.locator(WELCOME + ' button.btn.secondary', has_text='Look at an example')
    button.click()
    page.locator('#v-plan:not([hidden])').wait_for()
    assert page.evaluate('location.hash') == '#plan'
    saved = json.loads(a.saved(page))
    # The untouched starter gives way, as it does for any load.
    assert [p['name'] for p in saved['plans']] == [p['name'] for p in example['plans']]
    assert saved['currentPlanId'] == example['currentPlanId']
    assert page.locator('#mealPick input.name').input_value() == plan_of(example)['name']
    assert page.locator('#dayRows > *').count() > 3
    assert a.errors == []


# ---------- the Home Screen note ----------

@pytest.mark.parametrize('device, told', [(IPAD, True), (IPHONE, True), (IPAD + HOME_SCREEN, False), (IPHONE + HOME_SCREEN, False), ('', False)])
def test_the_home_screen_note_is_for_an_ipad_or_iphone_in_a_browser_tab(app, device, told):
    page = app().open('', before=device)
    note = page.locator(WELCOME + ' .aside')
    assert note.count() == told
    if told:
        assert note.inner_text().split('\n') == [NOTE, '', 'Share, then Add to Home Screen. Plans made in a browser tab stay in that tab.'] or \
            note.inner_text().replace('\n\n', '\n').split('\n') == [NOTE, 'Share, then Add to Home Screen. Plans made in a browser tab stay in that tab.']
        # Under the two buttons.
        assert note.bounding_box()['y'] > page.locator(WELCOME + ' .acts').bounding_box()['y']


# ---------- how it sits ----------

@pytest.mark.parametrize('size', [(1366, 1024), (820, 1180), (390, 844), (320, 568)])
def test_the_first_visit_is_one_column_and_nothing_scrolls_sideways(app, size):
    page = app(size=size).open('', before=IPAD)
    page.evaluate('document.fonts.ready')
    assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
    boxes = [page.locator(WELCOME + s).bounding_box() for s in (' h1', ' .hello', ' .acts', ' .aside')]
    middles = [b['x'] + b['width'] / 2 for b in boxes]
    assert all(abs(m - size[0] / 2) <= 1 for m in middles), middles
    assert all(a['y'] + a['height'] <= b['y'] for a, b in zip(boxes, boxes[1:])), 'expected one under another'
    assert all(b['x'] >= 0 and b['x'] + b['width'] <= size[0] for b in boxes)
    assert boxes[1]['width'] <= 760
    # The logo scales to fit: its name is whole, inside the screen.
    name = page.locator(WELCOME + ' h1 .wm').bounding_box()
    assert name['x'] >= 0 and name['x'] + name['width'] <= size[0]


def test_the_bubbles_tail_points_up_at_his_face(app):
    page = app().open('')
    page.evaluate('document.fonts.ready')
    tail = page.evaluate("""() => { const e = document.querySelector('#v-welcome .hello'), s = getComputedStyle(e, '::before'), b = e.getBoundingClientRect();
        return { middle: b.left + parseFloat(s.left) + parseFloat(s.width) / 2, top: b.top + parseFloat(s.top), box: b.top }; }""")
    face = page.locator(WELCOME + ' h1 svg.bot').bounding_box()
    assert tail['top'] < tail['box'], 'expected the tail above the bubble'
    assert face['x'] <= tail['middle'] <= face['x'] + face['width'], (tail, face)


# ---------- the header ----------

@pytest.mark.parametrize('hash', ['#plan', '#food', '#kitchen', '#backup'])
def test_the_header_is_one_line_60px_tall(app, calm, hash):
    page = app(calm).open(hash)
    page.evaluate('document.fonts.ready')
    assert page.locator('header').bounding_box()['height'] == 60
    h1 = page.locator('header h1')
    # The heading is the app's name, said once: by the link to Plan that fills it.
    assert h1.locator('a[href="#plan"]').get_attribute('aria-label') == 'Mise en Placid' and h1.locator('.wm').get_attribute('aria-hidden') == 'true'
    assert page.locator('header .tag-line, header .tagline').count() == 0
    # The face, then "MISE EN" and "placid" side by side on one baseline.
    face, a, b = (h1.locator(s).bounding_box() for s in ('svg.bot', '.wm-a', '.wm-b'))
    assert face['x'] < a['x'] and a['x'] + a['width'] <= b['x']
    base = page.evaluate("""() => ['.wm-a', '.wm-b'].map((s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector('header ' + s));
        const e = document.querySelector('header ' + s), m = document.createElement('i'); m.style.cssText = 'display:inline-block;width:0;height:0'; e.append(m);
        const y = m.getBoundingClientRect().bottom; m.remove(); return y; })""")
    assert abs(base[0] - base[1]) <= .5, base
    tabs = page.locator('nav.tabs a')
    assert tabs.all_inner_texts() == ['Cook', 'Plan', 'Food', 'Kitchen', 'Save']
    assert [t.get_attribute('href') for t in tabs.all()] == ['#cook', '#plan', '#food', '#kitchen', '#backup']
    # The tabs are on the logo's line, at the right.
    logo, nav = h1.bounding_box(), page.locator('nav.tabs').bounding_box()
    assert nav['x'] > logo['x'] + logo['width'] and nav['y'] < logo['y'] + logo['height'] and nav['y'] + nav['height'] > logo['y']


@pytest.mark.parametrize('hash', ['#plan', '#food', '#kitchen', '#backup'])
def test_the_open_page_is_underlined_in_pink(app, calm, hash):
    page = app(calm).open(hash)
    pink = page.evaluate("(() => { const i = document.body.appendChild(document.createElement('i')); i.style.color = 'var(--pink)'; return getComputedStyle(i).color; })()")
    lines = page.evaluate("[...document.querySelectorAll('nav.tabs a')].map((a) => [a.getAttribute('href'), a.getAttribute('aria-current'), getComputedStyle(a).borderBottomColor, getComputedStyle(a).borderBottomWidth])")
    assert [l[0] for l in lines if l[1] == 'page'] == [hash]
    assert [l[0] for l in lines if l[2] == pink and float(l[3][:-2]) > 0] == [hash], lines


def test_back_up_is_a_tab_like_the_others_and_opens_a_page_not_a_sheet(app, calm):
    page = app(calm).open('#plan')
    tab = page.locator('nav.tabs a[href="#backup"]')
    assert tab.evaluate('(e) => e.tagName') == 'A'
    look = "(e) => { const s = getComputedStyle(e); return [s.fontFamily, s.fontSize, s.fontWeight, s.color, s.height]; }"
    assert tab.evaluate(look) == page.locator('nav.tabs a[href="#kitchen"]').evaluate(look)
    tab.click()
    page.locator('#v-backup:not([hidden])').wait_for()
    assert page.locator('#modal').is_hidden()
    assert page.locator('#v-backup h2').inner_text() == 'Save'
    assert page.locator('#clockBar').is_hidden()


@pytest.mark.parametrize('width', [599, 390, 389, 360, 359, 320])
def test_under_600px_the_tabs_have_a_line_of_their_own(app, calm, width):
    page = app(calm, size=(width, 844)).open('#plan')
    page.evaluate('document.fonts.ready')
    logo, nav = page.locator('header h1').bounding_box(), page.locator('nav.tabs').bounding_box()
    assert nav['y'] >= logo['y'] + logo['height'] - .5, 'expected the tabs under the logo'
    tops = {round(t.bounding_box()['y']) for t in page.locator('nav.tabs a').all()}
    assert len(tops) == 1 and page.locator('nav.tabs a').count() == 5, 'expected the five tabs on one line'
    assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
    assert page.locator('header').bounding_box()['height'] > 60


@pytest.mark.parametrize('width', [600, 639, 640, 820])
def test_from_600px_the_header_is_one_line(app, calm, width):
    page = app(calm, size=(width, 844)).open('#plan')
    page.evaluate('document.fonts.ready')
    assert page.locator('header').bounding_box()['height'] == 60
    assert page.locator('nav.tabs a').first.get_attribute('href') == '#cook'


def test_the_rehearsal_bar_sits_under_the_header(app, calm):
    doc = copy.deepcopy(calm)
    plan_of(doc)['rehearsalTime'] = 660
    page = app(doc).open('#plan')
    header, bar = page.locator('header').bounding_box(), page.locator('#clockBar').bounding_box()
    assert bar['y'] == header['y'] + header['height']


def test_cook_mode_has_no_header(app, calm):
    page = app(calm).open('#cook')
    assert page.locator('body > header').is_hidden()


# ---------- old addresses ----------

def test_food_sends_plans_from_a_file_to_back_up(app, calm):
    page = app(calm).open('#food')
    link = page.locator('#v-food a.btn.add[href="#backup"]')
    assert link.inner_text() == '+ Add plans from a file'
    link.click()
    page.locator('#v-backup:not([hidden])').wait_for()
    assert page.locator('#modal').is_hidden()


def test_nothing_is_left_that_opens_a_save_and_load_sheet(app, calm):
    a = app(calm)
    for hash in ('#plan', '#food', '#kitchen', '#backup', '#cook'):
        page = a.open(hash)
        assert page.locator('[data-act=data], [data-act=importreplace]').count() == 0, hash
    assert KEY + '.last-copy' not in page.evaluate('Object.keys(localStorage)'), 'expected nothing kept until a copy is made'
