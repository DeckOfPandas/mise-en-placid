// The Kitchen page: kitchens as tabs joined to one panel, the shown kitchen's ovens as cards that fold, each shelf
// setup drawn as the inside of its oven, the hob, then the kit every kitchen shares.
import { t, within } from '../strings.js';
import { badge, bareRemoval, esc, removal } from './plan.js';
import { opt, number, select } from './food.js';
import { canMoveShelf, sameMeasures, shelvesThatStay, shownKitchen, twiceInKit } from '../model/kitchens.js';
import { can, isPan, setupsOf, HEAT } from '../model/planner.js';
import { wattsText } from '../model/events.js';
import { fitsOn, hasShelves, insideOf, ovensFor, placesOfOven, whenMoving } from '../model/ovens.js';

// How an oven roasts. What else it does, it says with its ticks.
const OVEN_KINDS = ['fan', 'conventional', 'none'];
export const KIT_KINDS = ['roastingTin', 'bakingTray', 'ovenproofDish', 'casserole', 'plates', 'pan', 'fryingPan'];
const SIZES = ['small', 'medium', 'large'];
// As many pieces of kit as a sentence names for each reason, before "and 2 more".
const NAMED = 3;
// A setup's picture: pixels to a centimetre, and how tall it gets before the scale drops. A space shorter than
// LABELLED has no words in it. The small pictures on a folded oven have none at all.
const SCALE = 4, TALLEST = 130, SMALL_SCALE = 2.4, SMALL_TALLEST = 78, LABELLED = 18;

// Every field says what it edits: data-kedit (kind), data-id, data-field, and data-oven for a shelf or a setup.
const at = (kind, id, field, ovenId) => `data-kedit="${kind}" data-id="${esc(id)}" data-field="${field}"${ovenId ? ` data-oven="${esc(ovenId)}"` : ''}`;
const target = (kind, id, ovenId) => `data-act="kdel" data-kind="${kind}" data-id="${esc(id)}"${ovenId ? ` data-oven="${esc(ovenId)}"` : ''}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${t('list.and')} ${xs.at(-1)}`);
const num = (x) => String(+x || 0);
// A cell of a table, which says its column's name when the table is drawn as blocks, and a field in one, which takes
// that name as its spoken label.
const cell = (head, inside, cls = '') => `<td${cls ? ` class="${cls}"` : ''} data-th="${esc(t(head))}">${inside}</td>`;
const heads = (keys, last = 'row.remove') => `<thead><tr>${keys.map((k) => `<th scope="col">${esc(t(k))}</th>`).join('')}<th scope="col"><span class="vh">${esc(t(last))}</span></th></tr></thead>`;
const field = (head, attrs, value, more = '') => `<input ${attrs} aria-label="${esc(t(head))}" value="${esc(value ?? '')}"${more}>`;
const cmField = (head, attrs, value) => field(head, `type="number" inputmode="decimal" min="0" step="0.5" ${attrs}`, value);
// A name typed where it's read, as a food's is.
const nameField = (attrs, value, label) => `<span class="dn autosize" data-value="${esc(value) || ' '}"><textarea ${attrs} rows="1" aria-label="${esc(t(label))}">${esc(value)}</textarea></span>`;

/* ---------- the inside of an oven ---------- */

// A shelf's name in its picture, where there's little room: "Base", for "Base shelf".
const short = (name) => { const word = t('shelf.word'), s = String(name).trim(); return s.toLowerCase().endsWith(' ' + word) ? s.slice(0, -word.length - 1) : s; };

// One setup, drawn to scale from insideOf(): a box as tall as the inside, a line for each shelf at its depth, and in
// each space the shelf's name and its headroom. Hidden from screen readers: the table says all of it.
function pictureHTML(inside, setup, small = false) {
  const px = Math.min(small ? SMALL_SCALE : SCALE, (small ? SMALL_TALLEST : TALLEST) / Math.max(1, inside.heightCm));
  const at = (cm) => Math.round(cm * px * 10) / 10;
  let above = 0;
  const parts = setup.shelves.map((s) => {
    const top = at(above), tall = Math.round((at(s.depthCm) - top) * 10) / 10;
    above = s.depthCm;
    const words = !small && tall >= LABELLED ? `<span class="ispace" style="top:${top}px;height:${tall}px"><span>${esc(short(s.name))}</span><b>${esc(t('shelf.cm', { n: num(s.headroomCm) }))}</b></span>` : '';
    return `${words}<i class="ishelf${s.stays ? ' stays' : ''}" style="top:${at(s.depthCm)}px"></i>`;
  }).join('');
  return `<span class="inside${small ? ' small' : ''}" aria-hidden="true" style="height:${at(inside.heightCm)}px">${parts}</span>`;
}

/* ---------- what fits ---------- */

// Names in a line: up to three, then "and 2 more". One that differs from the one before it only by its number is
// its number alone: "MC 42 shallow (1) and (2)".
function named(pieces) {
  const numbered = (name) => /^(.*\S)\s*(\(\d+\))$/.exec(name), shown = pieces.slice(0, NAMED).map((x) => String(x.name));
  const said = shown.map((name, i) => {
    const now = numbered(name), was = i ? numbered(shown[i - 1]) : null;
    return now && was && now[1].toLowerCase() === was[1].toLowerCase() ? now[2] : within(name);
  });
  if (pieces.length > shown.length) said.push(t('fits.more', { n: pieces.length - shown.length }));
  return list(said);
}

// One sentence for a shelf, the shorter list winning: what fits, or what doesn't and why. ask: nothing fits.
function fitsText(oven, shelf, kit) {
  const f = fitsOn(oven, shelf, kit), out = f.tooTall.length + f.tooBig.length;
  if (!out) return { text: f.fits.length ? t('fits.all') : '' };
  if (!f.fits.length) return { text: t('fits.none'), ask: true };
  if (f.fits.length <= out) return { text: t('fits.only', { names: named(f.fits) }) };
  const why = [['fits.big', f.tooBig], ['fits.tall', f.tooTall]].filter(([, xs]) => xs.length).map(([key, xs]) => t(key, { n: xs.length, names: named(xs) }));
  return { text: t('fits.but', { what: why.length > 1 ? t('fits.both', { big: why[0], tall: why[1] }) : why[0] }) };
}

// Which of this kitchen's ovens a piece of kit fits: all of them, some by name, or none and why.
function kitFits(kitchen, piece) {
  const f = ovensFor(kitchen, piece);
  if (!f.of) return '';
  if (!f.ovens.length) return `<span class="nofit">${badge('ask')}<b>${esc(t(f.why === 'big' ? 'kit.fitsBig' : 'kit.fitsTall'))}</b></span>`;
  return esc(f.ovens.length === f.of && f.of > 1 ? t('kit.fitsEvery') : list(f.ovens.map((o) => o.name)));
}

/* ---------- an oven ---------- */

// "Fan, grill, microwave 900 W · 44 × 37cm inside · 240°C at most"
function ovenSummary(o) {
  const does = [can(o, 'roast') ? t('ovenKind.' + o.kind) : '', o.grills ? t('oven.sumGrill') : '', o.microwaves ? [t('oven.sumMicrowave'), wattsText(o)].filter(Boolean).join(' ') : ''].filter(Boolean);
  return [cap(does.join(', ')), t('oven.sumInside', { w: num(o.widthCm), d: num(o.depthCm) }), can(o, 'roast') && +o.maxDialC > 0 ? t('oven.sumMax', { c: num(o.maxDialC) }) : ''].filter(Boolean).join('\u00a0· ');
}

// The table of one setup's shelves, top first. many: the oven has other setups, so each shelf says what becomes of it.
function shelvesHTML(c, o, x, many) {
  const { doc, k } = c;
  const arrow = (s, by, symbol, label) => `<button type="button" class="btn secondary arrow" data-act="kmove" data-oven="${esc(o.id)}" data-id="${esc(s.id)}" data-v="${by}" aria-label="${esc(t(label, { name: s.name }))}"${canMoveShelf(doc, k.id, o.id, s.id, by) ? '' : ' aria-disabled="true"'}>${symbol}</button>`;
  const moving = (s) => {
    const m = whenMoving(o, x.id, s.id);
    return !m ? '' : m.kind === 'stays' ? `<b>${esc(t('moving.stays'))}</b>` : m.kind === 'same' ? esc(t('moving.same', { setups: list(m.setups) })) : `<span class="moves">${esc(t('moving.moves'))}</span>`;
  };
  const rows = x.shelves.map((s) => {
    const b = (f) => at('shelf', s.id, f, o.id), fit = fitsText(o, s, doc.kit);
    return `<tr data-row="${esc(s.id)}">${cell('shelf.order', `<span class="arrows">${arrow(s, -1, '↑', 'shelf.up')}${arrow(s, 1, '↓', 'shelf.down')}</span>`, 'order')}
      ${cell('shelf.name', field('shelf.name', b('name'), s.name))}
      ${cell('shelf.headroom', cmField('shelf.headroom', b('headroomCm'), s.headroomCm), 'n')}
      ${cell('shelf.crisp', `<input type="checkbox" ${b('crisps')} aria-label="${esc(t('shelf.crisp'))}"${s.crisps ? ' checked' : ''}>`, 'yes')}
      ${many ? cell('shelf.moving', moving(s), 'said') : ''}
      ${cell('shelf.fits', fit.ask ? `<span class="nofit">${badge('ask')}<b>${esc(fit.text)}</b></span>` : esc(fit.text), 'said')}
      <td class="x">${bareRemoval(target('shelf', s.id, o.id), t('row.removeNamed', { name: s.name }))}</td></tr>`;
  }).join('');
  const cols = ['shelf.order', 'shelf.name', 'shelf.headroom', 'shelf.crisp', ...(many ? ['shelf.moving'] : []), 'shelf.fits'];
  return x.shelves.length ? `<table class="tbl shelftbl${many ? ' many' : ''}">${heads(cols)}<tbody>${rows}</tbody></table>` : '';
}

// The question a new setup starts with, in the panel of a tab of its own. Its picture is what the answer makes.
function askHTML(o, asking) {
  const all = placesOfOven(o), places = [...all.filter((p) => p.every), ...all.filter((p) => !p.every)], a = (f) => `data-ask="${f}" data-oven="${esc(o.id)}"`;
  return `<div class="panel spanel asking" role="group" aria-labelledby="ask-${esc(o.id)}">
    <h5 class="askq" id="ask-${esc(o.id)}">${esc(t('ask.title'))}</h5><p>${esc(t('ask.lead'))}</p>
    <div class="askstays">${places.map((p) => `<label class="f chk"><input type="checkbox" ${a('stay')} data-key="${esc(p.key)}"${asking.stays.includes(p.key) ? ' checked' : ''}>${esc(p.name)}</label>`).join('')}</div>
    <div class="askfields"><label class="f">${esc(t('ask.name'))}<input ${a('name')} value="${esc(asking.name)}" placeholder="${esc(t('ph.setupName'))}"></label>
      <label class="f grow">${esc(t('ask.how'))}<input ${a('how')} value="${esc(asking.how)}" placeholder="${esc(t('ph.setupHow'))}"></label></div>
    <div class="askacts"><button class="btn secondary" type="button" data-act="asknot" data-oven="${esc(o.id)}">${esc(t('ask.not'))}</button>
      <button class="btn primary" type="button" data-act="makesetup" data-oven="${esc(o.id)}">${esc(t('ask.make'))}</button></div></div>`;
}

// An oven's shelf setups: each one's picture is its tab, and the chosen one's shelves are the table below. With one
// setup its picture stands alone, with no name.
function setupsHTML(c, o) {
  const { page } = c, setups = setupsOf(o), many = setups.length > 1, inside = insideOf(o);
  const asking = page.asking?.oven === o.id ? page.asking : null;
  const x = setups.find((y) => y.id === page.shown?.[o.id]) || setups[0];
  const drawn = (id) => inside.setups.find((y) => y.id === id);
  const tab = (y) => {
    const sel = !asking && y === x;
    return `<div class="ptabw stabw${sel ? ' is-chosen' : ''}" role="none"><button type="button" role="tab" class="ptab stab" id="stab-${esc(o.id)}-${esc(y.id)}" aria-selected="${sel}" aria-controls="spanel-${esc(o.id)}" tabindex="${sel || (asking && y === x) ? 0 : -1}" data-act="picksetup" data-oven="${esc(o.id)}" data-id="${esc(y.id)}">
      <span class="tname">${esc(y.name)}</span>${pictureHTML(inside, drawn(y.id))}</button></div>`;
  };
  // What the oven would be with the new setup in it: the shelves that stay are drawn where they'll be.
  const preview = () => {
    const made = { id: '~new', name: '', shelves: shelvesThatStay(o, asking.stays) }, after = insideOf({ ...o, setups: [...setups, made] });
    return `<div class="ptabw stabw is-chosen" role="none"><div class="ptab stab"><span class="tname">${esc(t('ask.tab'))}</span>${pictureHTML(after, after.setups.at(-1))}</div></div>`;
  };
  const strip = many || asking
    ? `<div class="ptabs stabs"><div class="ptablist" style="--tabs:${setups.length + (asking ? 1 : 0)}" role="tablist" aria-label="${esc(t('setup.tabs', { oven: o.name }))}">${(many ? setups : []).map(tab).join('')}${asking && !many ? `<div class="ptabw stabw" role="none"><div class="ptab stab">${pictureHTML(inside, drawn(x.id))}</div></div>` : ''}${asking ? preview() : ''}</div>
        ${asking ? '' : `<span class="ptabadd"><button class="btn add" type="button" data-act="asksetup" data-oven="${esc(o.id)}">${esc(t('setup.add'))}</button></span>`}</div>`
    : `<div class="ptabs stabs"><div class="ptablist"><div class="ptabw stabw is-chosen" role="none"><div class="ptab stab">${pictureHTML(inside, drawn(x.id))}</div></div></div>
        <span class="ptabadd"><button class="btn add" type="button" data-act="asksetup" data-oven="${esc(o.id)}">${esc(t('setup.add'))}</button></span></div>`;
  if (asking) return `<div class="parts setups asks">${strip}${askHTML(o, asking)}</div>`;
  const b = (f) => at('setup', x.id, f, o.id);
  const top = many ? `<div class="setuphead"><label class="f">${esc(t('setup.name'))}<input ${b('name')} value="${esc(x.name)}"></label>
    <label class="f grow">${esc(t('setup.how'))}<input ${b('how')} value="${esc(x.how)}" placeholder="${esc(t('ph.setupHow'))}"></label>${removal(target('setup', x.id, o.id), t('setup.remove'))}</div>` : '';
  const stays = many ? drawn(x.id).shelves.filter((s) => whenMoving(o, x.id, s.id)?.kind === 'stays') : [];
  const notes = [stays.length ? t('setup.staysNote', { n: stays.length, names: list(stays.map((s) => s.name)) }) : '', o.grills ? t('oven.grillTop') : ''].filter(Boolean);
  return `<div class="parts setups${many && x === setups[0] ? ' first' : !many ? ' first' : ''}">${strip}
    <div class="panel spanel" id="spanel-${esc(o.id)}"${many ? ` role="tabpanel" aria-labelledby="stab-${esc(o.id)}-${esc(x.id)}"` : ''}>${top}${shelvesHTML(c, o, x, many)}
      <div class="pfoot"><button class="btn add" type="button" data-act="addshelf" data-oven="${esc(o.id)}" data-setup="${esc(x.id)}">${esc(t('shelf.add'))}</button>${notes.map((n) => `<p class="sample">${esc(n)}</p>`).join('')}</div></div></div>`;
}

function ovenHTML(c, o) {
  const { k, page } = c, open = page.open?.[o.id] ?? k.ovens.length === 1, shelves = hasShelves(o), setups = setupsOf(o), inside = shelves ? insideOf(o) : null;
  if (!open) {
    const smalls = shelves ? `<span class="osmalls" aria-hidden="true">${inside.setups.map((x) => `<span class="osmall">${pictureHTML(inside, x, true)}<small>${esc(x.name)}</small></span>`).join('')}</span>` : '';
    const spoken = shelves && setups.length > 1 ? `<span class="vh">${esc(t('oven.sumSetups', { names: list(setups.map((x) => x.name)) }))}</span>` : '';
    return `<article class="oven"><button type="button" class="dhead ohead row-btn" data-act="oventoggle" data-id="${esc(o.id)}" aria-expanded="false"><span class="tri" aria-hidden="true">▸</span>
      <span class="otext"><span class="dn">${esc(o.name)}</span><span class="osum">${esc(ovenSummary(o))}</span>${spoken}</span>${smalls}</button></article>`;
  }
  const a = (f) => at('oven', o.id, f), roasts = can(o, 'roast');
  const tick = (f, label) => `<label class="f chk"><input type="checkbox" ${a(f)}${o[f] ? ' checked' : ''}>${esc(t(label))}</label>`;
  const cm = (label, f, hint) => number(t(label), `${a(f)} placeholder="${esc(t(hint))}"`, o[f], '', 1);
  return `<article class="oven open"><div class="dhead ohead"><button type="button" class="row-btn fold" data-act="oventoggle" data-id="${esc(o.id)}" aria-expanded="true" aria-label="${esc(t('oven.close', { name: o.name }))}"><span class="tri" aria-hidden="true">▾</span></button>
      ${nameField(a('name'), o.name, 'oven.name')}<span class="dmeta">${removal(target('oven', o.id), t('row.removeNamed', { name: o.name }))}</span></div>
    <div class="obody"><div class="ofields">${select(t('oven.kind'), a('kind'), OVEN_KINDS.map((x) => opt(x, t('ovenKind.' + x), o.kind)).join(''))}
      ${tick('grills', 'oven.grills')}${tick('microwaves', 'oven.microwaves')}
      ${o.microwaves ? number(t('oven.watts'), `${a('microwaveWatts')} placeholder="${esc(t('ph.watts'))}"`, o.microwaveWatts ?? '', '', 50) : ''}
      <span class="osizes">${cm('oven.w', 'widthCm', 'ph.ovenW')}${cm('oven.d', 'depthCm', 'ph.ovenD')}
      ${roasts ? number(t('oven.max'), `${a('maxDialC')} placeholder="${esc(t('ph.ovenMax'))}"`, o.maxDialC ?? '') : ''}
      ${roasts ? number(t('oven.heat'), `${a('heatMins')} placeholder="${HEAT}"`, o.heatMins ?? '', '', 1) : ''}</span></div>
    ${shelves ? `<div class="menuhead setupshead"><h4>${esc(t('setup.title'))}</h4><p class="sample">${esc(t('setup.lead'))}</p></div>${setupsHTML(c, o)}`
      : `<p class="sample">${esc(t(o.microwaves ? 'oven.micro' : 'oven.nothing'))}</p>`}</div></article>`;
}

/* ---------- the hob ---------- */

function hobHTML(k) {
  const rows = k.hobZones.map((h) => {
    const also = (h.occupies || []).map((id) => k.hobZones.find((z) => z.id === id)?.name).filter(Boolean);
    return `<tr data-row="${esc(h.id)}">${cell('hob.zone', field('hob.zone', at('hob', h.id, 'name'), h.name))}${cell('hob.note', field('hob.note', at('hob', h.id, 'note'), h.note))}
      ${cell('hob.also', esc(list(also)), `said${also.length ? '' : ' none'}`)}<td class="x">${bareRemoval(target('hob', h.id), t('row.removeNamed', { name: h.name }))}</td></tr>`;
  }).join('');
  return k.hobZones.length ? `<div class="tblbox"><table class="tbl hobtbl">${heads(['hob.zone', 'hob.note', 'hob.also'])}<tbody>${rows}</tbody></table></div>` : '';
}

/* ---------- kit ---------- */

const measures = (x) => (isPan(x.kind) ? t('size.' + x.size) : t('kit.measures', { w: num(x.widthCm), d: num(x.depthCm), h: num(x.heightCm) }));

// Two entries for what looks like one tin: asked about once, for the first such pair. which: the second question.
function twiceHTML(doc, page) {
  const pair = twiceInKit(doc);
  if (!pair) return '';
  const [a, b] = pair, ids = `data-a="${esc(a.id)}" data-b="${esc(b.id)}"`, same = sameMeasures(a, b);
  // Two that measure the same and differ in size say their size too.
  const said = (x) => (measures(a) === measures(b) && !same ? `${t('size.' + x.size)}, ${measures(x)}` : measures(x));
  const button = (act, label, more = '') => `<button class="btn secondary" type="button" data-act="${act}" ${ids}${more}>${esc(label)}</button>`;
  if (page.which && !same) return `<div class="twice" role="group" aria-label="${esc(t('twice.label'))}">${badge('ask', { big: true })}<p><b>${esc(t('twice.which'))}</b></p>
    <span class="twiceacts">${[a, b].map((x) => button('twiceright', said(x), ` data-right="${esc(x.id)}"`)).join('')}${button('twicenot', t('ask.not'))}</span></div>`;
  const thing = t('kitOne.' + a.kind);
  return `<div class="twice" role="group" aria-label="${esc(t('twice.label'))}">${badge('ask', { big: true })}<p><b>${esc(a.name)}</b> ${esc(same ? t('twice.askSame', { thing }) : t('twice.ask', { a: said(a), b: said(b), thing }))}</p>
    <span class="twiceacts">${button('twiceone', t('twice.one'))}${button('twicetwo', t('twice.two'))}</span></div>`;
}

// One table, grouped by type. doc: to name the plans, for a piece that only some of them use.
function kitHTML(doc, k) {
  const row = (x) => {
    const a = (f) => at('kit', x.id, f), pan = isPan(x.kind);
    const plans = x.onlyFor ? doc.plans.filter((p) => x.onlyFor.includes(p.id)).map((p) => p.name) : null;
    const only = plans ? `<small class="kitfor">${esc(plans.length ? t('kit.only', { n: plans.length, plans: list(plans) }) : t('kit.noPlan'))}</small>` : '';
    const pick = (head, f, options) => `<select ${a(f)} aria-label="${esc(t(head))}">${options}</select>`;
    return `<tr data-row="${esc(x.id)}"${pan ? ' class="pan"' : ''}>${cell('kit.name', field('kit.name', a('name'), x.name) + only)}
      ${cell('kit.kind', pick('kit.kind', 'kind', KIT_KINDS.map((y) => opt(y, t('kitKind.' + y), x.kind)).join('')))}
      ${cell('kit.size', pick('kit.size', 'size', SIZES.map((y) => opt(y, cap(t('size.' + y)), x.size)).join('')))}
      ${pan ? '<td class="gap" colspan="4"></td>' : `${cell('kit.w', cmField('kit.w', a('widthCm'), x.widthCm), 'n')}${cell('kit.d', cmField('kit.d', a('depthCm'), x.depthCm), 'n')}${cell('kit.h', cmField('kit.h', a('heightCm'), x.heightCm), 'n')}
      ${cell('kit.fits', kitFits(k, x), 'said')}`}
      <td class="x">${bareRemoval(target('kit', x.id), t('row.removeNamed', { name: x.name }))}</td></tr>`;
  };
  const groups = KIT_KINDS.map((kind) => [kind, doc.kit.filter((x) => x.kind === kind)]).filter(([, xs]) => xs.length);
  const body = groups.map(([kind, xs]) => `<tbody><tr class="rowgroup"><th colspan="8" scope="rowgroup">${esc(t('kitGroup.' + kind))}</th></tr>${xs.map(row).join('')}</tbody>`).join('');
  return groups.length ? `<div class="tblbox"><table class="tbl kittbl">${heads(['kit.name', 'kit.kind', 'kit.size', 'kit.w', 'kit.d', 'kit.h', 'kit.fits'])}${body}</table></div>` : '';
}

/* ---------- the page ---------- */

// "Christmas dinner cooks here", "Christmas dinner and Boxing Day cook here", "3 plans cook here".
function cooksHere(doc, kitchenId) {
  const plans = doc.plans.filter((p) => p.kitchenId === kitchenId).map((p) => p.name);
  return plans.length > 2 ? t('kitchen.cooksMany', { n: plans.length }) : plans.length === 2 ? t('kitchen.cooksTwo', { a: plans[0], b: plans[1] }) : plans.length ? t('kitchen.cooksOne', { a: plans[0] }) : t('kitchen.cooksNone');
}

// page: what's open, and not saved. { open: { ovenId: true }, shown: { ovenId: setupId }, asking: { oven, stays,
// name, how } while a new setup is being asked about, which: the same-tin band is on its second question }.
export function kitchenHTML(doc, plan, page = {}) {
  const k = shownKitchen(doc, plan), c = { doc, k, page };
  const tab = (x) => {
    const sel = x === k;
    return `<div class="ptabw${sel ? ' is-chosen' : ''}" role="none"><button type="button" role="tab" class="ptab ktab" id="ktab-${esc(x.id)}" aria-selected="${sel}" aria-controls="kpanel" tabindex="${sel ? 0 : -1}" data-act="pickkitchen" data-id="${esc(x.id)}">
      <span class="tname">${esc(x.name)}</span><span class="tsub">${esc(cooksHere(doc, x.id))}</span></button></div>`;
  };
  return `<div class="parts kitchens${k === doc.kitchens[0] ? ' first' : ''}"><div class="ptabs"><div class="ptablist" style="--tabs:${doc.kitchens.length}" role="tablist" aria-label="${esc(t('kitchen.tabs'))}">${doc.kitchens.map(tab).join('')}</div>
      <span class="ptabadd"><button class="btn add" type="button" data-act="newkitchen">${esc(t('kitchen.new'))}</button></span></div>
    <div class="panel kpanel" id="kpanel" role="tabpanel" aria-labelledby="ktab-${esc(k.id)}">
      <div class="khead">${nameField(at('kitchen', k.id, 'name'), k.name, 'kitchen.name')}
        <span class="kacts"><button class="btn secondary" type="button" data-act="copykitchen">${esc(t('kitchen.copy'))}</button>${doc.kitchens.length > 1 ? removal(target('kitchen', k.id), t('kitchen.remove')) : ''}</span></div>
      <h3>${esc(t('kitchen.ovens'))}</h3>
      <div class="comps">${k.ovens.map((o) => ovenHTML(c, o)).join('')}</div>
      <p class="addrow"><button class="btn add" type="button" data-act="addoven">${esc(t('oven.add'))}</button></p>
      <h3>${esc(t('kitchen.hob'))}</h3>
      ${hobHTML(k)}
      <p class="addrow"><button class="btn add" type="button" data-act="addhob">${esc(t('hob.add'))}</button></p></div></div>
  <div class="menuhead kithead"><h2 class="kit-title">${esc(t('kit.title'))}</h2><p class="sample">${esc(t('kit.lead'))}</p></div>
  ${twiceHTML(doc, page)}
  ${kitHTML(doc, k)}
  <p class="addrow"><button class="btn add" type="button" data-act="addkit" data-kind="tin">${esc(t('kit.addTin'))}</button> <button class="btn add" type="button" data-act="addkit" data-kind="pan">${esc(t('kit.addPan'))}</button></p>`;
}

// What a removal on this page names, and its knock-on effect.
export function kitchenRemovalText(doc, kitchenId, kind, id, ovenId) {
  const k = doc.kitchens.find((x) => x.id === kitchenId);
  switch (kind) {
    case 'kitchen': {
      const other = doc.kitchens.find((x) => x.id !== kitchenId);
      return k ? { what: t('remove.kitchen', { name: k.name }), note: t('remove.kitchenNote', { other: other?.name }) } : null;
    }
    case 'oven': {
      const o = k?.ovens.find((x) => x.id === id);
      return o ? { what: t('remove.oven', { oven: o.name, kitchen: k.name }), note: t('remove.ovenNote') } : null;
    }
    case 'shelf': {
      const o = k?.ovens.find((x) => x.id === ovenId), s = o && setupsOf(o).flatMap((x) => x.shelves).find((x) => x.id === id);
      return s ? { what: t('remove.shelf', { shelf: s.name, oven: o.name }) } : null;
    }
    case 'setup': {
      const o = k?.ovens.find((x) => x.id === ovenId), x = o && setupsOf(o).find((y) => y.id === id);
      return x && setupsOf(o).length > 1 ? { what: t('remove.setup', { setup: x.name, oven: o.name }), note: t('remove.setupNote') } : null;
    }
    case 'hob': {
      const h = k?.hobZones.find((x) => x.id === id);
      return h ? { what: t('remove.hob', { hob: h.name, kitchen: k.name }), note: t('remove.hobNote') } : null;
    }
    case 'kit': {
      const x = doc.kit.find((y) => y.id === id);
      return x ? { what: t('remove.kit', { name: x.name }), note: t('remove.kitNote') } : null;
    }
  }
  return null;
}
