// Every piece of interface text, keyed. {name} is filled in; {name|time} shows minutes as HH:MM,
// {name|lower} lowercases. {name|within} is for a kit, shelf or setup name inside a line: see within(). A { one, other } entry picks by the number in {n}.
import { hm } from './model/time.js';

export const STRINGS = {
  'app.name': 'Mise en Placid',
  'app.sub': 'When do the potatoes go in?',
  'app.wordmarkA': 'Mise en',
  'app.wordmarkB': 'placid',
  'welcome.hello': 'Hello, I’m Placido.',
  'welcome.lead': 'Give me a kitchen, a menu and a time to eat. I’ll work out what goes in which oven, on which shelf, in which tin, and when.',
  'welcome.kitchen': 'Describe the kitchen',
  'welcome.kitchenNote': 'Ovens, shelves and tins. Only needed once.',
  'welcome.menu': 'Write the menu',
  'welcome.menuNote': 'Each food, and the steps to cook it',
  'welcome.plan': 'See the plan',
  'welcome.planNote': 'Rehearse it, then cook from it',
  'welcome.load': 'Load a saved plan',
  'welcome.example': 'Look at an example',
  'welcome.home': 'On an iPad? Put this on the Home Screen first.',
  'welcome.homeHow': 'Share, then Add to Home Screen. Plans made in a browser tab stay in that tab.',
  'nav.label': 'Views',
  'nav.plan': 'Plan',
  'nav.food': 'Food',
  'nav.kitchen': 'Kitchen',
  'nav.backup': 'Back up',

  'clock.real': 'Real time',
  'clock.onday': 'today’s the day', // temporary
  'clock.notday': 'not this plan’s day · slide to rehearse',
  'clock.rehearse': 'Rehearse',
  'clock.useReal': 'Use real time',
  'clock.back5': '−5 min',
  'clock.on5': '+5 min',
  'clock.slider': 'The time in the rehearsal',

  'cook.start': 'Start cooking',
  'cook.exit': 'Exit cook mode',
  'cook.rehearsal': 'Rehearsal',
  'cook.next': 'Next',
  'cook.asleep': 'The screen may go dark. This browser won’t keep it on.', // temporary
  'cook.notToday': 'Not today. This plan is for {date}.',
  'cook.notTodayNoDate': 'This plan has no date yet. Give it one on Plan to cook from it.', // temporary
  'cook.rehearse': 'Rehearse it',
  'cook.moreLate': 'and {n} more late',
  'cook.anytime': 'any time', // temporary
  'cook.folded': '{n} done',
  'cook.show': 'Show',
  'cook.hide': 'Hide',
  'cook.toGo': '{n} to go before the {course|lower} goes out',
  'cook.noneToGo': 'Nothing left to do before the {course|lower} goes out', // temporary
  'cook.toGoEnd': '{n} to go', // temporary
  'cook.was': 'Was {at|time}',
  'cook.wasFlag': 'was {at|time}',
  'cook.stays': 'stays where it is',
  'cook.startedAt': 'Started {at|time}',
  'cook.outAt': 'Out at {at|time}',
  'cook.doneAt': 'Done at {at|time}',
  'cook.outName': '{name}: out of the oven', // temporary
  'cook.outGrill': '{name}: out from under the grill', // temporary
  'cook.outMicrowave': '{name}: out of the microwave', // temporary
  'cook.ovenDetail': '{where} · {temp} · {kit|within}',
  'cook.ovenNowhere': 'No shelf fits yet', // temporary
  'cook.grillDetail': '{where} · grill · {kit|within}', // temporary
  'cook.grillNowhere': 'Nowhere to grill yet', // temporary
  'cook.microwaveNowhere': 'No microwave yet', // temporary
  'cook.jobDetail': 'Done by {by|time}',
  'cook.restDetail': 'Until {at|time}',
  'cook.handsDetail': 'Hands-on',
  'cook.ovenName': '{oven}: {what}',
  'cook.washFor': 'Needed for {b} at {at|time}',
  'cook.goesIn': '{unit} goes in at {at|time}',
  'cook.goIn': '{unit} go in at {at|time}',
  'cook.clashes': { one: '1 thing is broken', other: '{n} things are broken' }, // temporary

  'meal.meal': 'Meal name',
  'meal.rename': 'Rename this meal',
  'meal.switch': 'Switch meal',
  'meal.placeholder': 'Name this meal',
  'meal.giveDate': 'Give it a date',
  'meal.dateChange': '{date}: change the date',

  'day.zoomLabel': 'How much time to show',
  'day.near': 'Next 4 hours',
  'day.all': 'Whole day',
  'day.orderLabel': 'Order',
  'day.byTime': 'Order by time',
  'day.byOven': 'Order by oven',
  'day.anytime': 'Any time:',
  'day.anyTime': 'any time',
  'day.could': 'Could do now',
  'day.by': 'by {at|time}',
  'day.from': 'from {at|time}',
  'day.done': 'Nothing left to do but eat.',
  'day.late': 'Late',
  'day.moreLate': 'and {n} more running late',
  'day.unconfirmed': { one: '1 not confirmed', other: '{n} not confirmed' },
  'day.assumed.started': 'not confirmed, taken as started', // temporary
  'day.assumed.done': 'not confirmed, taken as done', // temporary
  'day.off': 'The ticks work on the day, {date}, or in a rehearsal.', // temporary
  'day.offNoDate': 'The ticks work in a rehearsal, or on the day once the plan has a date.', // temporary
  'day.nowFlag': 'now',
  'day.serveFlag': 'serve {at|time}',
  'day.hob': 'Hob',
  'day.clashes': { one: '1 clash: see Food', other: '{n} clashes: see Food' }, // temporary: wording from SPEC.md, not the prototype
  'day.clash': 'Broken', // temporary
  'day.worth': 'Worth a look',
  'day.tickLabel': '{title}: {state}. Change',
  'day.state.notStarted': 'not started',
  'day.state.started': 'started',
  'day.state.done': 'done',
  'day.ovenSub': '{step} · {where} · {temp} · {kit|within}',
  'day.ovenNowhere': '{step} · no shelf fits yet',
  'day.stepSub': '{step} · {where}', // temporary
  'day.hobSub': '{step} · {hob}{kit}',
  'day.turnOn': 'Turn on to {temp}',
  'day.turnUp': 'Turn up to {temp}',
  'day.turnDown': 'Turn down to {temp}',
  'day.turnOff': 'Turn off',
  'day.grillOn': 'Turn the grill on', // temporary
  'day.setupSet': 'Set the shelves to {setup|within}', // temporary
  'day.setupMove': 'Move the shelves to {setup|within}', // temporary
  'day.tempShort': '{t}°C',
  'sheet.rowDetail': '{what} · {from|time}–{to|time}',
  'lane.off': 'off',
  'lane.grill': 'grill',
  'lane.move': 'Move the shelves',
  'lane.ovens': 'Ovens',
  'lane.hand': 'By hand',
  'lane.rest': 'Resting',
  'lane.fromTo': '{from|time} to {to|time}',
  'lane.ovenSheet': '{oven}: its shelves and heat',
  'lane.ovenNothing': 'Nothing to set or turn here.',
  'day.tempShortConventional': '{c}°C ({t}°C fan)',
  'status.momentLate': 'Should have been done at {at|time}', // temporary
  'status.late': 'Should have started {at|time}',
  'status.overdue': 'Started {from|time} · should be {verb} by {at|time}',
  'status.overdueBy': { one: 'Overdue 1 min', other: 'Overdue {n} mins' },
  'status.assumed.started': 'Not confirmed · taken as started',
  'status.assumed.done': 'Not confirmed · taken as done',
  'status.started': 'Started {from|time} · {verb} at {at|time}',
  'status.done': 'Done {at|time}',
  'status.out': 'out',
  'status.doneVerb': 'done',
  'next.momentLate': 'should have been done at {at|time}', // temporary
  'next.tickLabel': 'Tick: {title}', // temporary
  'next.late': 'should have started {at|time}',
  'next.overdue': 'should be {verb} by {at|time}',
  'next.stake': 'If it hasn’t started, the {course|lower} will be {late} late.',
  'next.spare': 'If it hasn’t started, there’s {spare} before the {course|lower} is late.', // temporary
  'next.spareNone': 'If it hasn’t started, start it now or the {course|lower} will be late.', // temporary
  'next.spareLater': 'If it hasn’t started, there’s {spare} before the {course|lower} is later still.', // temporary
  'next.spareLaterNone': 'If it hasn’t started, start it now or the {course|lower} will be later still.', // temporary
  'next.mins': { one: '1 min', other: '{n} mins' },
  'next.hours': { one: '1 hour', other: '{n} hours' }, // temporary
  'next.hoursMins': '{hours} {mins}', // temporary

  'used.title': 'Kit used',
  'used.lead': 'Everything this plan cooks in, in order of first use. Cooking somewhere else? Pack these.',

  'key.button': 'Key',
  'key.bars': 'Bars', // temporary
  'key.marks': 'Marks on bars', // temporary
  'key.states': 'Ticks and rows', // temporary
  'key.lines': 'Lines', // temporary
  'key.oven': 'In the oven',
  'key.grill': 'Under the grill', // temporary
  'key.microwave': 'In the microwave', // temporary
  'key.heat': 'Oven heating up, or changing temperature', // temporary
  'key.setup': 'Oven shelves to set or move', // temporary
  'key.off': 'Oven off', // temporary
  'key.hob': 'On the hob',
  'key.hands': 'Hands-on: prep, peel, toss',
  'key.rest': 'Resting or waiting',
  'key.wash': 'Wash kit before its next use',
  'key.task': 'Table and drinks jobs',
  'key.serveDot': 'A course goes on the table',
  'key.over': 'Running past serving', // temporary
  'key.inOut': 'In at the arrow, out at the square', // temporary
  'key.check': 'Baste, turn or stir: tap the row',
  'key.early': 'Can be done early: any time from where the line starts',
  'key.tick.notStarted': 'Not started: tap when it starts', // temporary
  'key.tick.started': 'Under way: tap when it’s done', // temporary
  'key.tick.done': 'Done',
  'key.assumed.started': 'Not confirmed, so taken as started: tap to answer', // temporary
  'key.assumed.done': 'Not confirmed, so taken as done: tap to answer', // temporary
  'key.tick.off': 'Not the day itself, so ticks are off', // temporary
  'key.broken': 'Something’s broken: ask Placido to fix it',
  'key.brokenRow': 'The edge of a row that’s broken', // temporary
  'key.worth': 'Not confirmed, or worth a look', // temporary
  'key.late': 'Late: someone says it hasn’t started, or is still going', // temporary
  'key.underWay': 'The edge of a row that’s under way', // temporary
  'key.fine': 'Fine', // temporary
  'key.now': 'Now',
  'key.serve': 'When a course is served', // temporary

  'sheet.close': 'Close',
  'sheet.oven': 'Oven',
  'sheet.temp': 'Temperature',
  'sheet.kit': 'Kit',
  'sheet.grill': 'Grill', // temporary
  'sheet.microwave': 'Microwave', // temporary
  'sheet.power': 'Power', // temporary
  'sheet.placido': 'Placido decides',
  'sheet.pinned': 'pinned',
  'sheet.hob': 'Which hob?',
  'sheet.pan': 'Pan',
  'sheet.panNone': 'None',
  'sheet.ready': 'Ready at {at|time}',
  'sheet.early': '({e} mins before it’s needed; it holds {h})',
  'sheet.jit': '(just in time)',
  'sheet.ahead': 'Made ahead',
  'sheet.find': 'Find it',
  'sheet.serve': 'Serve in',
  'sheet.note': 'Note',
  'sheet.recipe': 'Recipe',
  'sheet.checks': 'Reminders:',
  'sheet.checkAt': '{label} at {at|time}',
  'sheet.ok': 'No clashes here',
  'sheet.pin': 'Keep it here',
  'sheet.e15': '15 mins earlier',
  'sheet.e5': '5 earlier',
  'sheet.l5': '5 later',
  'sheet.l15': '15 later',
  'tick.done': 'This is done.',
  'tick.keep': 'Keep it done',
  'tick.started': 'Still going',
  'tick.todo': 'Not started',
  'tick.all': 'Everything up to now went to plan',
  'tick.allShort': 'All to plan',
  'ask.started': 'Due at {at|time}. Nobody has confirmed it, so the plan takes it as started.',
  'ask.done': 'Due at {at|time}. Nobody has confirmed it, so the plan takes it as done.',
  'ask.unfinished': 'Started at {from|time} and due to finish at {at|time}. Nobody has confirmed that, so the plan takes it as done.', // temporary
  'ask.yesStarted': 'Yes, it’s started',
  'ask.yesDone': 'Yes, it’s done',
  'ask.finished': 'It’s finished',
  'undo.ticked': 'Ticked: {title}',
  'undo.notStarted': 'Not started: {title}', // temporary
  'undo.started': 'Still going: {title}', // temporary
  'undo.all': 'Everything up to {at|time} went to plan',
  'undo.fixed': 'Placido’s fix is in.',
  'undo.fixedAt': 'Placido’s fix is in. {course} at {at}',
  'undo.button': 'Undo',
  'tick.notDone': 'Not done', // temporary
  'tick.notDoneLabel': '{title}: not done', // temporary
  'undo.notDone': 'Not done: {title}', // temporary
  'tick.todoLabel': '{title}: not started', // temporary
  'tick.startedLabel': '{title}: still going', // temporary
  'sheet.lineOven': '{step}{where}, {temp}, {mins} mins, in the {kit|within}',
  'sheet.lineOvenNowhere': '{step}: oven to be decided, {mins} mins',
  'sheet.lineGrill': '{step}: {where}, under the grill, {mins} mins, in the {kit|within}', // temporary
  'sheet.lineMicrowave': '{step}: {where}, {mins} mins', // temporary
  'sheet.lineHob': '{step}: {hob}{kit}, {mins} mins',
  'sheet.lineOther': '{step}, {mins} mins',

  'add.loaded': 'loaded', // temporary
  'backup.title': 'Back up and restore',
  'backup.keep': 'Keep a copy',
  'backup.keepLead': 'Everything goes in one file: {plans}, {kitchens} and all the kit.',
  'backup.plans': { one: '1 plan', other: '{n} plans' },
  'backup.kitchens': { one: '1 kitchen', other: '{n} kitchens' },
  'backup.last': 'Last copy {at} on {day}.',
  'backup.noCopy': 'No copy yet.',
  'backup.changedOne': '{name} has changed since.',
  'backup.changedSome': '{names} have changed since.',
  'backup.changedMany': '{n} plans have changed since.',
  'backup.changedKitchen': 'The kitchen and kit have changed since.',
  'backup.changedNothing': 'Nothing has changed since.',
  'backup.and': '{most} and {last}',
  'backup.download': 'Download a copy',
  'backup.bring': 'Bring a copy back',
  'backup.bringLead': 'Its plans join the ones here, with any kitchen and kit they need. Nothing here changes.',
  'backup.choose': 'Choose a file',
  'backup.paste': 'Paste one instead',
  'backup.bringIn': 'Bring it in',
  'backup.noFile': 'No file to hand? {link}.',
  'backup.example': 'Add the Christmas example',
  'backup.over': 'Start over',
  'backup.overLead': 'Both of these take away every plan, kitchen and piece of kit here. They ask first.',
  'backup.swap': 'Swap everything for a file',
  'backup.empty': 'Empty the lot',
  'backup.laptop': 'Laptop to iPad:',
  'backup.laptopHow': 'download a copy here, open the app from the iPad’s Home Screen, and bring the copy back there.',
  'backup.unread': 'I can’t read what was saved here.',
  'backup.unreadNote': 'It’s still here and I haven’t touched it. Keep the unreadable copy before anything else.',
  'backup.downloadUnread': 'Download the unreadable copy',
  'backup.forget': 'Remove the unreadable copy', // temporary
  'data.paste': 'Paste a saved plan',
  'data.added': { one: 'Added 1 plan:', other: 'Added {n} plans:' }, // temporary
  'data.switch': 'Switch to this plan', // temporary
  'data.switchLabel': 'Switch to this plan: {name}', // temporary
  'data.already': 'Already here, so not added: {names}.', // temporary
  'data.kitchensAdded': 'Kitchens added: {names}.', // temporary
  'data.kitAdded': 'Kit added: {names}.', // temporary
  'notice.unread': 'What was saved here can’t be read, so this is a fresh start. The unreadable copy is safe, and {link} has it.',
  'notice.originals': 'the unreadable copy', // temporary
  'notice.forgetNote': 'There’s no undo. Download it first to be able to get it back.', // temporary
  'notice.cantSave': 'This browser can’t save plans, so the latest changes will go when this page closes. It may be full, or a private window. Download a copy to keep them.', // temporary
  'notice.paused': 'A newer version of Mise en Placid has saved the plans in another tab, so nothing is being saved in this one. If anything was changed here, download a copy, then reload the page.', // temporary
  'notice.downloadCopy': 'Download a copy', // temporary
  'realTime.title': 'Go back to real time?', // temporary
  'realTime.note': { one: 'The 1 tick made in this rehearsal goes. Ticks made on the day aren’t touched.', other: 'The {n} ticks made in this rehearsal go. Ticks made on the day aren’t touched.' }, // temporary
  'realTime.no': 'Keep rehearsing', // temporary
  'replace.swapTitle': 'Swap everything here for this file?', // temporary
  'replace.emptyTitle': 'Empty the lot?', // temporary
  'replace.file': { one: 'The file has 1 plan: {names}.', other: 'The file has {n} plans: {names}.' }, // temporary
  'replace.note': { one: 'The 1 plan here goes, and there’s no undo. Download a copy first to be able to get it back.', other: 'The {n} plans here go, and there’s no undo. Download a copy first to be able to get them back.' }, // temporary
  'replace.swap': 'Swap', // temporary
  'replace.empty': 'Empty it', // temporary
  'replace.no': 'Keep what’s here', // temporary
  'data.nothing': 'Paste a saved plan first.', // temporary

  'theme.legend': 'Theme',
  'theme.light': 'Light theme',
  'theme.auto': 'Follow device',
  'theme.autoShort': 'Auto',
  'theme.dark': 'Dark theme',
  'version.published': 'Version {commit}, {date}', // temporary
  'version.none': 'Not a published version', // temporary
  'footer.code': 'Code:',
  'footer.mit': 'MIT',
  'footer.copyright': '© 2026',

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
  'step.grill': 'Grill', // temporary
  'step.microwave': 'Microwave', // temporary
  'step.hob': 'On the hob',
  'step.rest': 'Leave it',
  'step.thisStep': 'this step',

  'temp.fan': '{t}°C fan',
  'temp.plain': '{t}°C',
  'temp.conventional': '{c}°C (conventional; recipe says {t}°C fan)',
  'where.shelf': '{oven}, {shelf|within}',
  'where.undecided': 'oven to be decided',
  'where.watts': '{w} W', // temporary

  'issue.handsCrowded': 'More hands-on jobs at {at|time} than {cooks} can do: {list}', // temporary
  'issue.cooks': { one: 'the 1 cook', other: 'the {n} cooks' },
  'issue.handsShort': 'Not enough hands for {unit}: {step|lower} between {from|time} and {to|time}',
  'issue.noSlack': '{unit}: {step|lower} has no slack left. It has to start at {at|time} to fit around other hands-on jobs.',
  'issue.notReady': '{item} won’t be ready until {ready|time}. It’s needed at {serve|time}.',
  'issue.notReadyShort': 'Ready {ready|time}, needed {serve|time}',
  'issue.stepLate': '{unit}: {step|lower} should have started at {at|time}',
  'issue.jobLate': '{job} should have started at {at|time}',
  'issue.microwave': '{unit} is pinned to the {oven}, which can\'t roast',
  'issue.cantGrill': '{unit} is pinned to the {oven}, which can’t grill', // temporary
  'issue.cantMicrowave': '{unit} is pinned to the {oven}, which can’t microwave', // temporary
  'issue.noGrill': 'Nowhere to grill {unit}: no oven in this kitchen grills', // temporary
  'issue.noMicrowave': 'Nowhere to microwave {unit}: no oven in this kitchen microwaves', // temporary
  'issue.pickMicrowave': '{unit}: pick an oven to microwave in', // temporary
  'issue.nowhereGrill': 'Nowhere to grill {unit}: no {oven} top shelf has room for a {kit}{height}', // temporary
  'issue.grillClash': 'The {oven} can’t grill {a} while {b} roasts', // temporary
  'issue.grillClashPlural': 'The {oven} can’t grill {a} while {b} roast', // temporary
  'issue.microwaveClash': 'The {oven} can’t microwave {a} while {b} is in it', // temporary
  'issue.microwaveClashPlural': 'The {oven} can’t microwave {a} while {b} are in it', // temporary
  'issue.heatShort': { one: 'Only 1 min to heat the {oven} after {a}', other: 'Only {n} mins to heat the {oven} after {a}' }, // temporary
  'issue.nowhere': 'Nowhere fits {unit}: no {oven} shelf has room for a {kit}{height}',
  'issue.nowhereTemp': 'Nowhere fits {unit}: no oven with room for it goes up to {t}°C fan', // temporary
  'issue.tooHot': '{unit} is pinned to the {oven}, which only goes up to {max}°C; it needs {temp}', // temporary
  'issue.setupClash': 'The {oven} can’t be set for both {a} and {b} at {at|time}', // temporary
  'issue.setupShort': 'Only {gap} mins to move the {oven} shelves between {a} and {b}', // temporary
  'issue.sameDishNone': 'Nowhere fits {unit}: no dish suits both {a} and {b}',
  'issue.sameDishOne': 'Nowhere fits {unit}: the {kit|within} suits {a} but not {b}',
  'issue.nowhereDish': 'dish',
  'issue.nowhereOven': 'oven',
  'issue.nowhereTin': 'tin',
  'issue.nowhereKit': '{needs|lower} ({size} or bigger)',
  'issue.nowhereHeight': ' and {cm}cm of headroom', // temporary
  'issue.noCrisp': '{unit} won\'t crisp much on the {shelf|within} of the {oven}',
  'issue.noHobZone': '{unit}: pick a hob zone',
  'issue.heldTooLong': '{unit} is ready {early} mins before it\'s needed but only holds {hold}',
  'issue.tempClash': '{oven}: {a} at {ta}°C and {b} at {tb}°C overlap {from|time}–{to|time}',
  'issue.tempCompromise': '{oven}: {a} ({ta}°C) and {b} ({tb}°C) share {from|time}–{to|time}; a compromise temperature should do',
  'issue.shelfFull': '{oven}, {shelf|within}: {list} don\'t fit side by side at {at|time}',
  'issue.shelfFullItem': '{unit} ({kit|within})',
  'issue.hobClash': 'Hob clash {from|time}–{to|time}: {a} ({hobA}) and {b} ({hobB})',
  'issue.kitTwice': 'The {kit|within} is needed in two places {from|time}–{to|time}: {a} and {b}',
  'issue.washShort': 'Only {gap} mins to wash the {kit|within} between {a} and {b}',

  'event.ovenOn': 'Turn the {oven} on to {temp}',
  'event.ovenUp': 'Turn the {oven} up to {temp}',
  'event.ovenDown': 'Turn the {oven} down to {temp}',
  'event.ovenOff': 'Turn the {oven} off',
  'event.grillOn': 'Turn the {oven} grill on', // temporary
  'event.setupSet': 'Set the {oven} shelves to {setup|within}', // temporary
  'event.setupMove': 'Move the {oven} shelves to {setup|within}', // temporary
  'event.setupFor': 'Before {unit} goes in at {at|time}.', // temporary
  'event.setupForPlural': 'Before {unit} go in at {at|time}.', // temporary
  'event.wash': 'Wash the {kit|within}',
  'event.washDetail': 'Out of {a}, needed for {b} at {at|time}',

  'moment.step': '{unit}: {step|lower}',
  'moment.ovenIn': '{unit} into the {where}',
  'moment.ovenInDetail': '{temp} · {kit|within} · {mins} mins',
  'moment.ovenOut': '{unit} out of the {oven}',
  'moment.grillIn': '{unit} under the {oven} grill', // temporary
  'moment.grillInDetail': '{shelf} · {kit|within} · {mins} mins', // temporary
  'moment.microwaveIn': '{unit} into the {oven} to microwave', // temporary
  'moment.mins': '{mins} mins',
  'moment.noHob': 'hob?',
  'moment.reminder': '{unit}: {label|lower}',
  'moment.reminderDefault': 'Check',
  'moment.job': 'done by {by|time}',
  'moment.served': '{course} on the table',

  'fix.button': 'Placido, please fix this!',
  'fix.more': 'and {n} more',
  'fix.do': 'Do it',
  'fix.no': 'Not now',
  'fix.ok': 'OK',
  'fix.push':'Serve the {course|lower} at {at}, not {old}.',
  'fix.pushOther': ' {course} moves to {at}.',
  'fix.stepsLater': { one: ' 1 step moves {mins} later.', other: ' {n} steps move {mins} later.' },
  'fix.stepsEarlier': { one: ' 1 step moves {mins} earlier.', other: ' {n} steps move {mins} earlier.' }, // temporary
  'fix.minutes': { one: '1 minute', other: '{n} minutes' },
  'fix.pushJobs': { one: ' 1 table job moves too.', other: ' {n} table jobs move too.' }, // temporary
  'fix.pushMoved': '{unit} {verb} in the {oven} instead.',
  'fix.verbSingular': 'goes',
  'fix.verbPlural': 'go',
  'fix.pushFits': ' Everything else fits.',
  'fix.pushNone': 'I can’t find a fix, even moving serving back three hours. This one needs a human.',
  'fix.shift': 'Have {unit} ready {mins} mins earlier (it holds {hold}).',
  'fix.shiftLeft': { one: ' That still leaves 1 clash.', other: ' That still leaves {n} clashes.' },
  'fix.shiftFits': ' Everything else fits.',
  'fix.none': 'I can’t find a single change that fixes this. Try moving something to the hob, letting it hold longer, unpinning, or checking the sizes in Kitchen.',

  'store.futureSchema': 'This file was saved by a newer version of Mise en Placid (schema {found}; this version reads up to {known}). Nothing was loaded.',
  'store.notAPlan': 'This doesn’t look like a Mise en Placid file. Nothing was loaded.',
  'store.damaged': 'This is a Mise en Placid file, but it’s damaged. Nothing was loaded.', // temporary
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

  'food.title': 'Food',
  'verdict.chose': { one: 'I chose an oven, shelf and kit for 1 step', other: 'I chose an oven, shelf and kit for {n} steps' },
  'verdict.choseNone': 'Every step in an oven is pinned, so I chose nothing',
  'verdict.noOven': 'Nothing here goes in an oven yet',
  'verdict.fine': ', and nothing clashes.',
  'verdict.clash': { one: ', but 1 thing clashes.', other: ', but {n} things clash.' },
  'verdict.pinned': { one: 'One is pinned:', other: '{n} are pinned:' },
  'verdict.step': '{unit}, {step|lower}',
  'verdict.stays': 'is staying in {where}',
  'verdict.oven': 'the {oven}',
  'verdict.kit': '{kit|within}',
  'verdict.both': 'the {oven}, in {kit|within}',
  'verdict.gone': 'something the kitchen no longer has',
  'verdict.more': 'and {n} more',
  'verdict.unpin': { one: 'Unpin it and let me choose', other: 'Unpin all {n} and let me choose' },
  'planner.clash': 'Clash: ',
  'planner.check': 'Check: ',

  'meal.which': 'Showing',
  'meal.name': 'Plan',
  'meal.date': 'Date',
  'meal.cooks': 'Cooks to count on',
  'meal.kitchen': 'Kitchen',
  'plan.new': '+ New plan',
  'plan.copy': 'Copy this plan',
  'plan.import': '+ Add plans from a file', // temporary
  'plan.remove': 'Remove this plan',
  'plan.copyName': 'Copy of {name}',

  'course.name': 'Course',
  'course.at': 'Served at',
  'course.remove': 'Remove the {course} course',
  'course.add': '+ Add a course',
  'course.new': 'Course',

  'food.menu': 'On the menu',
  'food.openAll': 'Open all',
  'food.closeAll': 'Close all',
  'food.add': '+ Add a food',
  'item.new': 'New food', // temporary: the prototype says "New dish", and "dish" is kit
  'item.name': 'Name of this food',
  'item.close': 'Close {item}',
  'item.up': 'Move {item} up the menu',
  'item.down': 'Move {item} down the menu',
  'item.course': 'Course',
  'item.serve': 'Serve in',
  'item.recipe': 'Recipe link',
  'item.notes': 'Notes',
  'item.parts': { one: '1 part', other: '{n} parts' },
  'item.tabs': 'Parts of {item}',
  'item.split': '+ Split into parts',
  'item.addPart': '+ Add a part',
  'item.addFinish': '+ Add a finishing step',
  'item.remove': 'Remove {item} from the menu',

  'part.the': 'the {name|lower}',
  'part.about': 'About the {name|lower}',
  'part.rename': 'Name of this part',
  'part.early': { one: 'Ready 1 min early', other: 'Ready {n} mins early' },
  'part.straight': 'Straight to the finish',
  'part.holds': 'holds {n}',
  'part.tall': '{n}cm tall',
  'part.ready': 'ready {at|time}',
  'part.addStep': '+ Add a step',
  'part.name': 'Name',
  'part.where': 'Where is it?',
  'part.readyEarly': 'Ready this many mins before it’s needed',
  'part.hold': 'Can sit for (mins)',
  'part.ahead': 'Made ahead as',
  'part.height': 'How tall is it? (cm)',
  'part.left': 'Move the {name|lower} part earlier',
  'part.right': 'Move the {name|lower} part later',
  'part.remove': 'Remove this part',
  'fin.last': 'Last',
  'fin.title': 'Finish and serve',
  'fin.unit': 'finishing',
  'fin.about': 'About finishing',
  'fin.readyEarly': 'Ready this many mins before serving',

  'ph.part': 'e.g. chestnuts',
  'ph.optional': 'optional',
  'ph.url': 'https://…',
  'ph.check': 'Baste',
  'ph.once': 'once',
  'ph.roast': 'Roast',
  'ph.what': 'e.g. Peel and cut',

  'kind.handsOn': 'By hand',
  'kind.oven': 'In the oven',
  'kind.grill': 'Under the grill',
  'kind.microwave': 'In the microwave',
  'kind.hob': 'On the hob',
  'kind.rest': 'Resting or waiting',
  'size.small': 'small',
  'size.medium': 'medium',
  'size.large': 'large',
  'group.what': 'What',
  'group.oven': 'Oven',
  'group.hob': 'Hob',
  'group.kit': 'Kit',
  'group.reminders': 'Reminders',
  'step.row': 'Step {n}:',
  'step.title': 'Step {n} of {unit}: {step}',
  'step.kind': 'Kind of step',
  'step.what': 'Name',
  'step.mins': 'Takes (mins)',
  'step.from': 'Can start early from',
  'step.minsShort': { one: '1 min', other: '{n} mins' },
  'step.fromShort': 'can start from {at|time}',
  'step.ovenWhich': 'Which oven',
  'step.placido': 'Placido decides',
  'step.ovenWatts': '{name} ({watts})',
  'step.onlyGrill': 'Only ovens that grill are listed.',
  'step.onlyMicrowave': 'Only ovens that microwave are listed.',
  'step.temp': '°C, fan',
  'step.kit': 'Cooks in',
  'step.same': 'Same dish as step {n}: {name}',
  'step.sameUnknown': 'Same dish as step {n}',
  'step.sameHint': 'Or another dish, or Placido decides.',
  'step.needs': 'What kind',
  'step.size': 'At least',
  'step.crisp': 'Wants crisping',
  'step.goesIn': 'Goes in:',
  'step.nowhere': 'Nowhere fits yet',
  'step.noFit': 'no shelf fits yet',
  'step.whichHob': 'Which zone',
  'step.choose': 'Choose…',
  'step.none': 'Nothing',
  'step.addReminder': '+ Add a reminder',
  'step.undo': 'Undo changes',
  'step.remove': 'Remove this step',
  'step.up': 'Move step {n} earlier',
  'step.down': 'Move step {n} later',
  'step.done': 'Done',
  'reminder.default': 'Baste',
  'reminder.label': 'Remember to…',
  'reminder.after': 'After (mins)',
  'reminder.then': 'Then every',
  'reminder.remove': 'Remove the “{label}” reminder',
  'reminder.every': '{label} every {n} mins',
  'reminder.at': '{label} at {n} mins',

  'jobs.title': 'Table and drinks jobs',
  'job.name': 'Job',
  'job.for': 'For',
  'job.next': 'Whichever is next',
  'job.by': 'Done by',
  'job.mins': 'Takes (mins)',
  'job.note': 'Note',
  'job.remove': 'Remove “{name}”',
  'job.removeHead': 'Remove',
  'job.add': '+ Add a job',
  'job.new': 'New job',

  'confirm.title': 'Remove {what}?',
  'confirm.yes': 'Remove',
  'confirm.no': 'Keep it',
  'remove.step': 'step {n} from {unit}',
  'remove.stepNamed': 'step {n} (“{label}”) from {unit}',
  'remove.finishing': '{item} (finishing)',
  'remove.reminder': 'the “{label}” reminder on {unit}',
  'remove.part': 'the {part} part of {item}',
  'remove.partNote': 'All its steps go with it.',
  'remove.item': '{item} from the menu',
  'remove.itemNote': 'All its parts and steps go with it.',
  'remove.course': 'the {course} course',
  'remove.courseNote': 'Anything in it moves to {other}.',
  'remove.job': '“{name}”',
  'remove.plan': 'the plan “{name}”',
  'remove.planKit': { one: 'Only this plan uses {names}, so it goes too.', other: 'Only this plan uses {names}, so they go too.' }, // temporary
  'remove.planNote': 'There’s no undo. Download a copy first to be able to get it back.', // temporary
  'remove.oven': 'the {oven} from {kitchen}',
  'remove.ovenNote': 'Anything pinned to it will need a new oven.',
  'remove.shelf': 'the {shelf|within} of the {oven}',
  'remove.setup': 'the “{setup}” shelf setup of the {oven}',
  'remove.setupNote': 'Its shelves go with it.',
  'remove.kit': '{name} from the kit',
  'remove.kitNote': 'Steps that used it go back to letting Placido choose.',
  'remove.hob': '{hob} from {kitchen}',
  'remove.hobNote': 'Steps that used it will need a new hob zone.',
  'remove.kitchen': 'the kitchen “{name}”',
  'remove.kitchenNote': 'Plans cooking in it will switch to {other}.',

  'kitchen.title': 'Kitchen',
  'kitchen.tabs': 'Kitchens',
  'kitchen.cooksOne': '{a} cooks here',
  'kitchen.cooksTwo': '{a} and {b} cook here',
  'kitchen.cooksMany': '{n} plans cook here',
  'kitchen.cooksNone': 'No plans cook here yet',
  'kitchen.hob': 'Hob',
  'list.and': 'and',
  // In a table, where the row says what it is: the heading of the column of "✕"s, and what each one says aloud.
  'row.remove': 'Remove',
  'row.removeNamed': 'Remove {name}',
  // A folded oven: "Fan, grill, microwave 900 W · 44 × 37cm inside · 240°C at most".
  'oven.sumGrill': 'grill',
  'oven.sumMicrowave': 'microwave',
  'oven.sumInside': '{w} × {d}cm inside',
  'oven.sumMax': '{c}°C at most',
  'oven.sumSetups': 'Shelf setups: {names}.',
  'oven.close': 'Close {name}',
  'oven.grillTop': 'The top shelf is the one under the grill.',
  'setup.title': 'Shelf setups',
  'setup.lead': 'the ways its racks can go. Placido picks one, and may change it mid-cook.',
  'setup.tabs': 'Shelf setups of the {oven}',
  'setup.staysNote': { one: '{names} is in every setup, so food on it stays in while the others move.', other: '{names} are in every setup, so food on them stays in while the others move.' },
  'shelf.order': 'Order',
  'shelf.up': 'Move {name} up',
  'shelf.down': 'Move {name} down',
  'shelf.moving': 'When moving',
  'shelf.fits': 'What fits',
  'shelf.cm': '{n}cm',
  // Left off a shelf's name in its picture, where there's little room: "Base", for "Base shelf".
  'shelf.word': 'shelf',
  'moving.stays': 'Stays put',
  'moving.same': 'Same place in {setups}',
  'moving.moves': '↕ Moves',
  'fits.all': 'Everything fits.',
  'fits.none': 'Nothing fits here.',
  'fits.only': 'Only {names}.',
  'fits.but': 'Everything but {what}.',
  'fits.big': { one: '{names}, which is too big for this oven', other: '{names}, which are too big for this oven' },
  'fits.tall': { one: '{names}, which is too tall', other: '{names}, which are too tall' },
  'fits.both': '{big}, and {tall}',
  'fits.more': '{n} more',
  'ask.tab': 'New setup',
  'ask.title': 'Which shelves stay exactly where they are?',
  'ask.lead': 'Food on a shelf that stays can keep cooking while the others move.',
  'ask.name': 'Name of the setup',
  'ask.how': 'How to set it',
  'ask.make': 'Make this setup',
  'ask.not': 'Not now',
  'ph.setupName': 'e.g. Three thin shelves',
  'hob.also': 'Also takes up',
  'kit.lead': 'One list, shared by every kitchen. Outside sizes in cm, handles in.',
  'kit.fits': 'Fits, in this kitchen',
  'kit.fitsEvery': 'Every oven',
  'kit.fitsBig': 'No oven here: too big',
  'kit.fitsTall': 'No oven here: too tall',
  'kit.only': { one: 'Only {plans} uses this.', other: 'Only {plans} use this.' },
  'kit.noPlan': 'No plan uses this.',
  'kit.measures': '{w} × {d} × {h}cm',
  'kitGroup.roastingTin': 'Roasting tins',
  'kitGroup.bakingTray': 'Baking trays',
  'kitGroup.ovenproofDish': 'Ovenproof dishes',
  'kitGroup.casserole': 'Casseroles',
  'kitGroup.plates': 'Plates',
  'kitGroup.pan': 'Pans',
  // "Is that one tin?"
  'kitOne.roastingTin': 'tin',
  'kitOne.bakingTray': 'tray',
  'kitOne.ovenproofDish': 'dish',
  'kitOne.casserole': 'casserole',
  'kitOne.plates': 'set of plates',
  'kitOne.pan': 'pan',
  'twice.label': 'The same piece of kit, twice',
  'twice.ask': 'is here twice, {a} and {b}. Is that one {thing}?',
  'twice.askSame': 'is here twice. Is that one {thing}?',
  'twice.one': 'Make them one',
  'twice.two': 'They’re two',
  'twice.which': 'Which measurements are right?',
  'kitchen.new': '+ Add a kitchen',
  'kitchen.newName': 'New kitchen',
  'kitchen.name': 'Name of this kitchen',
  'kitchen.copy': 'Copy this kitchen',
  'kitchen.copyName': 'Copy of {name}',
  'kitchen.remove': 'Remove this kitchen',
  'kitchen.ovens': 'Ovens',

  'oven.name': 'Name of this oven',
  'oven.kind': 'Roasts',
  'oven.w': 'Inside width (cm)',
  'oven.d': 'Inside depth (cm)',
  'oven.max': 'Hottest it goes (°C)',
  'oven.micro': 'Microwave only: Placido never roasts in it.',
  'oven.add': '+ Add an oven',
  'oven.newName': 'New oven',
  'ovenKind.fan': 'Fan',
  'ovenKind.conventional': 'Conventional',
  'ovenKind.none': 'Doesn’t roast',
  'oven.grills': 'Grills',
  'oven.microwaves': 'Microwaves',
  'oven.watts': 'Microwave power (W)',
  'oven.nothing': 'Say what this oven does: roast, grill or microwave.',
  'shelf.name': 'Shelf',
  'shelf.headroom': 'Headroom (cm)',
  'shelf.crisp': 'Crisps well',
  'shelf.add': '+ Add a shelf',
  'shelf.newName': 'Shelf',
  'setup.name': 'Name of this setup',
  'setup.how': 'How to set it',
  'setup.add': '+ Add a shelf setup',
  'setup.remove': 'Remove this setup',
  'setup.newName': 'Setup {n}',
  'setup.shelf': '{shelf}: {cm}cm of headroom', // temporary
  'setup.shelfCrisps': '{shelf}: {cm}cm of headroom, crisps well', // temporary
  'hob.zone': 'Zone',
  'hob.note': 'Note',
  'hob.add': '+ Add a zone',
  'hob.newName': 'New zone',

  'kit.title': 'Kit',
  'kit.name': 'Name',
  'kit.kind': 'Type',
  'kit.size': 'Size',
  'kit.w': 'Width',
  'kit.d': 'Depth',
  'kit.h': 'Height',
  'kit.addTin': '+ Add a tin or dish',
  'kit.addPan': '+ Add a pan',
  'kit.newTin': 'New tin',
  'kit.newPan': 'New pan',
  'kitKind.roastingTin': 'Roasting tin',
  'kitKind.bakingTray': 'Baking tray',
  'kitKind.ovenproofDish': 'Ovenproof dish',
  'kitKind.casserole': 'Casserole',
  'kitKind.plates': 'Plates',
  'kitKind.pan': 'Pan',
  'ph.ovenW': 'wall to wall',
  'ph.ovenD': 'door to back wall',
  'ph.setupHow': 'e.g. Both racks in, second and fourth runners',
  'ph.ovenMax': 'none',
  'ph.watts': 'not known',
};

// A kit, shelf or setup name inside a line loses its first capital, and only that. A name whose first word is in
// capitals keeps it: "MC 42 deep". One capital alone is an ordinary word ("A big tin"); a capital and a digit isn't.
export const within = (name) => {
  const s = String(name), first = s.trim().split(/\s/, 1)[0];
  const capitals = !/\p{Ll}/u.test(first) && first.replace(/[^\p{Lu}\d]/gu, '').length > 1;
  return capitals ? s : s.charAt(0).toLowerCase() + s.slice(1);
};

const FILTERS = { lower: (v) => String(v).toLowerCase(), within };

// time: how a {…|time} is written, for a caller that draws its times (timed(), in views/plan.js).
export function t(key, vars = {}, time = hm) {
  let s = STRINGS[key];
  if (s == null) throw new Error(`No string for "${key}"`);
  if (typeof s === 'object') s = vars.n === 1 ? s.one : s.other;
  return s.replace(/\{(\w+)(?:\|(\w+))?\}/g, (_, name, filter) => {
    const v = vars[name];
    if (v == null) throw new Error(`String "${key}" needs {${name}}`);
    return filter === 'time' ? time(v) : filter ? FILTERS[filter](v) : String(v);
  });
}
