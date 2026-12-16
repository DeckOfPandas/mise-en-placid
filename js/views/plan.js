// The Plan page: Next strip, the day's rows on one time axis, and Kit used.
// Cook mode is this page with body.cook. Everything here returns HTML; app.js puts it in place.
import { t } from '../strings.js';
import { hm, toMin } from '../model/time.js';
import { moments, whereText, kitOfBlock } from '../model/events.js';
import { isMoment, MOMENT_MINS } from '../model/progress.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Every standalone time of day: mono, at the size of the text it sits with. colon: a class for the colon.
export const timeHTML = (mins, colon = '') => `<time class="time">${colon ? hm(mins).replace(':', `<span class="${colon}">:</span>`) : hm(mins)}</time>`;
// A phrase that isn't a sentence, such as "by 14:05": escaped, with its {…|time} drawn as a time.
export const timed = (key, vars) => esc(t(key, vars, (m) => `\u0001${hm(m)}\u0002`)).replace(/\u0001(.*?)\u0002/g, '<time class="time">$1</time>');

// The one look for removing anything, on every page. attrs: what it removes.
export const removal = (attrs, label) => `<button type="button" class="quiet" ${attrs}><span aria-hidden="true">✕</span> ${esc(label)}</button>`;

const stepWord = (s) => s.label || t('step.' + s.kind);
export const stepName = (b) => t('moment.step', { unit: b.unit.title, step: stepWord(b.step) });
const tempShort = (oven, tempC) => oven.kind === 'conventional' ? t('day.tempShortConventional', { c: tempC + 20, t: tempC }) : t('day.tempShort', { t: tempC });

function status(x, oven, latest, dur) {
  const verb = t(oven ? 'status.out' : 'status.doneVerb');
  if (x.unconfirmed) return x.unfinished ? t('status.started', { from: x.actualStart, verb, at: x.end }) : '';
  if (x.late) return t('status.late', { at: latest });
  if (x.overdue) return t('status.overdue', { from: x.actualStart, verb, at: x.actualStart + dur });
  if (x.state === 'started') return t('status.started', { from: x.actualStart, verb, at: x.end });
  if (x.state === 'done' && !x.implicit) return t('status.done', { at: x.end });
  return '';
}

const momentStatus = (x) => (x.late ? t('status.momentLate', { at: x.due }) : x.doneAt != null ? t('status.done', { at: x.doneAt }) : '');

// One row per step, oven event, wash, timed job and served course, sorted by start.
export function planRows(plan, P) {
  const bad = new Set(), warn = new Set();
  for (const i of P.issues) for (const id of i.ids) (i.lvl === 'bad' ? bad : warn).add(id);
  const rows = [];
  for (const b of P.blocks) {
    const s = b.step, u = b.unit, p = P.place.get(s.id);
    let sub, lane;
    if (s.kind === 'oven') {
      sub = p ? t('day.ovenSub', { step: stepWord(s), where: whereText(p), temp: tempShort(p.oven, +s.tempC || 0), kit: p.kit.name }) : t('day.ovenNowhere', { step: stepWord(s) });
      lane = p ? `shelf:${p.oven.id}:${p.shelf.id}` : 'nowhere';
    } else if (s.kind === 'hob') {
      const h = P.hob(s.hobZoneId), k = P.kitById(s.kitId);
      sub = t('day.hobSub', { step: stepWord(s), hob: h ? h.name : t('moment.noHob'), kit: k ? ' · ' + k.name.toLowerCase() : '' });
      lane = 'hob:' + s.hobZoneId;
    } else { sub = stepWord(s); lane = 'prep'; }
    rows.push({
      key: b.key, kind: s.kind, start: b.start, end: b.end, at: b.late ? b.due : b.start,
      title: u.full, sub, lane, tick: s.id, state: b.state, implicit: b.implicit, unconfirmed: b.unconfirmed, unfinished: b.unfinished, late: b.late, overdue: b.overdue,
      stat: status(b, s.kind === 'oven', b.due, b.dur),
      from: b.state === 'notStarted' && !b.late && !b.critical ? b.from : null,
      reminders: P.reminders.filter((r) => r.block === b).map((r) => ({ at: r.at, label: r.reminder.label })),
      lvl: bad.has(b.key) || bad.has(u.id) ? 'bad' : warn.has(b.key) || warn.has(u.id) ? 'warn' : '',
    });
  }
  for (const x of P.extras) {
    const ticks = { tick: x.id, moment: true, state: x.state, implicit: x.implicit, unconfirmed: x.unconfirmed, late: x.late, stat: momentStatus(x) };
    if (x.type === 'wash') rows.push({ ...ticks, kind: 'wash', start: x.at, end: x.end, title: x.text, sub: x.detail, lane: 'prep' });
    else {
      const temp = x.tempC != null ? tempShort(x.oven, x.tempC) : '';
      const sub = x.type === 'off' ? t('day.turnOff') : x.type === 'on' ? t('day.turnOn', { temp }) : t(x.up ? 'day.turnUp' : 'day.turnDown', { temp });
      rows.push({ ...ticks, kind: x.type === 'off' ? 'off' : 'heat', start: x.at, end: x.type === 'off' ? x.at : x.end, title: x.oven.name, sub, lane: 'temp:' + x.oven.id });
    }
  }
  for (const j of P.jobs) {
    if (j.any) continue;
    rows.push({
      kind: 'job', start: j.start, end: j.end, at: j.late ? j.latest : j.start, title: j.job.name, sub: j.job.note || '', lane: 'prep',
      tick: j.job.id, moment: isMoment(j), state: j.state, implicit: j.implicit, unconfirmed: j.unconfirmed, unfinished: j.unfinished, late: j.late, overdue: j.overdue,
      stat: status({ ...j, actualStart: j.start }, false, j.latest, +j.job.mins || 0), lvl: '',
    });
  }
  for (const c of plan.courses) {
    const at = toMin(c.servedAt);
    if (at != null) rows.push({ kind: 'serve', start: at, end: at, title: t('moment.served', { course: c.name }), sub: '', lane: 'serve' });
  }
  return rows.sort((a, b) => (a.at ?? a.start) - (b.at ?? b.start) || a.end - b.end);
}

// "Next 4 hours" starts at the half hour at or before now − 60, within the plan's range.
export function timeWindow(rows, now, mode) {
  const times = rows.flatMap((r) => [r.start, r.end]);
  if (!times.length) return { lo: 0, hi: 60 };
  let lo = Math.floor(Math.min(...times) / 30) * 30, hi = Math.ceil((Math.max(...times) + 5) / 30) * 30;
  if (mode === 'near' && hi - lo > 240) {
    const a = now ?? lo + 60;
    lo = Math.max(lo, Math.min(Math.floor((a - 60) / 30) * 30, hi - 240));
    hi = lo + 240;
  }
  return { lo, hi: hi > lo ? hi : lo + 60 };
}

// Late first, then what nobody has ticked (the latest first), then the next two moments, then up to three
// things that could be done now.
export function nextStrip(plan, P) {
  const now = P.now, ev = moments(plan, P);
  const still = now == null ? [] : ev.filter((e) => e.slot && e.at < now && now < e.at + MOMENT_MINS);
  const next = [...still, ...(now == null ? ev : ev.filter((e) => e.at >= now)).slice(0, 2)];
  const verb = (b) => t(b.step.kind === 'oven' ? 'status.out' : 'status.doneVerb');
  const timeless = [...P.extras, ...P.reminders];
  const late = [
    ...P.blocks.filter((b) => b.late || b.overdue).map((b) => ({
      id: b.step.id, state: b.state, at: b.late ? b.due : b.actualStart + b.dur, text: stepName(b), over: b.overdue,
      why: b.late ? t('next.late', { at: b.due }) : t('next.overdue', { verb: verb(b), at: b.actualStart + b.dur }),
    })),
    ...P.jobs.filter((j) => j.late || j.overdue).map((j) => ({
      id: j.job.id, state: j.state, at: j.late ? j.latest : j.start + (+j.job.mins || 0), text: j.job.name, over: j.overdue,
      why: j.late ? t('next.late', { at: j.latest }) : t('next.overdue', { verb: t('status.doneVerb'), at: j.start + (+j.job.mins || 0) }),
    })),
    ...timeless.filter((x) => x.late).map((x) => ({ id: x.id, state: x.state, at: x.due, text: x.text, why: t('next.momentLate', { at: x.due }) })),
  ].sort((a, b) => a.at - b.at);
  const unticked = [
    ...P.blocks.filter((b) => b.unconfirmed).map((b) => ({ id: b.step.id, at: b.unfinished ? b.end : b.start, text: stepName(b), state: b.state, moment: isMoment(b), unfinished: b.unfinished })),
    ...P.jobs.filter((j) => j.unconfirmed).map((j) => ({ id: j.job.id, at: j.unfinished ? j.end : j.start, text: j.job.name, state: j.state, moment: isMoment(j), unfinished: j.unfinished })),
    ...timeless.filter((x) => x.unconfirmed).map((x) => ({ id: x.id, at: x.at, text: x.text, state: x.state, moment: true })),
  ].sort((a, b) => b.at - a.at);
  const cooks = Math.max(1, +plan.cooks || 1);
  const busy = now == null ? 0 : P.blocks.filter((b) => b.step.kind === 'handsOn' && b.state === 'started').length + P.jobs.filter((j) => j.state === 'started').length;
  const could = now == null ? [] : P.blocks
    .filter((b) => b.from != null && !b.critical && b.state === 'notStarted' && !b.late && b.from <= now && now < b.latest
      && (b.step.kind !== 'handsOn' || busy < cooks) && !next.some((e) => e.key === b.key))
    .sort((a, b) => a.latest - b.latest).slice(0, 3);
  return { late, unticked, next, could };
}

const pill = (key) => `<span class="pill p-warn latepill"><b class="ico" aria-hidden="true">?</b>${esc(t(key))}</span>`;
// Ticks count only when there's a now: on the plan's own day, or in a rehearsal.
const tickHTML = (x, title, now, where = '') => `<button type="button" class="tick${where} t-${x.state}${x.implicit || x.unconfirmed ? ' imp' : ''}" data-act="tick" data-id="${esc(x.id)}"${now == null ? ' disabled' : ''} aria-label="${esc(t('day.tickLabel', { title, state: t((x.unconfirmed ? 'day.unticked.' : 'day.state.') + x.state) }))}">${x.state === 'done' ? '✓' : ''}</button>`;
// Beside the flag, the way to say it didn't go to plan: not started, not done, or still going.
const saysHTML = (id, title, x) => {
  const [to, said, label] = x.unfinished ? ['started', 'tick.started', 'tick.startedLabel'] : x.moment ? ['notStarted', 'tick.notDone', 'tick.notDoneLabel'] : ['notStarted', 'tick.todo', 'tick.todoLabel'];
  return `<button type="button" class="btn secondary notyet" data-act="untick" data-id="${esc(id)}" data-to="${to}" aria-label="${esc(t(label, { title }))}">${esc(t(said))}</button>`;
};
const nextTick = (e) => `<button type="button" class="tick inl t-notStarted" data-act="tick" data-id="${esc(e.id)}"${e.finish ? ' data-finish="1"' : ''} aria-label="${esc(t('next.tickLabel', { title: e.text }))}"></button>`;

export function nextHTML(plan, P) {
  const { late, unticked, next, could } = nextStrip(plan, P);
  let html = late.slice(0, 2).map((l) => `<span class="t">${l.over ? timeHTML(l.at) : pill('day.late')}</span><span class="a">${tickHTML(l, l.text, P.now, ' inl')}${esc(l.text)} ${l.over ? pill('day.over') + ' ' : ''}<span class="d">${esc(l.why)}</span></span>`).join('');
  if (late.length > 2) html += `<span class="t"></span><span class="d">${esc(t('day.moreLate', { n: late.length - 2 }))}</span>`;
  html += unticked.slice(0, 2).map((u) => `<span class="t">${timeHTML(u.at)}</span><span class="a">${tickHTML({ ...u, unconfirmed: true }, u.text, P.now, ' inl')}${esc(u.text)} ${pill('day.unticked')} ${saysHTML(u.id, u.text, u)}</span>`).join('');
  if (unticked.length > 2) html += `<span class="t"></span><span class="d">${esc(t('day.moreUnticked', { n: unticked.length - 2 }))}</span>`;
  if (unticked.length) html += `<span class="t"></span><span class="a"><button type="button" class="btn secondary" data-act="confirmall">${esc(t('tick.all'))}</button></span>`;
  if (next.length) html += next.map((e) => `<span class="t">${timeHTML(e.at)}</span><span class="a">${e.id && P.now != null ? nextTick(e) : ''}${esc(e.text)}${e.by != null ? ` <span class="d">${timed('moment.job', { by: e.by })}</span>` : e.detail ? ` <span class="d">${esc(e.detail)}</span>` : ''}</span>`).join('');
  else if (!late.length && !unticked.length) html += `<span class="t"></span><span class="a">${esc(t('day.done'))}</span>`;
  if (could.length) html += `<span class="t cdl">${esc(t('day.could'))}</span><span class="cd">${could.map((b) => `${esc(stepName(b))} <span class="cdby">${timed('day.by', { at: b.latest })}</span>`).join(' · ')}</span>`;
  return html;
}

function rowHTML(r, now, pct, span, lo) {
  const state = r.unconfirmed ? '' : r.state ? (r.state === 'done' ? 'past' : r.state === 'started' ? 'cur' : '')
    : now == null ? '' : r.end < now && !(r.start === r.end && r.start >= now) ? 'past' : r.start <= now && now < r.end ? 'cur' : '';
  const width = r.kind === 'serve' || r.kind === 'off' ? '' : `width:calc(${((r.end - r.start) / span * 100).toFixed(3)}% - 2px);`;
  const marks = r.kind === 'oven' || r.kind === 'hob' ? '<i class="mk-in"></i><i class="mk-out"></i>' : '';
  const dots = (r.reminders || []).map((c) => `<i class="mk-ck" style="left:${((c.at - r.start) / Math.max(1, r.end - r.start) * 100).toFixed(2)}%" title="${esc(c.label)} ${hm(c.at)}"></i>`).join('');
  const f = r.from != null ? Math.max(r.from, lo) : null;
  const win = f != null && f < r.start ? `<span class="dwin${r.from >= lo ? ' cap' : ''}" style="left:${pct(f)};width:${((r.start - f) / span * 100).toFixed(3)}%"></span>` : '';
  const ico = r.lvl === 'bad' ? `<b class="ico2" aria-label="${esc(t('day.clash'))}">!</b>` : r.lvl === 'warn' || r.late || r.overdue ? `<b class="ico2" aria-label="${esc(t('day.worth'))}">?</b>` : '';
  const tick = r.tick ? tickHTML({ ...r, id: r.tick }, r.title, now) : '';
  const open = r.key ? `<button type="button" class="dmain row-btn" data-act="bar" data-k="${esc(r.key)}">` : '<div class="dmain">';
  const cls = ['drow', 'k-' + r.kind, state, r.lvl, r.late || r.overdue || r.unconfirmed ? 'late' : '', r.unconfirmed ? 'unticked' : ''].filter(Boolean).join(' ');
  return `<div class="${cls}" data-start="${r.start}" data-end="${r.end}">${tick}${open}`
    + `<span class="dl"><span class="dt">${timeHTML(r.at ?? r.start)}${r.from != null ? `<small class="dfrom">${timed('day.from', { at: r.from })}</small>` : ''}</span>`
    + `<span class="dtitle">${ico}${esc(r.title)}</span>${r.unconfirmed ? `<span class="dstat">${pill('day.unticked')}</span>` : ''}${r.stat ? `<span class="dstat">${esc(r.stat)}</span>` : ''}${r.sub ? `<span class="dsub">${esc(r.sub)}</span>` : ''}</span>`
    + `<span class="dtrack">${win}<span class="dbar" style="left:${pct(r.start)};${width}">${marks}${dots}</span></span>${r.key ? '</button>' : '</div>'}${r.unconfirmed ? saysHTML(r.tick, r.title, r) : ''}</div>`;
}

// The axis, the rows (by time, or grouped by oven) and the now and served lines.
export function dayHTML(plan, P, ui) {
  const now = P.now, rows = planRows(plan, P);
  const { lo, hi } = timeWindow(rows, now, ui.planWindow);
  const span = hi - lo, pct = (m) => ((m - lo) / span * 100).toFixed(3) + '%';
  const axis = [];
  for (let m = lo; m <= hi; m += 30) axis.push(timeHTML(m).replace('class="time"', `class="time${m % 60 ? ' half' : ''}" style="left:${pct(m)}"`));
  let body;
  if (ui.planOrder === 'oven') {
    const groups = [];
    for (const o of P.kitchen.ovens) {
      const rs = rows.filter((r) => r.lane === 'temp:' + o.id || r.lane?.startsWith('shelf:' + o.id + ':'));
      if (rs.length) groups.push([o.name, rs]);
    }
    const hob = rows.filter((r) => r.lane?.startsWith('hob:'));
    if (hob.length) groups.push([t('day.hob'), hob]);
    const rest = rows.filter((r) => !groups.some(([, rs]) => rs.includes(r)));
    if (rest.length) groups.push([t('day.else'), rest]);
    body = groups.map(([g, rs]) => `<div class="grph">${esc(g)}</div>` + rs.map((r) => rowHTML(r, now, pct, span, lo)).join('')).join('');
  } else body = rows.map((r) => rowHTML(r, now, pct, span, lo)).join('');
  const served = plan.courses.map((c) => toMin(c.servedAt)).filter((m) => m != null).map((m) => `<div class="vl serve" style="left:${pct(m)}"></div>`).join('');
  const nowLine = now != null && now >= lo && now <= hi ? `<div class="vl now" style="left:${pct(now)}"></div>` : '';
  return { axis: axis.join(''), rows: body + `<div class="vlines">${served}${nowLine}</div>`, tickWidth: (30 / span * 100).toFixed(4) + '%' };
}

export function kitUsedHTML(P) {
  const uses = new Map();
  for (const b of P.blocks) {
    const id = kitOfBlock(P, b);
    if (!id) continue;
    if (!uses.has(id)) uses.set(id, []);
    uses.get(id).push(b);
  }
  const list = [...uses].map(([id, bs]) => ({ kit: P.kitById(id), bs: bs.sort((a, b) => a.start - b.start) }))
    .filter((x) => x.kit).sort((a, b) => a.bs[0].start - b.bs[0].start);
  return `<h2>${esc(t('used.title'))}</h2><p class="lead">${esc(t('used.lead'))}</p>`
    + `<ul class="kitlist">${list.map((x) => `<li><b>${esc(x.kit.name)}</b><span class="uses">${x.bs.map((b) => `${esc(b.unit.title)} ${timeHTML(b.start)}–${timeHTML(b.end)}`).join(' · ')}</span></li>`).join('')}</ul>`;
}

export function anytimeHTML(plan, P) {
  const any = P.jobs.filter((j) => j.any);
  return any.length ? `<b>${esc(t('day.anytime'))}</b> ${any.map((j) => `<span class="anyjob">${tickHTML({ id: j.job.id, state: j.state }, j.job.name, P.now, ' inl')}${esc(j.job.name.toLowerCase())}</span>`).join(' ')}` : '';
}

export function clashHTML(P) {
  const n = P.issues.filter((i) => i.lvl === 'bad').length;
  return n ? `<a class="clashnote" href="#food">${esc(t('day.clashes', { n }))}</a>` : '';
}

export function mealHTML(doc, plan) {
  const others = doc.plans.filter((p) => p.id !== plan.id);
  return `<label class="mealtitle" title="${esc(t('meal.rename'))}"><span class="vh">${esc(t('meal.meal'))}</span>`
    + `<input class="name" data-plan-field="name" value="${esc(plan.name)}" placeholder="${esc(t('meal.placeholder'))}"><span class="pen" aria-hidden="true">✎</span></label>`
    + (others.length ? `<select class="mealpick" data-act-change="switch-plan" aria-label="${esc(t('meal.switch'))}"><option value="" selected disabled>${esc(t('meal.switch'))}</option>`
      + others.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') + '</select>' : '');
}

export const keyItems = () => [
  ['<span class="sw k-oven"><span class="dbar"><i class="mk-in"></i><i class="mk-out"></i></span></span>', 'key.oven'],
  ['<span class="sw k-hob"><span class="dbar"><i class="mk-in"></i><i class="mk-out"></i></span></span>', 'key.hob'],
  ['<span class="sw k-handsOn"><span class="dbar"></span></span>', 'key.hands'],
  ['<span class="sw k-rest"><span class="dbar"></span></span>', 'key.rest'],
  ['<span class="sw"><span class="mk-ck" style="left:50%"></span></span>', 'key.check'],
  ['<span class="sw k-heat"><span class="dbar"></span></span>', 'key.heat'],
  ['<span class="sw k-wash"><span class="dbar"></span></span>', 'key.wash'],
  ['<span class="sw k-job"><span class="dbar"></span></span>', 'key.task'],
  ['<span class="sw k-handsOn"><span class="dwin cap" style="left:0;width:55%"></span><span class="dbar" style="left:55%;right:0;width:auto"></span></span>', 'key.early'],
  ['<span class="sw kticks"><i class="tick t-notStarted"></i><i class="tick t-started"></i><i class="tick t-done">✓</i></span>', 'key.ticks'],
  [`<span class="sw"><span class="pill p-warn latepill"><b class="ico">?</b>${esc(t('day.late'))}</span></span>`, 'key.late'],
  [`<span class="sw">${pill('day.unticked')}</span>`, 'key.unticked'],
  ['<span class="sw"><span class="vl now" style="left:50%"></span></span>', 'key.now'],
  ['<span class="sw"><span class="vl serve" style="left:50%"></span></span>', 'key.serve'],
  ['<span class="sw"><b class="ico2 status">!</b></span>', 'key.clash'],
].map(([sw, key]) => `<li>${sw}<span>${esc(t(key))}</span></li>`).join('');
