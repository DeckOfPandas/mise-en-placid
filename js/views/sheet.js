// The sheets that rise from the bottom: a step's details, and what's asked before a load or a removal.
import { VERSION } from '../version.js';
import { t, within } from '../strings.js';
import { tempText, wattsText, whereText } from '../model/events.js';
import { kitIsLeft, usesKit } from '../model/planner.js';
import { problems } from '../model/fix.js';
import { whenOf } from '../model/progress.js';
import { badge, esc, finishCompare, finishStepper, issueHTML, keyHTML, mono, saidHTML, sheetRowHTML, sheetSaid, stepName, stopsHTML, stopsOf, timeHTML, timed } from './plan.js';

const BOT = '<svg class="bot" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="2.6" r="1.2" fill="currentColor" stroke="none"/><path d="M12 3.8V6"/><rect class="face" x="4" y="6" width="16" height="13" rx="4.5"/><g class="features"><path d="M8 12.2q1.5-1.6 3 0M13 12.2q1.5-1.6 3 0"/><path d="M9.6 15.2q2.4 1.6 4.8 0"/></g><path d="M2 11v4M22 11v4"/></svg>';
export { BOT };

function stepLine(P, s) {
  const mins = s.mins;
  if (s.kind === 'oven') {
    const p = P.place.get(s.id);
    if (!p) return t('sheet.lineOvenNowhere', { step: s.label || t('sheet.oven'), mins });
    return t('sheet.lineOven', { step: s.label ? s.label + ': ' : '', where: whereText(p), temp: tempText(p.oven, +s.tempC || 0), mins, kit: p.kit.name });
  }
  if (s.kind === 'grill' || s.kind === 'microwave') {
    const p = P.place.get(s.id), step = s.label || t('step.' + s.kind);
    if (!p) return t('sheet.lineOvenNowhere', { step, mins });
    return s.kind === 'grill' ? t('sheet.lineGrill', { step, where: whereText(p), mins, kit: p.kit.name })
      : t('sheet.lineMicrowave', { step, where: [p.oven.name, wattsText(p.oven)].filter(Boolean).join(', '), mins });
  }
  if (s.kind === 'hob') {
    const { zone: h, kit: k } = P.onHob(s);
    return t('sheet.lineHob', { step: s.label || t('step.hob'), hob: h ? h.name : t('moment.noHob'), kit: k ? ', ' + within(k.name) : '', mins });
  }
  return t('sheet.lineOther', { step: s.label || t('step.' + s.kind), mins });
}

const choice = (value, auto) => `${esc(value)} <span class="lead">· ${esc(t(auto ? 'sheet.placido' : 'sheet.pinned'))}</span>`;

// The four buttons under "Plan to have this ready:", which is their name as a group: each moves the plan's time.
const NUDGES = [[-15, 'sheet.e15'], [-5, 'sheet.e5'], [5, 'sheet.l5'], [15, 'sheet.l15']];

// cook: in cook mode, where nothing leaves the page and only the stops change anything.
// row: its row from planRows(). Plan's sheet starts with it; cook mode's has a heading. Either way the stops come
// next, with their words, and then what someone has said of it.
export function stepSheetHTML(P, key, { cook = false, row = null } = {}) {
  const b = P.blocks.find((x) => x.key === key);
  if (!b) return null;
  const u = b.unit, s = b.step, p = P.place.get(s.id);
  const issues = P.issues.filter((i) => i.ids.includes(key) || i.ids.includes(u.id));
  const facts = [];
  if (s.kind === 'oven') {
    facts.push([t('sheet.oven'), p ? choice(whereText(p), s.ovenId === 'auto') : esc(t('where.undecided'))]);
    facts.push([t('sheet.temp'), esc(p ? tempText(p.oven, +s.tempC || 0) : t('day.tempShort', { t: +s.tempC || 0 }))]);
    facts.push([t('sheet.kit'), p ? choice(p.kit.name, kitIsLeft(s)) : '']);
  }
  if (s.kind === 'grill') {
    facts.push([t('sheet.grill'), p ? choice(whereText(p), s.ovenId === 'auto') : esc(t('where.undecided'))]);
    facts.push([t('sheet.kit'), p ? choice(p.kit.name, kitIsLeft(s)) : '']);
  }
  if (s.kind === 'microwave') {
    facts.push([t('sheet.microwave'), p ? choice(p.oven.name, s.ovenId === 'auto') : esc(t('where.undecided'))]);
    if (p && wattsText(p.oven)) facts.push([t('sheet.power'), esc(wattsText(p.oven))]);
  }
  if (s.kind === 'hob') {
    const { zone: h, kit: k } = P.onHob(s);
    facts.push([t('sheet.hob'), esc(h ? h.name + (h.note ? ` (${h.note})` : '') : t('moment.noHob'))]);
    facts.push([t('sheet.pan'), esc(k ? k.name : t('sheet.panNone'))]);
  }
  const item = u.item, part = u.part;
  if (part?.madeAheadAs) facts.push([t('sheet.ahead'), esc(part.madeAheadAs)]);
  if (part?.whereToFind) facts.push([t('sheet.find'), esc(part.whereToFind)]);
  if (item.serveIn) facts.push([t('sheet.serve'), esc(item.serveIn)]);
  if (item.notes) facts.push([t('sheet.note'), esc(item.notes)]);
  if (/^https?:/.test(item.recipeUrl || '')) facts.push([t('sheet.recipe'), !cook ? `<a class="quiet" href="${esc(item.recipeUrl)}">${esc(item.recipeUrl)}</a>` : esc(item.recipeUrl)]);
  const reminders = P.reminders.filter((r) => r.block === b);
  const close = `<button class="btn secondary close" type="button" data-act="close">${esc(t('sheet.close'))}</button>`;
  const head = row && !cook ? `<div class="shead">${sheetRowHTML({ ...row, sub: t('sheet.rowDetail', { what: row.sub, from: b.start, to: b.end }) }, P.now, true)}${close}</div>`
    : `${close}<h3 id="modalTitle">${esc(cook ? stepName(b) : u.full)}</h3>
    <p class="what">${esc(stepLine(P, s))}<br>${timeHTML(b.start)}–${timeHTML(b.end)}</p>
    ${row ? stopsHTML({ ...row, id: row.tick }, row.name, P.now, { words: true }) + sheetSaid(row) : ''}`;
  return `${head}
    ${facts.length ? `<dl class="det">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
    ${!cook && p && (s.ovenId === 'auto' || (usesKit(s) && s.kitId === 'auto')) ? `<button type="button" class="btn secondary" data-act="pin" data-s="${esc(s.id)}">${esc(t('sheet.pin'))}</button>` : ''}
    <p class="ready"><b>${timed('sheet.ready', { at: u.ready })}</b> ${esc(u.readyEarlyMins ? t('sheet.early', { e: u.readyEarlyMins, h: u.holdMins }) : t('sheet.jit'))}</p>
    ${cook ? '' : `<p class="nudgelabel" id="nudgeLabel">${esc(t('sheet.planReady'))}</p><div class="nudge" role="group" aria-labelledby="nudgeLabel">${NUDGES.map(([d, k]) => `<button type="button" class="btn secondary" data-act="nudge" data-u="${esc(u.id)}" data-d="${-d}"${u.readyEarlyMins - d < 0 ? ' disabled' : ''}>${esc(t(k))}</button>`).join('')}</div>`}
    ${reminders.length ? `<p class="remind"><b>${esc(t('sheet.checks'))}</b> ${reminders.map((r) => timed('sheet.checkAt', { label: r.reminder.label, at: r.at })).join(', ')}</p>` : ''}
    <ul class="issuelist">${issues.length ? issues.map((i) => `<li>${issueHTML(i)}</li>`).join('') : `<li>${badge('fine')}<span>${esc(t('sheet.ok'))}</span></li>`}</ul>`;
}

// Trouble with saving: in the page rather than a sheet, for as long as it lasts. unread: saved data that can't be
// read is kept, and Save has it: that page says so itself, so it isn't told twice there.
export function noticeHTML({ unread, paused, cantSave }) {
  const box = (words, ...acts) => `<div class="trouble" role="alert">${badge('broken', { big: true })}<p>${words}</p>
    ${acts.length ? `<div class="fixacts">${acts.map(([act, label]) => `<button class="btn secondary" type="button" data-act="${act}">${esc(t(label))}</button>`).join('')}</div>` : ''}</div>`;
  const backup = `<a class="quiet" href="#backup">${esc(t('nav.backup'))}</a>`;
  return (cantSave ? box(esc(t('notice.cantSave')), ['download', 'notice.downloadCopy']) : '')
    + (paused ? box(esc(t('notice.paused')), ['download', 'notice.downloadCopy']) : '')
    + (unread ? box(esc(t('notice.unread', { link: '\u0001' })).replace('\u0001', backup)) : '');
}

const longDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

// Which version this is: the same words wherever it's shown.
export const versionText = (v = VERSION) => (v ? t('version.published', { commit: v.commit, date: longDate(v.date) }) : t('version.none'));

// Along the foot of the page, so that nothing under a finger moves when it comes and goes. said: the words.
export const undoHTML = (said) => (said
  ? `${badge('fine')}<b>${esc(said)}</b> <button class="btn secondary" type="button" data-act="undo">${esc(t('undo.button'))}</button>` : '');

// The "when" line, in the Undo line's place after a tap on Going or Finished: the job, when it started or finished,
// and earlier times to say instead. when: { state, at, planned } from whenOf(). The plan's own time is offered only
// where it's earlier than the one given.
export function whenHTML(name, when) {
  const act = (attrs, label) => `<button class="btn secondary" type="button" ${attrs}>${label}</button>`;
  return `${badge('fine')}<span class="whensays"><b>${esc(name)}</b><span>${timed('when.' + when.state, { at: when.at })}</span></span><span class="whenacts">`
    + (when.planned != null && when.planned < when.at ? act(`data-act="whenat" data-at="${when.planned}"`, `<span>${timed('when.planned', { at: when.planned })}</span>`) : '')
    + act('data-act="whenback" data-d="5"', esc(t('when.e5'))) + act('data-act="whenback" data-d="15"', esc(t('when.e15')))
    + act('data-act="undo"', esc(t('undo.button'))) + '</span>';
}

// The finish-time line, in the same place after a tap on a ready time: the food, the two buttons with the time
// between them, how that compares with the plan, and Close. f: from finishOf().
export const finishHTML = (id, food, f) => `<span class="whensays"><b>${esc(t('finish.footLabel', { food }))}</b></span><span class="whenacts finacts">`
  + `${finishStepper(id, f, food)}<span class="fincmp">${esc(finishCompare(f, true))}</span><button class="btn secondary finclose" type="button" data-act="finishclose">${esc(t('finish.close'))}</button></span>`;

// The broken box: the first problem and the button. Or, in its place, Placido and his one proposal.
export function fixHTML(P, proposal) {
  const bad = problems(P);
  if (!bad.length) return '';
  if (proposal) {
    const [head, ...rest] = proposal.text.split(/(?<=\.) /);
    const acts = proposal.kind === 'none'
      ? `<button class="btn secondary" type="button" data-act="fixno">${esc(t('fix.ok'))}</button>`
      : `<button class="btn secondary" type="button" data-act="fixno">${esc(t('fix.no'))}</button><button class="btn primary" type="button" data-act="fixdo">${esc(t('fix.do'))}</button>`;
    return `<div class="says" role="status">${BOT}<div class="bubble"><p><b>${mono(head)}</b> ${mono(rest.join(' '))}</p><div class="fixacts">${acts}</div></div></div>`;
  }
  return `<div class="fixbox">${badge('broken', { big: true })}<p><b>${mono(bad[0].msg)}</b>${bad.length > 1 ? ` <span class="more">${esc(t('fix.more', { n: bad.length - 1 }))}</span>` : ''}</p>
    <button class="btn primary fixbtn" type="button" data-act="fixme">${esc(t('fix.button'))}</button></div>`;
}

// Asked before going back to real time drops the rehearsal's ticks.
export function realTimeHTML(ticks) {
  return `<h3 id="modalTitle">${esc(t('realTime.title'))}</h3>
    <p>${esc(t('realTime.note', { n: ticks }))}</p>
    <div class="row"><button class="btn primary" type="button" data-act="close">${esc(t('realTime.no'))}</button>
      <button class="btn secondary" type="button" data-act="realyes">${esc(t('clock.useReal'))}</button></div>`;
}

// Two questions: asked before a file takes the place of the plans in this browser, and before they're emptied out.
// plans: how many are here. names: the plans in the file that would take their place, where it's a file.
export function replaceHTML(plans, names = null) {
  return `<h3 id="modalTitle">${esc(t(names ? 'replace.swapTitle' : 'replace.emptyTitle'))}</h3>
    ${names ? `<p>${esc(t('replace.file', { n: names.length, names: names.join(', ') }))}</p>` : ''}
    <p>${esc(t('replace.note', { n: plans }))}</p>
    <div class="row"><button class="btn primary" type="button" data-act="close">${esc(t('replace.no'))}</button>
      <button class="btn secondary" type="button" data-act="replace">${esc(t(names ? 'replace.swap' : 'replace.empty'))}</button></div>`;
}

// Asked before anything is removed. showSheet focuses Keep it.
export function removeHTML({ what, note }) {
  return `<h3 id="modalTitle">${esc(t('confirm.title', { what }))}</h3>
    ${note ? `<p>${esc(note)}</p>` : ''}
    <div class="row"><button class="btn primary" type="button" data-act="close">${esc(t('confirm.no'))}</button>
      <button class="btn secondary" type="button" data-act="delyes">${esc(t('confirm.yes'))}</button></div>`;
}

const closeHTML = () => `<button class="btn secondary close" type="button" data-act="close">${esc(t('sheet.close'))}</button>`;

// Cook mode's Key: its title, the theme and Close, which stay in view, then the marks and the version.
export const cookKeyHTML = (theme) => `<div class="keytop"><h3 id="modalTitle">${esc(t('key.button'))}</h3>
    <fieldset class="toggle theme"><legend class="vh">${esc(t('theme.legend'))}</legend>${['light', 'auto', 'dark'].map((x) => `<input type="radio" name="themeInKey" id="key-${x}" value="${x}"${x === theme ? ' checked' : ''}><label for="key-${x}">${esc(t(x === 'auto' ? 'theme.autoShort' : 'theme.' + x))}</label>`).join('')}</fieldset>${closeHTML()}</div>
    ${keyHTML({ head: false })}<p class="version">${esc(versionText())}</p>`;

// Everything that's broken, whole: cook mode's box has room for the first few lines of one.
export const clashesHTML = (P) => { const bad = problems(P); return `${closeHTML()}<h3 id="modalTitle">${esc(t('cook.clashes', { n: bad.length }))}</h3><ul class="issuelist">${bad.map((i) => `<li>${issueHTML(i)}</li>`).join('')}</ul>`; };

// The jobs cook mode's oven and wash-up line counts, each a row with its stops, like an oven lane's sheet. rows: from
// planRows(). ids: the jobs. A row's time is when the plan expects it, as in cook mode's list.
export function kitchenSheetHTML(P, rows, ids) {
  const mine = rows.filter((r) => ids.includes(r.tick));
  if (!mine.length) return null;
  return `<div class="shead"><h3 id="modalTitle">${esc(t('cook.kitchenTitle'))}</h3>${closeHTML()}</div>
    <div class="srows">${mine.map((r) => sheetRowHTML({ ...r, at: r.due, title: r.name, sub: (r.detail || '').replace(/\.$/, '') }, P.now)).join('')}</div>`;
}

// A row with no step behind it: heating, an oven's shelves, washing up, or a table job. r: from planRows(), or { job }
// for one to do at any time. Under its title, its stops with their words. A shelf row lists the setup's shelves.
export function rowSheetHTML(r, P) {
  const any = r.job, id = any ? r.job.id : r.tick, name = any ? r.job.name : r.name, detail = any ? r.job.note : r.detail, said = whenOf(P.plan, P, id);
  return `${closeHTML()}<h3 id="modalTitle">${esc(name)}</h3>
    <p class="what">${any ? esc(t('day.anytime').replace(':', '')) : timeHTML(r.start) + (r.end > r.start ? '–' + timeHTML(r.end) : '')}</p>
    ${stopsOf(P, id, name, { words: true })}${said ? `<p class="saidat">${saidHTML(id, said)}</p>` : ''}
    ${detail ? `<p>${esc(detail)}</p>` : ''}
    ${r.setup ? `<ul class="setupshelves">${r.setup.shelves.map((x) => `<li>${esc(t(x.crisps ? 'setup.shelfCrisps' : 'setup.shelf', { shelf: x.name, cm: +x.headroomCm || 0 }))}</li>`).join('')}</ul>` : ''}`;
}
