"""Cook mode, drawn: what fits, what's covered, what moves and when. Its states are the ones tools/shots.py pictures."""
import copy
import json
import sys

import pytest

from .conftest import ANOTHER_DAY, ON_THE_DAY, ROOT, App

sys.path.insert(0, str(ROOT / 'tools'))
import shots  # noqa: E402

SIZES = [(1366, 1024), (1024, 1366), (390, 844)]
# A screen that can be kept awake, and how often it was asked to be.
WAKE = """globalThis.asked = 0; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
    globalThis.asked++; globalThis.lock = Object.assign(new EventTarget(), { release: async () => {} }); return lock; } } });"""
NO_WAKE = "Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { throw new Error('low battery'); } } });"
UNDO = '#cookLast [data-act=undo]'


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
    let ticks = 0, rows = 0;
    for (const e of document.querySelectorAll('#v-cook button.tick')) {
        if (!e.checkVisibility()) continue;
        ticks++;
        e.scrollIntoView({ block: 'center' });
        // A round thing: the points are those of the square inside it.
        const b = e.getBoundingClientRect();
        if (!inset(b, b.width * .16).every(([x, y]) => owner(x, y, '.tick') === e)) out.push('tick ' + named(e));
    }
    for (const e of document.querySelectorAll('.ckrow')) {
        rows++;
        e.scrollIntoView({ block: 'center' });
        if (!inset(e.getBoundingClientRect(), 3).every(([x, y]) => owner(x, y, '.ckrow') === e)) out.push('row ' + named(e));
    }
    const box = (e) => e.getBoundingClientRect(), apart = (els, what) => els.forEach((e, i) => { if (i && box(e).top < box(els[i - 1]).bottom - .5) out.push(`${what} ${named(e)}`); });
    apart([...document.querySelectorAll('.ckrow')], 'row on row');
    apart([...document.querySelectorAll('#nowCol > *')].filter((e) => e.checkVisibility()), 'block on block');
    const head = box(document.querySelector('#cookHead'));
    for (const f of document.querySelectorAll('#cookHead .flag')) if (box(f).bottom > head.bottom + .5) out.push('flag ' + named(f));
    if (document.documentElement.scrollWidth > innerWidth) out.push('wider than the screen');
    return [ticks, rows, out];
}"""


# States at the end of the day, with a row or two left: the others must have a screenful.
NEARLY_OVER = {'microwave-next'}


@pytest.mark.parametrize('size', SIZES)
@pytest.mark.parametrize('name', list(shots.COOK))
def test_nothing_covers_a_tick_or_a_row(state, name, size):
    page = state(name, size)
    assert page.evaluate("document.body.classList.contains('two')") == (size[0] >= 1100)
    ticks, rows, covered = page.evaluate(COVERED)
    assert ticks > rows > (0 if name in NEARLY_OVER else 8) and covered == []


@pytest.mark.parametrize('name', ['placido', 'broken-late-unconfirmed'])
def test_nothing_covers_a_tick_while_undo_shows(state, name):
    for size in SIZES:
        page = state(name, size, act=False)
        page.locator('.ckrow .t-notStarted').nth(2).click()
        assert page.locator(UNDO).is_visible()
        assert page.evaluate(COVERED)[2] == []
        assert round(page.locator('#cookLast').bounding_box()['height']) == 68


MIXES = """async ([text, long]) => {
    const { compute, applyPicks } = await import('./js/model/compute.js'), { columnHTML, fitColumn } = await import('./js/views/cook.js');
    const { proposeFix } = await import('./js/model/fix.js'), { confirmAll, untick } = await import('./js/model/progress.js');
    const col = document.querySelector('#nowCol'), out = [];
    const LATE = [['Roast potatoes', 'Parboil'], ['Lay the table'], ['Pigs in blankets', 'Wrap in bacon'], ['Bread sauce', 'Leave to infuse']];
    for (const broken of [false, true, 'placido']) for (const late of [0, 1, 2, 3]) for (const ticked of [false, true]) for (const awake of [true, false]) for (const tag of [false, true]) {
        if (broken && !late) continue;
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
        if (long) for (const e of col.querySelectorAll('.ckband .a, .ckcard h3, .reason .cut')) e.textContent = long;
        const over = fitColumn(col), name = JSON.stringify({ broken, late, ticked, awake, tag }), slot = [...(col.querySelector('.ckslot')?.children || [])].map((e) => e.classList[0]);
        const cards = [...col.querySelectorAll('.ckcard')].filter((e) => !e.hidden), end = col.lastElementChild.getBoundingClientRect().bottom;
        const cut = [...col.querySelectorAll('.problem, .why span:last-child, .time, .keep, .bubble p')].filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent);
        out.push({ name, over, slot, cards: cards.length, past: end > innerHeight - 24 + .5 || col.scrollHeight > col.clientHeight, cut, trims: col.className.replace('nowcol', '').trim() });
    }
    return out;
}"""


@pytest.mark.parametrize('height', [1024, 992])
@pytest.mark.parametrize('long', ['', 'Honey-roast carrots and parsnips with thyme, garlic and orange: turn over and baste well with the fat'])
def test_the_column_fits_the_screen_with_any_mix_in_it(state, example_doc, height, long):
    """992 is a 13-inch iPad with its status bar."""
    page = state('calm', (1366, height))
    mixes = page.evaluate(MIXES, [json.dumps(example_doc), long])
    kinds = {k for m in mixes for k in m['slot']}
    assert len(mixes) > 60 and kinds == {'fixbox', 'says', 'latecard', 'ckband', 'band'}
    assert [m for m in mixes if m['over'] or m['past'] or not 1 <= m['cards'] <= 3 or m['cut']] == []
    trims = {m['trims'] for m in mixes}
    assert trims <= {'', 'trim-reason', 'trim-reason trim-title', 'trim-reason trim-title trim-late'}, 'words give way in this order'
    assert (len(trims) > 1) == bool(long)


@pytest.mark.parametrize('size, two', [((1366, 800), True), ((1366, 799), False), ((1100, 1000), True), ((1099, 1000), False), ((1194, 834), True), ((1194, 715), False)])
def test_a_screen_too_short_or_narrow_has_one_column(state, size, two):
    """1194 by 834 is an 11-inch iPad as an app, and by 715 about what a Chrome tab on it has."""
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
    const col = document.querySelector('#nowCol'), box = (e) => e.getBoundingClientRect();
    const foot = Math.min(box(col).bottom - parseFloat(getComputedStyle(col).paddingBottom), innerHeight) + .5;
    const shown = [...col.children].filter((e) => e.checkVisibility());
    return { two: document.body.classList.contains('two'), cut: shown.filter((e) => box(e).bottom > foot).map((e) => e.className),
        serve: !!col.querySelector('.ckserve')?.checkVisibility(), notday: !!col.querySelector('.notday'),
        slot: [...(col.querySelector('.ckslot')?.children || [])].map((e) => e.classList[0]), cards: [...col.querySelectorAll('.ckcard')].filter((e) => !e.hidden).length,
        scrolls: col.scrollHeight > col.clientHeight };
}"""


@pytest.mark.parametrize('height', [1024, 887, 800])
@pytest.mark.parametrize('name', [None, 'not-today'])
def test_start_cooking_opens_a_column_that_fits_with_the_not_today_banner_in_it(state, name, height):
    """887 is a Chrome tab on a 13-inch iPad. The column has its height only once there are two, so it's measured then."""
    page = state(name, (1366, height), tap=True)
    was = page.evaluate(OPENED)
    assert was['two'] and was['notday'] and was['serve'] and was['cards'] >= 1
    assert was['cut'] == [] and not was['scrolls'], 'the serving block is whole, and inside the column'
    page.evaluate("dispatchEvent(new Event('resize'))")
    assert page.evaluate(OPENED) == was, 'a redraw has nothing to put right'


def test_start_cooking_on_a_screen_under_800_tall_opens_one_column(state):
    page = state(None, (1366, 799), tap=True)
    was = page.evaluate(OPENED)
    assert not was['two'] and was['notday'] and was['serve']
    assert page.evaluate('document.documentElement.scrollHeight > innerHeight'), 'and the page scrolls'


# What the status slot holds when the column is opened by the button. Two columns wherever what must stay can fit, as
# all of these do at 887 tall. Where it can't, at 800 with something broken, late and not confirmed at once, one column
# is the right answer, and not a column that's cut off.
@pytest.mark.parametrize('name, height, slot, two', [
    ('one-late', 887, ['latecard'], True),
    ('two-late', 887, ['ckband', 'ckband'], True),
    ('broken-late-unconfirmed', 887, ['fixbox', 'ckband', 'band'], True),
    ('at-stake', 887, ['band'], True),
    ('broken-late-unconfirmed', 800, ['fixbox', 'ckband', 'band'], False),
])
def test_start_cooking_with_the_slot_full(state, name, height, slot, two):
    page = state(name, (1366, height), tap=True)
    was = page.evaluate(OPENED)
    assert was['slot'] == slot and was['two'] is two and was['serve'] and was['cards'] >= 1
    if two: assert was['cut'] == [] and not was['scrolls']
    page.evaluate("dispatchEvent(new Event('resize'))")
    assert page.evaluate(OPENED) == was


def test_cook_mode_uses_its_six_sizes_and_no_others(state):
    page = state('broken-late-unconfirmed')
    sizes = """() => [...new Set([...document.querySelectorAll('#v-cook *, .modal:not([hidden]) *')].filter((e) => e.checkVisibility() && !e.closest('.ckwm, .badge, .tick') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize)))]"""
    six = {60, 34, 30, 24, 21, 16}
    seen = set(page.evaluate(sizes))
    for act in ('cookkey', 'clashes'):
        page.locator(f'[data-act={act}]').click()
        seen |= set(page.evaluate(sizes))
        page.locator('.modal [data-act=close]').click()
    page.locator('.ckrow.k-oven .ckmain').first.click()
    seen |= set(page.evaluate(sizes))
    seen |= set(state('one-late').evaluate(sizes))
    assert seen == six


# ---------- ticks, and what they move ----------

# Where each row is in the list, wherever that is scrolled to.
TOPS = "() => Object.fromEntries([...document.querySelectorAll('.ckrow')].map((e) => [e.dataset.id, Math.round(e.getBoundingClientRect().top - document.querySelector('.cklist').getBoundingClientRect().top)]))"
DUES = "() => [...document.querySelectorAll('.ckrow')].map((e) => +e.dataset.due)"
SLIDING = "() => [...document.querySelectorAll('.ckrow')].filter((e) => e.getAnimations().some((a) => !(a instanceof CSSTransition || a instanceof CSSAnimation))).length"


@pytest.mark.parametrize('name', ['calm', 'at-stake', 'two-late', 'rehearsal'])
def test_no_row_moves_for_the_eight_seconds_a_tick_can_be_undone(state, name):
    page = state(name)
    for n in range(page.locator('.ckrow').count()):
        before = page.evaluate(TOPS)
        id = list(before)[n]
        tick = page.locator(f'.ckrow[data-id="{id}"] .tick')
        if 'imp' in tick.get_attribute('class'):
            tick.click()
            page.locator('.modal .answers .btn.primary').click()
        elif 't-done' in tick.get_attribute('class'):
            continue
        else:
            tick.click()
        now = page.evaluate(TOPS)
        assert {k: now.get(k) for k in before} == before, f'at once, after ticking {id}'
        page.clock.run_for(7_000)
        assert page.evaluate(TOPS) == now, f'just before Undo goes, after ticking {id}'
        page.locator(UNDO).click()
        assert page.evaluate(TOPS) == before, f'after undoing {id}'
        assert page.evaluate(DUES) == sorted(page.evaluate(DUES))


@pytest.mark.parametrize('still', [False, True])
def test_then_the_row_slides_into_the_fold(state, still):
    page = state('calm')
    page.emulate_media(reduced_motion='reduce' if still else 'no-preference')
    first = page.locator('.ckrow').first
    id, folded = first.get_attribute('data-id'), page.locator('.ckfold').inner_text()
    first.locator('.tick').click()
    assert 't-done' in first.locator('.tick').get_attribute('class')
    page.clock.run_for(7_000)
    assert page.locator(f'.ckrow[data-id="{id}"]').count() == 1
    assert page.locator('.ckfold').inner_text() == folded
    page.clock.run_for(1_000)
    assert page.locator(f'.ckrow[data-id="{id}"]').count() == 0
    assert (page.evaluate(SLIDING) > 3) is not still
    assert page.locator('.ckfold').inner_text() != folded
    assert page.locator('.togo').is_visible()


def test_a_second_tick_keeps_the_first_in_its_place(state):
    page = state('calm')
    before = page.evaluate(TOPS)
    page.locator('.ckrow .tick').nth(0).click()
    page.clock.run_for(5_000)
    page.locator('.ckrow .tick').nth(1).click()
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
    assert page.evaluate(DUES) == sorted(page.evaluate(DUES))
    fold.click()
    assert page.locator('.ckrow').count() == shut and 'Show' in fold.inner_text()


def test_the_tick_and_the_time_are_one_target(state):
    page = state('calm')
    time = page.locator('.ckrow:has(.t-notStarted) > .time').first.bounding_box()
    page.mouse.click(time['x'] + time['width'] / 2, time['y'] + time['height'] / 2)
    assert page.locator(UNDO).count() == 1 and page.locator('#modal').is_hidden()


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

def test_the_fix_is_previewed_then_done_then_undone(state):
    page = state('placido')
    main = lambda: page.locator('.ckserve .time').inner_text()
    assert page.locator('.dbar.ghost').count() > 3 and 'was 14:30' in page.locator('#cookHead').inner_text()
    assert main() == '14:30', 'nothing is changed yet'
    do, no = page.locator('[data-act=fixdo]').bounding_box(), page.locator('[data-act=fixno]').bounding_box()
    assert do['width'] == no['width'] and do['height'] == no['height'] == 52 and round(no['x'] - do['x'] - do['width']) == 14
    page.locator('[data-act=fixno]').click()
    assert page.locator('.fixbox').count() == 1 and page.locator('.dbar.ghost').count() == 0
    before = page.locator('#cookRows').inner_html()
    page.locator('[data-act=fixme]').click()
    page.locator('[data-act=fixdo]').click()
    was = page.locator('.ckrow .d', has_text='Was ')
    assert main() == '14:40' and 'Placido’s fix is in. Main at 14:40' in page.locator('#cookLast').inner_text()
    moved = was.count()
    assert moved > 10 and page.locator('.dbar.ghost').count() == 0
    page.clock.run_for(60_000)
    assert was.count() == moved
    page.locator(UNDO).click()
    assert main() == '14:30' and was.count() == 0
    assert page.evaluate("() => [...document.querySelectorAll('.ckrow')].length") == before.count('<li class="ckrow')


# ---------- staying in cook mode ----------

def test_nothing_in_cook_mode_leaves_the_page_or_edits_the_plan(state):
    page = state('broken-late-unconfirmed')
    ways_out = "() => [...document.querySelectorAll('#v-cook a, .modal:not([hidden]) a')].map((a) => a.getAttribute('href'))"
    fields = "() => [...document.querySelectorAll('input, select, textarea, [contenteditable]')].filter((e) => e.checkVisibility() && e.name !== 'themeInKey').map((e) => e.outerHTML)"
    assert page.evaluate(ways_out) == ['#plan']
    assert page.locator('header, .site-footer, .undobar, [data-act=zoom], [data-act=order]').locator('visible=true').count() == 0
    sheets = ['[data-act=cookkey]', '[data-act=clashes]'] + [f'.ckrow.k-{k} .ckmain' for k in ('oven', 'hob', 'handsOn', 'rest', 'heat', 'job')] + ['.ckcould button']
    for opens in sheets:
        page.locator(opens).first.click()
        assert page.evaluate(ways_out) == ['#plan'] and page.evaluate(fields) == [], opens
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
    assert page.locator('#v-cook .tick:not([disabled]):not(i)').count() == 0
    page.locator('.notday .btn').click()
    assert page.locator('.notday').count() == 0 and page.locator('#nowCol .rehearsal').is_visible()
    assert page.locator('#v-cook .tick:not([disabled]):not(i)').count() > 8


def test_it_asks_to_keep_the_screen_awake_and_again_on_coming_back(state):
    page = state('calm')
    page.wait_for_function('asked === 1')
    page.evaluate("() => { lock.dispatchEvent(new Event('release')); document.dispatchEvent(new Event('visibilitychange')); }")
    page.wait_for_function('asked === 2')
    assert page.locator('.asleep').count() == 0
    page.locator('#nowCol a').click()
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
    source = (ROOT / 'js/model/compute.js').read_text()
    name = 'export function compute(doc, plan, clock, { budget = BUDGET } = {}) {'
    assert name in source
    a.context.route('**/js/model/compute.js', lambda r: r.fulfill(
        body=source.replace(name, name + ' globalThis.worked = (globalThis.worked || 0) + 1;'), content_type='text/javascript'))
    page = a.open('#cook', WAKE)
    for what in ('.ckrow .t-notStarted', '.ckcard [data-to=notStarted]', '[data-act=confirmall]', UNDO, '.ckfold'):
        page.evaluate('globalThis.worked = 0')
        page.locator(what).first.click()
        assert page.evaluate('globalThis.worked') == 1, what


# ---- the review of step 4: cards that hold, a sheet that changes nothing, a Key with everything in reach ----

CARDS = "() => [...document.querySelectorAll('.ckcard')].filter((e) => e.checkVisibility()).map((e) => [e.dataset.id, Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().height)])"
CARDS_SLIDING = "() => [...document.querySelectorAll('.ckcard')].filter((e) => e.getAnimations().some((a) => !(a instanceof CSSTransition || a instanceof CSSAnimation))).length"


@pytest.mark.parametrize('name, still', [('calm', False), ('calm', True), ('rehearsal', False), ('at-stake', False)])
def test_a_ticked_card_stays_with_its_new_tick_for_eight_seconds_then_the_rest_move_up(state, name, still):
    page = state(name)
    page.emulate_media(reduced_motion='reduce' if still else 'no-preference')
    before = page.evaluate(CARDS)
    assert len(before) >= 2
    first = page.locator('.ckcard').first
    was = first.locator('.tick').get_attribute('class')
    first.locator('.tick').click()
    if page.locator('.modal .answers .btn.primary').count():
        page.locator('.modal .answers .btn.primary').click()
    assert page.evaluate(CARDS) == before, 'at once'
    assert first.locator('.tick').get_attribute('class') != was, 'expected its new tick'
    assert first.locator('[data-act=untick]').count() == 0, 'it asks nothing more'
    page.clock.run_for(7_000)
    assert page.evaluate(CARDS) == before, 'while Undo shows'
    page.clock.run_for(1_500)
    assert (page.evaluate(CARDS_SLIDING) > 0) is not still
    page.evaluate("for (const e of document.querySelectorAll('.ckcard, .ckrow')) for (const a of e.getAnimations()) if (!(a instanceof CSSAnimation)) a.finish()")
    after = page.evaluate(CARDS)
    assert before[0][0] not in [c[0] for c in after]
    assert after[0][1] == before[0][1], 'a card is where the ticked one was'
    # Confirming the step at stake can put another at stake, which then comes first.
    assert before[1][0] in [c[0] for c in after[:1 if name != 'at-stake' else 2]]


def test_a_tick_on_a_row_holds_the_cards_too_and_undo_puts_them_back(state):
    page = state('calm')
    before = page.evaluate(CARDS)
    tick = page.locator('.ckcard').first.locator('.tick')
    id, was = tick.get_attribute('data-id'), tick.get_attribute('class')
    page.locator(f'.ckrow[data-id="{id}"] .tick').click()
    assert page.evaluate(CARDS) == before
    assert tick.get_attribute('class') != was
    page.locator(UNDO).click()
    assert page.evaluate(CARDS) == before
    assert tick.get_attribute('class') == was


def test_the_step_sheet_changes_nothing_in_cook_mode_and_asks_what_its_tick_asks(state):
    page = state('at-stake')
    page.locator('.ckrow.k-oven.s-unconfirmed .ckmain').first.click()
    sheet = page.locator('#modalBox')
    assert sheet.locator('h3').inner_text() == 'Turkey: roast'
    assert 'Double oven, lower shelf' in sheet.inner_text() and 'Ready at' in sheet.inner_text()
    assert sheet.locator('[data-act=pin], [data-act=nudge], a').count() == 0
    assert [b.inner_text() for b in sheet.locator('.answers button').all()] == ['Yes, it’s started', 'Not started', 'It’s finished']
    sheet.locator('.answers .btn.primary').click()
    assert page.locator('#modal').is_hidden()
    assert 'imp' not in page.locator('.ckrow.k-oven .tick').first.get_attribute('class')
    page.locator('.ckrow.k-oven .ckmain').first.click()
    assert sheet.locator('button').count() == 1, 'confirmed: only Close'
    page.locator('#nowCol a').click()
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
    assert page.evaluate("""() => [...document.querySelectorAll('#modalBox .keygroups li')].filter((li) => { const [a, b] = [...li.children].map((e) => e.getBoundingClientRect()), f = li.querySelector('.flag')?.getBoundingClientRect();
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
END_SLIDES = "for (const e of document.querySelectorAll('#nowCol *, .ckrow')) for (const a of e.getAnimations()) if (!(a instanceof CSSAnimation)) a.finish()"
MIDDLE = "(e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }"


@pytest.mark.parametrize('name, still', [('one-late', False), ('one-late', True), ('two-late', False), ('broken-late-unconfirmed', False), ('rehearsal', False)])
def test_a_ticked_late_job_stays_where_it_is_for_eight_seconds_then_what_is_under_it_moves_up(state, name, still):
    page = state(name)
    page.emulate_media(reduced_motion='reduce' if still else 'no-preference')
    before = page.evaluate(COLUMN)
    tick = page.locator('.ckslot .lateband .tick').first
    id, was, spot = tick.get_attribute('data-id'), tick.get_attribute('class'), tick.evaluate(MIDDLE)
    tick.click()
    for wait in (0, 7_000):
        page.clock.run_for(wait)
        assert page.evaluate(COLUMN) == before, f'{wait} ms on'
        assert page.evaluate("([x, y]) => document.elementFromPoint(x, y).closest('.tick')?.dataset.id", spot) == id, 'the same tick is under the finger'
    assert tick.get_attribute('class') != was, 'expected its new tick'
    assert page.locator(f'.ckrow[data-id="{id}"] .tick').get_attribute('class').split()[1] == tick.get_attribute('class').split()[1], 'the row and the slot agree'
    page.clock.run_for(1_500)
    assert (page.evaluate(COLUMN_SLIDING) > 0) is not still
    page.evaluate(END_SLIDES)
    after = page.evaluate(COLUMN)
    assert f'late {id}' not in [b[0] for b in after], 'then it leaves'
    cards = lambda col: [b for b in col if b[1] == 'ckcard']
    if name == 'two-late':
        assert [b[1] for b in after if b[0].startswith('late ')] == ['latecard'], 'the one still late has the card now'
    else:
        assert cards(after)[0][2] < cards(before)[0][2], 'and the cards move up'
    assert page.evaluate("document.body.classList.contains('two')")


def test_undo_puts_a_held_late_job_back_as_it_was(state):
    page = state('one-late')
    before = page.evaluate(COLUMN)
    tick = page.locator('.ckslot .lateband .tick').first
    was = tick.get_attribute('class')
    tick.click()
    page.locator(UNDO).click()
    assert page.evaluate(COLUMN) == before and tick.get_attribute('class') == was
    page.clock.run_for(9_000)
    assert page.evaluate(COLUMN) == before


def test_a_tick_on_a_row_holds_the_slot_too(state):
    page = state('two-late')
    before = page.evaluate(COLUMN)
    id = page.locator('.ckslot .lateband .tick').nth(1).get_attribute('data-id')
    page.locator(f'.ckrow[data-id="{id}"] .tick').click()
    assert page.evaluate(COLUMN) == before
    assert 't-notStarted' not in page.locator('.ckslot .lateband .tick').nth(1).get_attribute('class')
    page.clock.run_for(8_500)
    page.evaluate(END_SLIDES)
    assert [b[1] for b in page.evaluate(COLUMN)][0] == 'latecard', 'let go, the one still late has the card'


def test_a_held_slot_that_no_longer_fits_is_let_go_and_the_two_columns_stay(state):
    page = state('one-late')
    page.locator('.ckslot .lateband .tick').first.click()
    assert page.locator('.ckslot .latecard').count() == 1
    redraw = "dispatchEvent(new Event('resize'))"
    page.evaluate(redraw)
    assert page.locator('.ckslot .latecard').count() == 1, 'a redraw alone leaves it held'
    page.add_style_tag(content='.ckslot .latecard { min-height: 900px; }')
    page.evaluate(redraw)
    assert page.locator('.ckslot .latecard').count() == 0
    assert page.evaluate("document.body.classList.contains('two')")
    assert page.locator(UNDO).count() == 1, 'its Undo is still offered'
