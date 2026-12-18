"""Saved data is never lost in silence: unreadable, damaged, or refused by the browser."""
import copy
import json

import pytest

from .conftest import KEY, ON_THE_DAY, plan_of

NAME = '[data-edit=plan][data-field=name]'
UNREAD = '[data-act=downloadoriginal]'
KEPT = KEY + '.kept-1'
FULL = """
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (window.full && k.startsWith('mise-en-placid')) throw new DOMException('full', 'QuotaExceededError');
    return set.call(this, k, v);
  };
  window.full = true;
"""
NO_STORAGE = "Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });"


def cut_short(doc):
    return json.dumps(doc)[:-400]


def from_a_newer_version(doc):
    return json.dumps({**doc, 'schema': 99})


def no_plans(doc):
    return json.dumps({**doc, 'plans': []})


def plan_without_its_menu(doc):
    d = copy.deepcopy(doc)
    del plan_of(d)['items']
    return json.dumps(d)


def not_json(doc):
    return 'hello'


def downloaded(page, sel):
    with page.expect_download() as d:
        page.locator(sel).first.click()
    return open(d.value.path(), encoding='utf-8').read(), d.value.suggested_filename


@pytest.mark.parametrize('spoil', [cut_short, from_a_newer_version, no_plans, plan_without_its_menu, not_json])
@pytest.mark.parametrize('hash', ['#food', '#kitchen', '#plan', '#cook'])
def test_unreadable_plans_are_kept_and_the_page_says_so(app, calm, spoil, hash):
    original = spoil(calm)
    a = app(original, at=ON_THE_DAY)
    page = a.open(hash)
    assert page.locator(UNREAD).is_visible()
    assert 'can’t be read' in page.locator('.trouble').first.inner_text()
    assert page.locator('main > section:not([hidden])').inner_text().strip(), 'expected a page, not a blank'
    page.clock.run_for(65_000)
    assert a.saved(page) == original, 'expected looking at the page to leave the originals where they are'
    text, name = downloaded(page, UNREAD)
    assert text == original and 'original' in name
    assert a.errors == []


def test_changing_the_new_plan_keeps_the_originals_apart(app, calm):
    original = cut_short(calm)
    a = app(original)
    page = a.open('#food')
    page.locator('[data-act=data]').first.click()
    assert downloaded(page, '#modalBox [data-act=download]')[0] == original, 'expected Download to fetch the originals until something changes'
    page.locator('[data-act=close]').click()
    page.locator(NAME).fill('Started again')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    assert plan_of(json.loads(a.saved(page)))['name'] == 'Started again'
    assert a.saved(page, KEPT) == original
    page.locator('[data-act=data]').first.click()
    assert 'Started again' in downloaded(page, '#modalBox [data-act=download]')[0], 'expected Download to mean the new plan now'
    page.reload()
    page.locator(NAME).wait_for()
    assert downloaded(page, UNREAD)[0] == original, 'expected the box to be there next time too'
    page.locator('[data-act=forget]').click()
    assert a.saved(page, KEPT) == original, 'expected to be asked first'
    page.locator('[data-act=delyes]').click()
    assert page.locator(UNREAD).count() == 0
    assert a.saved(page, KEPT) is None
    assert plan_of(json.loads(a.saved(page)))['name'] == 'Started again'


def test_start_again_keeps_the_originals(app, calm):
    original = from_a_newer_version(calm)
    a = app(original)
    page = a.open('#food')
    page.locator('[data-act=data]').first.click()
    page.locator('[data-act=reset]').click()
    page.locator('[data-act=replace]').click()
    assert a.saved(page, KEPT) == original
    assert json.loads(a.saved(page))['schema'] == calm['schema'], 'expected a plan this version saves'


def test_a_plan_no_page_can_draw_gives_a_page_and_keeps_it(app, calm):
    """Whatever the damage check misses still gets the box, not a blank page."""
    a = app(calm)
    page = a.open('#food', before="""
        const index = String.prototype.replace;
        String.prototype.replace = function (...x) { if (String(this) === 'Turkey') throw new Error('cannot draw'); return index.apply(this, x); };
    """)
    assert page.locator(UNREAD).is_visible()
    page.clock.run_for(65_000)
    kept = json.loads(a.saved(page))
    assert [[i['name'] for i in p['items']] for p in kept['plans']] == [[i['name'] for i in p['items']] for p in calm['plans']]
    assert json.loads(downloaded(page, UNREAD)[0]) == kept
    assert a.errors == []


@pytest.mark.parametrize('hash', ['#food', '#cook'])
def test_a_full_browser_says_so_until_it_can_save(app, calm, hash):
    a = app(calm, at=ON_THE_DAY)
    page = a.open(hash)
    before = a.saved(page)
    page.evaluate('() => {' + FULL + '}')
    if hash == '#food':
        page.locator(NAME).fill('Not saved')
        page.locator(NAME).press('Enter')
    else:
        page.locator('#cookRows .tick.t-notStarted').first.click()
    page.clock.run_for(50)
    box = page.locator('.trouble[role=alert]')
    assert box.count() == 1 and 'can’t save' in box.inner_text()
    assert a.saved(page) == before
    text, _ = downloaded(page, '.trouble [data-act=download]')
    assert json.loads(text) != json.loads(before), 'expected the copy to have the change'
    page.evaluate('window.full = false')
    page.clock.run_for(31_000)
    assert box.count() == 0
    assert a.saved(page) == text
    assert a.errors == []


def test_originals_that_cannot_be_kept_are_not_written_over(app, calm):
    original = cut_short(calm)
    a = app(original)
    page = a.open('#food', before=FULL)
    page.locator(NAME).fill('No room')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    assert a.saved(page) == original
    assert page.locator('.trouble[role=alert]').count() == 2


def test_no_storage_at_all_still_opens(app):
    a = app()
    page = a.open('#food', before=NO_STORAGE)
    assert 'can’t save' in page.locator('.trouble[role=alert]').inner_text()
    assert a.errors == []


def test_a_tab_older_than_the_saved_plans_stops_saving(app, calm):
    a = app(calm)
    old, newer = a.open('#food'), a.open('#food')
    later = from_a_newer_version(calm)
    newer.evaluate('([k, v]) => localStorage.setItem(k, v)', [KEY, later])
    old.locator('.trouble[role=alert]').wait_for()
    old.locator(NAME).fill('From the old tab')
    old.locator(NAME).press('Enter')
    old.clock.run_for(31_000)
    assert a.saved(old) == later
    assert 'newer version' in old.locator('.trouble[role=alert]').inner_text()
    assert 'From the old tab' in downloaded(old, '.trouble [data-act=download]')[0]


def test_a_damaged_file_is_refused_and_nothing_changes(app, calm):
    a = app(calm)
    page = a.open('#food')
    before = a.saved(page)
    page.locator('[data-act=data]').first.click()
    page.locator('#importBox').fill(plan_without_its_menu(calm))
    page.locator('[data-act=import]').click()
    assert 'damaged' in page.locator('#loadStatus').inner_text()
    assert a.saved(page) == before


def sheet(page):
    page.locator('[data-act=data]').first.click()


def plans(a, page):
    return [p['name'] for p in json.loads(a.saved(page))['plans']]


def test_a_downloaded_file_is_added_to_what_is_here(app, example, tmp_path):
    """Laptop to iPad: download on one, choose the file on the other."""
    laptop = app(example)
    page = laptop.open('#food')
    sheet(page)
    assert 'Not downloaded yet' in page.locator('#lastDownload').inner_text()
    text, name = downloaded(page, '#modalBox [data-act=download]')
    assert 'Last downloaded on 14 December 2026 at 19:00' in page.locator('#lastDownload').inner_text()
    file = tmp_path / name
    file.write_text(text, encoding='utf-8')

    here = app()
    page = here.open('#food')
    page.locator(NAME).fill('Sunday lunch')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    sheet(page)
    page.locator('#importFile').set_input_files(str(file))
    page.wait_for_function("document.querySelector('#loadStatus').textContent.startsWith('It has 4 plans')")
    assert plans(here, page) == ['Sunday lunch'], 'expected choosing a file to change nothing yet'
    page.locator('[data-act=import]').click()
    assert page.locator('#loadStatus').inner_text().startswith('Added 4 plans')
    assert plans(here, page) == ['Sunday lunch'] + [p['name'] for p in example['plans']]
    page.locator('[data-act=import]').click()
    assert page.locator('#loadStatus').inner_text().startswith('Already here, so not added')
    assert len(plans(here, page)) == 5
    page.locator('[data-act=close]').first.click()
    assert page.locator(NAME).input_value() == 'Sunday lunch', 'expected the open plan to stay open'
    assert here.errors == [] and laptop.errors == []


def test_when_it_was_downloaded_is_remembered(app, calm):
    a = app(calm)
    page = a.open('#food')
    sheet(page)
    downloaded(page, '#modalBox [data-act=download]')
    page.reload()
    page.locator(NAME).wait_for()
    sheet(page)
    assert '14 December 2026 at 19:00' in page.locator('#lastDownload').inner_text()


def test_replacing_everything_asks_first(app, calm, example):
    a = app()
    page = a.open('#food')
    page.locator(NAME).fill('Sunday lunch')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    sheet(page)
    page.locator('#importBox').fill(json.dumps(example))
    page.locator('[data-act=importreplace]').click()
    assert plans(a, page) == ['Sunday lunch']
    page.locator('[data-act=close]').click()
    assert plans(a, page) == ['Sunday lunch']
    sheet(page)
    page.locator('#importBox').fill(json.dumps(example))
    page.locator('[data-act=importreplace]').click()
    page.locator('[data-act=replace]').click()
    assert plans(a, page) == [p['name'] for p in example['plans']]


def test_the_example_is_added_too(app):
    a = app()
    page = a.open('#food')
    page.locator(NAME).fill('Sunday lunch')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    sheet(page)
    page.locator('[data-act=example]').click()
    page.wait_for_function("document.querySelector('#loadStatus').textContent.startsWith('Added')")
    assert plans(a, page)[0] == 'Sunday lunch' and len(plans(a, page)) == 5


def test_adding_to_plans_that_cannot_be_read_keeps_the_originals(app, calm, example):
    original = cut_short(calm)
    a = app(original)
    page = a.open('#food')
    sheet(page)
    page.locator('#importBox').fill(json.dumps(example))
    page.locator('[data-act=import]').click()
    assert a.saved(page, KEPT) == original
    assert plans(a, page) == [p['name'] for p in example['plans']]


def test_a_changed_plan_is_added_with_the_time_and_one_tap_switches_to_it(app, example):
    a = app(example)
    page = a.open('#food')
    other = copy.deepcopy(example)
    plan_of(other)['courses'][0]['servedAt'] = '15:15'
    name = plan_of(example)['name'] + ' (loaded 14 Dec 19:00)'
    sheet(page)
    page.locator('#importBox').fill(json.dumps(other))
    page.locator('[data-act=import]').click()
    said = page.locator('#loadStatus').inner_text()
    assert 'Added 1 plan:' in said and name in said and 'Already here, so not added:' in said
    assert page.locator(NAME).input_value() == plan_of(example)['name']
    page.locator('[data-act=switchto]').click()
    assert page.locator('#modal').is_hidden()
    assert page.locator(NAME).input_value() == name
    assert json.loads(a.saved(page))['currentPlanId'] == json.loads(a.saved(page))['plans'][-1]['id']
    assert a.errors == []


def test_loading_into_a_fresh_browser_opens_the_plan_the_file_had_open(app, example):
    a = app()
    page = a.open('#food')
    sheet(page)
    page.locator('#importBox').fill(json.dumps(example))
    page.locator('[data-act=import]').click()
    page.locator('[data-act=close]').first.click()
    assert plans(a, page) == [p['name'] for p in example['plans']]
    assert page.locator(NAME).input_value() == plan_of(example)['name']
