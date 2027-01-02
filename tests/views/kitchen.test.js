// The Kitchen page as HTML: kitchens as tabs, ovens as cards that fold, the hob and the kit as tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitchenHTML, kitchenRemovalText, KIT_KINDS } from '../../js/views/kitchen.js';
import { removalText } from '../../js/views/food.js';
import { removeHTML } from '../../js/views/sheet.js';
import { placesOfOven } from '../../js/model/ovens.js';
import * as kitchens from '../../js/model/kitchens.js';
import { t } from '../../js/strings.js';
import { christmas, homeKit, homeOvens, meal, plainOven, roasts } from '../helpers.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const count = (html, what) => html.split(what).length - 1;
const all = (html, re) => [...html.matchAll(re)].map((m) => text(m[1]));
// The three-oven kitchen, with its kit and a bridged zone, cooking one plan.
function home() {
  const { doc, plan } = roasts([['Ham', '11:00', '12:00', { cm: 9 }]], homeOvens()), k = doc.kitchens[0];
  doc.kit = homeKit();
  plan.name = 'Christmas dinner';
  k.name = 'Home';
  k.hobZones = [{ id: 'tr', name: 'Top right', note: 'high' }, { id: 'br', name: 'Bottom right', note: '' }, { id: 'bridge', name: 'Right side bridged', note: '', occupies: ['tr', 'br'] }];
  return { doc, plan, k, bot: k.ovens[1] };
}
const open = (...ids) => Object.fromEntries(ids.map((id) => [id, true]));
const cells = (html, head) => all(html, new RegExp(`<td[^>]*data-th="${head}">(.*?)</td>`, 'gs'));
const ovens = (html) => html.split('<article class="oven').slice(1).map((o) => o.slice(0, o.indexOf('</article>')));

test('kitchens are tabs joined to one panel, each with its name and the plans that cook there', () => {
  const { doc, plan, k } = home();
  const other = { id: 'other', name: 'Other kitchen', ovens: [], hobZones: [] };
  doc.kitchens.push(other);
  const html = kitchenHTML(doc, plan);
  assert.match(html, /^<div class="parts kitchens first"><div class="ptabs"><div class="ptablist" style="--tabs:2" role="tablist" aria-label="Kitchens">/);
  assert.deepEqual(all(html, /<button type="button" role="tab" class="ptab ktab"[^>]*>(.*?)<\/button>/gs), ['Home Christmas dinner cooks here', 'Other kitchen No plans cook here yet']);
  assert.deepEqual(all(html, /role="tab" class="ptab ktab" id="ktab-\w+" (aria-selected="\w+" aria-controls="kpanel" tabindex="-?\d")/g), ['aria-selected="true" aria-controls="kpanel" tabindex="0"', 'aria-selected="false" aria-controls="kpanel" tabindex="-1"']);
  assert.match(html, new RegExp(`<div class="panel kpanel" id="kpanel" role="tabpanel" aria-labelledby="ktab-${k.id}">`));
  // "+ Add a kitchen" follows the tabs, in their strip.
  assert.match(html, /<\/div>\s*<span class="ptabadd"><button class="btn add" type="button" data-act="newkitchen">\+ Add a kitchen<\/button><\/span><\/div>\s*<div class="panel kpanel"/);
  // The line under a name: one plan, two by name, more by number.
  const line = (n) => { doc.plans = ['Christmas dinner', 'Boxing Day', 'New Year'].slice(0, n).map((name, i) => ({ ...plan, id: 'p' + i, name, kitchenId: k.id })); return all(kitchenHTML(doc, doc.plans[0] || plan), /<span class="tsub">(.*?)<\/span>/g)[0]; };
  assert.deepEqual([1, 2, 3].map(line), ['Christmas dinner cooks here', 'Christmas dinner and Boxing Day cook here', '3 plans cook here']);
  // The second kitchen shown: the panel's corner is no longer the first tab's.
  doc.ui.kitchenShown = other.id;
  assert.match(kitchenHTML(doc, doc.plans[0]), /^<div class="parts kitchens">/);
});

test('the panel\'s head has the kitchen\'s name typed in place, "Copy this kitchen", and a removal when there is more than one', () => {
  const { doc, plan, k } = home();
  const head = (html) => html.slice(html.indexOf('<div class="khead">'), html.indexOf('<h3>'));
  const one = head(kitchenHTML(doc, plan));
  assert.match(one, new RegExp(`<span class="dn autosize" data-value="Home"><textarea data-kedit="kitchen" data-id="${k.id}" data-field="name" rows="1" aria-label="Name of this kitchen">Home</textarea></span>`));
  assert.equal(text(one), 'Home Copy this kitchen');
  doc.kitchens.push({ id: 'other', name: 'Other kitchen', ovens: [], hobZones: [] });
  const two = head(kitchenHTML(doc, plan));
  assert.equal(text(two), 'Home Copy this kitchen ✕ Remove this kitchen');
  assert.match(two, new RegExp(`data-act="kdel" data-kind="kitchen" data-id="${k.id}"`));
  // The page's parts, in order.
  assert.deepEqual(all(kitchenHTML(doc, plan), /<h[23][^>]*>(.*?)<\/h[23]>/g), ['Ovens', 'Hob', 'Kit']);
});

test('a folded oven is one button: its name, one line about it, and a small picture of each setup with its name', () => {
  const { doc, plan } = home(), html = kitchenHTML(doc, plan), cards = ovens(html);
  assert.equal(cards.length, 3);
  for (const c of cards) assert.match(c, /^"><button type="button" class="dhead ohead row-btn" data-act="oventoggle" data-id="\w+" aria-expanded="false"><span class="tri" aria-hidden="true">▸<\/span>/);
  assert.deepEqual(all(html, /<span class="osum">(.*?)<\/span>/g), ['Fan, grill, microwave 800 W · 48 × 40cm inside · 250°C at most', 'Fan · 49 × 40cm inside · 220°C at most', 'Fan, microwave 1,000 W · 35 × 35cm inside']);
  assert.deepEqual(cards.map((c) => all(c, /<small>(.*?)<\/small>/g)), [['Lower runner', 'Middle runner', 'Upper runner'], ['Two shelves', 'Tall below', 'Tall above', 'One shelf'], ['']]);
  // The pictures are hidden from a screen reader, which hears the setups' names instead.
  assert.equal(count(html, '<span class="osmalls" aria-hidden="true">'), 3);
  assert.deepEqual(all(html, /<span class="vh">(Shelf setups.*?)<\/span>/g), ['Shelf setups: Lower runner, Middle runner and Upper runner.', 'Shelf setups: Two shelves, Tall below, Tall above and One shelf.']);
  assert.equal(count(html, 'data-kedit="oven"'), 0, 'expected no fields in a folded oven');
  // A kitchen's only oven starts open.
  doc.kitchens[0].ovens.length = 1;
  assert.equal(count(kitchenHTML(doc, plan), '<article class="oven open">'), 1);
  assert.equal(count(kitchenHTML(doc, plan, { open: { top: false } }), '<article class="oven open">'), 0);
});

test('an open oven has its name typed in place, its removal by name, and its fields in one row', () => {
  const { doc, plan } = home(), html = kitchenHTML(doc, plan, { open: open('top', 'bot') }), cards = ovens(html);
  assert.deepEqual(cards.map((c) => c.startsWith(' open">')), [true, true, false], 'expected more than one oven open at a time');
  const top = cards[0], bot = cards[1];
  assert.match(top, /<button type="button" class="row-btn fold" data-act="oventoggle" data-id="top" aria-expanded="true" aria-label="Close Top oven"><span class="tri" aria-hidden="true">▾<\/span><\/button>/);
  assert.match(top, /<span class="dn autosize" data-value="Top oven"><textarea data-kedit="oven" data-id="top" data-field="name" rows="1" aria-label="Name of this oven">Top oven<\/textarea><\/span>/);
  assert.match(top, /<button type="button" class="quiet" data-act="kdel" data-kind="oven" data-id="top"><span aria-hidden="true">✕<\/span> Remove Top oven<\/button>/);
  const fields = (c) => text(c.slice(c.indexOf('<div class="ofields">'), c.indexOf('<div class="menuhead setupshead">'))).replace(/Fan Conventional Doesn’t roast/, '·');
  assert.equal(fields(top), 'Roasts · Grills Microwaves Microwave power (W) Inside width (cm) Inside depth (cm) Hottest it goes (°C) Heats up from cold in (mins)');
  assert.equal(fields(bot), 'Roasts · Grills Microwaves Inside width (cm) Inside depth (cm) Hottest it goes (°C) Heats up from cold in (mins)');
  // How long it takes to heat: its own minutes, and with none the usual 10 shown faintly. An oven that never roasts has nothing to heat.
  const heat = (c) => c.match(/<input type="number" inputmode="numeric" min="0" step="1" data-kedit="oven" data-id="\w+" data-field="heatMins" placeholder="10" value="(\d*)">/)?.[1];
  assert.equal(heat(top), '', 'expected an oven that says nothing to show the usual 10 faintly');
  doc.kitchens[0].ovens[0].heatMins = 25;
  doc.kitchens[0].ovens[1].heatMins = null;
  const again = ovens(kitchenHTML(doc, plan, { open: open('top', 'bot') }));
  assert.deepEqual([heat(again[0]), heat(again[1])], ['25', '']);
  doc.kitchens[0].ovens[0].kind = 'none';
  const cold = ovens(kitchenHTML(doc, plan, { open: open('top', 'bot') }))[0];
  assert.equal(heat(cold), undefined);
  assert.doesNotMatch(fields(cold), /Heats up|Hottest/);
  assert.equal(text(top.slice(top.indexOf('<div class="menuhead setupshead">'), top.indexOf('<div class="parts setups'))), 'Shelf setups the ways its racks can go. Placido picks one, and may change it mid-cook.');
});

test('a setup\'s picture is drawn to scale: a box as tall as the inside, each shelf at its depth, a stay-put shelf marked, and words where there is room', () => {
  const { doc, plan } = home(), html = kitchenHTML(doc, plan, { open: open('bot'), shown: { bot: 'below' } });
  const tabs = html.slice(html.indexOf('<div class="ptabs stabs">'), html.indexOf('<div class="panel spanel"'));
  const pictures = [...tabs.matchAll(/<span class="inside" aria-hidden="true" style="height:([\d.]+)px">(.*?)<\/span><\/button>/gs)];
  // 29.5cm at 4px to a centimetre, the same for all four.
  assert.deepEqual(pictures.map((m) => m[1]), ['118', '118', '118', '118']);
  const shelves = (m) => [...m[2].matchAll(/<i class="ishelf( stays)?" style="top:([\d.]+)px"><\/i>/g)].map((x) => x[2] + (x[1] ? '*' : ''));
  assert.deepEqual(pictures.map(shelves), [['68', '118*'], ['24', '118*'], ['92', '118*'], ['118*']]);
  // "Base", not "Base shelf", and the headroom as typed; every space here is at least 18px tall.
  assert.deepEqual(pictures.map((m) => all(m[2], /<span class="ispace"[^>]*>(.*?<\/b>)<\/span>/g)), [['Middle 17cm', 'Base 11cm'], ['Upper 6cm', 'Base 23cm'], ['Lower 23cm', 'Base 6.5cm'], ['Base 29cm']]);
  assert.match(pictures[1][2], /<span class="ispace" style="top:0px;height:24px"><span>Upper<\/span><b>6cm<\/b><\/span>/);
  // A space 18px tall or more has its words, and one under that has none: 5cm is 20px, 4cm is 16px.
  doc.kitchens[0].ovens[1].setups[0].shelves[0].headroomCm = 5;
  assert.match(kitchenHTML(doc, plan, { open: open('bot'), shown: { bot: 'below' } }), /<span class="ispace" style="top:0px;height:20px"><span>Middle<\/span><b>5cm<\/b><\/span>/);
  doc.kitchens[0].ovens[1].setups[0].shelves[0].headroomCm = 17;
  doc.kitchens[0].ovens[1].setups[1].shelves[0].headroomCm = 4;
  const thin = kitchenHTML(doc, plan, { open: open('bot'), shown: { bot: 'below' } });
  assert.equal(count(thin, '<span>Upper</span>'), 0);
  // An inside over 130px tall at 4px to a centimetre is drawn smaller, and all of its setups with it.
  doc.kitchens[0].ovens[1].setups[3].shelves[0].headroomCm = 52;
  const tall = kitchenHTML(doc, plan, { open: open('bot') });
  assert.deepEqual(all(tall.slice(tall.indexOf('<div class="ptabs stabs">')), /<span class="inside" aria-hidden="true" style="height:([\d.]+)px">/g), ['130', '130', '130', '130']);
  // The small pictures on a folded oven: 2.4px to a centimetre, and no words.
  const folded = ovens(kitchenHTML(home().doc, plan))[1];
  assert.deepEqual(all(folded, /<span class="inside small" aria-hidden="true" style="height:([\d.]+)px">/g), ['70.8', '70.8', '70.8', '70.8']);
  assert.equal(count(folded, 'class="ispace"'), 0);
});

test('the pictures are the tabs: the chosen setup\'s joins the panel of its shelves, and "+ Add a shelf setup" follows', () => {
  const { doc, plan } = home(), html = kitchenHTML(doc, plan, { open: open('bot'), shown: { bot: 'below' } }), card = ovens(html)[1];
  assert.match(card, /<div class="parts setups">\s*<div class="ptabs stabs"><div class="ptablist" style="--tabs:4" role="tablist" aria-label="Shelf setups of the Bottom oven">/);
  assert.deepEqual(all(card, /<span class="tname">(.*?)<\/span>/g), ['Two shelves', 'Tall below', 'Tall above', 'One shelf']);
  assert.deepEqual(all(card, /class="ptab stab" id="(stab-bot-\w+" aria-selected="\w+)"/g), ['stab-bot-two" aria-selected="false', 'stab-bot-below" aria-selected="true', 'stab-bot-above" aria-selected="false', 'stab-bot-one" aria-selected="false']);
  assert.match(card, /<span class="ptabadd"><button class="btn add" type="button" data-act="asksetup" data-oven="bot">\+ Add a shelf setup<\/button><\/span>/);
  assert.match(card, /<div class="panel spanel" id="spanel-bot" role="tabpanel" aria-labelledby="stab-bot-below">/);
  const head = card.slice(card.indexOf('<div class="setuphead">'), card.indexOf('<table'));
  assert.equal(text(head), 'Name of this setup How to set it ✕ Remove this setup');
  assert.match(head, /<input data-kedit="setup" data-id="below" data-field="name" data-oven="bot" value="Tall below">/);
  assert.match(head, /data-act="kdel" data-kind="setup" data-id="below" data-oven="bot"/);
  // With nothing chosen, the first setup shows, and the panel's corner is its tab's.
  assert.match(ovens(kitchenHTML(doc, plan, { open: open('bot') }))[1], /<div class="parts setups first">/);
  // An oven with one setup shows its one picture with no name, no tabs, and no fields for the setup.
  const combi = ovens(kitchenHTML(doc, plan, { open: open('combi') }))[2];
  assert.deepEqual([count(combi, 'role="tab"'), count(combi, 'class="tname"'), count(combi, 'data-kedit="setup"'), count(combi, 'data-kind="setup"'), count(combi, 'class="inside"')], [0, 0, 0, 0, 1]);
  assert.match(combi, /data-act="asksetup" data-oven="combi"/);
});

test('a setup\'s shelves are a table: order, shelf, headroom, crisps well, when moving, what fits, and a bare "✕"', () => {
  const { doc, plan } = home(), html = kitchenHTML(doc, plan, { open: open('bot'), shown: { bot: 'below' } }), card = ovens(html)[1];
  const table = card.slice(card.indexOf('<table class="tbl shelftbl many">'), card.indexOf('</table>'));
  assert.deepEqual(all(table, /<th scope="col">(.*?)<\/th>/g), ['Order', 'Shelf', 'Headroom (cm)', 'Crisps well', 'When moving', 'What fits', 'Remove']);
  assert.equal(count(table, '<tr'), 3);
  // No field has a label of its own: each takes its column's name.
  assert.deepEqual(all(table, /<(?:input|select)[^>]*aria-label="([^"]*)"/g), ['Shelf', 'Headroom (cm)', 'Crisps well', 'Shelf', 'Headroom (cm)', 'Crisps well']);
  assert.equal(count(table, '<label'), 0);
  assert.deepEqual(cells(table, 'When moving'), ['↕ Moves', 'Stays put']);
  assert.match(table, /<b>Stays put<\/b>/);
  assert.match(table, /<span class="moves">↕ Moves<\/span>/);
  assert.deepEqual(cells(table, 'What fits'), ['Only QZ 90 medium, QZ 90 shallow (1) and (2).', 'Everything but WX 50 cast iron, which is too big for this oven.']);
  // The arrows: the top shelf can't go up, nor the bottom one down.
  assert.deepEqual(all(table, /<button type="button" class="btn secondary arrow" data-act="kmove" data-oven="bot" (data-id="[\w-]+" data-v="-?1" aria-label="[^"]*"(?: aria-disabled="true")?)>/g), [
    'data-id="below-upper" data-v="-1" aria-label="Move Upper shelf up" aria-disabled="true"', 'data-id="below-upper" data-v="1" aria-label="Move Upper shelf down"',
    'data-id="below-base" data-v="-1" aria-label="Move Base shelf up"', 'data-id="below-base" data-v="1" aria-label="Move Base shelf down" aria-disabled="true"']);
  assert.equal(count(table, ' disabled'), 0, 'expected an arrow with nowhere to go to stay focusable');
  assert.match(table, /<td class="x"><button type="button" class="quiet bare" data-act="kdel" data-kind="shelf" data-id="below-upper" data-oven="bot" aria-label="Remove Upper shelf"><span aria-hidden="true">✕<\/span><\/button><\/td>/);
  // Under the table: "+ Add a shelf", and what stays put.
  const foot = card.slice(card.indexOf('<div class="pfoot">'));
  assert.equal(text(foot), '+ Add a shelf Base shelf is in every setup, so food on it stays in while the others move.');
  assert.match(foot, /<button class="btn add" type="button" data-act="addshelf" data-oven="bot" data-setup="below">/);
  // With one setup there is no "When moving", and in an oven that grills the top shelf is named.
  const top = ovens(kitchenHTML(doc, plan, { open: open('top') }))[0], combi = ovens(kitchenHTML(doc, plan, { open: open('combi') }))[2];
  assert.deepEqual(all(combi, /<th scope="col">(.*?)<\/th>/g), ['Order', 'Shelf', 'Headroom (cm)', 'Crisps well', 'What fits', 'Remove']);
  assert.equal(text(top.slice(top.indexOf('<div class="pfoot">'))), '+ Add a shelf The top shelf is the one under the grill.');
});

test('"When moving" says a shelf is in the same place in some setups, by name', () => {
  const { doc, plan, bot } = home();
  bot.setups.push({ id: 'five', name: 'Three', how: '', shelves: [{ id: 'five-middle', name: 'Middle shelf', headroomCm: 17, crisps: true }, { id: 'five-base', name: 'Base shelf', headroomCm: 12.5, crisps: false }] });
  assert.deepEqual(cells(kitchenHTML(doc, plan, { open: open('bot'), shown: { bot: 'five' } }), 'When moving'), ['Same place in Two shelves', 'Stays put']);
});

test('"What fits" is one sentence, the shorter list winning, with up to three names for each reason', () => {
  const { doc, plan, bot } = home(), says = (headroom, kit = homeKit()) => { bot.setups[3].shelves[0].headroomCm = headroom; doc.kit = kit; return cells(kitchenHTML(doc, plan, { open: open('bot'), shown: { bot: 'one' } }), 'What fits')[0]; };
  const all8 = homeKit(), noCastIron = all8.filter((x) => x.name !== 'WX 50 cast iron');
  assert.equal(says(29, noCastIron), 'Everything is fine.');
  assert.equal(says(29), 'Everything but WX 50 cast iron, which is too big for this oven.');
  assert.equal(says(16), 'Everything but WX 50 cast iron, which is too big for this oven, and WX 60 oval casserole, which is too tall.');
  assert.equal(says(6), 'Only QZ 90 medium, QZ 90 shallow (1) and (2).');
  assert.equal(says(1), '? Nothing fits here.');
  assert.match(kitchenHTML(doc, plan, { open: open('bot'), shown: { bot: 'one' } }), /<span class="nofit"><span class="badge b-ask"[^>]*>.*?<\/span><b>Nothing fits here\.<\/b><\/span>/s);
  // Five too tall: three by name, "and 2 more". A name loses its capital in a sentence, as kit does everywhere.
  // A tie goes to what fits.
  const tall = (n) => Array.from({ length: n }, (_, i) => ({ id: 't' + i, name: `Tall ${i + 1}`, kind: 'casserole', size: 'large', widthCm: 30, depthCm: 30, heightCm: 30 }));
  assert.equal(says(29, [...noCastIron, ...tall(5)]), 'Everything but tall 1, tall 2, tall 3 and 2 more, which are too tall.');
  assert.equal(says(29, [...noCastIron.slice(0, 2), ...tall(2)]), 'Only QZ 90 deep and WX 30 deep.');
  // No kit but pans: nothing to say.
  assert.equal(says(29, all8.filter((x) => x.kind === 'pan')), '');
});

test('adding a setup opens a new tab with a question: which shelves stay, a name, how to set it, and the one primary button', () => {
  const { doc, plan, bot } = home(), stays = placesOfOven(bot).filter((p) => p.every).map((p) => p.key);
  const html = kitchenHTML(doc, plan, { open: open('bot'), asking: { oven: 'bot', stays, name: '', how: '' } }), card = ovens(html)[1];
  assert.match(card, /<div class="parts setups asks">/);
  // The new tab is the chosen one; no setup's tab is, and "+ Add a shelf setup" is gone.
  assert.deepEqual(all(card, /<span class="tname">(.*?)<\/span>/g), ['Two shelves', 'Tall below', 'Tall above', 'One shelf', 'New shelf setup']);
  assert.equal(count(card, 'aria-selected="true"'), 0);
  assert.equal(count(card, 'data-act="asksetup"'), 0);
  assert.match(card, /style="--tabs:5"/);
  // Its picture is what the answer makes: the base shelf at 29.5cm, with all of the inside over it.
  const preview = card.slice(card.indexOf('New shelf setup'), card.indexOf('<div class="panel spanel asking"'));
  assert.match(preview, /<span class="ispace" style="top:0px;height:118px"><span>Base<\/span><b>29.5cm<\/b><\/span><i class="ishelf stays" style="top:118px"><\/i>/);
  const panel = card.slice(card.indexOf('<div class="panel spanel asking"'));
  assert.equal(text(panel), 'Which shelves stay where they currently are? Food on a shelf that stays can keep cooking while the others move. Base shelf Middle shelf Upper shelf Lower shelf Name of shelf setup How to set it Not now Make this setup');
  // One checkbox for each shelf name in the oven; those in every setup start ticked.
  assert.deepEqual([...panel.matchAll(/<input type="checkbox" data-ask="stay" data-oven="bot" data-key="[^"]*"( checked)?>/g)].map((m) => !!m[1]), [true, false, false, false]);
  assert.match(panel, /<input data-ask="name" data-oven="bot" value="" placeholder="e\.g\. Three thin shelves">/);
  // "Not now" is on the left and the button that makes the setup on the right, in that order in the page too.
  assert.deepEqual([...panel.matchAll(/<button class="btn (\w+)" type="button" data-act="(\w+)" data-oven="bot">/g)].map((m) => m.slice(1)), [['secondary', 'asknot'], ['primary', 'makesetup']]);
  assert.equal(count(html, 'class="btn primary"'), 1, 'expected one primary button on the page');
  // None ticked: one shelf as tall as the inside.
  const none = ovens(kitchenHTML(doc, plan, { open: open('bot'), asking: { oven: 'bot', stays: [], name: '', how: '' } }))[1];
  assert.match(none.slice(none.indexOf('New shelf setup')), /<span class="ispace" style="top:0px;height:118px"><span>Shelf<\/span><b>29.5cm<\/b><\/span><i class="ishelf" style="top:118px"><\/i>/);
  // In an oven with one setup, that setup's picture stands beside the new one.
  const combi = ovens(kitchenHTML(doc, plan, { open: open('combi'), asking: { oven: 'combi', stays: [], name: '', how: '' } }))[2];
  assert.deepEqual([count(combi.slice(0, combi.indexOf('<div class="panel spanel asking"')), 'class="inside"'), count(combi, 'role="tab"')], [2, 0]);
});

test('an oven that neither roasts nor grills has no shelves, and says so', () => {
  const { doc, plan, k } = home();
  Object.assign(k.ovens[2], { kind: 'none', grills: false, microwaves: true });
  const html = kitchenHTML(doc, plan, { open: open('combi') }), card = ovens(html)[2];
  assert.match(text(card), /Microwave only: Placido never roasts in it\.$/);
  assert.deepEqual([count(card, 'data-act="addshelf"'), count(card, 'data-act="asksetup"'), count(card, 'class="inside"'), count(card, 'data-field="maxDialC"')], [0, 0, 0, 0]);
  // Folded, it has no pictures, and its line says what it does.
  assert.equal(text(ovens(kitchenHTML(doc, plan))[2].slice(2)), '▸ Combi microwave Microwave 1,000 W · 35 × 35cm inside');
  k.ovens[2].microwaves = false;
  assert.match(text(ovens(kitchenHTML(doc, plan, { open: open('combi') }))[2]), /Say what this oven does: roast, grill or microwave\.$/);
});

test('the hob is a table of zones: name, note, what a bridged zone also takes up, and a bare "✕"', () => {
  const { doc, plan } = home(), html = kitchenHTML(doc, plan);
  const table = html.slice(html.indexOf('<table class="tbl hobtbl">'), html.indexOf('</table>', html.indexOf('<table class="tbl hobtbl">')));
  assert.deepEqual(all(table, /<th scope="col">(.*?)<\/th>/g), ['Zone', 'Note', 'Also takes up', 'Remove']);
  assert.deepEqual(all(table, /<input data-kedit="hob" data-id="\w+" data-field="(\w+" aria-label="[^"]*" value="[^"]*)">/g), ['name" aria-label="Zone" value="Top right', 'note" aria-label="Note" value="high', 'name" aria-label="Zone" value="Bottom right', 'note" aria-label="Note" value="',
    'name" aria-label="Zone" value="Right side bridged', 'note" aria-label="Note" value="']);
  assert.deepEqual(cells(table, 'Also takes up'), ['', '', 'Top right and Bottom right']);
  assert.equal(count(table, 'data-kedit="hob" data-id="bridge" data-field="occupies"'), 0, 'expected what a bridged zone covers to be read only');
  assert.match(table, /<td class="x"><button type="button" class="quiet bare" data-act="kdel" data-kind="hob" data-id="tr" aria-label="Remove Top right"><span aria-hidden="true">✕<\/span><\/button><\/td>/);
  assert.match(html, /<\/table><\/div>\s*<p class="addrow"><button class="btn add" type="button" data-act="addhob">\+ Add a cooking zone<\/button><\/p>/);
});

test('the Type list has "Frying pan", and frying pans have their own group after Pans: a name, a type and a size only', () => {
  const { doc, plan } = home();
  doc.kit.push({ id: 'fry', name: 'Large frying pan', kind: 'fryingPan', size: 'large' }, { id: 'pan1', name: 'Small saucepan', kind: 'pan', size: 'small' });
  const html = kitchenHTML(doc, plan), table = html.slice(html.indexOf('<table class="tbl kittbl">'), html.indexOf('</table>', html.indexOf('<table class="tbl kittbl">')));
  const groups = table.split('<tbody>').slice(1).map((g) => [all(g, /<tr class="rowgroup"><th colspan="8" scope="rowgroup">(.*?)<\/th>/g)[0], all(g, /data-field="name" aria-label="Name" value="([^"]*)"/g)]);
  assert.deepEqual(groups.slice(-2), [['Pans', ['Big saucepan', 'Small saucepan']], ['Frying pans', ['Large frying pan']]]);
  const row = (name) => { const at = table.indexOf(`value="${name}"`); return table.slice(table.lastIndexOf('<tr', at), table.indexOf('</tr>', at)); };
  assert.deepEqual(all(row('Large frying pan'), /<select [^>]*data-field="kind"[^>]*>(.*?)<\/select>/g).length, 1);
  assert.deepEqual([...row('Large frying pan').match(/data-field="kind"[^>]*>(.*?)<\/select>/)[1].matchAll(/<option[^>]*>(.*?)<\/option>/g)].map((m) => m[1]),
    ['Roasting tin', 'Baking tray', 'Ovenproof dish', 'Casserole', 'Plate', 'Pan', 'Frying pan']);
  assert.match(row('Large frying pan'), /<option value="fryingPan" selected>Frying pan<\/option>/);
  // A frying pan's row is a pan's row.
  assert.match(row('Large frying pan'), /^<tr data-row="fry" class="pan">/);
  assert.deepEqual(all(row('Large frying pan'), /<(?:input|select)[^>]*data-field="(\w+)"/g), ['name', 'kind', 'size']);
  assert.match(row('Large frying pan'), /<td class="gap" colspan="4"><\/td>\s*<td class="x"><button type="button" class="quiet bare" data-act="kdel" data-kind="kit" data-id="fry" aria-label="Remove Large frying pan">/);
  // "+ Add a pan" is the one button for both, and adds a "Pan".
  assert.equal(count(html, 'data-act="addkit"'), 2);
  assert.equal(kitchens.addKit(doc, 'pan').kind, 'pan');
  // Two entries of one name that are both frying pans are asked about as a frying pan.
  doc.kit.push({ id: 'fry2', name: 'large frying pan', kind: 'fryingPan', size: 'large' });
  assert.match(text(kitchenHTML(doc, plan)), /\? Large frying pan is here twice\. Is that one frying pan\?/);
});

test('the kit is one table grouped by type, in the order of the types, and a pan has a name, type and size only', () => {
  const { doc, plan } = home(), html = kitchenHTML(doc, plan), kit = html.slice(html.indexOf('<div class="menuhead kithead">'));
  assert.equal(text(kit.slice(0, kit.indexOf('<table'))), 'Kit One list, shared by every kitchen. Outside sizes in cm, handles in.');
  const table = kit.slice(kit.indexOf('<table class="tbl kittbl">'), kit.indexOf('</table>'));
  assert.deepEqual(all(table, /<th scope="col">(.*?)<\/th>/g), ['Name', 'Type', 'Size', 'Width', 'Depth', 'Height', 'Fits, in this kitchen', 'Remove']);
  // A group for each type there is kit of, under its name; none for a type with no kit.
  const groups = table.split('<tbody>').slice(1).map((g) => [all(g, /<tr class="rowgroup"><th colspan="8" scope="rowgroup">(.*?)<\/th>/g)[0], all(g, /data-field="name" aria-label="Name" value="([^"]*)"/g)]);
  assert.deepEqual(groups, [['Roasting tins', ['QZ 90 deep', 'WX 30 deep', 'WX 50 cast iron']], ['Baking trays', ['QZ 90 medium', 'QZ 90 shallow (1)', 'QZ 90 shallow (2)']], ['Casseroles', ['WX 60 oval casserole', 'WX 70 oval casserole']], ['Pans', ['Big saucepan']]]);
  assert.deepEqual(groups.map(([name]) => name), KIT_KINDS.filter((kind) => doc.kit.some((x) => x.kind === kind)).map((kind) => t('kitGroup.' + kind)));
  const row = (name) => { const at = table.indexOf(`value="${name}"`); return table.slice(table.lastIndexOf('<tr', at), table.indexOf('</tr>', at)); };
  assert.deepEqual(all(row('WX 30 deep'), /<(?:input|select)[^>]*data-field="(\w+)"/g), ['name', 'kind', 'size', 'widthCm', 'depthCm', 'heightCm']);
  assert.deepEqual(all(row('WX 30 deep'), /<(?:input|select)[^>]*aria-label="([^"]*)"/g), ['Name', 'Type', 'Size', 'Width', 'Depth', 'Height']);
  assert.deepEqual(all(row('Big saucepan'), /<(?:input|select)[^>]*data-field="(\w+)"/g), ['name', 'kind', 'size']);
  assert.match(row('Big saucepan'), /<td class="gap" colspan="4"><\/td>\s*<td class="x"><button type="button" class="quiet bare" data-act="kdel" data-kind="kit" data-id="pan0" aria-label="Remove Big saucepan">/);
  // Which ovens of this kitchen each fits: all of them, some by name, or none with the reason and a "?".
  assert.deepEqual(cells(table, 'Fits, in this kitchen'), ['Top oven and Bottom oven', 'Every oven', '? No oven here: too big', 'Top oven and Bottom oven', 'Top oven and Bottom oven', 'Top oven and Bottom oven', 'Bottom oven', 'Top oven and Bottom oven']);
  assert.match(row('WX 50 cast iron'), /<span class="nofit"><span class="badge b-ask"[^>]*>.*?<\/span><b>No oven here: too big<\/b><\/span>/s);
  doc.kit[1].heightCm = 40;
  assert.equal(cells(kitchenHTML(doc, plan), 'Fits, in this kitchen')[1], '? No oven here: too tall');
  assert.match(kit, /<\/table><\/div>\s*<p class="addrow"><button class="btn add" type="button" data-act="addkit" data-kind="tin">\+ Add a tin or dish<\/button> <button class="btn add" type="button" data-act="addkit" data-kind="pan">\+ Add a pan<\/button><\/p>$/);
});

test('a piece of kit only some plans use says so under its name', () => {
  const { doc, plan } = home();
  doc.plans.push({ ...plan, id: 'boxing', name: 'Boxing Day' });
  doc.kit[0].onlyFor = ['boxing'];
  doc.kit[1].onlyFor = [plan.id, 'boxing'];
  doc.kit[2].onlyFor = [];
  assert.deepEqual(all(kitchenHTML(doc, plan), /<small class="kitfor">(.*?)<\/small>/g), ['Only Boxing Day uses this.', 'Only Christmas dinner and Boxing Day use this.', 'No plan uses this.']);
});

test('the same tin twice: one pale yellow band above the table for the first pair, with a "?" and two secondary buttons', () => {
  const { doc, plan } = home(), band = (page) => { const html = kitchenHTML(doc, plan, page); return html.includes('<div class="twice"') ? html.slice(html.indexOf('<div class="twice"'), html.indexOf('<div class="tblbox"><table class="tbl kittbl">')) : ''; };
  assert.equal(band({}), '');
  doc.kit.splice(2, 0, { ...doc.kit[1], id: 'k1b', name: ' wx 30 DEEP (loaded 3 Dec)', heightCm: 6 });
  assert.equal(text(band({})), '? WX 30 deep is here twice, 34 × 25 × 7cm and 34 × 25 × 6cm. Is that one tin? Make them one They’re two');
  assert.match(band({}), /^<div class="twice" role="group" aria-label="The same piece of kit, twice"><span class="badge b-ask big"/);
  assert.deepEqual(all(band({}), /<button class="btn (\w+" type="button" data-act="\w+" data-a="\w+" data-b="\w+")>/g), ['secondary" type="button" data-act="twiceone" data-a="k1" data-b="k1b"', 'secondary" type="button" data-act="twicetwo" data-a="k1" data-b="k1b"']);
  // "Make them one", when they measure differently, asks which is right: a button for each.
  assert.equal(text(band({ which: true })), '? Which measurements are right? 34 × 25 × 7cm 34 × 25 × 6cm Not now');
  assert.deepEqual(all(band({ which: true }), /data-act="(\w+" data-a="k1" data-b="k1b"(?: data-right="\w+")?)>/g), ['twiceright" data-a="k1" data-b="k1b" data-right="k1"', 'twiceright" data-a="k1" data-b="k1b" data-right="k1b"', 'twicenot" data-a="k1" data-b="k1b"']);
  // Two that measure the same have nothing to choose between, and are asked about by name alone.
  doc.kit.splice(2, 1);
  doc.kit.push({ ...doc.kit[0], id: 'k0b' });
  assert.equal(text(band({ which: true })), '? QZ 90 deep is here twice. Is that one tin? Make them one They’re two');
  // The same measurements in two sizes: each says its size.
  doc.kit.at(-1).size = 'medium';
  assert.equal(text(band({})), '? QZ 90 deep is here twice, large, 45 × 35 × 8cm and medium, 45 × 35 × 8cm. Is that one tin? Make them one They’re two');
});

test('no words on the page say "you" or "your", and the only word for a place on the hob is "zone"', () => {
  const { doc, plan, bot } = home();
  doc.kit.splice(2, 0, { ...doc.kit[1], id: 'k1b', heightCm: 5 });
  const pages = [{}, { open: open('top', 'bot', 'combi') }, { open: open('bot'), asking: { oven: 'bot', stays: [], name: '', how: '' } }, { which: true }].map((page) => text(kitchenHTML(doc, plan, page)));
  for (const words of pages) {
    assert.doesNotMatch(words, /\byou(r|rs)?\b/i);
    assert.doesNotMatch(words, /\b(ring|burner|hotplate)s?\b/i);
  }
  for (const kind of ['kitchen', 'oven', 'shelf', 'setup', 'hob', 'kit']) {
    const said = kitchenRemovalText({ ...doc, kitchens: [...doc.kitchens, { id: 'other', name: 'Other', ovens: [], hobZones: [] }] }, doc.kitchens[0].id, kind, { kitchen: doc.kitchens[0].id, oven: 'bot', shelf: bot.setups[0].shelves[0].id, setup: 'two', hob: 'tr', kit: 'k0' }[kind], 'bot');
    assert.ok(said, `expected words for removing a ${kind}`);
    assert.doesNotMatch(`${said.what} ${said.note || ''}`, /\byou(r|rs)?\b/i);
  }
});

test('every example kitchen renders, with each oven open', () => {
  const doc = christmas();
  for (const k of doc.kitchens) {
    doc.ui.kitchenShown = k.id;
    const html = kitchenHTML(doc, doc.plans[0], { open: Object.fromEntries(k.ovens.map((o) => [o.id, true])) });
    assert.match(html, new RegExp(`id="ktab-${k.id}" aria-selected="true"`));
    assert.equal(count(html, '<article class="oven open">'), k.ovens.length);
  }
});

test('removing kit names it and says the steps go back to Placido', () => {
  const doc = christmas(), x = doc.kit[0];
  assert.deepEqual(kitchenRemovalText(doc, doc.kitchens[0].id, 'kit', x.id),
    { what: `${x.name} from the kit`, note: 'Steps that used it go back to letting Placido choose.' });
});

test('removing a hob zone names it and its kitchen, and says the steps go back to Placido', () => {
  const { doc, k } = home();
  assert.deepEqual(kitchenRemovalText(doc, k.id, 'hob', 'tr'),
    { what: 'Top right from Home', note: 'Steps that used it go back to letting Placido choose.' });
});

test('the box that asks before a removal: "Remove “Shelf 2” from the Main oven?" and "Remove the finishing steps of Turkey?"', () => {
  const { doc, plan } = meal([['Turkey', '14:30', [['Roast', 'oven', 60]], { finish: [['Carve', 'handsOn', 15]] }]], { ovens: [plainOven('main', 'Main oven', [['Shelf 1', 18], ['Shelf 2', 22]])] });
  const title = (said) => removeHTML(said).match(/<h3 id="modalTitle">(.*?)<\/h3>/)[1].replace(/&#39;/g, "'");
  const shelf = doc.kitchens[0].ovens[0].setups[0].shelves[1];
  assert.equal(title(kitchenRemovalText(doc, doc.kitchens[0].id, 'shelf', shelf.id, 'main')), 'Remove “Shelf 2” from the Main oven?');
  // A shelf's name is as it was typed: its capital stays.
  shelf.name = 'top rack (Wire)';
  assert.equal(title(kitchenRemovalText(doc, doc.kitchens[0].id, 'shelf', shelf.id, 'main')), 'Remove “top rack (Wire)” from the Main oven?');
  const said = removalText(doc, plan, 'finish', plan.items[0].id);
  assert.equal(title(said), 'Remove the finishing steps of Turkey?');
  assert.equal(said.note, '“Finish and serve” has 1 step, and it will be removed.');
});
