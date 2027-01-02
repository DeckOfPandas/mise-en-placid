"""Cook mode's timeline dragged sideways, and the way out that stays in view: what a mouse, a finger, a wheel and the
keyboard do to the window, what they must not do, and where the pages sit while the one-column page scrolls."""
import copy
import json
import time

import pytest

from .conftest import ON_THE_DAY, count_compute, plan_of

SPAN = 140
NOW = ON_THE_DAY.hour * 60 + ON_THE_DAY.minute
ONE, TWO, PHONE = (1024, 768), (1366, 1024), (390, 844)
# Wide enough for two columns but too short for them: one column, by its height.
SHORT = (1366, 540)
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
        two = size[0] >= 1100 and size[1] >= 560
        assert page.evaluate("document.body.classList.contains('two')") == two
        if not two:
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
@pytest.mark.parametrize('wait', [0.05, 0.3])
def test_a_tick_tapped_straight_after_a_real_finger_drags_the_window_is_not_lost(cook, browser, size, wait):
    """A finger that lifts while it's still moving starts a fling in Chromium, and the tap that stops a fling is thrown
    away. The drag's first move is kept from the browser, so there is none."""
    if browser.browser_type.name != 'chromium': pytest.skip('only Chromium can be sent a real touch')
    a, page = cook(size, has_touch=True)
    cdp = a.context.new_cdp_session(page)
    send = lambda kind, *at: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': 1} for x, y in at]})
    # A row's stop that isn't chosen, in view with nothing over it: where it is, whose it is and which it is.
    stop = """() => { for (const e of document.querySelectorAll('.ckrow .stop[aria-pressed=false]')) { const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        if (y > 0 && y < innerHeight && e.contains(document.elementFromPoint(x, y))) return [x, y, e.closest('.ckrow').dataset.id, e.dataset.to]; } }"""
    way = -1
    for go in range(4):
        # A minute without a touch has taken the list back to its top.
        if size != TWO: page.evaluate("document.querySelector('#cookRows').scrollIntoView()")
        home, saved = lo(page), a.saved(page)
        x, y, width, _ = page.evaluate(TRACK)
        send('touchStart', (x, y))
        for n in range(1, 11): send('touchMove', (x + way * 12 * n, y + n))
        send('touchEnd')
        time.sleep(wait)
        sx, sy, row, to = page.evaluate(stop)
        send('touchStart', (sx, sy))
        send('touchEnd')
        page.wait_for_function(f"document.querySelector('.ckrow[data-id=\"{row}\"] .stop[data-to={to}]').getAttribute('aria-pressed') === 'true'", timeout=2000)
        assert a.saved(page) != saved, 'the tick is saved'
        assert abs(lo(page) - (home - way * 120 / width * SPAN)) < 2, 'and the window moved with the finger'
        # Let the tick's hold end, and the window go home, before the next go.
        page.clock.run_for(61_000)
    assert a.errors == []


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
    assert flag.inner_text() == 'now' and flag.get_attribute('aria-label') == 'Return to now'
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


# Every flag and every time on the axis, boxed: what it is, and where, with left and right measured from the axis's start.
ON_AXIS = """() => { const ax = document.querySelector('#cookAxis'), a = ax.getBoundingClientRect();
    return { width: a.width, boxes: [...ax.querySelectorAll('.flag, :scope > .time')].map((e) => { const b = e.getBoundingClientRect();
        return { what: (e.className + ' ' + e.textContent).replace(/\\s+/g, ' ').trim(), left: b.left - a.left, right: b.right - a.left, top: b.top, bottom: b.bottom }; }) }; }"""


@pytest.mark.parametrize('size, at, low, fix', [((1100, 800), (13, 20), True, False), ((1100, 800), (14, 50), True, False), (TWO, (14, 50), False, False), (PHONE, (13, 20), False, False),
                                                ((1100, 800), (13, 20), True, True), (PHONE, (13, 20), True, True)],
                         ids=['1100 at 13:20', '1100 at 14:50', '1366 at 14:50', 'phone at 13:20', '1100 with a fix showing', 'phone with a fix showing'])
def test_no_flag_covers_another_flag_or_a_time_or_runs_off_the_axis_wherever_the_window_is(app, calm, size, at, low, fix):
    """low: a serving flag is a row down at some window: the axis is too short for two side by side, or a proposed time is showing."""
    doc = copy.deepcopy(calm)
    if fix:
        # The parboiling said at 13:00 not to have started, and Placido asked: his proposal shows.
        parboil = next(s['id'] for i in plan_of(doc)['items'] if i['name'] == 'Roast potatoes' for s in i['parts'][0]['steps'] if s['label'] == 'Parboil')
        plan_of(doc)['progress'] = {parboil: {'state': 'notStarted', 'saidAt': 13 * 60}}
    a = app(doc, at=ON_THE_DAY.replace(hour=at[0], minute=at[1]), size=size)
    page = a.open('#cook')
    page.evaluate('document.fonts.ready')
    if fix:
        page.locator('[data-act=fixme]').click()
        assert page.locator('[data-act=fixdo]').count() == 1
    if size == PHONE:
        page.evaluate("document.querySelector('#cookRows').scrollIntoView()")
    page.clock.run_for(50)
    axis, away = page.locator('#cookAxis'), page.locator('#cookAxis button.flag.away')
    axis.focus()
    home = axis.inner_html()
    seen, taps, pairs = [], 0, 0
    # Where it opens, on to the day's end, back with a tap on the "now" button, towards the day's start, and back again.
    for key in [None] + ['ArrowRight'] * 4 + ['tap'] + ['ArrowLeft'] * 9 + ['tap']:
        if key == 'tap':
            # At 14:50 the day ends with now still in view: there is no button, and the window goes back from there.
            if away.count() == 0: continue
            away.click()
            page.clock.run_for(50)
            assert axis.inner_html() == home, 'a tap on the "now" button brings the window back to where it opened'
            taps += 1
        elif key:
            page.keyboard.press(key)
            page.clock.run_for(50)
        got = page.evaluate(ON_AXIS)
        boxes, wide = got['boxes'], got['width']
        where = f'after {len(seen)} stops'
        assert [b['what'] for b in boxes if b['left'] < -0.5 or b['right'] > wide + 0.5] == [], f'{where}: off an end of the axis'
        assert [(b['what'], c['what']) for i, b in enumerate(boxes) for c in boxes[i + 1:]
                if b['left'] < c['right'] - 0.5 and c['left'] < b['right'] - 0.5 and b['top'] < c['bottom'] - 0.5 and c['top'] < b['bottom'] - 0.5] == [], f'{where}: one on another'
        # Two times keep a character clear between them, and a time is five characters.
        times = sorted((b for b in boxes if b['what'].startswith('time')), key=lambda b: b['left'])
        assert [(b['what'], c['what']) for b, c in zip(times, times[1:]) if c['left'] - b['right'] < (b['right'] - b['left']) / 5 - 0.5] == [], f'{where}: two times with no clear gap'
        pairs += len(times) - 1 if times else 0
        # Now out of view has its button, with nothing over it; in view it has its line in the rows.
        assert away.count() == (0 if page.locator('#cookRows .vl.now').count() else 1), f'{where}: the "now" button'
        assert away.count() == 0 or away.evaluate(ON_TOP), f'{where}: something is over the "now" button'
        seen.append([b['what'] for b in boxes])
    flags = [what for stop in seen for what in stop]
    # At 1100 wide the axis is too short for every half-hour, and has the full hours alone: half as many times.
    times, hours = [what for what in flags if what.startswith('time')], size[0] == 1100
    assert sum('f-serve' in what for what in flags) >= 6 and len(times) >= (10 if hours else 20) and pairs >= 3
    assert any(what.endswith(':30') for what in times) != hours
    assert sum(any('away' in what for what in stop) for stop in seen) >= 5 and sum(any(what.startswith('flag f-now') and 'away' not in what for what in stop) for stop in seen) >= 3
    assert any('f-serve low' in what for what in flags) == low
    assert any('gone' in what for what in flags) == fix
    assert taps == (1 if at == (14, 50) else 2)
    assert a.errors == []


def test_the_plan_is_not_worked_out_again_while_the_window_moves(app, calm):
    a = app(calm, at=ON_THE_DAY)
    count_compute(a.context)
    page = a.open('#cook')
    page.clock.run_for(50)
    home = lo(page)
    assert page.evaluate('globalThis.worked') > 0, 'the count is of the compute() the page runs'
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

@pytest.mark.parametrize('size', [SHORT, (1024, 768), (820, 1180), PHONE], ids=lambda s: f'{s[0]}x{s[1]}')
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


@pytest.mark.parametrize('size', [SHORT, (1024, 768), PHONE], ids=lambda s: f'{s[0]}x{s[1]}')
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


@pytest.mark.parametrize('size', [TWO, (1366, 768), (1180, 750), (1195, 642)], ids=lambda s: f'{s[0]}x{s[1]}')
def test_two_columns_are_as_they_were_the_row_is_in_the_column_and_nothing_sticks(cook, size):
    a, page = cook(size)
    row, head = page.locator('.ckcontrols'), page.locator('#cookHead')
    assert row.evaluate("(e) => getComputedStyle(e).position") == 'static'
    assert head.evaluate("(e) => getComputedStyle(e).position") == 'relative' and head.evaluate(BOX)['top'] == 0
    col = page.locator('#nowCol').evaluate(BOX)
    assert col['height'] == size[1] and page.evaluate('document.documentElement.scrollHeight') == size[1]
    # The way out is in the column, in view without a scroll, and Plan leaves cook mode.
    for control in ('.ckpages a[href="#plan"]', '.ckpages a[href="#food"]', '.ckpages a[href="#kitchen"]', '[data-act=cookkey]'):
        assert page.locator(control).evaluate(IN_VIEW) and page.locator(control).evaluate(ON_TOP), control
    page.locator('.ckpages a[href="#plan"]').click()
    page.wait_for_function("location.hash === '#plan' && !document.body.classList.contains('cook')", timeout=3000)
    assert a.errors == []


# ---- "Exit cook mode", in the top line ----

TOP_LINE = """() => { const top = document.querySelector('.cktop'), line = top.getBoundingClientRect();
    const kids = [...top.children].map((e) => { const b = e.getBoundingClientRect(); return { name: e.classList[e.classList.length - 1], left: b.left, right: b.right, top: b.top, bottom: b.bottom, cut: e.scrollWidth > e.clientWidth + 1 }; });
    const over = kids.flatMap((a, i) => kids.slice(i + 1).filter((b) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5).map((b) => a.name + ' on ' + b.name));
    return { kids, over, out: kids.filter((k) => k.left < line.left - .5 || k.right > line.right + .5 || k.top < line.top - .5 || k.bottom > line.bottom + .5).map((k) => k.name),
        under: top.classList.contains('under'), wide: document.documentElement.scrollWidth > innerWidth }; }"""
WIDTHS = [(1366, 1024), (1195, 642), (1099, 900), (820, 1180), (700, 900), (699, 900), (430, 900), (390, 844)]


@pytest.mark.parametrize('size', WIDTHS, ids=lambda s: f'{s[0]}x{s[1]}')
@pytest.mark.parametrize('rehearsal', [False, True], ids=['the day', 'rehearsal'])
def test_the_top_line_holds_the_face_the_way_out_and_the_clock_with_nothing_cut_or_overlapping(cook, size, rehearsal):
    a, page = cook(size, rehearsal)
    page.evaluate('window.scrollTo(0, 0)')
    top = page.evaluate(TOP_LINE)
    names = [k['name'] for k in top['kids']]
    assert names == (['cklogo', 'ckexit', 'rehearsal', 'cc'] if rehearsal else ['cklogo', 'ckexit', 'cc'])
    assert top['over'] == [] and top['out'] == [] and not any(k['cut'] for k in top['kids']) and not top['wide']
    at = {k['name']: k for k in top['kids']}
    exit = page.locator('.cktop .ckexit')
    assert exit.inner_text() == 'Exit cook mode' and exit.get_attribute('aria-label') is None and exit.get_attribute('href') == '#plan'
    assert 0 <= at['ckexit']['left'] - at['cklogo']['right'] <= 8.5, 'straight after the face'
    assert at['ckexit']['bottom'] - at['ckexit']['top'] >= 44 and at['ckexit']['right'] - at['ckexit']['left'] >= 44
    # On the day the face, the button and the clock share the line. In a rehearsal the tag is on it too where it fits,
    # and on a line of its own under it where it doesn't: in the column, and on a phone.
    same_line = lambda x, y: at[x]['top'] < at[y]['bottom'] and at[y]['top'] < at[x]['bottom']
    assert same_line('cklogo', 'ckexit') and same_line('ckexit', 'cc') and at['cc']['left'] > at['ckexit']['right']
    if rehearsal:
        narrow = size[0] >= 1100 or size[0] <= 430
        assert top['under'] == narrow
        if narrow: assert at['rehearsal']['top'] >= at['cc']['bottom'] - 12 and at['rehearsal']['top'] >= at['ckexit']['bottom']
        else: assert same_line('rehearsal', 'cc') and at['ckexit']['right'] < at['rehearsal']['left'] and at['rehearsal']['right'] < at['cc']['left']
    else:
        assert not top['under']
    assert a.errors == []


@pytest.mark.parametrize('size', [TWO, (1195, 642), ONE, PHONE], ids=lambda s: f'{s[0]}x{s[1]}')
@pytest.mark.parametrize('rehearsal', [False, True], ids=['the day', 'rehearsal'])
def test_a_tap_on_exit_cook_mode_leaves_cook_mode_for_plan(cook, size, rehearsal):
    a, page = cook(size, rehearsal)
    page.evaluate('window.scrollTo(0, 0)')
    saved = a.saved(page)
    exit = page.locator('.cktop .ckexit')
    assert exit.evaluate(IN_VIEW) and exit.evaluate(ON_TOP)
    exit.click()
    page.wait_for_function("location.hash === '#plan' && !document.body.classList.contains('cook')", timeout=3000)
    assert page.locator('#v-plan').is_visible() and page.locator('#v-cook').is_hidden()
    assert a.saved(page) == saved, 'leaving changes nothing: what was ticked and the rehearsal stay'
    # And Cook, first in the header, comes back.
    page.locator('header a[href="#cook"]').click()
    page.wait_for_function("document.body.classList.contains('cook')", timeout=3000)
    assert page.locator('.cktop .ckexit').count() == 1
    assert a.errors == []


# What the now line reaches, of a row's time, a row's label and the folded row, that it would cross: anything not
# above it, or with nothing behind its words but the line.
CROSSED = """() => {
    const now = document.querySelector('#cookRows .vl.now'), line = now.getBoundingClientRect(), z = (e) => +getComputedStyle(e).zIndex || 0;
    const clear = 'rgba(0, 0, 0, 0)', bg = (e) => getComputedStyle(e).backgroundColor, crossed = [], reached = [];
    for (const e of document.querySelectorAll('.ckrow > .time, .ckfold, .cklabel')) {
        const b = e.getBoundingClientRect(), row = e.closest('.ckrow');
        if (b.left > line.right || b.right < line.left || b.bottom < line.top || b.top > line.bottom) continue;
        reached.push(e.className.split(' ')[0]);
        if (z(e) <= z(now) || bg(e) === clear || (row && bg(row) !== clear && bg(e) !== bg(row))) crossed.push(e.textContent.trim().slice(0, 30));
    }
    return { crossed, reached: [...new Set(reached)].sort() };
}"""


def test_at_390_wide_the_now_line_crosses_no_time_no_label_and_not_the_folded_row(cook):
    a, page = cook(PHONE)
    # As it opens the line is in the times' column.
    home = page.evaluate(CROSSED)
    assert 'time' in home['reached'] and home['crossed'] == []
    # With the window dragged back, it is where the labels are.
    drag(page, 150, 0)
    page.clock.run_for(100)
    moved = page.evaluate(CROSSED)
    assert 'cklabel' in moved['reached'] and moved['crossed'] == []
    assert a.errors == []
