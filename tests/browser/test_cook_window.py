"""Cook mode's timeline dragged sideways, and the way out that stays in view: what a mouse, a finger, a wheel and the
keyboard do to the window, what they must not do, and where the pages sit while the one-column page scrolls."""
import copy
import json

import pytest

from .conftest import ON_THE_DAY, ROOT, plan_of

SPAN = 140
NOW = ON_THE_DAY.hour * 60 + ON_THE_DAY.minute
ONE, TWO, PHONE = (1366, 768), (1366, 1024), (390, 844)
# The minute the window starts at, read off the axis: a time on it, and how far along it is.
LO = """() => { const ax = document.querySelector('#cookAxis'), t = ax.querySelector('.time'), [h, m] = t.textContent.split(':').map(Number);
    const a = ax.getBoundingClientRect(), b = t.getBoundingClientRect(); return h * 60 + m - (b.left + b.width / 2 - a.left) / a.width * 140; }"""
# The middle of a row's track that is in view with nothing over it but its own row, and how wide the axis is.
TRACK = """() => { const mid = (e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
    const t = [...document.querySelectorAll('.ckrow .dtrack')].find((e) => { const b = e.getBoundingClientRect(), top = document.elementFromPoint(...mid(e));
        return b.top > 0 && b.bottom < innerHeight && top?.closest('.ckrow') === e.closest('.ckrow') && !top.closest('.stops'); });
    return [...mid(t), document.querySelector('#cookAxis').offsetWidth, t.closest('.ckrow').dataset.id]; }"""
SCROLLED = "() => document.body.classList.contains('two') ? document.querySelector('#cookRows').scrollTop : scrollY"
BOX = "(e) => { const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, height: b.height }; }"
IN_VIEW = "(e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; }"
ON_TOP = "(e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }"
POINTER = """([kind, x, y, type]) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent(kind, { pointerId: 7, pointerType: type, isPrimary: true,
    clientX: x, clientY: y, button: 0, buttons: kind === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true, composed: true }))"""


@pytest.fixture
def cook(app, calm):
    """Cook mode on the calm day's own day at 13:20, or in a rehearsal at that time, with the timeline in view."""
    def make(size=TWO, rehearsal=False, **more):
        doc = copy.deepcopy(calm)
        if rehearsal: plan_of(doc)['rehearsalTime'] = NOW
        a = app(doc, at=ON_THE_DAY, size=size, **more)
        page = a.open('#cook')
        page.evaluate('document.fonts.ready')
        assert page.evaluate("document.body.classList.contains('two')") == (size == TWO)
        if size != TWO:
            page.evaluate("document.querySelector('#cookRows').scrollIntoView()")
        page.clock.run_for(50)
        return a, page
    return make


def lo(page):
    page.clock.run_for(50)
    return page.evaluate(LO)


def drag(page, dx, dy, steps=8, release=True, start=None):
    """Presses on a row's track and moves by (dx, dy). Gives the row pressed and the axis's width."""
    x, y, width, row = start or page.evaluate(TRACK)
    page.mouse.move(x, y)
    page.mouse.down()
    for n in range(1, steps + 1):
        page.mouse.move(x + dx * n / steps, y + dy * n / steps)
    if release: page.mouse.up()
    page.clock.run_for(50)
    return row, width


def touch(page, dx, dy, steps=8):
    """The same with a finger, as the pointer events a browser sends when it leaves the gesture to the page."""
    x, y, width, row = page.evaluate(TRACK)
    page.evaluate(POINTER, ['pointerdown', x, y, 'touch'])
    for n in range(1, steps + 1):
        page.evaluate(POINTER, ['pointermove', x + dx * n / steps, y + dy * n / steps, 'touch'])
    page.evaluate(POINTER, ['pointerup', x + dx, y + dy, 'touch'])
    page.clock.run_for(50)
    return row, width


@pytest.mark.parametrize('size', [TWO, ONE, PHONE], ids=['two columns', 'one column', 'phone'])
@pytest.mark.parametrize('rehearsal', [False, True], ids=['the day', 'rehearsal'])
def test_a_sideways_drag_with_the_mouse_moves_the_window_and_an_up_and_down_one_scrolls_the_list(cook, size, rehearsal):
    a, page = cook(size, rehearsal)
    home, saved = lo(page), a.saved(page)
    assert abs(home - (NOW - 20)) < 1
    _, width = drag(page, -200, 12)
    assert abs(lo(page) - (home + 200 / width * SPAN)) < 1, 'the window follows the pointer'
    drag(page, 120, -5)
    assert abs(lo(page) - (home + 80 / width * SPAN)) < 1
    # Up and down: the list moves, and the window doesn't.
    was, scrolled = lo(page), page.evaluate(SCROLLED)
    drag(page, 10, -90)
    assert abs(page.evaluate(SCROLLED) - (scrolled + 90)) < 2 and lo(page) == was
    # Neither opens a sheet nor ticks anything, and where the window is isn't saved.
    assert page.locator('#modal').is_hidden()
    assert a.saved(page) == saved
    assert a.errors == []


@pytest.mark.parametrize('size', [TWO, ONE, PHONE], ids=['two columns', 'one column', 'phone'])
def test_a_sideways_drag_with_a_finger_moves_the_window_and_an_up_and_down_one_is_left_to_the_browser(cook, size):
    a, page = cook(size)
    home, saved = lo(page), a.saved(page)
    _, width = touch(page, -160, 20)
    assert abs(lo(page) - (home + 160 / width * SPAN)) < 1
    was = lo(page)
    touch(page, 15, -120)
    assert lo(page) == was, 'an up-and-down drag is the browser\'s scroll, and moves no window'
    assert page.locator('#modal').is_hidden() and a.saved(page) == saved
    # The browser is told so: sideways is the page's to handle, up and down its own.
    assert page.evaluate("[...document.querySelectorAll('#cookAxis, .ckrow .dtrack, .ckrow .ckopen')].every((e) => getComputedStyle(e).touchAction === 'pan-y')")
    assert a.errors == []


def test_a_real_finger_in_chromium_drags_the_window_sideways_and_scrolls_the_page_up_and_down(cook, browser):
    if browser.browser_type.name != 'chromium': pytest.skip('only Chromium can be sent a real touch')
    a, page = cook(ONE, has_touch=True)
    x, y, width, _ = page.evaluate(TRACK)
    cdp = a.context.new_cdp_session(page)
    point = lambda px, py: [{'x': px, 'y': py, 'id': 1}]
    def swipe(dx, dy):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': point(x, y)})
        for n in range(1, 11):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': point(x + dx * n / 10, y + dy * n / 10)})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.clock.run_for(100)
    home, top = lo(page), page.evaluate('scrollY')
    swipe(-180, 10)
    assert abs(lo(page) - (home + 180 / width * SPAN)) < 2
    assert page.evaluate('scrollY') == top and page.locator('#modal').is_hidden()
    was = lo(page)
    swipe(8, -140)
    assert page.evaluate('scrollY') > top + 80, 'the page scrolls under a finger that starts on a track'
    assert lo(page) == was


@pytest.mark.parametrize('size', [TWO, ONE], ids=['two columns', 'one column'])
def test_a_sideways_wheel_moves_the_window_and_so_does_shift_and_the_wheel(cook, size):
    a, page = cook(size)
    x, y, width, _ = page.evaluate(TRACK)
    page.mouse.move(x, y)
    home, scrolled = lo(page), page.evaluate(SCROLLED)
    page.mouse.wheel(150, 0)
    assert abs(lo(page) - (home + 150 / width * SPAN)) < 1
    page.mouse.wheel(-150, 20)
    assert abs(lo(page) - home) < 1
    assert page.evaluate(SCROLLED) == scrolled, 'a sideways wheel scrolls nothing'
    page.keyboard.down('Shift')
    page.mouse.wheel(0, 100)
    page.keyboard.up('Shift')
    assert abs(lo(page) - (home + 100 / width * SPAN)) < 1
    # Up and down is the list's.
    was = lo(page)
    page.mouse.wheel(0, 120)
    page.wait_for_function(f'({SCROLLED})() > {scrolled}', timeout=3000)
    assert lo(page) == was
    # Over the titles, not the timeline, a sideways wheel does nothing.
    if size == TWO:
        page.mouse.move(x - width, y)
        page.mouse.wheel(150, 0)
        assert lo(page) == was
    assert a.errors == []


@pytest.mark.parametrize('how', [drag, touch], ids=['mouse', 'finger'])
def test_a_drag_that_starts_on_a_row_opens_no_sheet_and_ticks_nothing_and_a_tap_still_does_both(cook, how):
    a, page = cook()
    saved = a.saved(page)
    row, _ = how(page, -140, 6)
    assert page.locator('#modal').is_hidden() and a.saved(page) == saved
    # Dragged onto the stops and let go there: still no tick.
    x, y, width, row = page.evaluate(TRACK)
    stops = page.locator(f'.ckrow[data-id="{row}"] .stops').evaluate(BOX)
    how(page, stops['left'] + 30 - x, 0)
    assert a.saved(page) == saved and page.locator('#modal').is_hidden()
    # A press that barely moves is a tap: the row opens its sheet from its track.
    page.keyboard.press('Escape') if not page.locator('#modal').is_hidden() else None
    x, y, width, row = page.evaluate(TRACK)
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 3, y + 2)
    page.mouse.up()
    assert page.locator('#modal').is_visible()
    page.locator('#modalBox [data-act=close]').click()
    # And a stop takes its tap at once, straight after a drag.
    how(page, -60, 0)
    stop = page.locator('.ckrow .stop[aria-pressed=true][data-to=notStarted] + .stop').first
    stop.click()
    assert a.saved(page) != saved
    assert a.errors == []


def test_while_now_is_out_of_view_a_flag_at_that_edge_brings_the_window_back_and_so_does_a_minute(cook):
    a, page = cook()
    flag, home = page.locator('#cookAxis button.flag.away'), lo(page)
    assert flag.count() == 0 and page.locator('#cookAxis span.f-now').count() == 1
    _, width = drag(page, -400, 0)
    assert lo(page) > home + 60
    axis, at = page.locator('#cookAxis').evaluate(BOX), flag.evaluate(BOX)
    assert flag.inner_text() == 'now' and flag.get_attribute('aria-label') == 'Back to now'
    assert abs(at['left'] - axis['left']) < 1, 'now is to the left, so the flag is at the left edge'
    assert 'away-l' in flag.get_attribute('class') and page.locator('#cookAxis span.f-now').count() == 0
    # Its arrowhead is drawn, and points left: a shape, not only a colour.
    arrow = flag.evaluate("(e) => { const s = getComputedStyle(e, '::before'); return [parseFloat(s.borderRightWidth) > 4, s.borderLeftWidth, s.borderRightColor === getComputedStyle(e).color]; }")
    assert arrow == [True, '0px', True]
    flag.click()
    assert abs(lo(page) - home) < 1 and flag.count() == 0
    assert page.evaluate("document.activeElement.id") == 'cookAxis'
    # To the right, once the window is dragged back before now.
    drag(page, 420, 0)
    drag(page, 420, 0)
    assert lo(page) < home - SPAN + 20
    axis, at = page.locator('#cookAxis').evaluate(BOX), flag.evaluate(BOX)
    assert abs(at['right'] - axis['right']) < 1 and 'away-r' in flag.get_attribute('class')
    # A minute after it was last moved it comes back by itself; not before.
    page.clock.run_for(55_000)
    assert lo(page) < home - SPAN + 20
    page.clock.run_for(6_000)
    assert abs(lo(page) - (home + 1)) < 1.5, 'back at now, which is a minute on'
    assert flag.count() == 0
    assert a.errors == []


@pytest.mark.parametrize('size', [TWO, ONE, PHONE], ids=['two columns', 'one column', 'phone'])
def test_the_flag_at_either_edge_is_big_enough_to_tap_and_never_widens_the_page(cook, size):
    a, page = cook(size)
    flag = page.locator('#cookAxis button.flag.away')
    area = "(e) => { const s = getComputedStyle(e, '::after'), b = e.getBoundingClientRect(); return [parseFloat(s.width), parseFloat(s.height), b.left - parseFloat(s.left) * -1, b.right + parseFloat(s.right) * -1]; }"
    for way in (-1, 1):
        for _ in range(8): drag(page, way * 300, 0, steps=3)
        if size == PHONE: page.evaluate("document.querySelector('#cookAxis').scrollIntoView({ block: 'center' })")
        page.clock.run_for(50)
        wide, tall, left, right = flag.evaluate(area)
        assert wide >= 44 and tall >= 44, 'the flag\'s tap area'
        assert left >= -0.5 and right <= page.evaluate('innerWidth') + 0.5, 'its tap area stays on the page'
        assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), 'the page scrolls sideways'
        assert flag.evaluate(ON_TOP)
        if size == PHONE: page.evaluate("document.querySelector('#cookRows').scrollIntoView()")
    assert a.errors == []


def test_a_tick_a_sheet_and_the_half_minute_redraw_leave_the_window_where_it_was_dragged_to(cook):
    a, page = cook()
    home = lo(page)
    _, width = drag(page, -150, 0)
    away = lo(page)
    assert abs(away - (home + 150 / width * SPAN)) < 1
    page.locator('.ckrow .stop[aria-pressed=true][data-to=notStarted] + .stop').first.click()
    assert lo(page) == away, 'a tick'
    x, y, _, _ = page.evaluate(TRACK)
    page.mouse.click(x, y)
    assert page.locator('#modal').is_visible() and lo(page) == away
    # Under an open sheet, dragging does nothing to the window. A press on what's behind the sheet closes it, as ever.
    page.mouse.move(x, 40)
    page.mouse.down()
    page.mouse.move(x - 120, 40, steps=4)
    page.mouse.up()
    assert page.locator('#modal').is_hidden()
    assert lo(page) == away, 'a sheet opened and closed'
    page.clock.run_for(31_000)
    assert lo(page) == away, 'the half-minute redraw: the window stays where it is, though now has moved on'
    # A redraw in the middle of a drag doesn't drop it.
    start = page.evaluate(TRACK)
    drag(page, 60, 0, release=False, start=start)
    page.clock.run_for(31_000)
    page.mouse.move(start[0] + 120, start[1], steps=4)
    page.mouse.up()
    assert abs(lo(page) - (away - 120 / width * SPAN)) < 1
    # Leaving cook mode and coming back, and a reload, open it at now.
    page.evaluate("location.hash = '#plan'")
    page.evaluate("location.hash = '#cook'")
    assert abs(lo(page) - (NOW + 1 - 20)) < 1.5
    drag(page, -150, 0)
    page.reload()
    page.wait_for_selector('#cookAxis .time')
    assert abs(lo(page) - (NOW + 1 - 20)) < 1.5
    assert a.errors == []


def test_the_window_stops_at_the_days_first_row_and_its_last_end(cook):
    a, page = cook()
    for _ in range(12): drag(page, 500, 0, steps=3)
    first = lo(page)
    drag(page, 500, 0, steps=3)
    assert lo(page) == first, 'no earlier than the first row, less its margin'
    starts = page.evaluate("[...document.querySelectorAll('.ckrow .dbar:not(.ghost)')].map((b) => b.getBoundingClientRect().left - document.querySelector('#cookAxis').getBoundingClientRect().left)")
    width = page.locator('#cookAxis').evaluate('(e) => e.offsetWidth')
    assert min(starts) > -1 and min(starts) <= 20 / SPAN * width + 1, 'the first bar is in view, 20 minutes in at most'
    # Held at the end, the window starts back the moment the drag turns round.
    x, y, _, _ = page.evaluate(TRACK)
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 300, y, steps=4)
    page.mouse.move(x + 200, y, steps=4)
    page.mouse.up()
    assert abs(lo(page) - (first + 100 / width * SPAN)) < 1
    for _ in range(16): drag(page, -500, 0, steps=3)
    last = lo(page)
    drag(page, -500, 0, steps=3)
    assert lo(page) == last and last > first + 120
    assert a.errors == []


def test_the_axis_takes_the_focus_and_left_and_right_move_the_window_by_half_an_hour(cook):
    a, page = cook()
    home = lo(page)
    page.locator('#cookAxis').focus()
    page.keyboard.press('ArrowRight')
    assert abs(lo(page) - (home + 30)) < 0.01
    page.keyboard.press('ArrowRight')
    assert abs(lo(page) - (home + 60)) < 0.01
    assert page.locator('#cookAxis button.flag.away').count() == 1
    assert page.evaluate('document.activeElement.id') == 'cookAxis', 'the axis keeps the focus when the flag comes'
    # No further than the day goes.
    for _ in range(4): page.keyboard.press('ArrowRight')
    assert abs(lo(page) - (home + 90)) < 0.01
    # Tab reaches the flag, and Enter on it comes back: a press of a key is never taken for the end of a drag.
    drag(page, -40, 0)
    page.locator('#cookAxis').focus()
    page.keyboard.press('Tab')
    assert page.evaluate("document.activeElement.matches('button.flag.away')")
    page.keyboard.press('Enter')
    assert abs(lo(page) - home) < 0.01 and page.evaluate('document.activeElement.id') == 'cookAxis'
    page.keyboard.press('ArrowLeft')
    assert abs(lo(page) - (home - 30)) < 0.01
    assert a.errors == []


def test_the_plan_is_not_worked_out_again_while_the_window_moves(app, calm):
    a = app(calm, at=ON_THE_DAY)
    source = (ROOT / 'js/model/compute.js').read_text()
    name = 'export function compute(doc, plan, clock, { budget = BUDGET, turn = TURN } = {}) {'
    assert name in source
    a.context.route('**/js/model/compute.js', lambda r: r.fulfill(
        body=source.replace(name, name + ' globalThis.worked = (globalThis.worked || 0) + 1;'), content_type='text/javascript'))
    page = a.open('#cook')
    page.clock.run_for(50)
    home = lo(page)
    page.evaluate('globalThis.worked = 0')
    drag(page, -300, 0, steps=30)
    x, y, _, _ = page.evaluate(TRACK)
    page.mouse.move(x, y)
    page.mouse.wheel(120, 0)
    page.locator('#cookAxis').focus()
    page.keyboard.press('ArrowRight')
    assert lo(page) > home + 60
    page.locator('#cookAxis button.flag.away').click()
    assert abs(lo(page) - home) < 1
    assert page.evaluate('globalThis.worked') == 0
    assert a.errors == []


# ---- the way out stays in view ----

@pytest.mark.parametrize('size', [(1366, 768), (1024, 768), (820, 1180), PHONE], ids=lambda s: f'{s[0]}x{s[1]}')
def test_in_one_column_the_pages_and_key_stay_at_the_top_while_the_page_scrolls_and_plan_leaves_cook_mode(cook, size):
    a, page = cook(size)
    page.evaluate('window.scrollTo(0, 0)')
    row = page.locator('.ckcontrols')
    rest = row.evaluate(BOX)
    assert rest['top'] > 60, 'at the top of the page the row is where it always was, under the clock'
    assert page.locator('.ckcontrols').count() == 1, 'the same row, not a second one'
    page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
    page.clock.run_for(50)
    assert page.evaluate('scrollY') > 400
    stuck = row.evaluate(BOX)
    assert stuck['top'] == 8 and stuck['height'] == rest['height'] and [stuck['left'], stuck['right']] == [rest['left'], rest['right']]
    for control in ('.ckpages a[href="#plan"]', '.ckpages a[href="#food"]', '.ckpages a[href="#kitchen"]', '[data-act=cookkey]'):
        assert page.locator(control).evaluate(IN_VIEW) and page.locator(control).evaluate(ON_TOP), control
    # On one line, with nothing cut.
    assert page.evaluate("[...document.querySelectorAll('.ckcontrols a, .ckcontrols button')].every((e) => e.scrollWidth <= e.clientWidth + 1 && Math.abs(e.getBoundingClientRect().top - document.querySelector('.ckpages a').getBoundingClientRect().top) < 6)")
    assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
    # The axis sticks under it, but on a phone, where it never has.
    head = page.locator('#cookHead').evaluate(BOX)
    if size != PHONE: assert head['top'] == stuck['bottom'] + 8
    # Nothing shows through beside the row or above it.
    assert page.evaluate("(() => { const e = document.elementFromPoint(3, 3); return !e.closest('.ckday'); })()")
    was = page.evaluate('scrollY')
    page.locator('.ckpages a[href="#plan"]').click()
    page.wait_for_function("location.hash === '#plan' && !document.body.classList.contains('cook')", timeout=3000)
    assert was > 400
    assert a.errors == []


@pytest.mark.parametrize('size', [(1366, 768), (1024, 768), PHONE], ids=lambda s: f'{s[0]}x{s[1]}')
def test_in_one_column_a_row_brought_into_view_rests_below_the_stuck_row_and_the_axis(cook, size):
    a, page = cook(size)
    clear = "(sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return Math.min(...[...document.querySelectorAll('.ckcontrols, #cookHead')].filter((e) => getComputedStyle(e).position === 'sticky').map((e) => b.top - e.getBoundingClientRect().bottom)); }"
    # The "To confirm" group and the first row, each scrolled to as the browser does for a link or a focus.
    for target in ('#ckGroup', '.ckrow', '.ckrow:nth-of-type(6)'):
        page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
        page.evaluate("(sel) => document.querySelector(sel).scrollIntoView()", target)
        page.clock.run_for(50)
        assert page.evaluate(clear, target) >= -8.5, f'{target} is under the stuck row'
    # Focus by the keyboard: the row's own button, and its stops, are in view and take a tap.
    page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
    page.locator('.ckrow .ckopen').first.focus()
    page.clock.run_for(50)
    first = page.locator('.ckrow').first
    assert page.evaluate(clear, '.ckrow') >= -0.5
    # Its stops take a tap, and its time is clear of what's stuck. The row's own tap lies over its time by design.
    assert first.locator('.stops .stop[aria-pressed=true]').first.evaluate(ON_TOP), 'a stop is covered'
    assert page.evaluate(clear, '.ckrow .time') >= -0.5
    # A sheet opens over the stuck row, not under it.
    first.locator('.ckopen').click()
    assert page.locator('#modalBox').evaluate(ON_TOP) and page.locator('#modalBox [data-act=close]').evaluate(ON_TOP)
    assert a.errors == []


def test_two_columns_are_as_they_were_the_row_is_in_the_column_and_nothing_sticks(cook):
    a, page = cook(TWO)
    row, head = page.locator('.ckcontrols'), page.locator('#cookHead')
    assert row.evaluate("(e) => getComputedStyle(e).position") == 'static'
    assert head.evaluate("(e) => getComputedStyle(e).position") == 'relative' and head.evaluate(BOX)['top'] == 0
    col = page.locator('#nowCol').evaluate(BOX)
    assert col['height'] == 1024 and page.evaluate('document.documentElement.scrollHeight') == 1024
    assert a.errors == []
