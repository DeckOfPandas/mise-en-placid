"""Saved data is never lost in silence: unreadable, damaged, or refused by the browser."""
import copy
import json

import pytest

from .conftest import KEY, ON_THE_DAY, plan_of

NAME = '[data-edit=plan][data-field=name]'
UNREAD = '[data-act=downloadoriginal]'
DOWNLOAD = '#v-backup [data-act=download]'
STATUS = '#loadStatus'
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


def to(page, hash):
    """To a page by its tab in the header."""
    page.locator(f'nav.tabs a[href="{hash}"]').click()
    page.locator(f'#v-{hash[1:]}:not([hidden])').wait_for()


def paste(page, text):
    """On Back up: "Paste JSON instead", the text, "Bring it in"."""
    if page.locator('#importBox').count() == 0:
        page.locator('[data-act=paste]').click()
    page.locator('#importBox').fill(text)
    page.locator('[data-act=import]').click()


@pytest.mark.parametrize('spoil', [cut_short, from_a_newer_version, no_plans, plan_without_its_menu, not_json])
@pytest.mark.parametrize('hash', ['#food', '#kitchen', '#plan', '#cook'])
def test_unreadable_plans_are_kept_and_the_page_says_so(app, calm, spoil, hash):
    original = spoil(calm)
    a = app(original, at=ON_THE_DAY)
    page = a.open(hash)
    notice = page.locator('.trouble').first
    assert 'What was saved here can’t be read, so this is a fresh start. The unreadable copy is safe, and Save has it.' in notice.inner_text()
    assert page.locator(UNREAD).count() == 0, 'expected the copy to be offered on Back up alone'
    assert page.locator('main > section:not([hidden])').inner_text().strip(), 'expected a page, not a blank'
    page.clock.run_for(65_000)
    assert a.saved(page) == original, 'expected looking at the page to leave the originals where they are'
    notice.locator('a[href="#backup"]').click()
    says = page.locator('#v-backup .unreadable')
    says.wait_for()
    assert 'I can’t read what was saved here.' in says.inner_text() and says.locator('.badge.b-broken').count() == 1
    assert 'can’t be read' not in page.locator('#notice').inner_text(), 'expected Back up to say it once, in the bubble'
    text, name = downloaded(page, UNREAD)
    assert text == original and 'original' in name
    assert a.saved(page) == original
    assert a.errors == []


def test_a_first_visit_never_hides_plans_that_cannot_be_read(app, calm):
    """No page in the address, and what was saved can't be read: Plan opens with its notice, not the first visit."""
    original = cut_short(calm)
    a = app(original)
    page = a.open('')
    assert page.locator('#v-plan').is_visible() and page.locator('#v-welcome').is_hidden()
    assert 'can’t be read' in page.locator('.trouble').first.inner_text()
    assert a.saved(page) == original


def test_changing_the_new_plan_keeps_the_originals_apart(app, calm):
    original = cut_short(calm)
    a = app(original)
    page = a.open('#food')
    to(page, '#backup')
    assert downloaded(page, DOWNLOAD)[0] == original, 'expected Download to fetch the originals until something changes'
    to(page, '#food')
    page.locator(NAME).fill('Started again')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    assert plan_of(json.loads(a.saved(page)))['name'] == 'Started again'
    assert a.saved(page, KEPT) == original
    to(page, '#backup')
    assert 'Started again' in downloaded(page, DOWNLOAD)[0], 'expected Download to mean the new plan now'
    page.reload()
    page.locator(UNREAD).wait_for()
    assert downloaded(page, UNREAD)[0] == original, 'expected the bubble to be there next time too'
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
    to(page, '#backup')
    page.locator('[data-act=reset]').click()
    page.locator('[data-act=replace]').click()
    assert a.saved(page, KEPT) == original
    assert json.loads(a.saved(page))['schema'] == calm['schema'], 'expected a plan this version saves'
    # Emptied, but with a copy nobody has read: Plan and its notice, not the first visit.
    assert page.locator('#v-plan').is_visible() and 'can’t be read' in page.locator('.trouble').first.inner_text()


def test_a_plan_no_page_can_draw_gives_a_page_and_keeps_it(app, calm):
    """Whatever the damage check misses still gets the box, not a blank page."""
    a = app(calm)
    page = a.open('#food', before="""
        const index = String.prototype.replace;
        String.prototype.replace = function (...x) { if (String(this) === 'Turkey') throw new Error('cannot draw'); return index.apply(this, x); };
    """)
    assert 'can’t be read' in page.locator('.trouble').first.inner_text()
    page.clock.run_for(65_000)
    kept = json.loads(a.saved(page))
    assert [[i['name'] for i in p['items']] for p in kept['plans']] == [[i['name'] for i in p['items']] for p in calm['plans']]
    to(page, '#backup')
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
    to(page, '#backup')
    paste(page, plan_without_its_menu(calm))
    assert 'damaged' in page.locator(STATUS).inner_text()
    assert a.saved(page) == before


def test_a_damaged_file_chosen_is_refused_and_nothing_changes(app, calm, tmp_path):
    """Either chooser: the file is refused in Bring a copy back, and nothing is asked or changed."""
    a = app(calm)
    page = a.open('#backup')
    before = a.saved(page)
    file = tmp_path / 'damaged.json'
    file.write_text(plan_without_its_menu(calm), encoding='utf-8')
    for chooser in ('#importFile', '#swapFile'):
        page.locator(chooser).set_input_files(str(file))
        page.locator(STATUS + ' .b-broken').wait_for()
        assert 'damaged' in page.locator(STATUS).inner_text()
        assert page.locator('#modal').is_hidden()
        assert a.saved(page) == before
        page.locator('[data-act=example]').click()
        page.locator(STATUS + ' > p:not(.why)').first.wait_for()
        before = a.saved(page)


def plans(a, page):
    return [p['name'] for p in json.loads(a.saved(page))['plans']]


def test_a_downloaded_file_is_added_to_what_is_here(app, example, tmp_path):
    """Laptop to iPad: download on one, choose the file on the other."""
    laptop = app(example)
    page = laptop.open('#food')
    to(page, '#backup')
    assert page.locator('#lastCopy').inner_text() == 'No copy yet.'
    text, name = downloaded(page, DOWNLOAD)
    assert page.locator('#lastCopy').inner_text() == 'Last copy 19:00 on Monday 14 December. Nothing has changed since.'
    assert 'last-copy' not in text and sorted(json.loads(text)) == sorted([*example, 'lastDownloaded']), 'expected the file to have no new field'
    file = tmp_path / name
    file.write_text(text, encoding='utf-8')

    here = app()
    page = here.open('#food')
    page.locator(NAME).fill('Sunday lunch')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    to(page, '#backup')
    assert plans(here, page) == ['Sunday lunch']
    # Choosing the file brings its plans in at once: there is no second button.
    assert page.locator('[data-act=import]').count() == 0
    page.locator('#importFile').set_input_files(str(file))
    page.locator(STATUS + ' .added').wait_for()
    assert page.locator(STATUS).inner_text().startswith('Added 4 plans')
    assert plans(here, page) == ['Sunday lunch'] + [p['name'] for p in example['plans']]
    assert page.locator(STATUS).get_attribute('role') == 'status'
    page.locator('#importFile').set_input_files(str(file))
    page.wait_for_function("document.querySelector('#loadStatus').textContent.trim().startsWith('Already here, so not added')")
    assert len(plans(here, page)) == 5
    to(page, '#food')
    assert page.locator(NAME).input_value() == 'Sunday lunch', 'expected the open plan to stay open'
    assert here.errors == [] and laptop.errors == []


def test_when_it_was_downloaded_is_remembered(app, calm):
    a = app(calm)
    page = a.open('#backup')
    downloaded(page, DOWNLOAD)
    page.reload()
    page.locator('#lastCopy').wait_for()
    assert page.locator('#lastCopy').inner_text() == 'Last copy 19:00 on Monday 14 December. Nothing has changed since.'
    assert page.locator('#lastCopy .time').inner_text() == '19:00'


def test_replacing_everything_asks_first(app, calm, example, tmp_path):
    a = app()
    page = a.open('#food')
    page.locator(NAME).fill('Sunday lunch')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    file = tmp_path / 'example.json'
    file.write_text(json.dumps(example), encoding='utf-8')
    to(page, '#backup')
    page.locator('#swapFile').set_input_files(str(file))
    page.locator('#modal:not([hidden])').wait_for()
    asked = page.locator('#modalBox').inner_text()
    assert 'The file has 4 plans: ' + ', '.join(p['name'] for p in example['plans']) + '.' in asked
    assert plans(a, page) == ['Sunday lunch']
    page.locator('[data-act=close]').click()
    assert plans(a, page) == ['Sunday lunch']
    # The same file again: the chooser is ready for it.
    page.locator('#swapFile').set_input_files(str(file))
    page.locator('[data-act=replace]').click()
    assert plans(a, page) == [p['name'] for p in example['plans']]
    assert page.evaluate('location.hash') == '#plan' and page.locator('#v-plan').is_visible()


def test_emptying_the_lot_asks_first_and_then_it_is_a_first_visit(app, calm):
    a = app(calm)
    page = a.open('#backup')
    downloaded(page, DOWNLOAD)
    assert a.saved(page, KEY + '.last-copy') is not None
    page.locator('[data-act=reset]').click()
    asked = page.locator('#modalBox').inner_text()
    assert 'The file has' not in asked and str(len(calm['plans'])) + ' plans' in asked
    page.locator('[data-act=close]').click()
    assert plans(a, page) == [p['name'] for p in calm['plans']], 'expected to be asked first'
    page.locator('[data-act=reset]').click()
    page.locator('[data-act=replace]').click()
    page.locator('#v-welcome:not([hidden])').wait_for()
    assert page.evaluate('location.hash') == '' and page.locator('header').is_hidden()
    assert len(plans(a, page)) == 1 and json.loads(a.saved(page))['kit'] != calm['kit']
    assert a.saved(page, KEY + '.last-copy') is None, 'expected nothing kept of the last copy'
    page.reload()
    page.locator('#v-welcome:not([hidden])').wait_for()
    assert a.errors == []


def test_the_example_is_added_too(app):
    a = app()
    page = a.open('#food')
    page.locator(NAME).fill('Sunday lunch')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    to(page, '#backup')
    link = page.locator('.nofile [data-act=example]')
    assert page.locator('.nofile').inner_text().replace('\n', ' ') == 'No file to hand? Add the built-in Christmas example.'
    link.click()
    page.locator(STATUS + ' .added').wait_for()
    assert page.locator(STATUS).inner_text().startswith('Added 4 plans')
    assert plans(a, page)[0] == 'Sunday lunch' and len(plans(a, page)) == 5


def test_adding_to_plans_that_cannot_be_read_keeps_the_originals(app, calm, example):
    original = cut_short(calm)
    a = app(original)
    page = a.open('#food')
    to(page, '#backup')
    paste(page, json.dumps(example))
    assert a.saved(page, KEPT) == original
    assert plans(a, page) == [p['name'] for p in example['plans']]


def test_a_changed_plan_is_added_with_the_time_and_one_tap_switches_to_it(app, example):
    a = app(example)
    page = a.open('#food')
    other = copy.deepcopy(example)
    plan_of(other)['courses'][0]['servedAt'] = '15:15'
    name = plan_of(example)['name'] + ' (loaded 14 Dec 19:00)'
    to(page, '#backup')
    paste(page, json.dumps(other))
    said = page.locator(STATUS).inner_text()
    assert 'Added 1 plan:' in said and name in said and 'Already here, so not added:' in said
    assert json.loads(a.saved(page))['currentPlanId'] == example['currentPlanId'], 'expected the open plan to stay open'
    page.locator('[data-act=switchto]').click()
    page.locator('#v-plan:not([hidden])').wait_for()
    assert page.locator('#mealPick input.name').input_value() == name
    assert json.loads(a.saved(page))['currentPlanId'] == json.loads(a.saved(page))['plans'][-1]['id']
    to(page, '#food')
    assert page.locator(NAME).input_value() == name
    assert a.errors == []


def test_loading_into_a_fresh_browser_opens_the_plan_the_file_had_open(app, example):
    a = app()
    page = a.open('#food')
    to(page, '#backup')
    paste(page, json.dumps(example))
    assert plans(a, page) == [p['name'] for p in example['plans']]
    to(page, '#food')
    assert page.locator(NAME).input_value() == plan_of(example)['name']


def test_paste_one_instead_opens_a_box_with_the_focus_in_it_and_closes_again(app, calm):
    page = app(calm).open('#backup')
    link = page.locator('[data-act=paste]')
    assert link.get_attribute('aria-expanded') == 'false' and page.locator('#pasteBox').is_hidden()
    link.click()
    assert link.get_attribute('aria-expanded') == 'true'
    assert page.evaluate('document.activeElement.id') == 'importBox'
    # Nothing pasted: it says so, and changes nothing.
    page.locator('[data-act=import]').click()
    assert page.locator(STATUS + ' .b-broken').count() == 1
    page.locator('#importBox').fill('half a plan')
    page.locator('[data-act=import]').click()
    assert 'readable' in page.locator(STATUS).inner_text()
    assert page.locator('#importBox').input_value() == 'half a plan', 'expected a refused paste to stay in the box, to be put right'
    link.click()
    assert page.locator('#pasteBox').is_hidden()
    link.click()
    assert page.locator('#importBox').input_value() == 'half a plan', 'expected the box to keep what was typed'


def test_what_has_changed_since_the_last_copy(app, example):
    """One sentence under the date: a changed plan by name, then the kitchen and kit, then nothing again after a copy."""
    a = app(example)
    page = a.open('#backup')
    last = page.locator('#lastCopy')
    downloaded(page, DOWNLOAD)
    assert last.inner_text().endswith('Nothing has changed since.')
    # A rehearsal, its time and its ticks are not changes.
    to(page, '#plan')
    before = a.saved(page)
    if page.locator('#clockTag').is_hidden():
        page.locator('#realBtn').click()
    page.locator('[data-act=clockstep][data-d="5"]').click()
    page.locator('#dayRows button.tick').first.click()
    page.locator('.modal .answers .btn.primary').click()
    page.clock.run_for(50)
    assert a.saved(page) != before, 'expected the rehearsal to be saved'
    to(page, '#backup')
    assert last.inner_text().endswith('Nothing has changed since.')
    to(page, '#food')
    page.locator(NAME).fill('Christmas dinner')
    page.locator(NAME).press('Enter')
    page.clock.run_for(50)
    to(page, '#backup')
    assert last.inner_text() == 'Last copy 19:00 on Monday 14 December. Christmas dinner has changed since.'
    page.reload()
    last.wait_for()
    assert last.inner_text().endswith('Christmas dinner has changed since.'), 'expected the next visit to know too'
    downloaded(page, DOWNLOAD)
    assert last.inner_text().endswith('Nothing has changed since.')
    to(page, '#kitchen')
    name = page.locator('#v-kitchen [data-kedit=kitchen][data-field=name]').first
    name.fill('The big kitchen')
    name.press('Enter')
    page.clock.run_for(50)
    to(page, '#backup')
    assert last.inner_text().endswith('The kitchen and kit have changed since.')
    assert a.errors == []


def test_a_date_with_nothing_kept_to_compare_shows_alone(app, calm):
    """A browser whose plans say when they were copied, but which kept no fingerprints: the date line, and no guess."""
    a = app({**calm, 'lastDownloaded': '2026-12-11T08:05'})
    page = a.open('#backup')
    assert page.locator('#lastCopy').inner_text() == 'Last copy 08:05 on Friday 11 December.'
    page.evaluate("localStorage.setItem('mise-en-placid.last-copy', 'not json')")
    page.reload()
    page.locator('#lastCopy').wait_for()
    assert page.locator('#lastCopy').inner_text() == 'Last copy 08:05 on Friday 11 December.'
    assert a.errors == []
