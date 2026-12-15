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
        page.goto(url + 'index.html')
        page.evaluate("navigator.serviceWorker.ready.then(() => new Promise((r) => navigator.serviceWorker.controller ? r() : navigator.serviceWorker.addEventListener('controllerchange', r)))")
        page.locator('[data-act=order]').first.wait_for()
        page.reload()
        hang.set()
        start = time.monotonic()
        page.goto(url + 'index.html?again', wait_until='commit', timeout=15_000)
        page.wait_for_function("document.querySelector('#dayRows')?.children.length > 3", timeout=15_000)
        took = time.monotonic() - start
        assert took < 8, f'expected one short wait, took {took:.1f}s'
    finally:
        context.close()
