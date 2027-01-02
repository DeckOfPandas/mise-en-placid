// Cook mode: the now column on the left, the day on the right, read from a metre away. Its rows, bars, stops and badges
// are Plan's own (plan.js). Everything here returns HTML but fitColumn(), which measures it.
import { t } from '../strings.js';
import { hm, toMin } from '../model/time.js';
import { problems } from '../model/fix.js';
import { lateForNeed } from '../model/stake.js';
import { dueTimes, findTickable, finishOf } from '../model/progress.js';
import { badge, barHTML, couldDo, esc, finishCompare, finishStepper, lateNeedText, markHTML, MARK_PX, mono, nextStrip, planRows, READY, readyLink, readyText, reminderRows, rowBadge, rowStatus, stakeText, statusText, stepName, stopsHTML, stopsOf, timed, timeHTML, WHEN, whenLink } from './plan.js';
import { BOT } from './sheet.js';

// The axis: this many minutes back from now, and ahead.
export const BACK = 20, AHEAD = 120;
// A flag on the axis, in pixels. wide: with the gap it likes to keep from the next flag. bare: the flag alone, which
// is all the room it needs at an end of the axis. away: the "now" flag when now is out of view, with its arrowhead.
const FLAG_PX = { serve: { wide: 128, bare: 109 }, was: { wide: 112, bare: 92 }, now: { wide: 52, bare: 41 }, away: { wide: 72, bare: 54 } };
// The least a flag keeps clear on the side away from its line, and a flag a row down from a time on the axis.
const FLAG_CLEAR = 2, TIME_GAP = 26;
// A time on the axis, in pixels, and the least two of them keep clear between them: one of its five characters.
const TIME_PX = 42, TIME_CLEAR = TIME_PX / 5;
// What each way a drawn flag can go costs: of the answers that leave out the same flags, placeFlags() takes the
// cheapest. So the "now" button goes a row down before a serving flag changes side, "now" before two flags lose the
// gap between them (`tight`), and that before a serving flag goes down. freshTop: a proposed time up from the row
// it would have. earlier: what each serving flag after it adds to a serving flag's `low`, so the later goes down.
const COST = { away: 1, nowLeft: 2, left: 10, nowLow: 100, tight: 200, earlier: 300, pin: 400, low: 1000, freshTop: 1700 };
// Leaving a flag out is never weighed against those: a flag is left out only when it has nowhere to go, and which
// one is a strict order, the worst first. No proposed time goes while any other flag could go for it, no serving
// time while "now" or an old time could, and "now" not while an old time could. The "now" button has no line to
// stand in for it, so it has no way out, and the others give way to it in that order.
const LEFT_OUT = ['fresh', 'serve', 'now', 'was'];
// The Next cards at most: one full card, and a queue of four.
export const MOST_CARDS = 5;
// "In the oven": a card for an oven step that's going and takes this many minutes or more, and this many cards at most.
export const OVEN_MINS = 60, MOST_OVENS = 2;
// The pages cook mode's toggle leaves for, after Cook itself.
const PAGES = ['plan', 'food', 'kitchen'];
const CHEVRON = '<span class="chev" aria-hidden="true">›</span>';

const dayShort = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
// Words that may be cut to one line. A time they end with is kept whole, after the cut, with its full stop if it has
// one. What follows their first time after a dot is spare: it's cut first, from its end, before any of the words
// ahead of it, and the dot stays with the time.
function cuttable(s) {
  const [, first, spare] = s.match(/^([^·]*? \d\d:\d\d) · (.+)$/s) || [null, s, ''];
  const [, words, time] = first.match(/^(.*?)((?: at)? \d\d:\d\d\.?)?$/s);
  return `<span class="cut">${esc(words)}</span>${time ? `<span class="keep">${esc(time)}${spare ? ' · ' : ''}</span>` : ''}${spare ? `<span class="cut spare">${esc(spare)}</span>` : ''}`;
}
const sentence = (s) => (s && !/[.!?]$/.test(s) ? s + '.' : s);

/* ---------- the flags on the axis ---------- */

// One way a flag at x can go. from, to: its box with its gap, which costs `tight` to share. lo, hi: the flag alone,
// with what it keeps clear on the side away from its line; no other flag in its row may be there.
const rightOf = (x, { wide, bare }, cost) => ({ from: x, to: x + wide, lo: x, hi: x + bare + FLAG_CLEAR, cost });
const leftOf = (x, { wide, bare }, cost) => ({ left: true, from: x - wide, to: x, lo: x - bare - FLAG_CLEAR, hi: x, cost });
// A serving flag's ways, on an axis W wide: right of its line or left of it, `tight` where only the flag alone fits
// before the axis's end. On an axis too short for either it is pinned to an end, its line (`pole`) coming out of it.
function sidesOf(x, px, W, { right = 0, left = COST.left } = {}) {
  const ways = [x + px.bare <= W && rightOf(x, px, right + (x + px.wide > W ? COST.tight : 0)), x >= px.bare && leftOf(x, px, left + (x < px.wide ? COST.tight : 0))].filter(Boolean);
  if (ways.length) return ways;
  return [{ left: true, pole: W - x, from: W - px.wide, to: W, lo: W - px.bare - FLAG_CLEAR, hi: W, cost: COST.pin }, { pole: x, from: 0, to: px.wide, lo: 0, hi: px.bare + FLAG_CLEAR, cost: COST.pin }];
}
// Each way in the top row, then a row down, among the axis's times, for `low` more.
const inRows = (ways, low) => [...ways.map((o) => ({ ...o, row: 0 })), ...ways.map((o) => ({ ...o, row: 1, cost: o.cost + low }))];

// The best way for every flag to go with none covering another: each takes one of its `ways`, and one that is `out`
// (a name in LEFT_OUT) is not drawn. Gives the way each took, in the flags' order. Answers are compared by how many
// flags of each kind they leave out, in LEFT_OUT's order; then, kind by kind, by `after`, so that of two of a kind
// the later is left out; and only then by cost. A flag with no `out` needs two ways no other flag can block, or
// there may be no answer.
function placeFlags(flags) {
  let best = null, least = null;
  // How many are out of each kind, then their `after` for each kind, then the cost: none of them ever goes down as
  // flags are added, so a part answer already no better than the best can be dropped.
  const took = [], score = new Array(2 * LEFT_OUT.length + 1).fill(0), COSTS = 2 * LEFT_OUT.length;
  const noBetter = () => { for (let k = 0; k < score.length; k++) if (score[k] !== least[k]) return score[k] > least[k]; return true; };
  const go = (i) => {
    if (least && noBetter()) return;
    if (i === flags.length) { best = [...took]; least = [...score]; return; }
    for (const o of flags[i].ways) {
      let more = o.cost ?? 0;
      for (const p of o.out ? [] : took) {
        if (p.out || p.row !== o.row) continue;
        if (o.lo < p.hi && p.lo < o.hi) { more = Infinity; break; }
        if (o.from < p.to && p.from < o.to) more += COST.tight;
      }
      if (more === Infinity) continue;
      const kind = o.out ? LEFT_OUT.indexOf(o.out) : -1, steps = kind < 0 ? [[COSTS, more]] : [[kind, 1], [LEFT_OUT.length + kind, o.after ?? 0]];
      for (const [k, by] of steps) score[k] += by;
      took.push(o);
      go(i + 1);
      took.pop();
      for (const [k, by] of steps) score[k] -= by;
    }
  };
  go(0);
  return best;
}

// The axis of cook mode's window: its times and its flags. lo: the window's first minute. width: in pixels.
// serves: the serving times; gone: those a fix would replace; fresh: those of `serves` that it proposes.
// No flag covers another, a time, or the end of the axis, and no two times touch, at any width.
export function cookAxisHTML(lo, width, { now = null, serves = [], gone = [], fresh = [] } = {}) {
  const span = BACK + AHEAD, hi = lo + span, inside = (m) => m >= lo && m <= hi, X = (m) => (m - lo) / span * width, pct = (m) => ((m - lo) / span * 100).toFixed(3) + '%';
  const lines = [...serves, ...gone, ...(now == null ? [] : [now])].filter(inside);
  // Now, out of view: its flag at that edge, a button that brings the window back.
  const side = now == null || inside(now) ? '' : now < lo ? 'l' : 'r', away = FLAG_PX.away;
  const edge = side === 'l' ? { from: 0, to: away.wide, lo: 0, hi: away.bare + FLAG_CLEAR } : { from: width - away.wide, to: width, lo: width - away.bare - FLAG_CLEAR, hi: width };
  // The flags of the courses as they stand and of the times a fix would replace share the top row, in time's order:
  // of two with no room side by side, the later goes a row down. A proposed time is a row down, left of its line
  // for choice, beside the old one, and in the top row before a flag is left out for it. Now in view is right of
  // its line, or left, or a row down.
  const tops = [...serves.filter((m) => !fresh.includes(m)).map((m) => ({ m, px: FLAG_PX.serve, key: 'day.serveFlag' })), ...gone.map((m) => ({ m, px: FLAG_PX.was, key: 'cook.wasFlag', gone: true }))]
    .filter((f) => inside(f.m)).sort((a, b) => a.m - b.m).map((f, i, all) => ({ ...f, after: all.length - 1 - i }));
  // Too near the axis's start to go left of its line, it may be pinned there instead.
  const n = X(now), size = FLAG_PX.now, pinned = { pole: n, from: 0, to: size.wide, lo: 0, hi: size.bare + FLAG_CLEAR, cost: COST.pin };
  const nowWays = [n + size.bare <= width && rightOf(n, size, n + size.wide > width ? COST.tight : 0), n >= size.bare ? leftOf(n, size, COST.nowLeft) : pinned].filter(Boolean);
  const wanted = [
    ...(side ? [{ kind: 'away', ways: [0, 1].map((row) => ({ ...edge, row, cost: row * COST.away })) }] : []),
    ...fresh.filter(inside).map((m) => sidesOf(X(m), FLAG_PX.serve, width, { right: COST.left, left: 0 })).map((ways, i) => ({ kind: 'serve', m: fresh.filter(inside)[i], key: 'day.serveFlag', fresh: true,
      ways: [...ways.map((o) => ({ ...o, row: 1 })), ...ways.map((o) => ({ ...o, row: 0, cost: o.cost + COST.freshTop })), { out: 'fresh' }] })),
    ...tops.map((f) => ({ ...f, kind: 'serve', ways: [...inRows(sidesOf(X(f.m), f.px, width), COST.low + f.after * COST.earlier), { out: f.gone ? 'was' : 'serve', after: f.after }] })),
    ...(now != null && inside(now) ? [{ kind: 'now', m: now, ways: [...inRows(nowWays, COST.nowLow), { out: 'now' }] }] : []),
  ];
  const shown = placeFlags(wanted).map((o, i) => ({ ...wanted[i], ...o })).filter((f) => !f.out);
  const flagHTML = (f) => (f.kind === 'away' ? `<button type="button" class="flag f-now away away-${side}${f.row ? ' low' : ''}" data-act="backnow" aria-label="${esc(t('cook.backToNow'))}">${esc(t('day.nowFlag'))}</button>`
    : `<span class="flag f-${f.kind}${f.gone ? ' gone' : ''}${f.row ? ' low' : ''}${f.left ? ' left' : ''}${f.pole == null ? '' : ' pin'}" style="left:${f.pole == null ? pct(f.m) : `${f.left ? 100 : 0}%;--pole:${f.pole.toFixed(1)}px`}">${f.kind === 'now' ? esc(t('day.nowFlag')) : timed(f.key, { at: f.m })}</span>`);
  // In the page: the courses' flags, now, the old times, the proposed ones, then the button.
  const order = (f) => (f.kind === 'away' ? 4 : f.kind === 'now' ? 1 : f.gone ? 2 : f.fresh ? 3 : 0);
  const flags = shown.map((f, i) => [order(f), f.m ?? 0, i, f]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(([, , , f]) => flagHTML(f));
  // The times are half an hour apart where that leaves TIME_CLEAR between two. On a shorter axis every other one is
  // left out, which keeps the full hours, and so on, as many as it takes. Of those, a time is left out beside any
  // line, and under any flag that is a row down, where the times are.
  let apart = 30;
  while (apart < span && apart / span * width < TIME_PX + TIME_CLEAR) apart *= 2;
  const near = TIME_GAP / width * span, under = shown.filter((f) => f.row), times = [];
  for (let m = Math.ceil(lo / apart) * apart; m <= hi; m += apart) {
    const hidden = lines.some((x) => Math.abs(x - m) < near) || under.some((f) => X(m) > f.from - TIME_GAP && X(m) < f.to + TIME_GAP);
    if (m - near >= lo && m + near <= hi && !hidden) times.push(timeHTML(m).replace('class="time"', `class="time" style="left:${pct(m)}"`));
  }
  return times.join('') + flags.join('');
}

/* ---------- the now column ---------- */

const band = (inner) => `<div class="ckband lateband">${badge('ask', { big: true })}${inner}</div>`;
const moreLate = (n) => band(`<span class="a">${esc(t('cook.moreLate', { n }))}</span>`);

// One late job: the full card, its stops with their words, or a one-line band, with their shapes only. The card
// says when it should have started, then what it will be late for (`stake`): neither is ever cut.
function lateHTML(l, P, card) {
  if (card) {
    return `<div class="latecard lateband"><div><p class="latehead">${badge('ask', { big: true })}<b class="ckcaps">${esc(t('day.late'))}</b></p><h3>${esc(l.name)}</h3><p class="d">${esc([l.says, l.stake, l.note].filter(Boolean).map(sentence).join(' '))}</p></div>${stopsOf(P, l.id, l.name, { words: true })}</div>`;
  }
  return band(`<b class="ckcaps">${esc(t('day.late'))}</b><span class="a">${esc(l.name)}</span>${stopsOf(P, l.id, l.name)}`);
}

// How many aren't confirmed: they're in the list, as its "To confirm" group, and so is the button for all of them.
const unconfirmedHTML = (n) => `<div class="band">${badge('ask', { big: true })}<b>${esc(t('toConfirm.column', { n }))}</b></div>`;

// The broken box, or Placido in its place. Its sentence opens the whole list. Of his two buttons the one that goes
// ahead is on the right, and second in the page, so that Tab reaches them in the order they are seen.
function brokenHTML(P, proposal) {
  const bad = problems(P);
  if (!bad.length) return '';
  if (!proposal) {
    return `<div class="fixbox">${badge('broken', { big: true })}<button type="button" class="row-btn problem" data-act="clashes"><b>${esc(bad[0].msg)}</b>${bad.length > 1 ? ` <span class="more">${esc(t('fix.more', { n: bad.length - 1 }))}</span>` : ''}</button>
      <button class="btn primary fixbtn" type="button" data-act="fixme">${esc(t('fix.button'))}</button></div>`;
  }
  const { head, rest } = proposal.said;
  const acts = proposal.kind === 'none' ? `<button class="btn secondary" type="button" data-act="fixno">${esc(t('fix.ok'))}</button>`
    : `<button class="btn secondary" type="button" data-act="fixno">${esc(t('fix.no'))}</button><button class="btn primary" type="button" data-act="fixdo">${esc(t('fix.do'))}</button>`;
  return `<div class="says" role="status">${BOT}<div class="bubble"><p class="head"><b>${esc(head)}</b></p>${rest ? `<p class="d">${esc(rest)}</p>` : ''}<div class="fixacts">${acts}</div></div></div>`;
}

// Everything timed that's still to come, and what's late or not confirmed.
const strip = (plan, P) => nextStrip(plan, P, { ahead: Infinity, only: (e) => e.id });
// What the planner adds for the kitchen: an oven or its grill on, off, up or down, its shelves, and washing up.
const isKitchen = (P, id) => P.extras.some((x) => x.id === id);

// A Next card. The first is the full card: its time, its name and one line of reason, then its stops with their words
// across its foot. The rest are the queue: the time over the name, and the stops as shapes on the right.
// at: its time, which fitColumn() reads to know how far the cards that show reach. tall: the height a held one keeps.
function cardHTML(c, P, full) {
  const attrs = `data-id="${esc(c.key)}" data-at="${c.at}"${c.tall ? ` style="height:${c.tall}px"` : ''}`, stops = stopsOf(P, c.id, c.name, { words: full });
  if (!full) return `<li class="ckq" ${attrs}><div>${timeHTML(c.at)}<h3>${esc(c.name)}</h3></div>${stops}</li>`;
  const reason = c.why ? `<p class="d why">${badge('ask')}<span>${esc(c.why)}</span></p>` : c.detail ? `<p class="d reason">${cuttable(c.detail)}</p>` : '';
  return `<li class="ckcard${c.stake ? ' stake' : ''}" ${attrs}><div>${timeHTML(c.at)}<h3>${esc(c.name)}</h3>${reason}</div>${stops}</li>`;
}

// What the cards and bands say about a thing, by its id: food first, then what to do.
function wording(plan, P) {
  const rows = new Map(planRows(plan, P).map((r) => [r.tick, r])), soon = new Map(P.reminders.map((r) => [r.id, r]));
  return (x) => {
    const r = rows.get(x.id), reminder = soon.get(x.id);
    if (reminder) return { name: reminder.text, detail: P.place.get(reminder.block.step.id) ? x.detail : '' };
    if (!r) return { name: x.text, detail: '' };
    if (x.finish) return { name: t(OUT[r.kind] || 'cook.outName', { name: r.food }), detail: r.detail };
    if (r.kind === 'wash') return { name: r.name, detail: r.sub };
    return { name: r.name, detail: r.detail, stat: r.stat, note: r.kind === 'job' ? r.sub : '' };
  };
}

// The Next cards, in order, and the kitchen jobs that have none. Cards go to food jobs: a step to start or to take
// out, a reminder, a job from the plan's own list. While any food job is coming, a kitchen job has no card: kitchen
// is those, each { id, at }, for the line under the queue. With no food job coming, kitchen jobs take the cards.
// The first card may be a job that's not confirmed, with its dotted stop chosen: it keeps that place whatever it is.
// key: a step may have two cards, one to start it and one to take it out: that one's stops show it going.
export function cookNext(plan, P) {
  const words = wording(plan, P), { line, next } = strip(plan, P), cards = [];
  if (line) {
    const w = words(line);
    cards.push({ key: line.id, id: line.id, at: line.at, name: w.name, stake: !!line.stake, why: line.stake ? stakeText(line.stake) : t('status.assumed.' + line.state) });
  }
  const food = next.filter((e) => !isKitchen(P, e.id));
  for (const e of food.length ? food : next) {
    const w = words(e), key = e.id + (e.finish ? ':out' : '');
    if (cards.length < MOST_CARDS && !cards.some((c) => c.key === key)) cards.push({ key, id: e.id, at: e.at, name: w.name, detail: w.detail });
  }
  const kitchen = food.length ? next.filter((e) => isKitchen(P, e.id) && !cards.some((c) => c.id === e.id)).map((e) => ({ id: e.id, at: e.at })) : [];
  return { cards, kitchen };
}
export const cookCards = (plan, P) => cookNext(plan, P).cards;

// The cards as they were when something was ticked (held), each as it is now if it's still a card, and otherwise as it
// was, with nothing at stake. Each is drawn with the stops it has now.
function heldCards(held, fresh) {
  return held.map((h) => {
    const same = fresh.find((c) => c.key === h.key);
    return same && !same.stake === !h.stake ? { ...same, tall: h.tall } : { ...h, stake: false, why: h.stake ? '' : h.why };
  });
}

// The line under the queue, for the kitchen jobs that have no card: how many, and when the first is. It opens a sheet
// of them. jobs: each { id, at }, soonest first. fitColumn() counts again, up to the last card that shows.
const kitchenSays = (jobs) => `<span>${timed('cook.kitchenLine', { n: jobs.length, at: jobs[0].at })}</span>${CHEVRON}`;
// held: { tall }, the height it keeps while it's held. Held with nothing left to count, it's a gap that height.
function kitchenHTML(jobs, upto, held = null) {
  const style = held?.tall ? ` style="height:${held.tall}px"` : '', shown = jobs.filter((j) => j.at <= upto);
  if (!shown.length) return held ? `<div class="ckgap ckmore" aria-hidden="true"${style}></div>` : '';
  return `<button type="button" class="row-btn ckmore" data-act="kitchensheet" data-jobs="${esc(JSON.stringify(jobs))}" data-upto="${upto}"${style}>${kitchenSays(shown)}</button>`;
}
// The jobs the line counts, as it's drawn: those due by the time of the last card that shows.
export const kitchenShown = (line) => (line?.dataset.jobs ? JSON.parse(line.dataset.jobs).filter((j) => j.at <= +line.dataset.upto) : []);

// The jobs for any time: those on the plan's own list with no time, until they're finished, and every step that
// could be started now and has no card. Each { key, id, name, mins, from, by, open }. open: what a tap on its name
// opens. cards: the Next cards.
export function cookAny(plan, P, cards = cookCards(plan, P)) {
  if (P.now == null) return [];
  return [
    ...P.jobs.filter((j) => j.any && j.state !== 'done').map((j) => ({ key: j.job.id, id: j.job.id, name: j.job.name, mins: +j.job.mins || 0, open: `data-act="row" data-id="${esc(j.job.id)}"` })),
    ...couldDo(plan, P).filter((b) => !cards.some((c) => c.id === b.step.id))
      .map((b) => ({ key: b.step.id, id: b.step.id, name: stepName(b), mins: b.dur, from: b.from, by: b.latest + b.dur, open: `data-act="bar" data-k="${esc(b.key)}"` })),
  ];
}

// A job for any time, in the panel: its name, which opens its sheet, one line of detail, and its stops with their words.
function anyHTML(a, P) {
  const mins = a.mins ? esc(t('next.mins', { n: a.mins })) + ' · ' : '';
  const when = a.from == null ? esc(t('cook.anytime')) : timed('cook.anyStep', { from: a.from, by: a.by });
  return `<li class="anycard" data-id="${esc(a.key)}"${a.tall ? ` style="height:${a.tall}px"` : ''}><div><h3><button type="button" class="row-btn anyopen" ${a.open}>${esc(a.name)}</button></h3><p class="d">${mins}${when}</p></div>${stopsOf(P, a.id, a.name, { words: true })}</li>`;
}

// "In the oven": the oven steps that are going and take OVEN_MINS or more, the one that finishes first on top, each
// { key, id, name, food, finish }. finish: from finishOf().
export function cookOvens(plan, P) {
  if (P.now == null) return [];
  const rows = new Map(planRows(plan, P).map((r) => [r.tick, r]));
  return P.blocks.filter((b) => b.step.kind === 'oven' && b.state === 'started' && b.dur >= OVEN_MINS && rows.has(b.step.id))
    .sort((a, b) => a.end - b.end).slice(0, MOST_OVENS)
    .map((b) => ({ key: 'oven ' + b.step.id, id: b.step.id, name: rows.get(b.step.id).name, food: b.unit.title, finish: finishOf(P, b.step.id) }));
}
// The cards as they were when something was tapped (held), each as it is now. One whose step is no longer going
// leaves a gap its height, and none comes in.
const heldOvens = (held, fresh) => held.map((h) => ({ ...(fresh.find((c) => c.key === h.key) || { ...h, gone: true }), tall: h.tall }));

// One "In the oven" card: the step, the two buttons with its finish time between them, and how that compares with
// the plan. The time and that line are read out when either changes. tall: the height a held one keeps.
function ovenHTML(c) {
  const attrs = `data-id="${esc(c.key)}"${c.tall ? ` style="height:${c.tall}px"` : ''}`;
  if (c.gone) return `<li class="ckgap" aria-hidden="true" ${attrs}></li>`;
  const compare = finishCompare(c.finish);
  return `<li class="ckoven" ${attrs}><h3>${esc(c.name)}</h3><p class="d">${esc(t('finish.label'))}</p><div class="finset">${finishStepper(c.id, c.finish, c.food)}</div>`
    + `<p class="d">${mono(compare)}</p><span class="vh" role="status">${hm(c.finish.at)}. ${esc(compare)}</span></li>`;
}

// Placido's question about a roast that will be ready early. said: his words, from saidOf(). Every answer is fine,
// so each is an outlined button; "Decide later" is a link under them, with what it does; with no answers, "OK".
function earlyHTML(said) {
  const answers = said.answers.map((a) => `<button type="button" class="btn secondary earlyans" data-act="early" data-which="${esc(a.which)}"><b>${mono(a.title)}</b><span class="d">${mono(a.line)}</span></button>`).join('');
  const later = said.later ? `<div class="earlylater"><button type="button" class="quiet" data-act="early" data-which="later">${esc(said.later.label)}</button><p class="d">${mono(said.later.line)}</p></div>` : '';
  const ok = said.ok ? `<div class="fixacts"><button class="btn secondary" type="button" data-act="early" data-which="ok">${esc(said.ok)}</button></div>` : '';
  return `<div class="says early" role="status">${BOT}<div class="bubble"><p class="head"><b>${mono(said.head)}</b></p><p class="d">${mono(said.facts)}</p>${answers}${later}${ok}</div></div>`;
}

// The status slot's blocks, from the top: the broken box or Placido, his question about a roast that will be ready
// early (asking: his words for it), the late jobs, the not-confirmed band. One late job
// with nothing broken has the full card; otherwise each has a band, two at most, and from a third the second band
// counts the rest. key: which block it is, to hold it by. lates: every late job, shown by itself or not.
export function cookSlot(plan, P, proposal = null, asking = null) {
  const words = wording(plan, P), { late, unticked, line } = strip(plan, P);
  const broken = brokenHTML(P, proposal), blocks = broken ? [{ key: 'broken', html: broken }] : [];
  if (asking) blocks.push({ key: 'early', html: earlyHTML(asking) });
  const lates = late.map((l) => {
    const w = words(l), need = lateForNeed(P, l.id);
    return { ...l, name: w.name, says: w.stat || t('status.momentLate', { at: l.at }), stake: need ? lateNeedText(need) : '', note: w.note };
  });
  for (const l of lates.slice(0, lates.length > 2 ? 1 : 2)) blocks.push({ key: 'late ' + l.id, late: l, card: !broken && !asking && lates.length === 1 });
  if (lates.length > 2) blocks.push({ key: 'more', n: lates.length - 1 });
  if (unticked.length > (line ? 1 : 0)) blocks.push({ key: 'unconfirmed', n: unticked.length });
  return { blocks, lates };
}

// The slot as it was when something was ticked (held), so that nothing in it moves under a finger. A late job that was
// there stays in its place and its shape, with the stops it has now. A block with nothing left to say leaves a gap its
// own height. What's new can't wait: the broken box comes in at the top, a newly late job under the late ones, and the
// not-confirmed band at the foot.
function heldSlot(held, { blocks, lates }) {
  const now = (key) => blocks.find((b) => b.key === key), was = (key) => held.some((h) => h.key === key);
  const shown = held.filter((h) => h.late), unshown = lates.filter((l) => !shown.some((h) => h.late.id === l.id));
  const kept = held.map((h) => {
    if (h.late) return { ...h, late: lates.find((l) => l.id === h.late.id) || { ...h.late, over: false } };
    if (h.key === 'more') return unshown.length ? { ...h, n: unshown.length } : { ...h, gone: true };
    if (h.key === 'unconfirmed') return now(h.key) ? { ...h, n: now(h.key).n } : { ...h, gone: true };
    return now(h.key) || { ...h, gone: true };
  });
  const added = was('more') || !unshown.length ? [] : !shown.length ? blocks.filter((b) => b.late || b.key === 'more')
    : shown.length === 1 && unshown.length === 1 ? [{ key: 'late ' + unshown[0].id, late: unshown[0], card: false }] : [{ key: 'more', n: unshown.length }];
  const foot = kept.findIndex((b) => b.key === 'unconfirmed');
  kept.splice(foot < 0 ? kept.length : foot, 0, ...added);
  if (!was('early') && now('early')) kept.unshift(now('early'));
  if (!was('broken') && now('broken')) kept.unshift(now('broken'));
  if (!was('unconfirmed') && now('unconfirmed')) kept.push(now('unconfirmed'));
  return kept;
}

// tall: the height a held block keeps. The broken box says what it has to, at whatever height that takes.
function slotHTML(b, P) {
  const html = b.gone ? '<div class="ckgap" aria-hidden="true"></div>' : b.html ?? (b.late ? lateHTML(b.late, P, b.card) : b.key === 'more' ? moreLate(b.n) : unconfirmedHTML(b.n));
  return html.replace('<div ', `<div data-id="${esc(b.key)}"${b.tall && (b.gone || !b.html) ? ` style="height:${b.tall}px"` : ''} `);
}

// awake: false once the browser has refused to keep the screen on. any: the any-time panel is open, over everything
// under the pages. held: what was there when something was ticked, each with its height (tall): the slot's blocks,
// the cards, the kitchen line ({ jobs, tall }, or null for none) and the jobs for any time. Until they're let go
// none of them comes or goes, so none moves under a finger.
export function columnHTML(plan, P, { proposal = null, shown = P.now, awake = true, held = null, any = false, asking = null } = {}) {
  const now = P.now, course = nextCourse(plan, now);
  const next = cookNext(plan, P), cards = held?.cards ? heldCards(held.cards, next.cards) : next.cards;
  const anytime = held?.any ?? cookAny(plan, P, next.cards);
  const pages = `<a href="#cook" aria-current="page">${esc(t('nav.cook'))}</a>${PAGES.map((p) => `<a href="#${p}">${esc(t('nav.' + p))}</a>`).join('')}`;
  // The way out, straight after the face. A rehearsal's line holds its tag too.
  const rehearsing = plan.rehearsalTime != null;
  const exit = `<a class="btn secondary ckexit" href="#plan">${esc(t('cook.exit'))}</a>`;
  const top = `<div class="cktop"><span class="cklogo">${BOT}</span>${exit}${rehearsing ? `<span class="rehearsal">${esc(t('cook.rehearsal'))}</span>` : ''}<span class="cc">${timeHTML(shown, 'colon')}</span></div>
    <div class="ckcontrols"><nav class="toggle ckpages" aria-label="${esc(t('nav.label'))}">${pages}</nav><button type="button" class="btn secondary" data-act="cookkey">${esc(t('key.button'))}</button></div>`;
  const notes = `${awake ? '' : `<p class="d asleep">${esc(t('cook.asleep'))}</p>`}
    ${now == null ? `<div class="notday"><p>${esc(plan.date ? t('cook.notToday', { date: dayShort(plan.date) }) : t('cook.notTodayNoDate'))}</p><div class="notdayacts"><button type="button" class="btn secondary" data-act="realtime">${esc(t('cook.rehearse'))}</button>${plan.date ? '' : `<button type="button" class="btn primary" data-act="today">${esc(t('cook.today'))}</button>`}</div></div>` : ''}`;
  const serve = course ? `<div class="ckserve"><b>${esc(t('moment.served', { course: course.name }))}</b>${timeHTML(toMin(course.servedAt))}</div>` : '';
  if (any) {
    return `${top}${notes}<section class="ckany" aria-labelledby="ckAnyTitle"><div class="ckanyhead"><h2 class="ckcaps" id="ckAnyTitle">${esc(t('cook.anyTitle'))}</h2><button type="button" class="btn secondary" data-act="anytime" aria-expanded="true">${esc(t('sheet.close'))}</button></div>
      <p class="d">${esc(t('cook.anyLead'))}</p>${anytime.length ? `<ol class="ckanylist">${anytime.map((a) => anyHTML(a, P)).join('')}</ol>` : ''}${serve}</section>`;
  }
  const live = cookSlot(plan, P, proposal, asking), slot = (held?.slot ? heldSlot(held.slot, live) : live.blocks).map((b) => slotHTML(b, P)).join('');
  const fresh = cookOvens(plan, P), ovens = held?.ovens ? heldOvens(held.ovens, fresh) : fresh;
  // Held, the line counts those of its jobs that are still to do, and no line comes where there was none.
  const upto = cards.at(-1)?.at ?? -Infinity, was = held?.cards ? held.kitchen : undefined;
  const kitchen = was === undefined ? kitchenHTML(next.kitchen, upto)
    : was ? kitchenHTML(was.jobs.filter((j) => findTickable(P, j.id)?.state === 'notStarted'), Infinity, was) : '';
  // Everything under the pages row is in one box: in two columns it is what scrolls when the column is too full.
  return `${top}<div class="ckscroll" id="ckScroll">${notes}
    ${slot ? `<div class="ckslot">${slot}</div>` : ''}
    ${ovens.length ? `<section class="ckovens"><h2 class="ckcaps">${esc(t('finish.heading'))}</h2><ol>${ovens.map(ovenHTML).join('')}</ol></section>` : ''}
    <section class="cknext" aria-live="polite"><h2 class="ckcaps">${esc(t('cook.next'))}</h2>${cards.length ? `<ol>${cards.map((c, i) => cardHTML(c, P, !i)).join('')}</ol>` : `<p class="ckdone">${esc(t('day.done'))}</p>`}</section>
    ${kitchen}
    ${anytime.length ? `<button type="button" class="btn secondary ckanybtn" data-act="anytime" aria-expanded="false"><span>${esc(t('cook.anyButton', { n: anytime.length }))}</span>${CHEVRON}</button>` : ''}
    ${serve}</div>`;
}

// What gives way when the column is full: the queue's cards from the last, down to one; then the kitchen line; then
// the "In the oven" cards, the second before the first; then the queue's last card. The full card and the "Any time"
// button never do. If that's not enough, words are cut to one line, in this order and only as far as
// they must be: the card's reason, its title, the late bands'. They are cut only where that makes everything fit:
// where it doesn't, none is, and the column scrolls. Returns how many pixels too tall it still is.
// The kitchen line counts its jobs up to the last card that shows, and goes when that's none of them.
// roomy: nothing has to give way. The any-time panel scrolls inside itself, so with it open nothing does either.
const TRIMS = ['trim-reason', 'trim-title', 'trim-late'];
// The top line: where it can't hold the face, the way out, the rehearsal's tag and the clock, the tag goes under it.
export function fitTop(col) {
  const top = col.querySelector('.cktop');
  if (!top) return;
  top.classList.remove('under');
  top.classList.toggle('under', top.scrollWidth > top.clientWidth);
}
export function fitColumn(col, roomy = false) {
  fitTop(col);
  col.classList.remove(...TRIMS);
  const cards = [...col.querySelectorAll('.ckcard, .ckq')], line = col.querySelector('.ckmore'), ovens = col.querySelector('.ckovens'), oven = [...col.querySelectorAll('.ckovens > ol > li')];
  for (const el of [...cards, ...oven, ...(line ? [line] : []), ...(ovens ? [ovens] : [])]) el.hidden = false;
  const count = () => {
    if (!line?.dataset.jobs) return;
    line.dataset.upto = cards.findLast((c) => !c.hidden)?.dataset.at ?? -Infinity;
    const jobs = kitchenShown(line);
    line.hidden = !jobs.length;
    if (jobs.length) line.innerHTML = kitchenSays(jobs);
  };
  count();
  if (roomy || col.querySelector('.ckany')) return 0;
  // Measured in the box that scrolls, from its last block to its foot, wherever it is scrolled to.
  const box = col.querySelector('.ckscroll'), foot = parseFloat(getComputedStyle(box).paddingBottom);
  const over = () => Math.ceil([...box.children].findLast((e) => !e.hidden).getBoundingClientRect().bottom - (box.getBoundingClientRect().bottom - foot) + box.scrollTop - 0.5);
  for (let n = cards.length - 1; n > 1 && over() > 0; n--) { cards[n].hidden = true; count(); }
  if (line && over() > 0) line.hidden = true;
  for (let n = oven.length - 1; n >= 0 && over() > 0; n--) { oven[n].hidden = true; ovens.hidden = !n; }
  if (cards.length > 1 && over() > 0) { cards[1].hidden = true; count(); if (line) line.hidden = true; }
  for (const trim of TRIMS) if (over() > 0) col.classList.add(trim);
  if (over() > 0) col.classList.remove(...TRIMS);
  return Math.max(0, over());
}

/* ---------- the day ---------- */

export const nextCourse = (plan, now) => plan.courses.filter((c) => toMin(c.servedAt) != null && (now == null || toMin(c.servedAt) >= now))
  .sort((a, b) => toMin(a.servedAt) - toMin(b.servedAt))[0] || null;

const isDone = (r) => r.state === 'done';

// When the plan expects each row, by id: dueTimes(), and each reminder's time. A fix that's only proposed places
// the rows by these, from the plan as it was.
const placesOf = (P) => new Map([...dueTimes(P), ...P.reminders.map((r) => [r.id, r.due])]);

// The day's rows, and which of them are folded away. First the "To confirm" group (grouped): on the day itself, every
// row that's not confirmed, in time order, in view until someone confirms or answers it. Then the rest, in the order
// of the plan's times. Only what's finished and confirmed folds.
// hold: a Map of id to row, the list as it was when something was ticked: until it's let go nothing moves, folds or
// changes group, and what the plan no longer needs, such as heating an oven that's now on already, stays with its
// stops off. showing: the fold is open.
// before: the plan and P from before a fix that's only proposed. They set the order, so that previewing it moves no row.
export function cookRows(plan, P, { hold = null, showing = false, before = null } = {}) {
  const rows = [...planRows(plan, P).filter((r) => r.tick), ...reminderRows(P)];
  const spots = new Map([...(hold?.keys() || [])].map((id, i) => [id, i])), old = before && placesOf(before.P);
  const place = (r) => old?.get(r.tick) ?? r.due;
  const still = new Set(rows.map((r) => r.tick));
  for (const [id, r] of hold || []) if (!still.has(id)) rows.push({ ...r, gone: true });
  for (const r of rows) r.grouped = hold ? !!hold.get(r.tick)?.grouped : !!r.unconfirmed;
  const spot = (r) => spots.get(r.tick) ?? spots.size;
  // By name at the same time, because the order they come in changes with what's ticked; but an oven's shelves
  // row comes before its turn up or down. Two of one name, as a food's part and its finishing steps can be, go by id.
  const named = (r) => (r.kind === 'setup' ? r.title + ': 0' : r.kind === 'heat' ? r.title + ': 1' : r.name);
  rows.sort((a, b) => spot(a) - spot(b) || b.grouped - a.grouped || place(a) - place(b) || named(a).localeCompare(named(b)) || String(a.tick).localeCompare(String(b.tick)));
  const folds = (r) => isDone(r) && !r.unconfirmed && !r.grouped && !hold?.has(r.tick);
  return { rows: showing ? rows : rows.filter((r) => !folds(r)), folded: rows.filter(folds) };
}

const IN_OVEN = new Set(['oven', 'grill', 'microwave']);
const OUT = { grill: 'cook.outGrill', microwave: 'cook.outMicrowave' };

// What's under a row's title: one line, about its one status if it has one. A row in the "To confirm" group says
// what any row does: its header and its dotted stop say the rest. A time someone gave is marked (WHEN), to be the
// link that changes it, and so is the time an oven step that's going will be ready (READY).
function lineOf(r, status, { was, stays, oven }) {
  if (was != null) return t('cook.was', { at: was }) + (oven ? ' · ' + r.detail : '');
  if (status === 'late' || (status === 'unconfirmed' && !r.grouped) || (status === 'broken' && !stays)) return statusText(r, status);
  const started = r.said?.state === 'started' && !stays ? t('cook.startedAt', { at: r.said.at }, WHEN) : '';
  if (r.state === 'done') return r.unconfirmed ? [started, r.detail].filter(Boolean).join(' · ') : r.said ? t('status.done', { at: r.said.at }, WHEN) : r.stat;
  if (r.state === 'started' && r.finish && !stays) return [readyText(r.finish, { started: !!started, time: WHEN, ready: READY }), r.finish.set ? '' : r.detail].filter(Boolean).join(' · ');
  if (r.state === 'started') {
    const ends = t(IN_OVEN.has(r.kind) ? 'cook.outAt' : 'cook.doneAt', { at: r.end });
    return [started, started ? ends.toLowerCase() : ends, stays ? t('cook.stays') : r.kind === 'rest' || r.kind === 'handsOn' || r.kind === 'job' ? '' : r.detail].filter(Boolean).join(' · ');
  }
  return r.detail;
}

// A row's line of detail. Its links come first and are never cut: a time someone gave, which changes it, and the
// time an oven step will be ready, which sets it, each with room around it to tap. The rest may be cut to the line.
// With a finish time set the line says the plan's time too, and nothing else: that is never cut, and where the two
// don't fit on a line it goes under (`two`), without the dot that parts them (`dot`).
const twoLines = (r) => !!r.finish?.set && r.state === 'started';
function detailHTML(says, r) {
  const end = Math.max(says.lastIndexOf('\u0002'), says.lastIndexOf('\u0004')) + 1, lead = says.slice(0, end), rest = says.slice(end);
  const link = lead && `<span class="keep">${readyLink(whenLink(esc(lead), r.tick, r.said ? t('when.' + r.said.state, { at: r.said.at }) : ''), r.tick, r.finish?.at)}${rest.startsWith(' ') ? ' ' : ''}</span>`;
  if (link && twoLines(r)) return `${link.replace(/ <\/span>$/, '</span>')}<span class="keep"><span class="dot"> · </span>${esc(rest.trim().replace(/^· /, ''))}</span>`;
  return link + (rest.trim() ? cuttable(rest.trimStart()) : '');
}

// before: see cookRows(). due: when what a fix moved was due before it, while it can be undone. width: the axis,
// in pixels. undo: the Undo line or the "when" line, which takes the last line's place. when: the id of the job the
// "when" line is about. start: the minute the window starts at once it has been dragged; null where it opens.
// Also gives the window it drew: lo, its first minute, and min and max, the least and the most that can be.
export function cookDayHTML(plan, P, { hold = null, showing = false, before = null, due = null, width = 480, undo = '', when = null, start = null } = {}) {
  const now = P.now, old = before ? dueTimes(before.P) : due && new Map(Object.entries(due));
  const { rows, folded } = cookRows(plan, P, { hold, showing, before });
  const served = plan.courses.map((c) => toMin(c.servedAt)).filter((m) => m != null);
  const from = now ?? Math.min(...rows.map((r) => r.due), ...served);
  const home = (Number.isFinite(from) ? from : 12 * 60) - BACK, span = BACK + AHEAD;
  // It goes as far as the day's first row and its last end or course, each with the margin, and always as far as
  // where it opens.
  const every = [...rows, ...folded];
  const min = Math.min(home, ...every.map((r) => (r.start ?? r.due) - BACK)), max = Math.max(home, Math.max(...every.map((r) => r.end ?? r.due), ...served) + BACK - span);
  const lo = start == null ? home : Math.max(min, Math.min(max, start)), hi = lo + span;
  const at = (m) => (m - lo) / span * 100, pct = (m) => at(m).toFixed(3) + '%', inside = (m) => m >= lo && m <= hi;
  const places = before && new Map(planRows(before.plan, before.P).map((r) => [r.tick, r]));
  // Half a reminder's mark, as a share of the track.
  const half = MARK_PX / 2 / width * 100;

  // The row's title opens its sheet from anywhere on the row; its stops and its time link sit above that.
  const rowHTML = (r) => {
    const status = rowStatus(r, now), then = old?.get(r.tick), toConfirm = r.grouped && r.unconfirmed;
    const was = r.state === 'notStarted' && !r.late && then != null && then !== r.due ? then : null;
    const stays = !!before && r.state === 'started';
    const says = lineOf(r, status, { was, stays, oven: IN_OVEN.has(r.kind) && !!places && places.get(r.tick)?.detail !== r.detail });
    const cut = [r.start < lo && r.end > lo ? ' cut-l' : '', r.end > hi && r.start < hi ? ' cut-r' : ''].join('');
    const act = r.key ? `data-act="bar" data-k="${esc(r.key)}"` : `data-act="row" data-id="${esc(r.tick)}"`;
    // A reminder's mark is the dot it has on its step's bar, at its time. At either end of the window it is drawn
    // whole, just inside the track. With its time outside the window it has none: part of one would show at an edge.
    const bar = r.kind === 'reminder' ? (inside(r.due) ? `<i class="mk-ck" style="left:${Math.max(half, Math.min(100 - half, at(r.due))).toFixed(3)}%"></i>` : '') : barHTML(r, pct, span, lo, before && was != null ? places.get(r.tick)?.start : null);
    return `<li class="ckrow k-${r.kind}${status ? ' s-' + status : ''}${toConfirm ? ' toconfirm' : ''}${when === r.tick ? ' s-when' : ''}" data-id="${esc(r.tick)}" data-due="${r.due}"${hold?.get(r.tick)?.tall ? ` style="height:${hold.get(r.tick).tall}px"` : ''}>`
      + `${stopsHTML({ ...r, id: r.tick }, r.name, r.gone ? null : now)}${timeHTML(r.due)}`
      + `<div class="ckmain"><span class="cklabel"><button type="button" class="row-btn ckopen" ${act}><span class="cktitle">${toConfirm ? '' : rowBadge(status)}${esc(r.name)}</span></button>`
      + `${says ? `<span class="d${says.includes('\u0004') && twoLines(r) ? ' two' : ''}">${detailHTML(says, r)}</span>` : ''}</span>`
      + `<span class="dtrack${cut}">${bar}</span></div></li>`;
  };
  // Each list has a name of its own, so that a redraw changes its rows and never swaps the whole list, which would
  // lose the place it's scrolled to.
  const list = (some, id, cls = '') => (some.length ? `<ol id="${id}" class="cklist${cls}">${some.map(rowHTML).join('')}</ol>` : '');

  // The "To confirm" group: its header counts every job that's not confirmed, since the first of them was due, and has
  // the one button for them all. While the list is held the header keeps its place, with nothing left to say.
  const group = rows.filter((r) => r.grouped), open = rows.filter((r) => r.unconfirmed && !r.gone);
  const head = !group.length ? '' : !open.length ? '<div id="ckGroup" class="ckgroup" aria-hidden="true"></div>'
    : `<div id="ckGroup" class="ckgroup">${badge('ask', { big: true })}<b>${timed('toConfirm.head', { n: open.length, at: Math.min(...open.map((r) => r.due)) })}</b>`
      + `<button type="button" class="btn secondary" data-act="confirmall">${esc(t('toConfirm.all', { n: open.length }))}</button></div>`;

  const fold = folded.length ? `<button type="button" class="row-btn ckfold" data-act="fold" aria-expanded="${showing}">${markHTML('done')}<b>${esc(t('cook.folded', { n: folded.length }))}</b><span>${esc(t(showing ? 'cook.hide' : 'cook.show'))}</span></button>` : '';

  const times = (p) => [...new Set(p.courses.map((c) => toMin(c.servedAt)).filter((m) => m != null && inside(m)))];
  const serves = times(plan), gone = before ? times(before.plan).filter((m) => !serves.includes(m)) : [], fresh = before ? serves.filter((m) => !times(before.plan).includes(m)) : [];
  const standing = serves.filter((m) => !fresh.includes(m));
  const line = (kind, m) => (inside(m) ? `<div class="vl ${kind}" style="left:${pct(m)}"></div>` : '');
  const lines = standing.concat(fresh).map((m) => line('serve', m)).join('') + gone.map((m) => line('serve gone', m)).join('') + (now == null ? '' : line('now', now));

  const course = nextCourse(plan, now), left = [...planRows(plan, P), ...reminderRows(P)].filter((r) => r.tick && !isDone(r) && (!course || r.due < toMin(course.servedAt))).length;
  const last = undo || `<span class="togo">${esc(course ? t(left ? 'cook.toGo' : 'cook.noneToGo', { n: left, course: course.name }) : t('cook.toGoEnd', { n: left }))}</span>`;
  // The axis takes the focus, for Left and Right to move the window. The rows are in one box, which the day's
  // lines take their height from. It has an id so that a redraw keeps it whatever comes first inside it: without
  // one, patch() goes by that, and rebuilds every row when the fold or the group's header comes or goes.
  return { lo, min, max, head: `<h1 class="ckplan">${esc(plan.name)}</h1><div class="ax" id="cookAxis" tabindex="0" role="group" aria-label="${esc(t('cook.axisName'))}">${cookAxisHTML(lo, width, { now, serves, gone, fresh })}</div>`, rows: `<div id="ckAll" class="ckall">${fold}${head}${list(group, 'ckToConfirm', ' toconfirm')}${list(rows.filter((r) => !r.grouped), 'ckRows')}<div class="vlines">${lines}</div></div>`, last };
}
