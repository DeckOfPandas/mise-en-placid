# Mise en Placid — tests

Two kinds. The logic modules, which never touch the page, and the views, as the HTML they return, run in Node's built-in runner with no npm packages: `node --test 'tests/**/*.test.js'`, which CI runs on every PR and push. What only a browser can show (typing, taps, two tabs, saving, offline, what's drawn in cook mode) runs in WebKit and Chromium through Playwright: `python3 -m pytest tests/browser -n 8`, eight tests at a time, or one file in one engine with `--engine webkit`. CI doesn't run those.

As in Helen's other projects, tests are **experiments**: write down how it should work, then make it work. Prefer a few precise tests with failure messages that explain themselves ("expected the medium roasting tin and the enamel tray to share a 46×40 shelf") over many vague ones.

## Timing (`schedule.js`)

- A single-part item with no finish ends its last step at `servedAt − readyEarlyMins`. Its steps run back to back, ending there.
- With a finish: the finish ends at `served − finish.readyEarlyMins`, and each part ends at the finish's start minus its own `readyEarlyMins`.
- Two courses: items work back from their own course.
- Ready early by more than the hold raises a "Check this" naming the part.
- Reminders: `afterMins` 20 and `everyMins` 20 on a 60-min step give moments at +20 and +40, not +60. With `everyMins` null, once only.

## A part needed for another part (`model/needed-for.test.js`)

A ham that roasts from 13:30 with a "Glaze" reminder at 15:30, and a glaze warmed for 15 minutes.

- **Timing:** needed for a step's start, the part ends at that start; for a reminder, at its first time, whether it repeats or not, and at the step's start when the reminder never comes. "Ready early" and a shift count back from the moment, and shifting a part moves the parts needed for it. Moving the step it names moves the part: the serving time, its part's "ready early", the minutes of a step after it; a step before it moves nothing. A chain of three is timed whatever order the parts are listed in, and blocks and units keep the menu's order and numbers. An early window that moves the step it names sooner moves the part as far, with nothing to check (below).
- **What doesn't count** is planned as needed for serving, loads, and is taken away by `settleNeeds()`: another food's step, its own step, a finishing step, a step or a reminder that has gone, a reminder of another step, and every kind of damage. A loop counts for none of its parts, in twos and threes, and a part needed for one of them still counts.
- **Nothing else changes:** every example plan matches `plans-on-schema-1.json`, with a food's finishing steps first and then its parts in order.
- **On the day:** a glaze set to "To do" past its time is a "Check this" naming what it's needed for, on its unfinished steps, and no late food: `late` and the broken box are empty, and the ham's ready time ignores it even at 19:00. Finished, however late, it leaves nothing to check. Finishing steps don't wait for it, where the same glaze needed for serving makes the ham late. Its moment follows the roast's real start once that is ticked, for a reminder and for the start. Placido offers nothing for it, and nothing else moves.
- **The late card, once it's answered "To do":** "Should have started 15:15. It will be 5 mins late for the ham.", from 15:20 to 17:20 with the minutes and the name the Next card gives the same day unanswered. Only the first sentence while the glaze would still be in time, when the roast went in late, for the same glaze needed for serving, and for one that's going and overdue. Two late jobs are bands, with neither sentence.
- **What's at stake:** with time to spare, none, and already late, each counted to the moment and naming the part it's needed for; settled once someone answers. An unconfirmed roast that would make the course later comes before it, a step with less at stake after it, and the same glaze needed for serving reads as it always did.
- **Editing:** the list's value sets it, with or without a reminder, and "Serving" removes it, as does anything unreadable. Removing the reminder, the step or the part it names leaves it planned for serving and taken away on the next draw; a step that moves keeps it. "Undo changes" puts it back; a copy of the plan keeps it, and so does a plan loaded beside one with its id. It is a change since the last copy, and one that doesn't count is none.
- **"Undo changes" on a step** puts back what each part needed for it, or for one of its reminders, said when it was opened: after the reminder is removed and the draw has taken the "needed for" away, and after the reminder is put back by hand. The step gains no field, and a step nothing is needed for is kept as it always was. One that would make a loop by then, or whose part has gone, is left out.
- **Schema 7:** the migration is pure and changes only the number; `saved-by-schema-6.json` loads, plans as `plans-on-schema-1.json` says and saves the same but for the number; a plan with the field saves and loads as it is.

## A part follows the step it's needed for (`model/part-follows.test.js`)

One cook and the main at 14:30. A trifle is assembled by hand for 20 minutes, from 12:00 at the soonest, and its custard chills for 30 minutes and is needed for the assembling. Greens are shredded by hand for the last 20 minutes.

- **The plan:** shredding 14:10 to 14:30, assembling moved to 13:50, the custard chilling 13:20 to 13:50, and no issue. With two cooks nothing moves. The unit's `needed`, `ready` and `start` and the step's latest start are the new times, with "ready early" counted from there.
- **What follows:** a part needed for one of the step's reminders; a part needed for a part that moved, with the last link listed first; a part needed for an earlier step that the moved step pushed, and not one needed for a step it left alone.
- **Cooks:** a by-hand step of the part that follows counts where it ends up, so the assembling takes 13:30 and not 13:10; with bread sliced where that step would land, the assembling goes on to 13:20; with a window too short for that, it takes 13:30 and the clash is a "Check this" naming both; a by-hand step that is in the way wherever the assembling goes moves with it to 13:50, and their clash is one "Check this" naming both; with nowhere else in its window, the assembling stays with "Not enough pairs of hands". A by-hand step with a window of its own is fitted after the assembling: where it fits; with "Not enough pairs of hands" where its window opens too late for it to follow; and fixed at its latest start where the move shuts its window.
- **The same every time:** three times over, and after saving and loading.
- **On the day and in a rehearsal:** chilling begun at 13:35 keeps 13:35 to 14:05 and won't be ready for 13:50; a second cook puts the assembling back to 14:10 and the chilling stays. Not begun, it is taken as begun at 13:20, and is late only when someone says it's still to do after that.
- **What's at stake** counts to the moment the part moved to.
- **Shown that they can fail** (`tools/app/mutate.py`): the list of units needed for a block left empty; the parts counted where they are; the search for a start that suits them taken out; the groups not counted afresh; a step fitted first left to follow from there; and the fitting as if its own parts weren't there taken out.

## Fit (`geometry.js`)

- A large tin (44×32) fits a 46×40 shelf alone. Two of them don't fit together.
- Two small pieces side by side fit only when one is turned round (21+23+2 gap = 46).
- The 2 cm gap applies between pieces only, not against the oven walls (the inside measurements already allow for those).
- Memoised results match unmemoised ones.

## Planner (`planner.js`)

Use the Christmas example fixture:

- With nothing pinned, the turkey goes on the double oven's lower shelf, the only one with 28 cm of headroom.
- With nothing pinned: no hard costs, and no two items are on the same shelf at the same time. (In the prototype, stuffing then potatoes use the single oven's upper shelf one after the other, which is fine.)
- Pinning the potatoes (200°C) into the turkey's oven (160°C) so they overlap gives a clash; the smallest "ready earlier" clears it (`fix.test.js`). Take the exact times from the fixture's *calm day* plan in the prototype.
- A pinned oven or kit is never moved.
- A step wanting crisping isn't put on a shelf that doesn't crisp when a crisping shelf is free.
- `lastPlacement` keeps an unchanged plan's choices stable when the solver runs again.
- A step whose kit is too tall for every shelf gives a "Nowhere fits" clash, not a crash.
- The solver stays within its node budget and returns its best arrangement found (time a large synthetic plan; it must stay under about 200 ms on a laptop).

## Shelf setups and the maximum temperature (`model/setups.test.js`, `views/setups.test.js`)

The fixture (`fourSetups()` in `tests/helpers.js`) is one oven with four setups: Two shelves (lower 11, upper 13), Tall below (lower 20, upper 4), Tall above (lower 6, upper 22) and One shelf (lower 27). Every headroom is made up. The uppers crisp; the lower doesn't.

1. With one setup an oven, the four example plans come out as they did: placements, rows and issues (`tests/fixtures/plans-on-schema-1.json`).
2. A tall roast until 13:00, then two deep tins from 13:10: a tall setup first, one move, both tins placed.
3. A plan that fits one setup has the "Set" row, 5 minutes before the oven goes on, and no "Move" row.
4. Food on the lower shelf stays in through a move when it fits both headrooms, and blocks the move when it doesn't. Two foods that no one setup holds together are a clash that says so.
5. A tall dish that wants crisping, with a short one that doesn't: tall above.
6. A step ticked as started holds its shelf through a re-plan and through Placido's fix, and the oven is never set without it.
7. A shelf row's tick survives the plan moving 20 minutes, and its id is never built from its time. If Placido chooses another setup, its row is another row, not the one that was ticked.
8. On the day: unticked after its time is not confirmed; a tap on its dotted stop confirms it and the other stop answers; confirming everything settles it; a late one moves nothing.
9. Loading: a document saved before setups (`tests/fixtures/saved-by-schema-1.json`) loads and plans the same; saving again changes nothing; unknown fields are kept.
10. Maximum temperature: as the dial reads, so a conventional oven's is compared with fan plus 20; nowhere to go says temperature is why; a step pinned to an oven that's too cool is a clash that says so.

**Why the costs are what they are:** one lot of shelf-sharing doesn't justify a move; two lots do; a crisping miss does, and no crisping at stake doesn't; a compromise temperature does, and matching temperatures don't; a move with under 2 minutes costs 4 more, so Placido takes the roomier gap when there is one, and won't rush a move just to crisp something. With 1 minute he leaves the shelves, and with 2 he moves them. Given the number the plans saved before were made with (`OLD_TURN` in `tests/helpers.js`), a move with under 5 is short, as it was.

**When the shelves are set:** the first setup's row has the minute the oven is turned on, and comes before that row, whatever the oven's own heating time; the same for a grill step and its "turn the grill on" row; a move after the oven went off has the minute it goes on again. A row at that minute follows its food when the food is ticked early or late, as the turn-on row does (`fromStart`, `dueTimes()`). By today's numbers the example plans come out as they did, because none has an oven with more than one setup, and a plan with setups differs from the old one only in its shelf rows and its short moves.

Also: an oven turned off before a move has its shelves moved before it's turned on again; shelf names match whatever their capitals and outer spaces, and twins pair up in order.

Drawn (`views/setups.test.js`): Kitchen with one setup (no name, no "how", no remove), with a second one shown, and the maximum field; the shelf rows on Plan in both orders, in Next and in cook mode, each with a tick; at one time, the food out, then the shelves, then the turn up; at the minute an oven is turned on, the shelves row first, in Plan's rows in both orders, the Next lines, cook mode's rows, the oven's sheet, and the oven and wash-up line and its sheet; the row's sheet with its shelves; the Key's line.

In a browser (`browser/test_setups.py`; adding a setup on Kitchen is in `browser/test_kitchen.py`): the row that moves the shelves is counted in cook mode's oven and wash-up line while food has the cards, and ticks in that line's sheet and un-ticks; on its one-line row the how line is what's cut, with the food and the time whole; its sheet lists the setup's shelves.

## Grill and microwave steps (`model/grill-microwave.test.js`, `views/grill-microwave.test.js`)

The ovens: `top()` is `fourSetups()` grilling and microwaving at 800 W; `main()` only roasts; `combi()` roasts and microwaves.

1. A document saved before this (`tests/fixtures/saved-by-schema-2.json`) loads and plans the same: placements, rows and issues; saving again changes nothing. An oven that neither grills nor microwaves gets no new rows and no new issues.
2. A "combi" comes through the migration as a fan oven that microwaves, and a "microwave" as one that only microwaves; the prototype's v4 export still loads.
3. A grill step goes to the oven that grills, on the top shelf of the setup with the least headroom that fits, and never under another shelf.
4. A grill step and a roast in one oven at once is a clash that says so: one clash, whatever their kit, and one turn-off row.
5. Two grill steps share the shelf when their trays fit side by side, and clash when they don't.
6. A microwave step never overlaps anything in its oven.
7. With two microwaves free, Placido picks the one that hasn't just been roasting.
8. A roast after a grill or microwave step gets its turn-on row no earlier than that step ends, and too little time to heat is a "Check this".
9. A step pinned to an oven that can't do it is a clash that says so.
10. Both kinds tick, go "not confirmed" and settle with "Everything up to now went to plan", as a roast does.

**Why the costs are what they are:** a microwave that has just roasted costs 2, so he uses it all the same when the other is taken, and after 30 minutes it costs nothing; too little time to heat costs 3, so he roasts in the other oven rather than that, unless the other oven costs more; grill closeness is 1 a spare centimetre, so he moves the shelves (5) to bring the food 6 cm closer and not 4, and never in a rush (9) for 6; it stops at 8, under the cost of a rushed move, so he never rushes a move for closeness alone, however far the food would be; and it's measured from the food, so he never takes a deeper tin to look closer.

Also: both kinds hold where they are once started, catch up with Placido's fix and are put back by its undo; "Keep it here" and unpinning everything; a step that changes kind; Kitchen's fields; the grill's rows (on 5 minutes before a run, off after it, left on for up to 15 minutes between two); the switching rules (no turn-off row before a grill step within 45 minutes of a roast, the usual one before a microwave step); a grill step's kit in two places at once, and its wash row.

Drawn (`views/grill-microwave.test.js`): each kind's row on Plan and in cook mode, with and without a known power, and with nowhere to go ("Nowhere to grill yet", "No microwave yet", on Plan, in Food's step rows and in cook mode, never "no shelf fits"); the grill's own row; bars with no in and out markers, and a microwave bar's width given to the stylesheet; the Key; Plan by oven; Kit used and the wash rows; the Next lines and cook mode's "out" cards; the step sheet; Food's step editor, its ovens and the count of Placido's choices; Kitchen's ticks, power field and notes.

In a browser (`browser/test_grill_microwave.py`): an oven is told it grills and microwaves on Kitchen, and its power is set and blanked; a step of each kind is added on Food with only its fields; in cook mode each has its row and bar (a 5-minute microwave bar is three half-size pulses, and at nine other widths it's whole pulses, at least one, half-size under 32 px; a step's mark on Food keeps the full-size ones, four of them whole; a grill bar is half filled), ticks, and un-ticks with Undo; the grill's turn-on row ticks. `browser/test_cook.py` runs its checks over two more states from `tools/shots.py`: a grill bar and a microwave bar among oven and hob bars, and a 5-minute microwave step as the first Next card.

**Timing.** `compute()` on the four example plans, before and after: no plan may get more than twice as slow.

## One dish through a part (`model/one-dish.test.js`)

- Baked then grilled, both left to Placido, a gratin stays in its dish: no second tin, no wash row, and nothing to pay. The same in a food's finishing steps.
- Leaving the dish costs 2, so a second tin of the same size never ties with it.
- It's a tie-break: under a grill 6 cm closer, a food 2 or 4 cm tall still moves from its tin to a tray.
- Only a dish that can go in an oven counts: a saucepan then a tin is no change; a casserole then the oven stays in the casserole.
- A change is measured from the nearest step before with a dish, past resting, by-hand and microwave steps and a saucepan.
- Between two foods, using kit again costs what it did (2, and 5 more with under 10 mins to wash), with its wash row. Too little time to wash says how little: "Only 2 mins", "Only 1 min", and with none "No time"; `strings.test.js` holds the three forms for washing, for moving the shelves and for heating an oven after a grill or microwave step. A part and its food's finishing steps count as two.

## The same dish as the step before (`model/same-dish.test.js`)

- A food 2 or 4 cm tall, baked in a tin and then grilled "in the same dish", stays in the tin, where left to Placido it moves to a tray on a closer shelf. The kitchen: a grilling oven whose setups have top shelves with 11 and 5 cm of headroom, small tins 6 cm tall and trays up to 4.
- A run of steps gets one dish, chosen to suit them all, past resting and microwave steps; the follower's own kind and size aren't used.
- When no dish suits, the clash names both steps; when the dish is pinned, it names the dish.
- With no dish before it, the step is planned as "auto", and `settleDishes` sets it back.
- A new oven or grill step with a dish before it starts as "previous", and so does one whose kind changes; a move or a removal that leaves it with none sets it back.
- It isn't pinned: "Keep it here" leaves it, unpinning everything leaves it, and its dish is among Placido's picks.
- A started step keeps its dish, and the rest of its run follows.
- **Schema 4:** the migration marks an "auto" oven or grill step after a dish that can suit it, by the plan's own kit; it leaves pinned steps, hob steps and malformed documents alone. The Christmas example saved by schema 3 loads, changes no step and plans as `plans-on-schema-1.json` says. An older plan whose dish changed mid-part (bake in a tin, grill in a tray) now keeps the tin: that is the one difference.
- Adding a file's plans and copying a plan keep a "previous" step as it is.

## The hob: zones and pans (`model/hob.test.js`)

PLANNER.md section 2c, a test for each rule:

- **Zones:** two steps at once, both left to Placido, go on different zones in Kitchen's order. A step set by hand is placed first and never moved, and one left to him goes round it. He never chooses a bridge, and a bridge set by hand keeps him off both its zones.
- **Runs:** a run of hob steps shares one zone and one pan and is never split; hob, rest, hob is two runs. A run with a step set by hand follows it, and a step whose run's zone is taken has nowhere to go.
- **Begun:** a step that has begun stays on its zone and in its pan, and the rest of its run follows.
- **Staying put:** a step keeps its zone when an earlier zone comes free, and moves only when it has to. The same plan gives the same choices every time, and twelve foods at once on four zones take a few milliseconds.
- **More steps than zones:** one issue names the step and the time, the rest are placed, and the same step is left out every time. A run with nowhere to go is one issue, from its first start to its last end.
- **A zone that has gone:** a zone id the kitchen doesn't have is planned as "Placido decides", and a page sets it so. Neither that nor his choices make a plan count as changed since the last copy.
- **Pans:** the smallest saucepan that is big enough, never a frying pan or a casserole, and never one another part is using then; a clean pan before one that needs washing, more so with under 10 minutes to wash it; the pan he chose before. No pan free, and no pan that big at all, are an issue each, and the step keeps its zone. A wash row between two parts' uses of a pan he chose, and "Only 5 mins to wash" when that is all there is.
- **Schema 6:** the migration case by case (a named zone, a bridge, a zone that has gone, a step already "auto", a pan, nothing); it is pure, and leaves a malformed document for `load()` to refuse. `saved-by-schema-5.json` loads and plans as `plans-on-schema-1.json` says, every hob row on its old zone, and saving it again changes nothing. A document with a frying pan, an "auto" zone and an "auto" pan is whole (`isWhole()`), and the starter plan leaves its hob to Placido.
- **The fix:** a fix leaves a begun hob step's zone and pan alone; undoing one puts back every hob choice it changed, and an undo kept from before hob choices were recorded leaves them alone.
- **Starting values:** a new hob step starts on zone "Placido decides" and pan "Nothing". An oven step on "Placido decides" kit that becomes a hob step ends on "Nothing", with no size; a hob step that becomes an oven step is left to Placido, with a tin of the smallest size. A step that becomes a hob step straight after a hob step starts in that step's pan: the same named pan, frying pan or casserole, "Placido decides" with the same "At least", or "Nothing".
- **Kitchen:** removing a pan leaves a hob step that named it in nothing, and a frying pan never becomes what an oven step needs.

## Events (`events.js`)

- First use turns the oven on its own heating time before, 10 minutes unless it says; up 5 before, down as the food goes in; off after more than 45 mins idle; off at the end.
- **Heating times (`heating.test.js`):** the migration to schema 5 gives every oven `heatMins: 10`, keeps one it has, and changes nothing else; the example saved by schema 4 loads and, by the old times, plans as `plans-on-schema-1.json` says; by the new times only the ovens' own rows move. Each oven goes by its own time; a blank or zero counts as 10; the shelves are set 5 minutes before the oven is turned on; too little time to heat is measured by the oven's own time; the grill's 5 minutes don't change; the prototype's times can be given to `compute()`.
- A conventional oven shows +20°C in the text, never in the stored data.
- Kit reused by two different parts creates a wash row between the uses. A gap under 10 mins raises a "Check this". Plates never create a wash row.
- The hob bridge, set by hand, clashes with a step set by hand to either of its zones.

## Saving and loading (`store.js`)

- A document of the current schema round-trips through download and load unchanged.
- One tap works the plan out once (`test_ticks.py`, in a browser).
- **Loading a file adds its plans** (`adding.test.js`): nothing here changes, each plan cooks as it did where it came from, the same file twice adds nothing, and SPEC.md's rules for plans, kitchens and kit that are nearly the same. The Christmas example comes out with the same schedule, ovens, shelves and tins in a fresh browser and beside kit with the same names at other sizes, and the plans already there don't change.
- **What has changed since the last copy** (`model/copy.test.js`): the fingerprints have a storage key of their own and nothing of them is in the file, which gains no field; nothing has changed straight after a download or after the file is saved and read again; a changed plan is named, and only that plan; ticks, a rehearsal's ticks and time, the undo a tick leaves, and which page, plan or kitchen is showing are not changes; a plan added counts and a plan removed doesn't; a kitchen or a piece of kit is told apart from the plans, and which plans a tin came with is no change; with nothing kept, or what was kept being of another copy or not what was expected, there is nothing to say.
- **The prototype's Christmas example (`v:4`) imports:** 2 plans; 11 items in the first; the cabbage keeps its 3 parts and its finish; reminders become `reminders` with `everyMins` null where blank; `who` fields are gone; kit is a single shared list; kitchens become an array.
- A document from a future schema is refused with a clear message, not half-loaded.
- Unknown fields survive a load-and-save.
- A fresh browser gets the skeleton: one plan, roast potatoes, "My kitchen".

## Windows and hands (`schedule.js` or `hands.js`)

Use the fixture's *calm day* plan (one cook):

- Pigs in blankets' wrapping, from 09:00, is fitted to start at 13:00, clear of the sprouts and the stuffing.
- The sprouts' trimming, from 13:30, is squeezed to start at 13:30 exactly: critical, with a "Check this" naming it.
- Two fixed hands-on steps overlapping with one cook give one "Check this"; with two cooks, none.
- A step moved earlier pulls its part's earlier steps back with it.
- On the day, each of the three messages goes once its step is finished or was started at another time, earlier or later, and stays for one started on time, held as assumed or said to be to do; of three overlapping jobs with one finished, the other two are still named; another job finishing early leaves a step's own message; no tick changes where any step is fitted; a rehearsal reads its own ticks.

## Progress (`progress.js`)

- *Mid-rehearsal* at 13:20: the turkey's roast is started at 10:30 and ends 13:30; "Lay the table" is late, "should have started 13:10"; unticked steps before 13:20 count as done.
- *It's all gone wrong* at 13:40: the turkey (started 10:50) makes the Turkey item ready at 14:50, after its 14:30 serving: broken.
- On the day itself (`unticked.test.js`), *a calm day* at 13:20 with nothing ticked: no clashes, nothing late, every step at its planned time, and each that's begun not confirmed. A tap on its dotted stop confirms it at its planned times.
- The three stops (`stops.test.js`): every move between To do, Going and Finished for a job that's not assumed, for one assumed started and for one assumed finished, with and without a length, and the stop a job is already at, which changes nothing. Saying when: the time now set and the plan's; a start or a finish moved earlier; a start never later than now; a finish never before its start, which it takes with it; a job with no length has only a finish; nothing to set for a job that's to do, only assumed, or on another day. Who is not confirmed: every step, job, oven moment and reminder whose time has passed; a job assumed finished stays, however long ago, until it's confirmed or answered; a reminder stays when its step is only assumed over; confirming them all, and its undo.
- "Not started" on one of them makes it late and moves what follows it.
- A step ticked as started and never as finished (`unfinished.test.js`).
- What holds still (`moving.test.js`): the same days, moved by Placido's fix and by hand; and what lands in the past is late, not assumed.
- Table jobs move with their course (`jobs.test.js`).
- Undoing a fix keeps the ticks made since (`undo.test.js`).
- Catching up, settling earlier steps, and undoing each of them exactly (`catchup.test.js`).
- A step finished early (`early-finish.test.js`): the turkey out at 12:45 has its rest from 12:45 to 14:10, its row at 12:45, and no other step at another time; a step of another kind after an early finish stays; a finish corrected earlier and later; one on time; one only assumed, and one settled by a tick on the rest itself, which keeps its row's time; the rest confirmed, finished, set going again, set to do and undone; "Check this" from 5 minutes over what the part can sit for, counting its "ready early" minutes, gone once the rest is over, never for a rest in the middle of a part, and for the last finishing step; the meal moved by hand and by Placido before, during and after the longer rest, moved earlier, and the fix undone; "All went to plan", which confirms a longer rest as it is and brings none forward itself, so that nothing is left to confirm after it; a rehearsal; and a saved plan loading as it was. A rest ticked as going before its time: to its planned end with its row unmoved, unticked and ticked again, finished and set going again, its start put earlier; one ticked on time or late, as long as its step says; "Check this" for it as for one brought forward. A meal moved earlier and then later, for a rest brought forward, confirmed, or ticked early: the end comes in and stays in. Undoing Placido's fix, for each of those three, straight after it and after an earlier move by hand: the rest ends when it did before the fix; and undoing a tick. In a rehearsal and on another day, the meal moved by hand, later and earlier: a turkey out on time is not early and its rest moves with the plan; a rest brought forward, or ticked as going, keeps its end; a ticked step keeps its row's time and a step nobody ticked moves; a rest brought in as far as its own minutes doesn't grow when the meal moves later again; and in a rehearsal the oven's "turn on" row, the tin to wash and the reminders stay beside a ticked step while every other moment goes with the plan, as a "turn on" does on the day, ticked or only taken to have happened. After the plan has moved, by hand and by Placido's fix, on the day and in a rehearsal: a hold writes down only the end of a rest brought forward, never its start; the roast put back to "Going" has its rest to do after it for its own minutes, at every later time, and again once it's finished late; put back to "To do"; its finish corrected later, earlier, to a time that isn't early and back; finished early again, with the end that was written down; a rest someone ticked keeps its tick and its end. A rest held where it was follows a finish given early afterwards; the written end comes down only with the meal, whatever the finish is corrected to; a rest ticked on time keeps no end, and a finish put earlier doesn't lengthen it; the rest after "All went to plan" and after a tick on the step that follows it; Placido's fix undone after the finish has changed, which takes the written end away and leaves the rest going by the finish.
- Moments: one tap, an identity that survives the plan moving, five minutes in Next and then not confirmed (`moments.test.js`).
- The Next line (`stake.test.js`): a turkey due in at 10:30 with no tick keeps it from 10:31, its time to spare running down and then its minutes late growing, until someone answers or ticks a later step; the time to spare is right to the minute; a job nothing hangs on keeps it for 15 minutes.
- A started oven step keeps its oven, shelf and kit when placing runs again.
- On real time, a plan dated another day has no now: nothing is late and nothing is assumed finished.
- Going back to real time clears rehearsal ticks, not real ones.

## A finish time (`model/finish-time.test.js`, `model/early-roast.test.js`, `views/finish-time.test.js`, `browser/test_finish_time.py`)

The model tests use one day (`roastDay()` in `tests/helpers.js`): a turkey whose roast is due out at 13:30, a 45-minute rest, 15 minutes to carve, the main at 14:30, and roast potatoes due in at 13:20. Options add sausages that want a crisping shelf, a pudding in the turkey's tin, and a starter.

- **The time itself:** set to 13:05 it moves the roast's end, its "out" moment and the rest's start, and no other step's time; the oven's rows after it and the tin's wash follow; no other step changes oven, shelf or kit, with sausages that would otherwise take the freed shelf; it moves in 5s and never goes earlier than now; Finished ends it, To do clears it, Undo restores it, and a rehearsal keeps its own; a later time places exactly as a step that runs over does, and one the food can't absorb raises the usual late food; a document saved before finish times loads unchanged, and one with a finish time saves and loads.
- **The question:** 14 minutes early asks nothing and 15 asks; a step with cooking after it asks nothing; 25 early gives three answers (rest 70, serve 10 earlier with rest 60, serve 25 earlier with rest 45), and with the turkey holding for 30 two, the first with no "than ideal"; a step that can't start earlier limits the largest move, with the "at most" sentence; no move passing gives the "can't be moved" sentence, with and without its last clause; he asks again 5 minutes before the first moved step would start; an answer that no longer passes drops out, and with none left he doesn't ask again; a serving answer moves the plan and can be undone, and the rest ends earlier with it; "Rest longer" and "OK" move nothing; a new question needs the time to move 10 minutes; "Resting too long" is quiet once he has asked and raised where he hasn't; the memory saves and loads, and a rehearsal has its own; "sit" for a food with no rest, "They … hold" for a plural, and the course named when there is more than one.
- **Shown that they can fail** (`tools/app/mutate.py`): the threshold at 14, the "never earlier than now" check removed, and placing given the real end: each is caught.
- **As HTML:** a card for a step of 60 minutes and none for 59; the soonest on top, two at most, none off the day; the card's words, its buttons' full names, the line read out, "−" off at now, a plural food's apostrophe; a held card that leaves a gap; the row's line with its two links, the plan's time kept whole, and the row the line at the foot is about; a hob step unchanged; the ghost as wide as the plan's bar and none for a later time; Plan's row and the sheet's link; the line at the foot; the bubble's words and buttons with three answers and with "OK"; his place under the broken box.
- **In a browser,** at 1366 × 1024 unless said: the card for the potatoes' 60 minutes and none at 59; its type sizes (20, 14, 34 mono), its 52 px buttons at least 88 wide with 19 px words, its 2 px ink outline, and no pink anywhere on it; taps change the time, the line, the row and the bar, and nothing in the column moves for 8 seconds; the tenth "−" at 12:40 does nothing; a reload keeps the time; a step only assumed is confirmed by the first tap; the row's link opens the line at the foot, with its time at 26 mono, which closes on Close or 8 seconds after its last tap; the sheet's link, in cook mode and on Plan; the bubble 8 seconds after the last tap and not before, how it's drawn, and where; 14 and 15 minutes; "Rest longer", a serving answer with its Undo line and "Was" rows, "Decide later" with the asking again across a reload, and "OK"; a rehearsal the same, in its own ticks; a broken box, the bubble and two "In the oven" cards together at 1366 × 1024 and 1180 × 750, nothing on anything and nothing cut off; and the order of giving way at 1024, 900 and 700 px tall.

## Placido's fix (`fix.js`)

- *It's all gone wrong*: the fix moves Main to 14:50 and Pudding to 16:50; after applying it, nothing is late.
- A plan with only a clash gets the "ready earlier" suggestion, not a serving change.
- Over a day under way at several times, rehearsing or not, with nothing, some things or everything ticked: no kind of fix moves anything ticked or assumed, leaves the problem it was asked about, or starts anything in the past.
- Undo after a fix gives back exactly the plan there was.
- The proposal's plan is what "Make it so" gives. One left on screen goes once it would no longer work.

## The Food page

**What it does to a plan** (`model/food-edit.test.js`): a food, a part and a step each move one place and stop at the ends; a step stays in its part and a finishing step among the finishing steps; ids, ticks and `lastPlacement` go with what moved; a ticked step moved after an unticked one keeps its tick, and the step now before it is assumed finished, not confirmed; "+ Add a part" on a food of one part, which adds a second, empty part and leaves the first as it was; "Undo changes" for a step (reminders and a change of kind included, a move not) and for a part's details; removing the finishing steps all at once, which leaves the parts as they were (`model/edit.test.js`); a job's course, "Whichever is next", and a course that goes.

**Drawn** (`views/food.test.js`): every example plan with each step and each About opened in turn; the verdict's two sentences, its pinned steps (three named, then "and 2 more"), what counts as pinned, and one bubble at a time; the hob groups ("Which zone" starting with "Placido decides" and listing every zone, "Cooks in" as nothing, his choice, or a pan, frying pan or casserole, "At least" only under "Placido decides"); "Goes on" in each form, and the issue in its place when there is no zone or no pan; the plan's panel and every action in it; "+ Add a food" a second time after the last food, and not on an empty menu; a folded and an open card; tabs (roles, the chosen one, the roving tab stop, times, marks, LAST, badges, the name being typed); a food of one part, with "+ Add a part" and no "+ Split into parts"; the rows; an editor's title, its groups by kind and what's left out; "Cooks in" and when "What kind" and "At least" show; "Goes in"; reminders; "Undo changes" on and off; the order of an editor's foot; the arrows and their ends; About for a part, for one part and for finishing, and its title as a button inside the heading where there is a Name and plain words where there is none; the removal at the foot of a part's steps and of the finishing steps, with none for a food's only part or beside an open About, and what its question says; the jobs table and "For"; no "you" or "your", and times of day as the only mono. "Needed for" on a part's About: only in a food of more than one part and never on finishing steps; its choices and their order, with an unnamed step, an unnamed part and an unnamed reminder; a choice that would lead back to the part left out, through one part and through two; the label after it in both forms; the About row's line, with and without "ready early", and no "Straight to the finish"; and the tab's times. A removal's sentence when another part is needed for what is going: for a reminder, for a step with its reminders, and for a part after its own note; each part named, one with a plural name reading "are"; nothing said of a "needed for" that doesn't count.

**In a browser** (`browser/test_food.py`): one thing open at a time, and Done giving the focus back to its row; tabs from the keyboard (arrows, Home, End, F2, Enter, Escape); a tab's name and a food's name typed where they're read, in the same place at the same size, with a solid underline, the food's wrapping on a phone; the open header pinned while its card scrolls; arrows that move a step, a part and a food, keep the focus and stay under the finger; a new oven step starting in the same dish, a hob step's zone and pan set by hand and left to Placido, with "At least" coming and going, the field keeping the focus and "Goes on" saying his choice, and going back to "Placido decides" when moved before it; "Undo changes"; "+ Add a part" on a food of one part, which adds a second and opens its About with the cursor in its name, and "+ Add a finishing step"; each of the two "+ Add a food" adding one food at the end of the menu, open, with its name ready; a pinned step's link in the verdict; a job's course and its bare "✕"; at 1366 wide, four tabs and "+ Add a part" inside a strip that doesn't scroll, and at 1180 the tabs narrower to make that so; from 900 px, at 900 and 1366 wide, for About and for a step, the open row's box reaching its editor's edge and going no further, the page not scrolling sideways, the row the same on its left, top and bottom as one held to its column's width, and lying over the editor where the two meet; under 900 px, the editor under its row and the tabs scrolling in their strip while the page doesn't, with the chosen tab brought into sight; a dot in a row that wraps staying with the words before it, at four sizes; a field keeping the cursor while its change is drawn. `browser/test_typing.py` types in a food's name, a step's, a reminder's, a part's, a tab's and a job's through a redraw, and checks a run of taps on Food ends as the page drawn afresh. "Needed for" chosen on the chestnuts' About, at 1366 and 390 wide: the list has a row to itself, the tab's times, the label and the About row follow, the list keeps the focus, and "Undo changes" and "Serving" each put it back; removing the step a part is needed for puts the part back on serving, in the saved plan and on its tab. Removing a reminder the chestnuts are needed for: the question says so, the chestnuts go back to serving, and "Undo changes" in the step's editor brings back the reminder and what the chestnuts were needed for, with nothing left to undo. A part removed from the foot of its steps: the question names it, "Keep it" gives the focus back, and after "Remove" the tab before it is chosen and has the focus with nothing still open; the first part from its About; the finishing steps all at once; and with no tabs left, the focus on the food's own button; the same after the last finishing step is removed from its own editor. At 390 wide the part's removal starts a line of its own inside the panel and the food's ends its line under it, and each of its two lines when its name is long; at 1366 and 820 wide it is on the row with "+ Add a step", straight after the ready time, with the food's at the right, and in the rows' column beside an open editor. A press on the title of a part's About, and Enter with the focus on it: the cursor is in Name with the name selected, also when it was in the name already; the title is still the heading, 48 px tall, with the name underlined as the chosen tab's is; plain words for the finishing steps and a food's only part; a press leaves the Undo line of a tick as it was; and "+ Add a part" still opening with the cursor in an empty Name that shows "e.g. chestnuts". An editor's foot at 1366 wide and on a phone: the removal at its left end and apart from the rest, each button to the right of the one before or on a lower line, "Done" last and at the right end also where the foot wraps, an oven step's foot in two lines at 390 wide, and "Undo changes" and "Done" together at the right where there is no removal.

## Tokens and controls

- No type size, colour, corner or space is written out anywhere but `css/tokens.css`: not in the stylesheet, the views or the kitchen sink (`tokens.test.js`). The one width a container query has to write out, where a microwave bar changes to half-size pulses, is held to the pulse tokens there too.
- A kit, shelf or setup name inside a line loses its first capital unless its first word is in capitals, and no line lower-cases one whole; no interface string says "you" or "your" (`strings.test.js`); a grill row and its sheet show a tin called "QZ 90 shallow (1)" as typed (`views/grill-microwave.test.js`). The shapes of the timeline marks are drawn in pixels of their own.
- Every button, and every label that stands for a file chooser, is exactly one of the six control styles; everything that adds looks the same, with "Add the built-in Christmas example" on Save the one exception, a link in a sentence; confirm boxes put keeping first and in pink; the button that goes ahead comes last, "Done" in every editor's foot on Food with the removal first, and "Make this setup" after "Not now" on Kitchen; every removal looks the same and nothing is "deleted"; standalone times come from one function (`views/controls.test.js`).
- In a browser (`browser/test_controls.py`): how big every control's tappable part is, cook mode's included, with the rehearsal bar held to the header's 48 px on Plan too and a lane's bars held to a tap area of 44 px each way in "Order by oven", Save at 48 px in each of its states (plain, the paste box open, after a load, and with a copy that can't be read) and the first visit at 48 px, a file chooser measured by its label, the header's tabs at 48 px on every size, that no two ticks in the now column overlap, one left edge per page, the times and titles on Plan in straight lines, "Start cooking" pink only when nothing is broken, and that a press shows.

## Plan: lanes, sheets and the day bar (`model/lanes.test.js`, `views/plan-page.test.js`, `browser/test_plan_lanes.py`)

**The model, with no page** (`model/lanes.test.js`): `lanesOf()` takes the track's width and how wide words are as numbers.

- **Scale:** 5px to a cm; 7 where the smallest shelf space is 4 cm; 220px for an inside 60 cm tall, even where that leaves a space under 28px; 64px and no scale for one setup of one shelf.
- **An oven's lane:** tinted from "turn on" to "turn off"; heating until the food goes in; shelf lines from "turn on" for its first setup, and after a move from the end of the gap, until the oven is off; its shelf and heat rows kept for its sheet.
- **Bars:** on the shelf's line, as tall as the food or its dish, 26px at the least and its shelf's space at the most. Two on a shelf: first in at the bottom, 2px apart. Three too tall for that share the space. A microwave bar is 28px on the foot, and joins a shelf's bars when that shelf is down there.
- **A move:** the moving shelves' lines stop at the gap and start again at another depth; the shelf that stays runs through, and so does a ham on it; the gap's words keep off that bar; with nothing in while they move (food out as the gap starts, in as it ends) the gap has the whole lane; a narrow gap has "↕" alone.
- **Captions:** what's already so at the left edge; two changes joined; none across the now line, into the next, or off the track, at 300, 1000 and the near window. "off" alone with room, left out with none, and in no joined caption at five widths, both windows and three times, for the test day and the real day. The heat alone where a setup and a heat have no room, and all of it with 50px more. Nothing moved past the now line once the next change has come, and the room a dropped setup name leaves used by the caption after it.
- **Hob:** a lane for each zone used, in the kitchen's order; a bridge over neighbours spans their two lanes and has none of its own; over zones apart it has its own.
- **By hand and Resting:** which kinds are in each; fewer lines than bars; no bar or name shares its line's space with another, or runs off the track, at 330, 700 and 1150 in both windows.
- **No two bars in an oven overlap**, at three times and three widths. **Nowhere to go** is listed apart with no bar. **Names:** inside where they fit, after the now line when it's in the way, never an unknown place; a badge takes room. **A badge that must show:** every bar has one at 120, 330 and 1150 in both windows; alone only where the name had no room; never with a temperature, off the track, or on another bar; and nothing at all for a bar whose badge needn't show.

**The views** (`views/plan-page.test.js`):

- By oven has the four sections, a bar for every row but the ovens' own, no stops, a spoken label with what, when and where, and two ways into each oven's sheet. A broken bar says so in words and has its badge before its name. On a track 150px wide every broken, late or "Check this" bar still has its badge, some of them alone. A step with nowhere to go is a row above the lanes.
- A step's sheet on Plan starts with its row, then its stops with their words, and keeps what it had; cook mode's has its stops under its title. An oven's sheet has its rows in time order, the action as the title, each with its stops as shapes. A table job's or wash-up's sheet is its row alone. A dotted stop in a sheet says what's assumed, and a tap on it confirms.
- **By time, every reminder has a row** at its time, among the others there: its two stops, its time, its step's key (so a tap opens that step's sheet) and its mark at its time, held inside the track. Not confirmed it reads "Not confirmed · assumed finished", and said "To do" after its time it is late. Each step's bar keeps a dot for each of its reminders. In "Show next 4 hours" a reminder outside the window has its row and no mark, and the window is no wider for the reminders. Off the plan's day its stops are off.
- **By time, a reminder's row reads as the rows around it:** for each of the real day's seven, the top line is the one its step's own row has and the line under it is the reminder as typed and where its step is ("Baste · Double oven, lower shelf"; a hob step's names its zone). Its stops are named as before ("Turkey: baste"), and cook mode's row for each is word for word what it was. A reminder with no name says "Check"; with no oven and no zone on the hob, each says the reminder alone, with no " · ".
- **By oven, a plan with reminders has nothing more for them:** the page is the lanes as `lanesHTML()` draws them from `planRows()`, which has no reminder, then the lines; no row and no stop of a reminder; and a dot for each reminder in the window, in both windows.
- Any-time jobs are in "could do" with their stops and "(any time)". The day bar's name has no pen; the date is words, a link when there's none, a field while edited; the picker comes after it; `index.html` has the two halves and the Key's button. The Key has no button of its own.
- **The axis:** over a hundred cases of two courses 30 and 15 minutes apart with now 10, 5, 0 minutes before and 5 after the first, at six widths and three windows: three flags, none overlapping on its row, none off either end, no hour under a flag's line. One course far from now needs one row.
- A time inside a sentence is marked up as a time; a duration and a ratio are not.
- **In "could do" a dot is inside the last words of the job before it,** after a space that can't break; the last job has none, and one job alone has none (`views/plan.test.js`). In a browser (`browser/test_phone.py`), in the calm day's rehearsal at 11:00 and 390 wide, each of the two dots is on the line of the last word before it, after it: none starts a line or has one to itself. Each is as dark as its job's name, not as pale as the "by …" words it sits in. At 720 wide, beside a job with no time whose name runs to three lines, "(any time)" stays on one line and the dot after it ends inside "could do".

**In a browser** (`browser/test_plan_lanes.py`), WebKit and Chromium:

- **Nothing overlaps in the lanes:** no bar, name, caption or gap's words touches another, none is across the now line or off the page, no flag touches a flag or an hour, and the page is no wider than the screen. At 1366, 1180, 820 and 390 wide, in both windows, at 11:45, 13:20 and 14:10, with the Key closed and open, for the Christmas example and for `tmp/plan-step/example-home.json`. That file is a real kitchen's and is never committed: where it isn't there its cases are skipped and say so.
- **The axis** with courses 30 and 15 minutes apart and now 10, 5 and 0 minutes before serving, in both orders and windows, Key open, at 1366 and 820.
- A bar opens its sheet; a tap on its dotted stop confirms it, closes the sheet and shows the "when" line. An oven's name opens its sheet; a tap on a stop there sets it and the sheet stays; a tap on the oven's space off any bar opens it too.
- **A bar's tap area** is 44px each way at the least, grown evenly around a bar drawn smaller, at 1366 and 390 in both windows: a finger on the middle of any bar meets that bar, and the page is no wider for it.
- **A broken bar's badge** shows, on top, on the page, and its fill has a 2px outline: on the example's plan gone wrong at 1366 and 390 in both windows, and on the real kitchen at 11:45 with Roast potatoes ticked from its sheet, where the bar lies over Turkey and its badge is alone.
- **With a keyboard, a bar's focus ring follows the drawn bar,** not its unseen tap area: no ring on the bar's own box, and a 3 px `--ok` ring 2 px off the drawn bar, at 1366 and 390.
- **The Key** docks at 270px beside a narrower timeline with nothing reaching under it, or at 820 as a block above the axis; its button shows pressed; nothing about it is saved.
- **The rehearsal bar:** "−5 min" and "+ 5 min" only in a rehearsal, 48px tall, moving the time by 5 and stopping at the first time; the slider's ends are the plan's first and last times.
- **The date** is given in place, saved, and words again once left; "Start cooking" is secondary until then.

## Status (`views/status.test.js`)

- A row has one status, the worst, and never the badge of another: over every example plan and the real day at several times.
- No status symbol is drawn outside its badge or its mark, and each is written once in the code.
- The three stops: their order, each a button named by its word, pressed or not, in a group named for its job; a dotted one says what's assumed; two stops for a job with no length; off with no "now". The "when" line's words and buttons.
- The hazard stripe is measured against the bar's own course.
- The Key has every mark those days draw.
- In a browser (`browser/test_ticks.py`): nothing covers a stop while the "when" line shows, on an iPad either way up and on a phone. A dotted stop confirms with no box; the "when" line moves a time earlier, starts its 8 seconds again at each tap, offers the plan's time only when it's earlier, and its Undo puts everything back; the stop a job is at changes nothing and shows when; the stops at the top of a sheet have their words and a tap closes the sheet; the keyboard works them. By time, each of the day's seven reminders has a row: it reads "Roast potatoes", then "Baste and turn · Single oven, upper shelf", and its stops are named "Roast potatoes: baste and turn"; its mark is drawn as the dot on its step's bar is and is right above or below it, a tap on the row opens its step's sheet with the step's own stops, a tick on it changes that reminder's progress and nothing else's, and holds through the half-minute redraw and a reload; by oven there is no such row. With the turkey's rest brought forward, only assumed started or ticked "Going": the main's time changed from 14:30 to 14:10 and back without leaving its box puts the rest's end back to 14:10; once the box has been left, 14:30 typed again leaves it at 13:50. In a rehearsal, with the rest brought forward and the main moved to 15:10 on Food: the roast put back to "Going" in cook mode leaves the rest to do at 14:05, and "Finished" at 13:35 leaves it there, not finished before the turkey came out.
- Two tabs (`browser/test_two_tabs.py`): a stop tapped in one shows in the other, and so do a time moved earlier and the Undo.

## Which version this is (`version.test.js`)

- What publishing writes is the short commit and its date, and the app can read it. A copy that wasn't published says so.
- Save doesn't show the stamp.
- In a browser (`browser/test_offline.py`): the first opening after publishing is the new version, even within the 10 minutes GitHub Pages lets a browser reuse a file, in the footer, and Save has no stamp of its own.

## The first visit, the header and Save (`views/backup.test.js`, `model/device.test.js`, `browser/test_welcome.py`, `browser/test_saved_data.py`)

Drawn (`views/backup.test.js`):

- Each sentence for what has changed since the last copy: one plan, two, three, more, only the kitchen and kit, both (the plans' sentence alone), nothing. The last copy's time and day, the date line alone, and "No copy yet."
- Keep a copy counts what goes in the file, and one of a thing is singular.
- The page is three blocks, each a section named by its heading, then the laptop note; "Download a copy" is its one primary button in every state.
- Bring a copy back: a chooser that is a real file field inside its label, the link to paste, the status region, the example as a link in its sentence, and no second button. The paste box keeps what was typed. A refusal is said in the status, with the badge.
- Start again: two links, the file one a real file field. They ask two questions: swapping asks about the file and names its plans, with "Swap"; emptying asks about the lot and names none, with "Empty it". Both say the same note and offer "Keep what's here" first.
- Saved data that can't be read: on Save, Placido's bubble with the broken badge, his words and the unreadable copy; on other pages the notice's sentence, with "Save" a link and no button.
- The first visit: the logo and its tagline are the one `h1`; Placido's hello; three numbered rows, each a link, in order; two secondary buttons and no primary one; the Home Screen note only when asked for.
- The header: the face, the name with no tagline, and five tabs that are links, Cook first and Save among them.
- Nothing on these pages says "you" or "your", and "I" is only in Placido's bubbles.

Which device (`model/device.test.js`): an iPad (which says it is a Mac with a touch screen), an older iPad and an iPhone in a browser tab are told about the Home Screen; the Home Screen app never is, however it says it is one; nor a laptop, a touch laptop or an Android phone.

In a browser (`browser/test_welcome.py`):

- **When the first visit shows:** a fresh browser with no page in the address, with no header and no rehearsal bar; an address with a page opens that page, untouched or not; once anything has changed, no address opens Plan; looking around is not a change; saved plans open Plan; the manifest's start address has no page, and the Home Screen app starts on the first visit, with no Home Screen note.
- **What it offers:** each numbered row is one link to its page, tapped at its far end, and leaves the starter as it was; "Load a saved plan" opens Save; "Look at an example" adds it and opens Plan with it open.
- **The Home Screen note** shows for an iPad and an iPhone in a tab, under the buttons, and not in the Home Screen app or on a laptop.
- **How it sits:** one column, centred, nothing scrolling sideways at 1366, 820, 390 and 320 wide, the bubble no wider than 760 px, the logo whole inside the screen; the bubble's tail above it, under his face.
- **The header:** one line, 60 px tall, on each page, with "MISE EN" and "placid" on one baseline and the tabs on that line at the right; the open page underlined in pink; Save a tab like the others, opening a page and no sheet; under 600 px the five tabs on one line of their own, down to 320 px, and from 600 px one line; the rehearsal bar straight under it; none in cook mode.
- **Old ways in:** Food's "+ Add plans from a file" is a link to Save, and no control on any page opens a sheet for saving or loading.

In a browser (`browser/test_saved_data.py`), saved data and Save:

- Plans that can't be read (cut short, from a newer version, with no plans, without a menu, not JSON) are kept on every page and in cook mode: the notice says so and links to Save, where the bubble has the copy to download; looking leaves the originals where they are. With no page in the address Plan opens, not the first visit.
- Changing the new plan keeps the originals apart; "Download a copy" fetches the originals until something changes and the new plan after; the bubble is there next time; removing the unreadable copy asks first.
- "Empty the lot" keeps the originals, and with them unread opens Plan and its notice.
- A plan no page can draw gives a page and keeps it. A full browser says so until it can save. Originals that can't be kept aren't written over. No storage at all still opens. A tab older than the saved plans stops saving.
- A damaged paste is refused and nothing changes; so is a damaged file from either chooser, with nothing asked.
- Laptop to iPad: "No copy yet.", then the date and "Nothing has changed since." after a download, with no new field in the file; on the other browser choosing the file brings its plans in at once, in a status region, the same file again adds nothing, and the open plan stays open.
- When the copy was made is remembered across a reload, with its time in mono.
- "Swap everything for a file" asks first, naming the file's plans; kept, nothing changes; the same file can be chosen again; replaced, Plan opens. "Empty the lot" asks first, then it is a first visit, with nothing kept of the last copy, and still one after a reload.
- The example is added too, from its link in the sentence. Adding to plans that can't be read keeps the originals. A changed plan is added with the time, and one tap switches to it on Plan. Loading into a fresh browser opens the plan the file had open.
- "Paste JSON instead" opens the box with the focus in it; nothing pasted says so; a refused paste stays in the box; closed and opened again, the box keeps what was typed.
- What has changed since the last copy: nothing after a download; a rehearsal and its ticks are not changes; a renamed plan is named, and still is after a reload; a copy clears it; a renamed kitchen gives the kitchen's sentence. A date with nothing kept to compare, or with something unreadable kept, shows alone.

## Kitchen (`model/ovens.test.js`, `model/kitchens.test.js`, `views/kitchen.test.js`, `browser/test_kitchen.py`)

Two fixtures in `tests/helpers.js`: `fourSetups()`, and `homeOvens()` with `homeKit()`, an invented kitchen of three ovens and its kit, every name and measurement made up. Its bottom oven has four setups whose base shelf is the only one in all of them; its top oven has one rack on one of three runners; its combi has one unnamed setup.

**The inside of an oven** (`model/ovens.test.js`):

- A shelf is drawn as deep as the headrooms down to it. In `fourSetups()` with each upper shelf given a name of its own, the inside is 28cm tall and the lower shelf is at 28 in all four setups.
- `fourSetups()` as it is calls its upper shelf "Upper" in three setups, which the planner takes as one place: it is drawn 22cm down in all three, the lower shelf 42cm down in all four, and the inside 42cm tall.
- The base shelf of that kitchen's bottom oven sits at 29.5cm in all four setups, and the inside is 29.5cm tall. In its top oven nothing is in every setup, and the inside is as tall as its lowest runner.
- An oven with one setup has nothing that stays put; one with no shelves has no inside.
- A moving shelf listed under one that stays put keeps its own headroom below it.
- A place in two setups of three, with different headrooms above it, is drawn at one depth in both, the deepest it comes to. It doesn't stay put: only a place in every setup does.
- Two such places, listed in opposite orders in two setups, can't both have one depth: they are drawn as listed, and `outOfOrder` names them. A place listed below them keeps its one depth.
- What becomes of a shelf when the setup changes: it stays put, is in the same place in some setups (named), or moves.

**What fits** (`model/ovens.test.js`): for a shelf, every piece of kit but pans fits, is too tall for it, or is too big for the oven, and a piece exactly as tall as the headroom fits. For a piece of kit, the ovens where it fits on at least one shelf of one setup, the reason when there are none, and an oven that only microwaves isn't counted.

**Shelves and setups** (`model/kitchens.test.js`):

- A new shelf goes first with half the first shelf's headroom, and the shelves below stay where they were; an odd headroom splits without losing any; in an empty setup it gets the whole inside.
- A shelf moves one place within its setup, keeping its id and headroom, and not past either end; the other setups are untouched.
- A new setup starts with the shelves that stay, each with the headroom that keeps it where it is, and crisping as it does elsewhere; every id there before is unchanged; with none, one shelf as tall as the inside; with no name, "Setup 6".
- **A new shelf's name:** an oven with a "Shelf" 25 cm down gets a second setup with nothing staying, and its shelf is "Shelf 2": set 10 cm down, the oven has two places, where two shelves called "Shelf" are one. "+ Add a shelf" takes the first of "Shelf", "Shelf 2", "Shelf 3" free in every setup of its oven: the other setup's names count, a name that has gone is free again, capitals and outer spaces make no difference, another oven's names don't count, and no shelf already there is renamed. A shelf that stays keeps its name, and the picture of the setup being asked about shows the name its new shelf will have. Copying a kitchen, saving and loading, and adding from a file change no name, with two shelves of one name at two heights among them. Shown that they can fail (`tools/app/mutate.py`): each of the two places a new shelf is named, the comparing of names, and the first free number.
- The first time an oven gets a second setup, the one already there becomes "Setup 1".

**The same tin twice** (`model/kitchens.test.js`):

- Two pieces look like one when they are the same kind with the same name, whatever its capitals, outer spaces or "(loaded …)"; another kind, or a number, makes it another thing.
- "Make them one" keeps one entry for every plan, with the measurements chosen: the step that used the other uses it, its pin and where Placido last put it included, and `onlyFor` and `withoutKit` are tidied. The other way round keeps the first entry's measurements and loses a "(loaded …)" from its name.
- **No example plan breaks:** each piece of the Christmas example's kit in turn is given a twin that half its steps use, and made one; no plan has a new problem.
- "They're two" gives the second the first free number.

**Drawn** (`views/kitchen.test.js`): "Frying pan" in the Type list and the Frying pans group after Pans, its row a pan's row; the kitchens' tabs and their lines for one, two and three plans; the panel's head; a folded oven (one button, its line, its small pictures and what a screen reader hears); an open one (its fields in one row, more than one open); a setup's picture (the box's height, each shelf's place, the stay-put mark, words only where a space is 18 px tall, the scale dropping for a tall inside, the small pictures); the pictures as tabs, and one setup with no name; the shelves' table, its arrows and its two lines under it; "Same place in …"; every form of "What fits"; the question a new setup starts with and its one primary button; an oven with no shelves; the hob's table; the kit's groups, a pan's three fields and each form of "Fits"; a piece only some plans use; the band and its second question; and that no words on the page, or in its removals, say "you" or "your". Removing a piece of kit, and removing a hob zone, each says its steps go back to Placido.

**In a browser** (`browser/test_kitchen.py`, WebKit and Chromium):

- Kitchens are tabs joined to their panel, and the arrow keys, Home and End move between them.
- An oven opens and folds, more than one can be open, the focus stays on the button, and none of it is saved: a fresh page starts folded.
- A new oven starts open with its name ready to type over, and so does a kitchen's only oven.
- A setup's picture: its box, outline, fill and scale; a moving shelf 3 px in `--oven` and a stay-put one 4 px in `--ink`, each with its foot at its depth; every word inside its picture, those of a 20 px space at the top of one included (5 cm typed in the table), and no words in a 16 px space. The pictures are tabs, from the keyboard too.
- The arrows move a shelf and the focus stays on the button pressed, which then does nothing when it has nowhere to go.
- A new shelf goes first with half the headroom; a headroom typed in the table is kept, and the picture follows; a second new shelf is "Shelf 2", in what's saved and in its name field.
- Adding a setup: the question has the focus, the stay-put shelf is first and ticked, the new tab's picture follows the ticks, a name typed survives the page's own redraw, nothing is made until asked for, the setups there before are untouched, and "Not now" gives the focus back. "Not now" is on the left of "Make this setup", on one line; at 390 wide "Make this setup" is under it, both at the right.
- An oven's first new setup names the one already there; with nothing ticked it has one shelf as tall as the inside; the setup shown is removed through the confirm box.
- A piece of kit moves group when its type changes and the focus goes with it; an empty group goes; a new piece has its name ready to type over.
- "Fits, in this kitchen" follows the sizes as they are typed, to "too big" and "too tall".
- The same tin twice: the band above the table, its second question, "Not now", and the kit and the step afterwards; "They're two" names the second. The second question belongs to the pair it was asked about: once they are named apart nothing asks, and named alike again the band starts from its first question.
- A table has one small bold header row over a 2 px rule, rows at least 52 px tall, a bare "✕" 48 px square, and no field with a label of its own.
- Below 900 px wide (899, 820 and 390, and not at 900 or 1366) a row is a block of fields, each labelled with its column's name, and nothing is wider than its table or the page.
- Every control in an open oven and in a setup's question is at least 48 px, at 1366, 820 and 390 wide.
- **"+ Add a shelf setup" is never scrolled out of sight:** at 1366 it follows the last tab; at 820 and 390, where four tabs and the button don't fit on one line, it is under the setup's panel at its left, inside the oven's card, with nothing over it. The chosen tab still covers its panel's top edge. The strip scrolls by itself only when the tabs alone don't fit (390), and the button doesn't go with it. The new setup's tab is in view when the question opens, and "Not now" puts the button back with the focus.
- The button follows the page's width as it changes, and stays put through a redraw and a change of tab.

Typing in a kitchen's name, an oven's name, a shelf's name, a zone's note and a piece of kit's name is in `browser/test_typing.py`.

**From the keyboard** (`browser/test_keys.py`), on Food, Kitchen and Plan:

- Entering a one-line text or number field by Tab or by a click selects what's in it, so that typing replaces it; a second click puts the cursor down, and a redraw selects nothing again. A note of several lines keeps its text and takes Enter as a new line; a time is left as it is.
- Enter moves along a row of kit, a pan, a hob zone, a shelf, a job, a course, a reminder and a step's editor, taking in what was typed; from the last field it adds exactly one row and puts the cursor in its first field, selected. Held down, Enter moves once and adds once. In a name typed in place, a list and a part's own details, Enter keeps its meaning and adds nothing.
- With no date, cook mode's banner has "Rehearse it" and "It's today" side by side, in that order; "It's today" saves today's date, and the stops work. With a date that isn't today there is only "Rehearse it".
- The logo is the page's one `h1` and a link to Plan, 48 px tall, reached by Tab.
- Told it is shown as an app of its own (Chromium only), the header is 16 px taller with its content 16 px lower, and so is cook mode's top.
- An oven's heating time is 10 on Kitchen; changing it moves the oven's "turn on" row on Plan; emptied, it is saved as nothing and counts as 10; an oven that doesn't roast has no such field.

## Cook mode

The axis's flags (`views/cook-flags.test.js`), boxed at the widths WebKit draws them:

- **Nothing covers anything:** the example's two courses, Placido's fix with both courses moved and with one, and three courses half an hour apart, at axis widths from 196 to 480 px, with now every six minutes and none, and the window every three minutes: no flag on another flag or a time, none off an end of the axis, none away from its line.
- The example: no serving flag is ever left out; "now" is only on an axis under 260 px, and never where the window opens.
- The "now" button a row down under a serving flag that reaches it, from the left of that flag's line and from the right, and up beside one that doesn't.
- Two serving flags with no room side by side: the later a row down, the times it would cover left out; "now" a row down with them, and pinned at the axis's start at 196 px; side by side from 276 px. It is the later that goes down, whatever "now" would rather, and of three courses the last.
- A flag pinned to the end of an axis too short for it on either side, and never on one with room.
- Placido's fix: the proposed time a row down, left of its line or right of it; what is left out first when there's no room. The order is strict: with three courses and a fix, where one flag out is not enough, the old time and "now" both go and every serving flag is drawn; and across four sets of courses, six widths and every window, no serving time is out that would be drawn without the old times and "now", no proposed time that would be drawn alone, and "now" is not out for an old time. Two proposed times with no room in one row: one takes the top row and an old time is left out for it; in the example, at every width, window and time, no proposed time is left out.
- Now out of view: its button is there whatever the courses, the width and the window, with or without a fix, at now's end of the axis and over nothing. Where it has room in neither row the later serving flag is left out for it, and an old time before that.
- `cookDayHTML()` draws that axis with the real width, courses and time, and a line for every serving time whatever became of its flag.

As HTML (`views/cook.test.js`):

- After any one tick, the rows are in the order of the plan's times, the ticked row's time is what it was, and rows whose times haven't changed are in the order they were in.
- While a tick can be undone, no row changes place or folds, whichever row was ticked.
- The fold's counts, done and not confirmed, and that Show puts those rows back in time order.
- Titles say the food first, reminders included.
- The preview: every row that would move says "Was" and its old time, shows its new one and keeps its place; a bar's ghost is as far behind it as it moves; nothing else has a ghost; rows under way say they stay; the old serving flag and line fade and the new ones are there.
- Placido's two buttons, in cook mode and on Plan: "Not now" then "Make it so" in the page, the second the primary one; one "OK" where he can do nothing.
- Placido's bubble gives the number of steps that move, and after "Make it so" "Was" is on those rows only, for as long as the fix can be undone. Undoing the fix puts a step ticked since back at the time the plan first had.
- The status slot: the late card for one late job, bands for more, "and 2 more late" from a third; the not-confirmed band, whole and shrunk. A job at stake is the first card.
- The next course at the foot; the last line's count; another day's banner, with every tick off.
- Held cards: none comes or goes, and a ticked one shows its new stop.
- Everything under the pages row is in one box, the one that scrolls in two columns: the top line and the pages are outside it, another day's banner is inside it, and the any-time panel has no such box.
- The flags: just after the last course the "now" flag is a row down, clear of the serve flag, with no time under it; and at every other minute of the day, with the window at now and dragged, no two flags overlap, none runs off the axis and no time sits under a flag that is a row down. On a narrow axis (a laptop window's is about 290 px) the flag stays left of its line while it fits there, and is a row down only where the axis's start would cut it.
- A reminder at either end of the window has its mark whole, just inside the track; a minute outside the window, at either end, it has none.
- **Every reminder has a row:** the list has all seven of the real day's. One still ahead is at its time, among the others there and in name order at one minute, out of the group, with two stops, where its step is (a shelf, or the hob's zone) and its mark at its time. Confirmed, it folds; said "To do", it stays as a late row out of the group; held, it keeps its place. The reminders of a step that is over and confirmed fold with it, and those of one only assumed over are in the group. "to go" counts each one not finished that comes before the course, one fewer when one is finished, and none after it, and agrees with the list. A fix that's only proposed moves no reminder's row: the rows are in the order they were in, each moved reminder says its new time with no "Was" and no ghost, and without the plan as it was the order is another. In a rehearsal a reminder is a row until the clock is five minutes past it, then folds, as an oven to turn on does, and comes back when the clock goes back; there is no group.
- **Next:** one full card and a queue of four at most, the time over the name and the stops as shapes; the card for a job the meal depends on still first. Cards go to food jobs, and the line under the queue counts the kitchen jobs due by the last card; its sheet has each as a row with its stops. With no food job coming, kitchen jobs take the cards and there's no line. Held, the line counts those of its jobs still to do, or leaves a gap its height.
- **Any time:** the button counts every job with no time that isn't finished and every step that could start now, a hands-on one only while a cook is free, and isn't there with nothing to count; a step with a card isn't counted again. The panel: its head, its sentence, each job's card with its detail and worded stops, the serving block, and a finished job held in it.
- The top of the column: the face, then "Exit cook mode" as a secondary button that is a link to Plan, and the clock; the pages with Cook chosen, and Key. No wordmark. In a rehearsal the button says "Exit", named "Exit cook mode", with the REHEARSAL tag after it. On another day the button is as on the day.
- The "To confirm" group: its header's count and time, its rows in time order with dotted stops and no badge, a reminder's row with two stops and its dot once the window reaches its time, the fold with only what's finished and confirmed, the group held while its Undo shows, and none in a rehearsal.
- The held status slot: a ticked late card keeps its shape and height with its new stop; two bands stay two bands whichever is ticked; "and 2 more late" counts what it stands for and leaves a gap when that's nothing; the to-confirm band leaves a gap; a newly late job comes in under the held one, and the broken box at the top.
- In cook mode no step's sheet has a control that changes the plan but its stops. The Key starts with its title, the theme and Close, and ends with the version.
- **The window, moved:** it opens at now, and started anywhere else the axis's times, the serving flags and lines, the now flag and line, every bar, each reminder's mark and the cuts at the window's edges are placed by where it starts, with the list's rows and their order unchanged. It stops at the day's first row and its last end or course, each with 20 minutes of margin, folded rows counted, and where it opens is always within reach.
- **Now out of view:** the flag at that edge, a button named "Back to now", and no now line; in view, and at the window's very edge, the flag as ever and no button. The flag goes under a serving flag in its way, and the axis has no time there. The axis takes the focus, has its name, and keeps its place in the page.
- A plan with no now: the window moves and there is no flag. The fix previewed with the window moved: the old bars, the new ones and the serving flags are all placed by where it starts.

Drawn, in WebKit and Chromium (`browser/test_cook_window.py`), on the calm day at 13:20:

- **A sideways drag with the mouse** moves the window as far as the pointer moves, in two columns, in one and on a phone, on the day and in a rehearsal; an up-and-down one scrolls the list by as much and moves no window; neither opens a sheet nor changes what is saved.
- **A tick tapped straight after a finger's drag is not lost** (Chromium, sent real touches): a sideways swipe that lifts while still moving, then a tap on a stop 0.05 s and 0.3 s later, four times over, in two columns and in one. Each tick is saved and the window has moved. Without the drag's first move kept from the browser (`preventDefault()` on `touchmove`), Chromium starts a fling when the finger lifts and throws away the tap that stops it: the test fails every time.
- **With a finger** (the pointer events a browser sends): sideways moves the window, up and down moves nothing, and the axis, the tracks and the rows' tap areas all say `touch-action: pan-y`. In Chromium, which can be sent a real touch, a sideways swipe drags the window and an up-and-down one that starts on a track scrolls the page.
- **A sideways wheel,** and Shift with the wheel, move the window and scroll nothing; an up-and-down wheel scrolls the list; over the titles a sideways wheel does nothing.
- **A drag is not a tap:** started on a row, with the mouse and with a finger, it opens no sheet and ticks nothing, let go over the stops too; a press that barely moves still opens the row's sheet from its track; a stop takes a tap straight after a drag.
- **The flag:** not there while now is in view; at the left edge with its arrowhead when the window is dragged on, at the right when dragged back; a tap brings the window back and leaves the focus on the axis; so do 60 seconds with the clock faked, and 55 don't. At either edge, in two columns, in one and on a phone, its tap area is at least 44 px each way, stays on the page, and the page never scrolls sideways.
- **It stays where it was put** through a tick, a sheet opened and closed, and the half-minute redraw; a redraw in the middle of a drag doesn't drop the drag; nothing is dragged under an open sheet; leaving cook mode and coming back, and a reload, open it at now.
- **The limits:** dragged as far as it goes each way it stops, with the first bar in view; held at an end, it starts back the moment the drag turns round.
- **The keyboard:** Left and Right on the axis move it half an hour, no further than the day goes; the axis keeps the focus when the flag comes; Tab reaches the flag and Enter on it comes back.
- **No flag covers another flag or a time, or runs off the axis:** the window moved with the arrow keys from where it opens to the day's end, back with a tap on the "now" button, towards the day's start and back again, at 1100 wide at 13:20 and 14:50, at 1366 at 14:50 and on a phone at 13:20, and at 1100 and on a phone with Placido's fix showing, with every flag and time boxed at each stop. At 1100 the later serving flag is a row down. Whenever now is out of view its button is there with nothing over it, and a tap on it puts the axis back as it opened; in view, now has its line and no button.
- **The plan isn't worked out again** by a drag, a wheel, a key or the flag: `compute()` is counted, as in `test_each_tap_works_the_plan_out_once`.
- **The way out stays in view,** at 1366 × 540 (one column by its height), 1024 × 768, 820 × 1180 and 390 × 844, scrolled to the bottom: the one row of pages and Key is 8 px from the top, the size and place across it had, on one line with nothing cut and nothing showing through beside it; each page and Key is in view and takes a tap; the axis is 8 px under it (not on a phone); Plan leaves cook mode.
- **A row brought into view** in one column, the "To confirm" group's header, the first row and a later one, rests below the stuck row and the axis; the first row's stops take a tap and its time is clear; a sheet opens over the stuck row.
- **At 390 wide the now line crosses no words:** at every point down the now line, with the window at now and dragged, what is on top is never a row's time, its name or the folded row's words.
- **Two columns are as they were,** at 1366 × 1024, 1366 × 768, 1180 × 750 and 1195 × 642: the row is in the column and doesn't stick, the axis is at the top of the day, the page is the height of the screen, each page and Key is in view without a scroll, and Plan leaves cook mode.
- **The top line,** at eight widths from 1366 to 390, on the day and in a rehearsal: the face, the button and the clock on one line, the button straight after the face and at least 44 px each way, nothing cut, nothing overlapping and nothing outside the line. On the day it says "Exit cook mode". In a rehearsal it says "Exit", and the tag is on the line where it fits and on a line of its own under it in the column and at 390.
- **A tap on "Exit cook mode"** leaves cook mode for Plan, at four sizes, on the day and in a rehearsal, with nothing saved changed; Cook in the header comes back.

Drawn, in WebKit and Chromium (`browser/test_cook.py`), in the states `tools/shots.py` pictures (`COOK`):

- **Nothing covers a stop or a row,** in every state, at 1366 × 1024, 1024 × 1366 and 390 × 844: each stop, each time that's a link, the group's button and each row is scrolled into view and what's at its corners and middle must be itself. No row lies on another, no block of the column on another, no flag hangs below the header, and the page is no wider than the screen. The same with the "when" line showing.
- **The column never grows past the screen:** every mix of broken box or bubble, 0 to 3 late jobs, the not-confirmed band, the REHEARSAL tag and the "can't keep the screen on" line, at 1024 and 992 px tall, with the example's words and with very long ones. The tag never comes with the not-confirmed band: a rehearsal has nothing to confirm. Each must fit with one to five whole cards, with nothing that mustn't be cut cut, and with what gives way doing so in the order in SPEC.md: the full card and "Any time" always show, and words are cut only once the queue and the oven and wash-up line have gone.
- **A column that can't hold a mix scrolls, with nothing trimmed:** the same mixes at 750, 642 and 585 px tall. Some fit and some don't; what `fitColumn()` returns agrees with what the column measures; a column that scrolls has no words cut and has lost its queue and its oven and wash-up line first; and a column whose words are cut fits, so trimming alone never leaves one that scrolls.
- A screen under 1100 px wide or 560 px tall has one column, and the page scrolls.
- **A low, wide screen has two columns:** at 1195 × 642, 1280 × 585 and 1180 × 750, on the calm day and with the queue, opened by its address and by Start cooking: two columns, nothing in the column cut, the way out, the pages, the full card with its worded stops and the serving band all in view, the page not scrolling, and a redraw changing nothing.
- **A full column on a low screen is still one of two, and scrolls where it must:** the late card, two late bands, a job at stake, a rehearsal, Placido's bubble and the broken box with everything, at the same three sizes. Each has two columns and a page that doesn't scroll. At 1180 × 750 a late job, two late jobs and a job at stake fit. Where the column scrolls, nothing is trimmed, its bottom edge fades, and scrolled to its end the serving band, the way out and the pages are in view and the edge under the pages fades. The way out and the pages are in view as it opens.
- **Opened by tapping Start cooking,** not by its address: at 1366 × 1024, 887, 800, 750 and 642, on the starter plan and on a plan for another day, each with its "Not today" banner, there are two columns, the serving block is whole and inside the column, and a redraw changes nothing. At 1366 × 559 there is one. At 887 tall the late card, two late bands, the broken box with a late band and the not-confirmed band, and that band alone all keep two columns; at 800 the broken box with both has two as well, and its column scrolls, with nothing trimmed and its bottom edge faded.
- Only the six cook sizes are on screen (52, 34, 26, 20, 19 and 14), sheets and the any-time panel included.
- **The column that scrolls** (`browser/test_cook_column.py`), in a laptop window of 1195 × 642 on the plan's day:
  - With a late job, and with a broken plan and a late job: two columns; it opens at the top with its bottom edge faded and nothing trimmed; the serving band comes straight after the block before it and is out of view; scrolled to the end, the top line and the pages row haven't moved, every link and button in them still takes the tap, the serving band is in view and only the top edge fades; part way, both do.
  - It stays where it was put through the half-minute redraw, a tick on the Next card (which takes a tap when scrolled to, and is saved), and a sheet opening and closing. The any-time panel, opened from the end, gives the column back where it was. "Placido, please fix this!" works while scrolled.
  - A job set back to "To do" after its time, which makes a new late band, takes it back to the top, and so does one that breaks the plan; the half minutes before and after don't.
  - A wheel over the column scrolls it, and far past either end moves neither the list nor the page; a wheel over the list moves only the list. In Chromium, sent a real touch, a finger scrolls it and moves neither, and opens nothing.
  - Tab and Shift+Tab through every button under the pages row: each comes into view under the pages row, and the list and the page stay.
  - Arriving in cook mode from Plan at 11:45 with nothing ticked, a reminder due where the window starts has its mark's left edge at or inside its track's, measured in the same task as the first draw, on a track under 480 px; the next redraw leaves it there.
  - At 1440 × 900 the same states fit, with the serving band at the foot, no fades, and a wheel moving nothing; broken, late and not confirmed at once fits there only with its words trimmed, and doesn't scroll. With nothing late the laptop window fits too. In one column (1024 × 768, 1366 × 540, 390 × 844) the box is `display: contents`, nothing fades, and the page scrolls.
- **The column at its sizes:** the clock at 52 at the column's right; the pages 44 px tall with Cook chosen, and Key 48; the full card at 26; four queue cards with the time at 19 mono over the title at 20 bold and stops 136 wide; the line at least 44 tall; "Any time" the column's width and 48 tall; serving at 20 and 26. **A row is 64 px** with 52 px stops and a 22 px bar, and a title on two lines fits it with its detail, at 1366, 1180 and 820 px wide.
- **A tapped queue card holds** everything under the pages for 8 seconds, the same card under the finger, then leaves, and the queue fills from the plan.
- **The oven and wash-up line** opens a sheet of its jobs at the column's edge, which stays open while they're ticked; the line counts one fewer at once, where it was and as tall. With nothing left to count it keeps its place while it's held and shows nothing there. On a shorter screen it counts up to the last card that shows.
- **The any-time panel,** at 1366 × 1024 and 390 × 844: over the slot, Next and the button and never over the timeline, on the page's background with a 3 px ink line; Close 48 px tall and focused; a job finished from it holds for 8 seconds with its "when" line and Undo in the last line, then goes, and the panel stays; Close, Esc and a page each shut it. A long list scrolls inside it with the serving block at the foot.
- **Cook is a page:** first in the header on Plan, Food, Kitchen and Save, opening cook mode, on a day with no date too; leaving by each page and coming back by Cook keeps what was ticked and the rehearsal.
- **A ticked row keeps its place for 8 seconds:** every row in turn has a stop tapped, and no row's place in the list changes, at once or 7 seconds on; Undo puts everything back, but for a job that came due in those seconds, which joins the group. Then the row slides into the fold, without the slide under reduced motion. A second tick holds the first.
- **A ticked card keeps its place for 8 seconds,** showing its new stop, its stops where they were, in three states, and a tick on a row holds the cards too. Then it leaves and the next card slides to where it was, without the slide under reduced motion. In the rehearsal the card is the turkey coming out, finished 10 minutes early: its rest, the second card, leaves with it, is going in its row on the plan's word, and the third card slides up.
- **A ticked late job keeps its place for 8 seconds,** as the card, as a band, with the broken box above it and in rehearsal: nothing in the slot or among the cards moves, the same stops stay under the finger, and the row's stops agree. Then it leaves and the rest slides, without the slide under reduced motion. A tick on the row holds the slot too; Undo puts it back as it was; a held slot that no longer fits is let go and the two columns stay.
- The step sheet in cook mode has no Keep it here and no earlier or later buttons, and has its stops with their words, a tap on one of which closes it; Plan's sheet still has the buttons.
- **The "To confirm" group** is under the fold and above every other row, at the three sizes: its header, its rows' dotted stops and paler tint, the column's one-line band with no button, and it scrolls with the list. **All N went to plan** holds the group for 8 seconds, then it folds, and Undo puts it back. A tap on a dotted stop confirms one job, a reminder included, which leaves after its hold: the reminder folds with the rest, and Show has its row. An answer takes a job out too. A rehearsal has none.
- **A reminder's card and its row are one job:** on the calm day the 13:35 reminder has a queue card and a row, each with two stops, and the row's mark is at its time on the axis. Finished on the card, the row says so, and keeps its place through the half-minute redraw while it's held; Undo puts both back; finished on the row, the card says so; then the row folds, the card leaves, "to go" is one fewer, and Show has the row with its mark.
- **The now and serve lines run the whole list,** in two columns at 1195 × 780 with a list over three screens long: at the top, scrolled to the middle and to the end, each line's top is at or above the list's top edge and its bottom at or below its bottom edge, and every row is still in the list. At 1366 × 3000, where the list is shorter than its space, they reach the bottom of that space.
- **The list's box is kept through a redraw:** when "All N went to plan" takes the group's header away and the fold comes, the box the rows are in, its last row and the lines are the same elements as before, and the list has that one box in it.
- **The counts agree with the list,** with nothing ticked all day, at 1366 × 1024 and 390 × 844: the group's header, "All N went to plan" and the column's band each count the group's rows, two reminders among them; "to go" is the rows not finished and due before the main; and a reminder's row has a mark only where its time is in the window, whole and inside its track.
- **The column with every mix in it** counts the "In the oven" cards too: one goes only once the queue is down to one card and the line has gone, the queue's last card only once both have, and words are cut only after all of them. The tests about the whole queue use a screen 1440 px tall, which holds the two cards of 13:20 and the queue.
- **Saying when,** in cook mode: the "when" line takes the last line's place, moves a start earlier and goes after 8 seconds; its Undo puts back everything from before the tap; a time someone gave is a link to it, whose Undo puts that time back, on a row that's going and on one that's finished.
- **The stops keep their size** at 1366, 1180, 1024, 820, 700, 699 and 390 px wide: every control 52 px tall, every stop at least 44 wide, 136 across where they're shapes; beside the time and title from 700 px, under the title below it.
- **Everything in the Key can be reached,** at 1366 × 1024, 1024 × 1366, 390 × 844, 1366 × 700 and 390 × 500: the sheet is all on screen, the switch is beside Close (under it on a phone), the top row stays in view when the Key is scrolled to its end, the version is in view there, no swatch runs into its words, and at 1366 × 1024 nothing needs scrolling.
- Show and Hide; a tap that just misses a stop does nothing, and the rest of the row opens its sheet; a minute without a touch takes the list to its top, and a touch starts the minute again.
- The fix: previewed with nothing changed, "Not now" then "Make it so" the same height and 14 px apart, done, "Was" still there a minute later, and undone. At 390 and 1366 wide the two are side by side, each on one line with nothing cut off, filling the row, the pink one on the right, and Tab goes from "Not now" to "Make it so".
- **The only ways out are "Exit cook mode" and the pages:** the only links are the button, to Plan, and Cook, Plan, Food and Kitchen, with each kind of sheet open too, the oven and wash-up line's and an any-time job's among them; no field but the theme switch in the Key; the plan's name can't be typed in; sheets start at the column's edge.
- **A wake lock is requested** on entering, on coming back into view and on coming back from Plan; the line under the controls shows when it's refused.
- Each tap works the plan out once.

## The probe's estimate (`model/estimate.test.js`)

PLANNER.md section 8 says what `estimate.js` does. Nothing in the browser uses it, so it has no browser tests.

- **Three real roasts,** in `tests/fixtures/probe/`: a turkey crown, a half ham and a whole ham. Each file has the probe's readings, the target, when the core really reached it (`reachedAtMin`) and the Python reference's answer for every whole minute (`expected`). At every one of those minutes the state is the same, and `point`, `lo` and `hi` are within 0.2.
- **What the estimate promises on those three,** from the function's own answers at every whole minute and each file's `reachedAtMin`: once an estimate is first given, the state never goes back to `tooEarly`; the real time is inside the range at every minute an estimate is given; the point is never more than 8 minutes from it, and never more than 4 in the last 15 minutes; the first estimate comes at least 35 minutes before it.
- **The constants were chosen on the same three roasts that test them,** so these results show what the method can do, not what it will do on a fourth roast.
- **Made-up readings,** a core closing on steady oven air:
  - under 12 minutes of readings is `tooEarly`, and so is 13 minutes 45 seconds, where 14 minutes is an estimate;
  - five readings in the 20 minutes is `tooEarly`, and six is not;
  - a core that is level, falling, or rising by under 0.01° a minute is `tooEarly`;
  - oven air 2° above the target is `tooEarly`, and 2.5° above is an estimate;
  - 241 seconds of silence is `noReading`, with the last reading's time and temperature, and 240 is still an estimate;
  - a reading at the target is `takeOut`, also after a silence of any length, and one 0.1° under it is not;
  - a curve that puts the core past the target while the last reading is under it gives a range ending 3 minutes from now;
  - shuffled and repeated readings give the same answer as clean ones, on made-up readings and on the half ham, and so do two readings at one time that differ, whichever arrives first;
  - readings later than now are ignored, and a clock before the first reading or no readings at all is `tooEarly`;
  - calling twice gives the same answer and leaves the readings as they were.
- **Not held by any test:** the cooling-law curve's smallest rate, 0.00001 a minute. With the core rising fast enough for the straight line to answer, only oven air about 1,000° above the core gets under it.
