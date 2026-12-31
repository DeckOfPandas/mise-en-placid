"""On a phone the top of Plan scrolls with the page: pinned, it can be taller than the screen."""
import copy

import pytest

from tests.browser.conftest import ON_THE_DAY

TOP = "document.querySelector('.daytop').getBoundingClientRect().top"
# A row with nothing over its middle.
SEEN = """[...document.querySelectorAll('#dayRows .drow')].filter((r) => {
    const b = r.getBoundingClientRect(), y = b.top + b.height / 2;
    return y > 0 && y < innerHeight && r.contains(document.elementFromPoint(innerWidth / 2, y));
}).length"""


@pytest.mark.parametrize('width, pinned', [(390, False), (599, False), (600, True), (1366, True)])
def test_the_top_of_plan_is_pinned_from_600_wide(app, calm, width, pinned):
    a = app(calm, at=ON_THE_DAY, size=(width, 844))
    page = a.open('#plan')
    page.evaluate('scrollTo(0, 1800)')
    page.wait_for_function('scrollY > 1500')
    top = page.evaluate(TOP)
    assert top == 0 if pinned else top < -1000
    if not pinned: assert page.evaluate(SEEN) >= 3
    assert a.errors == []


def test_on_a_phone_the_page_opens_on_whats_next_not_past_it(app, calm):
    page = app(calm, at=ON_THE_DAY, size=(390, 844)).open('#plan')
    page.wait_for_timeout(300)
    assert page.evaluate('scrollY') == 0
    assert page.locator('#nextUp').is_visible()


def test_from_600_wide_choosing_an_order_goes_to_now(app, calm):
    page = app(calm, at=ON_THE_DAY, size=(1366, 844)).open('#plan')
    page.locator('[data-act=order][data-v=time]').click()
    page.wait_for_function('scrollY > 0')


# Each dot between two jobs in "could do", and the last letter before it: where each is, and the middle of its line.
# colours: the dot's, its job's name's, and that of the "by …" words the dot is inside.
DOTS = """() => {
    const texts = [], walk = document.createTreeWalker(document.querySelector('#nextUp .cd'), NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest('.stops')) texts.push(walk.currentNode);
    const box = (node, i) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); return r.getBoundingClientRect(); };
    return texts.map((node, i) => [node, texts[i - 1]]).filter(([node]) => node.parentElement.closest('.cdsep')).map(([node, before]) => {
        const dot = box(node, node.data.indexOf('·')), last = box(before, before.data.trimEnd().length - 1);
        const by = node.parentElement.closest('.cdby'), colour = (e) => getComputedStyle(e).color;
        return { after: before.data.trim(), dot: [dot.left, (dot.top + dot.bottom) / 2], last: [last.right, (last.top + last.bottom) / 2],
            colours: [colour(node.parentElement), colour(by.parentElement), colour(by)] };
    });
}"""


def test_on_a_phone_a_dot_in_could_do_stays_with_the_job_before_it(app, example):
    """The example's calm day in its rehearsal at 11:00, 390 wide: two steps and an any-time job, each wider than half
    the line. No dot starts a line or has one to itself: each is on the line of the last word before it, after it.
    A dot is as dark as its job's name, not as pale as the "by …" words it sits in."""
    doc = copy.deepcopy(example)
    doc['currentPlanId'] = 'calm'
    a = app(doc, size=(390, 844))
    page = a.open('#plan')
    assert page.locator('#clockTime').inner_text() == '11:00'
    dots = page.evaluate(DOTS)
    assert [d['after'] for d in dots] == ['12:25', '13:00']
    for d in dots:
        assert abs(d['dot'][1] - d['last'][1]) < 4 and d['dot'][0] >= d['last'][0] - 1, f"the dot after {d['after']} has left it: {d}"
        ink, name, pale = d['colours']
        assert ink == name != pale, f"the dot after {d['after']} is {ink}; its job's name is {name} and the words round it {pale}"
    assert a.errors == []
