// The Kitchen page: your kitchens, the shown kitchen's ovens, their shelf setups and its hob, then the kit every
// kitchen shares.
import { t } from '../strings.js';
import { esc, removal } from './plan.js';
import { BOT } from './sheet.js';
import { opt, input, number, select } from './food.js';
import { shownKitchen } from '../model/kitchens.js';
import { can, setupsOf } from '../model/planner.js';

// How an oven roasts. What else it does, it says with its ticks.
const OVEN_KINDS = ['fan', 'conventional', 'none'];
const KIT_KINDS = ['roastingTin', 'bakingTray', 'ovenproofDish', 'casserole', 'plates', 'pan'];
const SIZES = ['small', 'medium', 'large'];

// Every field says what it edits: data-kedit (kind), data-id, data-field, and data-oven for a shelf or a setup.
const at = (kind, id, field, ovenId) => `data-kedit="${kind}" data-id="${esc(id)}" data-field="${field}"${ovenId ? ` data-oven="${esc(ovenId)}"` : ''}`;
const del = (kind, id, label, ovenId) => removal(`data-act="kdel" data-kind="${kind}" data-id="${esc(id)}"${ovenId ? ` data-oven="${esc(ovenId)}"` : ''}`, label);
const cm = (label, attrs, value, hint) => number(label, attrs + (hint ? ` placeholder="${esc(t(hint))}"` : ''), value, '', 1);

// An oven's setups, one after another. With only one, its name and how to set it stay out of sight. One that only
// microwaves has no use for shelves.
function ovenHTML(o) {
  const a = (f) => at('oven', o.id, f), setups = setupsOf(o), many = setups.length > 1;
  const shelf = (s) => {
    const b = (f) => at('shelf', s.id, f, o.id);
    return `<li>${input(t('shelf.name'), b('name'), s.name, 'grow')}
      ${cm(t('shelf.headroom'), b('headroomCm'), s.headroomCm, 'ph.headroom')}
      <label class="f chk"><input type="checkbox" ${b('crisps')}${s.crisps ? ' checked' : ''}>${esc(t('shelf.crisp'))}</label>
      ${del('shelf', s.id, t('shelf.remove'), o.id)}</li>`;
  };
  const setup = (x) => {
    const b = (f) => at('setup', x.id, f, o.id);
    return `<section class="setup">${many ? `<div class="row">${input(t('setup.name'), b('name'), x.name)}
      ${input(t('setup.how'), b('how') + ` placeholder="${esc(t('ph.setupHow'))}"`, x.how, 'grow')}${del('setup', x.id, t('setup.remove'), o.id)}</div>` : ''}
      <ol class="shelves">${x.shelves.map(shelf).join('')}</ol>
      <button class="btn add" type="button" data-act="addshelf" data-oven="${esc(o.id)}" data-setup="${esc(x.id)}">${esc(t('shelf.add'))}</button></section>`;
  };
  const roasts = can(o, 'roast'), shelves = roasts || o.grills;
  const tick = (f, label) => `<label class="f chk"><input type="checkbox" ${a(f)}${o[f] ? ' checked' : ''}>${esc(t(label))}</label>`;
  return `<article class="oven"><div class="row">${input(t('oven.name'), a('name') + ' class="name"', o.name, 'grow')}
    ${select(t('oven.kind'), a('kind'), OVEN_KINDS.map((k) => opt(k, t('ovenKind.' + k), o.kind)).join(''))}
    ${tick('grills', 'oven.grills')}${tick('microwaves', 'oven.microwaves')}
    ${o.microwaves ? number(t('oven.watts'), a('microwaveWatts') + ` placeholder="${esc(t('ph.watts'))}"`, o.microwaveWatts ?? '', '', 50) : ''}
    ${cm(t('oven.w'), a('widthCm'), o.widthCm, 'ph.ovenW')}
    ${cm(t('oven.d'), a('depthCm'), o.depthCm, 'ph.ovenD')}
    ${roasts ? number(t('oven.max'), a('maxDialC') + ` placeholder="${esc(t('ph.ovenMax'))}"`, o.maxDialC ?? '') : ''}
    ${del('oven', o.id, t('oven.remove'))}</div>
    ${shelves ? `${setups.map(setup).join('')}
    <p class="addsetup"><button class="btn add" type="button" data-act="addsetup" data-oven="${esc(o.id)}">${esc(t('setup.add'))}</button></p>${o.grills ? `<p class="sample">${esc(t('oven.grillHelp'))}</p>` : ''}${many ? `<p class="sample">${esc(t('setup.help'))}</p>` : ''}`
      : `<p class="sample">${esc(t(o.microwaves ? 'oven.micro' : 'oven.nothing'))}</p>`}</article>`;
}

// doc: to name the plans, for a piece that only some of them use.
function kitRow(doc, x) {
  const a = (f) => at('kit', x.id, f), pan = x.kind === 'pan';
  return `<div class="task">${input(t('kit.name'), a('name'), x.name, 'grow')}
    ${select(t('kit.kind'), a('kind'), KIT_KINDS.map((k) => opt(k, t('kitKind.' + k), x.kind)).join(''))}
    ${select(t('kit.size'), a('size'), SIZES.map((k) => opt(k, t('size.' + k), x.size)).join(''))}
    ${pan ? '' : cm(t('kit.w'), a('widthCm'), x.widthCm, 'ph.kitWD') + cm(t('kit.d'), a('depthCm'), x.depthCm, 'ph.kitWD') + cm(t('kit.h'), a('heightCm'), x.heightCm, 'ph.kitH')}
    ${del('kit', x.id, t('kit.remove'))}${x.onlyFor ? `<p class="sample kitfor">${esc(t('kitchen.usedBy', { plans: doc.plans.filter((p) => x.onlyFor.includes(p.id)).map((p) => p.name).join(', ') }))}</p>` : ''}</div>`;
}

export function kitchenHTML(doc, plan) {
  const k = shownKitchen(doc, plan);
  const usedBy = doc.plans.filter((p) => p.kitchenId === k.id).map((p) => p.name);
  const count = (id) => doc.plans.filter((p) => p.kitchenId === id).length;
  const a = (f) => at('kitchen', k.id, f);
  return `<p class="lead"><span class="who-bot">${BOT}Placido</span> ${esc(t('kitchen.lead'))}</p>
  <h3>${esc(t('kitchen.yours'))}</h3>
  <div class="kpick"><div class="toggle" role="group" aria-label="${esc(t('kitchen.yours'))}">${doc.kitchens.map((x) => `<button type="button" data-act="pickkitchen" data-id="${esc(x.id)}" aria-pressed="${x.id === k.id}"><b>${esc(x.name)}</b><small>${esc(t('kitchen.plans', { n: count(x.id) }))}</small></button>`).join('')}</div>
    <button class="btn add" type="button" data-act="newkitchen">${esc(t('kitchen.new'))}</button></div>
  <div class="mealbar kbar">${input(t('kitchen.name'), a('name') + ' class="name"', k.name)}
    <p class="sample">${esc(usedBy.length ? t('kitchen.usedBy', { plans: usedBy.join(', ') }) : t('kitchen.unused'))}</p>
    <div class="planacts"><button class="btn secondary" type="button" data-act="copykitchen">${esc(t('kitchen.copy'))}</button>
      ${doc.kitchens.length > 1 ? del('kitchen', k.id, t('kitchen.remove')) : ''}</div></div>
  <h3>${esc(t('kitchen.ovens'))}</h3>
  <div class="comps">${k.ovens.map(ovenHTML).join('')}</div>
  <p><button class="btn add" type="button" data-act="addoven">${esc(t('oven.add'))}</button></p>
  <h3>${esc(t('kitchen.hobs'))}</h3>
  <div class="tasks">${k.hobZones.map((h) => `<div class="task">${input(t('hob.zone'), at('hob', h.id, 'name'), h.name, 'grow')}
    ${input(t('hob.note'), at('hob', h.id, 'note'), h.note, 'grow')}${del('hob', h.id, t('hob.remove'))}</div>`).join('')}</div>
  <button class="btn add" type="button" data-act="addhob">${esc(t('hob.add'))}</button>
  <h2 class="kit-title">${esc(t('kit.title'))}</h2>
  <h3>${esc(t('kitchen.tins'))}</h3>
  <div class="tasks">${doc.kit.filter((x) => x.kind !== 'pan').map((x) => kitRow(doc, x)).join('')}</div>
  <button class="btn add" type="button" data-act="addkit" data-kind="tin">${esc(t('kit.addTin'))}</button>
  <h3>${esc(t('kitchen.pans'))}</h3>
  <div class="tasks">${doc.kit.filter((x) => x.kind === 'pan').map((x) => kitRow(doc, x)).join('')}</div>
  <button class="btn add" type="button" data-act="addkit" data-kind="pan">${esc(t('kit.addPan'))}</button>`;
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
