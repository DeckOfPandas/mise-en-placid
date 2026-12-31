// The Food page: Placido's verdict, the plan's own details, the menu's foods as cards, and the table jobs.
import { t, within } from '../strings.js';
import { toMin } from '../model/time.js';
import { wattsText, whereText } from '../model/events.js';
import { can, dishBefore, inOven, isPan, kitIsLeft, modeOf, usesKit, PREVIOUS } from '../model/planner.js';
import { canMove, findStep, findPart, kitOnlyFor, neededBy, needValue, unitIdOf } from '../model/edit.js';
import { leadsTo, neededFor, needName } from '../model/schedule.js';
import { zoneIsLeft } from '../model/hob.js';
import { badge, bareRemoval, esc, issueHTML, removal, timeHTML, timed } from './plan.js';
import { BOT, fixHTML } from './sheet.js';

const NEEDS = ['roastingTin', 'tinOrTray', 'bakingTray', 'ovenproofDish', 'casserole', 'plates', 'any'];
const SIZES = ['small', 'medium', 'large'];
const KINDS = ['handsOn', 'oven', 'grill', 'microwave', 'hob', 'rest'];
// As many pinned steps as the verdict names.
const NAMED = 3;

export const opt = (value, label, selected) => `<option value="${esc(value)}"${String(value) === String(selected ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
// Every editable field says what it edits: data-edit (kind), data-id, data-field, and data-step for a reminder.
const at = (kind, id, field, stepId) => `data-edit="${kind}" data-id="${esc(id)}" data-field="${field}"${stepId ? ` data-step="${esc(stepId)}"` : ''}`;
export const input = (label, attrs, value, more = '') => `<label class="f${more.includes('grow') ? ' grow' : ''}">${esc(label)}<input ${attrs} value="${esc(value ?? '')}"${more.replace('grow', '')}></label>`;
export const number = (label, attrs, value, more = '', step = 5) => input(label, `type="number" inputmode="numeric" min="0" step="${step}" ${attrs}`, value, more);
export const select = (label, attrs, options, more = '') => `<label class="f${more.includes('grow') ? ' grow' : ''}">${esc(label)}<select ${attrs}>${options}</select></label>`;
const del = (kind, id, label, stepId) => removal(`data-act="del" data-kind="${kind}" data-id="${esc(id)}"${stepId ? ` data-step="${esc(stepId)}"` : ''}`, label);
const bareDel = (kind, id, label, stepId) => bareRemoval(`data-act="del" data-kind="${kind}" data-id="${esc(id)}"${stepId ? ` data-step="${esc(stepId)}"` : ''}`, label);
const optional = () => `placeholder="${esc(t('ph.optional'))}"`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// An arrow that moves a food, a part or a step one place. With nowhere to go it's off, and still holds the focus.
const arrow = (plan, kind, id, by, symbol, label) => `<button type="button" class="btn secondary arrow" data-act="move" data-kind="${kind}" data-id="${esc(id)}" data-v="${by}" aria-label="${esc(label)}"${canMove(plan, kind, id, by) ? '' : ' aria-disabled="true"'}>${symbol}</button>`;
// A step's mark: its bar on Plan, as a swatch.
const mark = (kind) => `<span class="sw smark k-${kind}" aria-hidden="true"><span class="dbar"></span></span>`;
const stepWord = (s) => s.label || t('step.' + s.kind);

// Issues about any of these units, or any of their steps.
const issuesOf = (P, unitIds) => P.issues.filter((i) => i.ids.some((x) => unitIds.some((u) => x === u || x.startsWith(u + '/'))));
const statusBadge = (issues) => (issues.some((i) => i.lvl === 'bad') ? badge('broken', { label: t('day.clash') }) : issues.length ? badge('ask', { label: t('day.worth') }) : '');

/* ---------- Placido's verdict ---------- */

const isPinned = (s) => s.ovenId !== 'auto' || (usesKit(s) && !kitIsLeft(s));

// His bubble: what he chose and whether it clashes, then each pinned step by name, as a link that opens it. While he
// is proposing a fix, that is his bubble, and this one waits. What he chooses an oven, shelf and kit for is an oven
// or grill step; a microwave step kept to one oven is pinned too.
function verdictHTML(P, proposal) {
  const fix = fixHTML(P, proposal);
  const sorted = [...P.issues].sort((a, b) => (a.lvl === 'bad' ? 0 : 1) - (b.lvl === 'bad' ? 0 : 1));
  const list = sorted.length ? `<ul class="issuelist">${sorted.map((i) => `<li>${issueHTML(i)}</li>`).join('')}</ul>` : '';
  if (proposal && fix) return fix + list;
  const ovens = P.blocks.filter((b) => inOven(b.step)), pinned = ovens.filter((b) => isPinned(b.step));
  const chosen = ovens.filter((b) => usesKit(b.step) && (b.step.ovenId === 'auto' || kitIsLeft(b.step))).length;
  const bad = P.issues.filter((i) => i.lvl === 'bad').length;
  const head = t(!ovens.length ? 'verdict.noOven' : chosen ? 'verdict.chose' : 'verdict.choseNone', { n: chosen }) + t(bad ? 'verdict.clash' : 'verdict.fine', { n: bad });
  const where = ({ step: s }) => {
    const oven = s.ovenId !== 'auto' ? P.oven(s.ovenId)?.name : null, kit = usesKit(s) && !kitIsLeft(s) ? P.kitById(s.kitId)?.name : null;
    return oven && kit ? t('verdict.both', { oven, kit }) : oven ? t('verdict.oven', { oven }) : kit ? t('verdict.kit', { kit }) : t('verdict.gone');
  };
  const named = pinned.slice(0, NAMED).map((b) => `<button type="button" class="quiet" data-act="open" data-kind="step" data-id="${esc(b.step.id)}">${esc(t('verdict.step', { unit: b.unit.title, step: stepWord(b.step) }))}</button> ${esc(t('verdict.stays', { where: where(b) }))}`);
  if (pinned.length > NAMED) named.push(esc(t('verdict.more', { n: pinned.length - NAMED })));
  const pins = !pinned.length ? '' : `<p class="pins">${esc(t('verdict.pinned', { n: pinned.length }))} ${named.join('; ')}. <button type="button" class="quiet unpin" data-act="autoall">${esc(t('verdict.unpin', { n: pinned.length }))}</button></p>`;
  return `<div class="says verdict">${BOT}<div class="bubble"><p><b>${esc(head)}</b></p>${pins}</div></div>${fix}${list}`;
}

/* ---------- the plan ---------- */

function planHTML(doc, plan) {
  const many = doc.plans.length > 1, a = (f) => at('plan', plan.id, f);
  const course = (c) => `<span class="course">${input(t('course.name'), at('course', c.id, 'name'), c.name)}
    ${input(t('course.at'), `type="time" step="60" ${at('course', c.id, 'servedAt')}`, c.servedAt)}
    ${plan.courses.length > 1 ? bareDel('course', c.id, t('course.remove', { course: c.name })) : ''}</span>`;
  return `<div class="planbox"><div class="planrow">
      ${many ? select(t('meal.which'), 'data-plan-pick', doc.plans.map((p) => opt(p.id, p.name, plan.id)).join('')) : ''}
      ${input(t('meal.name'), a('name') + ' class="name"', plan.name, 'grow')}
      ${input(t('meal.date'), `type="date" ${a('date')}`, plan.date)}
      ${input(t('meal.cooks'), `type="number" inputmode="numeric" min="1" step="1" ${a('cooks')}`, plan.cooks || 1)}
      ${select(t('meal.kitchen'), a('kitchenId'), doc.kitchens.map((k) => opt(k.id, k.name, plan.kitchenId)).join(''))}</div>
    <div class="planrow">${plan.courses.map(course).join('')}
      <button class="btn add" type="button" data-act="addcourse">${esc(t('course.add'))}</button>
      <span class="planacts"><button class="btn add" type="button" data-act="newplan">${esc(t('plan.new'))}</button>
        <button class="btn secondary" type="button" data-act="copyplan">${esc(t('plan.copy'))}</button>
        <a class="btn add" href="#backup">${esc(t('plan.import'))}</a>
        ${many ? del('plan', plan.id, t('plan.remove')) : ''}</span></div></div>`;
}

/* ---------- a food's card ---------- */

// Between two details in a row. The space before the dot never breaks, so a line that wraps never starts with one.
const DOT = '\u00a0· ';
// What a row says of where its step happens.
function stepWhere(P, s) {
  const p = P.place.get(s.id);
  if (s.kind === 'oven') return p ? [whereText(p), `${s.tempC}°C`, within(p.kit.name)].join(DOT) : t('step.noFit');
  if (s.kind === 'grill') return p ? [whereText(p), within(p.kit.name)].join(DOT) : t('cook.grillNowhere').toLowerCase();
  if (s.kind === 'microwave') return p ? [p.oven.name, wattsText(p.oven)].filter(Boolean).join(DOT) : t('cook.microwaveNowhere').toLowerCase();
  if (s.kind === 'hob') return [P.onHob(s).zone?.name, within(P.onHob(s).kit?.name || '')].filter(Boolean).join(DOT);
  return '';
}
const remindersText = (s) => s.reminders.map((r) => t(r.everyMins ? 'reminder.every' : 'reminder.at', { label: r.label, n: r.everyMins || r.afterMins })).join('; ');

// One tab or panel of a food: a part, or its finishing steps. id: the unit's.
const sidesOf = (item) => [...item.parts.map((part, i) => ({ id: part.id, part, n: i + 1, steps: part.steps, own: part })),
  ...(item.finish ? [{ id: item.id + '~fin', fin: true, steps: item.finish.steps, own: item.finish }] : [])];
// "the chestnuts", or "finishing": what a step's title and its part's About call it.
const unitWord = (item, x) => (x.fin ? t('fin.unit') : t('part.the', { name: x.part.name || item.name }));

// The row for a part's own details: when it's ready, how long it sits, how tall it is and where to find it.
function aboutLine(item, x) {
  const { readyEarlyMins: early, holdMins: hold, heightCm, whereToFind } = x.own, need = x.fin ? null : neededFor(item, x.part);
  return [need ? t('part.neededFor', { what: needName(need, item, true) }) : '', early ? t('part.early', { n: early }) : item.finish && !x.fin && !need ? t('part.straight') : '',
    hold ? t('part.holds', { n: hold }) : '', heightCm ? t('part.tall', { n: heightCm }) : '', whereToFind || ''].filter(Boolean).join(DOT);
}

// What a part can be needed for: serving, or a step of another part of its food, or one of that step's reminders.
// One that would lead back to the part isn't offered.
function needList(item, part) {
  const need = neededFor(item, part), chosen = need ? needValue(need.step.id, need.reminder?.id) : '';
  const others = item.parts.filter((p) => p !== part && !leadsTo(item, p, part));
  const options = others.flatMap((p) => p.steps.flatMap((step) => [{ part: p, step, reminder: null }, ...step.reminders.map((reminder) => ({ part: p, step, reminder }))]))
    .map((x) => opt(needValue(x.step.id, x.reminder?.id), needName(x, item), chosen));
  return `<label class="f wide">${esc(t('part.need'))}<select ${at('part', part.id, 'neededFor')}>${opt('', t('need.serving'), chosen)}${options.join('')}</select></label>`;
}

const row = (kind, id, open, inside) => `<button type="button" class="row-btn prow${kind === 'about' ? ' pabout' : ''}${open ? ' is-open' : ''}" data-act="open" data-kind="${kind}" data-id="${esc(id)}" aria-expanded="${open}">${inside}</button>`;

function stepRow(c, s, n, open) {
  const b = c.blockOf.get(s), where = stepWhere(c.P, s), rem = remindersText(s);
  return row('step', s.id, open, `<span class="rt">${b ? timeHTML(b.start) : ''}</span><span class="pbox">${mark(s.kind)}<span class="rtext"><span class="vh">${esc(t('step.row', { n }))} </span><b class="rn">${esc(stepWord(s))}</b>
    <span class="rmins">${esc(t('step.minsShort', { n: s.mins }))}</span><span class="rds">${toMin(s.earliestFrom) != null ? `<span class="rd">${timed('step.fromShort', { at: toMin(s.earliestFrom) })}</span>` : ''}<span class="rd${where ? '' : ' rkind'}">${esc(where || t('kind.' + s.kind))}</span>${rem ? `<span class="rd">↳ ${esc(rem)}</span>` : ''}</span></span><span class="chev" aria-hidden="true">›</span></span>`);
}

const aboutTitle = (item, x) => (x.fin ? t('fin.about') : t('part.about', { name: x.part.name || item.name }));
const aboutRow = (item, x, open) => row('about', x.id, open, `<span class="rt"></span><span class="pbox"><span class="smark" aria-hidden="true"></span><span class="rtext"><b class="rn">${esc(aboutTitle(item, x))}</b>
  <span class="rds"><span class="rd">${esc(aboutLine(item, x))}</span></span></span><span class="chev" aria-hidden="true">›</span></span>`);

const group = (name, fields, hint = '') => `<div class="grp g-${name}"><h5 class="gname">${esc(t('group.' + name))}</h5><div class="gf">${fields}</div>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}</div>`;

// Which oven: Placido's choice, or one that can do what the step asks, and the one it's kept to now.
function ovenGroup(P, s) {
  const a = (f) => at('step', s.id, f), mode = modeOf(s), roast = mode === 'roast';
  const name = (o) => (mode === 'microwave' && wattsText(o) ? t('step.ovenWatts', { name: o.name, watts: wattsText(o) }) : o.name);
  const ovens = P.kitchen.ovens.filter((o) => can(o, mode) || o.id === s.ovenId);
  return group('oven', select(t('step.ovenWhich'), a('ovenId'), opt('auto', t('step.placido'), s.ovenId) + ovens.map((o) => opt(o.id, name(o), s.ovenId)).join(''), 'grow')
    + (roast ? number(t('step.temp'), a('tempC'), s.tempC) + `<label class="f chk"><input type="checkbox" ${a('wantsCrisping')}${s.wantsCrisping ? ' checked' : ''}>${esc(t('step.crisp'))}</label>` : ''),
  roast ? '' : t(mode === 'grill' ? 'step.onlyGrill' : 'step.onlyMicrowave'));
}

// "Cooks in", for an oven or grill step: the dish of the step before, if one has a dish; Placido's choice; or a piece
// of kit. What kind and how big are his to go by, so they show only when it's his choice.
function kitGroup(c, s, steps, index) {
  const { P } = c, a = (f) => at('step', s.id, f), before = dishBefore(steps, index, c.kitMap);
  const dish = before && (before.kind === 'hob' ? P.onHob(before).kit : P.place.get(before.id)?.kit), n = steps.indexOf(before) + 1;
  const same = !before ? '' : opt(PREVIOUS, dish ? t('step.same', { n, name: dish.name }) : t('step.sameUnknown', { n }), s.kitId);
  return group('kit', select(t('step.kit'), a('kitId'), same + opt('auto', t('step.placido'), s.kitId) + P.kit.filter((k) => !isPan(k.kind)).map((k) => opt(k.id, k.name, s.kitId)).join(''), 'grow')
    + (s.kitId !== 'auto' ? '' : select(t('step.needs'), a('needs'), NEEDS.map((x) => opt(x, t('needs.' + x), s.needs)).join(''))
      + select(t('step.size'), a('minSize'), SIZES.map((x) => opt(x, cap(t('size.' + x)), s.minSize)).join(''))),
  s.kitId === PREVIOUS ? t('step.sameHint') : '');
}

// "Which zone": Placido's choice, or a zone, bridges too. "Cooks in": nothing, Placido's choice of saucepan, or a pan,
// frying pan or casserole by name. How big is his to go by, so it shows only when the pan is his choice.
function hobGroups(P, s) {
  const a = (f) => at('step', s.id, f), pans = P.kit.filter((k) => isPan(k.kind) || k.kind === 'casserole');
  const zone = zoneIsLeft(s, P.kitchen) ? 'auto' : s.hobZoneId;
  return group('hob', select(t('step.whichHob'), a('hobZoneId'), opt('auto', t('step.placido'), zone) + P.kitchen.hobZones.map((h) => opt(h.id, h.name + (h.note ? ` (${h.note})` : ''), zone)).join(''), 'grow'))
    + group('kit', select(t('step.kit'), a('kitId'), opt('', t('step.none'), s.kitId) + opt('auto', t('step.placido'), s.kitId) + pans.map((k) => opt(k.id, k.name, s.kitId)).join(''), 'grow')
      + (s.kitId !== 'auto' ? '' : select(t('step.size'), a('minSize'), SIZES.map((x) => opt(x, cap(t('size.' + x)), s.minSize)).join(''))));
}

// Where a hob step cooks, by hand or by Placido's choice: its zone, and its pan if it has one. With no zone, or no
// pan where he was to choose one, the issue that says why.
function goesOn(P, x, s) {
  const { zone, kit } = P.onHob(s), key = `${x.id}/${s.id}`;
  const why = !zone || (s.kitId === 'auto' && !kit) ? P.issues.find((i) => i.lvl === 'bad' && i.ids.includes(key) && P.hobs.told.has(i)) : null;
  if (why) return `<p class="goes">${issueHTML(why)}</p>`;
  if (!zone) return `<p class="goes">${badge('broken')}<span><b>${esc(t('moment.noHob'))}</b></span></p>`;
  return `<p class="goes">${badge('fine')}<span><b>${esc(t('step.goesOn'))}</b> ${esc(kit ? t('step.goesOnPan', { hob: zone.name, kit: kit.name }) : zone.name)}</span></p>`;
}

// Where Placido put the step, or why nowhere fits.
const NOWHERE = { oven: 'step.nowhere', grill: 'cook.grillNowhere', microwave: 'cook.microwaveNowhere' };
function goesIn(P, x, s) {
  if (s.kind === 'hob') return goesOn(P, x, s);
  if (!modeOf(s)) return '';
  const p = P.place.get(s.id);
  if (p) return `<p class="goes">${badge('fine')}<span><b>${esc(t('step.goesIn'))}</b> ${esc(usesKit(s) ? `${whereText(p)}, ${within(p.kit.name)}` : [p.oven.name, wattsText(p.oven)].filter(Boolean).join(', '))}</span></p>`;
  const why = P.issues.find((i) => i.lvl === 'bad' && i.ids.includes(`${x.id}/${s.id}`));
  return `<p class="goes">${why ? issueHTML(why) : `${badge('broken')}<span><b>${esc(t(NOWHERE[s.kind]))}</b></span>`}</p>`;
}

// The foot of an editor: the removal at its left end, and "Done", its one main action, at its right end. They are in
// the order they're read, which is the order Tab takes them. Undo is off until something has changed.
const editorFoot = (changed, more, remove) => `<div class="edacts">${remove}<button type="button" class="quiet" data-act="undochanges"${changed ? '' : ' aria-disabled="true"'}>${esc(t('step.undo'))}</button>${more}
  <button class="btn primary" type="button" data-act="done">${esc(t('step.done'))}</button></div>`;

function stepEditor(c, item, x, s, n) {
  const { P, plan } = c, a = (f) => at('step', s.id, f);
  const reminders = s.reminders.map((r) => `<div class="rem">
    ${input(t('reminder.label'), at('reminder', r.id, 'label', s.id) + ` placeholder="${esc(t('ph.check'))}"`, r.label, 'grow')}
    ${number(t('reminder.after'), at('reminder', r.id, 'afterMins', s.id), r.afterMins)}
    ${number(t('reminder.then'), at('reminder', r.id, 'everyMins', s.id) + ` placeholder="${esc(t('ph.once'))}"`, r.everyMins)}
    ${bareDel('reminder', r.id, t('reminder.remove', { label: r.label }), s.id)}</div>`).join('');
  const what = group('what', select(t('step.kind'), a('kind'), KINDS.map((k) => opt(k, t('kind.' + k), s.kind)).join(''))
    + input(t('step.what'), a('label') + ` placeholder="${esc(t(s.kind === 'oven' ? 'ph.roast' : modeOf(s) ? 'step.' + s.kind : 'ph.what'))}"`, s.label, 'grow')
    + number(t('step.mins'), a('mins'), s.mins)
    + input(t('step.from'), `type="time" step="60" ${a('earliestFrom')}`, s.earliestFrom));
  const where = modeOf(s) ? ovenGroup(P, s) + (usesKit(s) ? kitGroup(c, s, x.steps, n - 1) : '') : s.kind === 'hob' ? hobGroups(P, s) : '';
  return `<section class="editor" aria-labelledby="edTitle"><div class="edhead">${mark(s.kind)}<h4 id="edTitle">${esc(t('step.title', { n, unit: unitWord(item, x), step: stepWord(s) }))}</h4>
      ${arrow(plan, 'step', s.id, -1, '↑', t('step.up', { n }))}${arrow(plan, 'step', s.id, 1, '↓', t('step.down', { n }))}</div>
    ${what}${where ? `<div class="grps">${where}</div>` : ''}
    ${reminders ? `<div class="grp"><h5 class="gname">${esc(t('group.reminders'))}</h5>${reminders}</div>` : ''}
    ${goesIn(P, x, s)}
    ${editorFoot(c.ui.changed, s.kind === 'handsOn' ? '' : `<button class="btn add" type="button" data-act="addreminder" data-id="${esc(s.id)}">${esc(t('step.addReminder'))}</button>`, del('step', s.id, t('step.remove')))}</section>`;
}

// A part's own details. A food of one part has no name for it, and nowhere to move it. Where there is a Name, the
// title is a button that goes to it, with the name apart so that it looks like one typed in place.
function aboutEditor(c, item, x) {
  const { plan } = c, many = item.parts.length > 1, name = x.fin ? '' : x.part.name || item.name;
  const whole = aboutTitle(item, x), [lead, tail] = many && !x.fin ? t('part.about', { name: '\n' }).split('\n') : [];
  const title = lead == null ? esc(whole) : `<button type="button" class="row-btn edname" data-act="namepart" data-id="${esc(x.id)}">${esc(lead)}<span class="editable">${esc(whole.slice(lead.length, whole.length - tail.length))}</span>${esc(tail)}</button>`;
  const a = (f) => (x.fin ? at('finish', item.id, f) : at('part', x.id, f));
  const fields = x.fin ? number(t('fin.readyEarly'), a('readyEarlyMins'), x.own.readyEarlyMins) + number(t('part.hold'), a('holdMins'), x.own.holdMins)
    : (many ? input(t('part.name'), a('name') + ` placeholder="${esc(t('ph.part'))}"`, x.part.name) : '') + input(t('part.where'), a('whereToFind') + ' ' + optional(), x.part.whereToFind)
      + (many ? needList(item, x.part) : '')
      + number(t(neededFor(item, x.part) ? 'part.readyEarlyNeed' : 'part.readyEarly'), a('readyEarlyMins'), x.part.readyEarlyMins) + number(t('part.hold'), a('holdMins'), x.part.holdMins)
      + input(t('part.ahead'), a('madeAheadAs') + ' ' + optional(), x.part.madeAheadAs) + number(t('part.height'), a('heightCm') + ' ' + optional(), x.part.heightCm, '', 1);
  return `<section class="editor about" aria-labelledby="edTitle"><div class="edhead"><h4 id="edTitle">${title}</h4>
      ${many && !x.fin ? arrow(plan, 'part', x.id, -1, '←', t('part.left', { name })) + arrow(plan, 'part', x.id, 1, '→', t('part.right', { name })) : ''}</div>
    <div class="g2">${fields}</div>
    ${editorFoot(c.ui.changed, '', many && !x.fin ? del('part', x.id, t('part.remove')) : '')}</section>`;
}

function tabHTML(c, item, x, chosen) {
  const { P, ui } = c, u = P.units.find((y) => y.id === x.id), sel = x === chosen, naming = sel && !x.fin && ui.naming === x.id;
  const lead = x.fin ? `<span class="caps tlast">${esc(t('fin.last'))}</span>` : `<span class="pnum">${x.n}</span>`;
  const name = x.fin ? t('fin.title') : x.part.name || item.name;
  const field = naming ? `<input class="tnamein" ${at('part', x.id, 'name')} value="${esc(x.part.name)}" placeholder="${esc(t('ph.part'))}" aria-label="${esc(t('part.rename'))}">` : '';
  return `<div class="ptabw${sel ? ' is-chosen' : ''}${naming ? ' naming' : ''}" role="none"><button type="button" role="tab" class="ptab" id="tab-${esc(x.id)}" aria-selected="${sel}" aria-controls="panel-${esc(item.id)}" tabindex="${sel ? 0 : -1}" data-act="tab" data-id="${esc(x.id)}">
    <span class="tl">${lead}${statusBadge(issuesOf(P, [x.id]))}<span class="tname${sel && !x.fin ? ' editable' : ''}">${esc(name)}</span></span>
    <span class="tl tsub"><span class="tw">${u ? `${timeHTML(c.startOf(x.steps, u))} → ${timeHTML(u.ready)}` : ''}</span><span class="tmarks">${x.steps.map((s) => mark(s.kind)).join('')}</span></span></button>${field}</div>`;
}

// The chosen part's steps: a row each, with "About the …" first. With one of them open, the rows are a column down the
// left and its editor is beside them, joined to its row. --n: how many rows the editor is beside. Its foot removes the
// whole part, or every finishing step. A food's only part has no removal: it goes when its food does. Nor has a part
// whose About is open, where the editor has it.
function panelHTML(c, item, x, tabbed) {
  const { P, ui } = c, u = P.units.find((y) => y.id === x.id);
  const open = (kind, id) => ui.opened?.kind === kind && ui.opened.id === id;
  const remove = x.fin ? del('finish', item.id, t('fin.remove')) : item.parts.length > 1 && !open('about', x.id) ? del('part', x.id, t('part.remove')) : '';
  const rows = [aboutRow(item, x, open('about', x.id)) + (open('about', x.id) ? aboutEditor(c, item, x) : ''),
    ...x.steps.map((s, i) => stepRow(c, s, i + 1, open('step', s.id)) + (open('step', s.id) ? stepEditor(c, item, x, s, i + 1) : ''))];
  const editing = rows.some((r) => r.includes('<section class="editor'));
  return `<div class="panel${editing ? ' editing' : ''}${editing && open('about', x.id) ? ' from-top' : ''}" id="panel-${esc(item.id)}"${tabbed ? ` role="tabpanel" aria-labelledby="tab-${esc(x.id)}"` : ''} style="--n:${rows.length + 1}">${rows.join('')}
    <div class="pfoot"><button class="btn add" type="button" data-act="addstep" data-owner="${esc(x.id)}">${esc(t('part.addStep'))}</button>${u ? `<span class="pready">${timed('part.ready', { at: u.ready })}</span>` : ''}${remove}</div></div>`;
}

function itemHTML(c, item) {
  const { P, plan, ui } = c, open = !!ui.openItems?.[item.id];
  const units = P.units.filter((u) => u.item === item), issues = issuesOf(P, units.map((u) => u.id));
  const broken = issues.some((i) => i.lvl === 'bad'), ico = statusBadge(issues);
  const course = plan.courses.find((k) => k.id === item.courseId) || plan.courses[0];
  const start = Math.min(...units.map((u) => c.startOf(u.steps, u))), n = item.parts.length;
  const meta = [esc(course?.name), units.length ? `${timeHTML(start)} → ${timeHTML(units[0].served)}` : '', n > 1 ? esc(t('item.parts', { n })) : ''].filter(Boolean).join(' · ');
  if (!open) return `<article class="dish${broken ? ' is-broken' : ''}"><button type="button" class="dhead row-btn" data-act="toggle" data-id="${esc(item.id)}" aria-expanded="false"><span class="tri" aria-hidden="true">▸</span><span class="dn">${ico}${esc(item.name)}</span>
      <span class="meta">${meta}</span></button></article>`;
  const a = (f) => at('item', item.id, f), sides = sidesOf(item), tabbed = sides.length > 1;
  const chosen = sides.find((x) => x.id === c.openUnit) || sides.find((x) => x.id === ui.tabs?.[item.id]) || sides[0];
  const addFinish = item.finish ? '' : `<button class="btn add" type="button" data-act="addstep" data-owner="${esc(item.id)}~fin">${esc(t('item.addFinish'))}</button>`;
  const tabs = !tabbed ? '' : `<div class="ptabs"><div class="ptablist" style="--tabs:${sides.length}" role="tablist" aria-label="${esc(t('item.tabs', { item: item.name }))}">${sides.map((x) => tabHTML(c, item, x, chosen)).join('')}</div>
      <span class="ptabadd"><button class="btn add" type="button" data-act="addpart" data-id="${esc(item.id)}">${esc(t('item.addPart'))}</button>${addFinish}</span></div>`;
  return `<article class="dish open${broken ? ' is-broken' : ''}">
    <div class="dhead"><button type="button" class="row-btn fold" data-act="toggle" data-id="${esc(item.id)}" aria-expanded="true" aria-label="${esc(t('item.close', { item: item.name }))}"><span class="tri" aria-hidden="true">▾</span></button>
      ${ico}<span class="dn autosize" data-value="${esc(item.name) || ' '}"><textarea ${a('name')} rows="1" aria-label="${esc(t('item.name'))}">${esc(item.name)}</textarea></span>
      <span class="dmeta"><span class="meta">${meta}</span>${arrow(plan, 'item', item.id, -1, '↑', t('item.up', { item: item.name }))}${arrow(plan, 'item', item.id, 1, '↓', t('item.down', { item: item.name }))}</span></div>
    <div class="dbody"><div class="details">${select(t('item.course'), a('courseId'), plan.courses.map((k) => opt(k.id, k.name, item.courseId)).join(''))}
      ${input(t('item.serve'), a('serveIn') + ' ' + optional(), item.serveIn)}
      ${input(t('item.recipe'), `type="url" ${a('recipeUrl')} placeholder="${esc(t('ph.url'))}"`, item.recipeUrl)}
      ${input(t('item.notes'), a('notes') + ' ' + optional(), item.notes)}</div>
    ${issues.length ? `<ul class="issuelist">${issues.map((i) => `<li>${issueHTML(i)}</li>`).join('')}</ul>` : ''}
    <div class="parts${tabbed ? ' tabbed' : ''}${tabbed && chosen === sides[0] ? ' first' : ''}">${tabs}${panelHTML(c, item, chosen, tabbed)}</div>
    <div class="itemacts"><span>${tabbed ? '' : `<button class="btn add" type="button" data-act="addpart" data-id="${esc(item.id)}">${esc(t('item.addPart'))}</button>${addFinish}`}</span>
      ${del('item', item.id, t('item.remove', { item: item.name }))}</div></div></article>`;
}

/* ---------- table and drinks jobs ---------- */

// "For": the course a job is for. Left at the first choice, it goes with whichever course is next after its time.
function jobsHTML(plan) {
  const cell = (name, inside) => `<td data-th="${esc(t(name))}">${inside}</td>`;
  const rows = plan.jobs.map((j) => {
    const a = (f, label) => `${at('job', j.id, f)} aria-label="${esc(t(label))}"`;
    return `<tr>${cell('job.name', `<input ${a('name', 'job.name')} value="${esc(j.name)}">`)}
      ${cell('job.for', `<select ${a('courseId', 'job.for')}>${opt('', t('job.next'), j.courseId)}${plan.courses.map((k) => opt(k.id, k.name, j.courseId)).join('')}</select>`)}
      ${cell('job.by', `<input type="time" step="60" ${a('doneBy', 'job.by')} value="${esc(j.doneBy ?? '')}">`)}
      ${cell('job.mins', `<input type="number" inputmode="numeric" min="0" step="5" ${a('mins', 'job.mins')} value="${esc(j.mins ?? '')}">`)}
      ${cell('job.note', `<input ${a('note', 'job.note')} ${optional()} value="${esc(j.note ?? '')}">`)}
      <td class="x">${bareDel('job', j.id, t('job.remove', { name: j.name }))}</td></tr>`;
  }).join('');
  const head = ['job.name', 'job.for', 'job.by', 'job.mins', 'job.note'].map((k) => `<th scope="col">${esc(t(k))}</th>`).join('');
  return `<div class="menuhead"><h3>${esc(t('jobs.title'))}</h3><button class="btn add" type="button" data-act="addjob">${esc(t('job.add'))}</button></div>
    ${plan.jobs.length ? `<div class="tblbox"><table class="tbl jobs"><thead><tr>${head}<th scope="col"><span class="vh">${esc(t('job.removeHead'))}</span></th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}`;
}

// ui: { openItems, tabs: the chosen tab of each food, opened: the one step or About open for editing ({ kind, id }),
// changed: whether it has changed since it was opened, naming: the part whose tab is being renamed }.
// proposal: Placido's fix, if one is showing.
export function foodHTML(doc, plan, P, ui, proposal) {
  const c = { P, plan, ui, openUnit: !ui.opened ? null : ui.opened.kind === 'about' ? ui.opened.id : unitIdOf(plan, ui.opened.id), kitMap: new Map(P.kit.map((x) => [x.id, x])), blockOf: new Map(P.blocks.map((b) => [b.step, b])) };
  // When a part starts: its first step's time, which a busy cook may have moved earlier than the part alone would be.
  c.startOf = (steps, u) => Math.min(u.start, ...steps.map((s) => c.blockOf.get(s)?.start ?? u.start));
  return verdictHTML(P, proposal) + planHTML(doc, plan)
    + `<div class="menuhead"><h3>${esc(t('food.menu'))}</h3><button class="btn add" type="button" data-act="additem">${esc(t('food.add'))}</button>
      <span class="allbar"><button type="button" class="quiet" data-act="openall" data-v="1">${esc(t('food.openAll'))}</button><button type="button" class="quiet" data-act="openall" data-v="">${esc(t('food.closeAll'))}</button></span></div>
    <div class="comps">${plan.items.map((item) => itemHTML(c, item)).join('')}</div>
    ${plan.items.length ? `<div class="menufoot"><button class="btn add" type="button" data-act="additem">${esc(t('food.add'))}</button></div>` : ''}`
    + jobsHTML(plan);
}

// What a removal names, and its knock-on effect, for the Remove / Keep it box.
export function removalText(doc, plan, kind, id, stepId) {
  const unitName = (item, partOrNull) => partOrNull ? (partOrNull.name || item.name) : t('remove.finishing', { item: item.name });
  // The parts needed for what's going, which will be needed for serving instead: "The glaze and the marmalade". One
  // part whose name ends in "s" reads as several: "The chestnuts are".
  const needNote = (what) => {
    const names = neededBy(plan, what).map(({ item, part }) => t('part.the', { name: part.name || item.name }));
    return names.length ? { note: t('remove.needNote', { n: names.length > 1 || /s$/.test(names[0]) ? 2 : 1, parts: cap(names.length < 2 ? names[0] : t('backup.and', { most: names.slice(0, -1).join(', '), last: names.at(-1) })) }) } : {};
  };
  switch (kind) {
    case 'step': {
      const { item, list, step, index } = findStep(plan, id);
      if (!step) return null;
      const part = item.parts.find((p) => p.steps === list) || null;
      return { what: t(step.label ? 'remove.stepNamed' : 'remove.step', { n: index + 1, label: step.label, unit: unitName(item, part) }), ...needNote({ stepId: id }) };
    }
    case 'reminder': {
      const { item, list, step } = findStep(plan, stepId);
      const r = step?.reminders.find((x) => x.id === id);
      if (!r) return null;
      return { what: t('remove.reminder', { label: r.label, unit: unitName(item, item.parts.find((p) => p.steps === list) || null) }), ...needNote({ stepId, reminderId: id }) };
    }
    case 'part': {
      const { item, part } = findPart(plan, id), needs = needNote({ partId: id }).note;
      return part ? { what: t('remove.part', { part: part.name || item.name, item: item.name }), note: t('remove.partNote') + (needs ? ' ' + needs : '') } : null;
    }
    case 'finish': {
      const item = plan.items.find((i) => i.id === id);
      return item?.finish ? { what: t('remove.finish', { item: item.name }), note: t('remove.finishNote', { n: item.finish.steps.length }) } : null;
    }
    case 'item': {
      const item = plan.items.find((i) => i.id === id);
      return item ? { what: t('remove.item', { item: item.name }), note: t('remove.itemNote') } : null;
    }
    case 'course': {
      const c = plan.courses.find((x) => x.id === id), other = plan.courses.find((x) => x.id !== id);
      return c ? { what: t('remove.course', { course: c.name }), note: t('remove.courseNote', { other: other?.name }) } : null;
    }
    case 'job': {
      const j = plan.jobs.find((x) => x.id === id);
      return j ? { what: t('remove.job', { name: j.name }) } : null;
    }
    case 'plan': {
      const p = doc.plans.find((x) => x.id === id);
      if (!p) return null;
      const kit = kitOnlyFor(doc, id).map((x) => x.name), names = new Intl.ListFormat('en-GB').format(kit);
      return { what: t('remove.plan', { name: p.name }), note: (kit.length ? t('remove.planKit', { n: kit.length, names }) + ' ' : '') + t('remove.planNote') };
    }
  }
  return null;
}
