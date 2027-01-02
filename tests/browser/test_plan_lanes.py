"""Plan ordered by oven: nothing in the lanes overlaps, and what a bar and a lane open.

The overlap test runs on the Christmas example and on tmp/plan-step/example-home.json, a real kitchen's file that is
never committed. Where that file isn't there its cases are skipped, and say so.
"""
import copy
import json

import pytest

from .conftest import ANOTHER_DAY, ROOT, plan_of

HOME = ROOT / 'tmp' / 'plan-step' / 'example-home.json'
SIZES = {1366: 1024, 1180: 820, 820: 1180, 390: 844}

# Every drawn thing in the lanes that mustn't touch another: bars, names inside and beside them, captions and a move
# gap's words. `of` is the bar a name belongs to: a name inside its own bar is where it should be.
BOXES = """() => {
  const out = [], bars = [...document.querySelectorAll('.lanes .lbar')];
  const add = (el, kind, of = null) => {
    const r = el.getBoundingClientRect();
    if (r.width && r.height) out.push({ kind, of, text: el.textContent.trim() || el.closest('.lbar')?.getAttribute('aria-label') || '', x0: r.left, x1: r.right, y0: r.top + scrollY, y1: r.bottom + scrollY });
  };
  bars.forEach((b, i) => {
    add(b.querySelector('.dbar'), 'bar', i);
    for (const n of b.querySelectorAll('.lname')) add(n, 'name in', i);
    for (const n of b.querySelectorAll('.lchip')) add(n, 'name', i);
  });
  for (const c of document.querySelectorAll('.lanes .lcap')) add(c, 'caption');
  for (const c of document.querySelectorAll('.lanes .lsay')) add(c, 'gap words');
  const now = document.querySelector('#dayRows .vl.now')?.getBoundingClientRect();
  return { out, now: now ? { x0: now.left, x1: now.right } : null, page: document.documentElement.clientWidth, wide: document.documentElement.scrollWidth,
    flags: [...document.querySelectorAll('#axis .flag')].map((f) => { const r = f.getBoundingClientRect(); return { text: f.textContent, x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }; }),
    hours: [...document.querySelectorAll('#axis > .time')].filter((t) => t.getBoundingClientRect().width).map((t) => { const r = t.getBoundingClientRect(); return { text: t.textContent, x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }; }) };
}"""


def touching(a, b, slack=0.5):
    return a['x0'] < b['x1'] - slack and b['x0'] < a['x1'] - slack and a['y0'] < b['y1'] - slack and b['y0'] < a['y1'] - slack


def overlaps(got):
    """Every pair of things that touch, as words; and anything a name, a caption or a flag does that it mustn't."""
    out, bad = got['out'], []
    for i, a in enumerate(out):
        for b in out[i + 1:]:
            mine = a['of'] is not None and a['of'] == b['of'] and 'name in' in (a['kind'], b['kind'])
            if not mine and touching(a, b):
                bad.append(f"{a['kind']} \"{a['text'][:40]}\" and {b['kind']} \"{b['text'][:40]}\"")
        if a['kind'] != 'bar' and got['now'] and a['x0'] < got['now']['x1'] and got['now']['x0'] < a['x1']:
            bad.append(f"{a['kind']} \"{a['text'][:40]}\" is across the now line")
        if a['kind'] != 'bar' and (a['x0'] < -0.5 or a['x1'] > got['page'] + 0.5):
            bad.append(f"{a['kind']} \"{a['text'][:40]}\" runs off the page")
    flags, hours = got['flags'], got['hours']
    for i, a in enumerate(flags):
        bad += [f"flags \"{a['text']}\" and \"{b['text']}\"" for b in flags[i + 1:] if touching(a, b)]
        bad += [f"flag \"{a['text']}\" and the hour {h['text']}" for h in hours if touching(a, h)]
        if a['x0'] < -0.5 or a['x1'] > got['page'] + 0.5:
            bad.append(f"flag \"{a['text']}\" runs off the page")
    bad += [f"the hour {h['text']} runs off the page" for h in hours if h['x0'] < -0.5 or h['x1'] > got['page'] + 0.5]
    if got['wide'] > got['page']:
        bad.append(f"the page is {got['wide'] - got['page']}px wider than the screen")
    return bad


@pytest.fixture(scope='module')
def home(browser, base):
    """The real kitchen's file, as a saved document."""
    if not HOME.exists():
        pytest.skip('tmp/plan-step/example-home.json is not here: it is never committed')
    page = browser.new_page()
    page.goto(base + 'tests/')
    text = page.evaluate("""async ([base, text]) => {
        const { load, serialize } = await import(base + 'js/model/store.js');
        return serialize(load(text));
    }""", [base, HOME.read_text()])
    page.close()
    return json.loads(text)


def fonts_in(page):
    """Every face the page declares has loaded, and the app has laid Plan out with them."""
    page.evaluate('Promise.all([...document.fonts].map((f) => f.load())).then(() => document.fonts.ready)')
    page.clock.run_for(50)


def staged(doc, at, window, key=False):
    doc = copy.deepcopy(doc)
    plan_of(doc).update(rehearsalTime=at, rehearsalProgress={})
    doc['ui'].update(planOrder='oven', planWindow=window)
    return doc


def lanes_at(app, doc, width, at, window, key=False):
    a = app(staged(doc, at, window), at=ANOTHER_DAY, size=(width, SIZES[width]))
    page = a.open('#plan')
    fonts_in(page)
    page.wait_for_selector('.lanes .lbar')
    if key:
        page.locator('[data-act=key]').click()
        page.clock.run_for(50)
    return a, page


TIMES = [11 * 60 + 45, 13 * 60 + 20, 14 * 60 + 10]


@pytest.mark.parametrize('width', list(SIZES))
@pytest.mark.parametrize('window', ['near', 'all'])
def test_nothing_overlaps_in_the_lanes_of_the_real_kitchen(app, home, width, window):
    for at in TIMES:
        for key in (False, True):
            a, page = lanes_at(app, home, width, at, window, key)
            got = page.evaluate(BOXES)
            assert len([x for x in got['out'] if x['kind'] == 'bar']) > 8
            assert overlaps(got) == [], f'{width} wide, {window}, at {at // 60}:{at % 60:02d}, Key {"open" if key else "closed"}'
            assert a.errors == []
            a.context.close()


@pytest.mark.parametrize('width', list(SIZES))
@pytest.mark.parametrize('window', ['near', 'all'])
def test_nothing_overlaps_in_the_lanes_of_the_christmas_example(app, example, width, window):
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    for at in TIMES:
        for key in (False, True):
            a, page = lanes_at(app, doc, width, at, window, key)
            got = page.evaluate(BOXES)
            assert len([x for x in got['out'] if x['kind'] == 'bar']) > 8
            assert overlaps(got) == [], f'{width} wide, {window}, at {at // 60}:{at % 60:02d}, Key {"open" if key else "closed"}'
            assert a.errors == []
            a.context.close()


@pytest.mark.webkit_only
@pytest.mark.parametrize('width', [1366, 820])
@pytest.mark.parametrize('gap', [30, 15])
@pytest.mark.parametrize('order', ['time', 'oven'])
def test_the_axis_flags_never_overlap_with_courses_close_together_and_now_near_serving(app, example, width, gap, order):
    """Two courses 30 and 15 minutes apart, now within 10 minutes of the first, in both windows, Key open."""
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    plan = plan_of(doc)
    first = plan['courses'][0]['servedAt']
    h, m = (int(x) for x in first.split(':'))
    if len(plan['courses']) < 2:
        plan['courses'].append({**plan['courses'][0], 'id': 'second', 'name': 'Second'})
    late = h * 60 + m + gap
    plan['courses'][1]['servedAt'] = f'{late // 60:02d}:{late % 60:02d}'
    for window in ('near', 'all'):
        for before in (10, 5, 0):
            saved = staged(doc, h * 60 + m - before, window)
            saved['ui']['planOrder'] = order
            a = app(saved, at=ANOTHER_DAY, size=(width, SIZES[width]))
            page = a.open('#plan')
            fonts_in(page)
            page.locator('[data-act=key]').click()
            page.clock.run_for(50)
            got = page.evaluate(BOXES)
            assert len(got['flags']) >= 3, got['flags']
            assert [x for x in overlaps(got) if 'flag' in x or 'hour' in x or 'wider' in x] == [], f'{window}, {before} minutes before serving'
            a.context.close()


def test_a_bar_opens_its_sheet_and_a_tap_on_its_dotted_stop_confirms_it_and_closes_the_sheet(app, example):
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    a, page = lanes_at(app, doc, 1366, 13 * 60 + 20, 'all')
    assert page.locator('.lanes .stop').count() == 0
    bar = page.locator('.lanes .lbar[aria-label^="Turkey: roast"]')
    bar.click()
    sheet = page.locator('#modalBox')
    stops = sheet.locator('.shead .stops.worded')
    assert stops.count() == 1 and [' '.join(b.inner_text().replace('✓', '').split()) for b in stops.locator('.stop').all()] == ['Not started', 'Going', 'Finished']
    assert sheet.locator('[data-act=close]').count() == 1
    assert sheet.locator('[data-act=nudge]').count() == 4
    # Nothing is ticked, so by 13:20 the turkey is assumed started: Going is dotted, and one tap confirms it. No box asks.
    on = stops.locator('.stop[aria-pressed=true]')
    id = on.get_attribute('data-id')
    assert on.get_attribute('data-to') == 'started' and on.locator('.mark.imp').count() == 1
    assert plan_of(json.loads(a.saved(page)))['rehearsalProgress'] == {}
    on.click()
    page.clock.run_for(50)
    assert page.locator('#modal').is_hidden(), 'the sheet closes, so the line with its Undo is in view'
    said = plan_of(json.loads(a.saved(page)))['rehearsalProgress'][id]
    assert said['state'] == 'started' and not said.get('assumed')
    assert 'Turkey: roast Started 10:25. Did it start earlier?' in ' '.join(page.locator('#undoBar').inner_text().split())
    # Its sheet again: Going is chosen, and no longer dotted.
    bar.click()
    assert on.get_attribute('data-to') == 'started' and on.locator('.mark.imp').count() == 0
    sheet.locator('[data-act=close]').click()
    assert page.locator('#modal').is_hidden()
    assert a.errors == []


# Each bar: how big its tap area is (its ::before), whether that grows evenly around the bar, how big the bar is
# drawn, and whether a finger on the middle of the bar meets that bar. The top strip follows the screen, so it is
# taken out of the way.
TAPS = """() => {
  document.querySelector('.daytop').style.position = 'static';
  return [...document.querySelectorAll('.lanes .lbar')].map((b) => {
    const s = getComputedStyle(b, '::before'), fill = b.querySelector('.dbar');
    fill.scrollIntoView({ block: 'center' });
    const r = fill.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { name: b.getAttribute('aria-label'), wide: parseFloat(s.width), tall: parseFloat(s.height), drawn: [b.offsetWidth, b.offsetHeight],
      even: Math.abs(parseFloat(s.top) - parseFloat(s.bottom)) < 0.5 && Math.abs(parseFloat(s.left) - parseFloat(s.right)) < 0.5,
      mine: !!at && at.closest('.lbar') === b };
  });
}"""


@pytest.mark.parametrize('width', [1366, 390])
def test_a_bars_tap_area_is_44px_at_least_and_never_takes_a_tap_from_another_bar(app, example, width):
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    for window in ('near', 'all'):
        a, page = lanes_at(app, doc, width, 13 * 60 + 20, window)
        taps = page.evaluate(TAPS)
        assert len(taps) > 8
        assert [t for t in taps if t['wide'] < 43.5 or t['tall'] < 43.5] == [], f'{width} wide, {window}'
        assert [t['name'] for t in taps if not t['even']] == [], 'the area grows evenly around its bar'
        # The bars are drawn as small as ever: most are under 44px tall, and some under 44px wide.
        assert sum(t['drawn'][1] < 44 for t in taps) > len(taps) / 2 and any(t['drawn'][0] < 44 for t in taps)
        assert [t['name'] for t in taps if not t['mine']] == [], 'a finger on a bar meets that bar'
        got = page.evaluate(BOXES)
        assert got['wide'] <= got['page'], 'a tap area has made the page wider than the screen'
        assert a.errors == []
        a.context.close()


# Each bar whose badge must show: whether it has one, and whether the badge is what is seen at its own middle.
FLAGGED = """() => {
  document.querySelector('.daytop').style.position = 'static';
  return [...document.querySelectorAll('.lanes .lbar:is(.s-broken, .s-late, .s-worth)')].map((b) => {
    const badge = b.querySelector('.badge'), fill = getComputedStyle(b.querySelector('.dbar'));
    const out = { name: b.getAttribute('aria-label'), broken: b.matches('.s-broken'), badge: !!badge, alone: !!b.querySelector('.only'), outline: fill.outlineStyle + ' ' + fill.outlineWidth };
    if (!badge) return out;
    badge.scrollIntoView({ block: 'center' });
    const r = badge.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { ...out, seen: at === badge, x0: r.left, x1: r.right, page: document.documentElement.clientWidth };
  });
}"""


def flagged_bars_show(a, page):
    bars = page.evaluate(FLAGGED)
    assert any(b['broken'] for b in bars), 'expected a broken bar'
    assert [b['name'] for b in bars if not b['badge']] == []
    assert [b['name'] for b in bars if not b['seen']] == [], 'a badge is under something'
    assert [b['name'] for b in bars if b['x0'] < -0.5 or b['x1'] > b['page'] + 0.5] == []
    assert {b['outline'] for b in bars if b['broken']} == {'solid 2px'}
    assert a.errors == []
    return bars


@pytest.mark.parametrize('width', [1366, 390])
@pytest.mark.parametrize('window', ['near', 'all'])
def test_a_broken_bar_always_shows_its_badge_and_has_an_outline(app, example, width, window):
    """The example's plan where it has all gone wrong, in the rehearsal it comes with."""
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'wrong'
    doc['ui'].update(planOrder='oven', planWindow=window)
    a = app(doc, at=ANOTHER_DAY, size=(width, SIZES[width]))
    page = a.open('#plan')
    fonts_in(page)
    page.wait_for_selector('.lanes .lbar')
    flagged_bars_show(a, page)


@pytest.mark.parametrize('width', [1366, 390])
def test_a_bar_that_lies_over_another_still_shows_its_badge(app, home, width):
    """The real kitchen at 11:45: the potatoes, ticked from their sheet, go in over the turkey. No name has room there."""
    a, page = lanes_at(app, home, width, 11 * 60 + 45, 'near')
    assert page.locator('.lanes .lbar.s-broken').count() == 0
    page.locator('.lanes .lbar[aria-label^="Roast potatoes: roast"]').click()
    page.locator('#modalBox .stops.worded .stop[data-to=started]').click()
    page.clock.run_for(50)
    assert page.locator('#modal').is_hidden()
    bars = flagged_bars_show(a, page)
    potatoes = next(b for b in bars if b['name'].startswith('Roast potatoes: roast'))
    assert potatoes['broken'] and potatoes['alone']


def test_an_ovens_lane_opens_its_sheet_and_a_tap_on_a_stop_there_keeps_the_sheet(app, example):
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    a, page = lanes_at(app, doc, 1366, 9 * 60, 'all')
    label = page.locator('.lanes button.llabel').first
    name = label.text_content()
    label.click()
    sheet = page.locator('#modalBox')
    assert sheet.locator('h3').text_content() == name
    rows = sheet.locator('.srows .srow')
    assert rows.count() >= 2
    # At 09:00 nothing has come due: no stop is dotted, and one tap sets one. The sheet stays, showing it.
    assert sheet.locator('.srows .stops.worded').count() == 0 and sheet.locator('.srows .stops').count() == rows.count(), 'each row has the shapes only'
    assert sheet.locator('.srows .mark.imp').count() == 0
    first = rows.first.locator('.stops')
    assert first.locator('.stop[aria-pressed=true]').get_attribute('data-to') == 'notStarted'
    first.locator('.stop[data-to=done]').click()
    page.clock.run_for(50)
    assert page.locator('#modal').is_visible()
    assert sheet.locator('h3').text_content() == name
    assert sheet.locator('.srows .srow').first.locator('.stop[aria-pressed=true]').get_attribute('data-to') == 'done'
    # The rest of the lane opens it too: a tap on the oven's space, off any bar.
    sheet.locator('[data-act=close]').click()
    space = page.locator('.lanes .ovenlane .lspace').first.bounding_box()
    page.mouse.click(space['x'] + 4, space['y'] + space['height'] / 2)
    assert page.locator('#modal').is_visible()
    assert sheet.locator('h3').text_content() == name
    assert a.errors == []


@pytest.mark.parametrize('width', [1366, 820])
def test_the_key_docks_beside_the_timeline_and_never_covers_a_row(app, example, width):
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    a, page = lanes_at(app, doc, width, 13 * 60 + 20, 'near')
    button, box = page.locator('[data-act=key]'), page.locator('#keyBox')
    assert box.is_hidden() and button.get_attribute('aria-pressed') == 'false'
    before = page.locator('#axis').bounding_box()['width']
    button.click()
    page.clock.run_for(50)
    assert box.is_visible() and button.get_attribute('aria-pressed') == 'true'
    assert box.locator('button').count() == 0, 'expected no close button of its own'
    key, axis, rows = box.bounding_box(), page.locator('#axis').bounding_box(), page.locator('#dayRows').bounding_box()
    if width >= 1100:
        assert abs(key['width'] - 270) < 1
        assert axis['x'] + axis['width'] <= key['x'] + 0.5 and axis['width'] < before
        # No row, bar or name reaches under it.
        right = page.evaluate("Math.max(...[...document.querySelectorAll('.lanes .lbar, .lanes .lchip, .lanes .lcap, #dayRows .drow')].map((e) => e.getBoundingClientRect().right))")
        assert right <= key['x'] + 0.5
    else:
        assert abs(key['width'] - width) < 1
        assert key['y'] + key['height'] <= axis['y'] + 0.5 and key['y'] + key['height'] <= rows['y'] + 0.5
    # Whether it's open is the page's: no file holds it.
    assert 'key' not in json.dumps(json.loads(a.saved(page))['ui']).lower()
    button.click()
    page.clock.run_for(50)
    assert box.is_hidden() and button.get_attribute('aria-pressed') == 'false'
    assert abs(page.locator('#axis').bounding_box()['width'] - before) < 1
    assert a.errors == []


def test_the_rehearsal_bar_steps_five_minutes_and_shows_the_plans_first_and_last_times(app, example):
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    plan_of(doc).update(rehearsalTime=None, rehearsalProgress={})
    a = app(doc, at=ANOTHER_DAY)
    page = a.open('#plan')
    back, on = page.locator('[data-act=clockstep][data-d="-5"]'), page.locator('[data-act=clockstep][data-d="5"]')
    # Only in a rehearsal.
    assert back.is_hidden() and on.is_hidden()
    page.locator('#realBtn').click()
    page.clock.run_for(50)
    assert back.is_visible() and on.is_visible()
    assert back.bounding_box()['height'] == 48 and on.bounding_box()['height'] == 48
    rng = page.locator('#clockRange')
    first, last = int(rng.get_attribute('min')), int(rng.get_attribute('max'))
    hm = lambda m: f'{m // 60:02d}:{m % 60:02d}'
    assert [page.locator('#clockFirst').text_content(), page.locator('#clockLast').text_content()] == [hm(first), hm(last)]
    rng.fill(str(first + 30))
    page.clock.run_for(50)
    on.click()
    page.clock.run_for(50)
    assert plan_of(json.loads(a.saved(page)))['rehearsalTime'] == first + 35
    back.click()
    back.click()
    page.clock.run_for(50)
    assert plan_of(json.loads(a.saved(page)))['rehearsalTime'] == first + 25
    assert page.locator('#clockTime').text_content() == hm(first + 25)
    # At the first time there's no going back.
    rng.fill(str(first))
    page.clock.run_for(50)
    assert back.is_disabled() and on.is_enabled()
    thumb = page.evaluate("getComputedStyle(document.querySelector('#clockRange')).getPropertyValue('--fill')")
    assert float(thumb) == 0
    assert a.errors == []


def test_the_date_is_given_in_place_and_start_cooking_waits_for_it(app, example):
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    plan_of(doc).update(date='', rehearsalTime=None, rehearsalProgress={})
    a = app(doc, at=ANOTHER_DAY)
    page = a.open('#plan')
    start = page.locator('.startcook')
    assert 'secondary' in start.get_attribute('class') and 'primary' not in start.get_attribute('class')
    give = page.locator('button.daydate')
    assert give.text_content() == 'Date'
    give.click()
    page.clock.run_for(50)
    field = page.locator('.daydate input[type=date]')
    assert field.count() == 1
    assert page.evaluate("document.activeElement.matches('.daydate input')")
    field.fill('2026-12-25')
    page.clock.run_for(50)
    assert plan_of(json.loads(a.saved(page)))['date'] == '2026-12-25'
    page.locator('.mealtitle input').focus()
    page.clock.run_for(50)
    assert page.locator('button.daydate').text_content() == 'Fri 25 Dec'
    assert 'primary' in start.get_attribute('class')
    assert a.errors == []


@pytest.mark.parametrize('width', [1366, 390])
def test_with_a_keyboard_a_bars_focus_ring_follows_the_drawn_bar(app, example, width):
    """The ring is the drawn bar's, not the unseen tap area's: around the bar on all four sides, and no bigger."""
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    a, page = lanes_at(app, doc, width, 13 * 60 + 20, 'all')
    ok = page.evaluate("(() => { const i = document.body.appendChild(document.createElement('i')); i.style.color = 'var(--ok)'; return getComputedStyle(i).color; })()")
    bars = page.locator('.lanes .lbar')
    assert bars.count() > 8
    seen = 0
    for n in range(bars.count()):
        bar = bars.nth(n)
        # Reached by the keyboard, so the ring shows: Tab from the control before it.
        bar.evaluate("(e) => { const all = [...document.querySelectorAll('button, a[href], input, select')].filter((x) => x.checkVisibility() && !x.disabled); all[all.indexOf(e) - 1].focus(); }")
        page.keyboard.press('Tab')
        assert bar.evaluate('(e) => e === document.activeElement && e.matches(":focus-visible")'), n
        ring = bar.evaluate("""(e) => { const own = getComputedStyle(e), d = e.querySelector('.dbar'), s = getComputedStyle(d), r = d.getBoundingClientRect(),
            tap = getComputedStyle(e, '::before');
            return { own: own.outlineStyle, style: s.outlineStyle, width: s.outlineWidth, colour: s.outlineColor, offset: s.outlineOffset,
                drawn: [r.width, r.height], tap: [parseFloat(tap.width), parseFloat(tap.height)] }; }""")
        assert ring['own'] == 'none', 'expected no ring on the bar\'s tap area'
        assert [ring['style'], ring['width'], ring['colour'], ring['offset']] == ['solid', '3px', ok, '2px'], ring
        seen += ring['tap'][1] > ring['drawn'][1] + 1
    assert seen > bars.count() / 2, 'expected most bars to be drawn smaller than they can be tapped'
    # A bar that isn't focused has no ring.
    page.keyboard.press('Tab')
    assert bars.last.evaluate("(e) => getComputedStyle(e.querySelector('.dbar')).outlineStyle") == 'none'
    assert a.errors == []
