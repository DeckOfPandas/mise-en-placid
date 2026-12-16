"""What only a drawn page shows: how big a control's tappable part is, what lines up, and what a press looks like."""
import copy

import pytest

from .conftest import ON_THE_DAY, plan_of

# Each control's tappable box: its own, its label's for a checkbox or radio, or its ::before's for a tick.
SMALL = """(least) => [...document.querySelectorAll('button, a[href], select, input, textarea, [type=file]')].filter((e) => {
    if (e.matches('.modal *') !== !!document.querySelector('.modal:not([hidden])')) return false;
    return e.checkVisibility({ visibilityProperty: true }) && !e.matches('.toggle > input');
}).flatMap((e) => {
    const target = e.matches('[type=checkbox]') ? e.closest('label') : e;
    let { width, height } = target.getBoundingClientRect();
    if (e.matches('.tick')) { const s = getComputedStyle(e, '::before'); width = parseFloat(s.width); height = parseFloat(s.height); }
    const need = e.matches('.tick') ? 52 : e.closest('header, footer, .modal:not(.cook *), .kitused') ? 48 : least;
    return height >= need - .5 && width >= 47.5 ? [] : [`${e.outerHTML.slice(0, 90)} is ${width.toFixed(1)}×${height.toFixed(1)}`];
})"""
LEFT = "(sel) => { const e = document.querySelector(sel), s = getComputedStyle(e); return e.getBoundingClientRect().left + parseFloat(s.paddingLeft); }"
SIZES = [(1366, 1024), (1024, 1366), (390, 844)]


@pytest.fixture
def open_step(calm):
    doc = copy.deepcopy(calm)
    doc['ui']['openItems'] = {i['id']: True for i in plan_of(doc)['items']}
    return doc


@pytest.mark.parametrize('size', SIZES)
@pytest.mark.parametrize('hash, least', [('#plan', 52), ('#cook', 52), ('#food', 48), ('#kitchen', 48)])
def test_every_control_is_big_enough_to_tap(app, open_step, hash, least, size):
    page = app(open_step, at=ON_THE_DAY, size=size).open(hash)
    if hash == '#food':
        page.locator('[data-act=editstep]').first.click()
    assert page.evaluate("document.querySelectorAll('button').length") > 20
    assert page.evaluate(SMALL, least) == []


def test_a_sheets_controls_are_big_enough_to_tap(app, calm):
    page = app(calm).open('#food')
    page.locator('[data-act=data]').first.click()
    page.wait_for_selector('.modal:not([hidden])')
    assert page.evaluate(SMALL, 48) == []


@pytest.mark.parametrize('size', SIZES)
def test_no_two_ticks_in_next_can_be_tapped_at_once(app, calm, size):
    page = app(calm, at=ON_THE_DAY, size=size).open('#cook')
    middles = page.evaluate("[...document.querySelectorAll('.nextgrid .tick')].map((e) => { const b = e.getBoundingClientRect(); return b.top + b.height / 2; })")
    assert len(middles) > 1
    assert all(b - a >= 52 - .5 for a, b in zip(middles, middles[1:])), middles


@pytest.mark.parametrize('width', [1366, 1600])
def test_each_page_has_one_left_edge(app, calm, width):
    a = app(calm, size=(width, 1024))
    page = a.open('#plan')
    edges = {s: page.evaluate(LEFT, s) for s in ('header .top', '.daytop', '.rows', '.kitused')}
    assert set(edges.values()) == {20}, edges
    page.locator('#dayRows .tick').first.wait_for()
    for hash, body in (('#food', '#v-food'), ('#kitchen', '#v-kitchen')):
        other = a.open(hash)
        assert other.evaluate(LEFT, 'header .top') == other.evaluate(LEFT, body), hash


def test_the_clock_bar_lines_up_with_plan(app, calm):
    plan_of(calm)['rehearsalTime'] = '11:00'
    page = app(calm).open('#plan')
    assert page.locator('#clockBar').is_visible()
    assert page.evaluate(LEFT, '#clockBar .wrap') == 20


@pytest.mark.parametrize('hash', ['#plan', '#cook'])
def test_every_rows_time_and_title_start_on_one_edge(app, calm, hash):
    page = app(calm, at=ON_THE_DAY).open(hash)
    page.evaluate("document.querySelector('[data-act=window][data-v=all]')?.click()")
    for part in ('.dt .time', '.dtitle'):
        lefts = page.evaluate("(s) => [...document.querySelectorAll('#dayRows .drow ' + s)].map((e) => Math.round(e.getBoundingClientRect().left))", part)
        assert len(lefts) > 10 and len(set(lefts)) == 1, (part, set(lefts))
    assert page.locator('.k-serve').count() > 0


COVERS = """() => {
    const box = (e) => e.getBoundingClientRect(), exit = box(document.querySelector('.cookexit'));
    const text = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()]; };
    const hit = (b) => b.width && b.height && b.left < exit.right && b.right > exit.left && b.top < exit.bottom && b.bottom > exit.top;
    const near = [...document.querySelectorAll('.daytop .tick, .daytop button, .daybar > *, .fixbox, .axisrow, .cookclock > :not([hidden]), .keybtn')].filter((e) => hit(box(e)));
    return [...near, ...[...document.querySelectorAll('.nextgrid > *')].filter((e) => text(e).some(hit))].map((e) => e.outerHTML.slice(0, 80));
}"""


@pytest.mark.parametrize('size', SIZES)
@pytest.mark.parametrize('plan, real', [('calm', True), ('calm', False), ('mid', False), ('wrong', False)])
def test_exit_cook_mode_is_under_the_clock_and_covers_nothing(app, calm, example, plan, real, size):
    doc = calm if real else copy.deepcopy(example)
    doc['currentPlanId'] = plan
    page = app(doc, at=ON_THE_DAY, size=size).open('#cook')
    for step in ('as it opens', 'with the proposal'):
        assert page.evaluate(COVERS) == [], step
        assert page.evaluate("document.querySelector('.cookexit').getBoundingClientRect().bottom <= document.querySelector('.daybar').getBoundingClientRect().top")
        clock, exit_ = page.locator('.cookclock .cc').bounding_box(), page.locator('.cookexit').bounding_box()
        assert exit_['y'] >= clock['y'] + clock['height'] - 1
        assert abs(exit_['x'] + exit_['width'] - clock['x'] - clock['width']) < 1
        if not page.locator('[data-act=fixme]').count():
            break
        page.locator('[data-act=fixme]').click()
    page.locator('.cookexit').click()
    assert page.evaluate('location.hash') == '#plan'


@pytest.mark.parametrize('size', SIZES)
def test_the_plans_name_is_whole_in_cook_mode(app, calm, size):
    name = app(calm, size=size).open('#cook').locator('.mealtitle input')
    assert name.evaluate('(e) => e.scrollWidth <= e.clientWidth + 1')


def test_a_disabled_button_is_not_dashed(app, calm):
    plan_of(calm)['items'][0]['parts'][0]['readyEarlyMins'] = 0
    page = app(calm).open('#plan')
    page.locator('#dayRows .drow.k-oven .dmain').first.click()
    off = page.locator('.nudge button:disabled')
    assert off.count() > 0
    assert off.first.evaluate('(e) => getComputedStyle(e).borderTopStyle') == 'solid'


def test_what_a_load_did_is_in_ink_and_what_went_wrong_is_not(app, calm):
    page = app(calm).open('#food')
    page.locator('[data-act=data]').first.click()
    colour = "(v) => { const i = document.body.appendChild(document.createElement('i')); i.style.color = `var(${v})`; return getComputedStyle(i).color; }"
    said = '(e) => getComputedStyle(e).color'
    load, status = page.locator('[data-act=import]'), page.locator('#loadStatus')
    page.locator('#importBox').fill('not a plan')
    load.click()
    assert status.evaluate(said) == page.evaluate(colour, '--bad')
    page.locator('[data-act=example]').click()
    page.locator('#loadStatus p').first.wait_for()
    assert status.evaluate(said) == page.evaluate(colour, '--ink')
    load.click()
    assert status.evaluate(said) == page.evaluate(colour, '--bad')
    chooser, example = page.locator('#importFile').bounding_box(), page.locator('[data-act=example]').bounding_box()
    at = load.bounding_box()
    assert chooser['x'] == at['x'] == example['x']
    assert chooser['y'] + chooser['height'] <= at['y'] < example['y']


def test_start_cooking_is_pink_only_while_nothing_is_broken(app, calm, example):
    start = 'el => [el.classList.contains("primary"), el.classList.contains("secondary")]'
    assert app(calm).open('#plan').locator('.startcook').evaluate(start) == [True, False]
    wrong = copy.deepcopy(example)
    wrong['currentPlanId'] = 'wrong'
    page = app(wrong).open('#plan')
    assert page.locator('.fixbox .btn.primary').count() == 1
    assert page.locator('.startcook').evaluate(start) == [False, True]
    page.locator('.fixbox .btn.primary').click()
    page.locator('.fixbox.prop').wait_for()
    assert page.locator('.fixbox .btn.primary').count() == 1
    assert page.locator('.startcook').evaluate(start) == [False, True]
    page.locator('.fixbox .btn.primary').click()
    page.wait_for_function("!document.querySelector('.fixbox')")
    assert page.locator('.startcook').evaluate(start) == [True, False]


@pytest.mark.parametrize('hash, selector, turns', [
    ('#plan', '.btn.primary', 'ink'), ('#food', '.btn.secondary', 'ink'), ('#food', '.btn.add', 'ink'),
    ('#plan', '.toggle [aria-pressed=false]', 'ink'), ('#food', '.dhead', 'pressed'), ('#plan', '#dayRows button.tick', 'pressed'),
])
def test_a_press_shows(app, calm, hash, selector, turns):
    page = app(calm, at=ON_THE_DAY).open(hash)
    at = page.locator(f'.view:not([hidden]) {selector}').first
    at.scroll_into_view_if_needed()
    look = 'el => getComputedStyle(el).backgroundColor'
    wanted = page.evaluate("(n) => { const i = document.body.appendChild(document.createElement('i')); i.style.color = `var(--${n})`; return getComputedStyle(i).color; }", turns)
    box = at.bounding_box()
    page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    assert at.evaluate(look) != wanted
    page.mouse.down()
    assert at.evaluate(look) == wanted
    page.mouse.move(2, 2)
    page.mouse.up()
