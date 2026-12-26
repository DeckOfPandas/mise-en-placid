"""The service worker for real: the app opens from its kept copy when the network hangs or has gone."""
import functools
import http.server
import threading
import time

import pytest

from .conftest import ROOT, Quiet


@pytest.fixture
def flaky():
    """A server of its own that can be told to hang. It ends with the test, so nothing waits on it."""
    over, hang = threading.Event(), threading.Event()

    class Flaky(Quiet):
        def do_GET(self):
            if hang.is_set():
                over.wait(60)
                return
            super().do_GET()
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Flaky, directory=str(ROOT)))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{server.server_address[1]}/', hang
    over.set()
    server.shutdown()


def test_a_hanging_network_does_not_stop_the_app_opening(browser, flaky):
    url, hang = flaky
    context = browser.new_context(service_workers='allow')
    try:
        page = context.new_page()
        page.goto(url + 'index.html#plan')
        page.evaluate("navigator.serviceWorker.ready.then(() => new Promise((r) => navigator.serviceWorker.controller ? r() : navigator.serviceWorker.addEventListener('controllerchange', r)))")
        page.locator('[data-act=order]').first.wait_for()
        page.reload()
        hang.set()
        start = time.monotonic()
        page.goto(url + 'index.html?again#plan', wait_until='commit', timeout=15_000)
        page.wait_for_function("document.querySelector('#dayRows')?.children.length > 3", timeout=15_000)
        took = time.monotonic() - start
        assert took < 8, f'expected one short wait, took {took:.1f}s'
    finally:
        context.close()


@pytest.fixture
def published():
    """A server that, like GitHub Pages, lets a browser reuse a file for 10 minutes, and whose version can change."""
    now = {'commit': 'aaaaaaa'}

    class Pages(Quiet):
        def end_headers(self):
            self.send_header('Cache-Control', 'max-age=600')
            super().end_headers()

        def do_GET(self):
            if self.path.split('?')[0] != '/js/version.js':
                return super().do_GET()
            body = f"export const VERSION = {{ commit: '{now['commit']}', date: '2026-12-16' }};".encode()
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Pages, directory=str(ROOT)))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{server.server_address[1]}/', now
    server.shutdown()


def test_the_next_opening_after_publishing_is_the_new_version(browser, published):
    url, now = published
    context = browser.new_context(service_workers='allow')
    try:
        page = context.new_page()
        page.goto(url + 'index.html')
        page.evaluate("navigator.serviceWorker.ready.then(() => new Promise((r) => navigator.serviceWorker.controller ? r() : navigator.serviceWorker.addEventListener('controllerchange', r)))")
        page.get_by_text('Version aaaaaaa, 16 December 2026').wait_for()
        page.close()
        now['commit'] = 'bbbbbbb'
        page = context.new_page()
        page.goto(url + 'index.html')
        stamp = page.locator('.site-footer .version')
        stamp.filter(has_text='Version').wait_for()
        assert stamp.inner_text() == 'Version bbbbbbb, 16 December 2026'
        # The footer is its one place outside cook mode: Back up, by the first visit's own link, has none.
        page.locator('#v-welcome a[href="#backup"]').click()
        page.locator('#v-backup h2').wait_for()
        assert page.locator('#v-backup .version').count() == 0
    finally:
        context.close()
