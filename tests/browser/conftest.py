"""The app in a real browser, for what Node can't reach: typing, focus, storage events and the service worker.

Runs in WebKit (the engine nearest Safari) and Chromium. Needs Playwright, which the container has
(WITH_PLAYWRIGHT=1). CI runs only the Node tests.

    python3 -m pytest tests/browser -n 8                    all of it, eight at a time
    python3 -m pytest tests/browser/test_cook.py --engine webkit   one file in one engine, while working
    python3 -m pytest tests/browser -n 8 --lf               only what failed last time

A test marked `webkit_only` is a sweep that runs in WebKit alone.

Every test has its own context, server port and temp folder, so they run side by side: keep it so.
"""
import copy
import functools
import http.server
import json
import re
import threading
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

sync_api = pytest.importorskip('playwright.sync_api')

ROOT = Path(__file__).resolve().parents[2]
KEY = 'mise-en-placid'
LONDON = ZoneInfo('Europe/London')
ON_THE_DAY = datetime(2026, 12, 25, 13, 20, tzinfo=LONDON)
ANOTHER_DAY = datetime(2026, 12, 14, 19, 0, tzinfo=LONDON)
# The longest a run of these may take, in minutes, before it says so: one foreground command's worth.
BUDGET = 10
STARTED = time.monotonic()


def count_compute(context):
    """Serves js/model/compute.js with compute() counting its calls in globalThis.worked. It finds the function by its
    name, whatever options it takes."""
    source = (ROOT / 'js/model/compute.js').read_text()
    heads = re.findall(r'^export function compute\(.*\) \{$', source, flags=re.M)
    assert len(heads) == 1, heads
    body = source.replace(heads[0], heads[0] + ' globalThis.worked = (globalThis.worked || 0) + 1;')
    context.route('**/js/model/compute.js', lambda r: r.fulfill(body=body, content_type='text/javascript'))


def pytest_configure(config):
    config.addinivalue_line('markers', 'webkit_only: a sweep over many sizes whose sums are the same in any engine. It runs in WebKit, the engine '
                            'nearest Safari, and is left out of Chromium to keep the suite inside its budget.')


def pytest_collection_modifyitems(config, items):
    """--engine webkit (or chromium) leaves the other engine's tests out, and a test marked webkit_only never runs in
    Chromium."""
    engine = config.getoption('engine')
    of = lambda i: i.callspec.params.get('browser') if getattr(i, 'callspec', None) else None
    other = [i for i in items if of(i) and ((engine != 'both' and of(i) != engine) or (of(i) != 'webkit' and i.get_closest_marker('webkit_only')))]
    if other:
        config.hook.pytest_deselected(items=other)
        items[:] = [i for i in items if i not in other]


def pytest_terminal_summary(terminalreporter, config):
    took = (time.monotonic() - STARTED) / 60
    if took <= BUDGET:
        return
    alone = not config.getoption('numprocesses', None)
    terminalreporter.write_sep('=', f'OVER BUDGET: the browser tests took {took:.0f} minutes, and their budget is {BUDGET}', red=True, bold=True)
    terminalreporter.write_line('This run was one test at a time: run it with -n 8.' if alone else
                                'Report this before anything else, with the slowest tests (--durations=20) and a way to bring it back under.')


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@pytest.fixture(scope='session')
def base():
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{server.server_address[1]}/'
    server.shutdown()


@pytest.fixture(scope='session')
def playwright():
    with sync_api.sync_playwright() as pw:
        yield pw


@pytest.fixture(scope='session', params=['webkit', 'chromium'])
def browser(request, playwright):
    b = getattr(playwright, request.param).launch()
    yield b
    b.close()


@pytest.fixture(scope='session')
def example(browser, base):
    """The Christmas example as a saved document."""
    page = browser.new_page()
    page.goto(base + 'tests/')
    text = page.evaluate("""async (base) => {
        const { load, serialize } = await import(base + 'js/model/store.js');
        return serialize(load(await (await fetch(base + 'js/data/christmas-example.json')).text()));
    }""", base)
    page.close()
    return json.loads(text)


class App:
    """One browser context (one person's browser) with saved data already in it."""

    def __init__(self, browser, base, saved=None, at=ANOTHER_DAY, size=(1366, 1024), **context):
        self.base = base
        self.context = browser.new_context(viewport={'width': size[0], 'height': size[1]}, timezone_id='Europe/London',
                                           locale='en-GB', service_workers='block', accept_downloads=True, **context)
        self.context.clock.install(time=at)
        self.errors = []
        # The page the saved data goes in through is the one the first open() uses: a page costs WebKit over half a second.
        self.seeded = None
        if saved is not None:
            self.seeded = self.context.new_page()
            self.seeded.goto(base + 'tests/')
            self.seeded.evaluate('([k, v]) => localStorage.setItem(k, v)', [KEY, saved])

    def open(self, hash='#plan', before=''):
        page, self.seeded = self.seeded or self.context.new_page(), None
        page.on('pageerror', lambda e: self.errors.append(str(e)))
        if before:
            page.add_init_script(before)
        page.goto(self.base + 'index.html' + hash)
        page.wait_for_function("document.querySelector('#clockTime').textContent !== '--:--'")
        return page

    @staticmethod
    def saved(page, key=KEY):
        return page.evaluate('(k) => localStorage.getItem(k)', key)


@pytest.fixture
def app(browser, base):
    made = []

    def make(saved=None, **more):
        made.append(App(browser, base, json.dumps(saved) if isinstance(saved, dict) else saved, **more))
        return made[-1]
    yield make
    for a in made:
        a.context.close()


@pytest.fixture
def calm(example):
    """The example on the calm day, on real time, with its first food open on the Food page."""
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    plan = plan_of(doc)
    plan.update(rehearsalTime=None, rehearsalProgress={})
    doc['ui']['openItems'] = {plan['items'][0]['id']: True}
    return doc


def plan_of(doc, id=None):
    return next(p for p in doc['plans'] if p['id'] == (id or doc['currentPlanId']))
