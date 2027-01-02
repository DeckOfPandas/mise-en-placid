# Screenshots for the design and interaction review

`python3 tools/shots.py` takes the set below into this folder (gitignored apart from this file) and zips it to `screenshots.zip`. It rewrites the shot table at the end of this file each run; the inventory above it is written by hand, from the code.

Every shot is taken twice, light and dark, from the Christmas example (`js/data/christmas-example.json`). Its plans:

| Plan | Id | Rehearsal time | What it shows |
|---|---|---|---|
| Example: a calm day | `calm` | 11:00 | could do, early windows, the squeezed sprouts ("Check this") |
| Example: mid-rehearsal | `mid` | 13:20 | started, done by the cook, assumed finished, a late job (Lay the table, marked as not started); at 13:35 an overdue turkey |
| Example: it’s all gone wrong | `wrong` | 13:40 | the turkey will be late: a clash and Placido’s fix box |
| Christmas Day away | `xmas-away` | none, 27 Dec | another kitchen, two cooks; off its day, so ticks are off |

The fixed clock is 14 December 2026 at 19:00 ("another day") unless a shot says 25 December 2026 at 13:20 ("the plan’s own day"). A rehearsal ignores the clock.

## Inventory

From `js/app.js`, `js/views/*.js`, `index.html` and `css/app.css`.

**Pages** (routes in `js/app.js`): `#plan`, `#cook`, `#food`, `#kitchen`, `#backup`. With no page in the address: the first visit while nothing has been touched, and Plan after that. Old addresses `#menu` and `#dishes` go to `#food`, and `#setup` to `#kitchen`.

**Every page** but cook mode and the first visit: a header of one line, 60px tall, with Placido’s face, "MISE EN" and "placid" on one baseline, and the tabs at the right (Plan, Food, Kitchen, Save; the open page underlined in pink). Under 600px the tabs take a line of their own. **Every page** but cook mode: the footer with the Light / Auto / Dark switch, the GitHub link, the licence line and the hearts.

**Plan** (`js/views/plan.js`)
- The clock bar: "Real time" or the REHEARSAL tag, the time, "−5 min" and "+ 5 min" (in a rehearsal only), the slider between the plan’s first and last times (a 34px thumb, the track filled up to it; off on the plan’s own day until Rehearse is pressed), Rehearse / Use real time.
- The broken box (ink-and-pink hazard band across the top, "!", the first problem, "+ n more", Placido, please fix this!); Placido’s proposal in a pink-outlined speech bubble (Make it so / Not now; in cook mode Do it / Not now), or that no single change fixes it (OK); gone once pressed.
- The Next strip, in this order: up to two late bands (yellow, "LATE") and how many more; the band ("n not confirmed" and "Everything up to now went to plan", or "All to plan" when a broken box and a late band show too); the Next line, the one job not confirmed that has just come due or that the meal depends on; then the next two moments; then could do, which ends with the any-time jobs, each with its stops and "any time". Each late band and each Next line has the job's three stops, as shapes.
- The day bar, in two halves. Left: the meal-name input (tinted, underlined; pink underline on focus), the plan’s date (words, a field while edited, or the link "Date"), Select plan (only with two or more plans), Start cooking (pink once the plan has a date, unless the fix box shows), "n clashes" (a button with "!", a link to Food). Right: Show next 4 hours / Show whole day, Order by time / Order by oven, Key (ink while the Key is open).
- The axis: a label each half-hour, and the "now" and "serve" flags, which go right of their lines, or left, or up a row, and never overlap.
- Rows, by time: bars for oven, hob, hands-on, rest, heat, off, wash, job and serve; in and out markers on oven and hob; reminder dots, and a row for each reminder with its two stops and its mark on its track; early-window lines (capped, or cut off at the view’s edge); the now line and the served line.
- Lanes, by oven, where a reminder is only the dot on its step’s bar: Ovens (each oven’s space to scale, pale purple while on, with shelf lines, a thick top edge while heating, a gap where the shelves move, captions above, and bars named inside or beside); Hob (a lane a zone); By hand and Resting (packed onto lines, named with their steps). No stops: a bar opens its sheet, and an oven’s name or the rest of its lane opens the oven’s sheet.
- Sheets from Plan: a step’s starts with its row, then its stops with their words, and a tap on one closes it; an oven’s has its shelf and heat rows, each with its stops as shapes, and stays open; a table job’s or wash-up’s is its row alone, with its stops.
- Row states, one a row, the worst winning: broken (hazard-stripe edge, "!"), late (yellow tint, "?"), not confirmed (dotted stop, "?"), finished (muted title, pale bar), "Check this" ("?"), under way (blue edge). A bar that runs past its course’s serving time turns to hazard stripe there.
- The three stops, on every row but a course being served: Not started, Going, Finished, in one pill, 52px tall. The one the job is at is drawn large: to do (ink ring), going (blue, left half filled), finished (pink, ✓); assumed started or finished (dotted). The other two are small and pale. Two stops, Not started and Finished, for a job with no length. Off, with a line above the list saying why, off the plan’s day. Under 700px they’re on a line of their own under the title.
- The Undo line, docked across the foot of the page (on every page): after a tap on a stop for 8 seconds (the "when" line, where the job is now going or finished: "Started 13:40. Did it start earlier?", the plan’s time when that’s earlier, "5 mins earlier", "15 mins earlier", Undo), after "Everything up to now went to plan" until the next tick or change, after a fix until the next change.
- Kit used; the Key, docked as a column on the right at 1100px and over, and as a block above the axis below that.

**Cook mode** (`#cook`, `body.cook`, `js/views/cook.js`): its own layout. On a screen at least 1100 px wide and 560 px tall (`body.two`), a now column on the left, which scrolls under its pages row only where it can't hold everything (the face, "Exit cook mode" and the clock, the pages and Key, the status slot, the Next cards, could do, the next course) and the day on the right (the plan's name and the axis, the fold, on the real day the "To confirm" group, the rows, a reminder’s among them with two stops and its mark at its time, the last line or Undo or the "when" line). Next cards and the late card have the stops with their words; rows and late bands have the shapes. Otherwise the same in one column, where the row of pages and Key stays at the top of the screen while the page scrolls, with the axis under it. The timeline's window opens at now and can be dragged sideways; while now is out of view a "now" flag with an arrowhead, a button, sits at that edge of the axis. No header, clock bar, footer, Kit used or toggles; the Key is a sheet. It keeps the screen awake (nothing to see) and Esc leaves. Every cook shot is the screen as it opens: the column never needs more.

**Boxes** (`js/views/sheet.js`, all in the bottom sheet)
- The step detail sheet: where, when, find it, serve in; Keep it here (pins Placido’s choice); ready time, then "Plan to have this ready:" over 15 / 5 mins earlier and later; reminders; the step’s issues.
- In cook mode, a step’s or job’s sheet has its stops, with their words, under its title, and the time someone gave as a link; a job for any time has them in place of a button. No tap on a stop opens a box.
- Swap everything here for this file? (before "Swap everything for a file": it names the file’s plans) and Empty the lot? (before "Empty the lot").
- Remove … ? with Keep it / Remove (Keep it pink, first and focused): steps, reminders, parts, items, courses, jobs, plans, kitchens, ovens, shelves, hob zones, kit.

**Food** (`js/views/food.js`)
- Placido’s verdict, in his bubble: how many steps he chose for and whether anything clashes; each pinned step by name, as a link that opens it (three, then "and n more"); "Unpin it and let me choose". The broken box and the issue list under it, with the three badges. While he proposes a fix, that is the bubble.
- The plan’s panel: Currently showing plan (only with two or more), name, date, cooks to count on, kitchen; then the courses with serving times and a bare "✕" each, + Add a new course; + New plan, Copy, Add plans from a file, Remove (only with two or more).
- "On the menu", + Add a food, Open all food / Close all food, and + Add a food again under the last food. Foods, folded or open (the hazard edge and "!" when something’s broken, "?" when it’s a "Check this"); the open food’s header pins at the top, with its name edited in place and ↑ ↓ to move it.
- Parts as tabs joined to their panel: a number, the name, start and ready times, a mark for each step; finishing steps are the last tab, "LAST"; + Add a part. A food of one part has no tabs: + Add a part and + Add a finishing step under its rows.
- Rows: "About the …" first, then each step with its time, mark, name and details; + Add a step and when it’s ready. One thing open at a time: the rows become a column with the editor beside them, or under its row below 900px.
- Editors, by kind, in groups: WHAT; OVEN or HOB; KIT ("Cooks in": the same dish as the step before, Placido decides, or a piece of kit; on the hob nothing, Placido decides with "At least", or a pan, frying pan or casserole); reminders; "Cooks in:", or "Cooks on:" for the hob, or why nowhere fits; Done, + Add a reminder, Undo changes, Remove; ↑ ↓ to move the step. About the part: its details, ← → to move it.
- Table and drinks jobs, as a table: job, for (a course, or "Whichever is next"), finished by, takes, note, a bare "✕"; + Add a job.

**Kitchen** (`js/views/kitchen.js`): kitchens as tabs with the plans that cook there, + Add a kitchen; the name typed in place, Copy, Remove; ovens as cards that fold (folded: one line and a small picture of each shelf setup; open: its fields, its setups' pictures as tabs, the chosen setup's shelves as a table, and the question a new setup starts with; a microwave-only oven's note replaces its shelves); the hob's zones as a table; the kit as one table grouped by type, and the band that asks about the same tin twice.

**Save** (`#backup`, `js/views/backup.js`): three blocks, side by side from 900px wide. Keep a copy: what goes in the file, when the last copy was and what has changed since in one sentence, and "Download a copy", the page’s one primary button. Bring a copy back: "Choose a file" (its plans come in at once), the link "Paste JSON instead" (a text box and "Bring it in"), what the load did (each plan added, with Switch to this plan) or why it was refused, and "No file to hand? Add the built-in Christmas example." Start again: the links "Swap everything for a file" and "Empty the lot", which ask first. Under the blocks, the "Laptop to iPad" panel. With saved data that can’t be read, Placido’s bubble above the blocks: the "!" badge, what he says, "Download the unreadable copy" and "✕ Remove the unreadable copy".

**The first visit** (`js/views/welcome.js`): no header and no rehearsal bar. The full logo with its tagline (the `h1`), Placido’s bubble with its tail pointing up at his face, three numbered rows that are each one link (Kitchen, Food, Plan), two secondary buttons ("Load a saved plan", "Look at an example"), and on an iPad or iPhone in a browser tab a panel saying to put the app on the Home Screen first.

**Empty and fresh states:** no saved data gives the starter plan (Roast potatoes, one course, one job). Saved data that can’t be read gives the starter plan with a notice saying so and pointing at Save, and a browser that can’t save says that too: both notices are in the kitchen sink, in its Status section.

**Not shot:** wake lock and offline (nothing visible); dragging the rehearsal slider (the rehearsal shots show its result); the iPad’s own pickers for time, date and select.

**Component sheet:** `kitchen-sink.html`, never linked, not published, not cached offline. It starts with every token in `css/tokens.css` and the six control styles, then renders every component through the app’s own views and CSS, and forces hover, focus-visible and pressed by copying the app’s own `:hover`, `:focus-visible` and `:active` rules onto classes.

## Shots

Names are `<shot>-<size>-<scheme>.png`: sizes 1366 (1366×1024, iPad landscape, the main one), 1024 (1024×1366) and 390 (390×844), and for the three stops 1180 (1180×820) and 820 (820×1180) too; schemes light and dark. Pictures are at the iPad's density, so a 1366 shot is 2732 pixels wide. "Viewport" shots are scrolled to the thing they show; "as it opens" is the first screen, left where the app scrolls to; the rest are full page, from the top. A page too tall for one picture comes as `-part1`, `-part2` and so on.

Every Plan, cook-mode, Food, Kitchen and kitchen sink shot has three more beside it, ending `-deutan` and `-protan` (complete red-green colour blindness, the two kinds, by the same Machado 2009 matrices the review used) and `-glance` (a third of the size, at one pixel a point).

<!-- shots:start -->
| Shot | Sizes | Engine | Full page | What it is for |
|---|---|---|---|---|
| `plan-calm-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, calm-day: at rest (Show next 4 hours, by time). |
| `plan-calm-day-whole-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Show whole day. |
| `plan-calm-day-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Order by oven, as lanes. |
| `plan-calm-day-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key open, beside the timeline or above the axis. |
| `plan-calm-day-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the first oven step's detail sheet. |
| `plan-calm-day-when-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the "when" line, after a tap on a step's Finished stop. |
| `plan-mid-rehearsal-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, mid-rehearsal: at rest (Show next 4 hours, by time). |
| `plan-mid-rehearsal-whole-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Show whole day. |
| `plan-mid-rehearsal-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Order by oven, as lanes. |
| `plan-mid-rehearsal-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key open, beside the timeline or above the axis. |
| `plan-mid-rehearsal-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the first oven step's detail sheet. |
| `plan-mid-rehearsal-when-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the "when" line, after a tap on a step's Finished stop. |
| `plan-gone-wrong-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, gone-wrong: at rest (Show next 4 hours, by time). |
| `plan-gone-wrong-whole-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Show whole day. |
| `plan-gone-wrong-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Order by oven, as lanes. |
| `plan-gone-wrong-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key open, beside the timeline or above the axis. |
| `plan-gone-wrong-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the first oven step's detail sheet. |
| `plan-gone-wrong-when-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the "when" line, after a tap on a step's Finished stop. |
| `plan-christmas-away-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, christmas-away: at rest (Show next 4 hours, by time). |
| `plan-christmas-away-whole-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Show whole day. |
| `plan-christmas-away-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Order by oven, as lanes. |
| `plan-christmas-away-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key open, beside the timeline or above the axis. |
| `plan-christmas-away-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the first oven step's detail sheet. |
| `plan-calm-day-could-now-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Calm day at 11:00: the Next strip with "could do". |
| `plan-calm-day-early-windows-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Calm day, Show whole day: early-window lines, with and without their caps. |
| `plan-calm-day-sprouts-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Calm day: the squeezed sprouts row ("Check this"). |
| `plan-mid-rehearsal-started-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal at 13:20: a started row. |
| `plan-mid-rehearsal-late-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal at 13:20: a late row (Lay the table, a job). |
| `plan-mid-rehearsal-done-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal: a row the cook ticked done. |
| `plan-mid-rehearsal-assumed-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal: rows assumed finished (dotted stops, faded). |
| `plan-mid-rehearsal-overdue-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal moved to 13:35: an overdue step (the turkey), which makes the main late, so it's broken. |
| `plan-gone-wrong-fix-broken-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | It's all gone wrong: the broken box. |
| `plan-gone-wrong-fix-proposal-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | It's all gone wrong: Placido's proposal, in his speech bubble. |
| `plan-gone-wrong-fix-done-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | It's all gone wrong: after Make it so, with the Undo line. |
| `plan-real-time-on-the-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Calm day in real time, 25 Dec 13:20: three stops set by hand, the rest not confirmed. |
| `plan-real-time-another-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Calm day in real time on 14 Dec 19:00: not this plan's day, ticks off. |
| `food-folded-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Food: every item folded. |
| `food-single-part-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: Roast potatoes open (one part: no tabs, only its rows). |
| `food-cabbage-sticky-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the cabbage open, scrolled so its header is pinned over its rows. |
| `food-cabbage-open-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Food: the cabbage open, whole page. |
| `food-step-editor-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: a step editor open (the chestnuts' roast). |
| `food-part-about-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: "About the chestnuts" open, with the arrows that move the part. |
| `food-finishing-tab-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the cabbage's last tab, "Finish and serve". |
| `food-jobs-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the table of table and drinks jobs. |
| `food-pinned-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food after Keep it here on the turkey: the verdict names the pinned step and offers to unpin it. |
| `food-fix-box-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food on It's all gone wrong: Placido's verdict and the broken box. |
| `food-confirm-removal-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the Remove / Keep it box for a step. |
| `kitchen-home-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Kitchen: Home kitchen selected, its ovens folded. |
| `kitchen-away-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Kitchen: Other kitchen selected. |
| `kitchen-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: an oven open, with its one setup's picture and its shelves. |
| `kitchen-setups-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: an oven with two shelf setups, their pictures as tabs. |
| `kitchen-add-setup-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: the question a new shelf setup starts with. |
| `plan-shelves-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, ordered by oven, with a double oven whose shelves move. |
| `plan-oven-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan, ordered by oven: an oven's sheet, with its shelf and heat rows, each with its stops. |
| `plan-step-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan, ordered by oven: a step's sheet, which starts with its row and its stops, with their words. |
| `kitchen-grill-microwave-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: an oven that roasts, grills and microwaves at 800 W. |
| `food-step-grill-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the step editor for a grill step (the pigs in blankets). |
| `food-step-hob-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the step editor for a hob step, its zone and its pan left to Placido (the roast potatoes' parboil). |
| `food-step-microwave-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the step editor for a microwave step (reheating the bread sauce). |
| `plan-grill-microwave-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key, with the grill and microwave bars. |
| `plan-grill-microwave-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, ordered by oven: grill and microwave bars in their oven’s lane. |
| `kitchen-kit-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: the kit, one table grouped by type. |
| `kitchen-kit-frying-pan-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: the kit with a frying pan, in its own group after Pans. |
| `kitchen-kit-twice-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: the same tin twice, asked about above the kit. |
| `backup-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Save, with no copy yet. |
| `backup-copied-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Save, just after "Download a copy": when the last copy was, and that nothing has changed since. |
| `backup-added-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Save, after adding the example to a browser that already has a changed copy of it. |
| `backup-paste-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Save, with "Paste JSON instead" open and something refused. |
| `backup-unreadable-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Save, with saved data that can’t be read: Placido’s bubble above the blocks. |
| `notice-unreadable-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food, with saved data that can’t be read: the notice, which points at Save. |
| `first-visit-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | A fresh browser with no page in its address: the first visit. |
| `fresh-plan-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | A fresh browser: the starter plan on Plan. |
| `fresh-food-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | A fresh browser: the starter plan on Food. |
| `kitchen-sink-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Every component in every state (kitchen-sink.html). |
| `cook-calm-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the calm day in real time, 25 Dec 13:20, everything due so far ticked. |
| `cook-queue-<size>-<scheme>.png` | 1366, 1180, 1024, 820, 390 | WebKit | as it opens | Cook mode, the same with a second job for any time and two kitchen jobs coming: the full card, the queue, the oven and wash-up line and "Any time". |
| `cook-queue-crowded-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, a crowded column: the broken box, three late jobs and the to-confirm band. |
| `cook-one-late-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same, with one late job: the late card. |
| `cook-two-late-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same, with two late jobs, a band each. |
| `cook-broken-late-unconfirmed-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | as it opens | Cook mode, broken, late and not confirmed together. |
| `cook-at-stake-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, nothing ticked all day, so the first card is a job with something at stake. |
| `cook-placido-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, Placido's fix, previewed before it is applied. |
| `cook-not-today-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, a plan for 27 Dec, seen on 14 Dec: ticks off. |
| `cook-no-date-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, a plan with no date, on real time: "This is happening today" beside "Rehearse it". |
| `cook-rehearsal-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, mid-rehearsal at 13:20. |
| `cook-shelves-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, a double oven with two shelf setups, 25 Dec 13:20: the shelves move between the turkey and the chestnuts. |
| `cook-shelves-move-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same at 13:27, the turkey out: moving the shelves is due, and counted in the oven and wash-up line. |
| `cook-grill-microwave-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, a grill bar and a microwave bar among oven and hob bars, 25 Dec 14:21. |
| `cook-finish-planned-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the calm day at 12:40 with the turkey in the oven: its "In the oven" card, as planned. |
| `cook-finish-early-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same after five taps on "− 5 mins": the card says 25 mins early, the row says "ready at about", and the bar ends at 13:00 over a ghost of the plan's. |
| `cook-finish-foot-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same from the row: a tap on its ready time opens the finish-time line at the foot of the timeline. |
| `cook-early-question-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, 10:45 with the turkey's finish time set to 12:45, 40 mins early: Placido's question, with three answers. |
| `cook-early-again-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same after "Decide later", at 11:00: he asks again, with the last chance to serve 40 mins earlier. |
| `cook-early-cant-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, 12:52 with the turkey's finish time set to 13:10: no other step can move earlier, so he says so, with "OK". |
| `cook-microwave-next-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same at 16:21: a 5 minute microwave step is the first Next card. |
| `cook-gone-wrong-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, it's all gone wrong at 13:40, the board's own example. |
| `cook-gone-wrong-placido-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same, with Placido's fix previewed. |
| `cook-gone-wrong-fixed-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the same, after Make it so: the Undo line, and "Was" on what moved. |
| `cook-caught-up-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, after "Yes, all 18 went to plan": the group holds still while its Undo shows. |
| `cook-stops-<size>-<scheme>.png` | 1366, 1180, 1024, 820, 390 | WebKit | as it opens | Cook mode, the three stops: six jobs to confirm, four of them assumed finished, one late, and one just set going, with the "when" line. |
| `cook-to-confirm-<size>-<scheme>.png` | 1366, 390 | WebKit | as it opens | Cook mode, the "To confirm" group as cook mode opens, with nothing tapped. |
| `cook-to-confirm-ten-<size>-<scheme>.png` | 1366, 390 | WebKit | as it opens | Cook mode, the "To confirm" group with ten jobs in it. |
| `cook-when-finished-<size>-<scheme>.png` | 1366, 390 | WebKit | as it opens | Cook mode, the "when" line after a tap on Finished. |
| `cook-when-link-<size>-<scheme>.png` | 1366, 390 | WebKit | as it opens | Cook mode, the "when" line again, from the time in a row that's going. |
| `cook-when-earlier-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the "when" line after "15 mins earlier": no "as planned" once the time is before the plan's. |
| `cook-card-going-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, a Next card just set going, held in its place. |
| `cook-card-no-length-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, a Next card for a job with no length, just set finished: two stops. |
| `cook-stops-step-sheet-<size>-<scheme>.png` | 1366, 390 | WebKit | as it opens | Cook mode, the sheet of a step that's not confirmed: its stops, with their words, under its title. |
| `cook-stops-job-sheet-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the sheet of a table or drinks job that's not confirmed, with the same stops. |
| `cook-any-time-panel-<size>-<scheme>.png` | 1366, 390 | WebKit | as it opens | Cook mode, the any-time panel, open over the lower part of the column. |
| `cook-any-time-sheet-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the sheet of a job for any time, from its name in the panel. |
| `cook-kitchen-sheet-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the sheet the oven and wash-up line opens: its jobs as rows, each with its stops. |
| `cook-fold-open-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the fold opened in place. |
| `cook-step-sheet-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, a step's sheet over the timeline, the column still in view. |
| `cook-clash-sheet-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the sheet that lists what's broken. |
| `cook-shelves-sheet-<size>-<scheme>.png` | 1366 | WebKit | as it opens | Cook mode, the sheet for a row that moves an oven's shelves. |
| `cook-key-<size>-<scheme>.png` | 1366, 390 | WebKit | as it opens | Cook mode, the Key, as a sheet over the timeline. |
| `plan-stops-<size>-<scheme>.png` | 1366, 820, 390 | WebKit | yes | Plan, ordered by time, on the same day as cook-stops: the stops on each row and in the Next strip, and the late band. |
| `plan-stops-when-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Plan: the "when" line after a tap on a row's Going stop. |
| `plan-stops-step-sheet-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Plan: the sheet of a step that's not confirmed, its stops with their words. |
| `plan-stops-job-sheet-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Plan: the sheet of a table or drinks job, its stops with their words. |
| `plan-stops-oven-sheet-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Plan, ordered by oven: an oven's sheet on the day, each row with its stops, some dotted. |
| `plan-stops-key-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Plan: the Key, with the three stops in each look. |
| `plan-late-step-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan, mid-rehearsal at 13:20: the row of a step marked as not started after its time (the roast potatoes). |
| `forced-hover-plan-calm-day-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Plan, calm day: every link, button and input forced hover. |
| `forced-hover-cook-mid-rehearsal-<size>-<scheme>.png` | 1366, 390 | Chromium | viewport | Cook mode, mid-rehearsal: everything forced hover. |
| `forced-hover-food-cabbage-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Food, the cabbage open: everything forced hover. |
| `forced-focus-visible-plan-calm-day-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Plan, calm day: every link, button and input forced focus-visible. |
| `forced-focus-visible-cook-mid-rehearsal-<size>-<scheme>.png` | 1366, 390 | Chromium | viewport | Cook mode, mid-rehearsal: everything forced focus-visible. |
| `forced-focus-visible-food-cabbage-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Food, the cabbage open: everything forced focus-visible. |
<!-- shots:end -->
