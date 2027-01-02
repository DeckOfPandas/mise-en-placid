"""Cook mode's now column where it can't hold everything: in two columns it scrolls under its top line and its pages
row. What stays put, what its edges say, where it rests, and what scrolling it must not move. Its states are the
ones tools/shots.py pictures."""
import copy
import sys

import pytest

from .conftest import ANOTHER_DAY, ROOT

sys.path.insert(0, str(ROOT / 'tools'))
import shots  # noqa: E402

# A laptop window, where a late job is already more than the column holds, and a screen where everything fits.
LAPTOP, ROOMY = (1195, 642), (1440, 920)
FULL = ['one-late', 'broken-late-unconfirmed']
# The column: how far it is scrolled and can be, what its edges say, what is trimmed, and where its blocks are.
COLUMN = """() => {
    const col = document.querySelector('#nowCol'), under = document.querySelector('#ckScroll'), list = document.querySelector('#cookRows');
    const box = (sel) => { const e = col.querySelector(sel); if (!e || !e.checkVisibility()) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
    const blocks = [...under.children].filter((e) => e.checkVisibility());
    return { two: document.body.classList.contains('two'), top: Math.round(under.scrollTop), room: Math.round(under.scrollHeight - under.clientHeight),
        fades: ['more-above', 'more-below'].filter((c) => col.classList.contains(c)), trims: col.className.replace(/nowcol|more-\\w+/g, '').trim(),
        topline: box('.cktop'), pages: box('.ckcontrols'), serve: box('.ckserve'), card: box('.ckcard'), exit: box('.ckexit'),
        // How far the serving band is under the block before it, and how far above the column's foot.
        gap: Math.round(blocks.at(-1).getBoundingClientRect().top - blocks.at(-2).getBoundingClientRect().bottom),
        foot: Math.round(col.getBoundingClientRect().bottom - parseFloat(getComputedStyle(col).paddingBottom) - blocks.at(-1).getBoundingClientRect().bottom),
        slot: [...col.querySelectorAll('.ckslot > *')].map((e) => e.dataset.id), display: getComputedStyle(under).display,
        list: Math.round(list.scrollTop), page: Math.round(scrollY), pageFits: document.documentElement.scrollHeight <= innerHeight, modal: !!document.querySelector('.modal:not([hidden])') };
}"""
# Whether a block is whole and in view under the pages row, with nothing over its middle.
SEEN = """(e) => { const b = e.getBoundingClientRect(), pages = document.querySelector('.ckcontrols').getBoundingClientRect();
    return b.top >= pages.bottom && b.bottom <= innerHeight && e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }"""


@pytest.fixture(scope='module')
def example_doc(browser, base):
    return shots.example_doc(browser, base)


@pytest.fixture
def column(app, example_doc):
    """Cook mode in one of shots.COOK's states, in a laptop window unless told otherwise."""
    def make(name, size=LAPTOP, **more):
        stage = shots.COOK[name][1]
        doc = copy.deepcopy(example_doc)
        doc['currentPlanId'] = stage.get('plan', 'calm')
        if 'setup' in stage: stage['setup'](doc, doc['currentPlanId'])
        a = app(doc, at=stage.get('at', ANOTHER_DAY), size=size, **more)
        page = a.open('#cook')
        page.evaluate('document.fonts.ready')
        page.clock.run_for(50)
        return a, page
    return make


def look(page):
    page.clock.run_for(50)
    return page.evaluate(COLUMN)


def scroll_to(page, top):
    """Scrolls the column as far as `top`, or to its end, and waits for the app to have heard."""
    page.evaluate("(top) => document.querySelector('#ckScroll').scrollTo(0, top)", top)
    page.wait_for_function("""(top) => { const col = document.querySelector('#nowCol'), box = document.querySelector('#ckScroll'), room = box.scrollHeight - box.clientHeight;
        return Math.abs(box.scrollTop - Math.min(top, room)) < 1 && col.classList.contains('more-above') === box.scrollTop > 0 && col.classList.contains('more-below') === box.scrollTop < room - 1; }""", arg=top)
    return look(page)


def over_the_column(page):
    was = look(page)
    page.mouse.move((was['pages'][0] + was['pages'][2]) / 2, was['pages'][3] + 150)


@pytest.mark.parametrize('name', FULL)
def test_a_column_too_full_for_a_laptop_window_scrolls_under_its_top_line_and_its_pages(column, name):
    a, page = column(name)
    was = look(page)
    assert was['two'] and was['pageFits'], 'two columns, and the page itself has nowhere to scroll to'
    assert was['room'] > 50 and was['top'] == 0 and was['fades'] == ['more-below'], 'it opens at the top, with more below'
    assert was['trims'] == '', 'nothing is trimmed in a column that scrolls'
    assert was['gap'] < 24, 'the serving band comes straight after the block before it: it is not pinned to the foot'
    assert not page.locator('.ckserve').evaluate(SEEN), 'and is not yet in view'
    assert page.locator('.cktop').evaluate(SEEN.replace('b.top >= pages.bottom', 'b.top >= 0')) and was['exit'] and page.locator('.ckcontrols [data-act=cookkey]').is_visible()

    end = scroll_to(page, 1e6)
    assert end['top'] == end['room'] and end['fades'] == ['more-above'], 'at the end there is more above and none below'
    assert (end['topline'], end['pages'], end['exit']) == (was['topline'], was['pages'], was['exit']), 'the top line and the pages row have not moved'
    assert page.locator('.ckserve').evaluate(SEEN), 'the serving band is reached by scrolling'
    assert end['foot'] == 0, 'and at the end it sits where the column ends'
    assert (end['list'], end['page']) == (was['list'], was['page'])
    # What has scrolled up is under the rows that stay put: every button in them is still the one a tap reaches.
    stay = page.locator('.cktop a, .ckcontrols a, .ckcontrols button')
    assert stay.count() == 6 and all(stay.nth(n).evaluate("(e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }") for n in range(stay.count()))

    # Part way, both edges fade. The half-minute redraw doesn't move it.
    mid = scroll_to(page, 40)
    assert mid['top'] == 40 and mid['fades'] == ['more-above', 'more-below']
    page.clock.run_for(31_000)
    assert look(page)['top'] == 40 and look(page)['slot'] == was['slot']

    # The Next card's ticks take a tap when scrolled to, and the tick doesn't move the column. The tap is one that
    # says the job went to plan: a dotted stop confirmed, or the last stop.
    card = page.locator('.ckcard')
    dotted = card.locator('.stop[aria-pressed=true] .mark.imp').count() == 1
    stop = card.locator('.stop[aria-pressed=true]' if dotted else '.stop[data-to=done]')
    stop.evaluate("(e) => e.scrollIntoView({ block: 'center' })")
    page.wait_for_function("(top) => Math.round(document.querySelector('#ckScroll').scrollTop) !== top", arg=40)
    at, saved = look(page), a.saved(page)
    assert stop.evaluate(SEEN)
    box = stop.bounding_box()
    page.mouse.click(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    after = look(page)
    assert a.saved(page) != saved and after['two'], 'the tick is saved'
    assert (after['top'], after['room'], after['slot']) == (at['top'], at['room'], at['slot']), 'and the column is where it was, with the same in it'
    assert (after['topline'], after['pages']) == (was['topline'], was['pages'])

    # A sheet opens over the day and closes again, and the column stays where it was.
    page.locator('.ckrow .ckopen').first.click()
    assert look(page)['modal'] and look(page)['top'] == at['top']
    page.locator('.modal [data-act=close]').click()
    assert not look(page)['modal'] and look(page)['top'] == at['top']
    assert a.errors == []


def test_the_fix_button_works_in_a_column_that_scrolls(column):
    a, page = column('broken-late-unconfirmed')
    scroll_to(page, 30)
    fix = page.locator('[data-act=fixme]')
    box = fix.bounding_box()
    page.mouse.click(box['x'] + box['width'] / 2, box['y'] + box['height'] - 6)
    page.wait_for_function("!!document.querySelector('.ckslot .bubble, .ckslot [data-act=applyfix], .ckslot [data-act=fixapply]') || !document.querySelector('[data-act=fixme]')")
    assert look(page)['two'] and a.errors == []


def test_the_any_time_panel_opens_from_a_scrolled_column_and_gives_it_back_where_it_was(column):
    a, page = column('one-late')
    end = scroll_to(page, 1e6)
    page.locator('.ckanybtn').click()
    assert page.locator('.ckany').is_visible() and page.locator('#ckScroll').count() == 0
    assert page.evaluate("document.body.classList.contains('two')"), 'the panel has the columns the screen has'
    page.locator('.ckany [data-act=anytime]').click()
    page.wait_for_selector('#ckScroll')
    back = look(page)
    assert back['top'] == end['top'] and back['fades'] == ['more-above']


# A job set back to "Not started" after its time is late from that tap. The turkey's roast set back breaks the plan as well.
@pytest.mark.parametrize('job, new', [('Pigs in blankets', 'late '), ('Turkey: roast', 'broken')])
def test_a_new_late_job_or_broken_box_takes_the_column_back_to_its_top_and_nothing_else_does(column, job, new):
    a, page = column('one-late')
    was = scroll_to(page, 1e6)
    assert len(was['slot']) == 1 and was['slot'][0].startswith('late ')
    # Half a minute at a time, the column stays where it was put, or at its new end if it has got shorter.
    top = was['top']
    for _ in range(4):
        page.clock.run_for(30_000)
        now = look(page)
        assert now['top'] == min(top, now['room']) > 0 and 'more-above' in now['fades'], now
        top = now['top']
    page.locator('.ckrow', has_text=job).first.locator('.stop[data-to=notStarted]').click()
    now = look(page)
    assert [s for s in now['slot'] if s.startswith(new) and s not in was['slot']], now['slot']
    assert now['top'] == 0 and now['room'] > 0 and now['fades'] == ['more-below'], 'what is new is shown from the top'
    # Only its coming does that: scrolled away again, the column stays through the next half minutes.
    there = scroll_to(page, 1e6)
    page.clock.run_for(61_000)
    after = look(page)
    # The hold ends in that time and the late jobs take their own order: the same ones, so the column stays, or is
    # at its end where that has made it shorter.
    assert sorted(after['slot']) == sorted(now['slot']) and 0 < after['top'] <= min(there['top'], after['room']) and 'more-above' in after['fades']


def test_a_wheel_over_the_column_scrolls_it_and_moves_neither_the_list_nor_the_page(column):
    a, page = column('broken-late-unconfirmed')
    was = look(page)
    over_the_column(page)
    page.mouse.wheel(0, 120)
    page.wait_for_function("document.querySelector('#ckScroll').scrollTop > 0")
    # Far past its end, and then far past its top: what's left over goes nowhere.
    for _ in range(4): page.mouse.wheel(0, 900)
    page.wait_for_function("(room) => Math.round(document.querySelector('#ckScroll').scrollTop) === room", arg=was['room'])
    for _ in range(3): page.mouse.wheel(0, 900)
    end = look(page)
    assert (end['top'], end['list'], end['page']) == (was['room'], was['list'], 0)
    for _ in range(8): page.mouse.wheel(0, -900)
    page.wait_for_function("document.querySelector('#ckScroll').scrollTop === 0")
    top = look(page)
    assert (top['list'], top['page'], top['fades']) == (was['list'], 0, ['more-below'])
    # And a wheel over the list moves the list, not the column.
    page.mouse.move(was['pages'][2] + 300, 400)
    page.mouse.wheel(0, 300)
    page.wait_for_function("document.querySelector('#cookRows').scrollTop > 0")
    assert look(page)['top'] == 0


def test_a_finger_scrolls_the_column_and_moves_neither_the_list_nor_the_page(column, browser):
    if browser.browser_type.name != 'chromium': pytest.skip('only Chromium can be sent a real touch')
    a, page = column('broken-late-unconfirmed', has_touch=True)
    was = look(page)
    cdp = a.context.new_cdp_session(page)
    x, y = (was['pages'][0] + was['pages'][2]) / 2, was['pages'][3] + 260
    def swipe(dy):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}]})
        for n in range(1, 11):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + n, 'y': y + dy * n / 10, 'id': 1}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    swipe(-180)
    page.wait_for_function("document.querySelector('#ckScroll').scrollTop > 100")
    up = look(page)
    assert (up['list'], up['page']) == (was['list'], 0) and not up['modal'], 'the list and the page stay, and the finger opened nothing'
    assert up['slot'] == was['slot'] and (up['topline'], up['pages']) == (was['topline'], was['pages'])
    # Past its end, the finger's pull goes nowhere.
    swipe(-240)
    swipe(-240)
    page.wait_for_function("(room) => Math.round(document.querySelector('#ckScroll').scrollTop) === room", arg=was['room'])
    end = look(page)
    assert (end['list'], end['page']) == (was['list'], 0)


def test_focus_moved_by_the_keyboard_comes_into_view_clear_of_the_rows_that_stay_put(column):
    a, page = column('broken-late-unconfirmed')
    was = look(page)
    # Every button under the pages row, from the first to the last and back, as Tab and Shift+Tab reach them.
    count = page.evaluate("[...document.querySelectorAll('#ckScroll button')].filter((e) => e.checkVisibility()).length")
    assert count >= 8
    page.locator('.ckcontrols [data-act=cookkey]').focus()
    seen = []
    for key in ['Tab'] * count + ['Shift+Tab'] * (count - 1):
        page.keyboard.press(key)
        page.clock.run_for(50)
        inside, shown, name = page.evaluate("""() => { const e = document.activeElement, b = e.getBoundingClientRect(), pages = document.querySelector('.ckcontrols').getBoundingClientRect();
            return [!!e.closest('#ckScroll'), b.top >= pages.bottom - .5 && b.bottom <= innerHeight + .5, (e.ariaLabel || e.textContent).trim().slice(0, 40)]; }""")
        assert inside and shown, (key, name)
        seen.append(name)
    assert len(set(seen)) >= 5
    now = look(page)
    assert (now['topline'], now['pages'], now['list'], now['page']) == (was['topline'], was['pages'], was['list'], 0)


@pytest.mark.parametrize('name', FULL + ['calm'])
def test_on_a_screen_with_room_the_same_column_fits_with_its_serving_band_at_its_foot(column, name):
    """1440 by 920 holds each of these: nothing scrolls and nothing fades. Broken, late and not confirmed at once, with
    a line about what's at stake that takes two lines, fits there only with its words trimmed, and so it is trimmed and
    doesn't scroll."""
    a, page = column(name, ROOMY)
    was = look(page)
    assert was['two'] and was['room'] <= 0 and was['fades'] == []
    assert (was['trims'] != '') is (name == 'broken-late-unconfirmed')
    assert was['foot'] == 0 and was['gap'] > 24, 'the serving band is pinned to the foot, with room above it'
    over_the_column(page)
    page.mouse.wheel(0, 600)
    page.clock.run_for(200)
    assert look(page) == was, 'a wheel over it moves nothing'


def test_nothing_late_fits_a_laptop_window_and_does_not_scroll(column):
    a, page = column('calm')
    was = look(page)
    assert was['two'] and was['room'] <= 0 and was['fades'] == [] and was['foot'] == 0
    assert page.locator('.ckserve').evaluate(SEEN) and page.locator('.ckcard').evaluate(SEEN)


@pytest.mark.parametrize('size', [(1024, 768), (1366, 540), (390, 844)], ids=lambda s: f'{s[0]}x{s[1]}')
def test_one_column_has_no_box_that_scrolls_and_the_page_scrolls_as_it_did(column, size):
    a, page = column('broken-late-unconfirmed', size)
    was = look(page)
    assert not was['two'] and was['display'] == 'contents' and was['fades'] == [] and was['top'] == 0
    assert not was['pageFits'], 'the page scrolls'
    page.mouse.move(size[0] / 2, size[1] / 2)
    page.mouse.wheel(0, 300)
    page.wait_for_function('scrollY > 0')
    assert look(page)['fades'] == []


def test_a_reminder_at_the_windows_left_edge_has_its_mark_inside_the_track_on_arriving(app, example_doc):
    """11:45 with nothing ticked: the turkey was to be basted at 11:25, where the window starts. The track is under
    480 px wide here, and the mark is placed by the track's own width from the first draw, measured before any other."""
    doc = copy.deepcopy(example_doc)
    doc['currentPlanId'] = 'calm'
    shots.ticked_until(0)(doc, 'calm')
    a = app(doc, at=shots.ON_THE_DAY.replace(hour=11, minute=45), size=LAPTOP)
    page = a.open('#plan')
    edges = """() => { const row = document.querySelector('.ckrow.k-reminder[data-due="685"]');
        const t = row.querySelector('.dtrack').getBoundingClientRect(), m = row.querySelector('.mk-ck').getBoundingClientRect();
        return { title: row.querySelector('.cktitle').textContent, track: t.left, wide: t.width, mark: m.left }; }"""
    first = page.evaluate("""async (edges) => {
        const arrived = new Promise((done) => addEventListener('hashchange', () => done(), { once: true }));
        location.hash = '#cook';
        await arrived;
        return new Function('return (' + edges + ')()')();
    }""", edges)
    assert first['title'] == 'Turkey: baste'
    assert first['wide'] < 480, 'a track narrower than the width the rows are drawn for with no axis'
    assert first['mark'] >= first['track'] - 0.05, first
    assert first['mark'] - first['track'] < 1, 'whole, and just inside'
    # The next redraw leaves it where it is.
    page.clock.run_for(1_000)
    assert page.evaluate(edges) == first
    assert a.errors == []
