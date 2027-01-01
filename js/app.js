// The shell: routing, saving, theme, and re-rendering each page from state after every change.
import { t } from './strings.js';
import { load, serialize, skeleton, STORAGE_KEY, downloadName, LoadError } from './model/store.js';
import { saver } from './model/saving.js';
import { addFrom, isStarter } from './model/adding.js';
import { COPY_KEY, printsOf, changedSince } from './model/copy.js';
import { inIOSTab } from './model/device.js';
import { compute, applyPicks, pin, kitOf, kitchenOf } from './model/compute.js';
import { idOf, nowOf, useRealTime, rehearse, setStop, setWhen, whenOf, confirmAll, findTickable, finishOf, isMoment, stepFinish, tickCount } from './model/progress.js';
import { answer, question, saidOf, hushRests } from './model/early.js';
import { snapshot, restore } from './model/undo.js';
import { proposeFix, applyFix, undoFix, refreshFix, nudgeReady } from './model/fix.js';
import { holdStill, settle } from './model/moving.js';
import { hm, toMin } from './model/time.js';
import { nextHTML, dayHTML, kitUsedHTML, clashHTML, mealHTML, keyHTML, stepName, planRows, timeHTML } from './views/plan.js';
import { realTimeHTML, noticeHTML, stepSheetHTML, cookKeyHTML, clashesHTML, kitchenSheetHTML, rowSheetHTML, replaceHTML, finishHTML, fixHTML, removeHTML, undoHTML, whenHTML, versionText } from './views/sheet.js';
import { backupHTML, addedHTML, refusedHTML } from './views/backup.js';
import { welcomeHTML } from './views/welcome.js';
import { foodHTML, removalText } from './views/food.js';
import * as edit from './model/edit.js';
import * as kitchens from './model/kitchens.js';
import { placesOfOven } from './model/ovens.js';
import { kitchenHTML, kitchenRemovalText } from './views/kitchen.js';
import { ovenSheetHTML, laneRowSheetHTML } from './views/lanes.js';
import { patch } from './views/patch.js';
import { columnHTML, cookAny, cookCards, cookDayHTML, cookOvens, cookRows, cookSlot, fitColumn, kitchenShown, BACK, AHEAD } from './views/cook.js';

const THEME_KEY = 'mise-en-placid.theme';
const EXAMPLE_URL = 'js/data/christmas-example.json';
const $ = (s) => document.querySelector(s);

/* ---------- state ---------- */

let doc;
const saved = saver({ getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: (k) => localStorage.removeItem(k) });
let cantSave = false;
try {
  doc = saved.open() || skeleton();
} catch (e) {
  doc = skeleton();
  console.error(e);
}

// Full, or a private window: the page says so, and the next redraw tries again.
const save = () => { try { saved.save(doc); cantSave = false; } catch (e) { cantSave = true; console.error(e); } };

// Another tab may have saved since: take that in before changing anything, so a change here adds to it.
function takeNews() {
  let next = null;
  try { next = saved.news(doc); } catch { /* no storage: save says so */ }
  if (!next) return;
  const was = JSON.stringify(currentPlan());
  doc = next;
  if (JSON.stringify(currentPlan()) !== was) proposal = undoable = null;
}
const currentPlan = () => doc.plans.find((p) => p.id === doc.currentPlanId) || doc.plans[0];
const pad = (n) => String(n).padStart(2, '0');
const clock = () => {
  const d = new Date();
  return { today: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, minutes: d.getHours() * 60 + d.getMinutes() };
};
const ui = () => (doc.ui ||= { planOrder: 'time', planWindow: 'near', openItems: {}, kitchenShown: null });
// Kitchen: what's open there, kept only while the page is. For each kitchen, which ovens are open and which setup
// each shows. asking: { kitchen, oven, stays, name, how } while a new setup is being asked about. which: the pair
// of kit the same-tin band is asking its second question about, as twins() names it.
let kitchenPage = {}, asking = null, which = null;
const twins = (a, b) => `${a.id} ${b.id}`;
const pageOf = (kitchenId) => (kitchenPage[kitchenId] ||= { open: {}, shown: {} });
// The name field of something on Kitchen, to give it the focus.
const named = (kind, id) => `[data-kedit=${kind}][data-id="${CSS.escape(id)}"][data-field=name]`;
const edited = (kind, id, field) => `[data-edit=${kind}][data-id="${CSS.escape(id)}"][data-field=${field}]`;
// A control, as a selector that finds it again once the page is redrawn.
const sameAs = (el) => [...el.attributes].filter((x) => x.name.startsWith('data-')).map((x) => `[${x.name}="${CSS.escape(x.value)}"]`).join('');
// Of the things in a list, the one that takes the place of one that is going, or the one before it: its control,
// as a selector. all: that control of each thing, in the page's order. mine: the one going. Asked while it's drawn.
function neighbour(all, mine) {
  const list = [...document.querySelectorAll(all)], at = list.findIndex((el) => el.matches(mine));
  const to = at < 0 ? null : list[at + 1] ?? list[at - 1];
  return to ? sameAs(to) : null;
}
// What takes the focus once `r` (see `removing`) is removed, as selectors: the first that is there after the redraw.
// The nearest thing left of its kind, then its "+ Add". No field ever takes it, which on an iPad would bring up the
// keyboard: in a row of fields it is the row's own removal, and after a reminder always "+ Add a reminder", or
// "Done" on a step by hand, which has no such button. A step, a part, a setup and the finishing steps change what
// is open or chosen too, and are worked out where they go.
function afterRemoval(r) {
  const id = `[data-id="${CSS.escape(r.id ?? '')}"]`, oven = `[data-oven="${CSS.escape(r.oven ?? '')}"]`;
  const list = (all, add) => [neighbour(all, all + id), add];
  switch (r.kind) {
    case 'reminder': return [`[data-act=addreminder][data-id="${CSS.escape(r.step ?? '')}"]`, '.editor [data-act=done]'];
    case 'item': return list('[data-act=toggle]', '[data-act=additem]');
    case 'course': return list('[data-act=del][data-kind=course]', '[data-act=addcourse]');
    case 'job': return list('[data-act=del][data-kind=job]', '[data-act=addjob]');
    case 'plan': return ['[data-act=del][data-kind=plan]', '[data-act=newplan]'];
    // The kitchen its plans went to is the one shown.
    case 'kitchen': return ['.ktab[aria-selected=true]'];
    case 'oven': return list('[data-act=oventoggle]', '[data-act=addoven]');
    case 'shelf': return list(`[data-act=kdel][data-kind=shelf]${oven}`, `[data-act=addshelf]${oven}`);
    case 'hob': return list('[data-act=kdel][data-kind=hob]', '[data-act=addhob]');
    case 'kit': return list('[data-act=kdel][data-kind=kit]', `[data-act=addkit][data-kind=${document.querySelector(`.pan [data-act=kdel]${id}`) ? 'pan' : 'tin'}]`);
    // Save shows one unreadable copy at a time: the removal of an older one, if that is there now, then "Download".
    case 'originals': return ['[data-act=forget]', '[data-act=download]'];
    default: return null;
  }
}

/* ---------- routing ---------- */

const VIEWS = ['plan', 'food', 'kitchen', 'backup'];
const OLD = { '#menu': '#food', '#dishes': '#food', '#setup': '#kitchen' };
if (OLD[location.hash]) history.replaceState(null, '', OLD[location.hash]);
const isCook = () => location.hash === '#cook';
// The first visit: no page in the address, nothing here but the starter as it came, and nothing saved that
// can't be read. Any page in the address opens that page.
const firstVisit = () => location.hash.length < 2 && isStarter(doc) && saved.original() == null;
const view = () => { const h = location.hash.slice(1); return h === 'cook' || VIEWS.includes(h) ? h : firstVisit() ? 'welcome' : 'plan'; };
// Save's page state, kept only while the page is open: whether the paste box is open, what's typed in it, and
// what the last load did or why it was refused, as HTML. welcomeSaid: the same, for the first visit's example.
const NO_LOADS = { pasting: false, text: '', said: '' };
let backup = { ...NO_LOADS }, welcomeSaid = '';
// What the last download kept to compare with, from its own key: see model/copy.js.
const lastCopy = () => { try { return JSON.parse(localStorage.getItem(COPY_KEY)); } catch { return null; } };
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let scrollToNow = false;

/* ---------- theme ---------- */

const themeNow = () => { try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch { return 'auto'; } };
function applyTheme() {
  const theme = themeNow();
  if (theme === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme;
  for (const at of ['theme-', 'key-']) { const radio = document.getElementById(at + theme); if (radio) radio.checked = true; }
}

/* ---------- rendering ---------- */

function fillStaticText() {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria));
  $('#keyBox').innerHTML = keyHTML();
  $('.site-footer .version').textContent = versionText();
}

let sheetKey = null;
// Plan's page state, which no file holds: whether the Key is open, and the plan whose date is being edited.
let keyOpen = false, dating = null, focusDate = false;
// The sheets of rows, which stay open while the stops on their rows are tapped: { oven: id } for a lane's oven, and
// { kitchen: [ids] } for the jobs cook mode's oven and wash-up line counts. And { row: id }, one row's own.
let laneSheet = null;
// A step's sheet: on Plan it starts with its row.
const stepSheet = (plan, P, key) => stepSheetHTML(P, key, { cook: isCook(), row: planRows(plan, P).find((r) => r.key === key) });
const laneSheetHTML = (plan, P) => (laneSheet?.oven ? ovenSheetHTML(plan, P, planRows(plan, P), laneSheet.oven) : laneSheet?.kitchen ? kitchenSheetHTML(P, planRows(plan, P), laneSheet.kitchen)
  : laneSheet?.row ? laneRowSheetHTML(plan, P, planRows(plan, P), laneSheet.row) : null);

// The plan as the page last drew it, so that a tap acts on what the person saw, at the time it is now, and a
// tick is worked out once, when it's drawn. Anything that changes the plan without drawing it clears `drawn`.
let drawn = null;
function seen() {
  const plan = currentPlan(), now = nowOf(plan, clock());
  if (drawn?.plan !== plan || (drawn.P.now == null) !== (now == null)) drawn = { plan, P: compute(doc, plan, clock()) };
  return { ...drawn.P, now };
}

// settled: the field whose change is being drawn, if that is why.
function render(settled) {
  try { drawPage(settled); } catch (e) {
    // Something in the plans that no page can draw: show a new one in their place, and keep them.
    console.error(e);
    try { saved.cantShow(); } catch { /* no storage, so nothing to keep */ }
    doc = skeleton();
    opened = naming = proposal = null;
    drawPage();
  }
}

function drawPage(settled) {
  const draw = (sel, html) => patch($(sel), html, settled);
  const plan = currentPlan(), v = view(), now = clock();
  edit.settleDishes(plan, kitOf(doc, plan));
  edit.settleZones(plan, kitchenOf(doc, plan));
  edit.settleNeeds(plan);
  let P = compute(doc, plan, now);
  applyPicks(plan, P.picks);
  // Asking is remembered in the plan, and once he has asked about a rest it's no longer "Resting too long". Nor is
  // it in the 8 seconds before he asks, in cook mode, where he is about to.
  const was = JSON.stringify(plan), early = roastNow(plan, P, now);
  if (JSON.stringify(plan) !== was) P = compute(doc, plan, now);
  if (isCook() && P.now != null) hushRests(P);
  drawn = { plan, P, early: early && saidOf(early, plan) };
  save();
  const unread = saved.original() != null;
  const notice = noticeHTML({ unread: unread && v !== 'backup', paused: saved.isPaused(), cantSave });

  document.body.classList.toggle('cook', isCook());
  if (!isCook()) document.body.classList.remove('two');
  document.body.dataset.view = v;
  $('#v-cook').hidden = v !== 'cook';
  $('#v-welcome').hidden = v !== 'welcome';
  for (const x of VIEWS) {
    $('#v-' + x).hidden = x !== v;
    const a = document.querySelector(`nav.tabs a[href="#${x}"]`);
    if (x === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }

  draw('#planNotice', v === 'plan' ? notice : '');
  draw('#cookNotice', v === 'cook' ? notice : '');
  draw('#notice', v === 'plan' || v === 'cook' ? '' : notice);

  const shown = plan.rehearsalTime ?? now.minutes;
  $('#clockBar').hidden = v !== 'plan';
  draw('#clockTime', timeHTML(shown));
  $('#clockLbl').hidden = plan.rehearsalTime != null;
  const rehearsing = plan.rehearsalTime != null;
  $('#clockMode').textContent = t(P.now == null ? 'clock.notday' : 'clock.onday');
  $('#clockMode').hidden = rehearsing;
  $('#realBtn').textContent = t(plan.rehearsalTime == null ? 'clock.rehearse' : 'clock.useReal');
  // The slider runs from the plan's first time to its last, each to the five minutes.
  const times = planRows(plan, P).flatMap((r) => [r.start, r.end]).concat(plan.courses.map((c) => toMin(c.servedAt))).filter((x) => x != null);
  const range = $('#clockRange');
  if (times.length) {
    range.min = Math.floor(Math.min(...times) / 5) * 5;
    range.max = Math.ceil(Math.max(...times) / 5) * 5;
  }
  range.value = shown;
  const first = +range.min, last = +range.max;
  draw('#clockFirst', timeHTML(first));
  draw('#clockLast', timeHTML(last));
  range.style.setProperty('--fill', Math.min(1, Math.max(0, (shown - first) / (last - first || 1))).toFixed(4));
  for (const b of document.querySelectorAll('[data-act=clockstep]')) {
    b.hidden = !rehearsing;
    b.disabled = rehearsing && (+b.dataset.d < 0 ? shown <= first : shown >= last);
  }
  // On the day, a brush of the slider mustn't swap the real plan for a rehearsal.
  range.disabled = plan.rehearsalTime == null && P.now != null;
  $('#clockTag').hidden = plan.rehearsalTime == null;

  // The clock and the ticks may have moved on since Placido offered it.
  if (proposal) proposal = proposal.planId === plan.id ? refreshFix(doc, plan, now, proposal, P) : null;
  if (v === 'plan') renderPlan(plan, P, draw);
  if (v === 'cook') renderCook(plan, P, draw, shown);
  if (v === 'food') {
    if (opened && edit.kept(plan, opened.kind, opened.id) === 'null') opened = null;
    draw('#foodBody', foodHTML(doc, plan, P, { ...ui(), tabs, opened, naming, changed: !!opened && edit.kept(plan, opened.kind, opened.id) !== opened.was }, proposal));
    sizeNames();
  }
  if (v === 'backup') draw('#backupBody', backupHTML({ plans: doc.plans.length, kitchens: doc.kitchens.length, last: doc.lastDownloaded, changed: changedSince(doc, lastCopy()), unread, ...backup }));
  if (v === 'welcome') draw('#v-welcome', welcomeHTML({ homeScreen: inIOSTab(navigator, matchMedia('(display-mode: standalone)').matches), said: welcomeSaid }));
  if (v !== 'cook') drawUndo();
  if (v === 'kitchen') {
    const k = kitchens.shownKitchen(doc, plan);
    if (asking && !(asking.kitchen === k.id && k.ovens.some((o) => o.id === asking.oven))) asking = null;
    const pair = kitchens.twiceInKit(doc);
    if (which && !(pair && which === twins(...pair) && !kitchens.sameMeasures(...pair))) which = null;
    draw('#kitchenBody', kitchenHTML(doc, plan, { ...pageOf(k.id), asking, which: !!which }));
    sizeNames();
    placeAdds();
  }
  if (!$('#modal').hidden && (sheetKey || laneSheet)) {
    const html = sheetKey ? stepSheet(plan, P, sheetKey) : laneSheetHTML(plan, P);
    if (html) draw('#modalBox', html); else closeSheet();
  }
}

// A food's name is typed where it's read: its field is the size of what's in it, which its wrapper holds a copy of.
function sizeNames() {
  for (const el of document.querySelectorAll('.autosize')) el.dataset.value = el.firstElementChild.value || ' ';
}

// Kitchen: "+ Add a shelf setup" follows its setups' tabs where they fit on one line together, and goes under the
// setup's panel where they don't. The tabs give way to their narrowest first, so a strip that overflows with the
// button in it is the sign. A redraw takes the class off, so this follows every one, and every change of width.
function placeAdds() {
  for (const box of document.querySelectorAll('#kitchenBody .setups')) {
    const strip = box.querySelector(':scope > .ptabs');
    box.classList.remove('addunder');
    if (strip?.querySelector('.ptabadd') && strip.scrollWidth - strip.clientWidth > 1) box.classList.add('addunder');
  }
}

// How wide words are on a lane, in px: names and captions there are one size and weight. Measured as the page draws
// them, in an element of that style: a canvas spaces some faces differently. Kept until the faces change.
const widths = new Map();
let ruler = null;
function wordWidth(text) {
  if (!widths.has(text)) {
    ruler ??= document.body.appendChild(Object.assign(document.createElement('span'), { className: 'ruler', ariaHidden: 'true' }));
    ruler.textContent = text;
    widths.set(text, Math.ceil(ruler.getBoundingClientRect().width) + 1);
  }
  return widths.get(text);
}

// Placido's one proposal, for the plan it was made for, until done or dismissed.
let proposal = null;
// On the Food page. opened: the one step or part ("About the …") open for editing, { kind: 'step' | 'about', id, was },
// where id is a step's or a unit's and was is what "Undo changes" puts back. naming: the part whose tab is being
// renamed. tabs: the tab chosen in each food, by the food's id.
let opened = null, naming = null;
const tabs = {};
function openThing(kind, id) {
  const plan = currentPlan(), unit = kind === 'step' ? edit.unitIdOf(plan, id) : id, item = unit && edit.itemOfUnit(plan, unit);
  if (!item) return;
  (ui().openItems ||= {})[item.id] = true;
  tabs[item.id] = unit;
  opened = { kind, id, was: edit.kept(plan, kind, id) };
  naming = null;
}
const rowOf = (o) => `.prow[data-kind="${o.kind}"][data-id="${CSS.escape(o.id)}"]`;

function renderPlan(plan, P, draw) {
  const u = ui();
  const fix = fixHTML(P, proposal);
  draw('#fixBox', fix);
  if (!fix) proposal = null;
  // One main action at a time: putting things right comes before cooking.
  // And a plan with no date has one to be given first.
  const ready = !fix && !!plan.date;
  $('.startcook').classList.toggle('primary', ready);
  $('.startcook').classList.toggle('secondary', !ready);
  draw('#nextUp', nextHTML(plan, P));
  if (dating && dating !== plan.id) dating = null;
  draw('#mealPick', mealHTML(doc, plan, { dating: !!dating }));
  if (focusDate) { focusDate = false; const field = $('.daydate input'); field?.focus(); try { field?.showPicker?.(); } catch { /* only from a tap, and not everywhere */ } }
  $('#v-plan').classList.toggle('keyopen', keyOpen);
  $('#keyBox').hidden = !keyOpen;
  $('[data-act=key]').setAttribute('aria-pressed', keyOpen);
  draw('#clashNote', clashHTML(P));
  for (const b of document.querySelectorAll('[data-act=zoom]')) b.setAttribute('aria-pressed', b.dataset.v === u.planWindow);
  for (const b of document.querySelectorAll('[data-act=order]')) b.setAttribute('aria-pressed', b.dataset.v === u.planOrder);
  const lanes = u.planOrder === 'oven';
  $('#v-plan').classList.toggle('byoven', lanes);
  // The flags and the lanes are laid out for the track as it is: its width, and the widths of the words on it.
  const day = dayHTML(plan, P, { ...u, trackPx: $('#axis').clientWidth, measure: wordWidth, labelsAbove: lanes && matchMedia('(width < 700px)').matches });
  $('#v-plan').style.setProperty('--tick', day.tickWidth);
  $('.daytop').style.setProperty('--tiers', day.tiers);
  draw('#axis', day.axis);
  draw('#dayRows', day.rows);
  draw('#kitUsed', kitUsedHTML(P));
  const title = $('#mealPick input');
  if (title) title.style.width = Math.max(8, title.value.length + 1) + 'ch';
  if (scrollToNow) {
    scrollToNow = false;
    requestAnimationFrame(() => {
      const first = P.now == null ? null : [...document.querySelectorAll('#dayRows .drow')]
        .find((el) => !el.matches('.s-done, :has(.stop.on > .m-done)'));
      const strip = $('.daytop'), top = strip.offsetHeight;
      // Not pinned, on a phone, the strip would be scrolled away, with what's next and any notice in it.
      const pinned = getComputedStyle(strip).position === 'sticky';
      if (pinned && first && u.planOrder === 'time') window.scrollTo({ top: first.getBoundingClientRect().top + scrollY - top - 6 });
      else window.scrollTo({ top: 0 });
    });
  }
}

/* ---------- cook mode ---------- */

// The list as it was when something was ticked, a Map of id to row: nothing in it moves or folds while that tick can
// be undone, so nothing moves under a finger. The status slot and the Next cards as they were then, for the same
// reason. Whether the fold is open, and whether the any-time panel is.
let hold = null, held = null, showing = false, anyOpen = false;
// False once the browser has said no to keeping the screen on.
let awake = true;
// Placido's question about a roast that will be ready early, as last worked out: { key, q }. Working it out tries
// the plan several times over, so it's done again only once the plan or the minute has changed. settling: a finish
// time was tapped less than UNDO_MS ago, and until then he asks nothing.
let roast = null, settling = false;
function roastNow(plan, P, now) {
  if (!isCook() || P.now == null || settling) return null;
  const key = () => `${P.now} ${JSON.stringify(plan)}`;
  if (roast?.key !== key()) { const q = question(doc, plan, now, P); roast = { key: key(), q }; }
  return roast.q;
}
const SLIDE_MS = 200, IDLE_MS = 60000;

// What cook mode draws: the plan or, while Placido is proposing a fix, the plan as it would be.
function cookView(plan, P) {
  const tried = proposal?.plan ? proposal : null, undo = plan.undo;
  return { plan: tried?.plan ?? plan, P: tried?.P ?? P, opts: { hold, showing, before: tried && { plan, P }, due: undoable?.planId === plan.id ? null : undo?.due, when: (finishNow(plan, P) ?? whenNow(plan, P))?.id } };
}

function renderCook(plan, P, draw, shown) {
  if (!fixHTML(P, proposal)) proposal = null;
  if (P.now == null) anyOpen = false;
  const slide = watchRows(), asking = drawn.early;
  draw('#nowCol', columnHTML(plan, P, { proposal, shown, awake, held, any: anyOpen, asking }));
  // A held slot that no longer fits is let go where that makes the column fit. Where it doesn't, the column scrolls
  // either way, and keeps the slot as it was held.
  if (fit() && held?.slot) {
    const slot = held.slot;
    held = { ...held, slot: null };
    draw('#nowCol', columnHTML(plan, P, { proposal, shown, awake, held, any: anyOpen, asking }));
    if (fit()) {
      held = { ...held, slot };
      draw('#nowCol', columnHTML(plan, P, { proposal, shown, awake, held, any: anyOpen, asking }));
      fit();
    }
  }
  rest();
  drawDay(plan, P, draw);
  slide();
  // Where its buttons wrap, the "when" line is taller than the line it took the place of. The row it's about, if
  // that's the one now under it, comes up into view.
  const about = $('#cookRows .s-when')?.getBoundingClientRect(), top = $('#cookLast').getBoundingClientRect().top;
  if (about && about.top < top && about.bottom > top) (document.body.classList.contains('two') ? $('#cookRows') : window).scrollBy(0, about.bottom - top);
}

// The day: its axis, its rows and its last line, from a plan already worked out. A redraw's, and each frame's while
// the timeline is dragged, which must never work the plan out again.
function drawDay(plan, P, draw = (sel, html) => patch($(sel), html)) {
  const see = cookView(plan, P), axis = () => $('#cookAxis')?.offsetWidth || undefined;
  const dayOn = (width) => cookDayHTML(see.plan, see.P, { ...see.opts, width, start: away, undo: undoLine(plan, P) });
  const on = axis();
  let day = dayOn(on);
  draw('#cookHead', day.head);
  // A flag takes its side, and a reminder's mark its place at the window's edge, from the axis's width, which is
  // known only once the axis is drawn.
  if (axis() !== on) { day = dayOn(axis()); draw('#cookHead', day.head); }
  draw('#cookRows', day.rows);
  draw('#cookLast', day.last);
  win = { lo: day.lo, min: day.min, max: day.max };
  if (away != null) away = day.lo;
}

/* ---- the timeline, dragged sideways: with a finger, the mouse held down, a sideways wheel, or Left and Right */

// away: the minute the window starts at while it's dragged away from now; null where it opens. It lives here, never
// in the document, so that every redraw keeps it and a reload forgets it. win: the window as last drawn.
let away = null, win = { lo: 0, min: 0, max: 0 };
let homeward = 0, frame = 0;
// drag: the press that may become one, { id, x, y, lo, top, mouse, way: null | 'x' | 'y' }, with where the window
// and the list were when it began. dragged: the press moved far enough that the click that ends it is no tap.
let drag = null, dragged = false;
const DRAG_PX = 6, STEP = 30, LINE_PX = 16;

function goHome() {
  clearTimeout(homeward);
  if (away == null) return;
  away = null;
  if (isCook() && drawn) drawDay(drawn.plan, drawn.P);
}
// Moves the window to start at `lo`, as near as the day allows, and draws it once in the next frame. A minute
// after the last move it goes back to now by itself.
function panTo(lo) {
  away = Math.max(win.min, Math.min(win.max, lo));
  clearTimeout(homeward);
  homeward = setTimeout(goHome, IDLE_MS);
  frame ||= requestAnimationFrame(() => { frame = 0; if (isCook() && drawn) drawDay(drawn.plan, drawn.P); });
  return away;
}
const minutesOf = (px) => px / ($('#cookAxis')?.offsetWidth || 1) * (BACK + AHEAD);
// Whether a point is on the timeline's side of the day: the axis, or a row's track, whatever lies over it.
const onTimeline = (x, y) => document.elementsFromPoint(x, y).some((el) => el.matches('#cookAxis, .ckday .dtrack'));
// The list scrolls inside itself in two columns; in one, the page does.
const scroller = () => (document.body.classList.contains('two') ? $('#cookRows') : document.scrollingElement);

const ckDay = $('.ckday');
const endDrag = () => { drag = null; document.body.classList.remove('panning'); };
// Whether the press has become a drag, once it has moved far enough to say which way. Up and down with a finger is
// the browser's own scroll, which ends the press itself.
function turned(dx, dy) {
  if (drag.way) return true;
  if (Math.hypot(dx, dy) < DRAG_PX) return false;
  drag.way = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  if (drag.way === 'y' && !drag.mouse) { drag = null; return false; }
  dragged = true;
  document.body.classList.add('panning');
  getSelection()?.removeAllRanges();
  return true;
}
addEventListener('pointerdown', () => { dragged = false; }, true);
ckDay.addEventListener('pointerdown', (e) => {
  if ((e.pointerType === 'mouse' && e.button !== 0) || !onTimeline(e.clientX, e.clientY)) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lo: win.lo, top: scroller().scrollTop, mouse: e.pointerType === 'mouse', way: null };
});
addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag?.id) return;
  // A button let go outside the window sends no "up".
  if (drag.mouse && !e.buttons) return endDrag();
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!turned(dx, dy)) return;
  if (drag.way === 'x') {
    // Held at an end, the window starts back the moment the drag turns round.
    const want = drag.lo - minutesOf(dx);
    drag.lo += panTo(want) - want;
  } else scroller().scrollTop = drag.top - dy;
});
for (const kind of ['pointerup', 'pointercancel']) addEventListener(kind, (e) => { if (e.pointerId === drag?.id) endDrag(); });
// A finger's sideways drag is kept from the browser from its first move. touch-action alone leaves Chromium a fling
// to start when the finger lifts while moving, and the tap that follows a fling stops it and is thrown away.
ckDay.addEventListener('touchmove', (e) => {
  const at = e.touches[0];
  if (!drag || drag.mouse || e.touches.length !== 1 || !turned(at.clientX - drag.x, at.clientY - drag.y)) return;
  if (drag.way === 'x' && e.cancelable) e.preventDefault();
}, { passive: false });
// The click that ends a drag opens no sheet and ticks nothing. One from the keyboard is never that.
addEventListener('click', (e) => {
  if (!dragged || !e.detail) return;
  dragged = false;
  e.preventDefault();
  e.stopPropagation();
}, true);
ckDay.addEventListener('wheel', (e) => {
  const across = e.deltaX || (e.shiftKey ? e.deltaY : 0);
  if (!across || (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(across)) || !onTimeline(e.clientX, e.clientY)) return;
  e.preventDefault();
  panTo(win.lo + minutesOf(across * (e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? $('#cookAxis').offsetWidth : 1)));
  win.lo = away;
}, { passive: false });
ckDay.addEventListener('keydown', (e) => {
  if (e.target.id !== 'cookAxis' || !['ArrowLeft', 'ArrowRight'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  panTo(win.lo + (e.key === 'ArrowLeft' ? -STEP : STEP));
  win.lo = away;
});

// Two columns on a screen big enough for them; otherwise one, and the page scrolls. In two, a now column that can't
// hold everything scrolls under its pages row: fit() says whether it does. The column has its height only under
// .two, so .two goes on before anything is measured.
const bigEnough = matchMedia('(width >= 1100px) and (height >= 560px)');
// Where the now column is scrolled to, which a redraw must not change, and the broken box and late bands it had.
let colTop = 0, urgent = new Set();
function fit() {
  if (!isCook()) return false;
  const col = $('#nowCol'), box = $('#ckScroll');
  document.body.classList.toggle('two', bigEnough.matches);
  const over = fitColumn(col, !bigEnough.matches) > 0;
  if (box && box.scrollTop !== colTop) box.scrollTop = colTop;
  fade();
  return over;
}
// Where the column rests once it is drawn: at its top for a broken box, a question or a late band that wasn't there before, and
// otherwise where it was, or at its end if it has got shorter than that. With the any-time panel open there is no
// box that scrolls, and nothing is forgotten.
function rest() {
  const box = $('#ckScroll');
  if (!box || !document.body.classList.contains('two')) return;
  const now = new Set([...box.querySelectorAll('.ckslot > :is([data-id=broken], [data-id=early], [data-id^="late "], [data-id=more])')].map((e) => e.dataset.id));
  if ([...now].some((id) => !urgent.has(id))) box.scrollTop = 0;
  urgent = now;
  colTop = box.scrollTop;
  fade();
}
// The column's cue that there is more: its edge under the pages row fades while there is more above, and its bottom
// edge while there is more below.
function fade() {
  const col = $('#nowCol'), box = $('#ckScroll'), two = document.body.classList.contains('two');
  col.classList.toggle('more-above', !!box && two && box.scrollTop > 0);
  col.classList.toggle('more-below', !!box && two && box.scrollTop + box.clientHeight < box.scrollHeight - 1);
}
// A scroll doesn't bubble, so it is heard on its way down.
document.addEventListener('scroll', (e) => { if (e.target.id === 'ckScroll') { colTop = e.target.scrollTop; fade(); } }, true);
addEventListener('resize', () => { if (isCook() || view() === 'plan') render(); else placeAdds(); });
// Words are measured in the page's own faces, which arrive after the first draw: each arrival lays Plan out again.
const fontsIn = () => { widths.clear(); placeAdds(); if (view() === 'plan') render(); else if (isCook()) fit(); };
document.fonts?.ready.then(fontsIn);
document.fonts?.addEventListener?.('loadingdone', fontsIn);

// Each row as it is now, with its height: a title or a detail that changes mustn't move the rows below it.
function heldRows(plan) {
  const tall = new Map([...document.querySelectorAll('.ckrow')].map((r) => [r.dataset.id, r.getBoundingClientRect().height]));
  return new Map(cookRows(plan, drawn.P, { showing }).rows.map((r) => [r.tick, { ...r, tall: tall.get(r.tick) }]));
}

function heldColumn(plan) {
  const tall = (sel) => { const all = new Map([...document.querySelectorAll(sel)].map((c) => [c.dataset.id, c.getBoundingClientRect().height])); return (c) => ({ ...c, tall: all.get(c.key) }); };
  const cards = cookCards(plan, drawn.P), line = document.querySelector('button.ckmore:not([hidden])');
  return { slot: cookSlot(plan, drawn.P, proposal, drawn.early).blocks.map(tall('.ckslot > *')), cards: cards.map(tall('.ckcard, .ckq')), ovens: cookOvens(plan, drawn.P).map(tall('.ckoven')),
    kitchen: line ? { jobs: kitchenShown(line), tall: line.getBoundingClientRect().height } : null, any: cookAny(plan, drawn.P, cards).map(tall('.anycard')) };
}

// What a redraw moves slides there, once it's been let go: rows, and in the column the slot's blocks, the cards,
// what's under them, and the any-time panel's jobs.
let letGo = false;
function watchRows() {
  const still = !letGo || matchMedia('(prefers-reduced-motion: reduce)').matches;
  letGo = false;
  if (still) return () => {};
  const rows = () => [...document.querySelectorAll('.ckrow, .ckgroup, .ckslot > *, .ckovens > h2, .ckoven, .cknext > h2, .ckcard, .ckq, .ckmore, .ckanybtn, .anycard')].filter((r) => r.checkVisibility());
  const name = (r) => (r.closest('.ckslot') ? 'slot' : r.className.split(' ')[0]) + ' ' + (r.dataset.id ?? '');
  const tops = new Map(rows().map((r) => [name(r), r.getBoundingClientRect().top]));
  return () => {
    for (const r of rows()) {
      const by = tops.has(name(r)) ? tops.get(name(r)) - r.getBoundingClientRect().top : 0;
      if (by) r.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: SLIDE_MS, easing: 'ease-out' });
    }
  };
}

// After a minute without a touch, the list is back at its top: what's under way, and what's next.
let idle = 0;
function touched() {
  clearTimeout(idle);
  if (!isCook()) return;
  idle = setTimeout(() => {
    const how = { top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' };
    $('#cookRows').scrollTo(how);
    if (!document.body.classList.contains('two')) window.scrollTo(how);
  }, IDLE_MS);
}
for (const kind of ['pointerdown', 'touchmove', 'wheel', 'keydown']) document.addEventListener(kind, touched, { passive: true });

/* ---------- undo ---------- */

// The last tap on a stop, for a few seconds: { planId, said, was, undoAll, when }. when: { id, name }, the job its
// "when" line is about, if it left one going or finished. Two last longer, so they're kept in the plan, where a
// reload doesn't lose them: plan.undoAll, for "All of them went to plan", until the next tap on a stop or change;
// and plan.undo, for a fix, until the next change. A tap on a stop leaves a fix's alone.
let undoable = null, undoTimer = 0;
const UNDO_MS = 8000;
// What can be pressed without ending them: what doesn't change this plan, and what makes its own offer.
const CHANGES_NOTHING = new Set(['switchto', 'newplan', 'copyplan', 'newkitchen', 'copykitchen', 'bar', 'close', 'stop', 'when', 'whenat', 'whenback', 'confirmall', 'undo', 'row', 'clashes', 'cookkey', 'backnow', 'fold', 'anytime', 'kitchensheet', 'fixme', 'fixno', 'fixdo', 'finish', 'finishstep', 'finishclose', 'early', 'realtime', 'realyes', 'key', 'givedate', 'clockstep', 'zoom', 'order', 'download', 'downloadoriginal',
  'forget', 'paste', 'import', 'example', 'reset', 'del', 'kdel', 'pickkitchen', 'toggle', 'openall', 'tab', 'open', 'done', 'oventoggle', 'picksetup', 'asksetup', 'asknot', 'twicenot', 'ovensheet', 'rowsheet', 'namepart']);
// Call it before a change to the plan, and settle() with what it gives after it. own: see holdStill().
function planChanged(own = null) {
  undoable = proposal = null;
  delete currentPlan().undo;
  delete currentPlan().undoAll;
  return holdStill(doc, currentPlan(), clock(), own);
}
function undoSays() {
  const { id, undo, undoAll, rehearsalTime, courses } = currentPlan();
  if (undoable?.planId === id) return undoable.said;
  // One kept from before it noted the time has none to give.
  if (undoAll && rehearsalTime == null) return undoAll.at == null ? t('tick.all') : t('undo.all', { at: undoAll.at });
  if (!undo) return null;
  const moved = courses.find((c) => undo.servedAt[c.id] && undo.servedAt[c.id] !== c.servedAt);
  return moved ? t('undo.fixedAt', { course: moved.name, at: moved.servedAt }) : t('undo.fixed');
}
// The job the "when" line is about, and when it started or finished: { id, name, state, at, planned }.
function whenNow(plan, P) {
  const about = undoable?.planId === plan.id ? undoable.when : null, when = about && whenOf(plan, P, about.id);
  return when ? { ...about, ...when } : null;
}
// The oven step whose finish time is being set where the Undo line goes: { planId, id, food }, after a tap on its
// ready time, until Close or UNDO_MS after the last tap there.
let finishing = null, finishTimer = 0;
// That step and its finish time, { id, food, finish }, while it's still going.
function finishNow(plan, P) {
  const finish = finishing?.planId === plan.id ? finishOf(P, finishing.id) : null;
  return finish ? { ...finishing, finish } : null;
}
function keepFinishing() {
  clearTimeout(finishTimer);
  finishTimer = setTimeout(() => { finishing = null; if (isCook()) rerender(); else drawUndo(); }, UNDO_MS);
}
// The Undo line or, in its place: the finish-time line, after a tap on a ready time; the "when" line, after a tap
// on Going or Finished.
function undoLine(plan, P) {
  const fin = finishNow(plan, P), when = !fin && whenNow(plan, P);
  return fin ? finishHTML(fin.id, fin.food, fin.finish) : when ? whenHTML(when.name, when) : undoHTML(undoSays());
}
// The page gets as much longer as the line is tall, so whatever it's over can be scrolled clear of it.
function drawUndo() {
  patch($('#undoBar'), drawn ? undoLine(drawn.plan, drawn.P) : undoHTML(undoSays()));
  document.documentElement.style.setProperty('--dock', $('#undoBar').offsetHeight + 'px');
}

// Lets the list go: whatever has moved slides there at the next redraw.
const release = () => { letGo = true; hold = held = null; };

// What to call it: in cook mode, as its row there does.
const nameOf = (x) => (!x ? '' : (isCook() && planRows(currentPlan(), drawn.P).find((r) => r.tick === idOf(x))?.name) || (x.step ? stepName(x) : x.job?.name ?? x.text));

// Takes the plan as it was before a tap on a stop; call it once the tap has done its work. when: see undoable.
function offerUndo(plan, was, said, when = null) {
  finishing = null;
  undoable = { planId: plan.id, said, was, undoAll: plan.undoAll, when };
  delete plan.undoAll;
  if (proposal?.kind === 'none') proposal = null;
  holdForUndo(plan);
}
// In cook mode the list holds still for as long as the line shows. Each call starts that time again.
function holdForUndo(plan) {
  if (isCook() && drawn && !hold) { hold = heldRows(plan); held = heldColumn(plan); }
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    undoable = null;
    settling = false;
    release();
    if (isCook()) rerender(); else drawUndo();
  }, UNDO_MS);
}

// Re-render. A control that had to be replaced hands its focus to the one that took its place.
// restoring: the focus is being put back after a redraw, which is not the cook entering a field.
let restoring = false;
function rerender(settled) {
  const a = document.activeElement;
  const sel = a && a !== document.body ? sameAs(a) : '';
  render(settled);
  if (sel && document.activeElement !== a) {
    restoring = true;
    document.querySelector(sel)?.focus({ preventScroll: true });
    restoring = false;
  }
}

/* ---------- sheets ---------- */

let opener = null;
function showSheet(html, key = null) {
  // A sheet that takes another's place gives the focus back to what opened the first.
  if ($('#modal').hidden) opener = document.activeElement;
  sheetKey = key;
  laneSheet = null;
  $('#modalBox').innerHTML = html;
  $('#modal').hidden = false;
  $('#modalBox [data-act=close]')?.focus();
}
function closeSheet() {
  $('#modal').hidden = true;
  sheetKey = laneSheet = null;
  pending = null;
  removing = null;
  opener?.focus?.({ preventScroll: true });
}
// What a load did, or why it was refused, as HTML: said on Save, or on the first visit when it's asked there.
function say(html) {
  if (view() === 'welcome') welcomeSaid = html; else backup.said = html;
  rerender();
}
const refuse = (msg) => say(refusedHTML(msg));

// A file or a fresh start waits here while the person confirms it: { next, fresh }.
let pending = null;
// So does a removal: { kind, id, step }, or on the Kitchen page { kitchen, kind, id, oven }.
let removing = null;
// fresh: it's the starter that takes their place, not a file.
function askReplace(next, fresh = false) {
  showSheet(replaceHTML(doc.plans.length, fresh ? null : next.plans.map((p) => p.name)));
  pending = { next, fresh };
}

// To Plan, drawn and saved now: the address's own event comes later, and what changed mustn't wait for it.
function openPlan() {
  location.hash = '#plan';
  rerender();
}

// A file's plans open on Plan. A fresh start is a first visit again, with nothing kept of the last copy.
function replaceDoc({ next, fresh }) {
  doc = next;
  try { saved.replacing(); } catch { /* no storage at all: carry on */ }
  closeSheet();
  backup = { ...NO_LOADS };
  undoable = proposal = opened = naming = null;
  scrollToNow = true;
  if (!fresh) return openPlan();
  try { localStorage.removeItem(COPY_KEY); } catch { /* nothing was kept */ }
  history.replaceState(null, '', location.pathname + location.search);
  window.scrollTo(0, 0);
  rerender();
}

// Until the plan standing in for unreadable ones is changed, the originals are what there is to download.
function download(original = saved.inPlace()) {
  if (!original) {
    takeNews();
    const { today, minutes } = clock();
    doc.lastDownloaded = `${today}T${hm(minutes)}`;
    save();
    try { localStorage.setItem(COPY_KEY, JSON.stringify(printsOf(doc))); } catch { /* the date still says when */ }
    if (view() === 'backup') rerender();
  }
  const blob = new Blob([original ? saved.original() : serialize(doc)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: downloadName(clock().today, original) });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// use: what to do with the document once it's read.
function loadText(text, use) {
  if (!text.trim()) return refuse(t('data.nothing'));
  try { use(load(text)); } catch (e) { refuse(e instanceof LoadError ? e.message : String(e)); }
}

function addPlans(from) {
  takeNews();
  const did = addFrom(doc, from, `${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${hm(clock().minutes)}`);
  undoable = proposal = opened = naming = null;
  scrollToNow = true;
  backup.said = addedHTML(did);
  rerender();
  $('#loadStatus')?.scrollIntoView({ block: 'nearest' });
}

/* ---------- cook mode keeps the screen awake ---------- */

let wake = null;
async function cookLock() {
  const was = awake;
  try {
    if (isCook() && !wake) {
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
      awake = true;
    }
    if (!isCook() && wake) { const held = wake; wake = null; await held.release(); }
  } catch { awake = false; /* refused, e.g. low battery, or there's none to ask for: the column says so */ }
  if (awake !== was && isCook()) rerender();
}

/* ---------- events ---------- */

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) { if (e.target.id === 'modal') closeSheet(); return; }
  if (b.getAttribute('aria-disabled') === 'true') return;
  takeNews();
  const plan = currentPlan(), u = ui();
  // What takes the focus once the page is drawn, a selector or several, of which the first that is there takes it,
  // and whether to select what's in it. still: where the pressed button was on the screen, if it should stay under
  // the finger.
  let focus = null, select = false, still = null;
  const held = CHANGES_NOTHING.has(b.dataset.act) ? null : planChanged();
  switch (b.dataset.act) {
    case 'bar': {
      const html = stepSheet(plan, seen(), b.dataset.k);
      if (html) showSheet(html, b.dataset.k);
      return;
    }
    case 'close': return closeSheet();
    case 'ovensheet': case 'rowsheet': case 'kitchensheet': {
      const next = b.dataset.act === 'ovensheet' ? { oven: b.dataset.id } : b.dataset.act === 'rowsheet' ? { row: b.dataset.id } : { kitchen: kitchenShown(b).map((j) => j.id) };
      laneSheet = next;
      const html = laneSheetHTML(plan, seen());
      if (html) { showSheet(html); laneSheet = next; } else laneSheet = null;
      return;
    }
    case 'row': {
      const any = plan.jobs.find((j) => j.id === b.dataset.id && toMin(j.doneBy) == null);
      const r = any ? { job: any } : planRows(plan, seen()).find((x) => x.tick === b.dataset.id);
      if (r) showSheet(rowSheetHTML(r, seen()));
      return;
    }
    case 'clashes': return showSheet(clashesHTML(seen()));
    case 'cookkey': return showSheet(cookKeyHTML(themeNow()));
    // The flag that was pressed goes, so the axis it was on takes the focus.
    case 'backnow': goHome(); $('#cookAxis')?.focus({ preventScroll: true }); return;
    case 'fold': showing = !showing; break;
    // The panel's Close has the focus when it opens, and the button that opened it when it shuts.
    case 'anytime': anyOpen = !anyOpen; focus = '[data-act=anytime]'; break;
    case 'stop': {
      const P = seen(), { id, to } = b.dataset, x = findTickable(P, id), was = snapshot(plan), did = setStop(plan, P, id, to), name = nameOf(x);
      // The stop it was at already: nothing changes, and a job that's going or finished gets its "when" line.
      if (did === 'none' || (did === 'same' && !(to !== 'notStarted' && whenOf(plan, P, id)))) return;
      offerUndo(plan, was, t(to !== 'notStarted' ? 'undo.ticked' : isMoment(x) ? 'undo.notDone' : 'undo.notStarted', { title: name }), to === 'notStarted' ? null : { id, name });
      // A sheet with its stops at its top closes, so that the row and the line under it show. An oven's rows stay.
      if (!$('#modal').hidden && !b.closest('#modalBox .srows')) closeSheet();
      break;
    }
    // A time someone gave, tapped: the "when" line again. Its Undo puts back the time from before this tap.
    case 'when': {
      const P = seen(), { id } = b.dataset;
      if (!whenOf(plan, P, id)) return;
      const name = nameOf(findTickable(P, id));
      offerUndo(plan, snapshot(plan), t('undo.ticked', { title: name }), { id, name });
      if (!$('#modal').hidden) closeSheet();
      break;
    }
    case 'whenat': case 'whenback': {
      const P = seen(), when = whenNow(plan, P);
      if (!when) return;
      setWhen(plan, P, when.id, b.dataset.act === 'whenat' ? +b.dataset.at : when.at - +b.dataset.d);
      holdForUndo(plan);
      break;
    }
    // The group's rows hold still under the button that was pressed, as any tap's do.
    case 'confirmall':
      if (isCook()) holdForUndo(plan); else release();
      confirmAll(plan, seen());
      undoable = null;
      break;
    case 'undo':
      release();
      if (undoable?.planId === plan.id) {
        restore(plan, undoable.was);
        if (undoable.undoAll) plan.undoAll = undoable.undoAll;
      } else if (plan.undoAll && plan.rehearsalTime == null) {
        plan.progress = plan.undoAll.progress;
        delete plan.undoAll;
      } else undoFix(doc, plan, clock());
      undoable = null;
      break;
    // A ready time, tapped: the finish-time line. A sheet it was tapped in closes, so that the line shows.
    case 'finish': {
      const r = planRows(plan, seen()).find((x) => x.tick === b.dataset.id);
      if (!r?.finish) return;
      finishing = { planId: plan.id, id: r.tick, food: r.food };
      keepFinishing();
      if (!$('#modal').hidden) closeSheet();
      if (isCook()) holdForUndo(plan);
      break;
    }
    // Five minutes sooner or later. An Undo from before it would take the time back with it, so that offer ends.
    // Everything holds still as after a tick, and Placido asks nothing until it's let go.
    case 'finishstep': {
      if (!stepFinish(plan, seen(), b.dataset.id, +b.dataset.d)) return;
      undoable = null;
      delete plan.undoAll;
      settling = true;
      if (b.closest('.finacts')) keepFinishing();
      holdForUndo(plan);
      break;
    }
    case 'finishclose': finishing = null; break;
    // An answer to Placido's question. Serving earlier moves the plan as "Make it so" does, with its Undo line.
    case 'early': {
      const P = seen(), q = roastNow(plan, P, clock()), { which } = b.dataset, mins = Number(which);
      if (!q || !answer(plan, P, q, Number.isFinite(mins) ? mins : which)) return;
      if (Number.isFinite(mins)) { proposal = undoable = null; delete plan.undoAll; }
      release();
      break;
    }
    case 'fixme': proposal = proposeFix(doc, plan, clock(), seen()); break;
    case 'fixno': proposal = null; break;
    case 'fixdo': {
      const fix = proposal && refreshFix(doc, plan, clock(), proposal, seen());
      proposal = undoable = null;
      if (!fix) break;
      delete plan.undoAll;
      release();
      applyFix(plan, fix, seen());
      break;
    }
    case 'nudge': nudgeReady(plan, b.dataset.u, +b.dataset.d); break;
    case 'pin': pin(plan, seen(), b.dataset.s); break;
    case 'key': keyOpen = !keyOpen; break;
    case 'givedate': dating = plan.id; focusDate = true; break;
    case 'clockstep': {
      if (plan.rehearsalTime == null) return;
      const range = $('#clockRange');
      takeNews();
      plan.rehearsalTime = Math.min(+range.max, Math.max(+range.min, plan.rehearsalTime + +b.dataset.d));
      scrollToNow = true;
      render();
      return;
    }
    case 'zoom': u.planWindow = b.dataset.v; break;
    case 'order': u.planOrder = b.dataset.v; scrollToNow = true; break;
    case 'realtime':
      if (plan.rehearsalTime == null) {
        rehearse(plan, seen(), clock());
      } else if (tickCount(plan.rehearsalProgress)) return showSheet(realTimeHTML(tickCount(plan.rehearsalProgress)));
      else useRealTime(plan);
      undoable = proposal = null;
      scrollToNow = true;
      break;
    case 'today': plan.date = clock().today; undoable = proposal = null; scrollToNow = true; break;
    case 'realyes': useRealTime(plan); undoable = proposal = null; closeSheet(); scrollToNow = true; break;
    case 'download': return download();
    case 'downloadoriginal': return download(true);
    case 'forget':
      showSheet(removeHTML({ what: t('notice.originals'), note: t('notice.forgetNote') }));
      removing = { kind: 'originals' };
      return;
    case 'paste':
      backup.pasting = !backup.pasting;
      rerender();
      if (backup.pasting) $('#importBox').focus();
      return;
    case 'import': return loadText($('#importBox').value, addPlans);
    // The plan it names opens on Plan.
    case 'switchto':
      if (doc.plans.some((p) => p.id === b.dataset.id)) doc.currentPlanId = b.dataset.id;
      opened = naming = proposal = null;
      scrollToNow = true;
      return openPlan();
    // From the first visit, the example opens on Plan.
    case 'example': {
      const first = view() === 'welcome';
      fetch(EXAMPLE_URL).then((r) => { if (!r.ok) throw new Error(r.statusText || String(r.status)); return r.text(); })
        .then((text) => loadText(text, (from) => { addPlans(from); if (first) location.hash = '#plan'; }), (err) => refuse(String(err)));
      return;
    }
    case 'reset': return askReplace(skeleton(), true);
    case 'replace': return pending && replaceDoc(pending);
    case 'del': {
      const what = removalText(doc, plan, b.dataset.kind, b.dataset.id, b.dataset.step);
      if (!what) return;
      showSheet(removeHTML(what));
      removing = { kind: b.dataset.kind, id: b.dataset.id, step: b.dataset.step };
      return;
    }
    case 'delyes': {
      const r = removing;
      closeSheet();
      if (!r) return;
      focus = afterRemoval(r);
      if (r.kind === 'originals') saved.forget();
      else if (r.kitchen) {
        // A setup's tab goes with it: the tab before it is chosen and takes the focus, as a part's is. With one
        // setup left there are no tabs, and "+ Add a shelf setup" takes it.
        if (r.kind === 'setup') {
          const tabs = [...document.querySelectorAll(`[data-act=picksetup][data-oven="${CSS.escape(r.oven)}"]`)].map((el) => el.dataset.id);
          const to = tabs.filter((x) => x !== r.id)[Math.max(0, tabs.indexOf(r.id) - 1)];
          if (to) pageOf(r.kitchen).shown[r.oven] = to;
          focus = [to && `#${CSS.escape(`stab-${r.oven}-${to}`)}`, `[data-act=asksetup][data-oven="${CSS.escape(r.oven)}"]`];
        }
        kitchens.remove(doc, r.kitchen, r.kind, r.id, r.oven);
      } else if (r.kind === 'plan') edit.deletePlan(doc, r.id);
      else {
        const unit = r.kind === 'part' ? r.id : r.kind === 'finish' ? r.id + '~fin' : r.kind === 'step' ? edit.unitIdOf(plan, r.id) : null;
        const item = unit && edit.itemOfUnit(plan, unit), at = item ? edit.unitIdsOf(item).indexOf(unit) : -1;
        // A step's row goes with it: the row of the step that took its place takes the focus, or of the one before
        // it, and "+ Add a step" when the part has none left.
        const steps = r.kind === 'step' ? edit.findStep(plan, r.id)?.list : null, place = steps ? steps.findIndex((s) => s.id === r.id) : -1;
        edit.remove(plan, r.kind, r.id, r.step);
        if (place >= 0) {
          const to = steps[place] ?? steps[place - 1];
          focus = to ? rowOf({ kind: 'step', id: to.id }) : `[data-act=addstep][data-owner="${CSS.escape(unit)}"]`;
        }
        // A part's tab goes with it, and the finishing steps' with them or with the last of them. The tab before it is
        // chosen and takes the focus, unless something still open is in another. With no tabs left, the food's own
        // button takes it.
        const left = item ? edit.unitIdsOf(item) : [];
        if (item && !left.includes(unit)) {
          const open = opened && (opened.kind === 'step' ? edit.unitIdOf(plan, opened.id) : opened.id);
          const to = left.includes(open) ? open : left[Math.max(0, at - 1)];
          naming = null;
          tabs[item.id] = to;
          focus = left.length > 1 ? `#${CSS.escape('tab-' + to)}` : `[data-act=toggle][data-id="${CSS.escape(item.id)}"]`;
        }
      }
      break;
    }
    case 'kdel': {
      const k = kitchens.shownKitchen(doc, plan).id;
      const what = kitchenRemovalText(doc, k, b.dataset.kind, b.dataset.id, b.dataset.oven);
      if (!what) return;
      showSheet(removeHTML(what));
      removing = { kitchen: k, kind: b.dataset.kind, id: b.dataset.id, oven: b.dataset.oven };
      return;
    }
    case 'pickkitchen': u.kitchenShown = b.dataset.id; asking = null; break;
    case 'newkitchen': kitchens.newKitchen(doc); asking = null; break;
    case 'copykitchen': kitchens.copyKitchen(doc, kitchens.shownKitchen(doc, plan).id); asking = null; break;
    case 'oventoggle': {
      const k = kitchens.shownKitchen(doc, plan), open = pageOf(k.id).open;
      open[b.dataset.id] = !(open[b.dataset.id] ?? k.ovens.length === 1);
      if (asking?.oven === b.dataset.id) asking = null;
      focus = `[data-act=oventoggle][data-id="${CSS.escape(b.dataset.id)}"]`;
      break;
    }
    case 'addoven': {
      const k = kitchens.shownKitchen(doc, plan), oven = kitchens.addOven(doc, k.id);
      pageOf(k.id).open[oven.id] = true;
      focus = named('oven', oven.id);
      select = true;
      break;
    }
    case 'picksetup': {
      pageOf(kitchens.shownKitchen(doc, plan).id).shown[b.dataset.oven] = b.dataset.id;
      if (asking?.oven === b.dataset.oven) asking = null;
      break;
    }
    case 'asksetup': {
      const k = kitchens.shownKitchen(doc, plan), oven = k.ovens.find((o) => o.id === b.dataset.oven);
      if (!oven) return;
      asking = { kitchen: k.id, oven: oven.id, stays: placesOfOven(oven).filter((p) => p.every).map((p) => p.key), name: '', how: '' };
      focus = '.asking input';
      break;
    }
    case 'asknot': asking = null; focus = `[data-act=asksetup][data-oven="${CSS.escape(b.dataset.oven)}"]`; break;
    case 'makesetup': {
      if (!asking) return;
      // What's in the fields now, in case a change to one hasn't been heard.
      const box = b.closest('.asking'), said = (f) => box?.querySelector(`[data-ask=${f}]`)?.value ?? asking[f];
      const made = kitchens.addSetup(doc, asking.kitchen, asking.oven, { stays: asking.stays, name: said('name'), how: said('how') });
      if (made) { pageOf(asking.kitchen).shown[asking.oven] = made.id; focus = `#${CSS.escape(`stab-${asking.oven}-${made.id}`)}`; }
      asking = null;
      break;
    }
    case 'addshelf': {
      const shelf = kitchens.addShelf(doc, kitchens.shownKitchen(doc, plan).id, b.dataset.oven, b.dataset.setup);
      if (shelf) { focus = named('shelf', shelf.id); select = true; }
      break;
    }
    case 'kmove':
      still = b.getBoundingClientRect().top;
      focus = `[data-act=kmove][data-id="${CSS.escape(b.dataset.id)}"][data-v="${b.dataset.v}"]`;
      kitchens.moveShelf(doc, kitchens.shownKitchen(doc, plan).id, b.dataset.oven, b.dataset.id, +b.dataset.v);
      break;
    case 'addhob': focus = named('hob', kitchens.addHob(doc, kitchens.shownKitchen(doc, plan).id)?.id ?? ''); select = true; break;
    case 'addkit': focus = named('kit', kitchens.addKit(doc, b.dataset.kind).id); select = true; break;
    case 'twiceone': {
      const [a, other] = [b.dataset.a, b.dataset.b].map((id) => doc.kit.find((x) => x.id === id));
      if (!a || !other) return;
      if (kitchens.sameMeasures(a, other)) kitchens.makeOne(doc, a.id, other.id); else which = twins(a, other);
      focus = which ? '.twice button' : named('kit', a.id);
      break;
    }
    case 'twiceright': kitchens.makeOne(doc, b.dataset.a, b.dataset.b, b.dataset.right); which = null; focus = named('kit', b.dataset.a); break;
    case 'twicetwo': kitchens.theyAreTwo(doc, b.dataset.a, b.dataset.b); which = null; focus = named('kit', b.dataset.b); break;
    case 'twicenot': which = null; focus = '[data-act=twiceone]'; break;
    case 'toggle': {
      const open = (u.openItems ||= {});
      open[b.dataset.id] = !open[b.dataset.id];
      naming = null;
      if (!open[b.dataset.id] && opened && edit.itemOfUnit(plan, opened.kind === 'step' ? edit.unitIdOf(plan, opened.id) : opened.id)?.id === b.dataset.id) opened = null;
      focus = `[data-act=toggle][data-id="${CSS.escape(b.dataset.id)}"]`;
      break;
    }
    case 'openall':
      u.openItems = Object.fromEntries(plan.items.map((i) => [i.id, !!b.dataset.v]));
      naming = null;
      if (!b.dataset.v) opened = null;
      break;
    case 'tab': {
      const id = b.dataset.id, item = edit.itemOfUnit(plan, id);
      if (!item) return;
      if (b.getAttribute('aria-selected') !== 'true') {
        tabs[item.id] = id;
        naming = null;
        if (opened && edit.itemOfUnit(plan, opened.kind === 'step' ? edit.unitIdOf(plan, opened.id) : opened.id) === item) opened = null;
      } else if (!id.endsWith('~fin')) {
        // The chosen tab, pressed again: its name is typed in place, or in its About if that's open.
        select = true;
        if (opened?.kind === 'about' && opened.id === id) focus = '.editor [data-field=name]';
        else { naming = id; focus = '.tnamein'; }
      }
      break;
    }
    case 'open':
      if (opened?.kind === b.dataset.kind && opened.id === b.dataset.id) opened = null;
      else {
        openThing(b.dataset.kind, b.dataset.id);
        if (opened && !b.matches('.prow')) focus = rowOf(opened);
      }
      break;
    // The title of a part's About, pressed: its name is typed in the field under it, as from its chosen tab.
    case 'namepart': focus = '.editor [data-field=name]'; select = true; break;
    case 'done': if (opened) focus = rowOf(opened); opened = null; break;
    case 'undochanges': if (opened) edit.putBack(plan, opened.kind, opened.id, opened.was); break;
    case 'move':
      // Safari gives a tapped button no focus, so it's given here: the next press is on the same arrow.
      still = b.getBoundingClientRect().top;
      focus = `[data-act=move][data-kind=${b.dataset.kind}][data-id="${CSS.escape(b.dataset.id)}"][data-v="${b.dataset.v}"]`;
      edit.move(plan, b.dataset.kind, b.dataset.id, +b.dataset.v);
      break;
    case 'addstep': openThing('step', edit.addStep(plan, b.dataset.owner).id); focus = '.editor [data-field=label]'; select = byEnter; break;
    case 'addreminder': { const r = edit.addReminder(plan, b.dataset.id); if (byEnter && r) { focus = edited('reminder', r.id, 'label'); select = true; } break; }
    case 'addpart': openThing('about', edit.addPart(plan, b.dataset.id).id); focus = '.editor [data-field=name]'; break;
    case 'additem': {
      const item = edit.addItem(doc, plan);
      opened = naming = null;
      focus = `[data-edit=item][data-id="${CSS.escape(item.id)}"][data-field=name]`;
      select = true;
      break;
    }
    case 'addcourse': { const k = edit.addCourse(plan); if (byEnter) { focus = edited('course', k.id, 'name'); select = true; } break; }
    case 'addjob': { const j = edit.addJob(plan); if (byEnter) { focus = edited('job', j.id, 'name'); select = true; } break; }
    case 'autoall': edit.letPlacidoChoose(doc, plan); break;
    case 'newplan': edit.newPlan(doc, plan); break;
    case 'copyplan': edit.copyPlan(doc, plan); break;
    default: return;
  }
  settle(doc, held);
  rerender();
  if (focus) {
    const el = [focus].flat().map((sel) => sel && document.querySelector(sel)).find(Boolean);
    el?.focus();
    if (select) el?.select?.();
    // After a removal the page can be much shorter, and WebKit then leaves what has the focus out of sight. Only what
    // is wholly out of sight is brought in: a thing with any of it showing is the browser's to move, which lines a
    // button up with the window's edge to within a fraction of a pixel.
    const at = b.dataset.act === 'delyes' && el?.getBoundingClientRect();
    if (at && (at.bottom <= 0 || at.top >= innerHeight)) el.scrollIntoView({ block: 'center' });
  }
  if (still != null && ['move', 'kmove'].includes(document.activeElement?.dataset.act)) window.scrollBy(0, document.activeElement.getBoundingClientRect().top - still);
  // An editor that opened out of sight, from a link in Placido's verdict or at the foot of a long card.
  if (b.dataset.act === 'open' && opened) $('.editor')?.scrollIntoView({ block: 'nearest' });
  // A chosen tab that is partly out of its strip: giving it the focus doesn't bring it in.
  const tab = b.getAttribute('role') === 'tab' ? document.getElementById(b.id) : document.activeElement?.getAttribute('role') === 'tab' ? document.activeElement : null;
  tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  // A new setup's tab is the last in its strip, which may be scrolled away from it.
  if (b.dataset.act === 'asksetup') { const strip = $('.setups.asks > .ptabs'); if (strip) strip.scrollLeft = strip.scrollWidth; }
});

// A serving time picker gives every time it passes on the way to the one that's wanted. Each is worked out from
// the plan as it was when the field was entered, or the jobs and steps moved by each would never quite go back.
let retiming = null;
document.addEventListener('focusout', (e) => {
  if (e.target.dataset?.field === 'servedAt') retiming = null;
  // Leaving a tab's name puts the tab back. After a change to it has been taken in, so that's drawn once.
  if (e.target.matches?.('.tnamein')) { naming = null; setTimeout(rerender); }
  // Leaving the plan's date puts its words back.
  if (e.target.matches?.('.daydate input')) { dating = null; setTimeout(rerender); }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.name === 'theme' || el.name === 'themeInKey') { try { localStorage.setItem(THEME_KEY, el.value); } catch { /* per browser only */ } return applyTheme(); }
  // A chosen file is brought in at once, or asked about first where it takes the place of everything. The field
  // is emptied, so that choosing the same file again is a choice too.
  if (el.id === 'importFile' || el.id === 'swapFile') {
    const file = el.files[0], use = el.id === 'importFile' ? addPlans : askReplace;
    el.value = '';
    file?.text().then((x) => loadText(x, use));
    return;
  }
  takeNews();
  if (el.matches('select.mealpick') && el.value) { doc.currentPlanId = el.value; scrollToNow = true; return rerender(el); }
  if (el.matches('[data-plan-pick]')) { doc.currentPlanId = el.value; opened = naming = undoable = proposal = null; return rerender(el); }
  if (el.dataset.field === 'servedAt') {
    const plan = currentPlan();
    if (retiming?.plan === plan && retiming.id === el.dataset.id) restore(plan, retiming.was);
    else retiming = { plan, id: el.dataset.id, was: snapshot(plan) };
  }
  const own = el.dataset.edit === 'job' && el.dataset.field === 'doneBy' ? el.dataset.id : null;
  const held = planChanged(own);
  drawn = null;
  if (el.dataset.planField === 'name') { currentPlan().name = el.value; return rerender(el); }
  if (el.dataset.edit) {
    const plan = currentPlan(), kitchen = doc.kitchens.find((k) => k.id === plan.kitchenId) || doc.kitchens[0];
    edit.setField(plan, el.dataset.edit, el.dataset.id, el.dataset.field, el.type === 'checkbox' ? el.checked : el.value, el.dataset.step, kitchen, kitOf(doc, plan));
    settle(doc, held);
    save();
    // After the focus has moved on, so Tab lands where it was going.
    setTimeout(() => rerender(el));
  }
  if (el.dataset.ask && asking) {
    if (el.dataset.ask === 'stay') asking.stays = el.checked ? [...asking.stays, el.dataset.key] : asking.stays.filter((key) => key !== el.dataset.key);
    else asking[el.dataset.ask] = el.value;
    setTimeout(() => rerender(el));
  }
  if (el.dataset.kedit) {
    const k = kitchens.shownKitchen(doc, currentPlan()).id;
    kitchens.setField(doc, k, el.dataset.kedit, el.dataset.id, el.dataset.field, el.type === 'checkbox' ? el.checked : el.value, el.dataset.oven);
    settle(doc, held);
    save();
    setTimeout(() => rerender(el));
  }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'clockRange') { takeNews(); currentPlan().rehearsalTime = +el.value; scrollToNow = true; render(); return; }
  if (el.id === 'importBox') backup.text = el.value;
  if (el.matches('.mealtitle input')) el.style.width = Math.max(8, el.value.length + 1) + 'ch';
  if (el.parentElement?.matches('.autosize')) el.parentElement.dataset.value = el.value || ' ';
});

// The rows Enter moves along, and the "+ Add" that Enter presses from the last field of each. A step's row is its
// editor, but for its reminders, which are rows of their own.
const ROWS = [
  ['.rem', (row) => row.closest('.editor')?.querySelector('[data-act=addreminder]')],
  ['.editor', (row) => row.closest('.panel')?.querySelector('.pfoot [data-act=addstep]')],
  ['.course', () => $('[data-act=addcourse]')],
  ['.tbl.jobs tbody tr', () => $('[data-act=addjob]')],
  ['.kittbl tr[data-row]', (row) => $(`[data-act=addkit][data-kind=${row.matches('.pan') ? 'pan' : 'tin'}]`)],
  ['.hobtbl tr[data-row]', () => $('[data-act=addhob]')],
  ['.shelftbl tr[data-row]', (row) => row.closest('.spanel')?.querySelector('[data-act=addshelf]')],
];
// What Enter moves between: the fields that are typed in. A list or a tick box is passed over, and Tab still stops
// at it. Enter in a list is the browser's, to choose from it.
const TYPED = 'input:not([type=checkbox], [type=radio], [type=file], [type=range], [disabled])';
function fieldRow(el) {
  if (!el.matches?.(TYPED)) return null;
  for (const [sel, add] of ROWS) {
    const row = el.closest(sel);
    if (!row) continue;
    // The editor of a part's own details is no row: nothing is added after it.
    if (sel === '.editor' && el.dataset.edit !== 'step') return null;
    const fields = [...row.querySelectorAll(TYPED)].filter((x) => (sel !== '.editor' || !x.closest('.rem')) && x.checkVisibility());
    return { fields, add: () => add(row) };
  }
  return null;
}
// Enter held on "Remove" repeats, and by its first repeat the focus is on another button: the thing that took the
// place of what went, or its "+ Add". The repeats of that one press do nothing, so that it removes one thing and
// presses nothing else. Another key pressed meanwhile changes nothing; the next press of Enter is judged afresh.
let heldOnRemove = false;
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (!e.repeat) heldOnRemove = !!e.target.closest?.('[data-act=delyes]');
  else if (heldOnRemove) e.preventDefault();
}, true);

// byEnter: the "+ Add" being pressed is Enter's, so the cursor goes to the new row's first field.
let byEnter = false;
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
  const el = e.target, row = fieldRow(el);
  if (!row) return;
  e.preventDefault();
  // A key held down moves on once, and adds once.
  if (e.repeat) return;
  const next = row.fields[row.fields.indexOf(el) + 1];
  if (next) { next.focus(); next.select(); return; }
  const add = row.add();
  if (!add) return;
  // What was typed is taken in first, as it is when the field is left any other way.
  el.blur();
  byEnter = true;
  try { add.click(); } finally { byEnter = false; }
});

// Entering a one-line field selects what's in it, so that typing replaces it. It is selected at once, and again
// once the browser has put its own cursor down: WebKit does that after the focus has moved, and after a click where
// the text was selected already. A time or a date keeps the browser's own parts, and a note of several lines its
// cursor. A second click in the field puts the cursor where it lands, and a key ends it.
const ONE_LINE = 'input:is([type=text], [type=number], [type=search], [type=url], [type=tel], [type=email], :not([type])), .autosize > textarea, .tnamein';
// entered: { el, clicked } for the field the focus has just gone into, until a key or a second click.
let entered = null;
const selectSoon = (mine) => setTimeout(() => { if (entered === mine && document.activeElement === mine.el) mine.el.select(); });
document.addEventListener('focusin', (e) => {
  entered = null;
  if (restoring || !e.target.matches?.(ONE_LINE)) return;
  e.target.select();
  entered = { el: e.target, clicked: false };
  selectSoon(entered);
});
document.addEventListener('click', (e) => {
  const mine = entered;
  if (!mine) return;
  const { el } = mine;
  // A drag across part of it is the cook's own selection. A number field doesn't say what is selected.
  const part = el.selectionStart != null && el.selectionStart !== el.selectionEnd && el.selectionEnd - el.selectionStart < el.value.length;
  if (mine.clicked || el !== e.target || document.activeElement !== el || part) { entered = null; return; }
  mine.clicked = true;
  el.select();
  selectSoon(mine);
});
document.addEventListener('keydown', () => { entered = null; }, true);

// A food's parts are tabs: the arrow keys, Home and End move between them and choose as they go. F2 renames the
// chosen one. In a name typed in place, Enter keeps what's typed and Escape drops it.
document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (el.matches?.('.tnamein, .autosize > textarea') && (e.key === 'Enter' || e.key === 'Escape')) {
    e.preventDefault();
    if (e.key === 'Escape') { el.value = el.defaultValue; e.stopImmediatePropagation(); }
    el.blur();
    if (el.matches('.tnamein')) document.getElementById('tab-' + el.dataset.id)?.focus();
    return;
  }
  if (el.getAttribute?.('role') !== 'tab') return;
  const all = [...el.closest('[role=tablist]').querySelectorAll('[role=tab]')], i = all.indexOf(el);
  const to = e.key === 'F2' ? el : { ArrowRight: all[(i + 1) % all.length], ArrowLeft: all[(i - 1 + all.length) % all.length], Home: all[0], End: all.at(-1) }[e.key];
  if (!to) return;
  e.preventDefault();
  if (to === el && e.key !== 'F2') return;
  const id = to.id;
  to.click();
  if (e.key !== 'F2') document.getElementById(id)?.focus();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#modal').hidden) closeSheet();
  else if (isCook() && anyOpen) { anyOpen = false; rerender(); }
  else if (isCook()) location.hash = '#plan';
});

addEventListener('hashchange', () => {
  // Going to another page is leaving the field, so what's typed in it counts.
  document.activeElement?.blur();
  if (OLD[location.hash]) history.replaceState(null, '', OLD[location.hash]);
  closeSheet();
  if (view() !== 'backup') backup = { ...NO_LOADS };
  welcomeSaid = '';
  window.scrollTo(0, 0);
  showing = anyOpen = false;
  colTop = 0;
  urgent = new Set();
  clearTimeout(homeward);
  away = null;
  // Nothing slides into a page just arrived at: its rows were last measured on another page, or in one column.
  release();
  letGo = false;
  touched();
  cookLock();
  render();
});

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { cookLock(); takeNews(); render(); } });

addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { takeNews(); rerender(); } });

// On real time, the clock moves the plan on.
setInterval(() => { if (currentPlan().rehearsalTime == null && (isCook() || $('#modal').hidden)) rerender(); }, 30000);

// Offline once loaded. Refused on file:// and in some private windows: the app still works online.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// iOS shows :active only on a page that listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true });
applyTheme();
fillStaticText();
render();
touched();
cookLock();
document.fonts?.ready.then(fit);
