"""A finish time on a roast, in cook mode: the "In the oven" cards, the row's link and the line at the foot, and
Placido's question once the roast will be ready well before the plan. Its states are staged as tools/shots.py
stages its own: the Christmas example's calm day, ticked as planned until a time."""
import copy
import json
import sys

import pytest

from .conftest import App, ON_THE_DAY, ROOT, plan_of

sys.path.insert(0, str(ROOT / 'tools'))
import shots  # noqa: E402

WAKE = "Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => Object.assign(new EventTarget(), { release: async () => {} }) } });"
AT_10_45, AT_11, AT_12_40, AT_12_52 = (ON_THE_DAY.replace(hour=h, minute=m) for h, m in ((10, 45), (11, 0), (12, 40), (12, 52)))
# The turkey to be ready at 12:45, 40 minutes early, set at 10:45: the least early that has all three answers.
FORTY = dict(setup=shots.finish_time(765, until=645), at=AT_10_45)
MINUS, PLUS = '[data-act=finishstep][data-d="-1"]', '[data-act=finishstep][data-d="1"]'
BUBBLE = '.ckslot [data-id=early]'
# Each "In the oven" card that shows: its title, its time, its line, and whether "−" is off.
CARDS = """() => [...document.querySelectorAll('.ckoven')].filter((e) => e.checkVisibility()).map((e) => [e.querySelector('h3').innerText, e.querySelector('.fintime').innerText,
    e.querySelector('.finset + .d').innerText, e.querySelector('[data-d="-1"]').getAttribute('aria-disabled') === 'true'])"""
SAYS = "(e) => e.innerText.replace(/\\s+/g, ' ').trim()"
LOOK = """(e) => { const s = getComputedStyle(e), b = e.getBoundingClientRect();
    return { size: parseFloat(s.fontSize), weight: +s.fontWeight, mono: /mono/i.test(s.fontFamily), height: Math.round(b.height), width: Math.round(b.width), left: Math.round(b.left), right: Math.round(b.right),
        border: s.borderTopWidth + ' ' + s.borderTopColor, bg: s.backgroundColor, colour: s.color, line: s.textDecorationLine + ' ' + s.textDecorationColor }; }"""
COLOUR = "(name) => { const i = document.body.appendChild(document.createElement('i')); i.style.color = `var(${name})`; const c = getComputedStyle(i).color; i.remove(); return c; }"
# Everything under the pages that shows, with where it is: nothing in it may move while a tap is held.
COLUMN = """() => [...document.querySelectorAll('#nowCol :is(.ckslot > *, .ckovens > h2, .ckoven, .cknext > h2, .ckcard, .ckq, .ckmore, .ckanybtn, .ckserve)')].filter((e) => e.checkVisibility()).map((e) => { const b = e.getBoundingClientRect();
    return [e.dataset.id || e.className.split(' ').pop(), Math.round(b.top), Math.round(b.height)]; })"""
END_SLIDES = "for (const e of document.querySelectorAll('#nowCol *, .ckrow, .ckgroup')) for (const a of e.getAnimations()) if (!(a instanceof CSSAnimation)) a.finish()"


@pytest.fixture(scope='module')
def example_doc(browser, base):
    return shots.example_doc(browser, base)


@pytest.fixture
def cook(browser, base, example_doc):
    """Cook mode on the calm day at a time, after a setup of tools/shots.py's kind."""
    made = []

    def make(setup, at=ON_THE_DAY, size=(1366, 1024), plan='calm'):
        doc = copy.deepcopy(example_doc)
        doc['currentPlanId'] = plan
        if setup: setup(doc, plan)
        a = App(browser, base, json.dumps(doc), at=at, size=size)
        made.append(a)
        page = a.open('#cook', WAKE)
        page.evaluate('document.fonts.ready')
        page.clock.run_for(50)
        a.page = page
        return a, page
    yield make
    for a in made:
        errors = a.errors
        a.context.close()
        assert errors == []


def turkey(doc):
    return next(s for i in plan_of(doc)['items'] if i['name'] == 'Turkey' for part in i['parts'] for s in part['steps'] if s['kind'] == 'oven')['id']


def saved_tick(a, page, store='progress'):
    doc = json.loads(a.saved(page))
    return plan_of(doc)[store].get(turkey(doc))


def test_in_the_oven_has_a_card_for_a_60_minute_step_under_way_and_none_for_one_of_59(cook):
    a, page = cook(shots.the_day())
    assert page.locator('.ckovens h2').inner_text() == 'IN THE OVEN'
    assert [c[:3] for c in page.evaluate(CARDS)] == [['Turkey: roast', '13:25', 'As planned'], ['Roast potatoes: roast in hot fat', '14:15', 'As planned']]
    # It is above Next, and headed as Next is.
    head, next_head = (page.locator(sel).evaluate(LOOK) for sel in ('.ckovens h2', '.cknext h2'))
    assert page.locator('.ckovens').bounding_box()['y'] < page.locator('.cknext').bounding_box()['y']
    assert (head['size'], head['colour']) == (next_head['size'], next_head['colour'])

    def a_minute_short(doc, plan):
        shots.the_day()(doc, plan)
        next(s for i in plan_of(doc)['items'] if i['name'] == 'Roast potatoes' for s in i['parts'][0]['steps'] if s['kind'] == 'oven')['mins'] = 59
    a, page = cook(a_minute_short)
    assert [c[0] for c in page.evaluate(CARDS)] == ['Turkey: roast']
    # With no long oven step going there is no block.
    a, page = cook(shots.the_day(until=600), at=ON_THE_DAY.replace(hour=10, minute=0))
    assert page.locator('.ckovens').count() == 0 and page.locator('.ckcard').count() == 1


def test_the_card_is_cream_with_an_ink_outline_its_time_at_34_between_two_52_buttons_and_nothing_on_it_is_pink(cook):
    a, page = cook(shots.the_day(until=shots.NOON_40), at=AT_12_40)
    card = page.locator('.ckoven').first
    look = lambda sel: card.locator(sel).first.evaluate(LOOK)
    ink, panel, pink = (page.evaluate(COLOUR, name) for name in ('--ink', '--panel', '--pink'))
    box = card.evaluate(LOOK)
    assert box['border'] == f'2px {ink}' and box['bg'] == panel
    title, label, time, line = look('h3'), look('h3 + .d'), look('.fintime .time'), look('.finset + .d')
    assert (title['size'], title['weight']) == (20, 700) and label['size'] == 14 and line['size'] == 14
    assert (time['size'], time['mono']) == (34, True)
    minus, plus = look(MINUS), look(PLUS)
    for b in (minus, plus):
        assert b['height'] == 52 and b['width'] >= 88 and b['size'] == 19 and b['border'] == f'2px {ink}'
    assert minus['right'] < time['left'] and time['right'] < plus['left'], 'the time is between the two buttons'
    assert [card.locator(sel).inner_text() for sel in (MINUS, PLUS)] == ['− 5 mins', '+ 5 mins'], 'the minus is U+2212'
    seen = card.evaluate("(e) => [e, ...e.querySelectorAll('*')].flatMap((x) => { const s = getComputedStyle(x); return [s.color, s.backgroundColor, s.borderTopColor, s.textDecorationColor]; })")
    assert pink not in seen and page.evaluate(COLOUR, '--pink-text') not in seen
    # Read aloud, each button says what it does in full.
    assert [card.locator(sel).get_attribute('aria-label') for sel in (MINUS, PLUS)] == ['Set the turkey’s finish time 5 minutes earlier', 'Set the turkey’s finish time 5 minutes later']


def test_taps_change_the_time_and_the_line_and_nothing_in_the_column_moves_for_eight_seconds(cook):
    a, page = cook(shots.the_day(until=shots.NOON_40), at=AT_12_40)
    card, row = page.locator('.ckoven').first, page.locator('.ckrow:has([data-act=finish])').first
    assert page.evaluate(CARDS) == [['Turkey: roast', '13:25', 'As planned', False]]
    assert row.locator('.d').evaluate(SAYS).startswith('Started 10:25 · ready at 13:25 · Double oven')
    before = page.evaluate(COLUMN)
    for n, (time, line) in enumerate([('13:20', 'Planned 13:25 · 5 mins early'), ('13:15', 'Planned 13:25 · 10 mins early')]):
        card.locator(MINUS).click()
        assert page.evaluate(CARDS) == [['Turkey: roast', time, line, False]]
        assert card.locator('[role=status]').inner_text() == f'{time}. {line}', 'what is read out after a change'
    assert row.locator('.d').evaluate(SAYS) == 'Started 10:25 · ready at about 13:15 · planned 13:25'
    assert saved_tick(a, page)['endsAt'] == 13 * 60 + 15
    # The bar ends at the finish time, over a ghost of the plan's bar that runs on to 13:25.
    ghost, bar = (row.locator(sel).bounding_box() for sel in ('.dbar.ghost', '.dbar:not(.ghost)'))
    track = row.locator('.dtrack').bounding_box()['width']
    assert abs(ghost['x'] + ghost['width'] - bar['x'] - bar['width'] - track * 10 / 140) <= 1.5
    assert float(row.locator('.dbar.ghost').evaluate('(e) => getComputedStyle(e).opacity')) < 0.5
    for wait in (0, 7_000):
        page.clock.run_for(wait)
        assert page.evaluate(COLUMN) == before, f'{wait} ms on'
    assert page.locator(BUBBLE).count() == 0, '10 minutes early is not enough to ask about'
    for time, line in [('13:20', 'Planned 13:25 · 5 mins early'), ('13:25', 'As planned'), ('13:30', 'Planned 13:25 · 5 mins late')]:
        card.locator(PLUS).click()
        assert page.evaluate(CARDS) == [['Turkey: roast', time, line, False]]
    assert row.locator('.dbar.ghost').count() == 0, 'a later time has no ghost'
    # Back on the plan's time there is no finish time to keep, and the row says "ready at" again.
    card.locator(MINUS).click()
    assert 'endsAt' not in saved_tick(a, page) and row.locator('.d').evaluate(SAYS).startswith('Started 10:25 · ready at 13:25 · ')
    # It never goes earlier than now: at 12:40 the tap that would is off, and does nothing.
    for _ in range(9): card.locator(MINUS).click()
    assert page.evaluate(CARDS) == [['Turkey: roast', '12:40', 'Planned 13:25 · 45 mins early', True]]
    card.locator(MINUS).click(force=True)
    assert page.evaluate(CARDS)[0][1] == '12:40' and saved_tick(a, page)['endsAt'] == 12 * 60 + 40
    # A reload keeps it.
    page.reload()
    page.wait_for_selector('.ckrow [data-act=finish]')
    assert page.locator('.ckrow:has([data-act=finish])').first.locator('.d').evaluate(SAYS) == 'Started 10:25 · ready at about 12:40 · planned 13:25'


def test_a_step_only_assumed_to_be_going_is_confirmed_by_setting_its_time(cook):
    a, page = cook(shots.ticked_until(0), at=AT_12_40)
    row = page.locator('.ckrow:has([data-act=finish])').first
    assert saved_tick(a, page) is None and row.locator('.mark.m-started.on.imp').count() == 1
    page.locator('.ckoven').first.locator(MINUS).click()
    tick = saved_tick(a, page)
    assert (tick['state'], tick['startedAt'], tick['endsAt']) == ('started', 10 * 60 + 25, 13 * 60 + 20) and not tick.get('assumed')
    assert row.locator('.mark.m-started.on.imp').count() == 0


def test_the_rows_ready_time_opens_the_control_at_the_foot_which_closes_on_close_or_eight_seconds_after_the_last_tap(cook):
    a, page = cook(shots.the_day(until=shots.NOON_40), at=AT_12_40)
    row, last = page.locator('.ckrow:has([data-act=finish])').first, page.locator('#cookLast')
    link, started = row.locator('[data-act=finish]'), row.locator('[data-act=when]')
    assert link.inner_text() == '13:25' and link.get_attribute('aria-label') == 'Ready at 13:25. Set finish time'
    # It is styled as the "Started" link is.
    assert link.evaluate(LOOK)['line'] == started.evaluate(LOOK)['line'] and link.evaluate(LOOK)['weight'] == started.evaluate(LOOK)['weight'] == 700
    link.click()
    assert last.evaluate(SAYS) == 'Turkey: set finish time to − 5 mins 13:25 + 5 mins As planned Close'
    assert 's-when' in row.get_attribute('class'), 'the row it is about is marked'
    time = last.locator('.fintime .time').evaluate(LOOK)
    assert (time['size'], time['mono']) == (26, True)
    assert {last.locator(sel).evaluate(LOOK)['height'] for sel in (MINUS, PLUS)} == {52}
    close, plus = last.locator('[data-act=finishclose]').bounding_box(), last.locator(PLUS).bounding_box()
    assert close['x'] > plus['x'] + plus['width'] and round(last.bounding_box()['height']) == 68, 'on one line, the height the last line always is'
    # Its taps are the card's taps: both show the new time, and the line here is the short one.
    for said in ('5 mins early', '10 mins early'):
        last.locator(MINUS).click()
        assert last.evaluate(SAYS).endswith(f'{said} Close')
    assert page.evaluate(CARDS)[0][1:3] == ['13:15', 'Planned 13:25 · 10 mins early']
    last.locator(PLUS).click(); last.locator(PLUS).click(); last.locator(PLUS).click()
    assert last.evaluate(SAYS) == 'Turkey: set finish time to − 5 mins 13:30 + 5 mins 5 mins late Close'
    # Eight seconds after the last tap on it, it goes.
    page.clock.run_for(7_000)
    assert last.locator(MINUS).count() == 1
    page.clock.run_for(1_500)
    assert last.locator(MINUS).count() == 0 and 'to go' in last.inner_text() and 's-when' not in row.get_attribute('class')
    # A tap on the card doesn't keep it open, and Close shuts it at once.
    row.locator('[data-act=finish]').click()
    page.clock.run_for(5_000)
    page.locator('.ckoven').first.locator(MINUS).click()
    page.clock.run_for(3_500)
    assert last.locator(MINUS).count() == 0
    row.locator('[data-act=finish]').click()
    last.locator('[data-act=finishclose]').click()
    assert last.locator(MINUS).count() == 0 and 'to go' in last.inner_text()


def test_a_steps_sheet_has_the_same_line_and_its_link_opens_the_control_on_plan_too(cook):
    a, page = cook(shots.finish_time(785, until=shots.NOON_40), at=AT_12_40)
    page.locator(BUBBLE).locator('[data-which=rest]').click()
    row = page.locator('.ckrow:has([data-act=finish])').first
    row.locator('.ckopen').click(position={'x': 4, 'y': 2})
    said = page.locator('#modalBox .saidat')
    assert said.evaluate(SAYS) == 'Started 10:25 · ready at about 13:05 · planned 13:25'
    said.locator('[data-act=finish]').click()
    assert page.locator('#modal').is_hidden() and page.locator('#cookLast').evaluate(SAYS) == 'Turkey: set finish time to − 5 mins 13:05 + 5 mins 20 mins early Close'
    # On Plan the row says the same, the sheet has the link, and the control is in the bar at the foot of the page.
    to_plan(page)
    plan_row = page.locator('#dayRows .drow.k-oven').first
    assert 'Started 10:25 · ready at about 13:05 · planned 13:25' in plan_row.evaluate(SAYS)
    plan_row.locator('.dmain').dispatch_event('click')
    page.locator('#modalBox .saidat [data-act=finish]').click()
    bar = page.locator('#undoBar')
    assert page.locator('#modal').is_hidden() and bar.evaluate(SAYS) == 'Turkey: set finish time to − 5 mins 13:05 + 5 mins 20 mins early Close'
    bar.locator(PLUS).click()
    assert bar.evaluate(SAYS).endswith('13:10 + 5 mins 15 mins early Close') and 'ready at about 13:10' in plan_row.evaluate(SAYS)
    assert page.locator(BUBBLE).count() == 0 and page.locator('.says').count() == 0, 'Placido asks in cook mode only'
    bar.locator('[data-act=finishclose]').click()
    assert bar.inner_text().strip() == ''


def test_placido_asks_eight_seconds_after_the_last_tap_and_not_before(cook):
    a, page = cook(shots.the_day(until=645), at=AT_10_45)
    card = page.locator('.ckoven').first
    for _ in range(8): card.locator(MINUS).click()
    assert page.evaluate(CARDS)[0][1:3] == ['12:45', 'Planned 13:25 · 40 mins early'] and page.locator(BUBBLE).count() == 0
    page.clock.run_for(7_000)
    assert page.locator(BUBBLE).count() == 0, 'seven seconds on'
    # Another tap starts the eight seconds again.
    card.locator(PLUS).click()
    card.locator(MINUS).click()
    page.clock.run_for(7_000)
    assert page.locator(BUBBLE).count() == 0, 'seven seconds after the last tap'
    assert 'asked' not in saved_tick(a, page)
    page.clock.run_for(1_500)
    page.evaluate(END_SLIDES)
    bubble = page.locator(BUBBLE)
    assert bubble.locator('.head').evaluate(SAYS) == 'The turkey will be ready at about 12:45, 40 mins early.'
    assert bubble.locator('.head + .d').evaluate(SAYS) == 'It was planned to rest for 45 mins, and in theory holds for up to 75 mins.'
    answers = bubble.locator('.earlyans')
    assert [b.locator('b').evaluate(SAYS) for b in answers.all()] == ['Rest the turkey for longer than ideal', 'Serve 10 mins earlier', 'Serve 40 mins earlier']
    assert answers.nth(0).locator('.d').evaluate(SAYS) == 'Still serve the main at 14:30. Turkey rests for 85 mins instead of 45.'
    assert answers.nth(1).locator('.d').evaluate(SAYS).startswith('Serve the main at 14:20. Pudding moves to 16:20. Turkey rests for 75 mins instead of 45. ')
    assert answers.nth(2).locator('.d').evaluate(SAYS).startswith('Serve the main at 13:50. Pudding moves to 15:50. Turkey rests for 45 mins as planned. ')
    later = bubble.locator('.earlylater')
    assert later.locator('button').inner_text() == 'Decide later'
    assert later.locator('.d').evaluate(SAYS) == 'Stays as the first answer for now. I’ll ask again at 11:00, the last chance to serve 40 mins earlier.'
    assert saved_tick(a, page)['asked'] == {'at': 12 * 60 + 45, 'offers': [10, 40]}, 'what he asked about is saved with the plan'
    # How it's drawn: the headline at 20 bold; each answer a whole outlined button, its title at 20 bold and its line
    # at 14; "Decide later" a pink-underlined link at 14 bold, 44 tall to tap. No answer is pink.
    ink, pink = page.evaluate(COLOUR, '--ink'), page.evaluate(COLOUR, '--pink')
    head, time = bubble.locator('.head b').evaluate(LOOK), bubble.locator('.head .time').evaluate(LOOK)
    assert head['size'] == 20 and head['weight'] >= 700
    assert time['mono'] and (time['size'], time['weight']) == (20, head['weight']), 'its time is in mono, and as bold as the words around it'
    wide = bubble.locator('.bubble').evaluate("(e) => e.clientWidth - parseFloat(getComputedStyle(e).paddingLeft) - parseFloat(getComputedStyle(e).paddingRight)")
    for b in answers.all():
        box, title, line = b.evaluate(LOOK), b.locator('b').evaluate(LOOK), b.locator('.d').evaluate(LOOK)
        assert box['height'] >= 52 and abs(box['width'] - wide) <= 1 and box['border'] == f'2px {ink}' and box['bg'] != pink
        assert (title['size'], title['weight']) == (20, 700) and (line['size'], line['weight']) == (14, 400)
    link = later.locator('button').evaluate(LOOK)
    assert (link['size'], link['weight']) == (14, 700) and link['height'] >= 44 and link['line'] == f'underline {pink}'
    assert later.locator('.d').evaluate(LOOK)['size'] == 14
    # He is under the pages and above "In the oven" and Next, and the column rests at its top to show him.
    assert page.locator('#ckScroll').evaluate('(e) => e.scrollTop') == 0
    assert bubble.bounding_box()['y'] < page.locator('.cknext').bounding_box()['y']


def test_fourteen_minutes_early_asks_nothing_and_fifteen_asks(cook):
    a, page = cook(shots.finish_time(13 * 60 + 11, until=shots.NOON_40), at=AT_12_40)
    page.clock.run_for(9_000)
    assert page.evaluate(CARDS)[0][2] == 'Planned 13:25 · 14 mins early' and page.locator(BUBBLE).count() == 0
    a, page = cook(shots.finish_time(13 * 60 + 10, until=shots.NOON_40), at=AT_12_40)
    # At 12:40 it is already the last chance for the one serving answer, so that is his headline.
    assert 'The turkey will be ready at about 13:10, 15 mins early.' in page.locator(BUBBLE).evaluate(SAYS)


def test_rest_longer_closes_the_question_and_moves_nothing(cook):
    a, page = cook(shots.finish_time(770, until=660), at=AT_11)
    served = lambda: {c['name']: c['servedAt'] for c in plan_of(json.loads(a.saved(page)))['courses']}
    before, rows = served(), page.locator('.ckrow').evaluate_all('(rows) => rows.map((r) => r.dataset.id + " " + r.dataset.due)')
    page.locator(BUBBLE).locator('[data-which=rest]').click()
    assert page.locator(BUBBLE).count() == 0 and served() == before
    assert page.locator('.ckrow').evaluate_all('(rows) => rows.map((r) => r.dataset.id + " " + r.dataset.due)') == rows
    assert page.locator('#cookLast [data-act=undo]').count() == 0 and saved_tick(a, page)['asked']['answer'] == 'rest'
    # The cards he had pushed out of the column are back.
    page.clock.run_for(9_000)
    assert page.locator(BUBBLE).count() == 0 and page.evaluate(CARDS)[0][:2] == ['Turkey: roast', '12:50']
    # The answer is kept: a reload doesn't ask again, and nor does a small change to the time.
    page.reload()
    page.wait_for_selector('.ckoven')
    page.locator('.ckoven').first.locator(PLUS).click()
    page.clock.run_for(9_000)
    assert page.locator(BUBBLE).count() == 0
    # Ten minutes from the time he asked about, he asks afresh.
    page.locator('.ckoven').first.locator(MINUS).click()
    for _ in range(2): page.locator('.ckoven').first.locator(MINUS).click()
    page.clock.run_for(9_000)
    assert 'The turkey will be ready at about 12:40, 45 mins early.' in page.locator(BUBBLE).evaluate(SAYS)


def test_a_serving_answer_moves_the_plan_as_make_it_so_does_and_undo_puts_it_back_and_asks_again(cook):
    a, page = cook(**FORTY)
    served = lambda: {c['name']: c['servedAt'] for c in plan_of(json.loads(a.saved(page)))['courses']}
    dues = lambda: dict(page.locator('.ckrow').evaluate_all('(rows) => rows.map((r) => [r.dataset.id, +r.dataset.due])'))
    assert served() == {'Main': '14:30', 'Pudding': '16:30'}
    before = dues()
    page.locator(BUBBLE).locator('[data-which="40"]').click()
    assert page.locator(BUBBLE).count() == 0 and served() == {'Main': '13:50', 'Pudding': '15:50'}
    last = page.locator('#cookLast')
    assert 'Placido’s fix is in. Main at 13:50' in last.evaluate(SAYS) and last.locator('[data-act=undo]').count() == 1
    after = dues()
    moved = [id for id in before if id in after and after[id] == before[id] - 40]
    assert len(moved) >= 20 and all(after[id] <= before[id] for id in before if id in after), 'nothing moves later'
    assert page.locator('.ckrow .d', has_text='Was ').count() >= 10, 'moved rows say when they were'
    assert page.locator('.ckserve').evaluate(SAYS) == 'Main on the table 13:50'
    # The turkey itself hasn't moved, and its rest ends 40 minutes sooner with the meal.
    id = turkey(json.loads(a.saved(page)))
    assert after[id] == before[id] and saved_tick(a, page)['asked']['answer'] == 'serve'
    # No preview came first: there was nothing to say yes or no to.
    assert page.locator('[data-act=fixdo], [data-act=fixno]').count() == 0
    # The Undo line outlasts the eight seconds, as after "Make it so", and a reload.
    page.clock.run_for(9_000)
    assert last.locator('[data-act=undo]').count() == 1 and page.locator(BUBBLE).count() == 0
    last.locator('[data-act=undo]').click()
    assert served() == {'Main': '14:30', 'Pudding': '16:30'} and dues() == before
    assert page.locator(BUBBLE).locator('.earlyans').count() == 3, 'undone, the question is open again'


def test_decide_later_closes_the_bubble_and_he_asks_again_five_minutes_before_the_last_chance(cook):
    a, page = cook(**FORTY)
    served = lambda: {c['name']: c['servedAt'] for c in plan_of(json.loads(a.saved(page)))['courses']}
    page.locator(BUBBLE).locator('[data-which=later]').click()
    assert page.locator(BUBBLE).count() == 0 and served() == {'Main': '14:30', 'Pudding': '16:30'}
    asked = saved_tick(a, page)['asked']
    assert asked['later'] is True and asked['again'] == 11 * 60
    # Nothing until then, across a reload.
    page.clock.run_for(14 * 60_000)
    page.reload()
    page.wait_for_selector('.ckcard')
    assert page.locator('.cc').inner_text().replace('\n', '') == '10:59' and page.locator(BUBBLE).count() == 0
    page.clock.run_for(60_000)
    bubble = page.locator(BUBBLE)
    bubble.wait_for()
    assert bubble.locator('.head').evaluate(SAYS) == 'Last chance to serve 40 mins earlier.'
    assert bubble.locator('.head + .d').evaluate(SAYS) == 'The turkey will be ready at about 12:45, 40 mins early. It was planned to rest for 45 mins, and in theory holds for up to 75 mins.'
    assert [b.locator('b').evaluate(SAYS) for b in bubble.locator('.earlyans').all()] == ['Rest the turkey for longer than ideal', 'Serve 10 mins earlier', 'Serve 40 mins earlier']
    assert bubble.locator('.earlylater .d').evaluate(SAYS) == 'The 40 mins answer goes. I’ll ask again at 11:30, the last chance to serve 10 mins earlier.'
    # Put off again, the 40 minute answer has gone when he next asks.
    bubble.locator('[data-which=later]').click()
    page.clock.run_for(31 * 60_000)
    bubble.wait_for()
    assert [b.locator('b').evaluate(SAYS) for b in bubble.locator('.earlyans').all()] == ['Rest the turkey for longer than ideal', 'Serve 10 mins earlier']


def test_a_move_under_ten_minutes_is_not_offered_and_he_never_asks_again_about_it(cook):
    # 35 minutes early, the turkey would wait 80 and holds for 75: a move of 5 would do, and isn't offered.
    a, page = cook(shots.finish_time(770, until=660), at=AT_11)
    bubble = page.locator(BUBBLE)
    assert [b.locator('b').evaluate(SAYS) for b in bubble.locator('.earlyans').all()] == ['Rest the turkey for longer than ideal', 'Serve 35 mins earlier']
    assert bubble.locator('.earlylater .d').evaluate(SAYS) == 'Stays as the first answer for now. I’ll ask again at 11:05, the last chance to serve 35 mins earlier.'
    bubble.locator('[data-which=later]').click()
    page.clock.run_for(5 * 60_000)
    bubble.wait_for()
    assert bubble.locator('.head').evaluate(SAYS) == 'Last chance to serve 35 mins earlier.'
    assert bubble.locator('.earlylater .d').evaluate(SAYS) == 'The 35 mins answer goes, and the turkey rests for longer.'
    bubble.locator('[data-which=later]').click()
    asked = saved_tick(a, page)['asked']
    assert asked['offers'] == [35] and asked['gone'] == 35 and 'again' not in asked
    # He has nothing left to ask about, for the rest of the roast.
    for _ in range(4):
        page.clock.run_for(15 * 60_000)
        assert page.locator(BUBBLE).count() == 0, page.locator('.cc').inner_text()


def test_where_serving_cannot_move_he_says_so_with_ok(cook):
    a, page = cook(shots.finish_time(790, until=772), at=AT_12_52)
    bubble = page.locator(BUBBLE)
    assert bubble.evaluate(SAYS) == 'The turkey will be ready at about 13:10, 15 mins early. Other steps can’t be moved earlier, so the turkey will need to rest for 60 mins rather than 45 mins. OK'
    assert bubble.locator('.earlyans, .earlylater').count() == 0
    ok = bubble.locator('[data-which=ok]').evaluate(LOOK)
    assert ok['height'] >= 52 and ok['size'] == 19 and ok['bg'] != page.evaluate(COLOUR, '--pink')
    bubble.locator('[data-which=ok]').click()
    assert page.locator(BUBBLE).count() == 0 and saved_tick(a, page)['asked']['answer'] == 'ok'
    page.clock.run_for(60_000)
    assert page.locator(BUBBLE).count() == 0


def test_a_rehearsal_behaves_the_same_and_keeps_its_own(cook):
    def rehearsing(doc, plan):
        shots.the_day(until=shots.NOON_40)(doc, plan)
        p = plan_of(doc)
        p.update(rehearsalTime=shots.NOON_40, rehearsalProgress=copy.deepcopy(p['progress']), progress={})
    a, page = cook(rehearsing, at=shots.ANOTHER_DAY)
    card = page.locator('.ckoven').first
    assert page.locator('.cktop .rehearsal').count() == 1 and page.evaluate(CARDS) == [['Turkey: roast', '13:25', 'As planned', False]]
    for _ in range(4): card.locator(MINUS).click()
    assert page.evaluate(CARDS)[0][1:3] == ['13:05', 'Planned 13:25 · 20 mins early']
    assert saved_tick(a, page, 'rehearsalProgress')['endsAt'] == 13 * 60 + 5 and saved_tick(a, page) is None
    page.clock.run_for(8_500)
    bubble = page.locator(BUBBLE)
    assert 'The turkey will be ready at about 13:05, 20 mins early.' in bubble.evaluate(SAYS)
    assert saved_tick(a, page, 'rehearsalProgress')['asked']['at'] == 13 * 60 + 5
    bubble.locator('[data-which=rest]').click()
    assert page.locator(BUBBLE).count() == 0 and saved_tick(a, page) is None


# The column with a broken box, his question and two "In the oven" cards at once: the turkey running 20 minutes over,
# which makes the main late, and the potatoes, in since 13:15, to be ready 15 minutes early.
def crowded(doc, plan):
    shots.the_day()(doc, plan)
    p = plan_of(doc)
    potatoes = next(s for i in p['items'] if i['name'] == 'Roast potatoes' for s in i['parts'][0]['steps'] if s['kind'] == 'oven')['id']
    p['progress'][turkey(doc)]['endsAt'] = 13 * 60 + 45
    p['progress'][potatoes]['endsAt'] = 14 * 60


FITS = """() => {
    const col = document.querySelector('#nowCol'), box = document.querySelector('#ckScroll'), out = [];
    const named = (e) => (e.dataset.id || e.className) + ' ' + e.innerText.replace(/\\s+/g, ' ').slice(0, 40);
    const shown = [...box.children].filter((e) => e.checkVisibility());
    box.scrollTop = 0;
    shown.forEach((e, i) => { if (i && e.getBoundingClientRect().top < shown[i - 1].getBoundingClientRect().bottom - .5) out.push('on the block above: ' + named(e)); });
    const edge = col.getBoundingClientRect();
    // Every block, and every button, card and line of words in it, is inside the column's width, and no words are cut.
    for (const e of box.querySelectorAll('.ckslot > *, .bubble, .earlyans, .ckoven, .finstep, .fintime, .ckcard, .ckq, .ckmore, .ckanybtn, .ckserve, button, p, h2, h3')) {
        if (!e.checkVisibility()) continue;
        const b = e.getBoundingClientRect();
        if (b.left < edge.left - .5 || b.right > edge.right + .5) out.push('outside the column: ' + named(e));
        if (e.matches('p, h2, h3, b, .fintime') && !e.closest('.trim-title, .trim-reason, .trim-late') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push('cut: ' + named(e));
    }
    // Inside a card or the bubble, nothing sits on the thing before it.
    for (const group of box.querySelectorAll('.ckoven, .bubble, .finset')) {
        if (!group.checkVisibility()) continue;
        const kids = [...group.children].filter((e) => e.checkVisibility() && getComputedStyle(e).position !== 'absolute'), across = group.matches('.finset');
        kids.forEach((e, i) => { if (!i) return; const a = kids[i - 1].getBoundingClientRect(), b = e.getBoundingClientRect(); if (across ? b.left < a.right - .5 : b.top < a.bottom - .5) out.push('on the thing before it: ' + named(e)); });
    }
    // Whatever is under the fold can be scrolled to: the column's last block comes into view.
    box.scrollTop = box.scrollHeight;
    const last = shown.at(-1).getBoundingClientRect(), pages = document.querySelector('.ckcontrols').getBoundingClientRect();
    if (last.bottom > innerHeight + .5 || last.top < pages.bottom - .5) out.push('the last block cannot be scrolled into view');
    box.scrollTop = 0;
    return { out, two: document.body.classList.contains('two'), slot: [...col.querySelectorAll('.ckslot > *')].map((e) => e.dataset.id), ovens: [...col.querySelectorAll('.ckoven')].map((e) => e.checkVisibility()),
        full: col.querySelector('.ckcard').checkVisibility(), scrolls: box.scrollHeight > box.clientHeight + 1, wide: document.documentElement.scrollWidth > innerWidth };
}"""


@pytest.mark.parametrize('size', [(1366, 1024), (1180, 750)])
def test_a_broken_box_the_bubble_and_two_oven_cards_together_overlap_nothing_and_cut_nothing_off(cook, size):
    a, page = cook(crowded, size=size)
    fits = page.evaluate(FITS)
    assert fits['two'] and fits['slot'][:2] == ['broken', 'early'], 'his question is under the broken box'
    assert page.locator(BUBBLE).locator('.head').evaluate(SAYS) == 'The roast potatoes will be ready at about 14:00, 15 mins early.'
    assert len(fits['ovens']) == 2, 'both steps have a card'
    assert fits['out'] == [] and not fits['wide'] and fits['full'], 'the full Next card always shows'
    # Both cards give way to him, and no words are cut. On a 13-inch iPad that is enough; at 750 tall it scrolls.
    assert fits['ovens'] == [False, False] and fits['scrolls'] == (size[1] < 1024) and page.locator('#nowCol').evaluate("(e) => !/trim-/.test(e.className)")
    # The potatoes' row is still the way to their time. The turkey's row says what is wrong with it.
    assert page.locator('.ckrow [data-act=finish]').count() == 1
    # Answered, and the box left alone: on the 13-inch iPad the card that finishes first has room again.
    page.locator(BUBBLE).locator('button').first.click()
    page.clock.run_for(100)
    page.evaluate(END_SLIDES)
    fits = page.evaluate(FITS)
    assert fits['out'] == [] and fits['slot'][0] == 'broken' and 'early' not in fits['slot'] and fits['full']
    if size[1] >= 1024:
        assert fits['ovens'] == [True, False] and not fits['scrolls']
        assert page.evaluate(CARDS) == [['Turkey: roast', '13:45', 'Planned 13:25 · 20 mins late', False]]
        return
    # At 750 tall the broken box and the full card leave the cards no room, so the turkey's time is set from its sheet.
    assert fits['ovens'] == [False, False] and not fits['scrolls']
    page.locator(f'.ckrow[data-id="{turkey(json.loads(a.saved(page)))}"] .ckopen').click(position={'x': 4, 'y': 2})
    page.locator('#modalBox .saidat [data-act=finish]').click()
    assert page.locator('#cookLast').evaluate(SAYS) == 'Turkey: set finish time to − 5 mins 13:45 + 5 mins 20 mins late Close'


@pytest.mark.parametrize('size, shows', [((1366, 1024), 2), ((1366, 900), 1), ((1366, 700), 0)])
def test_when_the_column_is_full_the_queue_goes_down_to_one_card_then_the_line_then_the_oven_cards_then_the_last_queue_card(cook, size, shows):
    a, page = cook(shots.both_setups(shots.the_day(), shots.another_any_time), size=size)
    seen = page.evaluate("""() => { const shown = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility()).length, box = document.querySelector('#ckScroll');
        return { ovens: shown('.ckoven'), first: document.querySelector('.ckoven').checkVisibility(), queue: shown('.ckq'), line: shown('button.ckmore'), full: shown('.ckcard'), any: shown('.ckanybtn'), head: shown('.ckovens > h2'),
            over: box.scrollHeight > box.clientHeight + 1 }; }""")
    assert seen['full'] == 1 and seen['any'] == 1, 'the full card and "Any time" always show'
    assert seen['ovens'] == shows and seen['head'] == (1 if shows else 0), 'with no card, no heading'
    if shows == 2: assert seen['queue'] >= 1 and not seen['over']
    if shows == 1: assert seen['first'] and seen['queue'] == 1 and seen['line'] == 0, 'the second card goes before the first, and only after the line'
    if shows == 0: assert seen['line'] == 0 and seen['queue'] <= 1


# How many badges the row of the turkey's rest has: one where it's "Check this".
REST_BADGE = "() => [...document.querySelectorAll('.ckrow')].filter((r) => r.querySelector('.cktitle').innerText.includes('Turkey: rest')).map((r) => r.querySelectorAll('.cktitle .badge').length)"


def test_resting_too_long_is_quiet_in_the_eight_seconds_before_he_asks_and_shows_on_plan(cook):
    a, page = cook(shots.the_day(until=645), at=AT_10_45)
    assert page.evaluate(REST_BADGE) == [0]
    card = page.locator('.ckoven').first
    for _ in range(8): card.locator(MINUS).click()
    page.clock.run_for(3_000)
    # He is about to ask, and hasn't: the rest's row has no "Check this", and nor has its sheet.
    assert page.locator(BUBBLE).count() == 0 and 'asked' not in saved_tick(a, page)
    assert page.evaluate(REST_BADGE) == [0]
    # Plan, where he doesn't ask, says it as before.
    to_plan(page)
    rest = page.locator('#dayRows .drow', has_text='Rest under foil').first
    assert rest.locator('.badge').count() == 1 and 'asked' not in saved_tick(a, page)
    rest.locator('.dmain').dispatch_event('click')
    assert 'Turkey is ready 40 mins before it’s needed but only holds for 30' in page.locator('#modalBox').inner_text().replace("'", '’')
    page.keyboard.press('Escape')
    # Back in cook mode he asks, and from then on Plan is quiet too.
    page.locator('nav.tabs a[href="#cook"]').click()
    page.locator(BUBBLE).wait_for()
    assert page.evaluate(REST_BADGE) == [0] and saved_tick(a, page)['asked']['at'] == 12 * 60 + 45
    to_plan(page)
    assert page.locator('#dayRows .drow', has_text='Rest under foil').first.locator('.badge').count() == 0


# Where the two parts of a row's line are, and its dot: [the second part is under the first, the dot shows].
TWO = """(d) => { const [a, b] = d.querySelectorAll(':scope > .keep'), dot = d.querySelector('.dot').getBoundingClientRect(), box = d.getBoundingClientRect(), first = a.getBoundingClientRect(), second = b.getBoundingClientRect();
    const under = second.top >= first.bottom - 1;
    return { under, shows: dot.left >= box.left - .5 && dot.right <= box.right + .5, starts: Math.round(second.left - box.left), gap: Math.round((second.left - first.right) * 10) / 10, dot: Math.round(dot.width * 10) / 10 }; }"""


@pytest.mark.parametrize('size, under', [((1366, 1024), True), ((390, 844), True), ((680, 900), False)])
def test_the_plans_time_on_a_line_of_its_own_has_no_dot_before_it(cook, size, under):
    a, page = cook(shots.finish_time(780, until=shots.NOON_40), at=AT_12_40, size=size)
    line = page.locator('.ckrow:has([data-act=finish]) .d.two').first
    assert line.evaluate(SAYS) == 'Started 10:25 · ready at about 13:00 · planned 13:25'
    two = line.evaluate(TWO)
    assert two['under'] is under
    if under:
        # It starts the line, flush with the line above, and its dot is outside the line, where nothing is drawn.
        assert not two['shows'] and two['starts'] == 0
        assert line.evaluate("(d) => getComputedStyle(d).overflowX") == 'clip'
    else:
        # On one line the dot is between the two, in a gap as wide as " · " is everywhere else.
        sep = line.evaluate("(d) => { const s = document.createElement('span'); s.style.whiteSpace = 'pre'; s.textContent = ' · '; d.append(s); const w = s.getBoundingClientRect().width; s.remove(); return w; }")
        assert two['shows'] and abs(two['gap'] - sep) <= .5 and abs(two['dot'] - sep) <= .5


# On a going oven row with no finish time set: how far the dot after the ready time is from the time's end, and how
# wide a space is there.
AFTER = """(d) => { const link = d.querySelector('.whenlink[data-act=finish]').getBoundingClientRect(), text = d.querySelector('.keep + .cut').firstChild, r = document.createRange();
    r.setStart(text, text.data.indexOf('·')); r.setEnd(text, text.data.indexOf('·') + 1);
    const s = document.createElement('span'); s.style.cssText = 'position: absolute; white-space: pre; font: ' + getComputedStyle(text.parentElement).font; s.textContent = ' ';
    document.body.append(s); const space = s.getBoundingClientRect().width; s.remove();
    return [r.getBoundingClientRect().left - link.right, space]; }"""


@pytest.mark.parametrize('size', [(1366, 1024), (1195, 642), (1100, 744), (820, 1180), (390, 844)])
def test_a_ready_time_has_a_space_between_it_and_the_dot_that_follows(cook, size):
    a, page = cook(shots.the_day(until=shots.NOON_40), at=AT_12_40, size=size)
    line = page.locator('.ckrow:has([data-act=finish]) .d:not(.two)').first
    assert line.evaluate(SAYS).startswith('Started 10:25 · ready at 13:25 · ')
    gap, space = line.evaluate(AFTER)
    assert space > 2 and abs(gap - space) <= 1, 'as wide as the space in " · " everywhere else'


def to_plan(page):
    """Plan, once it is drawn: a tap on its link changes the page a moment later."""
    page.locator('#nowCol .ckpages a[href="#plan"]').click()
    page.wait_for_function("document.body.dataset.view === 'plan'")


# For each ready time in the list: how many points of the titles near it a tap there lands on it, how tall its own
# room to tap is, and how far into the row below that goes.
TAPS = """() => [...document.querySelectorAll('.ckrow .whenlink[data-act=finish]')].map((a) => { a.scrollIntoView({ block: 'center' });
    const row = a.closest('.ckrow'), b = a.getBoundingClientRect(), end = row.getBoundingClientRect().bottom, on = (x, y) => document.elementFromPoint(x, y);
    const titles = [...document.querySelectorAll('.ckrow .cktitle')].map((t) => t.getBoundingClientRect()).filter((t) => t.bottom > b.top - 40 && t.top < end + 40);
    let over = 0, tall = 0, into = 0;
    for (const t of titles) for (let x = Math.max(b.left - 12, t.left + .5); x <= Math.min(b.right + 12, t.right - .5); x += 2) for (let y = t.top + .5; y < t.bottom; y += 1) if (on(x, y) === a) over++;
    for (let y = b.top - 20; y < end + 40; y += .5) if (on((b.left + b.right) / 2, y) === a) { tall += .5; if (y >= end) into += .5; }
    return { name: row.querySelector('.cktitle').innerText.trim(), over, tall, into, wide: Math.round(b.width) }; })"""
IPADS = [(1366, 1024), (1024, 1366)]


@pytest.mark.parametrize('size', [*IPADS, (820, 1180), (390, 844)])
def test_a_ready_times_room_to_tap_covers_no_title_and_a_tap_on_the_title_opens_the_sheet(cook, size):
    a, page = cook(shots.the_day(), size=size)
    taps = page.evaluate(TAPS)
    assert len(taps) >= 2, 'the turkey and the potatoes are both in'
    for tap in taps:
        assert tap['over'] == 0, f"{tap['name']}: its ready time takes taps meant for a title"
        assert tap['tall'] >= (35 if size in IPADS else 24), f"{tap['name']}: {tap['tall']} px tall to tap"
        assert tap['into'] <= (0 if size[0] < 700 else 5), f"{tap['name']}: {tap['into']} px into the row below"
    # A tap on the title, right above the ready time, opens the step's sheet and not the finish-time line.
    row = page.locator('.ckrow:has([data-act=finish])').first
    row.evaluate("(e) => e.scrollIntoView({ block: 'center' })")
    link, title = row.locator('[data-act=finish]').bounding_box(), row.locator('.cktitle').bounding_box()
    page.mouse.click(link['x'] + link['width'] / 2, title['y'] + title['height'] - 2)
    assert page.locator('#modal').is_visible() and page.locator('#cookLast [data-act=finishstep]').count() == 0
    page.keyboard.press('Escape')
    # And a tap on the time itself, or just under it, still opens the line.
    link = row.locator('[data-act=finish]').bounding_box()
    page.mouse.click(link['x'] + link['width'] / 2, link['y'] + link['height'] + 4)
    assert page.locator('#modal').is_hidden() and page.locator('#cookLast [data-act=finishstep]').count() == 2


@pytest.mark.parametrize('size', [*IPADS, (820, 1180)])
def test_beside_the_stops_a_ready_times_room_to_tap_goes_5_px_into_the_row_below_and_that_rows_title_stays_over_it(cook, size):
    """With a finish time set the row's line is two lines, and the room is 44 px tall. At 820 wide the title below is
    on two lines and starts 2 px into its row: inside the 5."""
    a, page = cook(shots.finish_time(785, until=shots.NOON_40), at=AT_12_40, size=size)
    tap, = page.evaluate(TAPS)
    assert tap['over'] == 0 and tap['into'] <= 5
    if size in IPADS: assert tap['into'] >= 4.5 and tap['tall'] >= 43.5, f"{tap['tall']} px tall to tap, {tap['into']} into the row below"
    row = page.locator('.ckrow:has([data-act=finish])')
    below = page.locator('.ckrow:has([data-act=finish]) + .ckrow')
    link, end = row.locator('[data-act=finish]').bounding_box(), row.evaluate('(e) => e.getBoundingClientRect().bottom')
    x, title = link['x'] + link['width'] / 2, below.locator('.cktitle').bounding_box()
    assert title['x'] < x < title['x'] + title['width'], 'the title below runs under the time'
    assert size in IPADS or (title['y'] - end < 3 and tap['into'] >= title['y'] - end - 1), 'at 820 the room ends where that title starts'
    # Its stops are not under the time, and its title, wherever that starts, opens its own sheet.
    stops = below.locator('.stops').bounding_box()
    assert not stops['x'] - 8 < x < stops['x'] + stops['width'] + 8
    page.mouse.click(x, title['y'] + 1)
    assert page.locator('#modal').is_visible() and below.locator('.cktitle').inner_text().strip() in page.locator('#modalTitle').inner_text()
    page.keyboard.press('Escape')
    # Just inside the row below, over no title, a tap is still the ready time's.
    if title['y'] - end > 4:
        page.mouse.click(x, end + 3)
        assert page.locator('#modal').is_hidden() and page.locator('#cookLast [data-act=finishstep]').count() == 2
