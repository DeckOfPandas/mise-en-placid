#!/usr/bin/env python3
"""The screenshot set for a design and interaction review. Dev only: CI never runs it.

    python3 tools/shots.py                 every shot, then screenshots.zip
    python3 tools/shots.py --only food     shots whose name contains "food"
    python3 tools/shots.py --list          print the shot table and take nothing

It stages the files .github/workflows/pages.yml publishes (plus kitchen-sink.html) under
/mise-en-placid/, serves them on a free port, and seeds every shot from the Christmas example.
The clock is fixed (Playwright's clock API), fonts are waited for, and animation is off.
Shots are at the iPad's density, 2 pixels a point: at 1 the fonts snap to different shapes.
Main shots use WebKit, the engine nearest Safari; the forced hover and focus-visible variants
use Chromium, because CSS.forcePseudoState is a Chromium DevTools call.
Every Plan, cook-mode, Food, Kitchen and Save shot also comes as -deutan and -protan (complete red-green colour blindness,
Machado 2009) and -glance (a third of the size, for what still reads across a kitchen).
Writes screenshots/*.png (gitignored), rewrites the shot table in screenshots/MANIFEST.md,
and zips the folder to screenshots.zip.
"""
import argparse, base64, copy, functools, http.server, json, re, shutil, sys, threading
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'screenshots'
STAGE = ROOT / 'tmp' / 'shots-site'
LONDON = ZoneInfo('Europe/London')
ON_THE_DAY = datetime(2026, 12, 25, 13, 20, tzinfo=LONDON)
ANOTHER_DAY = datetime(2026, 12, 14, 19, 0, tzinfo=LONDON)
SIZES = {'1366': (1366, 1024), '1180': (1180, 820), '1024': (1024, 1366), '820': (820, 1180), '390': (390, 844)}
USUAL = ('1366', '1024', '390')
SCHEMES = ('light', 'dark')
DENSITY = 2
TALLEST = 8000  # short enough for Chromium to redraw in colour-blind colours: a taller page comes in parts, -part1, -part2 and so on
COLOUR_BLIND = {
    'deutan': ((0.367322, 0.860646, -0.227968), (0.280085, 0.672501, 0.047413), (-0.011820, 0.042940, 0.968881)),
    'protan': ((0.152286, 1.052583, -0.204868), (0.114503, 0.786281, 0.099216), (-0.003882, -0.048116, 1.051998)),
}
STORAGE_KEY, THEME_KEY = 'mise-en-placid', 'mise-en-placid.theme'
PLANS = {'calm': 'calm-day', 'mid': 'mid-rehearsal', 'wrong': 'gone-wrong', 'xmas-away': 'christmas-away'}
STILL = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }'


# ---------- what to shoot ----------

class Shot:
    def __init__(self, name, why, hash='plan', plan='calm', at=ANOTHER_DAY, setup=None, act=None,
                 sizes=USUAL, full=True, seed=True, page='index.html', force=None, opened=False, unreadable=False):
        self.name, self.why, self.hash, self.plan, self.at = name, why, hash, plan, at
        self.setup, self.act, self.sizes, self.full, self.seed, self.page, self.force = setup, act, sizes, full, seed, page, force
        self.opened, self.unreadable = opened, unreadable


def click(sel, then=None):
    def run(page):
        page.locator(sel).first.click()
        page.wait_for_timeout(150)
        if then: then(page)
    return run


def tap(sel):
    """A click sent straight to a control, which the pinned top of Plan can cover."""
    def run(page):
        page.locator(sel).first.dispatch_event('click')
        page.wait_for_timeout(150)
    return run


def scroll_to(sel, above=0):
    """For a viewport shot: put sel at the top, below the sticky strip on Plan or the item header on Food."""
    def run(page):
        page.locator(sel).first.wait_for()
        page.evaluate("""([sel, above]) => {
            const el = document.querySelector(sel), sticky = document.querySelector('#v-plan:not([hidden]) .daytop');
            const top = el.getBoundingClientRect().top + scrollY - (sticky && getComputedStyle(sticky).position === 'sticky' ? sticky.offsetHeight : 0) - above - 8;
            window.scrollTo(0, Math.max(0, top));
        }""", [sel, above])
        page.wait_for_timeout(100)
    return run


def both(*steps):
    def run(page):
        for s in steps: s(page)
    return run


def item_id(doc, plan, name):
    return next(i['id'] for p in doc['plans'] if p['id'] == plan for i in p['items'] if i['name'] == name)


def open_items(*names):
    def setup(doc, plan):
        doc['ui']['openItems'] = {item_id(doc, plan, n): True for n in names}
    return setup


def real_time(doc, plan):
    next(p for p in doc['plans'] if p['id'] == plan)['rehearsalTime'] = None


def no_date(doc, plan):
    next(p for p in doc['plans'] if p['id'] == plan).update(rehearsalTime=None, date='')


# When each step, timed job and moment of the calm day starts and ends if all goes to plan: example_doc fills it in.
AS_PLANNED = {}
# And where Placido puts each oven step: the app has always drawn a plan, and so kept this, before it's ticked.
PLACED = {}
NOW = ON_THE_DAY.hour * 60 + ON_THE_DAY.minute
# Forty minutes before that, with the turkey well short of its time.
AT_12_40, NOON_40 = ON_THE_DAY.replace(hour=12, minute=40), 12 * 60 + 40


def ticked_until(minutes, planned=AS_PLANNED, placed=PLACED):
    """The calm day in real time, each step ticked as planned until someone stopped ticking. planned, placed: the
    times and places of a day that isn't the example's own."""
    def setup(doc, plan):
        real_time(doc, plan)
        p = next(p for p in doc['plans'] if p['id'] == plan)
        progress = p['progress'] = {}
        for step in (s for i in p['items'] for part in i['parts'] for s in part['steps']):
            if step['id'] in placed: step['lastPlacement'] = placed[step['id']]
        for id, (start, end) in planned.items():
            if end <= minutes: progress[id] = {'state': 'done', 'startedAt': start, 'doneAt': end}
            elif start <= minutes: progress[id] = {'state': 'started', 'startedAt': start, 'doneAt': None}
    return setup


def forgotten_step(item, kind):
    """A step someone has marked as not started after its time, with everything before it done."""
    def setup(doc, plan):
        p = next(p for p in doc['plans'] if p['id'] == plan)
        steps = next(i for i in p['items'] if i['name'] == item)['parts'][0]['steps']
        p['rehearsalProgress'][next(s for s in steps if s['kind'] == kind)['id']] = {'state': 'notStarted'}
    return setup


def the_day(*not_started, until=NOW):
    """The calm day in real time, ticked as planned until then, but for what someone has said isn't started: a job's
    name, or a food and its step's label."""
    def setup(doc, plan):
        ticked_until(until)(doc, plan)
        p = next(p for p in doc['plans'] if p['id'] == plan)
        for it in not_started:
            if isinstance(it, str):
                p['progress'][next(j for j in p['jobs'] if j['name'] == it)['id']] = {'state': 'notStarted', 'saidAt': NOW}
                continue
            steps = next(i for i in p['items'] if i['name'] == it[0])['parts'][0]['steps']
            at = next(n for n, s in enumerate(steps) if s['label'] == it[1])
            for s in steps[at + 1:]: p['progress'].pop(s['id'], None)
            p['progress'][steps[at]['id']] = {'state': 'notStarted', 'saidAt': NOW}
    return setup


def finish_time(minutes, until, food='Turkey'):
    """The calm day in real time, ticked as planned until then, with a finish time someone has set on that food's
    oven step."""
    def setup(doc, plan):
        the_day(until=until)(doc, plan)
        p = next(p for p in doc['plans'] if p['id'] == plan)
        step = next(s for i in p['items'] if i['name'] == food for part in i['parts'] for s in part['steps'] if s['kind'] == 'oven')
        p['progress'][step['id']]['endsAt'] = minutes
    return setup


def moving_shelves(until=NOW):
    """The calm day in real time, ticked as planned until then, in a kitchen whose double oven has two shelf setups: the
    turkey needs the upper rack out, and the sprouts, kept to that oven, need it back in to crisp."""
    def setup(doc, plan):
        the_day(until=until)(doc, plan)
        p = next(p for p in doc['plans'] if p['id'] == plan)
        oven = next(o for k in doc['kitchens'] if k['id'] == p['kitchenId'] for o in k['ovens'] if o['name'] == 'Double oven')
        upper, lower = oven['setups'][0]['shelves']
        oven['setups'] = [
            {'id': 'two', 'name': 'Two shelves', 'how': 'Upper rack on the middle runner', 'shelves': [{**upper, 'headroomCm': 20}, {**lower, 'headroomCm': 22}]},
            {'id': 'one', 'name': 'One shelf', 'how': 'Upper rack out', 'shelves': [{**lower, 'id': 'one-low', 'headroomCm': 56}]},
        ]
        roast = lambda name: next(s for i in p['items'] if i['name'] == name for part in i['parts'] for s in part['steps'] if s['kind'] == 'oven')
        roast('Sprouts')['ovenId'] = oven['id']
        turkey = roast('Turkey')
        was = turkey['lastPlacement'].split('|')
        turkey['lastPlacement'] = '|'.join([was[0], 'one-low', was[2]])
        # The cook set the shelves when the plan said to: as the oven was turned on, 10 minutes before the turkey went in.
        start = AS_PLANNED[turkey['id']][0] - 10
        if start <= until: p['progress'][f"setup:{oven['id']}:{turkey['id']}:one"] = {'state': 'done', 'startedAt': start, 'doneAt': start}
    return setup


def grill_and_microwave(doc, plan='calm'):
    """The calm day in a kitchen whose single oven also grills and microwaves at 800 W, beside a 1,000 W combi: the pigs
    in blankets are grilled once the potatoes are out, and the bread sauce and the pudding are microwaved."""
    p = next(p for p in doc['plans'] if p['id'] == plan)
    ovens = {o['name']: o for k in doc['kitchens'] if k['id'] == p['kitchenId'] for o in k['ovens']}
    ovens['Single oven'].update(grills=True, microwaves=True, microwaveWatts=800)
    ovens['Microwave combi'].update(microwaveWatts=1000)
    part = lambda name: next(i for i in p['items'] if i['name'] == name)['parts'][0]
    next(s for s in part('Pigs in blankets')['steps'] if s['kind'] == 'oven').update(kind='grill', label='Grill', mins=15)
    part('Bread sauce')['steps'][-1].update(kind='microwave', label='Reheat', mins=5, ovenId='auto')
    part('Bread sauce')['readyEarlyMins'] = 0
    part('Christmas pudding')['steps'][-1].update(kind='microwave', label='', mins=5, ovenId='auto')


# When everything on that day starts and ends, and where Placido puts it: example_doc fills them in.
GRILL_PLANNED, GRILL_PLACED = {}, {}


def grilling(until=NOW, ticked=True):
    """The day with a grill and two microwaves, in real time, ticked as planned until then."""
    def setup(doc, plan):
        grill_and_microwave(doc, plan)
        if ticked: ticked_until(until, GRILL_PLANNED, GRILL_PLACED)(doc, plan)
    return setup


def same_tin_twice(doc, plan):
    """The medium roasting tin a second time, a centimetre shallower, as a load can leave it."""
    at = next(i for i, x in enumerate(doc['kit']) if x['id'] == 'medium')
    doc['kit'].insert(at + 1, {**doc['kit'][at], 'id': 'medium2', 'heightCm': 5})


def pan_left_to_placido(doc, plan):
    """The roast potatoes' parboil, in whichever pan Placido chooses, medium or bigger."""
    item = next(i for p in doc['plans'] if p['id'] == plan for i in p['items'] if i['name'] == 'Roast potatoes')
    next(s for s in item['parts'][0]['steps'] if s['kind'] == 'hob').update(kitId='auto', minSize='medium')


def a_frying_pan(doc, plan):
    next(x for x in doc['kit'] if x['name'] == 'Big frying pan')['kind'] = 'fryingPan'


def another_any_time(doc, plan):
    """A second job with no time, beside the example's own, and the washing-up that's due now still to do."""
    p = next(p for p in doc['plans'] if p['id'] == plan)
    p['jobs'].append({'id': 'tany', 'name': 'Sharpen the carving knife', 'note': 'The steel is in the top drawer', 'doneBy': None, 'mins': 5})
    for id in [k for k in p['progress'] if k.startswith('wash:') and AS_PLANNED[k][0] == NOW]: del p['progress'][id]


def both_setups(*setups):
    def setup(doc, plan):
        for s in setups: s(doc, plan)
    return setup


def rehearse_at(minutes):
    def setup(doc, plan):
        next(p for p in doc['plans'] if p['id'] == plan)['rehearsalTime'] = minutes
    return setup


def taps(sel, n):
    def run(page):
        for _ in range(n):
            page.locator(sel).first.click()
            page.wait_for_timeout(100)
    return run


def later_then(at):
    """Puts Placido's question off, then moves the clock on to when he asks again."""
    def run(page):
        page.locator('[data-act=early][data-which=later]').click()
        page.clock.set_fixed_time(at)
        page.evaluate("window.dispatchEvent(new Event('resize'))")
        page.wait_for_timeout(300)
    return run


def tick_a_few(page):
    """The cook's own taps: two steps finished, one going.

    The clicks are sent straight to the stops, because the pinned top of Plan can cover a row."""
    for to in ('done', 'started', 'done'):
        page.locator(f'#dayRows .drow:is(.k-handsOn, .k-oven, .k-hob, .k-rest) {TO_DO} .stop[data-to={to}]:not([disabled])').first.dispatch_event('click')
        page.wait_for_timeout(100)


CABBAGE = 'Cabbage with pancetta and chestnuts'


TABLE, PIGS, PARBOIL = 'Lay the table', ('Pigs in blankets', 'Wrap in bacon'), ('Roast potatoes', 'Parboil')
WHERE = '25 Dec 13:20'

# The three stops of something that's to do or going, and a row of cook mode's list that's in neither the "To confirm"
# group nor late.
TO_DO, GOING = '.stops:has(.stop[data-to=notStarted][aria-pressed=true])', '.stops:has(.stop[data-to=started][aria-pressed=true])'
A_ROW = '.cklist:not(.toconfirm) .ckrow:not(.s-late)'
# The day the stops are shown on: ticked as planned until 12:45 and not since, so six jobs are not confirmed, four of
# them assumed finished; the table, said to be not started, is late. Then one job is set going (the first that's
# assumed started, by a tap on its dotted stop, so it's in view with the group), or one that's going is finished.
STOPS_DAY = dict(setup=the_day(TABLE, until=NOW - 35), at=ON_THE_DAY)
SET_GOING, SET_FINISHED = click('.cklist.toconfirm .ckrow .stop[data-to=started][aria-pressed=true]'), click(f'{A_ROW} {GOING} .stop[data-to=done]')

# Cook mode in each state of its now column. tests/browser/test_cook.py opens them too.
COOK = {
    'calm': (f'the calm day in real time, {WHERE}, everything due so far ticked', dict(setup=the_day(), at=ON_THE_DAY)),
    'queue': ('the same with a second job for any time and two kitchen jobs coming: the full card, the queue, the oven and wash-up line and "Any time"', dict(setup=both_setups(the_day(), another_any_time), at=ON_THE_DAY)),
    'queue-crowded': ('a crowded column: the broken box, three late jobs and the to-confirm band', dict(setup=the_day(PARBOIL, TABLE, PIGS, until=735), at=ON_THE_DAY)),
    'one-late': ('the same, with one late job: the late card', dict(setup=the_day(TABLE), at=ON_THE_DAY)),
    'two-late': ('the same, with two late jobs, a band each', dict(setup=the_day(TABLE, PIGS), at=ON_THE_DAY)),
    'broken-late-unconfirmed': ('broken, late and not confirmed together', dict(setup=the_day(PARBOIL, until=735), at=ON_THE_DAY)),
    'at-stake': ('nothing ticked all day, so the first card is a job with something at stake', dict(setup=ticked_until(0), at=ON_THE_DAY)),
    'placido': ('Placido\'s fix, previewed before it is applied', dict(setup=the_day(PARBOIL), at=ON_THE_DAY, act=click('[data-act=fixme]'))),
    'not-today': ('a plan for 27 Dec, seen on 14 Dec: ticks off', dict(plan='xmas-away')),
    'no-date': ('a plan with no date, on real time: "This is happening today" beside "Rehearse it"', dict(setup=no_date, at=ON_THE_DAY)),
    'rehearsal': ('mid-rehearsal at 13:20', dict(plan='mid')),
    'shelves': (f'a double oven with two shelf setups, {WHERE}: the shelves move between the turkey and the chestnuts', dict(setup=moving_shelves(), at=ON_THE_DAY)),
    'shelves-move': ('the same at 13:27, the turkey out: moving the shelves is due, and counted in the oven and wash-up line', dict(setup=moving_shelves(until=NOW + 7), at=ON_THE_DAY.replace(minute=27))),
    'grill-microwave': ('a grill bar and a microwave bar among oven and hob bars, 25 Dec 14:21', dict(setup=grilling(until=NOW + 61), at=ON_THE_DAY.replace(hour=14, minute=21))),
    'finish-planned': ('the calm day at 12:40 with the turkey in the oven: its "In the oven" card, as planned', dict(setup=the_day(until=NOON_40), at=AT_12_40)),
    'finish-early': ('the same after five taps on "− 5 mins": the card says 25 mins early, the row says "ready at about", and the bar ends at 13:00 over a ghost of the plan\'s',
                     dict(setup=the_day(until=NOON_40), at=AT_12_40, act=taps('.ckoven [data-act=finishstep][data-d="-1"]', 5))),
    'finish-foot': ('the same from the row: a tap on its ready time opens the finish-time line at the foot of the timeline',
                    dict(setup=finish_time(780, until=NOON_40), at=AT_12_40, act=click('.ckrow [data-act=finish]'))),
    'early-question': ('10:45 with the turkey\'s finish time set to 12:45, 40 mins early: Placido\'s question, with three answers',
                       dict(setup=finish_time(765, until=645), at=ON_THE_DAY.replace(hour=10, minute=45))),
    'early-again': ('the same after "Decide later", at 11:00: he asks again, with the last chance to serve 40 mins earlier',
                    dict(setup=finish_time(765, until=645), at=ON_THE_DAY.replace(hour=10, minute=45), act=later_then(ON_THE_DAY.replace(hour=11, minute=0)))),
    'early-cant': ('12:52 with the turkey\'s finish time set to 13:10: no other step can move earlier, so he says so, with "OK"',
                   dict(setup=finish_time(790, until=772), at=ON_THE_DAY.replace(hour=12, minute=52))),
    'microwave-next': ('the same at 16:21: a 5 minute microwave step is the first Next card', dict(setup=grilling(until=NOW + 181), at=ON_THE_DAY.replace(hour=16, minute=21))),
}


def cook(name, what, sizes=('1366',), **more):
    """Cook mode as the screen opens: it never needs more than the screen."""
    return Shot(f'cook-{name}', f'Cook mode, {what}.', hash='cook', sizes=sizes, full=False, opened=True, **more)


def shots():
    out = []
    for plan, slug in PLANS.items():
        ticks = plan != 'xmas-away'
        out += [
            Shot(f'plan-{slug}', f'Plan, {slug}: at rest (Show next 4 hours, by time).', plan=plan),
            Shot(f'plan-{slug}-whole-day', 'Plan: Show whole day.', plan=plan, act=click('[data-act=zoom][data-v=all]')),
            Shot(f'plan-{slug}-by-oven', 'Plan: Order by oven, as lanes.', plan=plan, act=click('[data-act=order][data-v=oven]')),
            Shot(f'plan-{slug}-key', 'Plan: the Key open, beside the timeline or above the axis.', plan=plan, act=click('[data-act=key]'), full=False),
            Shot(f'plan-{slug}-sheet', 'Plan: the first oven step\'s detail sheet.', plan=plan, act=tap('#dayRows .drow.k-oven .dmain'), full=False),
        ]
        if ticks:
            out.append(Shot(f'plan-{slug}-when', 'Plan: the "when" line, after a tap on a step\'s Finished stop.', plan=plan,
                            act=tap(f'#dayRows .drow:is(.k-handsOn, .k-oven, .k-hob, .k-rest) :is({TO_DO}, {GOING}) .stop[data-to=done]:not([disabled])'), full=False))
    out += [
        Shot('plan-calm-day-could-now', 'Calm day at 11:00: the Next strip with "could do".', full=False),
        Shot('plan-calm-day-early-windows', 'Calm day, Show whole day: early-window lines, with and without their caps.',
             act=both(click('[data-act=zoom][data-v=all]'), scroll_to('#dayRows .dwin')), full=False),
        Shot('plan-calm-day-sprouts', 'Calm day: the squeezed sprouts row ("Check this").', act=scroll_to('#dayRows .drow.s-worth'), full=False),
        Shot('plan-mid-rehearsal-started', 'Mid-rehearsal at 13:20: a started row.', plan='mid', act=scroll_to('#dayRows .drow.s-underway'), full=False),
        Shot('plan-mid-rehearsal-late', 'Mid-rehearsal at 13:20: a late row (Lay the table, a job).', plan='mid', act=scroll_to('#dayRows .drow.s-late'), full=False),
        Shot('plan-mid-rehearsal-done', 'Mid-rehearsal: a row the cook ticked done.', plan='mid', act=scroll_to('#dayRows .drow:has(.mark.m-done.on:not(.imp))'), full=False),
        Shot('plan-mid-rehearsal-assumed', 'Mid-rehearsal: rows assumed finished (dotted stops, faded).', plan='mid', act=scroll_to('#dayRows .drow:has(.mark.m-done.imp)'), full=False),
        Shot('plan-mid-rehearsal-overdue', 'Mid-rehearsal moved to 13:35: an overdue step (the turkey), which makes the main late, so it\'s broken.', plan='mid', setup=rehearse_at(815), act=scroll_to('#dayRows .drow.s-broken:has(.mark.m-started.on)'), full=False),
        Shot('plan-gone-wrong-fix-broken', 'It\'s all gone wrong: the broken box.', plan='wrong', full=False),
        Shot('plan-gone-wrong-fix-proposal', 'It\'s all gone wrong: Placido\'s proposal, in his speech bubble.', plan='wrong', act=click('[data-act=fixme]'), full=False),
        Shot('plan-gone-wrong-fix-done', 'It\'s all gone wrong: after Make it so, with the Undo line.', plan='wrong', act=click('[data-act=fixme]', click('[data-act=fixdo]'))),
        Shot('plan-real-time-on-the-day', 'Calm day in real time, 25 Dec 13:20: three stops set by hand, the rest not confirmed.', setup=real_time, at=ON_THE_DAY, act=tick_a_few),
        Shot('plan-real-time-another-day', 'Calm day in real time on 14 Dec 19:00: not this plan\'s day, ticks off.', setup=real_time),
        Shot('food-folded', 'Food: every item folded.', hash='food', setup=open_items()),
        Shot('food-single-part', 'Food: Roast potatoes open (one part: no tabs, only its rows).', hash='food', setup=open_items('Roast potatoes'),
             act=scroll_to('.dish.open'), full=False),
        Shot('food-cabbage-sticky', 'Food: the cabbage open, scrolled so its header is pinned over its rows.', hash='food', setup=open_items(CABBAGE),
             act=scroll_to('.dish.open .pfoot', 140), full=False),
        Shot('food-cabbage-open', 'Food: the cabbage open, whole page.', hash='food', setup=open_items(CABBAGE)),
        Shot('food-step-editor', 'Food: a step editor open (the chestnuts\' roast).', hash='food', setup=open_items(CABBAGE),
             act=both(click('.dish.open .prow:not(.pabout)'), scroll_to('.dish.open')), full=False),
        Shot('food-part-about', 'Food: "About the chestnuts" open, with the arrows that move the part.', hash='food', setup=open_items(CABBAGE),
             act=both(click('.dish.open .prow.pabout'), scroll_to('.dish.open')), full=False),
        Shot('food-finishing-tab', 'Food: the cabbage\'s last tab, "Finish and serve".', hash='food', setup=open_items(CABBAGE),
             act=both(click('.dish.open .ptabw:last-child [role=tab]'), scroll_to('.dish.open')), full=False),
        Shot('food-jobs', 'Food: the table of table and drinks jobs.', hash='food', setup=open_items(), act=scroll_to('.jobs', 80), full=False),
        Shot('food-pinned', 'Food after Keep it here on the turkey: the verdict names the pinned step and offers to unpin it.',
             act=click('#dayRows .drow.k-oven .dmain', both(click('[data-act=pin]'), lambda p: p.evaluate("location.hash = '#food'"), lambda p: p.wait_for_timeout(200))),
             full=False),
        Shot('food-fix-box','Food on It\'s all gone wrong: Placido\'s verdict and the broken box.', hash='food', plan='wrong', setup=open_items(), full=False),
        Shot('food-confirm-removal', 'Food: the Remove / Keep it box for a step.', hash='food', setup=open_items(CABBAGE),
             act=click('.dish.open .prow:not(.pabout)', click('.editor [data-act=del][data-kind=step]')), full=False),
        Shot('kitchen-home', 'Kitchen: Home kitchen selected, its ovens folded.', hash='kitchen', setup=lambda d, p: d['ui'].update(kitchenShown='home')),
        Shot('kitchen-away', 'Kitchen: Other kitchen selected.', hash='kitchen', setup=lambda d, p: d['ui'].update(kitchenShown='away')),
        Shot('kitchen-oven', 'Kitchen: an oven open, with its one setup\'s picture and its shelves.', hash='kitchen', setup=lambda d, p: d['ui'].update(kitchenShown='home'),
             act=both(click('[data-act=oventoggle][data-id=single]'), scroll_to('.oven.open')), full=False),
        Shot('kitchen-setups', 'Kitchen: an oven with two shelf setups, their pictures as tabs.', hash='kitchen', setup=moving_shelves(), at=ON_THE_DAY,
             act=both(click('[data-act=oventoggle][data-id=double]'), scroll_to('.oven.open')), full=False),
        Shot('kitchen-add-setup', 'Kitchen: the question a new shelf setup starts with.', hash='kitchen', setup=moving_shelves(), at=ON_THE_DAY,
             act=both(click('[data-act=oventoggle][data-id=double]'), click('.oven.open [data-act=asksetup]'), scroll_to('.oven.open')), full=False),
        Shot('plan-shelves-by-oven', 'Plan, ordered by oven, with a double oven whose shelves move.', setup=moving_shelves(), at=ON_THE_DAY, act=click('[data-act=order][data-v=oven]', click('[data-act=zoom][data-v=all]'))),
        Shot('plan-oven-sheet', 'Plan, ordered by oven: an oven\'s sheet, with its shelf and heat rows, each with its stops.', setup=moving_shelves(), at=ON_THE_DAY,
             act=both(click('[data-act=order][data-v=oven]'), click('.lanes button.llabel')), full=False),
        Shot('plan-step-sheet', 'Plan, ordered by oven: a step\'s sheet, which starts with its row and its stops, with their words.', setup=moving_shelves(), at=ON_THE_DAY,
             act=both(click('[data-act=order][data-v=oven]'), click('.lanes .lbar.k-oven')), full=False),
        Shot('kitchen-grill-microwave', 'Kitchen: an oven that roasts, grills and microwaves at 800 W.', hash='kitchen', setup=grilling(ticked=False),
             act=both(click('[data-act=oventoggle][data-id=single]'), scroll_to('.oven.open')), full=False),
        Shot('food-step-grill', 'Food: the step editor for a grill step (the pigs in blankets).', hash='food', setup=both_setups(grilling(ticked=False), open_items('Pigs in blankets')),
             act=both(click('.dish.open .prow:has(.k-grill)'), scroll_to('.dish.open')), full=False),
        Shot('food-step-hob', 'Food: the step editor for a hob step, its zone and its pan left to Placido (the roast potatoes\' parboil).', hash='food',
             setup=both_setups(pan_left_to_placido, open_items('Roast potatoes')), act=both(click('.dish.open .prow:has(.k-hob)'), scroll_to('.dish.open')), full=False),
        Shot('food-step-microwave', 'Food: the step editor for a microwave step (reheating the bread sauce).', hash='food', setup=both_setups(grilling(ticked=False), open_items('Bread sauce')),
             act=both(click('.dish.open .prow:has(.k-microwave)'), scroll_to('.dish.open')), full=False),
        Shot('plan-grill-microwave-key', 'Plan: the Key, with the grill and microwave bars.', setup=grilling(ticked=False), act=click('[data-act=key]'), full=False),
        Shot('plan-grill-microwave-by-oven', 'Plan, ordered by oven: grill and microwave bars in their oven’s lane.', setup=grilling(ticked=False), act=click('[data-act=order][data-v=oven]', click('[data-act=zoom][data-v=all]'))),
        Shot('kitchen-kit', 'Kitchen: the kit, one table grouped by type.', hash='kitchen', act=scroll_to('.kithead'), full=False),
        Shot('kitchen-kit-frying-pan', 'Kitchen: the kit with a frying pan, in its own group after Pans.', hash='kitchen', setup=a_frying_pan, act=scroll_to('.kittbl tbody:last-of-type', 300), full=False),
        Shot('kitchen-kit-twice', 'Kitchen: the same tin twice, asked about above the kit.', hash='kitchen', setup=same_tin_twice, act=scroll_to('.kithead'), full=False),
        Shot('backup', 'Save, with no copy yet.', hash='backup'),
        Shot('backup-copied', 'Save, just after "Download a copy": when the last copy was, and that nothing has changed since.', hash='backup', act=click('[data-act=download]')),
        Shot('backup-added', 'Save, after adding the example to a browser that already has a changed copy of it.', hash='backup',
             act=click('[data-act=example]'), setup=lambda d, p: d['plans'][0]['courses'][0].update(servedAt='15:00')),
        Shot('backup-paste', 'Save, with "Paste JSON instead" open and something refused.', hash='backup',
             act=both(click('[data-act=paste]'), lambda page: page.locator('#importBox').fill('not a saved plan'), click('[data-act=import]'))),
        Shot('backup-unreadable', 'Save, with saved data that can’t be read: Placido’s bubble above the blocks.', hash='backup', unreadable=True),
        Shot('notice-unreadable', 'Food, with saved data that can’t be read: the notice, which points at Save.', hash='food', unreadable=True, full=False),
        Shot('first-visit', 'A fresh browser with no page in its address: the first visit.', hash='', seed=False),
        Shot('fresh-plan', 'A fresh browser: the starter plan on Plan.', seed=False),
        Shot('fresh-food', 'A fresh browser: the starter plan on Food.', hash='food', seed=False),
        Shot('kitchen-sink', 'Every component in every state (kitchen-sink.html).', hash='', page='kitchen-sink.html'),
    ]
    wide = {'broken-late-unconfirmed': ('1366', '1024', '390'), 'queue': ('1366', '1180', '1024', '820', '390')}
    out += [cook(name, what, sizes=wide.get(name, ('1366',)), **more) for name, (what, more) in COOK.items()]
    out += [
        cook('gone-wrong', 'it\'s all gone wrong at 13:40, the board\'s own example', plan='wrong'),
        cook('gone-wrong-placido', 'the same, with Placido\'s fix previewed', plan='wrong', act=click('[data-act=fixme]')),
        cook('gone-wrong-fixed', 'the same, after Make it so: the Undo line, and "Was" on what moved', plan='wrong', act=click('[data-act=fixme]', click('[data-act=fixdo]'))),
        cook('caught-up', 'after "Yes, all 18 went to plan": the group holds still while its Undo shows', setup=ticked_until(0), at=ON_THE_DAY, act=click('[data-act=confirmall]')),
        cook('stops', 'the three stops: six jobs to confirm, four of them assumed finished, one late, and one just set going, with the "when" line',
             sizes=('1366', '1180', '1024', '820', '390'), **STOPS_DAY, act=SET_GOING),
        cook('to-confirm', 'the "To confirm" group as cook mode opens, with nothing tapped', sizes=('1366', '390'), **STOPS_DAY),
        cook('to-confirm-ten', 'the "To confirm" group with ten jobs in it', sizes=('1366', '390'), setup=the_day(TABLE, until=NOW - 50), at=ON_THE_DAY),
        cook('when-finished', 'the "when" line after a tap on Finished', sizes=('1366', '390'), **STOPS_DAY, act=SET_FINISHED),
        cook('when-link', 'the "when" line again, from the time in a row that\'s going', sizes=('1366', '390'), **STOPS_DAY, act=click(f'{A_ROW} .whenlink')),
        cook('when-earlier', 'the "when" line after "15 mins earlier": no "as planned" once the time is before the plan\'s', **STOPS_DAY,
             act=both(SET_GOING, click('#cookLast [data-act=whenback][data-d="15"]'))),
        cook('card-going', 'a Next card just set going, held in its place', setup=the_day(), at=ON_THE_DAY, act=click(f'.ckcard {TO_DO}:not(.two) .stop[data-to=started]')),
        cook('card-no-length', 'a Next card for a job with no length, just set finished: two stops', setup=moving_shelves(until=NOW + 7), at=ON_THE_DAY.replace(minute=27),
             act=click('.ckcard .stops.two .stop[data-to=done]')),
        cook('stops-step-sheet', 'the sheet of a step that\'s not confirmed: its stops, with their words, under its title', sizes=('1366', '390'), **STOPS_DAY,
             act=click('.cklist.toconfirm .ckrow:is(.k-oven, .k-hob) .ckopen')),
        cook('stops-job-sheet', 'the sheet of a table or drinks job that\'s not confirmed, with the same stops', **STOPS_DAY, act=click('.cklist.toconfirm .ckrow.k-job .ckopen')),
        cook('any-time-panel', 'the any-time panel, open over the lower part of the column', sizes=('1366', '390'), **COOK['queue'][1], act=click('[data-act=anytime]')),
        cook('any-time-sheet', 'the sheet of a job for any time, from its name in the panel', **COOK['queue'][1], act=click('[data-act=anytime]', click('.anyopen'))),
        cook('kitchen-sheet', 'the sheet the oven and wash-up line opens: its jobs as rows, each with its stops', **COOK['queue'][1], act=click('.ckmore')),
        cook('fold-open', 'the fold opened in place', plan='mid', act=click('[data-act=fold]')),
        cook('step-sheet', 'a step\'s sheet over the timeline, the column still in view', plan='mid', act=click('.ckrow.k-oven .ckopen')),
        cook('clash-sheet', 'the sheet that lists what\'s broken', plan='wrong', act=click('[data-act=clashes]')),
        cook('shelves-sheet', 'the sheet for a row that moves an oven\'s shelves', setup=moving_shelves(), at=ON_THE_DAY, act=click('.ckrow.k-setup .ckopen')),
        cook('key', 'the Key, as a sheet over the timeline', plan='mid', sizes=('1366', '390'), act=click('[data-act=cookkey]')),
    ]
    out += [
        Shot('plan-stops', 'Plan, ordered by time, on the same day as cook-stops: the stops on each row and in the Next strip, and the late band.', sizes=('1366', '820', '390'), **STOPS_DAY),
        Shot('plan-stops-when', 'Plan: the "when" line after a tap on a row\'s Going stop.', sizes=('1366', '390'), **STOPS_DAY, full=False,
             act=tap(f'#dayRows .drow:is(.k-handsOn, .k-oven, .k-hob, .k-rest) {TO_DO} .stop[data-to=started]')),
        Shot('plan-stops-step-sheet', 'Plan: the sheet of a step that\'s not confirmed, its stops with their words.', sizes=('1366', '390'), **STOPS_DAY, full=False,
             act=tap('#dayRows .drow:is(.k-oven, .k-hob):has(.mark.imp) .dmain')),
        Shot('plan-stops-job-sheet', 'Plan: the sheet of a table or drinks job, its stops with their words.', sizes=('1366', '390'), **STOPS_DAY, full=False, act=tap('#dayRows .drow.k-job .dmain')),
        Shot('plan-stops-oven-sheet', 'Plan, ordered by oven: an oven\'s sheet on the day, each row with its stops, some dotted.', sizes=('1366', '390'), **STOPS_DAY, full=False,
             act=both(click('[data-act=order][data-v=oven]'), click('.lanes button.llabel'))),
        Shot('plan-stops-key', 'Plan: the Key, with the three stops in each look.', sizes=('1366', '390'), **STOPS_DAY, full=False, act=click('[data-act=key]')),
    ]
    out += [Shot('plan-late-step', 'Plan, mid-rehearsal at 13:20: the row of a step marked as not started after its time (the roast potatoes).', plan='mid',
                 setup=forgotten_step('Roast potatoes', 'oven'), act=scroll_to('#dayRows .drow.s-late.k-oven'), full=False)]
    for state in ('hover', 'focus-visible'):
        out += [
            Shot(f'forced-{state}-plan-calm-day', f'Plan, calm day: every link, button and input forced {state}.', force=state, sizes=('1366', '390')),
            Shot(f'forced-{state}-cook-mid-rehearsal', f'Cook mode, mid-rehearsal: everything forced {state}.', hash='cook', plan='mid', force=state, sizes=('1366', '390'), full=False),
            Shot(f'forced-{state}-food-cabbage', f'Food, the cabbage open: everything forced {state}.', hash='food', setup=open_items(CABBAGE), force=state, sizes=('1366', '390')),
        ]
    return out


# ---------- serving it as deployed ----------

def stage():
    workflow = (ROOT / '.github/workflows/pages.yml').read_text()
    paths = re.search(r'for path in ([^;]+);', workflow).group(1).split()
    site = STAGE / 'mise-en-placid'
    shutil.rmtree(STAGE, ignore_errors=True)
    site.mkdir(parents=True)
    for p in paths + ['kitchen-sink.html']:
        src = ROOT / p
        if src.is_dir(): shutil.copytree(src, site / p)
        elif src.is_file(): shutil.copy2(src, site / p)
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = functools.partial(Quiet, directory=str(STAGE))
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f'http://127.0.0.1:{server.server_address[1]}/mise-en-placid/'


def example_doc(browser, base):
    page = browser.new_page()
    page.goto(base + 'kitchen-sink.html')
    text = page.evaluate("""async () => {
        const { load, serialize } = await import('./js/model/store.js');
        return serialize(load(await (await fetch('js/data/christmas-example.json')).text()));
    }""")
    times = """async (text) => {
        const { compute } = await import('./js/model/compute.js');
        const doc = JSON.parse(text), plan = doc.plans.find((p) => p.id === 'calm');
        plan.rehearsalTime = null;
        const P = compute(doc, plan, { today: '', minutes: 0 });
        return [Object.fromEntries([...P.blocks.map((b) => [b.step.id, [b.start, b.end]]), ...P.jobs.filter((j) => !j.any).map((j) => [j.job.id, [j.start, j.end]]),
            ...[...P.extras, ...P.reminders].map((x) => [x.id, [x.at, x.at]])]), P.picks];
    }"""
    planned, placed = page.evaluate(times, text)
    AS_PLANNED.update(planned)
    PLACED.update(placed)
    grilled = json.loads(text)
    grill_and_microwave(grilled)
    planned, placed = page.evaluate(times, json.dumps(grilled))
    GRILL_PLANNED.update(planned)
    GRILL_PLACED.update(placed)
    page.close()
    return json.loads(text)


# ---------- taking one ----------

def take(browser, base, doc, shot, size, scheme):
    w, h = SIZES[size]
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=DENSITY, color_scheme=scheme, reduced_motion='reduce',
                              timezone_id='Europe/London', locale='en-GB', service_workers='block')
    seed = ''
    if shot.seed:
        d = copy.deepcopy(doc)
        d['currentPlanId'] = shot.plan
        if shot.setup: shot.setup(d, shot.plan)
        # Saved data that can't be read: the same document, cut short.
        saved = json.dumps(d)[:-400] if shot.unreadable else json.dumps(d)
        seed = f'localStorage.setItem({json.dumps(STORAGE_KEY)}, {json.dumps(saved)});'
    ctx.add_init_script(f"""if (!sessionStorage.getItem('seeded')) {{
        sessionStorage.setItem('seeded', '1'); localStorage.clear(); {seed}
        localStorage.setItem({json.dumps(THEME_KEY)}, {json.dumps(scheme)});
    }}""")
    # Not every engine here can keep a screen on, and cook mode says so when it can't. An iPad can.
    ctx.add_init_script("Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => Object.assign(new EventTarget(), { release: async () => {} }) } })")
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.clock.set_fixed_time(shot.at)
    page.goto(base + shot.page + (f'#{shot.hash}' if shot.hash else ''))
    if shot.page == 'kitchen-sink.html': page.wait_for_selector('html[data-sink-ready]')
    else: page.wait_for_selector('main > section:not([hidden])')
    page.add_style_tag(content=STILL)
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(150)
    if shot.act: shot.act(page)
    if shot.force: force(ctx, page, shot.force)
    page.evaluate('document.fonts.ready')
    # The kitchen sink is laid out for 1366 px and runs off the side of anything narrower: only the app is held to this.
    if shot.page == 'index.html' and page.evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth'): errors.append('the page scrolls sideways')
    if shot.full:
        # A full-page capture of a scrolled page draws the sticky strip part-way down, over a blank top.
        page.evaluate('window.scrollTo(0, 0)')
        page.wait_for_timeout(100)
    path = OUT / f'{shot.name}-{size}-{scheme}.png'
    for old in OUT.glob(f'{path.stem}-part*.png'): old.unlink()
    tall = page.evaluate('document.documentElement.scrollHeight') if shot.full else 0
    if tall > TALLEST:
        path.unlink(missing_ok=True)
        for n, y in enumerate(range(0, tall, TALLEST), 1):
            page.screenshot(path=str(path.with_name(f'{path.stem}-part{n}.png')), full_page=True,
                            clip={'x': 0, 'y': y, 'width': w, 'height': min(TALLEST, tall - y)})
    else:
        page.screenshot(path=str(path), full_page=shot.full)
    ctx.close()
    return errors


def derive(browser, path, size, glance=True):
    """The colour-blind and glance versions of a shot, made from its picture."""
    w = SIZES[size][0]
    image = 'data:image/png;base64,' + base64.b64encode(path.read_bytes()).decode()
    def save(name, width, density, style='', before=''):
        page = browser.new_page(viewport={'width': width, 'height': 300}, device_scale_factor=density)
        page.set_content(f'<body style="margin:0">{before}<img src="{image}" style="display:block;width:{width}px;{style}">')
        page.evaluate("document.querySelector('img').decode()")
        page.screenshot(path=str(path.with_name(f'{path.stem}-{name}.png')), full_page=True)
        page.close()
    for name, matrix in COLOUR_BLIND.items():
        values = ' '.join(f'{r} {g} {b} 0 0' for r, g, b in matrix) + ' 0 0 0 1 0'
        save(name, w, DENSITY, 'filter:url(#eyes)', '<svg width="0" height="0" style="position:absolute">'
             f'<filter id="eyes" color-interpolation-filters="linearRGB"><feColorMatrix values="{values}"/></filter></svg>')
    if glance: save('glance', round(w / 3), 1)


def force(ctx, page, state):
    cdp = ctx.new_cdp_session(page)
    cdp.send('DOM.enable')
    cdp.send('CSS.enable')
    root = cdp.send('DOM.getDocument', {'depth': -1})['root']['nodeId']
    ids = cdp.send('DOM.querySelectorAll', {'nodeId': root, 'selector': 'a, button, input, select, textarea'})['nodeIds']
    classes = ['hover'] if state == 'hover' else ['focus', 'focus-visible']
    for node in ids: cdp.send('CSS.forcePseudoState', {'nodeId': node, 'forcedPseudoClasses': classes})
    page.wait_for_timeout(100)


# ---------- the manifest's table ----------

def table(all_shots):
    rows = ['| Shot | Sizes | Engine | Full page | What it is for |', '|---|---|---|---|---|']
    for s in all_shots:
        rows.append(f'| `{s.name}-<size>-<scheme>.png` | {", ".join(s.sizes)} | {"Chromium" if s.force else "WebKit"} | {"yes" if s.full else "as it opens" if s.opened else "viewport"} | {s.why} |')
    return '\n'.join(rows)


def write_manifest(all_shots):
    path = OUT / 'MANIFEST.md'
    text = path.read_text()
    start, end = '<!-- shots:start -->', '<!-- shots:end -->'
    text = text[:text.index(start) + len(start)] + '\n' + table(all_shots) + '\n' + text[text.index(end):]
    path.write_text(text)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--list', action='store_true')
    args = ap.parse_args()
    all_shots = shots()
    if args.list:
        print(table(all_shots))
        return
    write_manifest(all_shots)
    todo = [s for s in all_shots if args.only in s.name]
    server, base = stage()
    failed = []
    with sync_playwright() as pw:
        engines = {'webkit': pw.webkit.launch(), 'chromium': pw.chromium.launch()}
        doc = example_doc(engines['webkit'], base)
        for n, shot in enumerate(todo, 1):
            for size in shot.sizes:
                for scheme in SCHEMES:
                    try:
                        errors = take(engines['chromium' if shot.force else 'webkit'], base, doc, shot, size, scheme)
                        if shot.name.startswith(('cook-', 'plan-', 'food-', 'kitchen-', 'backup')):
                            whole = OUT / f'{shot.name}-{size}-{scheme}.png'
                            parts = [whole] if whole.exists() else sorted(OUT.glob(f'{whole.stem}-part[0-9].png'))
                            for part in parts: derive(engines['chromium'], part, size)
                        if errors: failed.append(f'{shot.name}-{size}-{scheme}: page error {errors[0]}')
                    except Exception as e:  # one broken shot must not lose the rest
                        failed.append(f'{shot.name}-{size}-{scheme}: {str(e).splitlines()[0]}')
            print(f'[{n}/{len(todo)}] {shot.name}', flush=True)
        for b in engines.values(): b.close()
    server.shutdown()
    shutil.make_archive(str(ROOT / 'screenshots'), 'zip', OUT)
    print(f'{len(list(OUT.glob("*.png")))} shots in screenshots/, zipped to screenshots.zip')
    if failed:
        print('FAILED:\n  ' + '\n  '.join(failed))
        sys.exit(1)


if __name__ == '__main__':
    main()
