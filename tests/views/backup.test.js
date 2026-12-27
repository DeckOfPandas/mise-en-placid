// Save, the first visit, and the notice that points at Save: what they say and what they offer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS, t } from '../../js/strings.js';
import { backupHTML, lastCopyText, refusedHTML, sinceText } from '../../js/views/backup.js';
import { welcomeHTML } from '../../js/views/welcome.js';
import { noticeHTML, replaceHTML } from '../../js/views/sheet.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const page = (state = {}) => backupHTML({ plans: 2, kitchens: 2, ...state });
// A block of the page, from its heading to the next block.
const block = (html, title) => html.slice(html.indexOf(`${title}</h3>`)).split('</section>')[0];

/* ---------- Keep a copy ---------- */

test('what has changed since the last copy is one sentence', () => {
  const said = (plans, kitchen = false) => sinceText({ plans, kitchen });
  assert.equal(said(['Christmas dinner']), 'Christmas dinner has changed since.');
  assert.equal(said(['Christmas dinner', 'Boxing Day']), 'Christmas dinner and Boxing Day have changed since.');
  assert.equal(said(['Christmas dinner', 'Boxing Day', 'New Year']), 'Christmas dinner, Boxing Day and New Year have changed since.');
  assert.equal(said(['a', 'b', 'c', 'd']), '4 plans have changed since.');
  assert.equal(said([], true), 'The kitchen and kit have changed since.');
  assert.equal(said([]), 'Nothing has changed since.');
  // Plans and the kitchen: the plans' sentence alone.
  assert.equal(said(['Christmas dinner'], true), 'Christmas dinner has changed since.');
  assert.equal(said(['a', 'b', 'c', 'd'], true), '4 plans have changed since.');
});

test('the last copy has its time and its day; with nothing to compare, the date line alone; with no copy, "No copy yet."', () => {
  assert.equal(lastCopyText(null), 'No copy yet.');
  assert.equal(lastCopyText('2026-12-18T16:40'), 'Last copy 16:40 on Friday 18 December.');
  assert.equal(lastCopyText('2026-12-18T16:40', { plans: [], kitchen: false }), 'Last copy 16:40 on Friday 18 December. Nothing has changed since.');
  assert.equal(lastCopyText('2026-01-03T09:05', { plans: ['Lunch'], kitchen: false }), 'Last copy 09:05 on Saturday 3 January. Lunch has changed since.');
  // The time is drawn as every time is, in the mono face.
  assert.match(page({ last: '2026-12-18T16:40' }), /<p class="last" id="lastCopy" role="status">Last copy <time class="time">16:40<\/time> on Friday 18 December\.<\/p>/);
});

test('Keep a copy counts what goes in the file, and one of a thing is singular', () => {
  assert.match(text(page()), /Keep a copy Everything goes in one file: 2 plans, 2 kitchens and all the kit\. No copy yet\. Download a copy/);
  assert.match(text(page({ plans: 1, kitchens: 1 })), /Everything goes in one file: 1 plan, 1 kitchen and all the kit\./);
});

/* ---------- the page ---------- */

test('the page is three blocks, each a section named by its heading, then the laptop note', () => {
  const html = page();
  assert.deepEqual([...html.matchAll(/<section class="block" aria-labelledby="(\w+)"><h3 id="\1">([^<]+)<\/h3>/g)].map((m) => m[2]), ['Keep a copy', 'Bring a copy back', 'Start again']);
  assert.match(text(html), /Laptop to iPad: download a copy here, open the app from the iPad’s Home Screen, and bring the copy back there\.$/);
  assert.match(html, /<p class="aside"><b>Laptop to iPad:<\/b> /);
  assert.match(readFileSync('index.html', 'utf8'), /<section id="v-backup" class="view wrap" hidden>\s*<h2 data-t="backup.title"><\/h2>/);
  assert.equal(STRINGS['backup.title'], 'Save');
});

test('"Download a copy" is the page’s one primary button, whatever the page is showing', () => {
  for (const html of [page(), page({ unread: true, pasting: true, said: refusedHTML('No') })]) {
    const primary = [...html.matchAll(/<(?:button|a|label)[^>]*class="[^"]*\bprimary\b[^"]*"[^>]*>([^<]*)/g)].map((m) => m[1]);
    assert.deepEqual(primary, ['Download a copy']);
  }
});

test('Bring a copy back: a file chooser that is a real file input, a link to paste, the status, and the example as a link in a sentence', () => {
  const html = block(page(), 'Bring a copy back');
  assert.match(text(html), /^Bring a copy back These plans join the ones that are already here, with any kitchen and kit they need\. Nothing that is already here changes\. Choose a file Paste JSON instead No file to hand\? Add the built-in Christmas example \.$/);
  // The input is inside its label, so a tap opens the chooser with no script between.
  assert.match(html, /<label class="btn secondary filebtn">Choose a file<input type="file" class="vh" id="importFile" accept="[^"]+"><\/label>/);
  assert.match(html, /<button class="quiet" type="button" data-act="paste" aria-expanded="false" aria-controls="pasteBox">Paste JSON instead<\/button>/);
  assert.match(html, /<div id="pasteBox" class="pastebox" hidden><\/div>/);
  assert.match(html, /<div id="loadStatus" class="status" role="status"><\/div>/);
  assert.match(html, /<p class="nofile">No file to hand\? <button class="quiet" type="button" data-act="example">Add the built-in Christmas example<\/button>\.<\/p>/);
  // No second button: nothing here says "add" until a file is chosen.
  assert.doesNotMatch(html, /data-act="import"/);
});

test('"Paste JSON instead" opens a text box that keeps what was typed, with "Bring it in" beside it', () => {
  const html = block(page({ pasting: true, text: '{ "a": "<b>" }' }), 'Bring a copy back');
  assert.match(html, /aria-expanded="true" aria-controls="pasteBox"/);
  assert.match(html, /<div id="pasteBox" class="pastebox"><textarea id="importBox" aria-label="[^"]+">\{ &quot;a&quot;: &quot;&lt;b&gt;&quot; \}<\/textarea>\s*<button class="btn secondary" type="button" data-act="import">Bring it in<\/button><\/div>/);
});

test('what a load did, or why it was refused, is said in the block’s status', () => {
  const html = block(page({ said: refusedHTML('That isn’t a saved plan <1>.') }), 'Bring a copy back');
  assert.match(html, /<div id="loadStatus" class="status" role="status"><p class="why"><span class="badge[^>]*>[\s\S]*?<\/span><span>That isn’t a saved plan &lt;1&gt;\.<\/span><\/p><\/div>/);
});

test('Start again: two links that say they ask first, the file one a real file input', () => {
  const html = block(page(), 'Start again');
  assert.match(text(html), /^Start again Both of these take away every plan, kitchen and piece of kit here\. They ask first\. Swap everything for a file Empty the lot/);
  assert.match(html, /<label class="quiet filebtn">Swap everything for a file<input type="file" class="vh" id="swapFile" accept="[^"]+"><\/label>/);
  assert.match(html, /<button class="quiet" type="button" data-act="reset">Empty the lot<\/button>/);
});

test('two questions: swapping asks about the file and names its plans; emptying asks about the lot and names none', () => {
  const swap = text(replaceHTML(3, ['Christmas dinner', 'Boxing Day'])), empty = text(replaceHTML(3));
  const note = text(`<p>${t('replace.note', { n: 3 })}</p>`);
  assert.equal(swap, `Swap everything here for this file? The file has 2 plans: Christmas dinner, Boxing Day. ${note} Keep what’s here Swap`);
  assert.equal(empty, `Empty the lot? ${note} Keep what’s here Empty it`);
  assert.match(replaceHTML(3, ['Lunch <1>']), /The file has 1 plan: Lunch &lt;1&gt;\./);
  // One act behind both, and neither says "replace": emptying replaces nothing.
  for (const html of [replaceHTML(3, ['Lunch']), replaceHTML(3)]) {
    assert.match(html, /<button class="btn secondary" type="button" data-act="replace">/);
    assert.doesNotMatch(text(html), /replace/i);
  }
});

/* ---------- saved data that can't be read ---------- */

test('on Save, Placido says he can’t read what was saved, with the "!" badge, and offers the unreadable copy', () => {
  const html = page({ unread: true }), bubble = html.slice(0, html.indexOf('<div class="blocks">'));
  assert.match(bubble, /^<div class="says unreadable" role="alert"><svg class="bot"/);
  assert.match(text(bubble), /I can’t read what was saved here\. It’s still here and I haven’t touched it\. Keep the unreadable copy before anything else\. Download the unreadable copy/);
  // Told by its badge and its words: the badge is the broken one, with its name spoken.
  assert.match(bubble, /<span class="badge[^"]*\bbroken\b[^"]*"/);
  assert.match(bubble, /<button class="btn secondary" type="button" data-act="downloadoriginal">Download the unreadable copy<\/button>/);
  assert.match(bubble, /data-act="forget"/);
  assert.doesNotMatch(page(), /unreadable|downloadoriginal/);
});

test('on other pages the notice says the unreadable copy is safe, and its "Save" is a link to the page', () => {
  const html = noticeHTML({ unread: true, paused: false, cantSave: false });
  assert.equal(text(html).replace(/^\S+ /, ''), 'What was saved here can’t be read, so this is a fresh start. The unreadable copy is safe, and Save has it.');
  assert.match(html, /and <a class="quiet" href="#backup">Save<\/a> has it\./);
  assert.doesNotMatch(html, /<button/);
});

/* ---------- the first visit ---------- */

test('the first visit: the logo and its tagline are the h1, then Placido’s hello and three numbered rows', () => {
  const html = welcomeHTML();
  assert.match(html, /^<h1 class="lockup full"><svg class="bot wm-bot"[\s\S]*?<span class="wm" aria-label="Mise en Placid">[\s\S]*?<small class="tag-line">When do the potatoes go in\?<\/small><\/h1>/);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(text(html), /Hello, I’m Placido\. Give me a kitchen, a menu and a time to eat\. I’ll work out what goes in which oven, on which shelf, in which tin, and when\./);
  const rows = [...html.matchAll(/<li><a class="stepto" href="(#\w+)"><span class="num" aria-hidden="true">(\d)<\/span>\s*<span class="what"><b>([^<]+)<\/b><small>([^<]+)<\/small><\/span><span class="chev" aria-hidden="true">›<\/span><\/a><\/li>/g)];
  assert.deepEqual(rows.map((m) => m.slice(1)), [
    ['#kitchen', '1', 'Describe the kitchen', 'Ovens, shelves and tins. Only needed once.'],
    ['#food', '2', 'Write the menu', 'Each food, and the steps to cook it'],
    ['#plan', '3', 'See the plan', 'Rehearse it, then cook from it'],
  ]);
  assert.match(html, /<ol class="steps">/);
});

test('the first visit offers a saved plan and the example as two secondary buttons, and has no primary one', () => {
  const html = welcomeHTML({ homeScreen: true });
  const offered = [...html.matchAll(/<(a|button) class="btn ([a-z]+)"([^>]*)>([^<]+)/g)].map((m) => [m[1], m[2], m[4]]);
  assert.deepEqual(offered, [['a', 'secondary', 'Load a saved plan'], ['button', 'secondary', 'Look at an example']]);
  assert.match(html, /<a class="btn secondary" href="#backup">Load a saved plan<\/a>/);
  assert.match(html, /data-act="example">Look at an example</);
  assert.doesNotMatch(html, /\bprimary\b/);
});

test('the Home Screen note shows only when asked for', () => {
  assert.match(text(welcomeHTML({ homeScreen: true })), /On an iPad\? Put this on the Home Screen first\. Share, then Add to Home Screen\. Plans made in a browser tab stay in that tab\.$/);
  assert.doesNotMatch(welcomeHTML(), /Home Screen/);
  assert.doesNotMatch(welcomeHTML({ homeScreen: false }), /Home Screen/);
});

/* ---------- the header, and the words ---------- */

test('the header is the face, then the name on one line with no tagline, and five tabs: Cook first, and Save a link like the others', () => {
  const html = readFileSync('index.html', 'utf8'), header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.equal((header.match(/<h1\b/g) || []).length, 1);
  assert.match(header, /<h1 class="lockup"><a href="#plan" data-t-aria="app.name"><svg class="bot[\s\S]*?<span class="wm" aria-hidden="true">[\s\S]*?<\/span><\/a><\/h1>/, 'expected the logo to be the heading, and a link to Plan named for the app');
  assert.doesNotMatch(header, /app\.sub|tag-line|<button/);
  assert.deepEqual([...header.matchAll(/<a href="(#\w+)"(?: class="main")? data-t="(nav\.\w+)"><\/a>/g)].map((m) => [m[1], STRINGS[m[2]]]),
    [['#cook', 'Cook'], ['#plan', 'Plan'], ['#food', 'Food'], ['#kitchen', 'Kitchen'], ['#backup', 'Save']]);
});

test('nothing on these pages says "you" or "your", and Placido says "I" only in his bubbles', () => {
  const words = Object.entries(STRINGS).filter(([k]) => /^(backup|welcome|nav)\.|^notice\.unread$|^replace\.file$/.test(k));
  assert.ok(words.length > 40, `expected the pages' strings, found ${words.length}`);
  for (const [k, s] of words) assert.doesNotMatch(JSON.stringify(s), /\byou(r|rs)?\b/i, k);
  const first = words.filter(([, s]) => /\bI\b|\bI’/.test(JSON.stringify(s))).map(([k]) => k);
  assert.deepEqual(first, ['welcome.hello', 'welcome.lead', 'backup.unread', 'backup.unreadNote']);
});
