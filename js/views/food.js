// The Food page: Placido's verdict, the plan bar, courses, the menu's items, and the table jobs.
import { t } from '../strings.js';
import { toMin } from '../model/time.js';
import { wattsText, whereText } from '../model/events.js';
import { can, modeOf, usesKit } from '../model/planner.js';
import { findStep, findPart, kitOnlyFor } from '../model/edit.js';
import { badge, esc, issueHTML, removal, timeHTML, timed } from './plan.js';
import { BOT, fixHTML } from './sheet.js';

const NEEDS = ['roastingTin', 'tinOrTray', 'bakingTray', 'ovenproofDish', 'casserole', 'plates', 'any'];
const SIZES = ['small', 'medium', 'large'];
const KINDS = ['handsOn', 'oven', 'grill', 'microwave', 'hob', 'rest'];

export const opt = (value, label, selected) => `<option value="${esc(value)}"${String(value) === String(selected ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
// Every editable field says what it edits: data-edit (kind), data-id, data-field, and data-step for a reminder.
const at = (kind, id, field, stepId) => `data-edit="${kind}" data-id="${esc(id)}" data-field="${field}"${stepId ? ` data-step="${esc(stepId)}"` : ''}`;
export const input = (label, attrs, value, more = '') => `<label class="f${more.includes('grow') ? ' grow' : ''}">${esc(label)}<input ${attrs} value="${esc(value ?? '')}"${more.replace('grow', '')}></label>`;
export const number = (label, attrs, value, more = '', step = 5) => input(label, `type="number" inputmode="numeric" min="0" step="${step}" ${attrs}`, value, more);
export const select = (label, attrs, options) => `<label class="f">${esc(label)}<select ${attrs}>${options}</select></label>`;
const del = (kind, id, label, stepId) => removal(`data-act="del" data-kind="${kind}" data-id="${esc(id)}"${stepId ? ` data-step="${esc(stepId)}"` : ''}`, label);

// Issues about any of these units, or any of their steps.
const issuesOf = (P, unitIds) => P.issues.filter((i) => i.ids.some((x) => unitIds.some((u) => x === u || x.startsWith(u + '/'))));

function verdictHTML(P, proposal) {
  const ovens = P.blocks.filter((b) => usesKit(b.step));
  const chosen = ovens.filter((b) => b.step.ovenId === 'auto' || b.step.kitId === 'auto').length;
  const pinned = ovens.filter((b) => b.step.ovenId !== 'auto' || b.step.kitId !== 'auto').length;
  const sorted = [...P.issues].sort((a, b) => (a.lvl === 'bad' ? 0 : 1) - (b.lvl === 'bad' ? 0 : 1));
  const list = sorted.length ? sorted.map((i) => `<li>${issueHTML(i)}</li>`).join('') : `<li>${badge('fine')}<span>${esc(t('planner.ok'))}</span></li>`;
  return `<div class="planner"><p><b class="who-bot">${BOT}${esc(t('planner.title'))}</b> ${esc(t('planner.chose', { n: chosen }))}${pinned ? ' ' + esc(t('planner.pins', { n: pinned })) : ''}</p>
    ${pinned ? `<button class="btn secondary" type="button" data-act="autoall">${esc(t('planner.autoall'))}</button>` : ''}</div>
    ${fixHTML(P, proposal)}<ul class="issuelist">${list}</ul>`;
}

function planBarHTML(doc, plan) {
  const many = doc.plans.length > 1;
  return `<div class="mealbar">
    ${many ? `<label class="f wide">${esc(t('meal.which'))}<select data-plan-pick>${doc.plans.map((p) => opt(p.id, p.name, plan.id)).join('')}</select></label>` : ''}
    ${input(t('meal.name'), at('plan', plan.id, 'name') + ' class="name"', plan.name)}
    ${input(t('meal.date'), `type="date" ${at('plan', plan.id, 'date')}`, plan.date)}
    ${input(t('meal.cooks'), `type="number" inputmode="numeric" min="1" step="1" ${at('plan', plan.id, 'cooks')}`, plan.cooks || 1)}
    ${select(t('meal.kitchen'), at('plan', plan.id, 'kitchenId'), doc.kitchens.map((k) => opt(k.id, k.name, plan.kitchenId)).join(''))}
    <div class="planacts"><button class="btn add" type="button" data-act="newplan">${esc(t('plan.new'))}</button>
      <button class="btn secondary" type="button" data-act="copyplan">${esc(t('plan.copy'))}</button>
      <button class="btn add" type="button" data-act="data">${esc(t('plan.import'))}</button>
      ${many ? del('plan', plan.id, t('plan.remove')) : ''}</div></div>`;
}

function coursesHTML(plan) {
  return `<h3>${esc(t('food.courses'))}</h3><div class="courses">${plan.courses.map((c) => `<div class="course">
    ${input(t('course.name'), at('course', c.id, 'name'), c.name)}
    ${input(t('course.at'), `type="time" step="60" ${at('course', c.id, 'servedAt')}`, c.servedAt)}
    ${plan.courses.length > 1 ? del('course', c.id, t('course.remove')) : ''}</div>`).join('')}
    <button class="btn add" type="button" data-act="addcourse">${esc(t('course.add'))}</button></div>`;
}

// The fields of a step that's in an oven. To roast: all of them. To grill: no temperature and no crisping. To
// microwave: only which oven. The ovens offered are the ones that can do it, and the one it's pinned to now.
function ovenFields(P, s) {
  const p = P.place.get(s.id), a = (f) => at('step', s.id, f), mode = modeOf(s), roast = mode === 'roast';
  const kit = P.kit.filter((k) => k.kind !== 'pan');
  const pinned = (o) => (mode === 'microwave' && wattsText(o) ? t('step.pinnedWatts', { name: o.name, watts: wattsText(o) }) : t('step.pinned', { name: o.name }));
  const ovens = P.kitchen.ovens.filter((o) => roast || can(o, mode) || o.id === s.ovenId);
  const placed = !p ? '' : usesKit(s) ? `${esc(whereText(p))}, ${esc(p.kit.name.toLowerCase())}` : esc([p.oven.name, wattsText(p.oven)].filter(Boolean).join(', '));
  return select(t('step.ovenWhich'), a('ovenId'), opt('auto', t('step.placido'), s.ovenId) + ovens.map((o) => opt(o.id, pinned(o), s.ovenId)).join(''))
    + (roast ? number(t('step.temp'), a('tempC'), s.tempC) : '')
    + (!usesKit(s) ? '' : select(t('step.kit'), a('kitId'), opt('auto', t('step.placido'), s.kitId) + kit.map((k) => opt(k.id, t('step.pinned', { name: k.name }), s.kitId)).join(''))
      + (s.kitId === 'auto'
        ? select(t('step.needs'), a('needs'), NEEDS.map((n) => opt(n, t('needs.' + n), s.needs)).join(''))
          + select(t('step.size'), a('minSize'), SIZES.map((n) => opt(n, t('size.' + n), s.minSize)).join(''))
        : ''))
    + (roast ? `<label class="f chk"><input type="checkbox" ${a('wantsCrisping')}${s.wantsCrisping ? ' checked' : ''}>${esc(t('step.crisp'))}</label>` : '')
    + `<p class="placed">${p ? `<b>${esc(t('step.goesIn'))}</b> ${placed}` : `<b>${esc(t(mode === 'microwave' ? 'cook.microwaveNowhere' : 'step.nowhere'))}</b>`}</p>`;
}

function hobFields(P, s) {
  const a = (f) => at('step', s.id, f), pans = P.kit.filter((k) => k.kind === 'pan' || k.kind === 'casserole');
  return select(t('step.whichHob'), a('hobZoneId'), opt('', t('step.choose'), s.hobZoneId) + P.kitchen.hobZones.map((h) => opt(h.id, h.name + (h.note ? ` (${h.note})` : ''), s.hobZoneId)).join(''))
    + select(t('step.pan'), a('kitId'), opt('', t('step.none'), s.kitId) + pans.map((k) => opt(k.id, k.name, s.kitId)).join(''));
}

const remindersText = (s) => s.reminders.map((r) => t(r.everyMins ? 'reminder.every' : 'reminder.at', { label: r.label, n: r.everyMins || r.afterMins })).join('; ');

function stepSummary(P, s, n) {
  let where = '';
  if (s.kind === 'oven') {
    const p = P.place.get(s.id);
    where = `${s.tempC}°C · ${p ? `${whereText(p)} · ${p.kit.name.toLowerCase()}` : t('step.noFit')}`;
  }
  if (s.kind === 'grill') { const p = P.place.get(s.id); where = p ? `${whereText(p)} · ${p.kit.name.toLowerCase()}` : t('step.noFit'); }
  if (s.kind === 'microwave') { const p = P.place.get(s.id); where = p ? [p.oven.name, wattsText(p.oven)].filter(Boolean).join(' · ') : t('cook.microwaveNowhere').toLowerCase(); }
  if (s.kind === 'hob') where = [P.hob(s.hobZoneId)?.name, P.kitById(s.kitId)?.name.toLowerCase()].filter(Boolean).join(' · ');
  const rem = remindersText(s);
  return `<button type="button" class="sline row-btn" data-act="editstep" data-id="${esc(s.id)}" aria-label="${esc(t('step.edit', { n }))}"><span class="sn">${n}</span><span class="sw k-${s.kind}" aria-hidden="true"><span class="dbar"></span></span>
    <span class="st"><b>${esc(s.label || t('kind.' + s.kind))}</b> <span class="sm">${esc(t('step.minsShort', { n: s.mins }))}</span>${toMin(s.earliestFrom) != null ? ` <span class="sm">${timed('step.fromShort', { at: toMin(s.earliestFrom) })}</span>` : ''}${where ? ` <span class="sd">· ${esc(where)}</span>` : ''}${rem ? `<span class="sr">↳ ${esc(rem)}</span>` : ''}</span><span class="chev" aria-hidden="true">›</span></button>`;
}

function stepEditor(P, s, n) {
  const a = (f) => at('step', s.id, f);
  const reminders = s.reminders.map((r) => `<div class="ch">
    ${input(t('reminder.label'), at('reminder', r.id, 'label', s.id) + ` placeholder="${esc(t('ph.check'))}"`, r.label, 'grow')}
    ${number(t('reminder.after'), at('reminder', r.id, 'afterMins', s.id), r.afterMins)}
    ${number(t('reminder.then'), at('reminder', r.id, 'everyMins', s.id) + ` placeholder="${esc(t('ph.once'))}"`, r.everyMins)}
    ${del('reminder', r.id, t('reminder.remove'), s.id)}</div>`).join('');
  return `<span class="shead">${esc(t('step.n', { n }))}</span>
    ${select(t('step.kind'), a('kind'), KINDS.map((k) => opt(k, t('kind.' + k), s.kind)).join(''))}
    ${input(t('step.what'), a('label') + ` placeholder="${esc(t(s.kind === 'oven' ? 'ph.roast' : modeOf(s) ? 'step.' + s.kind : 'ph.what'))}"`, s.label, 'grow')}
    ${number(t('step.mins'), a('mins'), s.mins)}
    ${input(t('step.from'), `type="time" step="60" ${a('earliestFrom')}`, s.earliestFrom)}
    ${modeOf(s) ? ovenFields(P, s) : s.kind === 'hob' ? hobFields(P, s) : ''}
    ${s.kind === 'handsOn' ? '' : `<div class="checks">${reminders}<div><button class="btn add" type="button" data-act="addreminder" data-id="${esc(s.id)}">${esc(t('step.addReminder', { n }))}</button></div></div>`}
    <div class="stepacts">${del('step', s.id, t('step.remove', { n }))}<button class="btn primary" type="button" data-act="editstep" data-id="${esc(s.id)}">${esc(t('step.done'))}</button></div>`;
}

const stepsHTML = (P, steps, openStep) => `<ol class="steps">${steps.map((s, i) => s.id === openStep
  ? `<li class="open">${stepEditor(P, s, i + 1)}</li>` : `<li>${stepSummary(P, s, i + 1)}</li>`).join('')}</ol>`;

function partHTML(P, item, part, i, openStep) {
  const single = item.parts.length === 1 && !item.finish, n = item.parts.length;
  const u = P.units.find((x) => x.id === part.id), name = part.name || item.name;
  const when = u ? timed('part.when', { start: u.start, ready: u.ready }) + (u.needed !== u.served ? timed('part.needed', { at: u.needed }) : '') : '';
  const head = single ? `<span class="tag">${esc(t('part.single'))}</span>`
    : `<span class="pnum" aria-hidden="true">${i + 1}</span><b>${esc(t('part.for', { name }))}</b><span class="vh">${esc(t('part.of', { i: i + 1, n }))}</span>`;
  const a = (f) => at('part', part.id, f);
  return `<section class="part${single ? ' single' : ''}">
    <div class="chead">${head}<span class="w">${when}</span></div>
    ${single ? '' : `<div class="row">${input(t('part.name'), a('name') + ` class="name" placeholder="${esc(t('ph.part'))}"`, part.name, 'grow')}</div>`}
    <p class="holdline">${esc(t('part.ready1'))} <input type="number" step="5" min="0" inputmode="numeric" ${a('readyEarlyMins')} value="${esc(part.readyEarlyMins)}" aria-label="${esc(t('part.readyLabel'))}"> ${esc(t('part.ready2'))} <input type="number" step="5" min="0" inputmode="numeric" ${a('holdMins')} value="${esc(part.holdMins)}" aria-label="${esc(t('part.holdLabel'))}"> ${esc(t('part.ready3'))}</p>
    <div class="g3">${number(t('part.height'), a('heightCm') + ` placeholder="${esc(t('ph.low'))}"`, part.heightCm, '', 1)}
      ${input(t('part.where'), a('whereToFind'), part.whereToFind)}
      ${input(t('part.ahead'), a('madeAheadAs') + ` placeholder="${esc(t('ph.ahead'))}"`, part.madeAheadAs)}</div>
    ${stepsHTML(P, part.steps, openStep)}
    <div class="partfoot"><button class="btn add" type="button" data-act="addstep" data-owner="${esc(part.id)}">${esc(t('part.addStep', { name: single ? name : t('part.the', { name }) }))}</button>
      ${n > 1 ? del('part', part.id, t('part.remove')) : ''}</div></section>`;
}

function finishHTML(P, item, openStep) {
  const u = P.units.find((x) => x.id === item.id + '~fin'), a = (f) => at('finish', item.id, f);
  return `<section class="part fin"><div class="chead"><span class="tag">${esc(t('fin.tag'))}</span><b>${esc(t('fin.title'))}</b><span class="w">${u ? `${timeHTML(u.start)} → ${timeHTML(u.ready)}` : ''}</span></div>
    <p class="holdline">${esc(t('part.ready1'))} <input type="number" step="5" min="0" inputmode="numeric" ${a('readyEarlyMins')} value="${esc(item.finish.readyEarlyMins)}" aria-label="${esc(t('part.readyLabel'))}"> ${esc(t('fin.ready2'))} <input type="number" step="5" min="0" inputmode="numeric" ${a('holdMins')} value="${esc(item.finish.holdMins)}" aria-label="${esc(t('part.holdLabel'))}"> ${esc(t('part.ready3'))}</p>
    ${stepsHTML(P, item.finish.steps, openStep)}
    <div class="partfoot"><button class="btn add" type="button" data-act="addstep" data-owner="${esc(item.id)}~fin">${esc(t('fin.addMore'))}</button></div></section>`;
}

function itemHTML(P, plan, item, open, openStep) {
  const units = P.units.filter((u) => u.item === item);
  const issues = issuesOf(P, units.map((u) => u.id));
  const broken = issues.some((i) => i.lvl === 'bad');
  const course = plan.courses.find((c) => c.id === item.courseId) || plan.courses[0];
  const start = Math.min(...units.map((u) => u.start)), n = item.parts.length;
  const meta = [esc(course?.name), units.length ? `${timeHTML(start)} → ${timeHTML(units[0].served)}` : '', n > 1 ? esc(t('item.parts', { n })) : ''].filter(Boolean).join(' · ');
  const ico = broken ? badge('broken', { label: t('day.clash') }) : issues.length ? badge('ask', { label: t('day.worth') }) : '';
  const a = (f) => at('item', item.id, f);
  const body = !open ? '' : `<div class="dbody">
    <div class="row">${input(t('item.name'), a('name') + ' class="name"', item.name, 'grow')}
      ${select(t('item.course'), a('courseId'), plan.courses.map((c) => opt(c.id, c.name, item.courseId)).join(''))}</div>
    <div class="g3">${input(t('item.serve'), a('serveIn'), item.serveIn)}
      ${input(t('item.recipe'), `type="url" ${a('recipeUrl')} placeholder="${esc(t('ph.url'))}"`, item.recipeUrl)}
      ${input(t('item.notes'), a('notes'), item.notes)}</div>
    ${issues.length ? `<ul class="issuelist">${issues.map((i) => `<li>${issueHTML(i)}</li>`).join('')}</ul>` : ''}
    ${item.parts.map((p, i) => partHTML(P, item, p, i, openStep)).join('')}
    ${item.finish ? finishHTML(P, item, openStep) : ''}
    <div class="itemacts"><span><button class="btn add" type="button" data-act="addpart" data-id="${esc(item.id)}">${esc(t('item.addPart', { item: item.name }))}</button>
      ${item.finish ? '' : `<button class="btn add" type="button" data-act="addstep" data-owner="${esc(item.id)}~fin">${esc(t('item.addFinish'))}</button>`}</span>
      ${del('item', item.id, t('item.remove', { item: item.name }))}</div></div>`;
  return `<article class="dish${broken ? ' is-broken' : ''}${open ? ' open' : ''}">
    <button type="button" class="dhead row-btn" data-act="toggle" data-id="${esc(item.id)}" aria-expanded="${open}"><span class="dn">${ico}${esc(item.name)}&nbsp;<span class="chev" aria-hidden="true">›</span></span>
      <span class="meta">${meta}</span></button>${body}</article>`;
}

function jobsHTML(plan) {
  return `<h3 class="jobs-title">${esc(t('jobs.title'))}</h3><div class="tasks">${plan.jobs.map((j) => {
    const a = (f) => at('job', j.id, f);
    return `<div class="task">${input(t('job.name'), a('name'), j.name, 'grow')}
      ${input(t('job.by'), `type="time" step="60" ${a('doneBy')}`, j.doneBy)}
      ${number(t('job.mins'), a('mins'), j.mins)}
      ${input(t('job.note'), a('note'), j.note, 'grow')}
      ${del('job', j.id, t('job.remove'))}</div>`;
  }).join('')}</div><button class="btn add" type="button" data-act="addjob">${esc(t('job.add'))}</button>`;
}

// ui: { openItems, openStep }; proposal: Placido's fix, if one is showing.
export function foodHTML(doc, plan, P, ui, proposal) {
  const open = ui.openItems || {};
  return verdictHTML(P, proposal) + planBarHTML(doc, plan) + coursesHTML(plan)
    + `<h3>${esc(t('food.menu'))}</h3>
    <div class="allbar"><button type="button" class="quiet" data-act="openall" data-v="1">${esc(t('food.openAll'))}</button><button type="button" class="quiet" data-act="openall" data-v="">${esc(t('food.closeAll'))}</button></div>
    <div class="comps">${plan.items.map((item) => itemHTML(P, plan, item, !!open[item.id], ui.openStep)).join('')}</div>
    <p><button class="btn add" type="button" data-act="additem">${esc(t('food.add'))}</button></p>`
    + jobsHTML(plan);
}

// What a removal names, and its knock-on effect, for the Remove / Keep it box.
export function removalText(doc, plan, kind, id, stepId) {
  const unitName = (item, partOrNull) => partOrNull ? (partOrNull.name || item.name) : t('remove.finishing', { item: item.name });
  switch (kind) {
    case 'step': {
      const { item, list, step, index } = findStep(plan, id);
      if (!step) return null;
      const part = item.parts.find((p) => p.steps === list) || null;
      return { what: t(step.label ? 'remove.stepNamed' : 'remove.step', { n: index + 1, label: step.label, unit: unitName(item, part) }) };
    }
    case 'reminder': {
      const { item, list, step } = findStep(plan, stepId);
      const r = step?.reminders.find((x) => x.id === id);
      if (!r) return null;
      return { what: t('remove.reminder', { label: r.label, unit: unitName(item, item.parts.find((p) => p.steps === list) || null) }) };
    }
    case 'part': {
      const { item, part } = findPart(plan, id);
      return part ? { what: t('remove.part', { part: part.name || item.name, item: item.name }), note: t('remove.partNote') } : null;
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
