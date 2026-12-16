# Screenshots for the design and interaction review

`python3 tools/shots.py` takes the set below into this folder (gitignored apart from this file) and zips it to `screenshots.zip`. It rewrites the shot table at the end of this file each run; the inventory above it is written by hand, from the code.

Every shot is taken twice, light and dark, from the Christmas example (`js/data/christmas-example.json`). Its plans:

| Plan | Id | Rehearsal time | What it shows |
|---|---|---|---|
| Example: a calm day | `calm` | 11:00 | Could do now, early windows, the squeezed sprouts (worth a look) |
| Example: mid-rehearsal | `mid` | 13:20 | started, done by the cook, assumed done, a late job (Lay the table, marked as not started); at 13:35 an overdue turkey |
| Example: it’s all gone wrong | `wrong` | 13:40 | the turkey will be late: a clash and Placido’s fix box |
| Christmas Day away | `xmas-away` | none, 27 Dec | another kitchen, two cooks; off its day, so ticks are off |

The fixed clock is 14 December 2026 at 19:00 ("another day") unless a shot says 25 December 2026 at 13:20 ("the plan’s own day"). A rehearsal ignores the clock.

## Inventory

From `js/app.js`, `js/views/*.js`, `index.html` and `css/app.css`.

**Pages** (routes in `js/app.js`): `#plan` (the default), `#cook`, `#food`, `#kitchen`. Old addresses `#menu` and `#dishes` go to `#food`, and `#setup` to `#kitchen`. Save and load is a box, opened from the nav.

**Every page:** the wordmark and Placido; the nav (Plan, Food, Kitchen, Save and load; current page underlined); the footer with the Light / Auto / Dark switch, the GitHub link, the licence line and the hearts.

**Plan** (`js/views/plan.js`)
- The clock bar: "Real time" or the REHEARSAL tag, the time, the slider (off on the plan’s own day until Rehearse is pressed), Rehearse / Use real time.
- The broken box (ink-and-pink hazard band across the top, "!", the first problem, "+ n more", Placido, please fix this!); Placido’s proposal in a pink-outlined speech bubble (Do it / Not now), or that no single change fixes it (OK); gone after Do it.
- The Next strip, in this order: up to two late bands (yellow, "LATE") and how many more; the band ("n not confirmed" and "Everything up to now went to plan", or "All to plan" when a broken box and a late band show too); the Next line, the one job not confirmed that has just come due or that the meal depends on; then the next two moments; then Could do now.
- The day bar: the meal-name input (tinted, underlined; pink underline on focus), Switch meal (only with two or more plans), Start cooking (pink, unless the fix box shows), anytime jobs, "n clashes" (a button with "!"), link to Food, Next 4 hours / Whole day, Order by time / Order by oven.
- Rows, by time or grouped by oven: bars for oven, hob, hands-on, rest, heat, off, wash, job and serve; in and out markers on oven and hob; reminder dots; early-window lines (capped, or cut off at the view’s edge); the now line and the served line.
- Row states, one a row, the worst winning: broken (hazard-stripe edge, "!"), late (yellow tint, "?"), not confirmed (dotted tick, "?"), done (muted title, pale bar), worth a look ("?"), under way (blue edge). A bar that runs past its course’s serving time turns to hazard stripe there.
- Tick circles, on every row but a course being served: not started (ink ring), under way (blue, left half filled), done (pink, ✓); taken as under way or as done (dotted); off, with a line above the list saying why, off the plan’s day.
- The Undo line, docked across the foot of the page (on every page), with Key above it: after a tick for 8 seconds, after "Everything up to now went to plan" until the next tick or change, after a fix until the next change.
- Kit used; the Key (button and box).

**Cook mode** (`#cook`, `body.cook`): the Plan page without the header, clock bar, footer, Kit used, Start cooking or Switch meal; the big clock with a blinking pink colon, and the REHEARSAL tag in a rehearsal; the Exit cook mode button under it. It keeps the screen awake (nothing to see) and Esc leaves.

**Boxes** (`js/views/sheet.js`, all in the bottom sheet)
- The step detail sheet: where, when, find it, serve in; Keep it here (pins Placido’s choice); ready time with 15 / 5 earlier and later; reminders; the step’s issues.
- The tick "done" box: Keep it done / Still going / Not started, or Keep it done / Not done for something with no length.
- The answer box, from a dotted tick: Yes, it’s started / Not started / It’s finished; Yes, it’s done / Still going / Not started; or Yes, it’s done / Not done for something with no length.
- Save and load: Download, and when that was last done; Add plans from a file (paste box, choose a file, Add its plans, Add the Christmas example, then what was added, each with Switch to this plan, and what was already here); Replace everything (with the file, or Start again from scratch).
- Replace everything in this browser? (before replacing with a file, or a fresh start).
- Remove … ? with Keep it / Remove (Keep it pink, first and focused): steps, reminders, parts, items, courses, jobs, plans, kitchens, ovens, shelves, hob zones, kit.

**Food** (`js/views/food.js`)
- Placido’s verdict: how many steps it placed, how many are pinned, Let Placido choose everything (only with a pin); the fix box; the issue list, with the three badges.
- The plan bar: Which meal? (only with two or more), name, date, cooks, kitchen; + New plan, Copy, Add plans from a file, Remove (only with two or more).
- Courses with serving times; + Add a course.
- Items, folded or open (the hazard edge and "!" when something’s broken, "?" when it’s worth a look); Open all / Close all; the open item’s header pins at the top.
- Parts: a single part shows "Steps"; several are numbered "For the …"; the finishing card’s edge is pink, the others’ ink; each part’s header pins under the item’s; the hold sentence.
- Step rows (one line, ›); one step editor open at a time, by kind: hands-on; oven (Placido’s fields, Goes in or Nowhere fits yet); hob (zone, pan); rest (reminders).
- Table and drinks jobs; + Add to the menu.

**Kitchen** (`js/views/kitchen.js`): the kitchen picker with plan counts, + New kitchen; name, Used by, Copy, Remove; ovens (type, inside sizes; a microwave-only oven’s note replaces its shelves); shelves (headroom, Crisps well); hob zones; kit: tins, dishes and trays, then pans.

**Empty and fresh states:** no saved data gives the starter plan (Roast potatoes, one course, one job). Saved data that can’t be read gives the starter plan with a box saying so, and a browser that can’t save says that too: both boxes are in the kitchen sink, in its Status section.

**Not shot:** wake lock and offline (nothing visible); dragging the rehearsal slider (the rehearsal shots show its result); the iPad’s own pickers for time, date and select.

**Component sheet:** `kitchen-sink.html`, never linked, not published, not cached offline. It starts with every token in `css/tokens.css` and the six control styles, then renders every component through the app’s own views and CSS, and forces hover, focus-visible and pressed by copying the app’s own `:hover`, `:focus-visible` and `:active` rules onto classes.

## Shots

Names are `<shot>-<size>-<scheme>.png`: sizes 1366 (1366×1024, iPad landscape, the main one), 1024 (1024×1366) and 390 (390×844); schemes light and dark. Pictures are at the iPad's density, so a 1366 shot is 2732 pixels wide. "Viewport" shots are scrolled to the thing they show; "as it opens" is the first screen, left where the app scrolls to; the rest are full page, from the top. A page too tall for one picture comes as `-part1`, `-part2` and so on.

Every Plan, cook-mode, Food and kitchen sink shot has three more beside it, ending `-deutan` and `-protan` (complete red-green colour blindness, the two kinds, by the same Machado 2009 matrices the review used) and `-glance` (a third of the size, at one pixel a point).

<!-- shots:start -->
| Shot | Sizes | Engine | Full page | What it is for |
|---|---|---|---|---|
| `plan-calm-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, calm-day: at rest (Next 4 hours, by time). |
| `plan-calm-day-whole-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Whole day. |
| `plan-calm-day-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Order by oven. |
| `plan-calm-day-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key open. |
| `plan-calm-day-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the first oven step's detail sheet. |
| `plan-calm-day-tick-box-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the tick "done" box, from tapping a done step. |
| `cook-calm-day-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, calm-day. |
| `cook-calm-day-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, calm-day. |
| `plan-mid-rehearsal-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, mid-rehearsal: at rest (Next 4 hours, by time). |
| `plan-mid-rehearsal-whole-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Whole day. |
| `plan-mid-rehearsal-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Order by oven. |
| `plan-mid-rehearsal-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key open. |
| `plan-mid-rehearsal-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the first oven step's detail sheet. |
| `plan-mid-rehearsal-tick-box-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the tick "done" box, from tapping a done step. |
| `cook-mid-rehearsal-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, mid-rehearsal. |
| `cook-mid-rehearsal-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, mid-rehearsal. |
| `plan-gone-wrong-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, gone-wrong: at rest (Next 4 hours, by time). |
| `plan-gone-wrong-whole-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Whole day. |
| `plan-gone-wrong-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Order by oven. |
| `plan-gone-wrong-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key open. |
| `plan-gone-wrong-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the first oven step's detail sheet. |
| `plan-gone-wrong-tick-box-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the tick "done" box, from tapping a done step. |
| `cook-gone-wrong-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, gone-wrong. |
| `cook-gone-wrong-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, gone-wrong. |
| `plan-christmas-away-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan, christmas-away: at rest (Next 4 hours, by time). |
| `plan-christmas-away-whole-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Whole day. |
| `plan-christmas-away-by-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Plan: Order by oven. |
| `plan-christmas-away-key-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the Key open. |
| `plan-christmas-away-sheet-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan: the first oven step's detail sheet. |
| `cook-christmas-away-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, christmas-away. |
| `cook-christmas-away-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, christmas-away. |
| `plan-calm-day-could-now-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Calm day at 11:00: the Next strip with "Could do now". |
| `plan-calm-day-early-windows-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Calm day, Whole day: early-window lines, with and without their caps. |
| `plan-calm-day-sprouts-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Calm day: the squeezed sprouts row (worth a look). |
| `plan-mid-rehearsal-started-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal at 13:20: a started row. |
| `plan-mid-rehearsal-late-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal at 13:20: a late row (Lay the table, a job). |
| `plan-mid-rehearsal-done-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal: a row the cook ticked done. |
| `plan-mid-rehearsal-assumed-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal: rows assumed done (dotted ticks, faded). |
| `plan-mid-rehearsal-overdue-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Mid-rehearsal moved to 13:35: an overdue step (the turkey), which makes the main late, so it's broken. |
| `plan-gone-wrong-fix-broken-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | It's all gone wrong: the broken box. |
| `plan-gone-wrong-fix-proposal-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | It's all gone wrong: Placido's proposal, in his speech bubble. |
| `plan-gone-wrong-fix-done-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | It's all gone wrong: after Do it, with the Undo line. |
| `plan-real-time-on-the-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Calm day in real time, 25 Dec 13:20: three real ticks, the rest not confirmed. |
| `plan-real-time-another-day-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Calm day in real time on 14 Dec 19:00: not this plan's day, ticks off. |
| `food-folded-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Food: every item folded. |
| `food-single-part-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: Roast potatoes open (one part, plain "Steps" tag). |
| `food-cabbage-sticky-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the cabbage open, scrolled so the item and part headers are pinned. |
| `food-cabbage-open-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Food: the cabbage open, whole page. |
| `food-step-editor-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: a step editor open (the chestnuts' roast). |
| `food-finishing-card-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the cabbage's finishing card. |
| `food-pinned-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food after Keep it here on the turkey: the verdict counts a pin and offers Let Placido choose everything. |
| `food-fix-box-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food on It's all gone wrong: Placido's verdict and the broken box. |
| `food-confirm-removal-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Food: the Remove / Keep it box for a step. |
| `kitchen-home-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Kitchen: Home kitchen selected. |
| `kitchen-away-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Kitchen: Other kitchen selected. |
| `kitchen-oven-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: an oven with its shelves. |
| `kitchen-kit-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Kitchen: the kit list. |
| `save-and-load-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | The Save and load box. |
| `save-and-load-added-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Save and load, after adding the example to a browser that already has a changed copy of it. |
| `fresh-plan-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | A fresh browser: the starter plan on Plan. |
| `fresh-food-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | A fresh browser: the starter plan on Food. |
| `kitchen-sink-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | yes | Every component in every state (kitchen-sink.html). |
| `cook-real-day-no-ticks-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, the calm day in real time, 25 Dec 13:20, with nothing ticked: not confirmed, and the plan as it was. |
| `cook-real-day-no-ticks-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, the calm day in real time, 25 Dec 13:20, with nothing ticked: not confirmed, and the plan as it was. |
| `cook-real-day-some-ticks-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, the calm day in real time, 25 Dec 13:20, ticked as planned until 12:15 and then forgotten. |
| `cook-real-day-some-ticks-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, the calm day in real time, 25 Dec 13:20, ticked as planned until 12:15 and then forgotten. |
| `cook-real-day-all-ticks-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, the calm day in real time, 25 Dec 13:20, everything due so far ticked. |
| `cook-real-day-all-ticks-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, the calm day in real time, 25 Dec 13:20, everything due so far ticked. |
| `cook-real-day-caught-up-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, the same, after "Everything up to now went to plan", with Undo. |
| `cook-real-day-caught-up-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, the same, after "Everything up to now went to plan", with Undo. |
| `cook-real-day-not-started-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, the calm day in real time, 25 Dec 13:20, all ticked but the parboiling, which someone says isn't started: late, with the broken box. |
| `cook-real-day-not-started-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, the calm day in real time, 25 Dec 13:20, all ticked but the parboiling, which someone says isn't started: late, with the broken box. |
| `cook-real-day-proposal-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, the same, with Placido's proposal. |
| `cook-real-day-proposal-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, the same, with Placido's proposal. |
| `cook-answer-started-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Cook mode on the day: the box a dotted tick opens, for something taken as started. |
| `cook-answer-done-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Cook mode on the day: the box a dotted tick opens, for something taken as done. |
| `cook-answer-moment-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Cook mode on the day: the box a dotted tick opens, for something taken as done that has no length. |
| `cook-undo-<size>-<scheme>.png` | 1366, 390 | WebKit | viewport | Cook mode on the day: the Undo line after a tick, with the list scrolled to its end above it. |
| `cook-late-step-<size>-<scheme>.png` | 1366, 1024 | WebKit | yes | Cook mode, mid-rehearsal at 13:20 with the roast potatoes marked as not in: a late step. |
| `cook-late-step-opened-<size>-<scheme>.png` | 1366, 1024 | WebKit | as it opens | Cook mode as it opens, mid-rehearsal at 13:20 with the roast potatoes marked as not in: a late step. |
| `plan-late-step-<size>-<scheme>.png` | 1366, 1024, 390 | WebKit | viewport | Plan, mid-rehearsal at 13:20: the row of a step marked as not started after its time (the roast potatoes). |
| `forced-hover-plan-calm-day-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Plan, calm day: every link, button and input forced hover. |
| `forced-hover-cook-mid-rehearsal-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Cook mode, mid-rehearsal: everything forced hover. |
| `forced-hover-food-cabbage-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Food, the cabbage open: everything forced hover. |
| `forced-focus-visible-plan-calm-day-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Plan, calm day: every link, button and input forced focus-visible. |
| `forced-focus-visible-cook-mid-rehearsal-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Cook mode, mid-rehearsal: everything forced focus-visible. |
| `forced-focus-visible-food-cabbage-<size>-<scheme>.png` | 1366, 390 | Chromium | yes | Food, the cabbage open: everything forced focus-visible. |
<!-- shots:end -->
