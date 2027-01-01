"""What only a drawn page shows: how big a control's tappable part is, what lines up, and what a press looks like."""
import copy
import json

import pytest

from .conftest import ON_THE_DAY, plan_of

# Each control's tappable box: its own, its label's for a checkbox, a radio or a file chooser, or its ::before's
# for a bar in a lane or a time that's a link, which are drawn smaller than they can be tapped, or its ::after's
# for a row in cook mode, where it's the whole row, and a job in the any-time panel, where it's its name and detail.
# One of the three stops is 44 wide at least, inside a control 52 tall with its edge. Cook mode's pages and its oven
# and wash-up line are 44 tall. A ready time in a row has the room under its row's title, found by where a tap
# lands: 24 tall on a phone, and beside the stops 35 before a finish time is set (test_finish_time.py has the 44
# after).
SMALL = """(least) => [...document.querySelectorAll('button, a[href], select, input, textarea')].filter((e) => {
    if (e.matches('.modal *') !== !!document.querySelector('.modal:not([hidden])')) return false;
    return e.checkVisibility({ visibilityProperty: true }) && !e.matches('.toggle > input');
}).flatMap((e) => {
    const target = e.matches('[type=checkbox], [type=file]') ? e.closest('label') : e;
    let { width, height } = target.getBoundingClientRect();
    if (e.matches('.lbar, .whenlink')) { const s = getComputedStyle(e, '::before'); width = parseFloat(s.width); height = parseFloat(s.height); }
    const ready = e.matches('.cklabel .whenlink[data-act=finish]');
    if (ready) { e.scrollIntoView({ block: 'center' });
        const b = e.getBoundingClientRect(), on = (x, y) => document.elementFromPoint(x, y) === e;
        width = height = 0;
        for (let y = b.top - 60; y < b.bottom + 60; y += .5) if (on((b.left + b.right) / 2, y)) height += .5;
        for (let x = b.left - 30; x < b.right + 30; x += .5) if (on(x, (b.top + b.bottom) / 2)) width += .5; }
    if (e.matches('.ckopen, .anyopen')) { const s = getComputedStyle(e, '::after'); width = parseFloat(s.width); height = parseFloat(s.height); }
    if (e.matches('.stop') && Math.round(e.closest('.stops').getBoundingClientRect().height) !== 52) return [`${e.outerHTML.slice(0, 90)} is in a control that isn't 52 tall`];
    const need = e.matches('.stop') ? 48 : ready ? (innerWidth < 700 ? 24 : 35) : e.matches('.ckfold, .lbar, .whenlink, .ckpages > a, .ckmore, .anyopen') ? 44 : e.closest('header, .clock, footer, .modal:not(.cook *), .kitused') ? 48 : least;
    return height >= need - .5 && width >= (e.matches('.lbar, .stop, .whenlink') ? 43.5 : 47.5) ? [] : [`${e.outerHTML.slice(0, 90)} is ${width.toFixed(1)}×${height.toFixed(1)}`];
})"""
LEFT = "(sel) => { const e = document.querySelector(sel), s = getComputedStyle(e); return e.getBoundingClientRect().left + parseFloat(s.paddingLeft); }"
SIZES = [(1366, 1024), (1024, 1366), (390, 844)]


@pytest.fixture
def open_step(calm):
    doc = copy.deepcopy(calm)
    doc['ui']['openItems'] = {i['id']: True for i in plan_of(doc)['items']}
    return doc


@pytest.mark.parametrize('size', SIZES)
@pytest.mark.parametrize('hash, least', [('#plan', 52), ('#cook', 48), ('#food', 48), ('#kitchen', 48)])
def test_every_control_is_big_enough_to_tap(app, open_step, hash, least, size):
    page = app(open_step, at=ON_THE_DAY, size=size).open(hash)
    if hash == '#food':
        page.locator('.prow:not(.pabout)').first.click()
    assert page.evaluate("document.querySelectorAll('button').length") > 20
    assert page.evaluate(SMALL, least) == []
    if hash == '#cook':
        page.locator('.ckanybtn').click()
        assert page.locator('.anycard .anyopen').count() >= 1 and page.evaluate(SMALL, least) == []


@pytest.mark.parametrize('size', SIZES)
def test_every_control_in_the_lanes_is_big_enough_to_tap(app, calm, size):
    """Ordered by oven: a bar's tap area is 44px each way at the least, and an oven's name is a control like any other."""
    doc = copy.deepcopy(calm)
    doc['ui']['planOrder'] = 'oven'
    page = app(doc, at=ON_THE_DAY, size=size).open('#plan')
    assert page.locator('.lanes .lbar').count() > 8
    assert page.evaluate(SMALL, 52) == []


def cut_short(doc):
    return json.dumps(doc)[:-400]


@pytest.mark.parametrize('size', SIZES)
@pytest.mark.parametrize('saved', ['readable', 'unreadable'])
def test_every_control_on_back_up_is_big_enough_to_tap(app, calm, size, saved):
    """A 48px page, in every state: plain, with the paste box open, after a load, and with a copy that can't be read."""
    page = app(calm if saved == 'readable' else cut_short(calm), size=size).open('#backup')
    assert page.locator('#v-backup button, #v-backup label.filebtn').count() >= 6
    assert page.locator('.unreadable').count() == (saved == 'unreadable')
    assert page.evaluate(SMALL, 48) == []
    page.locator('[data-act=paste]').click()
    page.locator('#importBox').fill('not a plan')
    page.locator('[data-act=import]').click()
    assert page.evaluate(SMALL, 48) == []
    page.locator('[data-act=example]').click()
    page.locator('#loadStatus > p:not(.why)').first.wait_for()
    # The plans it added each have a button; the example was already here where the plans could be read.
    assert page.locator('#loadStatus [data-act=switchto]').count() == (0 if saved == 'readable' else 4)
    assert page.evaluate(SMALL, 48) == []
    assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), 'expected nothing to scroll sideways'


@pytest.mark.parametrize('size', SIZES)
def test_every_control_on_the_first_visit_is_big_enough_to_tap(app, size):
    page = app(size=size).open('')
    assert page.locator('#v-welcome a.stepto').count() == 3
    assert page.evaluate(SMALL, 48) == []


@pytest.mark.parametrize('size', SIZES)
@pytest.mark.parametrize('hash', ['#plan', '#backup'])
def test_the_header_tabs_keep_their_size(app, calm, hash, size):
    page = app(calm, size=size).open(hash)
    tabs = page.evaluate("[...document.querySelectorAll('nav.tabs a')].map((a) => { const b = a.getBoundingClientRect(); return [a.textContent, b.width, b.height]; })")
    assert [t[0] for t in tabs] == ['Cook', 'Plan', 'Food', 'Kitchen', 'Save']
    assert all(w >= 47.5 and h >= 47.5 for _, w, h in tabs), tabs


def test_a_sheets_controls_are_big_enough_to_tap(app, calm):
    page = app(calm).open('#backup')
    page.locator('[data-act=reset]').click()
    page.wait_for_selector('.modal:not([hidden])')
    assert page.locator('#modalBox button').count() >= 2
    assert page.evaluate(SMALL, 48) == []


@pytest.mark.parametrize('size', SIZES)
def test_no_two_stops_in_the_column_can_be_tapped_at_once(app, calm, size):
    page = app(calm, at=ON_THE_DAY, size=size).open('#cook')
    boxes = page.evaluate("[...document.querySelectorAll('#nowCol .stop')].filter((e) => e.offsetParent).map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })")
    assert len(boxes) > 3
    # The stop that's chosen has an outline, which lies over the edge of the one beside it.
    apart = lambda a, b: a[2] <= b[0] + 2.5 or b[2] <= a[0] + 2.5 or a[3] <= b[1] + .5 or b[3] <= a[1] + .5
    assert all(apart(a, b) for n, a in enumerate(boxes) for b in boxes[n + 1:]), boxes
    assert all(b[2] - b[0] >= 44 - .5 for b in boxes), boxes


@pytest.mark.parametrize('width', [1366, 1600])
def test_each_page_has_one_left_edge(app, calm, width):
    a = app(calm, size=(width, 1024))
    page = a.open('#plan')
    edges = {s: page.evaluate(LEFT, s) for s in ('header .top', '.daytop', '.rows', '.kitused')}
    assert set(edges.values()) == {20}, edges
    page.locator('#dayRows .stop').first.wait_for()
    for hash, body in (('#food', '#v-food'), ('#kitchen', '#v-kitchen')):
        other = a.open(hash)
        assert other.evaluate(LEFT, 'header .top') == other.evaluate(LEFT, body), hash


def test_the_clock_bar_lines_up_with_plan(app, calm):
    plan_of(calm)['rehearsalTime'] = '11:00'
    page = app(calm).open('#plan')
    assert page.locator('#clockBar').is_visible()
    assert page.evaluate(LEFT, '#clockBar .wrap') == 20


def test_every_rows_time_and_title_start_on_one_edge(app, calm):
    page = app(calm, at=ON_THE_DAY).open('#plan')
    page.evaluate("document.querySelector('[data-act=window][data-v=all]')?.click()")
    for part in ('.dt .time', '.dtitle'):
        lefts = page.evaluate("(s) => [...document.querySelectorAll('#dayRows .drow ' + s)].map((e) => Math.round(e.getBoundingClientRect().left))", part)
        assert len(lefts) > 10 and len(set(lefts)) == 1, (part, set(lefts))
    assert page.locator('.k-serve').count() > 0


def test_a_disabled_button_is_not_dashed(app, calm):
    plan_of(calm)['items'][0]['parts'][0]['readyEarlyMins'] = 0
    page = app(calm).open('#plan')
    page.locator('#dayRows .drow.k-oven .dmain').first.click()
    off = page.locator('.nudge button:disabled')
    assert off.count() > 0
    assert off.first.evaluate('(e) => getComputedStyle(e).borderTopStyle') == 'solid'


def test_what_went_wrong_with_a_load_has_the_broken_badge_and_what_it_did_has_none(app, calm):
    page = app(calm).open('#backup')
    page.locator('[data-act=paste]').click()
    load, status = page.locator('[data-act=import]'), page.locator('#loadStatus')
    page.locator('#importBox').fill('not a plan')
    load.click()
    assert status.locator('.b-broken').count() == 1
    page.locator('[data-act=example]').click()
    page.locator('#loadStatus > p:not(.why)').first.wait_for()
    assert status.locator('.badge').count() == 0
    load.click()
    assert status.locator('.b-broken').count() == 1
    # The chooser, "Bring it in", what was said and the last line share an edge, in that order down the block.
    chooser, said, last = (page.locator(s).bounding_box() for s in ('label:has(#importFile)', '#loadStatus', '.nofile'))
    at = load.bounding_box()
    assert chooser['x'] == at['x'] == said['x'] == last['x']
    assert chooser['y'] + chooser['height'] <= at['y'] < said['y'] < last['y']


def test_start_cooking_is_pink_only_while_nothing_is_broken(app, calm, example):
    start = 'el => [el.classList.contains("primary"), el.classList.contains("secondary")]'
    assert app(calm).open('#plan').locator('.startcook').evaluate(start) == [True, False]
    wrong = copy.deepcopy(example)
    wrong['currentPlanId'] = 'wrong'
    page = app(wrong).open('#plan')
    assert page.locator('.fixbox .btn.primary').count() == 1
    assert page.locator('.startcook').evaluate(start) == [False, True]
    page.locator('.fixbox .btn.primary').click()
    page.locator('.says').wait_for()
    assert page.locator('#fixBox .btn.primary').count() == 1
    assert page.locator('.startcook').evaluate(start) == [False, True]
    page.locator('#fixBox .btn.primary').click()
    page.wait_for_function("!document.querySelector('#fixBox > *')")
    assert page.locator('.startcook').evaluate(start) == [True, False]


@pytest.mark.parametrize('hash, selector, turns', [
    ('#plan', '.btn.primary', 'ink'), ('#food', '.btn.secondary', 'ink'), ('#food', '.btn.add', 'ink'), ('#backup', '.btn.primary', 'ink'), ('#backup', 'label.btn.secondary', 'ink'),
    ('#plan', '.toggle [aria-pressed=false]', 'ink'), ('#food', 'button.dhead', 'pressed'), ('#food', '.prow', 'pressed'), ('#food', '[role=tab][aria-selected=false]', 'pressed'), ('#plan', '#dayRows button.stop', 'pressed'),
    ('#plan', '#dayRows .stop[aria-pressed=true]', 'pressed'), ('#plan', '#nextUp .lateband .stop, #nextUp .stop', 'pressed'), ('#cook', '#v-cook .ckrow .stop[aria-pressed=false]', 'pressed'),
    ('#cook', '#v-cook .ckcard .stop[aria-pressed=false]', 'pressed'), ('#cook', '#v-cook .ckcard .stop[aria-pressed=true]', 'pressed'),
])
def test_a_press_shows(app, calm, hash, selector, turns):
    page = app(calm, at=ON_THE_DAY).open(hash)
    at = page.locator(selector if selector.startswith('#v-cook') else f'.view:not([hidden]) {selector}').first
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
