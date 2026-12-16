"""On a phone the top of Plan scrolls with the page: pinned, it can be taller than the screen."""
import pytest

from tests.browser.conftest import ON_THE_DAY

TOP = "document.querySelector('.daytop').getBoundingClientRect().top"
# A row with nothing over its middle.
SEEN = """[...document.querySelectorAll('#dayRows .drow')].filter((r) => {
    const b = r.getBoundingClientRect(), y = b.top + b.height / 2;
    return y > 0 && y < innerHeight && r.contains(document.elementFromPoint(innerWidth / 2, y));
}).length"""


@pytest.mark.parametrize('page_hash', ['#plan', '#cook'])
@pytest.mark.parametrize('width, pinned', [(390, False), (599, False), (600, True), (1366, True)])
def test_the_top_of_plan_is_pinned_from_600_wide(app, calm, page_hash, width, pinned):
    a = app(calm, at=ON_THE_DAY, size=(width, 844))
    page = a.open(page_hash)
    page.evaluate('scrollTo(0, 1800)')
    page.wait_for_function('scrollY > 1500')
    top = page.evaluate(TOP)
    assert top == 0 if pinned else top < -1000
    if not pinned: assert page.evaluate(SEEN) >= 3
    assert a.errors == []


def test_on_a_phone_the_page_opens_on_whats_next_not_past_it(app, calm):
    page = app(calm, at=ON_THE_DAY, size=(390, 844)).open('#cook')
    page.wait_for_timeout(300)
    assert page.evaluate('scrollY') == 0
    assert page.locator('#nextUp').is_visible()


def test_from_600_wide_cook_mode_still_opens_at_now(app, calm):
    page = app(calm, at=ON_THE_DAY, size=(1366, 844)).open('#cook')
    page.wait_for_function('scrollY > 0')
