// The sheets that rise from the bottom: a step's details, and Save and load.
import { VERSION } from '../version.js';
import { t, within } from '../strings.js';
import { tempText, wattsText, whereText } from '../model/events.js';
import { kitIsLeft, usesKit } from '../model/planner.js';
import { problems } from '../model/fix.js';
import { badge, esc, issueHTML, keyHTML, mono, removal, sheetRowHTML, stepName, timeHTML, timed } from './plan.js';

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
    const h = P.hob(s.hobZoneId), k = P.kitById(s.kitId);
    return t('sheet.lineHob', { step: s.label || t('step.hob'), hob: h ? h.name : t('moment.noHob'), kit: k ? ', ' + within(k.name) : '', mins });
  }
  return t('sheet.lineOther', { step: s.label || t('step.' + s.kind), mins });
}

const choice = (value, auto) => `${esc(value)} <span class="lead">· ${esc(t(auto ? 'sheet.placido' : 'sheet.pinned'))}</span>`;

const NUDGES = [[-15, 'sheet.e15'], [-5, 'sheet.e5'], [5, 'sheet.l5'], [15, 'sheet.l15']];

// cook: in cook mode, where nothing leaves the page or changes the plan. There it's the step's details, and the
// question its tick asks while it's not confirmed.
// row: its row from planRows(), which Plan's sheet starts with, tick and all. Cook mode's has a heading instead.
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
    const h = P.hob(s.hobZoneId), k = P.kitById(s.kitId);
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
  const head = row ? `<div class="shead">${sheetRowHTML({ ...row, sub: t('sheet.rowDetail', { what: row.sub, from: b.start, to: b.end }) }, P.now, true)}${close}</div>`
    : `${close}<h3 id="modalTitle">${esc(cook ? stepName(b) : u.full)}</h3>
    <p class="what">${esc(stepLine(P, s))}<br>${timeHTML(b.start)}–${timeHTML(b.end)}</p>`;
  return `${head}
    ${facts.length ? `<dl class="det">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
    ${!cook && p && (s.ovenId === 'auto' || (usesKit(s) && s.kitId === 'auto')) ? `<button type="button" class="btn secondary" data-act="pin" data-s="${esc(s.id)}">${esc(t('sheet.pin'))}</button>` : ''}
    <p class="ready"><b>${timed('sheet.ready', { at: u.ready })}</b> ${esc(u.readyEarlyMins ? t('sheet.early', { e: u.readyEarlyMins, h: u.holdMins }) : t('sheet.jit'))}</p>
    ${cook ? '' : `<div class="nudge">${NUDGES.map(([d, k]) => `<button type="button" class="btn secondary" data-act="nudge" data-u="${esc(u.id)}" data-d="${-d}"${u.readyEarlyMins - d < 0 ? ' disabled' : ''}>${esc(t(k))}</button>`).join('')}</div>`}
    ${reminders.length ? `<p class="remind"><b>${esc(t('sheet.checks'))}</b> ${reminders.map((r) => timed('sheet.checkAt', { label: r.reminder.label, at: r.at })).join(', ')}</p>` : ''}
    <ul class="issuelist">${issues.length ? issues.map((i) => `<li>${issueHTML(i)}</li>`).join('') : `<li>${badge('fine')}<span>${esc(t('sheet.ok'))}</span></li>`}</ul>
    ${cook && b.implicit ? askedHTML(b, s.id, !b.dur) : ''}`;
}

// Trouble with saving: in the page rather than a sheet, for as long as it lasts.
export function noticeHTML({ unread, paused, cantSave }) {
  const box = (key, ...acts) => `<div class="trouble" role="alert">${badge('broken', { big: true })}<p>${esc(t(key))}</p>
    <div class="fixacts">${acts.map(([act, label]) => (act === 'forget' ? removal('data-act="forget"', t(label)) : `<button class="btn secondary" type="button" data-act="${act}">${esc(t(label))}</button>`)).join('')}</div></div>`;
  return (cantSave ? box('notice.cantSave', ['download', 'notice.downloadCopy']) : '')
    + (paused ? box('notice.paused', ['download', 'notice.downloadCopy']) : '')
    + (unread ? box('notice.unread', ['downloadoriginal', 'notice.downloadOriginals'], ['forget', 'notice.forget']) : '');
}

const longDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

// Which version this is: the same words wherever it's shown.
export const versionText = (v = VERSION) => (v ? t('version.published', { commit: v.commit, date: longDate(v.date) }) : t('version.none'));

// When the plans here were last downloaded: "2026-12-16T14:05", local time.
export function downloadedText(stamp) {
  if (!stamp) return t('data.neverDownloaded');
  const [day, at] = stamp.split('T');
  return t('data.lastDownloaded', { day: longDate(day), at });
}

export function saveLoadHTML(lastDownloaded) {
  return `<button class="btn secondary close" type="button" data-act="close">${esc(t('sheet.close'))}</button>
    <h3 id="modalTitle">${esc(t('data.title'))}</h3>
    <p>${esc(t('data.lead'))}</p>
    <div class="row mid"><button class="btn primary" type="button" data-act="download">${esc(t('data.download'))}</button> <span id="lastDownload" role="status">${mono(downloadedText(lastDownloaded))}</span></div>
    <h3>${esc(t('data.addTitle'))}</h3>
    <p>${esc(t('data.addLead'))}</p>
    <textarea id="importBox" aria-label="${esc(t('data.paste'))}"></textarea>
    <div class="row stack"><label class="f">${esc(t('data.file'))}<input type="file" id="importFile" accept=".json,.txt,application/json"></label>
      <button class="btn secondary" type="button" data-act="import">${esc(t('data.add'))}</button>
      <button class="btn add" type="button" data-act="example">${esc(t('data.example'))}</button></div>
    <div id="loadStatus" class="status" role="status"></div>
    <h3>${esc(t('data.replaceTitle'))}</h3>
    <p>${esc(t('data.replaceLead'))}</p>
    <div class="row"><button class="btn secondary" type="button" data-act="importreplace">${esc(t('data.replaceWith'))}</button>
      <button class="btn secondary" type="button" data-act="reset">${esc(t('data.reset'))}</button></div>
    <p class="version">${esc(versionText())}</p>`;
}

const listed = (names) => names.join(', ');
// What a load did, or would add: the names in a file before it's added.
export const inFileText = (doc) => t('data.inFile', { n: doc.plans.length, names: listed(doc.plans.map((p) => p.name)) });
export function addedHTML({ added, already, kitchens, kit }) {
  const rest = [already.length && t('data.already', { names: listed(already) }), kitchens.length && t('data.kitchensAdded', { names: listed(kitchens) }),
    kit.length && t('data.kitAdded', { names: listed(kit) })].filter(Boolean);
  return (added.length ? `<p>${esc(t('data.added', { n: added.length }))}</p><ul class="added">${added.map((p) => `<li>${esc(p.name)}
      <button class="btn secondary" type="button" data-act="switchto" data-id="${esc(p.id)}" aria-label="${esc(t('data.switchLabel', { name: p.name }))}">${esc(t('data.switch'))}</button></li>`).join('')}</ul>` : '')
    + rest.map((x) => `<p>${esc(x)}</p>`).join('');
}

// Asked when a dotted tick is tapped: what the plan has assumed is only ever confirmed by an answer. x: the step, job or
// moment. Each kind has its own answers.
export const answerHTML = (x, id, name, moment) => `<button class="btn secondary close" type="button" data-act="close">${esc(t('sheet.close'))}</button>
    <h3 id="modalTitle">${esc(name)}</h3>${askedHTML(x, id, moment)}`;

// What a dotted tick asks, and the answers.
function askedHTML(x, id, moment) {
  const act = (what, label, primary = false) => `<button class="btn ${primary ? 'primary' : 'secondary'}" type="button" data-act="${what}" data-id="${esc(id)}"`
    + `${label}</button>`;
  const yes = (key) => act('tick', ` data-yes="1">${esc(t(key))}`, true), no = (to, key) => act('untick', ` data-to="${to}">${esc(t(key))}`);
  const answers = moment ? [yes('ask.yesDone'), no('notStarted', 'tick.notDone')]
    : x.state === 'started' ? [yes('ask.yesStarted'), no('notStarted', 'tick.todo'), act('tick', ` data-finish="1">${esc(t('ask.finished'))}`)]
      : [yes('ask.yesDone'), no('started', 'tick.started'), no('notStarted', 'tick.todo')];
  return `<p class="why">${badge('ask')}<span>${esc(x.unfinished ? t('ask.unfinished', { from: x.start, at: x.end }) : t('ask.' + x.state, { at: x.due ?? x.at }))}</span></p>
    <div class="answers">${answers.join('')}</div>`;
}

// Asked when a done circle is tapped: ticks are easy to hit by mistake.
export function tickedHTML(id, name, moment = false) {
  return `<h3 id="modalTitle">${esc(name)}</h3><p>${esc(t('tick.done'))}</p>
    <div class="row"><button class="btn primary" type="button" data-act="close">${esc(t('tick.keep'))}</button>
      ${moment ? '' : `<button class="btn secondary" type="button" data-act="untick" data-id="${esc(id)}" data-to="started">${esc(t('tick.started'))}</button>`}
      <button class="btn secondary" type="button" data-act="untick" data-id="${esc(id)}" data-to="notStarted">${esc(t(moment ? 'tick.notDone' : 'tick.todo'))}</button></div>`;
}

// Along the foot of the page, so that nothing under a finger moves when it comes and goes. said: the words.
export const undoHTML = (said) => (said
  ? `${badge('fine')}<b>${esc(said)}</b> <button class="btn secondary" type="button" data-act="undo">${esc(t('undo.button'))}</button>` : '');

// The broken box: the first problem and the button. Or, in its place, Placido and his one proposal.
export function fixHTML(P, proposal) {
  const bad = problems(P);
  if (!bad.length) return '';
  if (proposal) {
    const [head, ...rest] = proposal.text.split(/(?<=\.) /);
    const acts = proposal.kind === 'none'
      ? `<button class="btn secondary" type="button" data-act="fixno">${esc(t('fix.ok'))}</button>`
      : `<button class="btn primary" type="button" data-act="fixdo">${esc(t('fix.do'))}</button><button class="btn secondary" type="button" data-act="fixno">${esc(t('fix.no'))}</button>`;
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

// Asked before a load or a fresh start replaces the plans in this browser.
export function replaceHTML(plans) {
  return `<h3 id="modalTitle">${esc(t('replace.title'))}</h3>
    <p>${esc(t('replace.note', { n: plans }))}</p>
    <div class="row"><button class="btn primary" type="button" data-act="close">${esc(t('replace.no'))}</button>
      <button class="btn secondary" type="button" data-act="replace">${esc(t('replace.yes'))}</button></div>`;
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

// A row with no step behind it: heating, an oven's shelves, washing up, or a table job. r: from planRows(), or { job }
// for one to do at any time. A shelf row lists the setup's shelves.
export function rowSheetHTML(r) {
  const any = r.job, name = any ? r.job.name : r.name, detail = any ? r.job.note : r.detail;
  return `${closeHTML()}<h3 id="modalTitle">${esc(name)}</h3>
    <p class="what">${any ? esc(t('day.anytime').replace(':', '')) : timeHTML(r.start) + (r.end > r.start ? '–' + timeHTML(r.end) : '')}</p>
    ${detail ? `<p>${esc(detail)}</p>` : ''}
    ${r.setup ? `<ul class="setupshelves">${r.setup.shelves.map((x) => `<li>${esc(t(x.crisps ? 'setup.shelfCrisps' : 'setup.shelf', { shelf: x.name, cm: +x.headroomCm || 0 }))}</li>`).join('')}</ul>` : ''}
    ${any ? `<div class="answers"><button class="btn primary" type="button" data-act="tick" data-finish="1" data-id="${esc(r.job.id)}">${esc(t('ask.finished'))}</button></div>` : ''}`;
}
