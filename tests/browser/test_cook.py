"""Cook mode, drawn: what fits, what's covered, what moves and when. Its states are the ones tools/shots.py pictures."""
import copy
import json
import sys

import pytest

from .conftest import ANOTHER_DAY, ON_THE_DAY, ROOT, App, count_compute

sys.path.insert(0, str(ROOT / 'tools'))
import shots  # noqa: E402

SIZES = [(1366, 1024), (1024, 1366), (390, 844)]
# At 13:20 the turkey and the potatoes each have an "In the oven" card, and on a 13-inch iPad the queue gives way to
# them. A screen tall enough for both cards and the whole queue, for what is about the queue.
TALL = (1366, 1440)
# A screen that can be kept awake, and how often it was asked to be.
WAKE = """globalThis.asked = 0; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
    globalThis.asked++; globalThis.lock = Object.assign(new EventTarget(), { release: async () => {} }); return lock; } } });"""
NO_WAKE = "Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { throw new Error('low battery'); } } });"
UNDO = '#cookLast [data-act=undo]'
# The stop a job is at, and the next one along for a job that's still to do.
AT = '.stop[aria-pressed=true]'
GO = '.stop[aria-pressed=true][data-to=notStarted] + .stop'


def at(stops):
    """Where a job's stops say it is, and whether that is only assumed: ('started', True)."""
    on = stops.locator(AT)
    return on.get_attribute('data-to'), on.locator('.mark.imp').count() == 1


def tap_on(stops):
    """One tap that takes a job on: a dotted stop confirmed, Not started to the next stop, Going to Finished. False if it has finished."""
    to, dotted = at(stops)
    if not dotted and to == 'done': return False
    stops.locator(AT if dotted else GO if to == 'notStarted' else '.stop[data-to=done]').click()
    return True


@pytest.fixture(scope='module')
def example_doc(browser, base):
    return shots.example_doc(browser, base)


@pytest.fixture
def state(browser, base, example_doc):
    """Opens cook mode in one of shots.COOK's states."""
    made = []

    def make(name, size=(1366, 1024), before=WAKE, act=True, tap=False):
        more = shots.COOK[name][1] if name else {}
        doc = copy.deepcopy(example_doc)
        doc['currentPlanId'] = more.get('plan', 'calm')
        if 'setup' in more: more['setup'](doc, doc['currentPlanId'])
        # No name: a fresh browser, which has the starter plan.
        a = App(browser, base, json.dumps(doc) if name else None, at=more.get('at', ANOTHER_DAY), size=size)
        made.append(a)
        page = a.open('#plan' if tap else '#cook', before)
        page.evaluate('document.fonts.ready')
        if tap:
            page.locator('.startcook').click()
            page.wait_for_function("document.body.classList.contains('cook')")
        if act and 'act' in more: more['act'](page)
        a.page = page
        return page
    yield make
    for a in made:
        errors = a.errors
        a.context.close()
        assert errors == []


# ---------- nothing is covered, and nothing is too big ----------

COVERED = """() => {
    const named = (e) => (e.ariaLabel || e.textContent).trim().slice(0, 50), out = [];
    const owner = (x, y, sel) => document.elementFromPoint(x, y)?.closest(sel);
    const inset = (b, n) => [[b.left + n, b.top + n], [b.right - n, b.top + n], [b.left + n, b.bottom - n], [b.right - n, b.bottom - n], [b.left + b.width / 2, b.top + b.height / 2]];
    let stops = 0, rows = 0;
    for (const e of document.querySelectorAll('#v-cook button.stop')) {
        if (!e.checkVisibility()) continue;
        stops++;
        e.scrollIntoView({ block: 'center' });
        // Its ends are round: the points are those of a box well inside it.
        const b = e.getBoundingClientRect();
        if (!inset(b, Math.min(b.width, b.height) * .3).every(([x, y]) => owner(x, y, '.stop') === e)) out.push('stop ' + named(e));
    }
    for (const e of document.querySelectorAll('#v-cook .whenlink, #v-cook .ckgroup .btn')) {
        e.scrollIntoView({ block: 'center' });
        const b = e.getBoundingClientRect();
        if (!inset(b, Math.min(b.width, b.height) * .3).every(([x, y]) => owner(x, y, 'button') === e)) out.push('button ' + named(e));
    }
    for (const e of document.querySelectorAll('.ckrow')) {
        rows++;
        e.scrollIntoView({ block: 'center' });
        if (!inset(e.getBoundingClientRect(), 3).every(([x, y]) => owner(x, y, '.ckrow') === e)) out.push('row ' + named(e));
    }
    const box = (e) => e.getBoundingClientRect(), apart = (els, what) => els.forEach((e, i) => { if (i && box(e).top < box(els[i - 1]).bottom - .5) out.push(`${what} ${named(e)}`); });
    apart([...document.querySelectorAll('.ckrow')], 'row on row');
    // In one column the pages stay at the top of the screen while the page scrolls, and in two the column scrolls
    // under them: its blocks are measured where neither has.
    scrollTo(0, 0);
    document.querySelector('#ckScroll')?.scrollTo(0, 0);
    apart([...document.querySelectorAll('#nowCol > :not(.ckscroll), #ckScroll > *')].filter((e) => e.checkVisibility()), 'block on block');
    if (!document.querySelector('#ckScroll > *')) out.push('no blocks under the pages');
    const head = box(document.querySelector('#cookHead'));
    for (const f of document.querySelectorAll('#cookHead .flag')) if (box(f).bottom > head.bottom + .5) out.push('flag ' + named(f));
    if (document.documentElement.scrollWidth > innerWidth) out.push('wider than the screen');
    return [stops, rows, out];
}"""


# States at the end of the day, with a row or two left: the others must have a screenful.
NEARLY_OVER = {'microwave-next'}


@pytest.mark.parametrize('size', SIZES)
@pytest.mark.parametrize('name', list(shots.COOK))
def test_nothing_covers_a_stop_or_a_row(state, name, size):
    page = state(name, size)
    assert page.evaluate("document.body.classList.contains('two')") == (size[0] >= 1100)
    stops, rows, covered = page.evaluate(COVERED)
    assert stops > 2 * rows and rows > (0 if name in NEARLY_OVER else 8) and covered == []


@pytest.mark.parametrize('name', ['placido', 'broken-late-unconfirmed'])
def test_nothing_covers_a_stop_while_the_when_line_shows(state, name):
    for size in SIZES:
        page = state(name, size, act=False)
        page.locator(f'.ckrow {GO}').nth(2).click()
        assert page.locator(UNDO).is_visible() and page.locator('#cookLast [data-act=whenback]').count() == 2
        assert page.evaluate(COVERED)[2] == []
        # On one line it's the height the last line always is. Where its buttons wrap it grows, and the list ends above it.
        tall = round(page.locator('#cookLast').bounding_box()['height'])
        assert tall == 68 if size[0] >= 1024 else tall > 68, size


MIXES = """async ([text, long]) => {
    const { compute, applyPicks } = await import('./js/model/compute.js'), { columnHTML, fitColumn } = await import('./js/views/cook.js');
    const { proposeFix } = await import('./js/model/fix.js'), { confirmAll, untick } = await import('./js/model/progress.js');
    const col = document.querySelector('#nowCol'), out = [];
    const LATE = [['Roast potatoes', 'Parboil'], ['Lay the table'], ['Pigs in blankets', 'Wrap in bacon'], ['Bread sauce', 'Leave to infuse']];
    for (const broken of [false, true, 'placido']) for (const late of [0, 1, 2, 3]) for (const ticked of [false, true]) for (const awake of [true, false]) for (const tag of [false, true]) {
        if (broken && !late) continue;
        // A rehearsal has nothing that isn't confirmed, so its column never has that band.
        if (tag && !ticked) continue;
        const doc = JSON.parse(text), plan = doc.plans.find((p) => p.id === 'calm'), clock = { today: plan.date, minutes: 800 };
        Object.assign(plan, { rehearsalTime: null, progress: {}, rehearsalProgress: {} });
        let P = compute(doc, plan, clock); applyPicks(plan, P.picks);
        if (ticked) { confirmAll(plan, P); delete plan.undoAll; }
        for (const [unit, label] of LATE.slice(broken ? 0 : 1).slice(0, late)) {
            const steps = P.blocks.filter((b) => b.unit.title === unit), at = steps.findIndex((b) => b.step.label === label);
            for (const b of steps.slice(at + 1)) if (label) delete plan.progress[b.step.id];
            untick(plan, P, label ? steps[at].step.id : P.jobs.find((j) => j.job.name === unit).job.id, 'notStarted');
        }
        P = compute(doc, plan, clock);
        const proposal = broken === 'placido' ? proposeFix(doc, plan, clock, P) : null;
        col.innerHTML = columnHTML(tag ? { ...plan, rehearsalTime: 800 } : plan, P, { proposal, shown: 800, awake });
        if (long) for (const e of col.querySelectorAll('.ckband .a, .ckcard h3, .ckq h3, .reason .cut')) e.textContent = long;
        const over = fitColumn(col), name = JSON.stringify({ broken, late, ticked, awake, tag }), slot = [...(col.querySelector('.ckslot')?.children || [])].map((e) => e.classList[0]);
        const shown = (sel) => [...col.querySelectorAll(sel)].filter((e) => !e.hidden && e.checkVisibility()), cards = shown('.ckcard, .ckq'), box = col.querySelector('.ckscroll'), end = box.lastElementChild.getBoundingClientRect().bottom + box.scrollTop;
        const cut = [...col.querySelectorAll('.problem, .why span:last-child, .time, .keep, .bubble p')].filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent);
        out.push({ name, over, slot, cards: cards.length, full: shown('.ckcard').length, queue: shown('.ckq').length, line: shown('button.ckmore').length, any: shown('.ckanybtn').length, ovens: shown('.ckoven').length,
            past: end > innerHeight - 24 + .5, cut, trims: col.className.replace(/nowcol|more-\\w+/g, '').trim() });
    }
    return out;
}"""


@pytest.mark.webkit_only
@pytest.mark.parametrize('height', [1024, 992])
@pytest.mark.parametrize('long', ['', 'Honey-roast carrots and parsnips with thyme, garlic and orange: turn over and baste well with the fat'])
def test_the_column_fits_the_screen_with_any_mix_in_it(state, example_doc, height, long):
    """992 is a 13-inch iPad with its status bar."""
    page = state('calm', (1366, height))
    mixes = page.evaluate(MIXES, [json.dumps(example_doc), long])
    kinds = {k for m in mixes for k in m['slot']}
    assert len(mixes) >= 60 and kinds == {'fixbox', 'says', 'latecard', 'ckband', 'band'}
    assert [m for m in mixes if m['over'] or m['past'] or not 1 <= m['cards'] <= 5 or m['cut']] == []
    # What gives way: the queue's cards from the last, down to one; then the oven and wash-up line; then the "In the
    # oven" cards, the second first; then the queue's last card; then words. Never the full card or "Any time".
    assert [m for m in mixes if m['full'] != 1 or m['any'] != 1] == []
    assert [m for m in mixes if m['ovens'] < 2 and (m['queue'] > 1 or m['line'])] == [], 'an "In the oven" card goes only once the queue is down to one card and the line has gone'
    assert [m for m in mixes if m['queue'] == 0 and m['ovens']] == [], 'the last queue card goes only once both "In the oven" cards have'
    assert [m for m in mixes if m['trims'] and (m['queue'] or m['line'] or m['ovens'])] == [], 'words are cut only once the queue, the line and the "In the oven" cards have gone'
    # At 13:20 the turkey and the potatoes are both in: a calm column has both cards and one card of the queue.
    # With every title as long as a title can be, the full card leaves room for one of them.
    assert {m['ovens'] for m in mixes} == ({0, 1} if long else {0, 1, 2}) and {m['queue'] for m in mixes} == {0, 1}
    trims = {m['trims'] for m in mixes}
    assert trims <= {'', 'trim-reason', 'trim-reason trim-title', 'trim-reason trim-title trim-late'}, 'words give way in this order'
    # Ordinary words are cut only when the slot is at its fullest: something broken with two jobs late, or three late.
    full = lambda m: (lambda n: n['late'] >= 2 and (bool(n['broken']) or n['late'] == 3))(json.loads(m['name']))
    assert len(trims) > 1 if long else all(full(m) for m in mixes if m['trims'])


@pytest.mark.webkit_only
@pytest.mark.parametrize('height', [750, 642, 585])
@pytest.mark.parametrize('long', ['', 'Honey-roast carrots and parsnips with thyme, garlic and orange: turn over and baste well with the fat'])
def test_a_column_that_cannot_hold_a_mix_scrolls_with_nothing_trimmed_and_one_that_trimming_makes_fit_does_not_scroll(state, example_doc, height, long):
    """A laptop window is about 642 tall, and Chrome on an iPad in landscape about 750."""
    page = state('calm', (1366, height))
    mixes = page.evaluate(MIXES, [json.dumps(example_doc), long])
    scrolls, trimmed = [m for m in mixes if m['over']], [m for m in mixes if m['trims']]
    assert scrolls and len(scrolls) < len(mixes), 'some mixes fit this height and some do not'
    assert [m for m in mixes if bool(m['over']) != m['past']] == [], 'what fitColumn() says is what the column measures'
    # Words are cut only where that makes everything fit: a column that scrolls has none cut.
    assert [m for m in scrolls if m['trims']] == [] and [m for m in trimmed if m['over']] == []
    if long and height > 585: assert trimmed, 'and with long words, some mixes fit only by cutting them'
    # Before it scrolls, everything that gives way has: the queue and the oven and wash-up line.
    assert [m for m in scrolls if m['queue'] or m['line']] == []
    # The full card and "Any time" are always there, and nothing that mustn't be cut is.
    assert [m for m in mixes if m['full'] != 1 or m['any'] != 1 or m['cut']] == []
    assert {m['trims'] for m in mixes} <= {'', 'trim-reason', 'trim-reason trim-title', 'trim-reason trim-title trim-late'}, 'words give way in this order'


@pytest.mark.parametrize('size, two', [((1366, 560), True), ((1366, 559), False), ((1100, 1000), True), ((1099, 1000), False), ((1194, 834), True), ((1194, 715), True)])
def test_a_screen_too_short_or_narrow_has_one_column(state, size, two):
    """1194 by 834 is an 11-inch iPad as an app, and by 715 about what a Chrome tab on it has: both have two."""
    page = state('calm', size)
    assert page.evaluate("document.body.classList.contains('two')") is two
    page.mouse.move(size[0] - 100, size[1] / 2)
    page.mouse.wheel(0, 900)
    page.clock.run_for(500)
    page.wait_for_function("(two) => (two ? document.querySelector('#cookRows').scrollTop : scrollY) > 0", arg=two)
    assert (page.evaluate('scrollY') == 0) is two


# The column as "Start cooking" leaves it: whether it's one of two, what in it is cut off by its foot or by the
# screen's, and what is showing.
OPENED = """() => {
    const col = document.querySelector('#nowCol'), under = col.querySelector('#ckScroll'), box = (e) => e.getBoundingClientRect();
    const foot = Math.min(box(col).bottom - parseFloat(getComputedStyle(col).paddingBottom), innerHeight) + .5;
    const shown = [...col.querySelectorAll(':scope > :not(.ckscroll), #ckScroll > *')].filter((e) => e.checkVisibility());
    return { two: document.body.classList.contains('two'), cut: shown.filter((e) => box(e).bottom > foot).map((e) => e.className),
        serve: !!col.querySelector('.ckserve')?.checkVisibility(), notday: !!col.querySelector('.notday'),
        slot: [...(col.querySelector('.ckslot')?.children || [])].map((e) => e.classList[0]), cards: [...col.querySelectorAll('.ckcard')].filter((e) => !e.hidden).length,
        scrolls: !!under && under.scrollHeight > under.clientHeight + 1, trims: col.className.replace(/nowcol|more-\\w+/g, '').trim(),
        fades: ['more-above', 'more-below'].filter((c) => col.classList.contains(c)) };
}"""


@pytest.mark.parametrize('height', [1024, 887, 800, 750, 642])
@pytest.mark.parametrize('name', [None, 'not-today'])
def test_start_cooking_opens_a_column_that_fits_with_the_not_today_banner_in_it(state, name, height):
    """887 is a Chrome tab on a 13-inch iPad. The column has its height only once there are two, so it's measured then."""
    page = state(name, (1366, height), tap=True)
    was = page.evaluate(OPENED)
    assert was['two'] and was['notday'] and was['serve'] and was['cards'] >= 1
    assert was['cut'] == [] and not was['scrolls'], 'the serving block is whole, and inside the column'
    page.evaluate("dispatchEvent(new Event('resize'))")
    assert page.evaluate(OPENED) == was, 'a redraw has nothing to put right'


@pytest.mark.parametrize('size', [(1366, 1024), (1195, 642), (1100, 744), (820, 1180), (390, 844)])
def test_the_banner_of_a_plan_with_no_date_keeps_its_two_buttons_side_by_side(state, size):
    page = state('no-date', size)
    acts = page.locator('#nowCol .notday .notdayacts button')
    assert [b.inner_text() for b in acts.all()] == ['Rehearse it', 'This is happening today']
    boxes, room = page.evaluate("""() => { const acts = document.querySelector('#nowCol .notdayacts'), b = (e) => e.getBoundingClientRect();
        return [[...acts.children].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return { top: b(e).top, left: b(e).left, right: b(e).right, lines: r.getClientRects().length }; }), [b(acts).left, b(acts).right]]; }""")
    assert boxes[0]['top'] == boxes[1]['top'] and boxes[0]['right'] < boxes[1]['left'], 'the one that goes ahead is on the right'
    assert [b['lines'] for b in boxes] == [1, 1] and room[0] <= boxes[0]['left'] and boxes[1]['right'] <= room[1] + .5


def test_start_cooking_on_a_screen_under_560_tall_opens_one_column(state):
    page = state(None, (1366, 559), tap=True)
    was = page.evaluate(OPENED)
    assert not was['two'] and was['notday'] and was['serve']
    assert page.evaluate('document.documentElement.scrollHeight > innerHeight'), 'and the page scrolls'


# What the status slot holds when the column is opened by the button. Two columns always, and what must stay fits, as
# all of these do at 887 tall. Where it can't, at 800 with something broken, late and not confirmed at once, the column
# scrolls: nothing in it is trimmed, and its bottom edge fades.
@pytest.mark.parametrize('name, height, slot, scrolls', [
    ('one-late', 887, ['latecard'], False),
    ('two-late', 887, ['ckband', 'ckband'], False),
    ('broken-late-unconfirmed', 887, ['fixbox', 'ckband', 'band'], False),
    ('at-stake', 887, ['band'], False),
    ('broken-late-unconfirmed', 800, ['fixbox', 'ckband', 'band'], True),
])
def test_start_cooking_with_the_slot_full(state, name, height, slot, scrolls):
    page = state(name, (1366, height), tap=True)
    was = page.evaluate(OPENED)
    assert was['slot'] == slot and was['two'] and was['serve'] and was['cards'] >= 1
    assert was['scrolls'] is scrolls and was['fades'] == (['more-below'] if scrolls else [])
    if scrolls: assert was['trims'] == '' and was['cut'] != []
    else: assert was['cut'] == []
    page.evaluate("dispatchEvent(new Event('resize'))")
    assert page.evaluate(OPENED) == was


# A laptop window, a short one, and Chrome on an iPad in landscape: each has two columns from 560 px of height.
LOW = [(1195, 642), (1280, 585), (1180, 750)]
IN_COLUMN = """() => { const col = document.querySelector('#nowCol'), box = (s) => { const e = col.querySelector(s); if (!e || !e.checkVisibility()) return null;
    const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= col.getBoundingClientRect().right; };
    const card = col.querySelector('.ckcard'), stops = card ? [...card.querySelectorAll('.stop')] : [];
    return { card: box('.ckcard'), serve: box('.ckserve'), pages: box('.ckcontrols'), exit: box('.ckexit'), stops: stops.length, worded: stops.every((s) => s.textContent.trim().length > 0 && s.scrollWidth <= s.clientWidth + 1),
        page: document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth }; }"""


@pytest.mark.parametrize('size', LOW, ids=lambda s: f'{s[0]}x{s[1]}')
@pytest.mark.parametrize('name, tap', [('calm', False), ('calm', True), ('queue', False), ('queue', True)], ids=['calm', 'calm by Start cooking', 'queue', 'queue by Start cooking'])
def test_a_low_wide_screen_has_two_columns_with_the_full_card_and_the_serving_band_in_view(state, name, size, tap):
    page = state(name, size, tap=tap)
    was, seen = page.evaluate(OPENED), page.evaluate(IN_COLUMN)
    assert was['two'] and was['cut'] == [] and not was['scrolls'] and was['fades'] == [], 'two columns, and nothing in the column is cut'
    assert seen['card'] and seen['serve'] and seen['pages'] and seen['exit'], 'the way out, the pages, the full card and the serving band are all in view'
    assert seen['stops'] >= 2 and seen['worded'], 'the card has its stops, with their words whole'
    assert seen['page'], 'the page itself does not scroll'
    page.evaluate("dispatchEvent(new Event('resize'))")
    assert page.evaluate(OPENED) == was, 'a redraw has nothing to put right'


# With more in the column than a low screen can hold there are still two columns, and the column scrolls: never one
# column, and never a column that is cut with no way to the rest. Chrome on an iPad in landscape, 750 px tall, still
# holds a late job or a job at stake beside the full card.
@pytest.mark.parametrize('size', LOW, ids=lambda s: f'{s[0]}x{s[1]}')
@pytest.mark.parametrize('name', ['one-late', 'two-late', 'at-stake', 'rehearsal', 'placido', 'broken-late-unconfirmed'])
def test_a_low_wide_screen_with_a_full_column_has_two_columns_and_the_column_scrolls_where_it_must(state, name, size):
    page = state(name, size)
    was, seen = page.evaluate(OPENED), page.evaluate(IN_COLUMN)
    assert was['two'] and seen['page'], 'two columns, and the page itself does not scroll'
    if size == (1180, 750) and name in ('one-late', 'two-late', 'at-stake'): assert not was['scrolls']
    if was['scrolls']:
        assert was['trims'] == '' and was['fades'] == ['more-below'], 'nothing is trimmed, and the bottom edge says there is more'
        # The serving band comes after the Next card, and scrolling reaches it.
        page.evaluate("document.querySelector('#ckScroll').scrollTo(0, 1e6)")
        page.wait_for_function("document.querySelector('#nowCol').classList.contains('more-above')")
        end = page.evaluate(IN_COLUMN)
        assert end['serve'] and end['exit'] and end['pages'] and page.evaluate(OPENED)['fades'] == ['more-above']
    else:
        assert was['cut'] == [] and was['fades'] == [] and seen['card'] and seen['serve']
    assert seen['exit'] and seen['pages'], 'the way out and the pages are in view as it opens'


def test_cook_mode_uses_its_six_sizes_and_no_others(state):
    page = state('broken-late-unconfirmed')
    sizes = """() => [...new Set([...document.querySelectorAll('#v-cook *, .modal:not([hidden]) *')].filter((e) => e.checkVisibility() && !e.closest('.badge, .mark') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize)))]"""
    six = {52, 34, 26, 20, 19, 14}
    seen = set(page.evaluate(sizes))
    for act in ('cookkey', 'clashes'):
        page.locator(f'[data-act={act}]').click()
        seen |= set(page.evaluate(sizes))
        page.locator('.modal [data-act=close]').click()
    page.locator('.ckrow.k-oven .ckopen').first.click()
    seen |= set(page.evaluate(sizes))
    page.locator('#modalBox .stop[data-to=done]').click()
    seen |= set(page.evaluate(sizes))
    seen |= set(state('one-late').evaluate(sizes))
    # The queue, the oven and wash-up line and its sheet, and the any-time panel. The line gives way on a 13-inch
    # iPad, where the full card's name takes two lines: a taller screen has it.
    page = state('queue', TALL)
    seen |= set(page.evaluate(sizes))
    page.locator('.ckmore').click()
    seen |= set(page.evaluate(sizes))
    page.locator('.modal [data-act=close]').click()
    page.locator('.ckanybtn').click()
    seen |= set(page.evaluate(sizes))
    assert seen == six


# ---------- the stops, and what a tap on one moves ----------

# Where each row is in the list, wherever that is scrolled to.
TOPS = "() => Object.fromEntries([...document.querySelectorAll('.ckrow')].map((e) => [e.dataset.id, Math.round(e.getBoundingClientRect().top - document.querySelector('.cklist').getBoundingClientRect().top)]))"
# When each row is due: the "To confirm" group's, then the rest's.
DUES = "() => [...document.querySelectorAll('.cklist')].map((l) => [...l.querySelectorAll('.ckrow')].map((e) => +e.dataset.due))"
SLIDING = "() => [...document.querySelectorAll('.ckrow')].filter((e) => e.getAnimations().some((a) => !(a instanceof CSSTransition || a instanceof CSSAnimation))).length"


@pytest.mark.parametrize('name', ['calm', 'at-stake', 'two-late', 'rehearsal'])
def test_no_row_moves_for_the_eight_seconds_a_tap_can_be_undone(state, name):
    page = state(name)
    minute = lambda: page.locator('#v-cook .cc').inner_text()
    for n in range(page.locator('.ckrow').count()):
        before, when = page.evaluate(TOPS), minute()
        id = list(before)[n]
        if not tap_on(page.locator(f'.ckrow[data-id="{id}"] .stops')): continue
        assert page.locator('#modal').is_hidden(), 'no tap on a stop opens a box'
        now = page.evaluate(TOPS)
        assert {k: now.get(k) for k in before} == before, f'at once, after ticking {id}'
        page.clock.run_for(7_000)
        assert page.evaluate(TOPS) == now, f'just before Undo goes, after ticking {id}'
        page.locator(UNDO).click()
        # A minute that came round in those seconds may have made a job due, which joins the group once the hold is over.
        if minute() == when: assert page.evaluate(TOPS) == before, f'after undoing {id}'
        else:
            assert set(before) <= set(page.evaluate(TOPS)), 'time passing drops no row'
            page.evaluate(END_SLIDES)
        assert all(dues == sorted(dues) for dues in page.evaluate(DUES))


@pytest.mark.parametrize('still', [False, True])
def test_then_the_row_slides_into_the_fold(state, still):
    page = state('calm')
    page.emulate_media(reduced_motion='reduce' if still else 'no-preference')
    first = page.locator('.ckrow').first
    id, folded = first.get_attribute('data-id'), page.locator('.ckfold').inner_text()
    first.locator('.stop[data-to=done]').click()
    assert at(first.locator('.stops')) == ('done', False)
    page.clock.run_for(7_000)
    assert page.locator(f'.ckrow[data-id="{id}"]').count() == 1
    assert page.locator('.ckfold').inner_text() == folded
    page.clock.run_for(1_000)
    assert page.locator(f'.ckrow[data-id="{id}"]').count() == 0
    assert (page.evaluate(SLIDING) > 3) is not still
    assert page.locator('.ckfold').inner_text() != folded
    assert page.locator('.togo').is_visible()


def test_nothing_slides_into_cook_mode_from_another_page(state):
    """Coming back, the list is measured before the page has its two columns: a slide from there starts off the screen."""
    page = state('calm')
    for view in ('plan', 'cook'):
        page.evaluate(f"location.hash = '#{view}'")
        page.wait_for_function(f"document.body.dataset.view === '{view}'")
    assert page.locator('body.two #cookRows .ckrow').count() > 8
    assert page.evaluate(SLIDING) == 0 and page.evaluate(COLUMN_SLIDING) == 0


def test_a_second_tap_keeps_the_first_row_in_its_place(state):
    page = state('calm')
    before = page.evaluate(TOPS)
    page.locator('.ckrow').nth(0).locator('.stop[data-to=done]').click()
    page.clock.run_for(5_000)
    page.locator('.ckrow').nth(1).locator('.stop[data-to=done]').click()
    page.clock.run_for(5_000)
    assert page.evaluate(TOPS) == before
    page.clock.run_for(4_000)
    assert len(page.evaluate(TOPS)) == len(before) - 2


def test_show_opens_the_fold_in_time_order_and_hide_shuts_it(state):
    page = state('rehearsal')
    fold, shut = page.locator('.ckfold'), page.locator('.ckrow').count()
    folded = int(fold.inner_text().split(' finished')[0].split()[-1])
    fold.click()
    assert page.locator('.ckrow').count() == shut + folded and 'Hide' in fold.inner_text()
    assert all(dues == sorted(dues) for dues in page.evaluate(DUES))
    fold.click()
    assert page.locator('.ckrow').count() == shut and 'Show' in fold.inner_text()


def test_a_tap_that_just_misses_a_stop_does_nothing_and_the_rest_of_the_row_opens_its_sheet(state):
    page = state('calm')
    row = page.locator('.ckrow').nth(3)
    stops, time, was = row.locator('.stops').bounding_box(), row.locator('> .time').bounding_box(), at(row.locator('.stops'))
    for x, y in ((stops['x'] + stops['width'] + 4, stops['y'] + stops['height'] / 2), (stops['x'] + stops['width'] / 2, stops['y'] - 4), (stops['x'] - 4, stops['y'] + stops['height'] / 2)):
        page.mouse.click(x, y)
        assert page.locator(UNDO).count() == 0 and page.locator('#modal').is_hidden() and at(row.locator('.stops')) == was, (x, y)
    page.mouse.click(time['x'] + time['width'] / 2, time['y'] + time['height'] / 2)
    assert page.locator('#modal').is_visible() and page.locator(UNDO).count() == 0


def test_a_minute_without_a_touch_takes_the_list_to_its_top(state):
    page = state('calm')
    page.emulate_media(reduced_motion='reduce')
    list_ = page.locator('#cookRows')
    page.mouse.move(1000, 600)
    page.mouse.wheel(0, 900)
    page.wait_for_function("document.querySelector('#cookRows').scrollTop > 300")
    page.clock.run_for(55_000)
    page.mouse.wheel(0, 10)
    page.wait_for_timeout(200)
    page.clock.run_for(55_000)
    assert list_.evaluate('(e) => e.scrollTop') > 300, 'a touch starts the minute again'
    page.clock.run_for(6_000)
    page.wait_for_function("document.querySelector('#cookRows').scrollTop === 0")


# ---------- Placido's fix ----------

@pytest.mark.parametrize('size', [(390, 844), (1366, 1024)], ids=['390', '1366'])
def test_placidos_two_buttons_are_one_line_each_with_not_now_on_the_left_and_make_it_so_on_the_right(state, size):
    page = state('placido', size=size)
    acts = page.locator('.ckslot .fixacts button')
    assert acts.all_inner_texts() == ['Not now', 'Make it so'], 'in the page as on the screen, so Tab follows it'
    no, do = (b.bounding_box() for b in acts.all())
    assert abs(no['y'] - do['y']) < 0.5 and no['height'] == do['height'] and no['x'] + no['width'] < do['x'], 'side by side, "Not now" first'
    for b in acts.all():
        # Its words are on one line, and none is cut off.
        tops = b.evaluate("(e) => { const r = document.createRange(); r.selectNodeContents(e); return [...new Set([...r.getClientRects()].map((x) => Math.round(x.top)))]; }")
        assert len(tops) == 1 and b.evaluate('(e) => e.scrollWidth <= e.clientWidth'), b.inner_text()
    row = page.locator('.ckslot .fixacts').bounding_box()
    assert abs(no['x'] - row['x']) < 1 and abs(do['x'] + do['width'] - row['x'] - row['width']) < 1, 'the two fill the row'
    assert 'primary' in acts.nth(1).get_attribute('class') and 'secondary' in acts.nth(0).get_attribute('class')
    acts.nth(0).focus()
    page.keyboard.press('Tab')
    assert page.evaluate('document.activeElement.dataset.act') == 'fixdo'


def test_the_fix_is_previewed_then_done_then_undone(state):
    page = state('placido')
    main = lambda: page.locator('.ckserve .time').inner_text()
    assert page.locator('#cookRows .dbar.ghost').count() > 3 and 'was 14:30' in page.locator('#cookHead').inner_text()
    assert main() == '14:30', 'nothing is changed yet'
    do, no = page.locator('[data-act=fixdo]').bounding_box(), page.locator('[data-act=fixno]').bounding_box()
    assert do['height'] == no['height'] == 52 and round(do['x'] - no['x'] - no['width']) == 14, '"Not now", 14 px, then "Make it so"'
    page.locator('[data-act=fixno]').click()
    assert page.locator('.fixbox').count() == 1 and page.locator('#cookRows .dbar.ghost').count() == 0
    before = page.locator('#cookRows').inner_html()
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    was = page.locator('.ckrow .d', has_text='Was ')
    assert main() == '14:40' and 'Placido’s fix is in. Main at 14:40' in page.locator('#cookLast').inner_text()
    moved = was.count()
    assert moved > 10 and page.locator('#cookRows .dbar.ghost').count() == 0
    page.clock.run_for(60_000)
    assert was.count() == moved
    page.locator(UNDO).click()
    assert main() == '14:30' and was.count() == 0
    assert page.evaluate("() => [...document.querySelectorAll('.ckrow')].length") == before.count('<li class="ckrow')


# ---------- staying in cook mode ----------

PAGES = ['#cook', '#plan', '#food', '#kitchen']
# Every link in cook mode: "Exit cook mode", which goes to Plan, then the pages.
WAYS_OUT = ['#plan'] + PAGES


def test_the_only_ways_out_of_cook_mode_are_its_pages_and_nothing_in_it_edits_the_plan(state):
    page = state('broken-late-unconfirmed')
    ways_out = "() => [...document.querySelectorAll('#v-cook a, .modal:not([hidden]) a')].map((a) => a.getAttribute('href'))"
    fields = "() => [...document.querySelectorAll('input, select, textarea, [contenteditable]')].filter((e) => e.checkVisibility() && e.name !== 'themeInKey').map((e) => e.outerHTML)"
    assert page.evaluate(ways_out) == WAYS_OUT
    assert page.locator('header, .site-footer, .undobar, [data-act=zoom], [data-act=order]').locator('visible=true').count() == 0
    sheets = ['[data-act=cookkey]', '[data-act=clashes]'] + [f'.ckrow.k-{k} .ckopen' for k in ('oven', 'hob', 'handsOn', 'rest', 'heat', 'job')] + ['.ckmore', '.anyopen']
    for opens in sheets:
        # The oven and wash-up line gives way in a column this full: the calm day on a tall screen has it. A job for any
        # time is in its panel.
        if opens == '.ckmore': page = state('queue', TALL)
        if opens == '.anyopen': page.locator('.ckanybtn').click()
        page.locator(opens).first.click()
        assert page.evaluate(ways_out) == WAYS_OUT and page.evaluate(fields) == [], opens
        sheet = page.locator('.modal').bounding_box()
        assert round(sheet['x']) == 440, 'the column stays in view'
        page.locator('.modal [data-act=close]').click()
        assert page.locator('.modal').is_hidden()
    name = page.locator('.ckplan')
    assert name.inner_text() == 'Example: a calm day'
    name.click()
    page.keyboard.type('x')
    assert name.inner_text() == 'Example: a calm day'


def test_the_key_has_the_theme_and_the_version(state):
    page = state('calm')
    page.locator('[data-act=cookkey]').click()
    page.locator('.modal label[for=key-dark]').click()
    assert page.evaluate('document.documentElement.dataset.theme') == 'dark'
    assert page.locator('.modal .version').inner_text().strip()


def test_not_the_plans_day_offers_a_rehearsal(state):
    page = state('not-today')
    assert 'Not today. This plan is for 27 Dec.' in page.locator('.notday').inner_text()
    assert page.locator('#v-cook .stop').count() > 24 and page.locator('#v-cook .stop:not([disabled])').count() == 0
    page.locator('.notday .btn').click()
    assert page.locator('.notday').count() == 0 and page.locator('#nowCol .rehearsal').is_visible()
    assert page.locator('#v-cook .stop:not([disabled])').count() > 24


def test_it_asks_to_keep_the_screen_awake_and_again_on_coming_back(state):
    page = state('calm')
    page.wait_for_function('asked === 1')
    page.evaluate("() => { lock.dispatchEvent(new Event('release')); document.dispatchEvent(new Event('visibilitychange')); }")
    page.wait_for_function('asked === 2')
    assert page.locator('.asleep').count() == 0
    page.locator('#nowCol .ckpages a[href="#plan"]').click()
    page.locator('#v-plan').wait_for()
    page.evaluate("location.hash = '#cook'")
    page.wait_for_function('asked === 3')


def test_it_says_so_when_the_screen_cant_be_kept_awake(state):
    page = state('calm', before=NO_WAKE)
    line = page.locator('#nowCol .asleep')
    line.wait_for()
    assert line.bounding_box()['y'] > page.locator('.ckcontrols').bounding_box()['y']


def test_each_tap_works_the_plan_out_once(app, calm):
    a = app(calm, at=ON_THE_DAY)
    count_compute(a.context)
    page = a.open('#cook', WAKE)
    for what in (f'.ckrow {GO}', '#cookLast [data-act=whenback]', '.ckcard [data-to=notStarted]', f'.ckrow.toconfirm {AT}', '[data-act=confirmall]', UNDO):
        page.evaluate('globalThis.worked = 0')
        page.locator(what).first.click()
        assert page.evaluate('globalThis.worked') == 1, what


# ---- the review of step 4: cards that hold, a sheet that changes nothing, a Key with everything in reach ----

CARDS = "() => [...document.querySelectorAll('.ckcard, .ckq')].filter((e) => e.checkVisibility()).map((e) => [e.dataset.id, Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().height)])"
NEXT_TOP = "() => Math.round(document.querySelector('.cknext').getBoundingClientRect().top)"
CARDS_SLIDING = "() => [...document.querySelectorAll('.ckcard, .ckq')].filter((e) => e.getAnimations().some((a) => !(a instanceof CSSTransition || a instanceof CSSAnimation))).length"


@pytest.mark.parametrize('name, still', [('calm', False), ('calm', True), ('rehearsal', False), ('at-stake', False)])
def test_a_tapped_card_stays_with_its_new_stop_for_eight_seconds_then_the_rest_move_up(state, name, still):
    # The rehearsal's first card is the turkey coming out, 10 minutes before its time. Finished early it takes its
    # rest, the second card, with it: the rest starts there and then. So that screen is tall enough for a third card.
    early = name == 'rehearsal'
    page = state(name, size=(1366, 1700)) if early else state(name, size=TALL)
    page.emulate_media(reduced_motion='reduce' if still else 'no-preference')
    before, under_next = page.evaluate(CARDS), None
    under_next = before[0][1] - page.evaluate(NEXT_TOP)
    assert len(before) >= (3 if early else 2)
    first = page.locator('.ckcard').first
    stops = first.locator('.stops.worded')
    was = at(stops)
    assert was[1] is (name == 'at-stake'), 'the card at stake has its dotted stop chosen'
    box = stops.bounding_box()
    assert tap_on(stops) and page.locator('#modal').is_hidden()
    assert page.evaluate(CARDS) == before, 'at once'
    assert at(stops) != was and not at(stops)[1], 'expected its new stop, no longer dotted'
    assert stops.bounding_box() == box, 'the stops are where they were'
    page.clock.run_for(7_000)
    assert page.evaluate(CARDS) == before, 'while Undo shows'
    page.clock.run_for(1_500)
    assert (page.evaluate(CARDS_SLIDING) > 0) is not still
    page.evaluate("for (const e of document.querySelectorAll('#nowCol *, .ckrow')) for (const a of e.getAnimations()) if (!(a instanceof CSSAnimation)) a.finish()")
    after = page.evaluate(CARDS)
    assert before[0][0] not in [c[0] for c in after]
    # A turkey taken out has no "In the oven" card any more, and Next moves up by as much.
    assert abs(after[0][1] - page.evaluate(NEXT_TOP) - under_next) <= 1, 'a card is where the ticked one was, under Next'
    # Confirming the step at stake can put another at stake, which then comes first.
    assert before[2 if early else 1][0] in [c[0] for c in after[:1 if name != 'at-stake' else 2]]
    if early:
        assert before[1][0] not in [c[0] for c in after], 'the rest has started, so it is no longer to come'
        assert at(page.locator(f'.ckrow[data-id="{before[1][0]}"] .stops')) == ('started', True), 'and its row has it going, as the plan says'


def test_a_tap_on_a_row_holds_the_cards_too_and_undo_puts_them_back(state):
    page = state('calm')
    before = page.evaluate(CARDS)
    stops = page.locator('.ckcard').first.locator('.stops')
    id, was = stops.locator('.stop').first.get_attribute('data-id'), at(stops)
    assert tap_on(page.locator(f'.ckrow[data-id="{id}"] .stops'))
    assert page.evaluate(CARDS) == before
    assert at(stops) != was
    page.locator(UNDO).click()
    assert page.evaluate(CARDS) == before
    assert at(stops) == was


def test_the_step_sheet_changes_nothing_in_cook_mode_but_its_stops_and_a_tap_on_one_closes_it(state):
    page = state('at-stake')
    row = page.locator('.ckrow[data-id="%s"]' % page.locator('.ckrow.k-oven.s-unconfirmed').first.get_attribute('data-id'))
    # The top of its title: under the middle of it is the ready time, a link with room around it to tap.
    row.locator('.ckopen').click(position={'x': 4, 'y': 2})
    sheet = page.locator('#modalBox')
    assert sheet.locator('h3').inner_text() == 'Turkey: roast'
    assert 'Double oven, lower shelf' in sheet.inner_text() and 'Ready at' in sheet.inner_text()
    assert sheet.locator('[data-act=pin], [data-act=nudge], a').count() == 0
    stops = sheet.locator('.stops.worded')
    assert [b.inner_text().replace('✓', '').strip() for b in stops.locator('.stop').all()] == ['Not started', 'Going', 'Finished']
    assert at(stops) == ('started', True) and stops.bounding_box()['y'] > sheet.locator('h3').bounding_box()['y']
    stops.locator(AT).click()
    assert page.locator('#modal').is_hidden(), 'the sheet closes: the row and the line under it show'
    assert at(row.locator('.stops')) == ('started', False)
    assert 'Turkey: roast Started 10:25. Did it start earlier?' in ' '.join(page.locator('#cookLast').inner_text().split())
    row.locator('.ckopen').click(position={'x': 4, 'y': 2})
    assert [b.get_attribute('data-act') for b in sheet.locator('button').all()] == ['close', 'stop', 'stop', 'stop', 'when', 'finish'], 'confirmed: its stops, the time someone gave, and when it will be ready'
    page.locator('.modal [data-act=close]').click()
    page.locator('#nowCol .ckpages a[href="#plan"]').click()
    page.locator('#dayRows .drow.k-oven .dmain').first.click()
    assert sheet.locator('[data-act=pin]').count() == 1 and sheet.locator('[data-act=nudge]').count() == 4


@pytest.mark.parametrize('size', SIZES + [(1366, 700), (390, 500)])
def test_everything_in_the_key_can_be_reached(state, size):
    page = state('calm', size)
    page.locator('[data-act=cookkey]').click()
    box, close, switch = (page.locator(s).bounding_box() for s in ('#modalBox', '#modalBox [data-act=close]', '#modalBox .toggle'))
    assert box['y'] >= 0 and box['y'] + box['height'] <= size[1] and box['x'] >= 0 and box['x'] + box['width'] <= size[0], 'the Key is all on the screen'
    if size[0] >= 600:
        assert abs((switch['y'] + switch['height'] / 2) - (close['y'] + close['height'] / 2)) < 2 and switch['x'] + switch['width'] <= close['x'], 'the switch is beside Close'
    else:
        assert switch['y'] >= close['y'] + close['height'], 'on a phone it has the line below'
    assert page.evaluate("document.querySelector('#modalBox').scrollWidth <= document.querySelector('#modalBox').clientWidth")
    if size == (1366, 1024):
        assert page.evaluate("document.querySelector('#modalBox').scrollHeight <= document.querySelector('#modalBox').clientHeight"), 'on the 13-inch iPad the Key shows whole'
    assert page.evaluate("""() => [...document.querySelectorAll('#modalBox .keygroups li:not(.note)')].filter((li) => { const [a, b] = [...li.children].map((e) => e.getBoundingClientRect()), f = li.querySelector('.flag')?.getBoundingClientRect();
        return (f ? f.right : a.right) > b.left; }).length""") == 0, 'no swatch runs into its words'
    page.evaluate("document.querySelector('#modalBox').scrollTo(0, 1e6)")
    seen = lambda sel: page.evaluate("""(sel) => { const e = document.querySelector('#modalBox ' + sel), b = e.getBoundingClientRect(), box = document.querySelector('#modalBox').getBoundingClientRect();
        return b.top >= box.top && b.bottom <= box.bottom && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest(sel) === e; }""", sel)
    assert seen('.version') and page.locator('#modalBox .version').inner_text().strip()
    assert seen('[data-act=close]') and seen('label[for=key-dark]'), 'Close and the switch stay in view'
    page.locator('#modalBox label[for=key-dark]').click()
    assert page.evaluate('document.documentElement.dataset.theme') == 'dark'
    page.locator('#modalBox [data-act=close]').click()
    assert page.locator('#modal').is_hidden()


# ---- the status slot holds too: anything ticked stays where it is while its Undo shows ----

COLUMN = """() => [...document.querySelectorAll('.ckslot > *, .ckcard')].filter((e) => e.checkVisibility()).map((e) => { const b = e.getBoundingClientRect();
    return [e.dataset.id, e.className.split(' ')[0], Math.round(b.top), Math.round(b.height)]; })"""
COLUMN_SLIDING = "() => [...document.querySelectorAll('.ckslot > *, .ckcard, .cknext > h2')].filter((e) => e.getAnimations().some((a) => !(a instanceof CSSTransition || a instanceof CSSAnimation))).length"
END_SLIDES = "for (const e of document.querySelectorAll('#nowCol *, .ckrow, .ckgroup')) for (const a of e.getAnimations()) if (!(a instanceof CSSAnimation)) a.finish()"
MIDDLE = "(e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }"


@pytest.mark.parametrize('name, still', [('one-late', False), ('one-late', True), ('two-late', False), ('broken-late-unconfirmed', False), ('rehearsal', False)])
def test_a_tapped_late_job_stays_where_it_is_for_eight_seconds_then_what_is_under_it_moves_up(state, name, still):
    page = state(name)
    page.emulate_media(reduced_motion='reduce' if still else 'no-preference')
    before, ovens = page.evaluate(COLUMN), page.locator('.ckoven:visible').count()
    stops = page.locator('.ckslot .lateband .stops').first
    # One late job has the card, and its stops have their words. A band has their shapes only.
    assert ('worded' in stops.get_attribute('class')) is (before[0][1] == 'latecard')
    going = stops.locator(GO)
    id, to, was, spot = going.get_attribute('data-id'), going.get_attribute('data-to'), at(stops), going.evaluate(MIDDLE)
    going.click()
    for wait in (0, 7_000):
        page.clock.run_for(wait)
        assert page.evaluate(COLUMN) == before, f'{wait} ms on'
        assert page.evaluate("([x, y]) => { const s = document.elementFromPoint(x, y).closest('.stop'); return [s?.dataset.id, s?.dataset.to]; }", spot) == [id, to], 'the same stop is under the finger'
    assert at(stops) == (to, False) != was, 'expected its new stop'
    assert at(page.locator(f'.ckrow[data-id="{id}"] .stops')) == at(stops), 'the row and the slot agree'
    page.clock.run_for(1_500)
    assert (page.evaluate(COLUMN_SLIDING) > 0) is not still
    page.evaluate(END_SLIDES)
    after = page.evaluate(COLUMN)
    assert f'late {id}' not in [b[0] for b in after], 'then it leaves'
    cards = lambda col: [b for b in col if b[1] == 'ckcard']
    if name == 'two-late':
        assert [b[1] for b in after if b[0].startswith('late ')] == ['latecard'], 'the one still late has the card now'
    else:
        back = page.locator('.ckoven:visible').count() > ovens
        assert back or cards(after)[0][2] < cards(before)[0][2], 'and the cards move up, unless an "In the oven" card that had given way has room again'
    assert page.evaluate("document.body.classList.contains('two')")


def test_undo_puts_a_held_late_job_back_as_it_was(state):
    page = state('one-late')
    before = page.evaluate(COLUMN)
    stops = page.locator('.ckslot .lateband .stops').first
    was = at(stops)
    assert tap_on(stops)
    page.locator(UNDO).click()
    assert page.evaluate(COLUMN) == before and at(stops) == was
    page.clock.run_for(9_000)
    assert page.evaluate(COLUMN) == before


def test_a_tap_on_a_row_holds_the_slot_too(state):
    page = state('two-late')
    before = page.evaluate(COLUMN)
    band = page.locator('.ckslot .lateband .stops').nth(1)
    id = band.locator('.stop').first.get_attribute('data-id')
    assert tap_on(page.locator(f'.ckrow[data-id="{id}"] .stops'))
    assert page.evaluate(COLUMN) == before
    assert at(band)[0] != 'notStarted'
    page.clock.run_for(8_500)
    page.evaluate(END_SLIDES)
    assert [b[1] for b in page.evaluate(COLUMN)][0] == 'latecard', 'let go, the one still late has the card'


def test_a_held_slot_that_no_longer_fits_is_let_go_and_the_two_columns_stay(state):
    page = state('one-late')
    assert tap_on(page.locator('.ckslot .lateband .stops').first)
    assert page.locator('.ckslot .latecard').count() == 1
    redraw = "dispatchEvent(new Event('resize'))"
    page.evaluate(redraw)
    assert page.locator('.ckslot .latecard').count() == 1, 'a redraw alone leaves it held'
    page.add_style_tag(content='.ckslot .latecard { min-height: 900px; }')
    page.evaluate(redraw)
    assert page.locator('.ckslot .latecard').count() == 0
    assert page.evaluate("document.body.classList.contains('two')")
    assert page.locator(UNDO).count() == 1, 'its Undo is still offered'


# ---------- the "To confirm" group ----------

GROUP = """() => { const head = document.querySelector('.ckgroup'), rows = [...document.querySelectorAll('.cklist.toconfirm .ckrow')];
    return { says: (head?.innerText ?? '').replace(/\\s+/g, ' ').trim(), rows: rows.length, dotted: rows.filter((r) => r.querySelector('.stop[aria-pressed=true] .mark.imp')).length,
        badges: rows.filter((r) => r.querySelector('.badge')).length, since: rows[0]?.querySelector('.time').textContent }; }"""
TOP = "(e) => Math.round(e.getBoundingClientRect().top)"


@pytest.mark.parametrize('size', SIZES)
def test_what_is_not_confirmed_is_one_group_at_the_top_of_the_list_under_the_fold_line(state, size):
    page = state('broken-late-unconfirmed', size)
    g = page.evaluate(GROUP)
    n = g['rows']
    assert n >= 4 and g['dotted'] == n and g['badges'] == 0, 'ordinary rows with dotted stops, and no "?" badge'
    assert g['says'] == f'? {n} jobs to confirm since {g["since"]} Yes, all {n} went to plan'
    fold, head, first, rest = (page.locator(sel).first.evaluate(TOP) for sel in ('.ckfold', '.ckgroup', '.cklist.toconfirm .ckrow', '.cklist:not(.toconfirm) .ckrow'))
    assert fold < head < first < rest
    assert page.locator('.ckgroup').bounding_box()['height'] >= 60
    tint = lambda sel: page.locator(sel).first.evaluate('(e) => getComputedStyle(e).backgroundColor')
    assert len({tint('.ckgroup'), tint('.cklist.toconfirm .ckrow'), tint('.cklist:not(.toconfirm) .ckrow:not(.s-late)')}) == 3, 'the header, its rows and the other rows are three tints'
    # The now column says how many, with no button: the button is in the list.
    band = page.locator('#nowCol .ckslot > .band')
    assert ' '.join(band.inner_text().split()) == f'? {n} jobs to confirm' and band.locator('button').count() == 0
    assert page.locator('[data-act=confirmall]').count() == 1
    # It scrolls with the list.
    two = size[0] >= 1100
    page.evaluate("(two) => (two ? document.querySelector('#cookRows') : window).scrollBy(0, 150)", two)
    assert page.locator('.ckgroup').evaluate(TOP) == head - 150


def test_all_n_went_to_plan_confirms_the_group_which_holds_still_then_folds_and_undo_puts_it_back(state):
    page = state('at-stake')
    before, n, head = page.evaluate(TOPS), page.locator('.cklist.toconfirm .ckrow').count(), page.locator('.ckgroup').bounding_box()
    assert n > 10 and page.locator('.ckfold').count() == 0, 'nothing not confirmed is folded'
    page.locator('.ckgroup [data-act=confirmall]').click()
    for wait in (0, 7_000):
        page.clock.run_for(wait)
        assert page.evaluate(TOPS) == before, f'{wait} ms on'
        assert page.locator('.ckgroup').bounding_box() == head and page.locator('.ckgroup').inner_text().strip() == ''
    assert page.locator('.ckrow .mark.imp').count() == 0
    assert 'Everything up to 13:20 went to plan' in page.locator('#cookLast').inner_text()
    page.clock.run_for(1_500)
    page.evaluate(END_SLIDES)
    assert page.locator('.ckgroup').count() == 0 and page.locator('.cklist.toconfirm').count() == 0
    assert 'finished' in page.locator('.ckfold').inner_text() and 'not confirmed' not in page.locator('.ckfold').inner_text()
    assert page.locator('#nowCol .ckslot .band').count() == 0
    page.locator(UNDO).click()
    page.evaluate(END_SLIDES)
    assert page.locator('.cklist.toconfirm .ckrow').count() == n and page.evaluate(TOPS) == before
    assert page.locator('.ckfold').count() == 0


def test_a_tap_on_a_dotted_stop_confirms_that_one_job_and_it_leaves_the_group_after_the_hold(state):
    page = state('at-stake')
    was, before = page.evaluate(GROUP), page.evaluate(TOPS)
    # A reminder that's not confirmed has its row here, with two stops. It was due at 11:25, before the window
    # starts, so its track has no mark.
    row = page.locator('.cklist.toconfirm .ckrow.k-reminder').first
    id = row.get_attribute('data-id')
    assert row.locator('.cktitle').inner_text() == 'Turkey: baste' and row.locator('.stop').count() == 2 and row.locator('.dtrack .mk-ck').count() == 0
    row.locator(AT).click()
    assert page.locator('#modal').is_hidden() and at(row.locator('.stops')) == ('done', False)
    assert page.evaluate(TOPS) == before, 'it holds still'
    assert f'{was["rows"] - 1} jobs to confirm since' in page.evaluate(GROUP)['says'], 'the header counts one fewer at once'
    assert 'Turkey: baste Finished 11:25. Did it finish earlier?' in ' '.join(page.locator('#cookLast').inner_text().split())
    page.clock.run_for(8_500)
    page.evaluate(END_SLIDES)
    now = page.evaluate(GROUP)
    assert now['rows'] == now['dotted'] == was['rows'] - 1
    assert page.locator(f'.ckrow[data-id="{id}"]').count() == 0, 'finished and confirmed, it has folded with the rest'
    page.locator('.ckfold').click()
    shown = page.locator(f'.cklist:not(.toconfirm) .ckrow[data-id="{id}"]')
    assert shown.count() == 1 and at(shown.locator('.stops')) == ('done', False), 'and Show has its row, at its time'


def test_a_reminders_card_and_its_row_are_one_job_and_a_tick_on_either_shows_on_both(state):
    """Every reminder has a row in the list, and one coming up has a card in the now column too. The two are one job
    with one id: finished on the card, the row says so; put back, and finished on the row, the card says so. The row
    keeps its place through the half-minute redraw while it is held, then folds, and "to go" counts one fewer."""
    page = state('calm', TALL)
    to_go = lambda: int(page.locator('#cookLast .togo').inner_text().split()[0])
    card = page.locator('#nowCol .ckq[data-id^="check:"]').first
    id = card.get_attribute('data-id')
    row = page.locator(f'.ckrow[data-id="{id}"]')
    assert row.count() == 1 and 'k-reminder' in row.get_attribute('class') and page.locator(f'.cklist.toconfirm .ckrow[data-id="{id}"]').count() == 0
    assert row.locator('.cktitle').inner_text() == 'Roast potatoes: baste and turn' and row.locator('.time').inner_text() == '13:35'
    assert card.locator('.stop').count() == 2 and row.locator('.stop').count() == 2 and row.locator('.dtrack .mk-ck').count() == 1
    assert at(card.locator('.stops')) == at(row.locator('.stops')) == ('notStarted', False)
    # Its mark is at its time on the axis: the window opens at 13:00, so 13:35 is 35/140 of the way along the track.
    track, mark = row.locator('.dtrack').bounding_box(), row.locator('.mk-ck').bounding_box()
    assert abs(mark['x'] + mark['width'] / 2 - track['x'] - track['width'] * 35 / 140) <= 1.5
    before, tops = to_go(), page.evaluate(TOPS)
    # The half minute comes round while the tick is held: the row neither goes nor moves, and both still say Finished.
    page.clock.run_for(25_000)
    card.locator('.stop[data-to=done]').click()
    for wait in (0, 6_000):
        page.clock.run_for(wait)
        assert at(card.locator('.stops')) == at(row.locator('.stops')) == ('done', False), f'{wait} ms on'
        assert row.count() == 1 and page.evaluate(TOPS) == tops, f'{wait} ms on'
    assert 'Roast potatoes: baste and turn Finished 13:20. Did it finish earlier?' in ' '.join(page.locator('#cookLast').inner_text().split())
    page.locator(UNDO).click()
    page.evaluate(END_SLIDES)
    assert at(card.locator('.stops')) == at(row.locator('.stops')) == ('notStarted', False) and to_go() == before
    # Finished on the row, the card says so too; then the hold ends, the row folds and the card leaves.
    folded = page.locator('.ckfold').inner_text()
    row.locator('.stop[data-to=done]').click()
    assert at(card.locator('.stops')) == at(row.locator('.stops')) == ('done', False) and page.evaluate(TOPS) == tops
    page.clock.run_for(8_500)
    page.evaluate(END_SLIDES)
    assert row.count() == 0 and page.locator(f'#nowCol [data-id="{id}"]').count() == 0
    assert page.locator('.ckfold').inner_text() != folded and to_go() == before - 1
    # Shown, the fold has it, finished, with its mark still at its time.
    page.locator('.ckfold').click()
    assert at(row.locator('.stops')) == ('done', False) and row.locator('.dtrack .mk-ck').count() == 1


@pytest.mark.parametrize('size', [(1366, 1024), (390, 844)])
def test_the_counts_agree_with_the_list_now_that_every_reminder_has_a_row(state, size):
    """Nothing ticked all day: the header, its button, the now column's band and the last line each count what the
    list shows, reminders included, and no reminder's row shows a mark for a time outside the window."""
    page = state('at-stake', size=size)
    group = page.evaluate(GROUP)
    n = page.locator('.cklist.toconfirm .ckrow').count()
    assert page.locator('.cklist.toconfirm .ckrow.k-reminder').count() == 2 and page.locator('.cklist:not(.toconfirm) .ckrow.k-reminder').count() == 5
    assert f'{n} jobs to confirm since' in group['says'] and f'Yes, all {n} went to plan' in group['says']
    assert f'{n} jobs to confirm' in ' '.join(page.locator('#nowCol .ckslot').inner_text().split())
    # "to go" is the rows that aren't finished and are due before the main, at 14:30.
    left = page.locator('.ckrow').evaluate_all("(rows) => rows.filter((r) => +r.dataset.due < 870 && !r.querySelector('.stop[aria-pressed=true][data-to=done]')).length")
    assert page.locator('#cookLast .togo').inner_text() == f'{left} to go before the main goes out'
    # A mark only where its time is in the window, and then whole and inside its track.
    marks = page.locator('.ckrow.k-reminder').evaluate_all("""(rows) => rows.map((r) => { const m = r.querySelector('.mk-ck'), t = r.querySelector('.dtrack').getBoundingClientRect(), b = m?.getBoundingClientRect();
        return [+r.dataset.due, !!m, !m || (b.left >= t.left - 0.5 && b.right <= t.right + 0.5)]; })""")
    assert [(due, has) for due, has, _ in marks] == [(due, 780 <= due <= 920) for due, _, _ in marks] and all(inside for _, _, inside in marks)
    assert sum(has for _, has, _ in marks) == 4


LINES = """() => { const list = document.querySelector('#cookRows'), box = list.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, at: list.scrollTop, lines: [...list.querySelectorAll('.vlines .vl')].map((l) => { const b = l.getBoundingClientRect(); return [l.className, b.top, b.bottom]; }) }; }"""


def test_in_two_columns_the_now_and_serve_lines_run_the_whole_list_wherever_it_is_scrolled(state):
    """The list scrolls inside its own box in two columns. The now line and the serve line are as tall as the whole
    list, not as what shows of it: scrolled to the middle and to the end, each still crosses the box from top to bottom."""
    page = state('at-stake', size=(1195, 780))
    assert page.evaluate("document.body.classList.contains('two')")
    tall, shows = page.locator('#cookRows').evaluate('(e) => [e.scrollHeight, e.clientHeight]')
    assert tall > 3 * shows, 'a list longer than the screen'
    for y in (0, (tall - shows) // 2, tall - shows):
        page.locator('#cookRows').evaluate('(e, y) => e.scrollTo(0, y)', y)
        got = page.evaluate(LINES)
        assert abs(got['at'] - y) <= 1 and sorted(l[0] for l in got['lines']) == ['vl now', 'vl serve']
        for name, top, bottom in got['lines']:
            assert top <= got['top'] + 0.5 and bottom >= got['bottom'] - 0.5, f'scrolled {y} px, "{name}" runs from {top} to {bottom}, and the list from {got["top"]} to {got["bottom"]}'
    # Every row is still found in the list, and it still scrolls a row into view.
    assert page.locator('#cookRows .cklist .ckrow').count() == page.locator('.ckrow').count() > 40
    assert page.evaluate("document.querySelector('.ckday').scrollTop") == 0 and page.evaluate('scrollY') == 0


def test_the_lists_box_and_its_rows_are_kept_when_the_group_goes_and_the_fold_comes(state):
    """A redraw changes what differs and keeps the rest, so a press, a drag or the focus on a row survives it. The box
    the rows are in is the same element whatever comes first inside it: the group's header here, then the fold."""
    page = state('at-stake')
    assert page.evaluate("document.querySelector('#cookRows').firstElementChild.firstElementChild.className") == 'ckgroup'
    page.evaluate("globalThis.kept = { box: document.querySelector('#cookRows').firstElementChild, row: [...document.querySelectorAll('.cklist:not(.toconfirm) .ckrow')].at(-1), lines: document.querySelector('#cookRows .vlines') }")
    page.locator('.ckgroup [data-act=confirmall]').click()
    page.clock.run_for(8_500)
    page.evaluate(END_SLIDES)
    assert page.locator('.ckgroup').count() == 0
    assert page.evaluate("document.querySelector('#cookRows').firstElementChild.firstElementChild.className") == 'row-btn ckfold'
    same = page.evaluate("""() => ({ box: kept.box === document.querySelector('#cookRows').firstElementChild, row: kept.row.isConnected && kept.row === [...document.querySelectorAll('.ckrow')].at(-1),
        lines: kept.lines === document.querySelector('#cookRows .vlines'), only: document.querySelector('#cookRows').children.length })""")
    assert same == {'box': True, 'row': True, 'lines': True, 'only': 1}


def test_in_two_columns_the_lines_reach_the_bottom_of_a_list_shorter_than_its_space(state):
    page = state('calm', size=(1366, 3000))
    assert page.evaluate("document.body.classList.contains('two')")
    tall, shows = page.locator('#cookRows').evaluate('(e) => [e.scrollHeight, e.clientHeight]')
    assert tall == shows, 'the list fits, with room under it'
    under = page.evaluate("document.querySelector('#cookRows').getBoundingClientRect().bottom - [...document.querySelectorAll('.ckrow')].at(-1).getBoundingClientRect().bottom")
    assert under > 100
    got = page.evaluate(LINES)
    assert sorted(l[0] for l in got['lines']) == ['vl now', 'vl serve']
    for name, top, bottom in got['lines']:
        assert top <= got['top'] + 0.5 and bottom >= got['bottom'] - 0.5, f'"{name}" runs from {top} to {bottom}, and the list from {got["top"]} to {got["bottom"]}'


def test_an_answer_takes_a_job_out_of_the_group_too(state):
    page = state('at-stake')
    n = page.locator('.cklist.toconfirm .ckrow').count()
    row = page.locator('.cklist.toconfirm .ckrow:has-text("Lay the table")')
    id = row.get_attribute('data-id')
    row.locator('.stop[data-to=notStarted]').click()
    assert at(row.locator('.stops')) == ('notStarted', False) and 's-late' in row.get_attribute('class')
    page.clock.run_for(8_500)
    page.evaluate(END_SLIDES)
    assert page.locator(f'.cklist.toconfirm .ckrow[data-id="{id}"]').count() == 0 and page.locator(f'.cklist:not(.toconfirm) .ckrow[data-id="{id}"].s-late').count() == 1
    assert page.locator('.cklist.toconfirm .ckrow').count() == n - 1


def test_a_rehearsal_has_no_group(state):
    page = state('rehearsal')
    assert page.locator('.ckgroup, .cklist.toconfirm').count() == 0 and page.locator('.cklist .ckrow').count() > 8
    assert 'to confirm' not in page.locator('#nowCol').inner_text()


# ---------- saying when ----------

LAST = "() => document.querySelector('#cookLast').innerText.replace(/\\s+/g, ' ').trim()"
BUTTONS = "() => [...document.querySelectorAll('#cookLast button')].map((b) => b.innerText.replace(/\\s+/g, ' ').trim())"


def test_the_when_line_takes_the_last_lines_place_and_moves_a_start_earlier(state):
    page = state('one-late')
    togo = page.evaluate(LAST)
    stops = page.locator('.ckslot .lateband .stops')
    id = stops.locator('.stop').first.get_attribute('data-id')
    row = page.locator(f'.ckrow[data-id="{id}"]')
    before = page.evaluate(TOPS)
    stops.locator('.stop[data-to=started]').click()
    assert page.evaluate(LAST).startswith('✓ Lay the table Started 13:20. Did it start earlier?')
    assert page.evaluate(BUTTONS) == ['At 13:10, as planned', '5 mins earlier', '15 mins earlier', 'Undo']
    assert 's-when' in row.get_attribute('class') and row.locator('.whenlink').inner_text() == '13:20'
    page.clock.run_for(7_000)
    page.locator('#cookLast [data-act=whenback][data-d="5"]').click()
    assert 'Started 13:15. Did it start earlier?' in page.evaluate(LAST) and row.locator('.whenlink').inner_text() == '13:15'
    page.clock.run_for(7_000)
    assert page.locator('#cookLast [data-act=whenback]').count() == 2, 'each tap starts the eight seconds again'
    page.locator('#cookLast [data-act=whenat]').click()
    assert 'Started 13:10. Did it start earlier?' in page.evaluate(LAST) and page.evaluate(BUTTONS) == ['5 mins earlier', '15 mins earlier', 'Undo']
    assert page.evaluate(TOPS) == before, 'nothing has moved'
    page.clock.run_for(9_000)
    page.evaluate(END_SLIDES)
    assert page.evaluate(LAST) == togo and page.locator('#cookLast button').count() == 0, 'a job under way is still to go'
    assert 's-when' not in row.get_attribute('class') and row.locator('.whenlink').inner_text() == '13:10'


def test_undo_on_the_when_line_puts_back_everything_from_before_the_tap(state):
    page = state('one-late')
    column, rows = page.evaluate(COLUMN), page.evaluate(TOPS)
    page.locator('.ckslot .lateband .stop[data-to=done]').click()
    assert 'Lay the table Finished 13:20. Did it finish earlier?' in page.evaluate(LAST)
    page.locator('#cookLast [data-act=whenback][data-d="15"]').click()
    assert 'Finished 13:05. Did it finish earlier?' in page.evaluate(LAST)
    page.locator(UNDO).click()
    assert page.evaluate(COLUMN) == column and page.evaluate(TOPS) == rows
    assert at(page.locator('.ckslot .lateband .stops')) == ('notStarted', False)


def test_a_time_someone_gave_is_a_link_to_the_when_line_and_its_undo_puts_that_time_back(state):
    page = state('calm')
    row = page.locator('.ckrow:has(.whenlink)').first
    link = row.locator('.whenlink[data-act=when]')
    id, was = row.get_attribute('data-id'), link.inner_text()
    assert link.evaluate("(e) => getComputedStyle(e).textDecorationLine") == 'underline', 'in the quiet link style'
    link.click()
    assert page.locator('#modal').is_hidden(), 'the link is not the row: no sheet opens'
    assert f'Started {was}. Did it start earlier?' in page.evaluate(LAST) and 's-when' in row.get_attribute('class')
    page.locator('#cookLast [data-act=whenback][data-d="5"]').click()
    assert link.inner_text() != was
    page.locator(UNDO).click()
    assert link.inner_text() == was and at(row.locator('.stops')) == ('started', False)
    # Finished: the row holds, with its finished time as the same link; then it folds, and has it when shown.
    row.locator('.stop[data-to=done]').click()
    assert 'Finished 13:20. Did it finish earlier?' in page.evaluate(LAST) and link.inner_text() == '13:20'
    page.clock.run_for(8_500)
    page.evaluate(END_SLIDES)
    assert page.locator(f'.ckrow[data-id="{id}"]').count() == 0
    page.locator('.ckfold').click()
    page.locator(f'.ckrow[data-id="{id}"] .whenlink').click()
    assert 'Finished 13:20. Did it finish earlier?' in page.evaluate(LAST)


# ---------- narrow screens ----------

@pytest.mark.parametrize('size, under', [((1366, 1024), False), ((1180, 820), False), ((1024, 1366), False), ((820, 1180), False), ((700, 1000), False), ((699, 1000), True), ((390, 844), True)])
def test_the_stops_keep_their_size_at_every_width_and_go_under_the_title_where_there_is_no_room(state, size, under):
    page = state('broken-late-unconfirmed', size)
    sizes = page.evaluate("""() => [...document.querySelectorAll('#v-cook .stops')].filter((e) => e.checkVisibility()).map((e) => { const b = e.getBoundingClientRect();
        return [e.className, Math.round(b.height), Math.round(b.width), Math.min(...[...e.querySelectorAll('.stop')].map((s) => s.getBoundingClientRect().width))]; })""")
    assert len(sizes) > 20
    assert [x for x in sizes if x[1] != 52 or x[3] < 44 - .01] == [], 'each control is 52 tall, and each stop 44 wide at least'
    assert {x[2] for x in sizes if 'worded' not in x[0]} == {136}, 'with shapes only, a control is 136 wide, with two stops as with three'
    where = page.locator('.cklist:not(.toconfirm) .ckrow').first.evaluate("""(row) => { const box = (sel) => row.querySelector(sel).getBoundingClientRect(), stops = box('.stops'), title = box('.cktitle'), time = box(':scope > .time');
        return { under: stops.top >= title.bottom, beside: stops.right <= time.left && time.right <= title.left && stops.top < title.bottom, inside: stops.left >= 0 && stops.right <= innerWidth }; }""")
    assert where == {'under': under, 'beside': not under, 'inside': True}
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


# ---------- Next: the full card, the queue, the oven and wash-up line, and "Any time" ----------

# Everything under the pages that a tap could move: which it is, where it is and how tall.
NEXTCOL = """() => [...document.querySelectorAll('#nowCol :is(.ckslot > *, .cknext > h2, .ckcard, .ckq, .ckmore, .ckanybtn, .anycard, .ckserve)')].filter((e) => e.checkVisibility()).map((e) => { const b = e.getBoundingClientRect();
    return [e.dataset.id || e.className.split(' ').pop(), Math.round(b.top), Math.round(b.height)]; })"""
LOOK = """(sel) => { const e = document.querySelector(sel), s = getComputedStyle(e), b = e.getBoundingClientRect();
    return { size: parseFloat(s.fontSize), weight: +s.fontWeight, mono: /mono/i.test(s.fontFamily), height: Math.round(b.height), width: Math.round(b.width), left: Math.round(b.left), right: Math.round(b.right) }; }"""
SAYS = "(e) => e.innerText.replace(/\\s+/g, ' ').trim()"


def test_the_column_at_its_new_sizes_the_full_card_the_queue_the_line_and_any_time(state):
    page = state('queue', TALL)
    look = lambda sel: page.evaluate(LOOK, sel)
    assert page.locator('#nowCol .ckwm, #nowCol .ckcould').count() == 0 and page.locator('#nowCol .cktop .ckexit').inner_text() == 'Exit cook mode'
    # The face on the left and the clock on the right, at 52.
    face, clock = look('.cklogo .bot'), look('.cc .time')
    assert face['left'] < clock['left'] and clock['size'] == 52 and clock['right'] == 440 - 4 - 28
    # The pages: four segments 44 tall, Cook chosen. Key beside them, 48 tall.
    pages = page.locator('.ckpages a')
    assert pages.all_inner_texts() == ['Cook', 'Plan', 'Food', 'Kitchen'] and [a.get_attribute('href') for a in pages.all()] == PAGES
    assert [a.get_attribute('aria-current') for a in pages.all()] == ['page', None, None, None]
    assert {round(a.bounding_box()['height']) for a in pages.all()} == {44} and min(a.bounding_box()['width'] for a in pages.all()) >= 44
    key = look('[data-act=cookkey]')
    assert key['height'] == 48 and key['left'] >= look('.ckpages')['right']
    # One full card: its time and title at 26, and its stops with their words across its foot.
    assert page.locator('.ckcard').count() == 1 and look('.ckcard .time')['size'] == 26 and look('.ckcard h3')['size'] == 26
    assert page.locator('.ckcard .stops.worded').count() == 1
    # Four in the queue: the time at 19 mono over the title at 20 bold, and the stops as shapes, 136 wide, on the right.
    assert page.locator('.ckq').count() == 4
    time, title, stops = look('.ckq .time'), look('.ckq h3'), look('.ckq .stops')
    assert (time['size'], time['mono']) == (19, True) and (title['size'], title['weight']) == (20, 700)
    assert stops['width'] == 136 and stops['left'] > title['left'] and page.locator('.ckq .stops.worded, .ckq .d').count() == 0
    over = page.evaluate("() => [...document.querySelectorAll('.ckq')].map((e) => e.querySelector('.time').getBoundingClientRect().bottom <= e.querySelector('h3').getBoundingClientRect().top + 1)")
    assert over == [True] * 4, 'the time is above the title'
    # The line: quiet, outlined, 44 tall at least. "Any time": the column's width, 48 tall. Serving: 20 and 26.
    line = page.locator('.ckmore')
    assert line.evaluate(SAYS) == '2 oven and wash-up jobs, next at 13:20 ›' and line.bounding_box()['height'] >= 44
    more = look('.ckanybtn')
    assert page.locator('.ckanybtn').evaluate(SAYS) == 'Any time: 2 jobs ›' and more['height'] == 48 and more['width'] == 440 - 4 - 2 * 28
    assert look('.ckserve b')['size'] == 20 and look('.ckserve .time')['size'] == 26
    assert page.evaluate("document.body.classList.contains('two')")


@pytest.mark.parametrize('size', [(1366, 1024), (1180, 820), (820, 1180)])
def test_a_row_is_64_tall_with_52_stops_and_a_22_bar_and_a_title_on_two_lines_fits_with_its_detail(state, size):
    page = state('queue', size)
    rows = page.evaluate("""() => [...document.querySelectorAll('.ckrow')].map((r) => { const b = r.getBoundingClientRect(), l = r.querySelector('.cklabel').getBoundingClientRect(), t = r.querySelector('.cktitle');
        const tall = (sel) => { const e = r.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().height) : null; };
        return { tall: Math.round(b.height), lines: Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight)), detail: !!r.querySelector('.cklabel .d'),
            inside: l.top >= b.top - .5 && l.bottom <= b.bottom + .5, stops: tall('.stops'), bar: r.matches('.k-oven, .k-hob, .k-handsOn, .k-rest') ? tall('.dbar:not(.ghost)') : null }; })""")
    assert len(rows) > 8 and {r['tall'] for r in rows} == {64}
    assert [r for r in rows if not r['inside']] == [], 'no label spills out of its row'
    assert {r['stops'] for r in rows} == {52}
    assert {r['bar'] for r in rows} - {None} == {22}
    if size[0] < 1366: assert any(r['lines'] == 2 and r['detail'] for r in rows), 'expected a title on two lines with a detail under it'


def test_a_tapped_queue_card_holds_everything_under_the_pages_for_eight_seconds(state):
    page = state('queue', TALL)
    before = page.evaluate(NEXTCOL)
    card = page.locator('.ckq').nth(1)
    id, spot = card.get_attribute('data-id'), card.locator(GO).evaluate(MIDDLE)
    card.locator(GO).click()
    for wait in (0, 7_000):
        page.clock.run_for(wait)
        assert page.evaluate(NEXTCOL) == before, f'{wait} ms on'
        assert page.evaluate("([x, y]) => document.elementFromPoint(x, y).closest('.ckq')?.dataset.id", spot) == id, 'the same card is under the finger'
    assert at(card.locator('.stops'))[0] != 'notStarted'
    page.clock.run_for(1_500)
    page.evaluate(END_SLIDES)
    after = page.evaluate(NEXTCOL)
    assert id not in [c[0] for c in after] and page.locator('.ckq').count() == 4, 'then it leaves, and the queue fills from the plan'
    assert after[0] == before[0], 'the full card is where it was'


def test_the_oven_and_wash_up_line_opens_a_sheet_of_its_jobs_which_stays_open_while_they_are_ticked(state):
    page = state('queue', TALL)
    before = page.evaluate(NEXTCOL)
    line = page.locator('.ckmore')
    line.click()
    sheet = page.locator('#modalBox')
    rows = sheet.locator('.srow')
    assert sheet.locator('h3').inner_text() == 'Oven and wash-up' and round(page.locator('.modal').bounding_box()['x']) == 440
    assert [r.locator('.dtitle').inner_text() for r in rows.all()] == ['Wash the small roasting tin', 'Double oven: turn up to 200°C']
    rows.first.locator('.stop[data-to=done]').click()
    assert page.locator('#modal').is_visible() and rows.count() == 2, 'the sheet stays open, with the row in it'
    assert at(rows.first.locator('.stops')) == ('done', False)
    assert 'Wash the small roasting tin' in page.evaluate(LAST) and page.locator(UNDO).count() == 1
    # The line counts one fewer at once, where it was and as tall as it was.
    left = line.evaluate(SAYS)
    assert left.startswith('1 oven and wash-up job, at 13:') and left != '1 oven and wash-up job, at 13:20 ›'
    for wait in (0, 7_000):
        page.clock.run_for(wait)
        assert page.evaluate(NEXTCOL) == before, f'{wait} ms on'
    page.clock.run_for(1_500)
    page.evaluate(END_SLIDES)
    assert page.locator('#modal').is_visible() and rows.count() == 2, 'let go, the sheet still has what it opened with'
    page.locator('.modal [data-act=close]').click()
    assert page.locator('#modal').is_hidden() and line.evaluate(SAYS) == left


def test_the_line_with_nothing_left_to_count_keeps_its_place_and_shows_nothing(state):
    page = state('queue', TALL)
    line = page.locator('.ckmore')
    tall = line.bounding_box()['height']
    line.click()
    for stop in page.locator('#modalBox .srow .stop[data-to=done]').all():
        stop.click()
    page.locator('.modal [data-act=close]').click()
    gap = page.locator('.ckgap.ckmore')
    assert gap.count() == 1 and gap.bounding_box()['height'] == tall
    assert gap.evaluate('(e) => getComputedStyle(e).visibility') == 'hidden', 'an empty outline is no gap'
    page.clock.run_for(8_500)
    page.evaluate(END_SLIDES)
    assert page.locator('.ckgap').count() == 0


def test_the_line_counts_the_kitchen_jobs_due_by_the_last_card_that_shows(state):
    """On a shorter screen the queue gives way from its last card, and the line counts up to the one that's left."""
    page = state('queue', TALL)
    upto = lambda: page.evaluate("() => { const cards = [...document.querySelectorAll('.ckcard, .ckq')].filter((e) => !e.hidden), line = document.querySelector('.ckmore'); return [cards.length, +cards.at(-1).dataset.at, +line.dataset.upto, line.hidden]; }")
    assert upto() == [5, 815, 815, False]
    page.set_viewport_size({'width': 1366, 'height': TALL[1] - 300})
    page.wait_for_function("document.querySelectorAll('.ckq[hidden]').length > 0")
    cards, last, counted, hidden = upto()
    assert 1 <= cards < 5 and counted == last and not hidden and page.evaluate("document.body.classList.contains('two')")
    assert page.locator('.ckanybtn').is_visible() and page.locator('.ckcard').is_visible()


# What the open panel covers and what it leaves, where it is, and how it's drawn.
PANEL = """() => { const box = (sel) => { const e = document.querySelector(sel); return e && e.checkVisibility() ? e.getBoundingClientRect() : null; };
    const colour = (name) => { const i = document.body.appendChild(document.createElement('i')); i.style.color = `var(${name})`; const c = getComputedStyle(i).color; i.remove(); return c; };
    const p = box('.ckany'), col = document.querySelector('#nowCol').getBoundingClientRect(), s = getComputedStyle(document.querySelector('.ckany'));
    return { left: Math.round(p.left), right: Math.round(p.right), bottom: Math.round(p.bottom), column: [Math.round(col.left), Math.round(col.right), Math.round(col.bottom)],
        under: p.top >= box('.ckcontrols').bottom, line: [s.borderTopWidth, s.borderTopColor] + '', ink: ['3px', colour('--ink')] + '', bg: s.backgroundColor, page: colour('--bg'),
        covered: ['.ckslot', '.cknext', '.ckanybtn', '.ckmore'].filter((x) => box(x)), left_out: ['.cklogo', '.cc', '.ckpages', '[data-act=cookkey]', '.ckany .ckserve'].filter((x) => !box(x)),
        serve: Math.round(box('.ckany .ckserve').bottom) }; }"""


@pytest.mark.parametrize('size', [(1366, 1024), (390, 844)])
def test_the_any_time_panel_opens_over_the_lower_part_of_the_column_and_stays_until_it_is_closed(state, size):
    page = state('queue', size)
    two, day = size[0] >= 1100, page.locator('.ckday').bounding_box()
    button = page.locator('.ckanybtn')
    assert button.get_attribute('aria-expanded') == 'false'
    button.click()
    # On a phone the button is a scroll down the page, under the "In the oven" cards: the panel is measured from the top.
    page.evaluate('scrollTo(0, 0)')
    was = page.evaluate(PANEL)
    assert was['covered'] == [] and was['left_out'] == [] and was['under'], 'over the slot, Next and the button: the face, the clock, the pages and Key stay'
    assert was['line'] == was['ink'] and was['bg'] == was['page'], 'the page background, and a 3px ink line across its top'
    assert was['left'] == was['column'][0] and was['right'] <= was['column'][1] and was['serve'] <= was['bottom']
    if two:
        assert page.locator('.ckday').bounding_box() == day and was['right'] <= day['x'], 'it never covers the chart'
        assert was['bottom'] == was['column'][2] == size[1]
    head = page.locator('.ckanyhead')
    close = head.locator('button')
    assert head.locator('h2').inner_text() == 'CAN BE DONE ANY TIME' and close.inner_text() == 'Close' and round(close.bounding_box()['height']) == 48
    assert close.get_attribute('aria-expanded') == 'true' and page.evaluate("document.activeElement.closest('.ckanyhead') !== null"), 'Close has the focus'
    assert 'Jobs with no fixed time, and steps that can start early.' in page.locator('.ckany').inner_text()
    cards = page.locator('.anycard')
    assert [c.locator('h3').inner_text() for c in cards.all()] == ['Empty the dishwasher', 'Sharpen the carving knife']
    assert [c.locator('.d').inner_text() for c in cards.all()] == ['10 mins · any time', '5 mins · any time']
    title = page.evaluate(LOOK, '.anycard h3 button')
    assert (title['size'], title['weight']) == (20, 700) and cards.locator('.stops.worded').count() == 2
    # A tap on a stop works as anywhere: the card holds for the eight seconds, its "when" line and Undo are in the last line.
    before = page.evaluate(NEXTCOL)
    cards.nth(1).locator('.stop[data-to=done]').click()
    assert page.locator('#modal').is_hidden() and at(cards.nth(1).locator('.stops')) == ('done', False)
    assert 'Sharpen the carving knife Finished 13:20. Did it finish earlier?' in page.evaluate(LAST) and page.locator(UNDO).count() == 1
    for wait in (0, 7_000):
        page.clock.run_for(wait)
        assert page.evaluate(NEXTCOL) == before, f'{wait} ms on'
    page.clock.run_for(1_500)
    page.evaluate(END_SLIDES)
    assert cards.count() == 1 and page.locator('.ckany').is_visible(), 'the finished job goes, and the panel stays open'
    # Close shuts it, and the button that opened it has the focus and counts what's left.
    close.click()
    assert page.locator('.ckany').count() == 0 and button.evaluate(SAYS) == 'Any time: 1 job ›'
    assert page.evaluate("document.activeElement.classList.contains('ckanybtn')")
    # Escape shuts the panel before it leaves cook mode.
    button.click()
    page.keyboard.press('Escape')
    assert page.locator('.ckany').count() == 0 and page.evaluate("document.body.classList.contains('cook')")
    # A page chosen shuts it too.
    button.click()
    page.locator('.ckpages a[href="#food"]').click()
    page.locator('#v-food:not([hidden])').wait_for()
    page.locator('nav.tabs a[href="#cook"]').click()
    page.wait_for_function("document.body.classList.contains('cook')")
    assert page.locator('.ckany').count() == 0 and button.is_visible()


def test_a_long_any_time_list_scrolls_inside_the_panel_and_the_serving_block_keeps_the_foot(state, example_doc, browser, base):
    doc = copy.deepcopy(example_doc)
    doc['currentPlanId'] = 'calm'
    shots.COOK['queue'][1]['setup'](doc, 'calm')
    plan = next(p for p in doc['plans'] if p['id'] == 'calm')
    plan['jobs'] += [{'id': f'tmore{n}', 'name': f'Polish glass {n}', 'note': '', 'doneBy': None, 'mins': 5} for n in range(8)]
    a = App(browser, base, json.dumps(doc), at=ON_THE_DAY, size=(1366, 1024))
    try:
        page = a.open('#cook', WAKE)
        page.evaluate('document.fonts.ready')
        assert page.locator('.ckanybtn').evaluate(SAYS) == 'Any time: 10 jobs ›'
        page.locator('.ckanybtn').click()
        fits = page.evaluate("""() => { const list = document.querySelector('.ckanylist'), col = document.querySelector('#nowCol'), serve = document.querySelector('.ckany .ckserve').getBoundingClientRect();
            return { scrolls: list.scrollHeight > list.clientHeight + 1, column: col.scrollHeight <= col.clientHeight, serve: serve.bottom <= innerHeight && serve.top >= list.getBoundingClientRect().bottom, two: document.body.classList.contains('two') }; }""")
        assert fits == {'scrolls': True, 'column': True, 'serve': True, 'two': True}
        last = page.locator('.anycard').last
        last.scroll_into_view_if_needed()
        last.locator('.stop[data-to=done]').click()
        assert at(last.locator('.stops')) == ('done', False) and 'Polish glass 7' in page.evaluate(LAST)
        assert a.errors == []
    finally:
        a.context.close()


# ---------- Cook is a page ----------

@pytest.mark.parametrize('hash', ['#plan', '#food', '#kitchen', '#backup'])
def test_the_header_has_cook_first_on_every_page_and_it_opens_cook_mode(app, calm, hash):
    page = app(calm, at=ON_THE_DAY).open(hash, WAKE)
    tabs = page.locator('nav.tabs a')
    assert tabs.all_inner_texts() == ['Cook', 'Plan', 'Food', 'Kitchen', 'Save']
    assert tabs.first.get_attribute('aria-current') is None
    tabs.first.click()
    page.wait_for_function("document.body.classList.contains('cook')")
    assert page.locator('header').is_hidden() and page.locator('.ckpages a[aria-current=page]').inner_text() == 'Cook'
    if hash != '#backup':
        page.locator(f'.ckpages a[href="{hash}"]').click()
        page.locator(f'#v-{hash[1:]}:not([hidden])').wait_for()
        assert page.locator(f'nav.tabs a[href="{hash}"]').get_attribute('aria-current') == 'page' and not page.evaluate("document.body.classList.contains('cook')")


def test_cook_is_in_the_header_on_a_day_with_no_date_and_start_cooking_stays_on_plan(app, calm):
    doc = copy.deepcopy(calm)
    plan = next(p for p in doc['plans'] if p['id'] == doc['currentPlanId'])
    plan['date'] = None
    page = app(doc, at=ON_THE_DAY).open('#plan', WAKE)
    assert page.locator('.startcook').is_visible()
    page.locator('nav.tabs a[href="#cook"]').click()
    page.wait_for_function("document.body.classList.contains('cook')")
    assert 'This plan has no date yet.' in page.locator('.notday').inner_text()


def test_leaving_by_a_page_and_coming_back_by_cook_keeps_what_was_ticked_and_the_rehearsal(state):
    page = state('rehearsal')
    row = page.locator('.ckrow').first
    id = row.get_attribute('data-id')
    row.locator('.stop[data-to=done]').click()
    shown = page.locator('#v-cook .cc').inner_text()
    for hash in ('#plan', '#food', '#kitchen'):
        page.locator(f'.ckpages a[href="{hash}"]').click()
        page.locator(f'#v-{hash[1:]}:not([hidden])').wait_for()
        assert page.locator('header').is_visible()
        page.locator('nav.tabs a[href="#cook"]').click()
        page.wait_for_function("document.body.classList.contains('cook')")
        assert page.locator('#nowCol .rehearsal').is_visible() and page.locator('#v-cook .cc').inner_text() == shown
        assert page.locator(f'.ckrow[data-id="{id}"]').count() == 0, 'the finished job is folded, as it would be after the hold'
    page.locator('.ckfold').click()
    assert at(page.locator(f'.ckrow[data-id="{id}"] .stops')) == ('done', False)
