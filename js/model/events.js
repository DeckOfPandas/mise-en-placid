// Heat, off, shelf and wash rows; clashes (bad) and "Check this" items (warn); the Next strip's moments.
import { overlap, toMin } from './time.js';
import { fits } from './geometry.js';
import { can, candidates, canStay, dishBefore, earlier, isPan, modeOf, placesIn, placesOf, setupsOf, shelfMoves, tooHot, usesKit, heatOf, PREVIOUS, SHORT_MOVE } from './planner.js';
import { zonesUnder } from './hob.js';
import { t, within } from '../strings.js';

export const tempText = (oven, tempC) =>
  oven.kind === 'conventional' ? t('temp.conventional', { c: tempC + 20, t: tempC })
    : t(oven.kind === 'fan' ? 'temp.fan' : 'temp.plain', { t: tempC });

// A microwave step is in an oven, on no shelf.
export const whereText = (p) => (!p ? t('where.undecided') : p.shelf ? t('where.shelf', { oven: p.oven.name, shelf: p.shelf.name }) : p.oven.name);
export const wattsText = (oven) => (+oven.microwaveWatts > 0 ? t('where.watts', { w: (+oven.microwaveWatts).toLocaleString('en-GB') }) : '');

const CANT = { roast: 'issue.microwave', grill: 'issue.cantGrill', microwave: 'issue.cantMicrowave' };

// Placement problems, one per step that's in an oven, in block order.
export function placementIssues(P, issue) {
  const { blocks, place, oven, kitById: kit } = P, dishes = new Map(P.kit.map((x) => [x.id, x]));
  const word = (step) => (step.label || t('step.' + step.kind)).toLowerCase();
  for (const b of blocks) {
    const s = b.step, u = b.unit, mode = modeOf(s);
    if (mode) {
      const p = place.get(s.id) || null;
      if (!p) {
        const pinned = s.ovenId !== 'auto' && oven(s.ovenId);
        // The step before a "same dish" step, if it's the dish that leaves this one nowhere: left to Placido, it'd fit.
        const before = s.kitId === PREVIOUS ? dishBefore(u.steps, u.steps.indexOf(s), dishes) : null;
        const lead = before && candidates(P.kitchen, P.kit, b, { only: P.kit.filter((x) => !isPan(x.kind)) }).length ? before : null;
        const leadKit = lead && (lead.kind === 'hob' || !['auto', PREVIOUS].includes(lead.kitId)) ? kit(lead.kitId) : null;
        const nowhere = (key) => issue('bad', t(key, {
          unit: u.full,
          oven: s.ovenId === 'auto' ? t('issue.nowhereOven') : oven(s.ovenId)?.name || t('issue.nowhereOven'),
          kit: s.kitId === PREVIOUS && before ? t('issue.nowhereDish') : s.kitId !== 'auto' && s.kitId !== PREVIOUS ? within(kit(s.kitId)?.name || t('issue.nowhereTin'))
            : t('issue.nowhereKit', { needs: s.needs ? t('needs.' + s.needs) : t('issue.nowhereTin'), size: s.minSize || 'small' }),
          height: u.heightCm ? t('issue.nowhereHeight', { cm: u.heightCm }) : '',
        }), [b.key]);
        if (pinned && !can(pinned, mode)) issue('bad', t(CANT[mode], { unit: u.full, oven: pinned.name }), [b.key]);
        else if (mode !== 'roast' && !P.kitchen.ovens.some((o) => can(o, mode))) issue('bad', t(mode === 'grill' ? 'issue.noGrill' : 'issue.noMicrowave', { unit: u.full }), [b.key]);
        else if (mode === 'microwave') issue('bad', t('issue.pickMicrowave', { unit: u.full }), [b.key]);
        else if (lead) issue('bad', leadKit ? t('issue.sameDishOne', { unit: u.full, kit: leadKit.name, a: word(lead), b: word(s) }) : t('issue.sameDishNone', { unit: u.full, a: word(lead), b: word(s) }), [`${u.id}/${lead.id}`, b.key]);
        else if (mode === 'grill') nowhere('issue.nowhereGrill');
        else if (pinned && tooHot(pinned, s.tempC)) issue('bad', t('issue.tooHot', { unit: u.full, oven: pinned.name, max: +pinned.maxDialC, temp: tempText(pinned, +s.tempC || 0) }), [b.key]);
        else if (candidates(P.kitchen, P.kit, b, { anyTemp: true }).length) issue('bad', t('issue.nowhereTemp', { unit: u.full, t: +s.tempC || 0 }), [b.key]);
        else nowhere('issue.nowhere');
      } else if (mode === 'roast' && s.wantsCrisping && !p.shelf.crisps) issue('warn', t('issue.noCrisp', { unit: u.full, shelf: p.shelf.name, oven: p.oven.name }), [b.key]);
    }
  }
}

// The hob steps Placido could find no zone for, and those he could find no pan for: one issue for each run of them,
// from its first start to its last end.
export function hobIssues(P, issue) {
  const word = (s) => s.label || t('step.' + s.kind);
  const told = (blocks) => ({
    what: blocks.length === 1 ? t('issue.hobStep', { unit: blocks[0].unit.title, step: word(blocks[0].step) }) : blocks[0].unit.title,
    from: Math.min(...blocks.map((b) => b.start)), to: Math.max(...blocks.map((b) => b.end)),
  });
  // told: these issues, for a view that shows one in a step's result line.
  const keys = (blocks) => blocks.map((b) => b.key), said = P.hobs.told = new Set();
  for (const x of P.hobs.nowhere) said.add(issue('bad', x.zone ? t('issue.zoneTaken', { hob: x.zone.name, ...told(x.blocks) }) : t('issue.noZone', told(x.blocks)), keys(x.blocks)));
  for (const x of P.hobs.without) said.add(issue('bad', t(x.any ? 'issue.noPan' : 'issue.noPanThatBig', { size: t('size.' + x.size), ...told(x.blocks) }), keys(x.blocks)));
}

export function heldTooLong(units, issue) {
  for (const u of units) if (u.readyEarlyMins > u.holdMins) issue('warn', t('issue.heldTooLong', { unit: u.full, early: u.readyEarlyMins, hold: u.holdMins }), [u.id]);
}

// How long before its food goes in the grill is turned on, and how long it's left on with nothing under it.
const GRILL_LEAD = 5, GRILL_IDLE = 15;
// How long before its food a hot oven is turned up, and turned down. Turned down at the moment the food goes in, an
// oven is never too cool for what is still in it. shelves: how long before an oven or its grill is turned on its
// shelves are set: none, they are set as it's turned on. move: with under this long to do it in, a move of the
// shelves between two foods is short.
export const TURN = { up: 5, down: 0, shelves: 0, move: SHORT_MOVE };
const sentence = (s) => (s && !/[.!?]$/.test(s) ? s + '.' : s);

// Clashes per oven (temperature, shelf, setup, and doing two things at once), and its heat and shelf events. An oven
// roasts, grills or microwaves, one at a time. An event's id names the step it's for
// (or, for off, the last one out), never its time, so that a tick on it survives the plan moving. A shelf event's
// names its setup too: if Placido chooses another, it's another thing to do.
export function ovenEvents(P, issue) {
  const extras = [], places = placesOf(P.kitchen), turn = { ...TURN, ...P.turn };
  const placed = P.blocks.filter((b) => P.place.get(b.step.id));
  for (const o of P.kitchen.ovens) {
    const ob = placed.filter((b) => P.place.get(b.step.id).oven === o).sort((a, b) => a.start - b.start);
    const mode = (b) => P.place.get(b.step.id).mode;
    for (let i = 0; i < ob.length; i++) for (let j = i + 1; j < ob.length; j++) {
      const a = ob[i], b = ob[j], ov = overlap(a, b);
      if (!ov) continue;
      const ma = mode(a), mb = mode(b), both = [a.key, b.key];
      if (ma === 'microwave' || mb === 'microwave') {
        const [m, x] = ma === 'microwave' ? [a, b] : [b, a];
        issue('bad', t(/s$/.test(x.unit.title) ? 'issue.microwaveClashPlural' : 'issue.microwaveClash', { oven: o.name, a: m.unit.title, b: x.unit.title }), both);
        continue;
      }
      if (ma !== mb) {
        const [g, r] = ma === 'grill' ? [a, b] : [b, a];
        issue('bad', t(/s$/.test(r.unit.title) ? 'issue.grillClashPlural' : 'issue.grillClash', { oven: o.name, a: g.unit.title, b: r.unit.title }), both);
        continue;
      }
      if (ma === 'roast') {
        const ta = +a.step.tempC || 0, tb = +b.step.tempC || 0, d = Math.abs(ta - tb);
        const vars = { oven: o.name, a: a.unit.title, ta, b: b.unit.title, tb, from: ov[0], to: ov[1] };
        if (d > 15) issue('bad', t('issue.tempClash', vars), both);
        else if (d > 0) issue('warn', t('issue.tempCompromise', vars), both);
      }
      // Whichever went in first has to be able to stay while the oven is set for the other.
      const pa = P.place.get(a.step.id), pb = P.place.get(b.step.id);
      if (pa.setup !== pb.setup && !canStay(places, pa, pb.setup)) issue('bad', t('issue.setupClash', { oven: o.name, a: a.unit.title, b: b.unit.title, at: b.start }), both);
    }
    const seen = new Set();
    for (const [place, sh] of setupsOf(o).flatMap((x) => [...placesIn(o, x)])) {
      if (seen.has(place)) continue;
      seen.add(place);
      const sb = ob.filter((b) => P.place.get(b.step.id).place === place);
      for (const b of sb) {
        // A grill step and a roast at once have their own clash, whatever their kit.
        const here = sb.filter((a) => a.start <= b.start && b.start < a.end && mode(a) === mode(b));
        if (here.length > 1 && !fits(here.map((a) => P.place.get(a.step.id).kit), +o.widthCm, +o.depthCm)) {
          const list = here.map((a) => t('issue.shelfFullItem', { unit: a.unit.title, kit: P.place.get(a.step.id).kit.name })).join(' and ');
          issue('bad', t('issue.shelfFull', { oven: o.name, shelf: sh.name, list, at: b.start }), here.map((a) => a.key));
          break;
        }
      }
    }
    // Roasting: the temperature it's at, when its last roast is out, and which that is. grill: a run of grilling.
    // cold: the grill or microwave step since it last roasted, after which it counts as off for roasting.
    let cur = null, until = -1e9, last = null, grill = null, cold = null, busy = -1e9;
    const offBefore = new Set(), heat = [];
    const off = (at, id) => heat.push({ type: 'off', oven: o, at, end: at, id: `off:${o.id}:${id}`, text: t('event.ovenOff', { oven: o.name }) });
    const roastOff = () => { off(until, last); cur = null; };
    const grillOff = () => { off(grill.until, grill.last); grill = null; };
    for (const b of ob) {
      if (mode(b) === 'roast') {
        const temp = +b.step.tempC || 0;
        if (cur != null && b.start > until + 45) { roastOff(); offBefore.add(b); }
        // Turning the oven on to roast is what ends a grill, unless the grill would be left on too long first.
        if (grill) {
          if (cur != null || b.start - heatOf(o) > grill.until + GRILL_IDLE) { grillOff(); if (cur == null) offBefore.add(b); }
          else grill = null;
        }
        if (cur !== temp) {
          const up = cur == null || temp > cur, lead = cur == null ? heatOf(o) : up ? turn.up : turn.down;
          const at = cur == null && cold ? Math.max(b.start - lead, Math.min(cold.end, b.start)) : b.start - lead;
          const key = cur == null ? 'event.ovenOn' : up ? 'event.ovenUp' : 'event.ovenDown';
          heat.push({ type: cur == null ? 'on' : 'change', up, oven: o, at, end: b.start, tempC: temp, id: `heat:${o.id}:${b.step.id}`, text: t(key, { oven: o.name, temp: tempText(o, temp) }) });
          // Where the two overlap, the clash says so.
          if (cur == null && cold && cold.end <= b.start && b.start - cold.end < heatOf(o)) issue('warn', t('issue.heatShort', { n: b.start - cold.end, oven: o.name, a: cold.unit.title }), [cold.key, b.key]);
          cur = temp;
        }
        cold = null;
        if (b.end > until) { until = b.end; last = b.step.id; }
      } else {
        // The oven stops roasting, once its last roast is out. Turning the grill on soon after is the switch; before
        // a microwave step, and before a grill long after, the roast gets its turn-off row. A grill still on past the
        // roast, which is a clash, has the turn-off row instead.
        if (cur != null && until <= b.start) { if (!(grill && grill.until >= until) && (mode(b) === 'microwave' || b.start > until + 45)) roastOff(); else cur = null; }
        if (mode(b) === 'grill') {
          if (grill && b.start > grill.until + GRILL_IDLE) grillOff();
          if (!grill) {
            heat.push({ type: 'grill', oven: o, at: Math.max(b.start - GRILL_LEAD, Math.min(busy, b.start)), end: b.start, id: `grill:${o.id}:${b.step.id}`, text: t('event.grillOn', { oven: o.name }) });
            grill = { until: b.end, last: b.step.id };
          } else if (b.end > grill.until) grill = { until: b.end, last: b.step.id };
        } else if (grill) grillOff();
        if (!cold || b.end > cold.end) cold = b;
      }
      busy = Math.max(busy, b.end);
    }
    // Left roasting and grilling at once, which is a clash, the oven goes off once: when the later of them ends.
    if (cur != null && grill) { if (until >= grill.until) roastOff(); else grillOff(); }
    else if (cur != null) roastOff();
    else if (grill) grillOff();
    // An oven's shelf events come before its heat events: at one time, the shelves move before the dial is turned.
    const first = extras.length;
    extras.push(...heat);
    const on = ob.filter((b) => P.place.get(b.step.id).setup);
    if (setupsOf(o).length < 2 || !on.length) continue;
    // Its shelves: set as it's first turned on, and moved once the last food that can't stay is out, or as it's
    // turned on again. turnedOn: when the oven or its grill is turned on for a step, less the time the shelves take.
    const onRow = (b) => heat.find((h) => (h.type === 'on' || h.type === 'grill') && h.id.endsWith(':' + b.step.id));
    const turnedOn = (b) => (onRow(b)?.at ?? b.start - (mode(b) === 'grill' ? GRILL_LEAD : heatOf(o))) - turn.shelves;
    const moved = [], shelves = (b, setup, at, move) => moved.push({
      type: 'setup', move, oven: o, setup, at, end: b.start, id: `setup:${o.id}:${b.step.id}:${setup.id}`, ...(at === turnedOn(b) && { fromStart: b.step.id }),
      text: t(move ? 'event.setupMove' : 'event.setupSet', { oven: o.name, setup: setup.name }),
      detail: [t(/s$/.test(b.unit.title) ? 'event.setupForPlural' : 'event.setupFor', { unit: b.unit.title, at: b.start }), sentence(String(setup.how ?? '').trim())].filter(Boolean).join(' '),
    });
    const inside = on.map((b) => ({ ...P.place.get(b.step.id), b })).sort((p, q) => (earlier(p.b, q.b) ? -1 : 1));
    shelves(inside[0].b, inside[0].setup, turnedOn(inside[0].b), false);
    for (const m of shelfMoves(places, inside)) {
      // While something that can't stay is still in, there's no time to move them: the clash says so.
      const stuck = inside.some((r) => earlier(r.b, m.b) && r.b.end > m.b.start && !canStay(places, r, m.setup));
      shelves(m.b, m.setup, offBefore.has(m.b) ? turnedOn(m.b) : stuck ? m.b.start : Math.max(m.last?.end ?? -1e9, m.prev.start), true);
      const gap = m.last ? m.b.start - m.last.end : turn.move;
      if (gap < turn.move) issue('warn', t('issue.setupShort', { n: gap, oven: o.name, a: m.last.unit.title, b: m.b.unit.title }), [m.last.key, m.b.key]);
    }
    extras.splice(first, 0, ...moved);
  }
  return extras;
}

// Two steps on one zone at once. Placido never chooses that, so each is there by hand, or has begun there.
export function hobClashes(P, issue) {
  const hb = P.blocks.filter((b) => b.step.kind === 'hob' && P.onHob(b.step).zone);
  for (let i = 0; i < hb.length; i++) for (let j = i + 1; j < hb.length; j++) {
    const a = hb[i], b = hb[j], ov = overlap(a, b), za = P.onHob(a.step).zone, zb = P.onHob(b.step).zone;
    if (!ov) continue;
    if (zonesUnder(za).some((z) => zonesUnder(zb).includes(z))) {
      issue('bad', t('issue.hobClash', { from: ov[0], to: ov[1], a: a.unit.title, hobA: za.name, b: b.unit.title, hobB: zb.name }), [a.key, b.key]);
    }
  }
}

export const kitOfBlock = (P, b) => (usesKit(b.step) ? P.place.get(b.step.id)?.kit?.id : b.step.kind === 'hob' ? P.onHob(b.step).kit?.id : null);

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
      if (gap < 10) issue('warn', t('issue.washShort', { n: gap, kit: x.name, a: a.unit.title, b: b.unit.title }), [a.key, b.key]);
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
    if (s.kind === 'grill' && p) {
      if (!on) ev.push({ id: s.id, key: b.key, at: b.start, text: t('moment.grillIn', { unit: u.title, oven: p.oven.name }), detail: t('moment.grillInDetail', { shelf: p.shelf.name, kit: p.kit.name, mins: s.mins }) });
      ev.push({ ...(on && { id: s.id, finish: true }), at: b.end, text: t('moment.ovenOut', { unit: u.title, oven: p.oven.name }), detail: '' });
    }
    if (s.kind === 'microwave' && p) {
      if (!on) ev.push({ id: s.id, key: b.key, at: b.start, text: t('moment.microwaveIn', { unit: u.title, oven: p.oven.name }), detail: [wattsText(p.oven), mins].filter(Boolean).join(' · ') });
      ev.push({ ...(on && { id: s.id, finish: true }), at: b.end, text: t('moment.ovenOut', { unit: u.title, oven: p.oven.name }), detail: '' });
    }
    if (s.kind === 'hob' && !on) {
      const { zone: h, kit: k } = P.onHob(s);
      ev.push({ id: s.id, key: b.key, at: b.start, text: t('moment.step', { unit: u.title, step: stepWord(s) }), detail: `${h ? h.name : t('moment.noHob')}${k ? ' · ' + within(k.name) : ''} · ${mins}` });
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
