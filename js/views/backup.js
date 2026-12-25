// Back up and restore: a page of three blocks. Keep a copy, Bring a copy back, Start over.
import { t } from '../strings.js';
import { badge, esc, mono, removal } from './plan.js';
import { BOT, versionText } from './sheet.js';

const listed = (names) => names.join(', ');

// "Friday 18 December", from "2026-12-18".
const dayText = (iso) => {
  const [y, m, d] = iso.split('-').map(Number), day = new Date(y, m - 1, d);
  return `${day.toLocaleDateString('en-GB', { weekday: 'long' })} ${day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
};

// What has changed since the last copy, as one sentence. changed: changedSince()'s { plans, kitchen }. The plans'
// sentence stands alone: the kitchen isn't added to it.
export function sinceText({ plans, kitchen }) {
  if (plans.length === 1) return t('backup.changedOne', { name: plans[0] });
  if (plans.length <= 3 && plans.length) return t('backup.changedSome', { names: t('backup.and', { most: listed(plans.slice(0, -1)), last: plans.at(-1) }) });
  if (plans.length) return t('backup.changedMany', { n: plans.length });
  return t(kitchen ? 'backup.changedKitchen' : 'backup.changedNothing');
}

// When the last copy was made, and what has changed since. stamp: "2026-12-18T16:40", local time, or nothing.
// changed: null where nothing was kept to compare with: the date is then all there is to say.
export function lastCopyText(stamp, changed = null) {
  if (!stamp) return t('backup.noCopy');
  const [day, at] = stamp.split('T');
  return t('backup.last', { at, day: dayText(day) }) + (changed ? ' ' + sinceText(changed) : '');
}

// What a load did: the plans added, each with a way to it, then what was already here and what came with them.
export function addedHTML({ added, already, kitchens, kit }) {
  const rest = [already.length && t('data.already', { names: listed(already) }), kitchens.length && t('data.kitchensAdded', { names: listed(kitchens) }),
    kit.length && t('data.kitAdded', { names: listed(kit) })].filter(Boolean);
  return (added.length ? `<p>${esc(t('data.added', { n: added.length }))}</p><ul class="added">${added.map((p) => `<li>${esc(p.name)}
      <button class="btn secondary" type="button" data-act="switchto" data-id="${esc(p.id)}" aria-label="${esc(t('data.switchLabel', { name: p.name }))}">${esc(t('data.switch'))}</button></li>`).join('')}</ul>` : '')
    + rest.map((x) => `<p>${esc(x)}</p>`).join('');
}

// What went wrong with a load: the broken badge, then the words.
export const refusedHTML = (msg) => `<p class="why">${badge('broken')}<span>${esc(msg)}</span></p>`;

// Saved data that can't be read: Placido says so, above the blocks. Told by its badge and its words.
const unreadHTML = () => `<div class="says unreadable" role="alert">${BOT}<div class="bubble">${badge('broken', { big: true })}
    <div><p class="head"><b>${esc(t('backup.unread'))}</b></p><p class="d">${esc(t('backup.unreadNote'))}</p></div>
    <div class="fixacts"><button class="btn secondary" type="button" data-act="downloadoriginal">${esc(t('backup.downloadUnread'))}</button>${removal('data-act="forget"', t('backup.forget'))}</div></div></div>`;

const FILES = 'accept=".json,.txt,application/json"';

// plans, kitchens: how many are here. last, changed: see lastCopyText(). unread: saved data that can't be read is
// kept here. pasting: the text box is open, with `text` in it. said: what the last load did or why it was refused,
// as HTML. The two file choosers are real file inputs inside their labels, so a tap opens them with no script.
export function backupHTML({ plans, kitchens, last = null, changed = null, unread = false, pasting = false, text = '', said = '' }) {
  const lead = t('backup.keepLead', { plans: t('backup.plans', { n: plans }), kitchens: t('backup.kitchens', { n: kitchens }) });
  const example = `<button class="quiet" type="button" data-act="example">${esc(t('backup.example'))}</button>`;
  return `${unread ? unreadHTML() : ''}
  <div class="blocks">
    <section class="block" aria-labelledby="keepTitle"><h3 id="keepTitle">${esc(t('backup.keep'))}</h3>
      <p>${esc(lead)}</p>
      <p class="last" id="lastCopy" role="status">${mono(lastCopyText(last, changed))}</p>
      <div class="acts"><button class="btn primary" type="button" data-act="download">${esc(t('backup.download'))}</button></div></section>
    <section class="block" aria-labelledby="bringTitle"><h3 id="bringTitle">${esc(t('backup.bring'))}</h3>
      <p>${esc(t('backup.bringLead'))}</p>
      <div class="acts"><label class="btn secondary filebtn">${esc(t('backup.choose'))}<input type="file" class="vh" id="importFile" ${FILES}></label>
        <button class="quiet" type="button" data-act="paste" aria-expanded="${pasting}" aria-controls="pasteBox">${esc(t('backup.paste'))}</button></div>
      <div class="more"><div id="pasteBox" class="pastebox"${pasting ? '' : ' hidden'}>${pasting ? `<textarea id="importBox" aria-label="${esc(t('data.paste'))}">${esc(text)}</textarea>
        <button class="btn secondary" type="button" data-act="import">${esc(t('backup.bringIn'))}</button>` : ''}</div>
      <div id="loadStatus" class="status" role="status">${said}</div>
      <p class="nofile">${esc(t('backup.noFile', { link: '\u0001' })).replace('\u0001', example)}</p></div></section>
    <section class="block" aria-labelledby="overTitle"><h3 id="overTitle">${esc(t('backup.over'))}</h3>
      <p>${esc(t('backup.overLead'))}</p>
      <div class="acts col"><label class="quiet filebtn">${esc(t('backup.swap'))}<input type="file" class="vh" id="swapFile" ${FILES}></label>
        <button class="quiet" type="button" data-act="reset">${esc(t('backup.empty'))}</button></div></section>
  </div>
  <p class="aside"><b>${esc(t('backup.laptop'))}</b> ${esc(t('backup.laptopHow'))}</p>
  <p class="version">${esc(versionText())}</p>`;
}
