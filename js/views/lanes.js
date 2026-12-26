// "Order by oven" on Plan: the lanes lanesOf() works out, drawn. Nothing is decided here but what the words are.
import { t } from '../strings.js';
import { hm } from '../model/time.js';
import { whereText } from '../model/events.js';
import { lanesOf } from '../model/lanes.js';
import { badge, esc, rowBadge, rowHTML, rowStatus, statusText, sheetRowHTML } from './plan.js';

const closeHTML = () => `<button class="btn secondary close" type="button" data-act="close">${esc(t('sheet.close'))}</button>`;

// Where a row's step is, as its bar's lane shows it.
function placeOf(P, r) {
  if (r.kind === 'hob') return P.kitchen.hobZones.find((z) => 'hob:' + z.id === r.lane)?.name ?? '';
  const p = P.place.get(r.tick);
  return !p ? '' : r.kind === 'microwave' ? p.oven.name : whereText(p);
}

// Everything a lane shows of a bar, for someone who can't see it: what, when, where, and its one status.
export function barLabel(P, r, now) {
  const status = rowStatus(r, now);
  const said = status === 'broken' ? t('day.clash') : status === 'late' ? t('day.late') : status === 'worth' ? t('day.worth') : '';
  const when = r.end > r.start ? t('lane.fromTo', { from: r.start, to: r.end }) : hm(r.start);
  return [r.name ?? r.title, when, placeOf(P, r), said, statusText(r, status)].filter(Boolean).join(', ');
}

// lo, hi: the window dayHTML() drew its axis for. px, measure, above: as lanesOf() takes them.
export function lanesHTML(plan, P, rows, { lo, hi, px, measure, above = 0 }) {
  const now = P.now, span = hi - lo;
  const left = (m) => `${((m - lo) / span * 100).toFixed(3)}%`, wide = (from, to) => `${(Math.max(0, to - from) / span * 100).toFixed(3)}%`;
  const within = (x) => ({ from: Math.max(x.from, lo), to: Math.min(x.to, hi) }), shown = (x) => x.to > lo && x.from < hi;
  // Every status with a badge has it before its name. Late, broken and "Check this" show it with no name, too.
  const L = lanesOf(P, rows, { lo, hi, px, measure, above, badged: (r) => !!rowBadge(rowStatus(r, now)), flagged: (r) => ['broken', 'late', 'worth'].includes(rowStatus(r, now)) });

  // One bar: a button the size of the bar, with its fill, its marks and its name. named: what it's called.
  const bar = (b, named) => {
    const r = b.row, status = rowStatus(r, now), long = Math.max(1, b.to - b.from), along = (m) => `${((m - b.from) / long * 100).toFixed(2)}%`;
    const marks = (r.kind === 'oven' || r.kind === 'hob') ? `${r.start >= lo ? '<i class="mk-in"></i>' : ''}${r.end <= hi ? '<i class="mk-out"></i>' : ''}` : '';
    const dots = (r.reminders || []).filter((c) => c.at > b.from && c.at < b.to).map((c) => `<i class="mk-ck" style="left:${along(c.at)}"></i>`).join('');
    const past = r.serve != null && r.end > r.serve && r.serve < b.to ? `<i class="over" style="left:${along(Math.max(b.from, r.serve))}"></i>` : '';
    const words = b.only ? rowBadge(status) : `${rowBadge(status)}<b>${esc(named)}</b>`, only = b.only ? ' only' : '';
    const name = b.name === 'in' ? `<span class="lname${only}" style="left:${along(b.at)}"><span class="lword">${words}</span>${b.temp ? `<small>${esc(t('day.tempShort', { t: r.dial }))}</small>` : ''}</span>`
      : b.name ? `<span class="lchip ${b.name}${only}" style="${b.name === 'right' ? `left:calc(100% + ${b.off}px)` : b.name === 'left' ? `right:calc(100% + ${b.off}px)` : `left:${b.off}px`}">${words}</span>` : '';
    const act = r.key ? `data-act="bar" data-k="${esc(r.key)}"` : `data-act="rowsheet" data-id="${esc(r.tick)}"`;
    return `<button type="button" class="lbar row-btn k-${r.kind}${status ? ' s-' + status : ''}${b.to - b.from <= 0 ? ' dot' : ''}" style="left:${left(b.from)};width:${wide(b.from, b.to)};top:${b.y0}px;height:${(b.y1 - b.y0).toFixed(2)}px" ${act} aria-label="${esc(barLabel(P, r, now))}"><span class="dbar">${past}${marks}${dots}</span>${name}</button>`;
  };
  const spans = (cls, list, more = () => '') => list.filter(shown).map(within).map((x) => `<i class="${cls}" style="left:${left(x.from)};width:${wide(x.from, x.to)}${more(x)}"></i>`).join('');

  const oven = (o) => {
    const id = esc(o.oven.id), said = t('lane.ovenSheet', { oven: o.oven.name });
    const lines = o.lines.filter(shown).map((l) => ({ ...within(l), y: l.y })).map((l) => `<i class="lline" style="left:${left(l.from)};width:${wide(l.from, l.to)};top:${l.y}px"></i>`).join('');
    const gaps = o.gaps.filter(shown).map((g) => ({ ...g, ...within(g) })).map((g) => `<i class="lgap" style="left:${left(g.from)};width:${wide(g.from, g.to)}"></i>`
      + (g.arrow ? `<i class="lsay" style="left:${left(g.sayFrom)};width:${wide(g.sayFrom, g.sayTo)};top:${g.y0}px;height:${(g.y1 - g.y0).toFixed(2)}px">↕${g.words ? ' ' + esc(t('lane.move')) : ''}</i>` : '')).join('');
    const caps = o.captions.map((c) => `<span class="lcap" style="left:${left(c.at)}">${esc(c.text)}</span>`).join('');
    return `<div class="lane ovenlane${o.scale ? '' : ' flat'}"><button type="button" class="llabel row-btn" data-act="ovensheet" data-id="${id}" aria-label="${esc(said)}">${esc(o.oven.name)}</button>
      <div class="ltrack"><span class="lrest" data-act="ovensheet" data-id="${id}" aria-hidden="true"></span>
        <div class="lcaps" aria-hidden="true">${caps}</div>
        <div class="lspace" style="height:${o.height}px"><div class="ldraw" aria-hidden="true">${spans('ltint', o.tint)}${gaps}${lines}${spans('lheat', o.heat)}</div>${o.bars.map((b) => bar(b, b.row.food ?? b.row.title)).join('')}</div></div></div>`;
  };
  const section = (cls, title, body) => `<section class="lsec ${cls}"><h3 class="lhead">${esc(title)}</h3>${body}</section>`;
  const packed = (cls, title, s) => (s.bars.length ? section(cls, title, `<div class="lane"><div class="ltrack lines" style="--lines:${s.lines}">${s.bars.map((b) => bar(b, b.row.name)).join('')}</div></div>`) : '');

  const hob = L.hob.lanes.length ? section('hob', t('day.hob'), `<div class="lane" style="--lanes:${L.hob.lanes.length}">
      <div class="hlabels" aria-hidden="true">${L.hob.lanes.map((l, i) => `<span class="llabel" style="--i:${i}">${esc(l.name)}</span>`).join('')}</div>
      <div class="ltrack zones">${L.hob.lanes.map((l, i) => `<i class="hline" style="--i:${i}"></i>`).join('')}${L.hob.bars.map((b) => bar(b, b.row.food ?? b.row.title)).join('')}</div></div>`) : '';
  return `${L.nowhere.map((r) => rowHTML(r, now, left, span, lo)).join('')}<div class="lanes">`
    + (L.ovens.length ? section('ovens', t('lane.ovens'), L.ovens.map(oven).join('')) : '')
    + hob + packed('hand', t('lane.hand'), L.hand) + packed('rest', t('lane.rest'), L.rest) + '</div>';
}

// An oven's sheet: its shelf and heat rows in time order, each with its tick.
export function ovenSheetHTML(plan, P, rows, ovenId) {
  const o = P.kitchen.ovens.find((x) => x.id === ovenId);
  if (!o) return null;
  const mine = rows.filter((r) => r.lane === 'temp:' + o.id);
  return `<div class="shead"><h3 id="modalTitle">${esc(o.name)}</h3>${closeHTML()}</div>
    ${mine.length ? `<div class="srows">${mine.map((r) => sheetRowHTML({ ...r, title: r.sub, sub: (r.detail || '').replace(/\.$/, '') }, P.now)).join('')}</div>` : `<p>${esc(t('lane.ovenNothing'))}</p>`}`;
}

// A table job's or a wash-up's sheet: its row, and nothing else.
export function laneRowSheetHTML(plan, P, rows, id) {
  const r = rows.find((x) => x.tick === id && !x.key);
  return r ? `<div class="shead">${sheetRowHTML({ ...r, sub: r.detail || r.sub }, P.now, true)}${closeHTML()}</div>` : null;
}
