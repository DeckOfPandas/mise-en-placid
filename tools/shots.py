#!/usr/bin/env python3
"""The screenshot set for a design and interaction review. Dev only: CI never runs it.

    python3 tools/shots.py                 every shot, then screenshots.zip
    python3 tools/shots.py --only food     shots whose name contains "food"
    python3 tools/shots.py --list          print the shot table and take nothing

It stages the files .github/workflows/pages.yml publishes (plus kitchen-sink.html) under
/mise-en-placid/, serves them on a free port, and seeds every shot from the Christmas example.
The clock is fixed (Playwright's clock API), fonts are waited for, and animation is off.
Main shots use WebKit, the engine nearest Safari; the forced hover and focus-visible variants
use Chromium, because CSS.forcePseudoState is a Chromium DevTools call.
Writes screenshots/*.png (gitignored), rewrites the shot table in screenshots/MANIFEST.md,
and zips the folder to screenshots.zip.
"""
import argparse, copy, functools, http.server, json, re, shutil, sys, threading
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
SIZES = {'1366': (1366, 1024), '1024': (1024, 1366), '390': (390, 844)}
SCHEMES = ('light', 'dark')
STORAGE_KEY, THEME_KEY = 'mise-en-placid', 'mise-en-placid.theme'
PLANS = {'calm': 'calm-day', 'mid': 'mid-rehearsal', 'wrong': 'gone-wrong', 'xmas-away': 'christmas-away'}
STILL = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }'


# ---------- what to shoot ----------

class Shot:
    def __init__(self, name, why, hash='plan', plan='calm', at=ANOTHER_DAY, setup=None, act=None,
                 sizes=tuple(SIZES), full=True, seed=True, page='index.html', force=None):
        self.name, self.why, self.hash, self.plan, self.at = name, why, hash, plan, at
        self.setup, self.act, self.sizes, self.full, self.seed, self.page, self.force = setup, act, sizes, full, seed, page, force


def click(sel, then=None):
    def run(page):
        page.locator(sel).first.click()
        page.wait_for_timeout(150)
        if then: then(page)
    return run


def scroll_to(sel, above=0):
    """For a viewport shot: put sel at the top, below the sticky strip on Plan or the item header on Food."""
    def run(page):
        page.locator(sel).first.wait_for()
        page.evaluate("""([sel, above]) => {
            const el = document.querySelector(sel), sticky = document.querySelector('#v-plan:not([hidden]) .daytop');
            const top = el.getBoundingClientRect().top + scrollY - (sticky ? sticky.offsetHeight : 0) - above - 8;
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


def rehearse_at(minutes):
    def setup(doc, plan):
        next(p for p in doc['plans'] if p['id'] == plan)['rehearsalTime'] = minutes
    return setup


def tick_a_few(page):
    """The cook's own ticks: two steps done, one started."""
    for taps in (2, 1, 2):
        page.locator('#dayRows .tick.t-notStarted:not([disabled])').first.click()
        if taps == 2:
            page.wait_for_timeout(100)
            page.locator('#dayRows .tick.t-started:not(.imp):not([disabled])').last.click()
        page.wait_for_timeout(100)


CABBAGE = 'Cabbage with pancetta and chestnuts'


def shots():
    out = []
    for plan, slug in PLANS.items():
        ticks = plan != 'xmas-away'
        out += [
            Shot(f'plan-{slug}', f'Plan, {slug}: at rest (Next 4 hours, by time).', plan=plan),
            Shot(f'plan-{slug}-whole-day', 'Plan: Whole day.', plan=plan, act=click('[data-act=zoom][data-v=all]')),
            Shot(f'plan-{slug}-by-oven', 'Plan: Order by oven.', plan=plan, act=click('[data-act=order][data-v=oven]')),
            Shot(f'plan-{slug}-key', 'Plan: the Key open.', plan=plan, act=click('[data-act=key]'), full=False),
            Shot(f'plan-{slug}-sheet', 'Plan: the first oven step\'s detail sheet.', plan=plan, act=click('#dayRows .drow.k-oven .dmain'), full=False),
        ]
        if ticks:
            out.append(Shot(f'plan-{slug}-tick-box', 'Plan: the tick "done" box, from tapping a done step.', plan=plan,
                            act=click('#dayRows .tick.t-done:not([disabled])'), full=False))
        out += [Shot(f'cook-{slug}', f'Cook mode, {slug}.', hash='cook', plan=plan, sizes=('1366', '1024'))]
    out += [
        Shot('plan-calm-day-could-now', 'Calm day at 11:00: the Next strip with "Could do now".', full=False),
        Shot('plan-calm-day-early-windows', 'Calm day, Whole day: early-window lines, with and without their caps.',
             act=both(click('[data-act=zoom][data-v=all]'), scroll_to('#dayRows .dwin')), full=False),
        Shot('plan-calm-day-sprouts', 'Calm day: the squeezed sprouts row (worth a look, dashed outline).', act=scroll_to('#dayRows .drow.warn'), full=False),
        Shot('plan-mid-rehearsal-started', 'Mid-rehearsal at 13:20: a started row.', plan='mid', act=scroll_to('#dayRows .drow.cur'), full=False),
        Shot('plan-mid-rehearsal-late', 'Mid-rehearsal at 13:20: a late row (Lay the table, a job).', plan='mid', act=scroll_to('#dayRows .drow.late'), full=False),
        Shot('plan-mid-rehearsal-done', 'Mid-rehearsal: a row the cook ticked done.', plan='mid', act=scroll_to('#dayRows .drow:has(.t-done:not(.imp))'), full=False),
        Shot('plan-mid-rehearsal-assumed', 'Mid-rehearsal: rows assumed done (dotted ticks, faded).', plan='mid', act=scroll_to('#dayRows .drow:has(.tick.imp)'), full=False),
        Shot('plan-mid-rehearsal-overdue', 'Mid-rehearsal moved to 13:35: an overdue step (the turkey).', plan='mid', setup=rehearse_at(815), act=scroll_to('#dayRows .drow.late:has(.t-started)'), full=False),
        Shot('plan-gone-wrong-fix-broken', 'It\'s all gone wrong: the pink fix box.', plan='wrong', full=False),
        Shot('plan-gone-wrong-fix-proposal', 'It\'s all gone wrong: Placido\'s blue proposal.', plan='wrong', act=click('[data-act=fixme]'), full=False),
        Shot('plan-gone-wrong-fix-done', 'It\'s all gone wrong: after Do it.', plan='wrong', act=click('[data-act=fixme]', click('[data-act=fixdo]'))),
        Shot('plan-real-time-on-the-day', 'Calm day in real time, 25 Dec 13:20, with three real ticks.', setup=real_time, at=ON_THE_DAY, act=tick_a_few),
        Shot('plan-real-time-another-day', 'Calm day in real time on 14 Dec 19:00: not this plan\'s day, ticks off.', setup=real_time),
        Shot('food-folded', 'Food: every item folded.', hash='food', setup=open_items()),
        Shot('food-single-part', 'Food: Roast potatoes open (one part, plain "Steps" tag).', hash='food', setup=open_items('Roast potatoes'),
             act=scroll_to('.dish.open'), full=False),
        Shot('food-cabbage-sticky', 'Food: the cabbage open, scrolled so the item and part headers are pinned.', hash='food', setup=open_items(CABBAGE),
             act=scroll_to('.dish.open .part:nth-of-type(2) .holdline', 140), full=False),
        Shot('food-cabbage-open', 'Food: the cabbage open, whole page.', hash='food', setup=open_items(CABBAGE)),
        Shot('food-step-editor', 'Food: a step editor open (the chestnuts\' roast).', hash='food', setup=open_items(CABBAGE),
             act=both(click('.dish.open .sline'), scroll_to('li.open', 150)), full=False),
        Shot('food-finishing-card', 'Food: the cabbage\'s finishing card.', hash='food', setup=open_items(CABBAGE), act=scroll_to('.part.fin', 80), full=False),
        Shot('food-pinned', 'Food after Keep it here on the turkey: the verdict counts a pin and offers Let Placido choose everything.',
             act=click('#dayRows .drow.k-oven .dmain', both(click('[data-act=pin]'), lambda p: p.evaluate("location.hash = '#food'"), lambda p: p.wait_for_timeout(200))),
             full=False),
        Shot('food-fix-box','Food on It\'s all gone wrong: Placido\'s verdict and the fix box.', hash='food', plan='wrong', setup=open_items(), full=False),
        Shot('food-confirm-removal', 'Food: the Remove / Keep it box for a step.', hash='food', setup=open_items(CABBAGE),
             act=click('.dish.open .sline', click('li.open [data-act=del]')), full=False),
        Shot('kitchen-home', 'Kitchen: Home kitchen selected.', hash='kitchen', setup=lambda d, p: d['ui'].update(kitchenShown='home')),
        Shot('kitchen-away', 'Kitchen: Other kitchen selected.', hash='kitchen', setup=lambda d, p: d['ui'].update(kitchenShown='away')),
        Shot('kitchen-oven', 'Kitchen: an oven with its shelves.', hash='kitchen', setup=lambda d, p: d['ui'].update(kitchenShown='home'), act=scroll_to('.oven'), full=False),
        Shot('kitchen-kit', 'Kitchen: the kit list.', hash='kitchen', act=scroll_to('.kit-title'), full=False),
        Shot('save-and-load', 'The Save and load box.', act=click('[data-act=data]'), full=False),
        Shot('fresh-plan', 'A fresh browser: the starter plan on Plan.', seed=False),
        Shot('fresh-food', 'A fresh browser: the starter plan on Food.', hash='food', seed=False),
        Shot('kitchen-sink', 'Every component in every state (kitchen-sink.html).', hash='', page='kitchen-sink.html'),
    ]
    for state in ('hover', 'focus-visible'):
        out += [
            Shot(f'forced-{state}-plan-calm-day', f'Plan, calm day: every link, button and input forced {state}.', force=state, sizes=('1366', '390')),
            Shot(f'forced-{state}-cook-mid-rehearsal', f'Cook mode, mid-rehearsal: everything forced {state}.', hash='cook', plan='mid', force=state, sizes=('1366', '390')),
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
    page.close()
    return json.loads(text)


# ---------- taking one ----------

def take(browser, base, doc, shot, size, scheme):
    w, h = SIZES[size]
    ctx = browser.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme, reduced_motion='reduce',
                              timezone_id='Europe/London', locale='en-GB', service_workers='block')
    seed = ''
    if shot.seed:
        d = copy.deepcopy(doc)
        d['currentPlanId'] = shot.plan
        if shot.setup: shot.setup(d, shot.plan)
        seed = f'localStorage.setItem({json.dumps(STORAGE_KEY)}, {json.dumps(json.dumps(d))});'
    ctx.add_init_script(f"""if (!sessionStorage.getItem('seeded')) {{
        sessionStorage.setItem('seeded', '1'); localStorage.clear(); {seed}
        localStorage.setItem({json.dumps(THEME_KEY)}, {json.dumps(scheme)});
    }}""")
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.clock.set_fixed_time(shot.at)
    page.goto(base + shot.page + (f'#{shot.hash}' if shot.hash else ''))
    if shot.page == 'kitchen-sink.html': page.wait_for_selector('html[data-sink-ready]')
    else: page.wait_for_selector('main .view:not([hidden])')
    page.add_style_tag(content=STILL)
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(150)
    if shot.act: shot.act(page)
    if shot.force: force(ctx, page, shot.force)
    page.evaluate('document.fonts.ready')
    if shot.full:
        # A full-page capture of a scrolled page draws the sticky strip part-way down, over a blank top.
        page.evaluate('window.scrollTo(0, 0)')
        page.wait_for_timeout(100)
    path = OUT / f'{shot.name}-{size}-{scheme}.png'
    page.screenshot(path=str(path), full_page=shot.full)
    ctx.close()
    return errors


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
        rows.append(f'| `{s.name}-<size>-<scheme>.png` | {", ".join(s.sizes)} | {"Chromium" if s.force else "WebKit"} | {"yes" if s.full else "viewport"} | {s.why} |')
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
