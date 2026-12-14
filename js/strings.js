// Every piece of interface text, keyed. {name} is filled in; {name|time} shows minutes as HH:MM,
// {name|lower} lowercases. A { one, other } entry picks by the number in {n}.
import { hm } from './model/time.js';

export const STRINGS = {
  'unit.finish': '{item}: finish',
  'unit.partOf': '{part} (for {item})',

  'needs.roastingTin': 'Roasting tin',
  'needs.tinOrTray': 'Tin or tray',
  'needs.bakingTray': 'Baking tray',
  'needs.ovenproofDish': 'Ovenproof dish',
  'needs.casserole': 'Casserole',
  'needs.plates': 'Plates',
  'needs.any': 'Anything ovenproof',

  'step.handsOn': 'Prep',
  'step.oven': 'Roast',
  'step.hob': 'On the hob',
  'step.rest': 'Leave it',
  'step.thisStep': 'this step',

  'temp.fan': '{t}°C fan',
  'temp.plain': '{t}°C',
  'temp.conventional': '{c}°C (conventional; recipe says {t}°C fan)',
  'where.shelf': '{oven}, {shelf|lower}',
  'where.undecided': 'oven to be decided',

  'issue.handsCrowded': 'More hands-on jobs at {at|time} than {cooks} you can count on: {list}',
  'issue.cooks': { one: 'the 1 cook', other: 'the {n} cooks' },
  'issue.handsShort': 'Not enough hands for {unit}: {step|lower} between {from|time} and {to|time}',
  'issue.noSlack': '{unit}: {step|lower} has no slack left. It has to start at {at|time} to fit around other hands-on jobs.',
  'issue.notReady': '{item} won’t be ready until {ready|time}. It’s needed at {serve|time}.',
  'issue.stepLate': '{unit}: {step|lower} should have started at {at|time}',
  'issue.jobLate': '{job} should have started at {at|time}',
  'issue.microwave': '{unit} is pinned to the {oven}, which can\'t roast',
  'issue.nowhere': 'Nowhere fits {unit}: no {oven} shelf has room for a {kit}{height}',
  'issue.nowhereOven': 'oven',
  'issue.nowhereTin': 'tin',
  'issue.nowhereKit': '{needs|lower} ({size} or bigger)',
  'issue.nowhereHeight': ' and {cm} cm of headroom',
  'issue.noCrisp': '{unit} won\'t crisp much on the {shelf|lower} of the {oven}',
  'issue.noHobZone': '{unit}: pick a hob zone',
  'issue.heldTooLong': '{unit} is ready {early} mins before it\'s needed but only holds {hold}',
  'issue.tempClash': '{oven}: {a} at {ta}°C and {b} at {tb}°C overlap {from|time}–{to|time}',
  'issue.tempCompromise': '{oven}: {a} ({ta}°C) and {b} ({tb}°C) share {from|time}–{to|time}; a compromise temperature should do',
  'issue.shelfFull': '{oven}, {shelf|lower}: {list} don\'t fit side by side at {at|time}',
  'issue.shelfFullItem': '{unit} ({kit|lower})',
  'issue.hobClash': 'Hob clash {from|time}–{to|time}: {a} ({hobA}) and {b} ({hobB})',
  'issue.kitTwice': 'The {kit|lower} is needed in two places {from|time}–{to|time}: {a} and {b}',
  'issue.washShort': 'Only {gap} mins to wash the {kit|lower} between {a} and {b}',

  'event.ovenOn': 'Turn the {oven} on to {temp}',
  'event.ovenUp': 'Turn the {oven} up to {temp}',
  'event.ovenDown': 'Turn the {oven} down to {temp}',
  'event.ovenOff': 'Turn the {oven} off',
  'event.wash': 'Wash the {kit|lower}',
  'event.washDetail': 'Out of {a}, needed for {b} at {at|time}',

  'moment.step': '{unit}: {step|lower}',
  'moment.ovenIn': '{unit} into the {where}',
  'moment.ovenInDetail': '{temp} · {kit|lower} · {mins} mins',
  'moment.ovenOut': '{unit} out of the {oven}',
  'moment.mins': '{mins} mins',
  'moment.noHob': 'hob?',
  'moment.reminder': '{label}: {unit}',
  'moment.reminderDefault': 'Check',
  'moment.job': 'done by {by}',
  'moment.served': '{course} on the table',

  'fix.push': 'Serve the {course|lower} at {at}, not {old}.',
  'fix.pushOther': ' {course} moves to {at}.',
  'fix.pushMoved': '{unit} {verb} in the {oven} instead.',
  'fix.verbSingular': 'goes',
  'fix.verbPlural': 'go',
  'fix.pushFits': ' Everything else fits.',
  'fix.pushNone': 'Placido can’t find a fix, even moving serving back three hours. This one needs a human.',
  'fix.shift': 'Have {unit} ready {mins} mins earlier (it holds {hold}).',
  'fix.shiftLeft': { one: ' That still leaves 1 clash.', other: ' That still leaves {n} clashes.' },
  'fix.shiftFits': ' Everything else fits.',
  'fix.none': 'Placido can’t find a single change that fixes this. Try moving something to the hob, letting it hold longer, unpinning, or checking the sizes in Kitchen.',

  'store.futureSchema': 'This file was saved by a newer version of Mise en Placid (schema {found}; this version reads up to {known}). Nothing was loaded.',
  'store.notAPlan': 'This doesn’t look like a Mise en Placid file. Nothing was loaded.',
  'store.badJson': 'This isn’t readable as a saved plan: {why}. Nothing was loaded.',

  'skeleton.plan': 'New plan',
  'skeleton.course': 'Main',
  'skeleton.item': 'Roast potatoes',
  'skeleton.peel': 'Peel and cut',
  'skeleton.parboil': 'Parboil',
  'skeleton.steamDry': 'Steam-dry',
  'skeleton.roast': 'Roast',
  'skeleton.shake': 'Shake',
  'skeleton.table': 'Lay the table',
  'skeleton.kitchen': 'My kitchen',
  'skeleton.oven': 'Oven',
  'skeleton.upper': 'Upper shelf',
  'skeleton.lower': 'Lower shelf',
  'skeleton.zone': 'Zone {n}',
  'skeleton.kitLarge': 'Large roasting tin',
  'skeleton.kitMedium': 'Medium roasting tin',
  'skeleton.kitBaking': 'Baking tray',
  'skeleton.kitBigPan': 'Big saucepan',
  'skeleton.kitMedPan': 'Medium saucepan',
};

const FILTERS = { time: hm, lower: (v) => String(v).toLowerCase() };

export function t(key, vars = {}) {
  let s = STRINGS[key];
  if (s == null) throw new Error(`No string for "${key}"`);
  if (typeof s === 'object') s = vars.n === 1 ? s.one : s.other;
  return s.replace(/\{(\w+)(?:\|(\w+))?\}/g, (_, name, filter) => {
    const v = vars[name];
    if (v == null) throw new Error(`String "${key}" needs {${name}}`);
    return filter ? FILTERS[filter](v) : String(v);
  });
}
