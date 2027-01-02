# Mise en Placid — how the planner works

These are the rules the prototype implements (`compute`, `timeBlocks`, `solve`, `costOf`, `fits`, `suggest` in `prototype-v0.10.html`). The numbers here have been checked against that code. They're tuning, not law, but change them only with a test that shows why.

All of this is pure logic with no page access. It's the part of the app that most needs tests.

## 1. Timing: work backwards

For each item:

1. `served` = its course's `servedAt`.
2. If it has a **finish**, the finish's last step ends at `served − finish.readyEarlyMins`. Its steps then run backwards, end to start, each one ending where the next begins. `needed` = the finish's first start.
   If there's no finish, `needed` = `served`.
3. Each **part's** last step ends at `needed − part.readyEarlyMins`. Its steps then run backwards in the same way.

So the chestnuts can roast early and wait, while the cabbage is steamed at the last minute.

**A part needed for another part.** A part can be needed for a step of another part of its food, or for one of that step's reminders, rather than for serving (`neededFor`; DATA_MODEL.md says when it counts). Its `needed` is then its **moment**: the planned start of that step or, with a reminder, that start plus the reminder's `afterMins`, which is the reminder's first time however often it repeats. A reminder that never comes, because the step ends first, means the step's start. The part's last step ends at its moment less its `readyEarlyMins`, and its steps run backwards as any part's do. Its `served` is still its course's time.

- Such a part is timed after the part it is needed for, so chains work: the marmalade for the glaze, the glaze for the ham. Blocks and units keep the menu's order whatever order they were timed in.
- Whatever moves the step it names moves the part: the serving time, that part's `readyEarlyMins`, the minutes of a step after it.
- The hold check below is the same for it, and counts no later repeat of the reminder.
- Finishing steps are timed from serving as always, and start where the parts needed for serving end.
- Early windows (section 6a) move a hands-on step after all this, and a part needed for a step that moves sooner moves with it.

A part (or finish) whose `readyEarlyMins` is greater than its `holdMins` raises a **Check this**: "Pancetta is ready 20 mins before it's needed but only holds 10".

Each step becomes a **block** `{start, end}`.

## 2. Placing oven steps: oven + shelf + kit, all at once

The planner chooses the oven, shelf and kit together, because each depends on the others. Kit decides what fits on a shelf, and reusing kit creates a washing gap.

Three kinds of step go in an oven: **oven** steps (roasting), **grill** steps and **microwave** steps. All three go through one search. This section is about roasting; section 2b says what differs for the other two.

**Candidates for an oven step** are every combination of oven, shelf and kit where:

- the oven roasts (`kind` is `fan` or `conventional`), and is the pinned one or any of them
- the oven goes that hot: a step hotter than the oven's `maxDialC`, read as its dial reads (fan + 20 for a conventional oven), has no candidate there, pinned or not
- the kit is the pinned one, or any kit whose kind matches `needs` (`tinOrTray` accepts `roastingTin` and `bakingTray`; `any` accepts everything except `pan`) and whose size is at least `minSize`
- `max(food height, kit height) ≤ shelf headroom`, on a shelf of at least one of the oven's shelf setups (section 2a)
- the kit fits on the shelf on its own (section 3)

**Search:** branch and bound. Take the steps with the fewest candidates first, breaking ties by longest step first. Within each step, try candidates cheapest first. Stop exploring at 25,000 nodes, keeping the best arrangement found so far. Cost is compared as `hard × 1000 + soft`, so any arrangement with fewer hard costs always wins.

**Hard costs** (each must be zero for "Everything fits"):

| Rule | Cost |
|---|---|
| Two overlapping steps in one oven more than 15°C apart | 1 per pair |
| Kit that doesn't fit together on one shelf at the moment the later item goes in | 1 |
| One piece of kit in use by steps of two parts or foods at once (including hob uses of a casserole) | 1 per pair |
| Food still in an oven when another goes in under a shelf setup it can't stay in (section 2a) | 1 per food |
| An oven grilling while it roasts, or microwaving while anything else is in it (section 2b) | 1 per pair |
| A step with no candidates at all | 5 |

**Soft costs** (smallest total wins):

| Rule | Cost | Why |
|---|---|---|
| Sharing a shelf with an overlapping step | +4 | Spread out: dishes crisp better with room |
| Sharing an oven (different shelf) with an overlapping step | +1 | Same, but milder |
| Overlapping in one oven at temperatures 1–15°C apart | +10 | Works as a compromise, but not ideal |
| Changing an oven's temperature within 10 mins of a dish coming out | +3 | No time to reach heat |
| Wants crisping, but on a shelf that doesn't crisp | +8 | The double oven's lower shelf doesn't crisp much |
| Moving an oven's shelves to another setup (the first setup of the day is free) | +5 | It's a job with a hot oven: worth it to crisp something or to save two lots of shelf-sharing, not one |
| …with under 2 mins since the last food that can't stay came out | +4 more | Barely time to do it: a rushed move (9) costs more than a crisping miss (8) |
| Reusing kit a step of another part or food has finished with | +2 | Creates washing up |
| …with less than 10 mins between the two uses | +5 more | Barely time to wash |
| Using the same kit again within one part, or within one food's finishing steps | 0 | The food stays in its dish: there's nothing to wash |
| Leaving the dish the step before was in, within one part or one food's finishing steps | +2 | One dish through a part. A tie-break: without it a second tin of the same size would tie |
| A grill step, for each spare centimetre between the food and the grill, up to 8 (section 2b) | +1 | Close to the grill is what browns |
| A microwave step in an oven that roasted or grilled in the 30 mins before (section 2b) | +2 | The oven is hot and the door has just been open |
| A roast with less time to heat than its oven takes from cold, after a grill or microwave step in that oven (section 2b) | +3 | No time to reach heat |
| Kit larger than `minSize` | +0.3 per size step | Smallest adequate kit |
| Different from `lastPlacement` | +0.5 | Things shouldn't jump about while Helen edits |

After solving, store each auto step's choice as `lastPlacement`.

**The same dish as the step before** (`kitId: "previous"`, DATA_MODEL.md). Steps joined this way, with the step they follow, are one run, and a run has one dish:

- Before the search, each run's dishes are narrowed to those every step in it has a candidate with: the first step's own (its pinned one, or whatever suits its `needs` and `minSize`), less any that a later step can't use on any shelf. A later step's own `needs` and `minSize` are ignored, and so is the cost of a larger size.
- In the search, the first step of a run to be placed fixes the dish, and the rest take only candidates in it.
- A hob step in a casserole starts a run too: the oven step after it stays in the casserole.
- A step that has begun keeps the dish it's in, and the rest of its run follows.
- When no dish is left, the clash names both steps: "Nowhere fits Gratin: the tin suits bake but not brown the top", or "… no dish suits both bake and brown the top".
- The charge of 2 for leaving a dish can't do this on its own. A grill step pays 1 for each spare centimetre, so a shallow food baked in a 6 cm tin still moved to a tray on a closer shelf to be grilled.

Spreading out was Helen's explicit choice: cooking is more predictable when dishes aren't crammed together. Don't bring back a "fewest ovens on" preference.

## 2a. Shelf setups

An oven has one or more **shelf setups**: ways its racks can be arranged, each with its own shelves. At any moment it's in one of them.

- **Places.** A shelf with the same name in two setups of one oven is the same shelf in the same place, ignoring capitals and spaces at the ends. Two shelves of one name in one setup pair up in order with the two in another. With one setup, every shelf is its own place.
- **Staying in.** Food on a shelf can stay through a move when the new setup has a shelf in that place with the headroom for it. Anything else must be out first.
- **What a candidate names.** In an oven with one setup, a candidate is oven, shelf and kit, and everything is as it was before setups: the same placements, costs and search order. In an oven with more, a candidate is oven, **place** and kit, with the shelf it would be on under each setup that has room for it.
- **Choosing the setups.** For each oven, given the places chosen so far, `setupsFor()` works out the setup the oven is in as each food goes in, for the least cost. It goes through the foods in the order they go in (two that go in together: the one first on the menu), trying every setup for each and keeping the cheapest way of reaching each. The cost of putting a step somewhere in that oven is what that total rises by.
  - **Hard:** 1 for each food still in that can't stay in the setup the next one goes in under.
  - **Soft:** +5 for each change of setup, +4 more when the last food that can't stay came out under 2 minutes before the food that needs the move goes in (`SHORT_MOVE` in `js/model/planner.js`); and each step's own costs under the setup it goes in under (crisping is judged on that shelf; `lastPlacement` names a shelf, so it names a setup too).
- **A step that's started or done** keeps its shelf, so its setup: only that one is offered for it.
- **After the search,** every step gets its setup and shelf. A food that could as well go in after a move as before it (it fits both, crisps no worse, and strands nothing) is counted as after, so the shelves move as early as they can.

Why 5: sharing a shelf costs +4, and foods on separate shelves of one oven still cost +1 a pair. A move that saves one lot of shelf-sharing costs 5 + 1 against 4, so Placido doesn't make it. One that saves two lots costs 5 + 1 + 1 against 8, so he does. A compromise temperature (+10) and a crisping miss (+8) are each worth a move too, but a crisping miss isn't worth a rushed one (5 + 4). `tests/model/setups.test.js` has a test for each of these.

## 2b. Grill and microwave steps

An oven does one thing at a time: it roasts, or grills, or microwaves. Two steps in one oven that overlap and aren't the same kind are a clash (hard, 1 per pair), and so are any two microwave steps that overlap in one oven.

**A grill step** has minutes, an oven and kit, and no temperature. Its candidates are oven, shelf and kit where:

- the oven grills (`grills`), and is the pinned one or any of them. A step pinned to an oven that doesn't grill has no candidate.
- the shelf is the **first shelf listed** in one of the oven's setups: the top one, under the grill
- the kit and the headroom rules are the ones for roasting

What it costs:

- **Closeness:** +1 for each spare centimetre of headroom above the food, up to 8. Past 8 it's a hundredth a centimetre for the next 50, so the least headroom still comes first but is never worth a move. At most it comes to 8.5, under the cost of a rushed move (9). It's measured from the food's height, not the tin's: measured from the tin, a deeper tin would look closer. A food with no height counts as flat.
- **Setups:** it may choose a setup, and moving the shelves for it follows section 2a's rules and costs. A setup whose top shelf is 6 cm or more closer is worth a move (6 against 5); one 4 cm closer isn't; and a rushed move (9) is never made for closeness alone.
- **Sharing:** two grill steps at once share that shelf if their kit fits side by side (+4, as for roasting), and clash if it doesn't. "Wants crisping" doesn't apply.
- Kit reuse, kit size and `lastPlacement` cost what they do for roasting.

**One dish through a part.** The step before, for this, is the nearest earlier step of the same part (or the same finishing steps) whose food is in a dish that can go in an oven: an oven or grill step, or a hob step in anything but a pan or a frying pan. By-hand, resting and microwave steps are passed over, and so is a hob step in a saucepan or a frying pan: a saucepan then a tin is no change. The +2 only breaks ties. Closeness to the grill can outweigh it: a food 2 cm tall, baked in a tin 6 cm deep, still moves to a tray for a grill shelf 6 cm closer. `tests/model/one-dish.test.js` has a test for each of these.

**A microwave step** has minutes and an oven: no shelf, no kit, no temperature. Its candidates are the ovens that microwave (`microwaves`), or the pinned one if it does. It takes the whole oven for its length.

- **+2** in an oven where a roast or grill step ended in the 30 minutes before it starts. So with two ovens that microwave, it goes in the one that hasn't just been hot.
- **+0.5** for a different oven from `lastPlacement`.

**A roast after either.** After a grill or microwave step an oven counts as off for roasting. A roast that goes in sooner after one ends in that oven than the oven takes to heat from cold (its `heatMins`, 10 unless Kitchen says otherwise) pays **+3**, and is a "Check this" (section 4). The step it's measured from is the last one out before the roast goes in; a roast already in the oven means there's nothing to heat.

`tests/model/grill-microwave.test.js` has a test for each of these numbers.

## 2c. The hob: a zone and a saucepan

Placido chooses the zone of every hob step left to him, and the saucepan of every hob step that asks for his choice (`js/model/hob.js`). A pan never goes in an oven, so this isn't part of `solve()`: it runs once the ovens are settled, first the zones, then the pans. Each is a small depth-first search that is bounded (`HOB_BUDGET`, 2,000 arrangements each) and always gives the same answer for the same plan. Where nothing is short, the first arrangement tried is the answer.

**Runs.** Back-to-back hob steps are a run: hob steps next to each other in one part's list of steps, or in one food's finishing steps, with no step of another kind between them (`hobRuns()`).

**Kept steps.** A step whose zone was set by hand is on that zone and never moved. A hob step that has begun stays on the zone and in the pan of its `lastPlacement`, unless it has been set elsewhere by hand since. One that has begun with no `lastPlacement`, or one that names a zone the kitchen no longer has, is left to him like any other.

**Zones.**

- Never two steps on one zone at once. A bridge takes up every zone in its `occupies`.
- He never chooses a bridge. A step is on a bridge only by hand, or because it follows one that is.
- The steps of a run that are left to him share one zone. Where a step of the run is kept, the others follow the first kept step's zone, a step at a time: one whose time there is taken has nowhere to go. Where none is, the run takes one zone that is free from its first start to its last end, and is never split.
- Then, in order: the fewest steps with nowhere to go; the fewest steps moved off the zone in their `lastPlacement`; the first zone in the kitchen's order.
- Runs are taken earliest first, and of two that start together the one first on the menu. So when there are more steps at once than zones, the ones left out are the last by that order, a single step before a longer run.

**Pans.** Only for a step whose pan is "Placido decides" (`kitId: "auto"`); "Nothing" stays nothing.

- A piece of `kind: "pan"`, at least the step's `minSize`. Never a frying pan or a casserole.
- Never one pan in two parts or foods at once, counting every use of it: hob steps set to it by hand, and oven steps.
- The steps of a run share one pan, big enough for the largest `minSize` among them, free for the run's whole length. If a step of the run names a piece by hand, or has begun in one, the others are in that, whatever its kind and size.
- Costs, as for tins: **+2** for each other part or food that uses the same pan before or after, and **+5** more where there is under 10 minutes between them; **+0.3** for each size step bigger than needed; **+0.5** for leaving the pan in `lastPlacement`; then the kit's own order. Using a pan again within one part is free.
- Fewest steps with no pan comes before any cost.

**What it gives.** `P.onHob(step)` is `{ zone, kit }`, whoever chose, with `null` for either there is none of. Every page reads a hob step's zone and pan from it. `P.picks` carries `"zoneId||kitId"` for each hob step whose zone or pan is his, or that has begun, and a page that draws writes it to `lastPlacement`.

`tests/model/hob.test.js` has a test for each rule.

## 3. Does this kit fit on this shelf?

This uses guillotine packing, with a **2 cm gap** between pieces of kit for airflow. There's no gap against the walls, because the inside measurements already allow for those:

- Put one piece in a corner, in either orientation.
- Split the remaining space into two rectangles, either way:
  - the strip to its right at full depth, plus the space in front of it at its width
  - or the strip to its right at its depth, plus the full-width space in front
- Share the remaining pieces between the two rectangles, trying every split.
- Recurse.

It's exact enough for two or three pieces on a home oven shelf. Memoise on the sorted list of sizes plus the shelf size.

## 4. Things the cook needs to do

**Oven heat events,** worked out per oven from its placed steps in start order:

- First use: **turn on** as long before as the oven takes to heat from cold: its `heatMins`, which Kitchen sets, or 10 minutes for an oven that says nothing.
- A new temperature: **turn up** 5 mins before. **Turn down** at the moment the next food goes in: it takes no time, and nothing still in the oven is left too cool.
- `compute()` takes other numbers as `{ turn: { up, down, shelves, move } }`: the minutes to turn up and to turn down, the minutes the shelves are set before the oven is turned on, and the minutes under which a move of the shelves is short. `TURN` in `js/model/events.js` has the ones above. Only the tests use it: the prototype allows 15 minutes from cold, 10 to turn up and 5 to turn down, the plans saved before now allowed 5 for the shelves and called a move short under 5, and `tests/model/parity.test.js` and the old snapshots give the model the same (`OLD_TURN` in `tests/helpers.js`).
- More than 45 mins idle after the last step ends: **turn off** at that end, and the next use turns it on again.
- After the last use: **turn off**.
- A conventional oven shows the fan temperature +20°C, e.g. "220°C (conventional; recipe says 200°C fan)".
- **Known, and left as it is:** two foods that go into one oven a few minutes apart at different temperatures can give two heat rows at the same minute, such as "turn down to 140°C" for the first and "turn up to 150°C" for the second.

**The grill and the microwave,** in the same pass over the oven's steps:

- **Turn the grill on** 5 mins before the first grill step of a run, and never before the step before it comes out: a grill step straight after a roast gets the row at the minute the roast comes out. It's ticked like the other heat rows; its id is `grill:<oven>:<step>`.
- A grill step that starts within 15 mins of the last one ending is in the same run: the grill stays on. Further apart, the first run gets **turn off** and the next its own turn-on row.
- After a run: **turn off** when its last step ends, unless a roast's turn-on row comes within 15 mins of that. Then the roast's row is the switch.
- **A roast, then a grill step** within 45 mins: no turn-off row. Turning the grill on is the switch. Further apart, the roast gets its usual turn-off row.
- **A roast, then a microwave step:** the roast gets its turn-off row when it ends, however soon the microwave step starts.
- **A roast after a grill or microwave step** gets its usual turn-on row: the oven's heating time before, and no earlier than that step ends. Less than the heating time between them raises a "Check this": "Only 5 mins to heat the Top oven after Toast", or with none at all, "No time to heat the Top oven after Toast".
- A microwave step has no heat rows of its own.
- Shelves for a grill step are set as the grill is turned on, so 5 mins before the food goes in. Its row has the turn-on row's minute and comes before it.

**Shelf events,** for an oven with more than one setup, from its placed steps in the order they go in:

- **Set the shelves** for the first food: as the oven is turned on, so 15 mins before the food goes in for an oven that heats in 15. Setting them takes no time of its own: the row has the turn-on row's minute, wherever that row is, and comes before it.
- **Move the shelves** before each food that goes in under a different setup from the one before it: when the last food that can't stay comes out (never before the food before it went in). If the oven was turned off in between, as it's turned on again.
- Each runs until its food goes in. Its detail is what it's for, then the setup's "how" line: "Before Roast potatoes go in at 13:10 · Upper rack on the middle runner"
- An oven's shelf events come before its heat events, so at one time the order is: food out, the shelves, then turn up or down.
- Under 2 mins between that last food coming out and the next going in raises a "Check this": "Only 1 min to move the Bottom oven shelves between Turkey and Roast potatoes", or with none at all, "No time to move the Bottom oven shelves between Turkey and Roast potatoes". With 2 or more there is none.
- An oven with one setup has none of these.

**Washing:** when steps of two different parts or foods use the same piece of kit one after the other (oven, grill or hob steps: a microwave step has no kit) (and it isn't `noWash`), add a **wash** row running from the first step's end to the second step's start. If that gap is under 10 mins, raise a "Check this": "Only 5 mins to wash the small roasting tin between Stuffing balls and Pigs in blankets". With 1 minute it is "Only 1 min to wash…", and with none, "No time to wash…".

**Reminders:** each reminder gives a 5-min moment at `step.start + afterMins`, then repeats every `everyMins` while it's still before the step ends.

## 5. Clashes and "Check this" items

These are shown at the top of Food, and flagged on rows and folded items. Each one lists the blocks it concerns.

**Clashes** (broken, "!"):

- two temperatures more than 15°C apart in one oven
- kit that doesn't fit side by side on a shelf
- kit needed in two places at once
- two steps on the same hob zone at once, where both are there by hand or have begun (a bridge occupies its two zones): "Hob clash"
- no oven shelf has room for a step; when the only ovens with room don't go hot enough, it says so: "no oven with room for it goes up to 230°C fan"
- a step pinned to an oven that doesn't go hot enough
- an oven that can't be set for two foods at once: "The Bottom oven can't be set for both Turkey and Roast potatoes at 13:10"
- an oven doing two things at once: "The Top oven can't grill Toast while Ham roasts", "The Top oven can't microwave Peas while Ham is in it"
- a step pinned to an oven that can't do it: one that doesn't roast, "can't grill" or "can't microwave"
- a grill step with no oven that grills, or no top shelf with room; a microwave step with no oven that microwaves
- a hob step with nowhere to go: "There are no available hob zones 12:50–13:00 for Beans: boil beans". Back-to-back steps of one part with nowhere to go are one issue, from the first one's start to the last one's end, named by the part alone. Where the steps follow a zone set by hand, or one a step has begun on, it names the zone: "Back left isn't available 12:50–13:00 for Sauce: finish". The step shows "hob?" where its zone would be.
- a hob step with no pan: "No large or bigger pan is available 13:20–13:30 for Pasta: cook", or, when the kit has none that big at all, "The kit has no large or bigger pan for Stock: simmer". The step keeps its zone.

**Check this** ("?"):

- a compromise temperature (1–15°C apart)
- wants crisping but placed on a shelf that doesn't crisp
- held longer than it holds
- under 10 mins to wash kit
- under 2 mins to move an oven's shelves
- under 15 mins to heat an oven for a roast after a grill or microwave step

## 6. When nothing fits: one suggestion

If there's a clash and nothing is late:

- For each part, or finish, with an oven, grill or microwave step that hasn't started, or with a step in the clash that hasn't, try making it ready earlier by 5, 10, … minutes, up to however long it holds minus its current ready-early time.
- Try each on a copy of the plan (section 6c) with a 3,000-node budget.
- For each part, stop at the first shift that passes 6c's checks.
- Offer the best overall: the fewest remaining clashes, then the smallest shift, then the lowest soft cost. Applying it adds the shift to that part's `readyEarlyMins`.

If no single shift helps, say so, and suggest moving something to the hob, letting it hold longer, unpinning, or checking sizes in Kitchen.

## 6a. Early windows and hands

Runs after timing (section 1) and before placing (section 2).

- A step's window is `[earliestFrom, latest start]`, only when `earliestFrom` is before the latest start.
- Hands-on steps need one cook each. **Fixed** hands-on steps (no window) stay where they are. Where more of them overlap at a moment than `cooks`, raise one "Check this" per group.
- **Windowed** hands-on steps, latest first: try their latest start, then 5 minutes earlier, and so on, down to the window's start. Take the first start where the overlap with fixed and already-fitted hands-on steps is under `cooks`. Move the step there, and pull earlier steps of the same part back if they now overlap it.
- **A part follows the step it's needed for.** `timeBlocks()` lists on each block the units needed for it (`needing`). When a step is fitted sooner, or is pulled back by a later step of its part, every step of each part needed for it, or for one of its reminders, goes as many minutes sooner, and so does every part needed for one of those steps. The unit's `needed`, `ready` and `start` go with them, so section 6b reads the new times and steps that have begun keep their own.
  - While a start is tried, the hands-on steps of the parts that would follow count **where they would end up**, not where they are.
  - The start taken is the first that has a cook for the step and for each of those hands-on steps: the fixed ones, and one whose own window would be shut by its new latest start, which is fixed there. With no such start, it is the first that has a cook for the step itself.
  - Where no start has a cook for the step because a hands-on step of a part tied to it is in its way (one needed for it, or for a step of such a part: it goes wherever the step goes), the step is fitted as if those parts weren't there, if that moves it. The clash between them is then one of the "Check this" groups. If that doesn't move it, it stays with "Not enough hands…" as any step does.
  - A windowed step of a part that follows is fitted after the step that moves its part, from its new latest start. If the usual order had fitted it first, the fitting is done again from the start with that one pair in the other order.
  - Once any part has followed, the "Check this" groups are counted afresh where every hands-on step ended up, the windowed ones too, since nothing was fitted round a step where it is now. A step that has already said it has no cook is left out.
  - While every step that a part is needed for has a cook at its latest start, and no later step of its part pulls it back, steps are fitted exactly as if no part followed anything.
  - Fitting reads no tick and no clock, so it moves a part with a step that has begun too. Section 6b puts that part back as far as the step didn't go. `unit.need.unfitted` is the moment as `timeBlocks()` timed it, so `unfitted − needed` is how far the part has followed.
  - **What fitting says waits for section 6b.** `fitHands()` gives a function, and `timing()` holds the messages until `project()` has said which units it put back (`back`). With none, they are said as they are, before `project()`'s. With any, the function says them over again: each put-back hands-on step has its window read from its planned start, so it keeps its "from"; "no wiggle room" and "Not enough hands…" about where it was fitted are dropped, and "no wiggle room" is said of the new start if the window opens less than 5 minutes before it; and the groups are counted afresh over every hands-on step's planned start. A step ticked as begun at another time, and one that is not put back and has said it has no cook, are left out.
- If the step ends less than 5 minutes after its window opens, it's **critical**: no line on the plan, and a "Check this". If nothing fits, a "Check this" ("Not enough hands…") and it stays at its latest start.
- The result is each step's **latest start** from here on. Greedy is fine: the prototype does exactly this.
- **Ticks leave out messages, never steps.** The plan's ticks are read here for one thing: a step whose tick is `done`, or `started` at another time than its fitted start, and isn't `assumed`, raises none of the three "Check this" items, and isn't counted or named in a group of fixed steps. It still takes its place when the others are fitted, so no tick changes any step's latest start.

## 6b. Progress

Runs after 6a, before placing, so that placing, heat events and wash rows all follow what's really happening.

- **Now** is the plan's rehearsal time, or the real time when today is the plan's date; otherwise there's no now, and nothing is late or assumed.
- Each step's state comes from the plan's `progress` (or `rehearsalProgress` when rehearsing). A step is **due** at the later of its latest start and the previous step's end; a rest brought forward (below) is due at the previous step's end. An unticked step that's past due, and whose previous step is done, counts as **done** if its planned end has passed and **started** if not, at its planned times. On the day that's `unconfirmed`, and shown as not confirmed; in a rehearsal it isn't. (A rehearsal counts a step as started in the minute it's due; on the day it's still to do until the next.) An explicit `notStarted` overrides this for a step due at or before its `saidAt`.
- Walk each part's steps in order, then the finish (which can start once every part is ready):
  - **done:** keeps its real start and end
  - **started:** keeps its real start; ends after its duration, or at now if that's later (and it's then **overdue**)
  - **started, with a finish time:** an oven step someone has ticked as going ends at its tick's `endsAt`. Once now has passed that, it is done then, unconfirmed on the day, as a step whose time is up
  - **not started:** starts when it's due; if that's before now, it starts now, and it's **late** if the previous step is done
- **A rest brought forward.** A step is **early** when its tick says `done`, it isn't `assumed` or `settled`, and its end is before the end it was due to have: its tick's `due`, or the time it's due now where the tick has none, plus its length. A rest whose previous step in the chain is early, and ended before the rest's latest start, is due at that end. A rest whose own tick has it started before it was due (its tick's `due`, or the time it's due now) keeps the time it's due. Either lasts until its own planned end, or its tick's `until` if that is sooner: never less than its step's `mins`. Its `dur` is that whole length. A rest straight after an early step that has no tick, or only an `assumed` one, **follows** (`follows`): it starts at that step's end as it stands now, whatever start a hold wrote down for it, and when the step is no longer early its tick counts for nothing but an end to keep should the step be early again. A rest someone ticked that held an `until` when the plan last moved still ends then, whatever the step before it now says; one ticked with no `until` never ends later than its `due` plus its `mins`. If it's the chain's last step and isn't done, and the minutes it could have been shorter by plus the unit's `readyEarlyMins` are 5 or more over `holdMins`, that is a "Check this" on it, unless the step before it has `asked` on its tick (section 6d). Placing never sees the difference: a rest uses no oven, zone or kit.
- **A finish time** (`endsAt`, set by `setFinish()`): a step of kind `oven`, in state started. It moves in 5s from the step's projected end and is never before now; setting it on a step that's only assumed writes the tick, going from its assumed start. One equal to the start plus the step's `mins` is not kept. The step's end is the finish time, so its "out" moment, its oven's events after it and its kit's wash follow, and the rest of the chain is walked from there. A step with a finish time earlier than its due end counts as **early**, as one finished early does, so a rest straight after it starts at the finish time and ends when it was going to (above). Ticked done, the tick has `doneAt` and no `endsAt`; ticked not started, neither.
  - **Earlier than planned, placing doesn't see it.** `compute()` hands `solve()` and `placeHob()` the block with the end it would have had (`placeEnd`: its start plus its `mins`), then puts the finish time back before the events are worked out. So the search is given exactly what it was given before the time was set, and no other step changes oven, shelf, zone or kit. The oven's events, read after placing, use the real end.
  - **Later than planned** it is a step that runs over: placing sees the later end, and steps that haven't begun may be placed afresh.
- An item whose projected ready time is after its course's serving time is **broken**: "Turkey won't be ready until 14:50. It's needed at 14:30." Late steps and jobs are "Check this" items.
- **A part needed for another part's step** (section 1) isn't counted in when its food is ready, and the finishing steps don't wait for it. One that followed its step in section 6a goes only as far as that step went: where the step is, or is due, later than its latest start, every step of the part, its latest starts and the unit's `needed`, `ready` and `start` go back by that much, and never past where they were timed; a part needed for one of its steps goes back with it. Where the step is, or is due, is read from **what has been said and nothing else** (`calmAt`): its start once it has begun, ticked or taken to have; before that, its latest start or the end of the step before it, whichever is later, with a late step before it counted from when it was due and one running over from its own minutes, not from now. So it makes no difference whether the step counts as begun, and time passing alone never moves a part; only a tick, a finish time or a change to the plan does. **What was said of a step of the part isn't unsaid by it going back:** a "not started" holds for the time it was said about (see "Late" in `docs/SPEC.md`), and for a unit put back that time is the step's due time less the minutes the unit went back (`back`), which `project()` hands to `effective()` and `compute()` to `projectMoments()`: for a reminder, its step's unit; for an oven's row or a washing-up row, the unit of the step its time is counted from, which its id names. So a step or a moment said to be still to do where its part was fitted is still to do wherever the part is put back to, and late once its time there has passed. So such a part is walked after the part it's needed for, and the rest in the menu's order. Its moment is that step's start as projected here, real once it's ticked, plus the reminder's `afterMins`. If the part won't be ready by then and still has a step to finish, that is a "Check this" on those steps: "Glaze (for Sticky marmalade ham) won't be ready until 15:30. It's needed at 15:15 for ham: roast (glaze)." It is never a late food: it isn't in `late`, so the broken box doesn't show it and Placido doesn't offer to push serving back for it, and nothing else moves. A late step of the part is flagged as any late step is.
- **Moments** (heat, off and wash events, reminders, and jobs of no length) are due for 5 minutes from their time, then count as done, unconfirmed on the day. A ticked one keeps its real time; the rest follow the steps they're for. A late one (`notStarted` after its time) moves nothing. A done step's reminders are done.
- **What's at stake** (`stake.js`): for each unconfirmed step, the same walk is done again as if someone had said "Not started", without placing anything in an oven (`timing()`). If that makes its course later than it already is, the step is that many minutes late. If not, its time to spare is what's left before the course's serving time (or before the time it's already running to), less the step and everything after it in its food. For a step of a part needed for another part's step, all of this counts to the part's moment instead of to serving, with only the part's own steps to fit in: "If this hasn't started, start it within 12 mins or it will be late for the ham.", then "start it now or it will be late for the ham", then "it will be 5 mins late for the ham". It takes its place among the others by the same minutes. Next asks about the step that's most late or, failing that, has the least to spare. A part's latest oven, grill, microwave or hob step always counts, until it's answered: its first step would always look worst, and ticking the later one settles it. Any other step counts only while it's assumed under way and would make its course later.
- **Ticking a step** also marks the earlier steps of its part done and, for a finishing step, every part's steps. They keep the times they were assumed or really had, cut off where the next step starts. One nobody said had begun gets no length, so it can't clash with what happened. Each is `settled`: nobody said when it finished, so it brings no rest forward. A step finished by "Everything up to now went to plan" is `settled` in the same way.
- Timed jobs work the same way on their own: due at `doneBy − mins`.
- **Placing:** a started or done oven, grill or microwave step keeps the oven, shelf and kit it had (`lastPlacement`), unless someone has since pinned it elsewhere. A started or done hob step keeps its zone and pan the same way (section 2c).

## 6c. Placido, please fix this

- **If anything is late:** take the earliest serving time among the late items. Try moving that course and every later one back by 5, 10, … up to 180 minutes, trying each with a smaller placing budget, 4,000 nodes. Accept the first that passes the checks. Describe it: the first course's new time, the other courses' new times, then up to two not-yet-started oven, grill or microwave steps whose oven changed. "Make it so" makes the plan the tried copy.
- **Otherwise, if there's a clash:** section 6's single suggestion.
- **Otherwise:** no fix; say so.
- **Trying one out:** copy the plan; keep every current placement; write down the times of everything that's assumed (`assumed` in `progress`), because they're worked out from the serving time, and the end of every rest that has begun (`until`), as it is now: the least it has been; make the change; run everything with the same clock. It passes if:
  - every step that has begun, ticked or assumed, has the same times, oven, shelf and kit as before, and a hob step the same zone and pan
  - no other step now starts before now, where it would be taken to have happened
  - nothing is late, the first problem is gone, and no clash is new
- What's offered has been tried with the full placing budget, so it's what the page will show. The proposal carries that plan (`plan`) and its timing (`P`), for a view to draw before and after.

## 6d. A roast that will be ready early (`early.js`)

What Placido asks in cook mode once a finish time is well before the plan. Nothing here moves the plan until an answer does.

- **The facts** (`earlyOf()`), for an oven step with a finish time, in state started, with only `rest` steps after it in its part's chain, or none:
  - *planned* = those rests' minutes + the unit's `readyEarlyMins`; *most* = those rests' minutes + `holdMins`
  - *now* = when the unit is needed − the step's end; *early* = *now* − *planned*. Until the plan moves, *early* is the planned end less the finish time
  - under 15 minutes early (`ASK_FROM`) there is nothing to ask
- **A serving answer of `m` minutes** moves the unit's course and every later course `m` minutes earlier; none where a course would land at or before the one before it. It is tried as section 6c tries a fix (`tryServing()`), with a different test of the result: every step that has begun keeps its times and place, no other step starts before now, and the move **adds nothing**: no late food, no step or job newly late, no new problem. A plan that was already broken can still be asked about.
  - **Where the roast's unit is needed for a step,** section 6a fits that step afresh when serving moves, and it needn't go `m` minutes sooner. The answer's rest is then read from the tried plan: when the unit is needed there, less the roast's end. A move that leaves the rest no shorter than *now* is no answer, and nor is one that has the step before the roast is ready (the tried plan passes with a "won't be ready" to check).
- **What he offers the first time** (`offersOf()`), found with the small placing budget and then tried with the whole of it:
  - the whole way, *early* minutes; or, where that fails, the largest move in 5s that passes (`atMost`)
  - and before it, only where *now* > *most*: the smallest move in 5s that brings the wait to *most* or under, if that move is `APART` (10) or more and `APART` or more short of the first
    - Where the roast's unit is needed for a step and a step of the plan can start early, what a move brings the wait to is known only from the plan as moved: the smallest is then the first in 5s, from 5 up, whose tried plan passes and gives *most* or under. The same two conditions hold for it. The wait doesn't only shorten as serving moves earlier (a step fitted afresh can go back as well as forward), so every move up to `APART` short of the first answer is read, in turn. Reading one is cheap: `timesServing()` (`fix.js`) gives the steps' times for the same copy `tryServing()` makes, with nothing placed, and only a move whose wait by those times is *most* or under is tried.
  - the same move twice is offered once; with none passing there are no answers (`none`)
- **How many steps move:** `movedBetween()` on the plan before and the tried plan, less the roast's own chain, counted as `stepsText()` counts: the largest group that moves by the same amount.
- **Last chance:** an answer's is the earliest new start among the steps it moves. He asks again `AHEAD` (5) minutes before the last chance of the largest serving answer on offer. An asking at or after that minute is itself the last chance for it. Only what is in `offers` is ever asked about again.
- **What is remembered** (`asked`, on the step's tick, so a rehearsal has its own): the finish time he asked about, the moves offered, and then `later`, `again`, `gone` or `answer` (DATA_MODEL.md). `askAbout()` writes it, so it is called only where the question is shown.
  - He asks afresh when there is no memory, when the finish time is 10 minutes (`ASK_AFRESH`) or more from the one he asked about, or when it has moved at all while his question is open and unanswered.
  - Otherwise the remembered offers are tried again and those that no longer pass are left out; the largest-move substitution is made only at the first asking.
  - Answered, he says nothing. Put off, nothing until `again`; with no serving answer left, nothing more.
- **An answer** (`answer()`): "rest" and "ok" write `answer` and move nothing. "later" writes `later`, the time to ask again and, at a last chance, the answer that goes. A serving answer writes `answer: "serve"` in the tried plan and applies it with `applyFix()`, so its Undo is a fix's Undo and puts the question back.
- `project()` leaves "Resting too long" off a rest whose previous step's tick has `asked`, whatever is in it, and the tick keeps `asked` when the step is ticked done. Where it does raise it, the rest's block keeps the issue (`tooLong`).
- **Before he has asked** (`hushRests()`): cook mode, on the day or rehearsing, takes that issue out of what it draws for the rest after every step `earlyOf()` has the facts of. Those are the steps he is about to ask about, whether in the 8 seconds or behind another question. Plan doesn't call it.

## 7. The Plan page's rows and Next strip

**Rows,** sorted by start, then end:

- every step block
- oven turn on/up/down (from the heat event to when the dish goes in) and turn off
- oven shelves to set or move (from when it's due to when the food goes in); at one time, before the same oven's turn up or down
- wash rows
- jobs with `doneBy` (from `doneBy − mins` to `doneBy`)
- one "*Course* on the table" row per course

Rows use projected times (6b). Late rows show their latest start as their time.

**Next strip:** up to two late or overdue jobs first; then the band, with how many jobs aren't confirmed; then the Next line, which asks about at most one of them (SPEC.md, "Started and done", says which); then, from all the moments below, anything of no length that was due in the last 5 minutes and isn't ticked, and the first two at or after now (or the first two of the day when there's no now). Moments belonging to started steps' starts, done steps, and late jobs are left out.

- step starts
- oven, grill and microwave steps' **in** and **out**
- reminders
- heat, off, wash and shelf events
- job starts
- served times

**could do:** see SPEC.md.

**Time window:** "Show next 4 hours" shows 240 minutes starting at the half hour at or before *now − 60 mins*, kept within the plan's own range. "Show whole day" shows the plan's full range, rounded out to half hours.

## 8. When a roast will reach its temperature (`estimate.js`)

This stands apart from sections 1 to 7: nothing in the app calls it yet. `estimate(readings, nowS, target)` turns an oven probe's readings into an estimate of when the core of the food will reach its take-out temperature. It is a port of a Python reference, and the answers that reference gave are in `tests/fixtures/probe/`.

**It takes**

- the readings so far, each `[seconds from the first reading, core °C, oven air °C]`;
- the time now, in seconds on that same clock;
- the target temperature, in °C.

Readings may arrive out of order or more than once: they are put in time order and exact repeats are dropped before anything else. Two readings at one time that differ are both kept, the one with the lower core first, so the order they arrive in never changes the answer. Readings later than now are ignored. It is pure: the same readings and clock always give the same answer, it keeps nothing between calls, and it leaves the readings as they were.

**It gives** one of four states, checked in this order. Times out are minutes on the readings' clock; turning them into times of day is for whatever calls it.

- `takeOut`: the latest core reading is at or above the target.
- `noReading`: the latest reading is more than `SILENT_S` seconds old. It carries `lastAt`, in minutes, and `lastCore`.
- `estimate`: `point`, and a range from `lo` to `hi`.
- `tooEarly`: anything else, and when there is no reading yet.

**The two methods** each look at the readings of the last `WINDOW_MIN` minutes, and each needs at least `MIN_READINGS` of them, across at least `MIN_SPAN_MIN` minutes.

- **A straight line** through the core temperature, by least squares, followed up to the target. It has no answer unless the core is rising by more than 0.01° a minute.
- **A cooling-law curve.** The gap between the core and the oven air closes at a steady rate, where the oven air is its average over the window. The rate comes from a straight line through the logarithm of the gap. It has no answer unless that average is more than 2° above the target, every core reading in the window is under it, and the gap is closing by more than 0.00001 of itself a minute. Where the curve puts the core at the target already, though the latest reading is under it, its answer is now.

**An estimate is given** only when both methods have an answer and the two are within `AGREE_MIN` minutes of each other at `AGREE_FOR` clocks: now, 1 minute ago and 2 minutes ago, each worked out from the readings up to that minute. So the first estimate needs 14 minutes of readings: 12, and the two minutes before. The point is halfway between the two answers now. The range runs from `PAD_MIN` minutes before the earlier answer to `PAD_MIN` minutes after the later.

| Constant | Value | What it is for |
|---|---|---|
| `WINDOW_MIN` | 20 | How many minutes back each method looks. |
| `MIN_SPAN_MIN` | 12 | A method needs readings across at least this many of those minutes. |
| `MIN_READINGS` | 6 | A method needs at least this many readings in the window. |
| `AGREE_MIN` | 20 | The two methods' answers must be within this many minutes of each other. |
| `AGREE_FOR` | 3 | They must agree at this many clocks, a minute apart, ending now. |
| `PAD_MIN` | 3 | Minutes added to each end of the range. |
| `SILENT_S` | 240 | More than this many seconds since the latest reading is `noReading`. |

The three thresholds inside the methods (0.01° a minute, 2° above the target, 0.00001 a minute) have no names in the reference and have none in `estimate.js`.

**On the three recorded roasts,** asked at every whole minute:

| Roast | Reached its temperature at | First estimate at | Point furthest out | Point furthest out in the last 15 minutes | Nearest the real time came to an end of the range |
|---|---|---|---|---|---|
| Turkey crown, 4.4 kg, to 67.8° | minute 94.5 | minute 39, 55.5 minutes before | 4.9 minutes | 0.8 minutes | 1.8 minutes |
| Half ham, 3.5 kg, to 65° | minute 101.8 | minute 64, 37.8 minutes before | 7.2 minutes | 3.6 minutes | 1.6 minutes |
| Whole ham, 5.5 kg, to 60° | minute 193.1 | minute 122, 71.1 minutes before | 3.9 minutes | 0.3 minutes | 3.0 minutes |

- Once an estimate is first given, the state never goes back to `tooEarly`.
- The time the roast really reached its temperature is inside the range at every minute an estimate is given.
- The point is never more than 8 minutes from that time, and never more than 4 in the last 15 minutes.
- The first estimate comes at least 35 minutes before it.

**The constants were chosen on the same three roasts that test them.** These results show what the method can do, not what it will do on a fourth roast. For a new recording, `node tools/app/probe-estimate.js <roast.json>` prints the state every 5 minutes and, for an estimate, the point, the range and how far the point is from when the roast was really ready.
