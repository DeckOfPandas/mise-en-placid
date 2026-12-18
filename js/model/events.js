// Heat, off, shelf and wash rows; clashes (bad) and things worth a look (warn); the Next strip's moments.
import { overlap, toMin } from './time.js';
import { fits } from './geometry.js';
import { candidates, canStay, earlier, placesIn, placesOf, setupsOf, shelfMoves, tooHot, SHORT_MOVE } from './planner.js';
import { t } from '../strings.js';

export const tempText = (oven, tempC) =>
  oven.kind === 'conventional' ? t('temp.conventional', { c: tempC + 20, t: tempC })
    : t(oven.kind === 'fan' ? 'temp.fan' : 'temp.plain', { t: tempC });

export const whereText = (p) => (p ? t('where.shelf', { oven: p.oven.name, shelf: p.shelf.name }) : t('where.undecided'));

// Placement problems, one per oven step, in block order.
export function placementIssues(P, issue) {
  const { blocks, place, oven, kitById: kit, hob } = P;
  for (const b of blocks) {
    const s = b.step, u = b.unit;
    if (s.kind === 'oven') {
      const p = place.get(s.id) || null;
      if (!p) {
        const pinned = s.ovenId !== 'auto' && oven(s.ovenId);
        if (pinned && pinned.kind === 'microwave') issue('bad', t('issue.microwave', { unit: u.full, oven: pinned.name }), [b.key]);
        else if (pinned && tooHot(pinned, s.tempC)) issue('bad', t('issue.tooHot', { unit: u.full, oven: pinned.name, max: +pinned.maxDialC, temp: tempText(pinned, +s.tempC || 0) }), [b.key]);
        else if (candidates(P.kitchen, P.kit, b, { anyTemp: true }).length) issue('bad', t('issue.nowhereTemp', { unit: u.full, t: +s.tempC || 0 }), [b.key]);
        else issue('bad', t('issue.nowhere', {
          unit: u.full,
          oven: s.ovenId === 'auto' ? t('issue.nowhereOven') : oven(s.ovenId)?.name || t('issue.nowhereOven'),
          kit: s.kitId !== 'auto' ? (kit(s.kitId)?.name || t('issue.nowhereTin')).toLowerCase()
            : t('issue.nowhereKit', { needs: s.needs ? t('needs.' + s.needs) : t('issue.nowhereTin'), size: s.minSize || 'small' }),
          height: u.heightCm ? t('issue.nowhereHeight', { cm: u.heightCm }) : '',
        }), [b.key]);
      } else if (s.wantsCrisping && !p.shelf.crisps) issue('warn', t('issue.noCrisp', { unit: u.full, shelf: p.shelf.name, oven: p.oven.name }), [b.key]);
    }
    if (s.kind === 'hob' && !hob(s.hobZoneId)) issue('bad', t('issue.noHobZone', { unit: u.full }), [b.key]);
  }
}

export function heldTooLong(units, issue) {
  for (const u of units) if (u.readyEarlyMins > u.holdMins) issue('warn', t('issue.heldTooLong', { unit: u.full, early: u.readyEarlyMins, hold: u.holdMins }), [u.id]);
}

// How long before its food goes in an oven's shelves are set, when nothing in the oven decides that: 5 minutes
// before it's turned on.
const SET_LEAD = 20;
const sentence = (s) => (s && !/[.!?]$/.test(s) ? s + '.' : s);

// Temperature, shelf and setup clashes per oven, and its heat and shelf events. An event's id names the step it's for
// (or, for off, the last one out), never its time, so that a tick on it survives the plan moving. A shelf event's
// names its setup too: if Placido chooses another, it's another thing to do.
export function ovenEvents(P, issue) {
  const extras = [], places = placesOf(P.kitchen);
  const placed = P.blocks.filter((b) => P.place.get(b.step.id));
  for (const o of P.kitchen.ovens) {
    const ob = placed.filter((b) => P.place.get(b.step.id).oven === o).sort((a, b) => a.start - b.start);
    for (let i = 0; i < ob.length; i++) for (let j = i + 1; j < ob.length; j++) {
      const a = ob[i], b = ob[j], ov = overlap(a, b);
      if (!ov) continue;
      const ta = +a.step.tempC || 0, tb = +b.step.tempC || 0, d = Math.abs(ta - tb);
      const vars = { oven: o.name, a: a.unit.title, ta, b: b.unit.title, tb, from: ov[0], to: ov[1] };
      if (d > 15) issue('bad', t('issue.tempClash', vars), [a.key, b.key]);
      else if (d > 0) issue('warn', t('issue.tempCompromise', vars), [a.key, b.key]);
      // Whichever went in first has to be able to stay while the oven is set for the other.
      const pa = P.place.get(a.step.id), pb = P.place.get(b.step.id);
      if (pa.setup !== pb.setup && !canStay(places, pa, pb.setup)) issue('bad', t('issue.setupClash', { oven: o.name, a: a.unit.title, b: b.unit.title, at: b.start }), [a.key, b.key]);
    }
    const seen = new Set();
    for (const [place, sh] of setupsOf(o).flatMap((x) => [...placesIn(o, x)])) {
      if (seen.has(place)) continue;
      seen.add(place);
      const sb = ob.filter((b) => P.place.get(b.step.id).place === place);
      for (const b of sb) {
        const here = sb.filter((a) => a.start <= b.start && b.start < a.end);
        if (here.length > 1 && !fits(here.map((a) => P.place.get(a.step.id).kit), +o.widthCm, +o.depthCm)) {
          const list = here.map((a) => t('issue.shelfFullItem', { unit: a.unit.title, kit: P.place.get(a.step.id).kit.name })).join(' and ');
          issue('bad', t('issue.shelfFull', { oven: o.name, shelf: sh.name, list, at: b.start }), here.map((a) => a.key));
          break;
        }
      }
    }
    let cur = null, until = -1e9, last = null;
    const offBefore = new Set(), heat = [];
    const off = (at) => heat.push({ type: 'off', oven: o, at, end: at, id: `off:${o.id}:${last}`, text: t('event.ovenOff', { oven: o.name }) });
    for (const b of ob) {
      const temp = +b.step.tempC || 0;
      if (cur != null && b.start > until + 45) { off(until); cur = null; offBefore.add(b); }
      if (cur !== temp) {
        const up = cur == null || temp > cur, lead = cur == null ? 15 : up ? 10 : 5, at = b.start - lead;
        const key = cur == null ? 'event.ovenOn' : up ? 'event.ovenUp' : 'event.ovenDown';
        heat.push({ type: cur == null ? 'on' : 'change', up, oven: o, at, end: b.start, tempC: temp, id: `heat:${o.id}:${b.step.id}`, text: t(key, { oven: o.name, temp: tempText(o, temp) }) });
        cur = temp;
      }
      if (b.end > until) { until = b.end; last = b.step.id; }
    }
    if (cur != null) off(until);
    // An oven's shelf events come before its heat events: at one time, the shelves move before the dial is turned.
    const first = extras.length;
    extras.push(...heat);
    if (setupsOf(o).length < 2 || !ob.length) continue;
    // Its shelves: set before it's first turned on, and moved once the last food that can't stay is out, or before
    // it's turned on again.
    const moved = [], shelves = (b, setup, at, move) => moved.push({
      type: 'setup', move, oven: o, setup, at, end: b.start, id: `setup:${o.id}:${b.step.id}:${setup.id}`, ...(at === b.start - SET_LEAD && { fromStart: b.step.id }),
      text: t(move ? 'event.setupMove' : 'event.setupSet', { oven: o.name, setup: setup.name }),
      detail: [t(/s$/.test(b.unit.title) ? 'event.setupForPlural' : 'event.setupFor', { unit: b.unit.title, at: b.start }), sentence(String(setup.how ?? '').trim())].filter(Boolean).join(' '),
    });
    const inOven = ob.map((b) => ({ ...P.place.get(b.step.id), b })).sort((p, q) => (earlier(p.b, q.b) ? -1 : 1));
    shelves(inOven[0].b, inOven[0].setup, inOven[0].b.start - SET_LEAD, false);
    for (const m of shelfMoves(places, inOven)) {
      // While something that can't stay is still in, there's no time to move them: the clash says so.
      const stuck = inOven.some((r) => earlier(r.b, m.b) && r.b.end > m.b.start && !canStay(places, r, m.setup));
      shelves(m.b, m.setup, offBefore.has(m.b) ? m.b.start - SET_LEAD : stuck ? m.b.start : Math.max(m.last?.end ?? -1e9, m.prev.start), true);
      const gap = m.last ? m.b.start - m.last.end : SHORT_MOVE;
      if (gap < SHORT_MOVE) issue('warn', t('issue.setupShort', { gap, oven: o.name, a: m.last.unit.title, b: m.b.unit.title }), [m.last.key, m.b.key]);
    }
    extras.splice(first, 0, ...moved);
  }
  return extras;
}

export function hobClashes(P, issue) {
  const zones = (id) => P.hob(id)?.occupies || [id];
  const hb = P.blocks.filter((b) => b.step.kind === 'hob');
  for (let i = 0; i < hb.length; i++) for (let j = i + 1; j < hb.length; j++) {
    const a = hb[i], b = hb[j], ov = overlap(a, b);
    if (!ov) continue;
    if (zones(a.step.hobZoneId).some((z) => zones(b.step.hobZoneId).includes(z))) {
      issue('bad', t('issue.hobClash', { from: ov[0], to: ov[1], a: a.unit.title, hobA: P.hob(a.step.hobZoneId)?.name, b: b.unit.title, hobB: P.hob(b.step.hobZoneId)?.name }), [a.key, b.key]);
    }
  }
}

export const kitOfBlock = (P, b) => (b.step.kind === 'oven' ? P.place.get(b.step.id)?.kit?.id : b.step.kind === 'hob' ? b.step.kitId : null);

// Kit in two places at once, and a wash row between two items' uses.
export function kitEvents(P, issue) {
  const extras = [];
  for (const x of P.kit) {
    const kb = P.blocks.filter((b) => kitOfBlock(P, b) === x.id).sort((a, b) => a.start - b.start);
    for (let i = 0; i < kb.length; i++) for (let j = i + 1; j < kb.length; j++) {
      const a = kb[i], b = kb[j], ov = overlap(a, b);
      if (ov && a.unit !== b.unit) issue('bad', t('issue.kitTwice', { kit: x.name, from: ov[0], to: ov[1], a: a.unit.title, b: b.unit.title }), [a.key, b.key]);
    }
    for (let i = 1; i < kb.length; i++) {
      const a = kb[i - 1], b = kb[i];
      if (a.unit === b.unit || b.start < a.end || x.noWash) continue;
      const gap = b.start - a.end;
      extras.push({ type: 'wash', kit: x, at: a.end, end: b.start, id: `wash:${x.id}:${a.step.id}`, text: t('event.wash', { kit: x.name }), detail: t('event.washDetail', { a: a.unit.title, b: b.unit.title, at: b.start }), needed: { b: b.unit.title, at: b.start } });
      if (gap < 10) issue('warn', t('issue.washShort', { gap, kit: x.name, a: a.unit.title, b: b.unit.title }), [a.key, b.key]);
    }
  }
  return extras;
}

const stepWord = (s) => s.label || t('step.' + s.kind);

// Every timed moment of the day, soonest first, for the Next strip. `id` is what a tap ticks, `finish` that the tap
// means done rather than started, and `slot` that it has no length, so it's still due for a few minutes.
export function moments(plan, P) {
  const ev = [];
  for (const b of P.blocks) {
    const u = b.unit, s = b.step, p = P.place.get(s.id);
    if (b.state === 'done' || b.late || b.overdue) continue;
    const on = b.state === 'started';
    const mins = t('moment.mins', { mins: s.mins });
    if (s.kind === 'handsOn' && !on) ev.push({ id: s.id, key: b.key, at: b.start, text: t('moment.step', { unit: u.title, step: stepWord(s) }), detail: mins });
    if (s.kind === 'oven' && p) {
      if (!on) ev.push({ id: s.id, key: b.key, at: b.start, text: t('moment.ovenIn', { unit: u.title, where: whereText(p) }), detail: t('moment.ovenInDetail', { temp: tempText(p.oven, +s.tempC || 0), kit: p.kit.name, mins: s.mins }) });
      ev.push({ ...(on && { id: s.id, finish: true }), at: b.end, text: t('moment.ovenOut', { unit: u.title, oven: p.oven.name }), detail: '' });
    }
    if (s.kind === 'hob' && !on) {
      const h = P.hob(s.hobZoneId), k = P.kitById(s.kitId);
      ev.push({ id: s.id, key: b.key, at: b.start, text: t('moment.step', { unit: u.title, step: stepWord(s) }), detail: `${h ? h.name : t('moment.noHob')}${k ? ' · ' + k.name.toLowerCase() : ''} · ${mins}` });
    }
    if (s.kind === 'rest' && !on) ev.push({ id: s.id, key: b.key, at: b.start, text: t('moment.step', { unit: u.title, step: stepWord(s) }), detail: mins });
  }
  const open = (x) => !x.late && !x.unconfirmed && (x.state !== 'done' || x.implicit);
  for (const r of P.reminders) if (r.block.state !== 'done' && open(r)) {
    const p = P.place.get(r.block.step.id);
    ev.push({ id: r.id, slot: true, at: r.at, text: r.text, detail: p ? whereText(p) : '' });
  }
  for (const x of P.extras) if (open(x)) ev.push({ id: x.id, slot: true, at: x.at, text: x.text, detail: x.type === 'wash' || x.type === 'setup' ? x.detail : '' });
  for (const j of P.jobs) if (!j.any && j.state === 'notStarted' && !j.late) ev.push({ id: j.job.id, slot: !+j.job.mins, at: j.start, text: j.job.name, by: toMin(j.job.doneBy), detail: t('moment.job', { by: toMin(j.job.doneBy) }) });
  for (const c of plan.courses) ev.push({ at: toMin(c.servedAt), serve: true, slot: true, text: t('moment.served', { course: c.name }), detail: '' });
  return ev.filter((e) => e.at != null).sort((a, b) => a.at - b.at || (a.serve ? 1 : 0) - (b.serve ? 1 : 0));
}
