# Mise en Placid — product spec

*When do the potatoes go in?*

A planner for cooking a big hosted meal, such as Christmas lunch. You describe what's on the menu as short chains of steps. It works backwards from when each course is served, picks an oven, shelf and piece of kit for every oven step, and shows the day as one timeline that anyone in the kitchen can read.

Agreed with Helen on 11–14 December 2026 through many rounds of a clickable prototype (`prototype-v0.10.html`). The look is in DESIGN.md. This spec records the decisions. Where the prototype and this spec disagree, the spec wins. If neither covers something, ask Helen.

## Who uses it, and where

- **Helen plans it** on a laptop or iPad, in the days before.
- **On the day**, a 13-inch iPad sits on the kitchen counter in **landscape** (about 1366×1024 CSS px). Helen and her helpers glance at it with full hands.
- **Helpers** read the timeline and pick up jobs themselves. The app doesn't assign people or track who's doing what: the family can be trusted, and cooking together should feel like a democracy.
- Phones are a nice-to-have. Every page must work at phone width, but nothing is designed for it.

## Name and address

- Name: **Mise en Placid**. Subtitle: *When do the potatoes go in?*
- Repository: `DeckOfPandas/mise-en-placid`. Site: `https://deckofpandas.github.io/mise-en-placid/`

## Words

The prototype went through several rounds of naming. Use these words in the interface and the same ones in code.

| Thing | Interface | Code |
|---|---|---|
| A plan for one meal | Plan | `plan` |
| A course and when it's served | Course, **Serving time** | `course` |
| One thing on the menu (turkey; cabbage with pancetta and chestnuts) | **Food**. The page is **Food**; its list is headed "On the menu"; buttons say "+ Add a food", "Remove … from the menu" | `item` |
| A strand of an item that comes together at the end | Part: a tab with its name, and **"About the chestnuts"** | `part` |
| The final steps that bring the parts together | **Finish and serve**, the tab marked LAST; "finishing" in a sentence | `finish` |
| One timed action | Step | `step` |
| Something to do partway through a step (baste, turn, shake) | **Remember to…** | `reminder` |
| Tins, trays, dishes, casseroles, pans, plates | **Kit** | `kit` |
| A kitchen you cook in: ovens, shelves, hob | Kitchen | `kitchen` |
| One way an oven's racks can be arranged, with its own shelves | **Shelf setup** | `setup` |
| Non-cooking jobs: lay the table, open the red | Table and drinks jobs | `job` |
| The oven planner | **Placido**, a character with a robot face (DESIGN.md) | `planner` |
| Running through the day at a time other than now | **Rehearsal** ("REHEARSAL", "Rehearse") | `rehearsal` |
| The earliest a step may start | **Can start early from** 12:00 | `earliestFrom` |
| An oven or grill step that stays in the dish the step before it is in | **Same dish as step 3** | `kitId: "previous"` |
| How many people will definitely be cooking | **Cooks to count on** | `cooks` |
| A step's or job's progress | not started, **started**, **done** | `progress` |
| A job whose time has passed with nobody ticking it, so it's taken to have gone to plan | **not confirmed** | `unconfirmed` |
| A job someone has marked as not started after its time | **late** ("should have started 13:10") | `late` |
| A started job that has run past its time | **running over** ("should be out by 13:30") | `overdue` |

"Dish" is a kind of kit (an ovenproof dish), never a menu item. Also avoid "component" (too scientific), "ovenware" (a department-store catalogue), "the planner" or "the robot" in the interface (it's Placido), and "pretend" (it's rehearsal).

## Pages

There are four pages (Plan, Food, Kitchen and Save), the **first visit**, and **cook mode**, which the header lists as a fifth page, **Cook**. **Plan is the home page.** Food, Kitchen and Save are smaller links in the header. The open page is underlined in pink. Every page ends with the footer (DESIGN.md), which holds the Light / Auto / Dark switch.

**The header** is one line, 60 px tall, on every page but cook mode and the first visit: Placido's face, then "MISE EN" and "placid" side by side on one baseline, and at the right the tabs Cook, Plan, Food, Kitchen and Save. **Cook** is first and opens cook mode, on every day, with a date or without; **Start cooking** stays on Plan. It has no tagline. Under 600 px wide the logo has the first line and the tabs a line of their own. The name is the page's `h1`.

**The logo is a link to Plan** on every page with the header, and is still the page's `h1`. Opened from the Home Screen, the header's content starts 16 px lower, clear of the status bar, and so do cook mode's face and clock.

### The first visit

It shows when the app is opened **with no page in its address and nothing has been touched**: only the starter plan, kitchen and kit are here, by the same test that lets an untouched starter give way to a loaded file. Which page was looked at, and what was open on it, don't count as touching.

- Any address with a page (`#plan`, `#food`, `#kitchen`, `#backup`) opens that page, touched or not. Once anything has changed, an address with no page opens Plan.
- It never shows when what was saved can't be read: Plan opens, with its notice.
- A fresh Home Screen app opens on it too: the manifest's start address is the app's folder, with no page, wherever it was added from.
- **No header and no rehearsal bar.** The full logo, large and centred, with the tagline large under it: together they are the `h1`.
- **Placido's bubble**, up to 760 px wide, its tail pointing up at his face: "**Hello, I'm Placido.** Give me a kitchen, a menu and a time to eat. I'll work out what goes in which oven, on which shelf, in which tin, and when." Then three numbered rows, each one link over its whole width, with its number in a circle, its title underlined in pink, a line under it and a chevron at the right:
  1. **Describe the kitchen**: "Ovens, shelves and tins. Only needed once." Opens Kitchen.
  2. **Write the menu**: "Each food, and the steps to cook it". Opens Food.
  3. **See the plan**: "Rehearse it, then cook from it". Opens Plan.
- Under the bubble, two secondary buttons and no primary one: **Load a saved plan** opens Save; **Look at an example** adds the Christmas example and opens Plan with it open.
- **On an iPad or iPhone in a browser tab**, and nowhere else, a quiet panel under the buttons: "**On an iPad? Put this on the Home Screen first.**" and "Share, then Add to Home Screen. Plans made in a browser tab stay in that tab." Never in the Home Screen app, never on a laptop.
- One column at every width. At 390 px the logo scales to fit and nothing scrolls sideways.
- The starter plan and kitchen stay as they are.

Every page **opens at the top**, so a first-time visitor sees the name and what it's for.

Times of day are hours and minutes. If a browser's time field gives seconds too, they're dropped.

Pages redraw every 30 seconds on real time, and on coming back to the tab. **A redraw never disturbs the field someone is in:** what's typed stays, and an open date, time or choice picker stays open. Fields save on leaving them.

### Plan (the day): `#plan`, default

This is the source of truth on the day. It answers "what's happening, and what's next?" with no interpretation needed.

- **Rows:** one per job, sorted by start time. As the day goes on, finished jobs drift off the top.
  - **Left:** start time, title (the item, or for a part of a multi-part item, the part with its item: "Chestnuts (for Cabbage with pancetta and chestnuts)"), and a one-line instruction. For example: "Roast · Single oven, upper shelf · 200°C · medium roasting tin".
  - **Right:** a bar on a shared timeline.
- **Which rows appear:** every step, plus oven on/up/down events ("Single oven: turn up to 200°C"), the grill going on ("Single oven: turn the grill on"), oven off, oven shelves to set or move ("Bottom oven: move the shelves to two shelves"), washing kit between uses, table and drinks jobs that have a time, and "Main on the table" markers.
  - **In "Order by time" every reminder has a row too,** among the others at its time: its two stops, its time, and on its track the reminder's mark at its time, drawn as the dot is. It reads like the rows around it: on top the title its step's own row has ("Turkey"), and under it the reminder as it was typed and where its step is ("Baste · Double oven, lower shelf", or the hob's zone). A reminder with no name is "Check", and with nowhere to say the line is the reminder alone. Its stops are still named "Turkey: baste" to a screen reader, and cook mode's row still reads that way. A tap on the row opens its step's sheet. Late or not confirmed, it reads as any one-tap row does. Its step's bar keeps its dots. In "Show next 4 hours" a reminder whose time is outside the window keeps its row and has no mark; one at the window's first or last minute has its mark whole, just inside the edge. Off the plan's day its stops are off, as every row's are.
  - **"Order by oven" has nothing more for a reminder** than the dot on its step's bar: no row, no lane and no mark.
- **Bars are told apart by shape, never colour alone:**
  - oven: solid
  - grill: the oven's purple as an outline, the top half solid and the rest pale
  - microwave: upright pulses of the oven's purple, 8px wide and 4px apart, riding a wave 3px up and down. Whole pulses only, at least one, and no outline. A bar too short for three pulses uses pulses 4px wide and 2px apart, with the same height and wave, so a 5-minute step in cook mode shows three. The bar's width stays true to its time
  - hob: horizontal stripes
  - hands-on: outlined
  - rest or wait: ink dots, outlined
  - oven heating up or changing: a thin line
  - oven shelves to set or move: the same thin line, from when it's due to when the food goes in
  - oven off: a short upright line
  - wash: dashed outline
  - table job: dotted outline
  - course served: dot
  - running past serving: the part of the bar beyond its own course's serving time turns to a diagonal ink-and-pink **hazard stripe**. Diagonal stripes mean "broken" and nothing else
  - Oven and hob bars carry an **in** marker (arrow) at the start and an **out** marker (square) at the end. Grill and microwave bars carry neither.
  - Each **reminder** is a dot on its step's bar, at its time. In "Order by time" it has a row of its own as well (see "Which rows appear").
  - In "Order by time" there is no text on bars. In "Order by oven" each bar has its name (see "Order by oven" below).
- **The Key** explains every shape, marker, stop, badge and line, in four groups. Its button, **Key**, is at the right of the day bar and shows pressed while the Key is open; pressing it again closes it, and the Key has no close button of its own. Open, it's a column 270px wide on the right, and the timeline narrows for it: it never covers a row. Below 1100 px wide it opens as a full-width block above the axis, and the top strip scrolls with the page while it's open. Whether it's open is the page's own state: no file holds it. Cook mode's Key is a sheet, as before.
- **Sticky top strip** (below 600 px wide it scrolls with the page, because pinned it could fill a phone's screen):
  - **The broken box**, or Placido's proposal in its place, only when something is broken (see "On the day").
  - **Next**, in this order:
    1. up to two **late bands**: "LATE", the job, what it should have done, and its three stops, as shapes
    2. **the band**: "7 not confirmed" and **Everything up to now went to plan**, whenever a job isn't confirmed besides the one on the Next line. When the broken box and a late band are showing too, its button says **All to plan**
    3. **the Next line**: at most one job that isn't confirmed (see "On the day")
    4. the next two things, each with its time, a large instruction and a smaller detail
    5. **could do**: up to three early-able jobs whose window is open, then every any-time job, each with its stops and "(any time)". A dot between two jobs stays with the job before it: it never starts a line.
  - **The day bar**, in one layout. On the left, what the plan is:
    - the **meal's name**, edited in place: a field with the solid underline Food's names have, and no pen. A new or copied plan selects its name, ready to type over
    - its **date**, edited in place: "Fri 25 Dec" until it's tapped, then a date field, and words again once the field is left. A plan with no date says **Date**, a quiet link that turns into the field
    - with two or more plans, the **Select plan** picker, after the date
    - **Start cooking**, which opens cook mode. It's the pink button once the plan has a date, unless Placido's box is showing: then the box's own button is. Until then it's an ordinary button
    - a "2 clashes: details are in Food" button with the "!" badge, only when there are clashes
  - On the right, how it's looked at:
    - **Show next 4 hours** (default) or **Show whole day**. A whole day on one axis makes 5-minute bars invisible.
    - **Order by time** (default) or **Order by oven**. The second draws the same day as lanes (see "Order by oven" below).
    - **Key**
  - The time axis, with a label each half-hour.
- **Now line** (blue) and **served lines** (dashed pink) across all rows, each with a flag on the axis: "now" and "serve 14:30". The serving lines are behind the bars; the now line is in front of everything. No two flags overlap and none is cut off at either end: a flag stands to the right of its line, or to the left, or one row higher. An hour's label that a flag's line would cross is left out, and the last label is drawn inside the end of the axis.
- **Row states** come from ticks, not the clock (see "On the day" below). A row shows **one status**, the worst of what's true of it:
  - **broken:** a hazard-striped left edge and the "!" badge. It says what's wrong: "Ready 14:50, needed 14:30", or "overdue 5 mins"
  - **late:** a yellow tint and the "?" badge. Someone said so, or a change pushed the job into the past. A job someone says is still going is late even when the meal is fine: "Started 12:45 · should be finished by 13:05"
  - **not confirmed:** a dotted stop and the "?" badge, with no tint and no button: "Not confirmed · assumed started"
  - **done:** a muted title, and a pale bar
  - **Check this:** the "?" badge, with those words spoken
  - **under way:** a blue left edge, and Going is the stop chosen
- Every row can be ticked except a course being served, which counts as done once its time has passed. Moving the rehearsal slider or changing the order scrolls to the first row that isn't done; opening the page doesn't.
- **Every row but a course being served has the three stops** at the left, in one pill-shaped control 52 px tall: **Not started**, **Going**, **Finished**, in that order. A tap on a stop puts the job there; nothing cycles (see "On the day"). The stop the job is at is drawn large, and dotted when it's only assumed; the other two are small and pale. A job that takes no time has two, Not started and Finished, at the two ends of a control the same width. Rows show the shapes only. Steps, timed jobs, oven on, up, down and off, and washing up have them. Any-time jobs have them in "could do", and so does each thing in the Next lines. "Order by oven" has none in its lanes: they're in the sheet its bar or its oven opens. Under 700 px wide the stops are on a line of their own under the title, and the row is as much taller.
- **Tap a step's row**, or its bar in "Order by oven", to open its sheet. A sheet starts with its row: its time, its name and its detail, which says where the step goes, then its stops with their words, with **Close** on the right. A tap on one of those stops closes the sheet, so the row shows where the job now is and the line with its Undo is in view. A time someone gave is under the stops, as a link (see "Saying when"). An oven step that's going says there when it will be ready, and that time is a link too (see "Setting a finish time"). An oven's sheet of rows, each with its stops as shapes, stays open. Then:
  - for oven steps: oven, temperature and kit, each "Placido decides" or pinned, with a **Keep it here** button that pins the planner's current choice
  - for hob steps: zone and pan
  - "Ready at 14:15 (10 mins before it's needed; it holds 30)", then "Plan to have this ready:" over four buttons, from **15 mins earlier** to **15 mins later**
  - made ahead as, where to find it, serve in, notes, recipe link
  - its reminders with times
  - any clashes
- **Order by oven** draws the day as lanes on the same time axis, in four sections. `js/model/lanes.js` works out what goes where, in minutes across and px down, and `js/views/lanes.js` only draws it.
  - **Ovens:** a lane for each oven the plan uses, labelled with its name. Over it is a strip of captions; under that the oven's own space, drawn from the inside of the oven as Kitchen draws it.
    - **Scale:** 5px to a cm. More, where that's needed for the oven's smallest shelf space to be 28px; less, where the whole inside would pass 220px. An oven with one setup of one shelf isn't to scale: its space is 64px.
    - **The space** has a line along its top and its foot. It's paper while the oven is off, and pale purple from its "turn on" row to its "turn off" row, and while something is in its microwave.
    - **Shelves** are lines at their depths while the oven is on: from the start of the row that sets them, so an oven's first shelves show from the moment it's turned on, until it goes off.
    - **Heating:** the top edge is thick from a "turn on", "turn up" or "turn down" row until its food goes in, and for the 5 minutes of "turn the grill on".
    - **When the shelves move**, from the start of the move's row to its end, the lines of the shelves that move stop, and start again at their new depths. A gap in the page's colour, with an edge each side, says "↕ Move the shelves", or "↕" alone where it's under 90px wide. A shelf in the same place before and after runs straight through the gap, and so does food on it. The gap is behind the bars, and its words keep to the tallest band no bar crosses.
    - **A bar** sits on its shelf's line, as tall as the food or its dish, whichever is taller, at the lane's scale: never under 26px, never taller than its shelf's space. It has the fill, marks and reminder dots it has by time. A bar in the microwave is 28px, on the foot of the space.
    - **Two foods on one shelf** are one above the other, the first in at the bottom, 2px apart. Too tall for that, they share the space equally.
    - **Captions:** one above the space wherever the shelves or the heat change: the setup's name, "200°C", "grill", "off", at the time of its row. Two changes too close to stand side by side join: "Two shelves · 200°C". What's already true at the left edge has a caption there: "Tall below · 170°C". "off" never joins another. A caption never overlaps another or the now line. One that would cross the now line stands just after it, unless the next change has come by then: what was so before a change isn't said after it. One of a setup and a heat with no room is the heat alone, "200°C". Anything else with no room is left out, "off" too: the tint ends there. The oven's sheet still has it.
  - **Hob:** a 34px lane for each zone the plan uses, in the kitchen's order, labelled with the zone's name. A bridged zone has no lane of its own when the zones it covers are next to each other: its bar spans their lanes. Otherwise it has its own.
  - **By hand:** hands-on steps, table jobs and wash-ups, packed onto as few 32px lines as hold them.
  - **Resting:** resting steps, packed the same way, and shown only when there are some.
  - **Names:** an oven's or a hob's bar is named with its food; a By hand or Resting bar with its step, "Roast potatoes: peel and cut". The name is inside the bar where it fits, clear of the bar's reminder dots and of the now line, with the temperature under it in an oven bar 40px tall or more. Otherwise it's on a chip to the right of the bar; failing that to its left, or in an oven over or under the bar; and where nothing has room it's left out. In By hand and Resting a bar and its name take their line together: the next bar joins that line only if it starts after the name ends.
  - **Status:** a bar shows its row's one status. A broken, late, not confirmed or "Check this" bar has its badge before its name, on the name's line; nothing is said by colour alone. A broken, late or "Check this" bar always shows its badge: where its name has no room the badge is alone, inside the bar or beside it by the rules for a name, and failing those at the start of the bar. A broken bar has a 2px outline in the page's colour, so that two bars that overlap read as two. "Not confirmed" is a status of the day itself: a rehearsal has none.
  - **Nowhere to go:** an oven, grill or microwave step with no place is listed above Ovens as an ordinary by-time row, with its stops and its "!" badge. It has no bar, having no lane to be in, and the lines of the axis stop for it. Where a placed step says where it is, on Plan, in Food's step rows and in cook mode, it says what it is short of: "No shelf fits yet" for a roast, "Nowhere to grill yet" for a grill step, "No microwave yet" for a microwave step.
  - **Tapping:** every bar is a button and opens its sheet: a step's sheet, or for a table job or a wash-up a sheet of its row alone. A bar is drawn at its own size, and its tap area is at least 44px tall and 44px wide: it grows evenly around a smaller bar, unseen, and never covers another bar, so the bar under the finger wins. The rest of an oven's lane, and its name, open **the oven's sheet**: the oven's name, then its shelf and heat rows in time order, each with its tick, its time, what to do ("Move the shelves to two shelves") and its detail ("Before Roast potatoes go in at 13:35").
  - **Read aloud**, a bar says everything the lane shows: "Roast potatoes: roast in hot fat, 13:35 to 14:30, Bottom oven, middle shelf", then its status. Shelf lines, tints and captions are hidden from screen readers.
  - **Widths:** the labels are a column 176px wide; below 700 px they go above their lanes, and the axis and the lanes take the whole width. A label above its lane is in front of the now line where the two would cross. Nothing overlaps in either window. The lanes are laid out for the track's width and the widths of the words on it, so they're laid out again when the page changes width, when the Key opens or closes, and when a typeface arrives.
- **Kit used**, at the bottom of the page: every piece of kit the plan uses, in order of first use, with what goes in it and when. A grill step's kit is there; a microwave step has none. Helen packs from this list when cooking elsewhere.
- **Rehearsal bar**, under the header on Plan only. Each plan has its own rehearsal time:
  - on real time: "Real time 19:04", whether it's this plan's day, the slider and **Rehearse**
  - **Rehearse** starts at the first step; with no steps, at the first timed job or serving time
  - rehearsing: "REHEARSAL 13:20", **−5 min**, the slider, **+ 5 min** and **Use real time**. The two 5-minute buttons are there only in a rehearsal, are 48px tall, and stop at the slider's ends
  - the slider runs from the plan's first time to its last, each to the 5 minutes, with those two times at its ends. Its thumb is 34px with an ink edge, and its 8px track is filled up to the thumb
  - moving the slider starts a rehearsal, except on the plan's own day: there it's off until **Rehearse** is pressed, so a brush of it can't hide the real plan
  - going back to real time clears the rehearsal's ticks, and asks first if there are any
  - on real time, ticks and lateness only apply on the plan's own date; on any other day the clock bar says "not this plan's day", and a line above the rows says when the ticks will work

### Cook mode: `#cook`

Its own layout, for the kitchen iPad on the day: read from a metre away, on a 13-inch iPad in landscape, by someone with full hands. Its own address, so it can be a home-screen icon. It draws the same plan as the Plan page, with the same rows, bars, badges, ticks and answer box.

- **Two columns** on a screen at least 1100 px wide and 560 px tall, always: a column that can't hold everything is never a reason for one. A Chrome tab on a 13-inch iPad, about 887 px tall, has two. So do Chrome on an 11-inch iPad in landscape, about 1180 × 750, and a laptop window of 1195 × 640. The column is measured as one of two, whichever way cook mode is opened: by its address or by **Start cooking**. The **now column** is 440 px, on the left, the height of the screen, and never grows. The **timeline** takes the rest and scrolls on its own.
- **A now column that can't hold everything scrolls,** up and down, after everything that gives way has ("What gives way when the column is full", below): at 800 px tall with something broken, late and not confirmed at once; at 750 with the broken box or Placido's bubble; at 640 with a late job; and on a 13-inch iPad with his question about a roast that will be early, when it has three answers.
  - **What stays put:** the top line (the face, **Exit cook mode**, the clock and a rehearsal's tag) and the row with the pages and **Key**. Everything else scrolls under them in its usual order: the status slot, Next, "Any time", the serving block.
  - **The serving block** is not pinned to the foot of a column that scrolls. It comes after what's before it, and is reached by scrolling.
  - **A cue that there is more:** the column's bottom edge fades while there is more below, and the edge under the pages row fades while there is more above. There is no arrow, no button and no scrollbar.
  - **Where it rests:** it opens at the top, and goes back to the top when a broken box, Placido's question or a late job appears that wasn't there before. Otherwise it stays where it was scrolled to, or at its end if it has got shorter than that: through a tick, a sheet opening and closing, the any-time panel and the half-minute redraw.
  - **Everything in it works while scrolled:** the stops, a card's tap, **Placido, please fix this!**. Focus moved by the keyboard brings what it lands on into view under the pages row, clear of the fades.
  - It scrolls by finger, wheel and trackpad, and scrolling it never moves the timeline or the page. The timeline's drag is as it is.
  - A column that fits is as it always was, with the serving block at its foot.
- **One column** on anything smaller, and only there. One column is the now column's contents, then the timeline, and the page scrolls. Below 700 px wide each row's bar is under its title and the axis isn't pinned.
- **In one column the way out stays in view.** The row with the pages and **Key** stays at the top of the screen while the page scrolls, on a band of the column's colour as wide as the screen, and the axis stays under it. It is the same row, not a second one: at the top of the page it is where it always was, under the clock. On a phone the row stays too, on one line. A row the page brings into view, by a link, the keyboard or the "To confirm" group, comes to rest below the row and the axis. Sheets open over it.
- **Nothing floats,** so nothing ever covers a row or a stop: the list scrolls under the stuck row, the axis and the last line, never behind anything else.
- **Not in cook mode:** the header, rehearsal bar and footer, Kit used and the view toggles. Its only links are **Exit cook mode**, which goes to Plan, and its pages, **Plan**, **Food** and **Kitchen**, all in the column. Esc closes a sheet, then the any-time panel, then goes to Plan. Leaving by the button or by a page keeps what was ticked, the rehearsal and its time. The plan's name can't be edited. A recipe's address is shown, not linked.
- **Keeps the screen awake** (Wake Lock API): asked for on entering, and again when the app comes back into view. If it's refused, one quiet line under the controls says "The screen may go dark."
- **Not the plan's day:** a banner in the column says "Not today. This plan is for 27 Dec." with **Rehearse it**. The stops are off. A plan with no date says "This plan has no date yet." with **Rehearse it** and, on its right, **This is happening today**: "This is happening today" gives the plan today's date, and cook mode starts for real.

**The now column,** from the top:

1. Placido's face on the left, then **Exit cook mode**, a secondary button that is a link to Plan, and the **clock** on the right. No wordmark. On the plan's own day the line holds all three at every width down to 390 px. In a rehearsal the REHEARSAL tag follows the button; where the line can't hold all four, in the column and on a phone under 500 px wide, the tag is on a line of its own under it. Nothing in the line is cut and nothing overlaps.
2. **The pages,** one joined toggle of four: **Cook**, which is chosen, and **Plan**, **Food** and **Kitchen**, each a link to that page. **Key** is beside it.
3. **The status slot,** in this order:
   - the broken box, or Placido's bubble while he's proposing a fix. The broken sentence is itself a button: it opens a sheet listing everything that's broken, whole;
   - Placido's question about a roast that will be ready early, in a bubble of its own under those (see "A roast that will be ready early");
   - late jobs. Exactly one, with no broken box and neither bubble showing, has the full **late card**: the title, one line of detail and its stops, with their words. For a step of a part that's needed for another part's step, the detail goes on to say what it will be late for, while it would be: "Should have started 15:00. This will be 20 mins late for the sticky marmalade ham." The minutes and the name are the ones the Next card gave before anyone answered ("If this hasn't started, it will be 20 mins late for the sticky marmalade ham."), so the two never disagree. Neither sentence is ever trimmed. A step that's going and overdue, a part needed for serving, and a step that would still be in time say only the first. Otherwise each is a one-line band with its stops as shapes, at most two, and from a third on the second band reads "and 2 more late";
   - the to-confirm band, one line: the "?" badge and "4 jobs to confirm". It has no button: that's at the head of the "To confirm" group in the list.
4. **In the oven:** headed as Next is, a card for each oven step that's going and takes 60 minutes or more: two at most, the one that finishes first on top. With none there is no block. A card sets the step's finish time (see "Setting a finish time").
5. **Next:** one full card, then a queue of up to four.
   - **The full card:** a time, a title, one line of reason and, across its foot, its stops with their words. The Next rules below still hold: a not-confirmed job with something at stake is the first card, pale yellow, with its line about what's at stake and its dotted stop chosen; a tap on any of its stops answers it. A card for a step coming out of the oven shows Going chosen.
   - **The queue:** smaller cards, each the time over the title, with its stops as shapes on the right and no reason. A title may wrap to two lines.
   - **Food jobs first.** A food job is a step to start or to take out, a reminder, or a job from the plan's own list. A kitchen job is anything the planner adds: an oven or its grill to turn on, off, up or down, its shelves to move, and washing up. Cards go to food jobs, in time order. While any food job is coming, a kitchen job has no card. With none coming, kitchen jobs take the cards. A kitchen job keeps its row in the timeline, and its lateness, either way.
   - **The oven and wash-up line,** under the queue: "2 oven and wash-up jobs, next at 13:39". It counts the kitchen jobs due up to the time of the last card that shows, and isn't there when that's none. A tap opens a sheet of those jobs as rows, each with its stops; the sheet stays open while they're ticked.
   - Courses being served aren't cards: the foot of the column says that.
6. **Any time:** one button, "Any time: 2 jobs". It counts every job with no time that isn't finished, and every step that could start now and has no card (as Plan's "could do": its window is open, it's neither started nor late, and a hands-on one counts only while a cook is free). With nothing to count there's no button. It opens **the any-time panel** over everything under the pages: the status slot, Next and the button. The face, the clock, the pages and Key stay, and the timeline is never covered. The panel has "CAN BE DONE ANY TIME" and **Close**, one sentence, then each job as a card: its title, which opens its sheet, one line of detail ("10 mins · any time", or "30 mins · can start any time from 10:00 · needed by 14:12") and its stops with their words. The serving block is at its foot, and a long list scrolls inside it. It stays open until Close, Esc or a page is chosen. A tap on a stop works as anywhere: the card holds for the 8 seconds, and its "when" line and Undo are in the timeline's last line.
7. **The next course to be served,** at the foot: "Main on the table 14:30".

**What gives way when the column is full.** The status slot never does, and nor do the full card and the "Any time" button. The queue's cards go first, from the last, down to one; then the oven and wash-up line; then the "In the oven" cards, the second before the first; then the queue's last card. At 13:20 on the example's calm day, with the turkey and the potatoes both in, a 13-inch iPad shows both cards, the full card and one card of the queue. If that isn't enough, words are cut to one line with "…", in this order and only as far as needed: the full card's reason, then its title, then late bands' titles. The broken sentence, the line about what's at stake and a time of day are never cut. Words are cut only where that makes everything fit: if it isn't enough either, none is cut, and the column scrolls. On a 13-inch iPad every mix of the broken box, his fix, late jobs and the to-confirm band fits (TESTS.md); Placido's question with three answers doesn't, and there the column scrolls.

**The timeline:**

- **Header:** the plan's name over the titles, then the axis with its "now" and "serve" flags.
- **The window opens at now:** 20 minutes back and 2 hours ahead. A bar cut by its edge fades out there.
- **It can be dragged sideways,** with a finger, with the mouse held down, or by scrolling sideways with a trackpad or a wheel (Shift and the wheel too), starting anywhere on the axis or on a row's track. Everything moves together: the axis's times, the flags, the now and serve lines, every bar and reminder mark, and the fix's before-and-after bars. Its width doesn't change.
  - **How far:** no earlier than 20 minutes before the day's first row, and no later than 20 minutes after its last row ends or its last course is served. Folded rows count.
  - **The list doesn't change:** the same rows in the same order, wherever the window is. A drag that is mostly up and down scrolls the list, and moves no window.
  - **A drag is not a tap.** After a sideways drag no sheet opens and nothing is ticked, wherever it started and wherever it ends. A press that moves less than 6 px is still a tap.
  - **While now is out of view,** a "now" flag sits at that edge of the axis, the left edge when now is to the left and the right when it's to the right, with an arrowhead pointing that way. It is a button, "Return to now", and a tap brings the window back. Where a serving flag is in its way it sits under it, and the axis has no time there.
  - **The "now" flag in view gives way to a serving flag in the same way:** for the minutes after a course is served, when its flag has no room on either side of the serving flag, it sits a row down, among the axis's times, and the axis has no time under it.
  - **No flag covers another flag, a time or an end of the axis,** at any width and wherever the window is. A flag stands right of its line, or left of it. The "now" button goes a row down under a serving flag that reaches it from either side of that flag's line. Two serving flags with no room side by side, as at 1100 wide where the axis is 196 px: the later one goes a row down, among the times, and the times it would cover are left out. On an axis too short for a flag on either side of its line, the flag is pinned to an end of the axis with its line coming out of it. A proposed serving time is a row down, beside the old one, or in the top row where it has no room there: two proposed times too close for one row have one in each.
  - **Where there's still no room, a flag is left out and its line stays:** an old serving time first, then "now", then a serving time, and a proposed time last. The order is strict, however many flags it takes: every old time and "now" go before one serving time does, and every other flag before a proposed time. Of two of a kind the later goes. The "now" button, which is there whenever now is out of view, has no line to stand in for it, so it is never left out: where it has no room in either row, an old time is left out for it, and then the later serving flag. In the example no serving flag is ever left out, and "now" is only on an axis under 260 px with the window dragged. With Placido's fix showing there is less room, and on an axis that narrow an old time is often left out; a proposed time never is.
  - **Two times on the axis never touch.** The axis has a time each half-hour where that leaves the width of one character between two of them. On a shorter axis every other one is left out, which keeps the full hours: that is an axis under 236 px, which two columns have from 1100 wide, where half an hour is as wide as a time, to 1139. Of the times that are left, the flags' rules leave out those they always did.
  - **A reminder's mark is never cut by the window's edge:** one due in the window's first or last minutes is drawn whole, just inside the edge, from the first draw on arriving in cook mode. One whose time is outside the window has no mark, so that no part of one shows at an edge.
  - **The now line and the serve lines run the whole height of the list.** In two columns, where the list scrolls in its own box, they cross that box from top to bottom wherever it is scrolled, and reach the bottom of its space when the list is shorter than that.
  - **On a phone,** where each row's time and name are over its bar, the now line passes behind the times, the names and the folded row, and crosses no words.
  - **It comes back by itself** 60 seconds after it was last moved, and it opens at now whenever cook mode is opened and after a reload. Coming back is a jump, with no animation.
  - **Until then it stays where it was put:** through a tick, a sheet opening and closing, and the half-minute redraw. Where it is, is never saved.
  - **By keyboard:** the axis takes the focus, where it is named "Timeline. Use the left and right arrow keys to move it.", and Left and Right move the window half an hour. Tab from the axis reaches the flag.
  - Nothing is dragged under an open sheet. The same in a rehearsal, in one column and two, and on a phone. Plan's window is not dragged.
- **The fold,** first in the list: "✓ 8 finished", then **Show**. Rows that are finished and confirmed fold into it, wherever they sit, and nothing else does. Show opens them in place, in time order, and becomes Hide.
- **To confirm,** under the fold and above everything else, on the real day: every job that's not confirmed, together.
  - Its header, 60 px tall and yellow, has the "?" badge and "4 jobs to confirm since 13:22": how many, and the earliest of their times. At its right, **Yes, all 4 went to plan** confirms them all, with the same Undo.
  - Its rows are ordinary rows in time order, with dotted stops, a paler yellow tint and no "?" badge. A reminder that's not confirmed is here like any other row, with two stops and its dot at its time.
  - A tap on a dotted stop confirms that one job, and a tap on another stop answers it. Either way it leaves the group when its 8 seconds are up.
  - Nothing not confirmed is ever folded, hidden or dropped, however long ago it was due. The group has no height limit and scrolls with the list.
  - A rehearsal has no group.
- **Rows:** the three stops, the time, the title and one line of detail. Every step, reminder, oven on and off, wash and timed job has one; a course being served has none. A tap on a stop sets it; a tap anywhere else in the row opens the row's sheet, over the timeline, with the column still in view. Under 700 px wide the stops are on a line of their own under the title. In cook mode a step's sheet has its stops, with their words, under its title, and then the step's details; a tap on one closes the sheet. It has no **Keep it here** and no earlier and later buttons: nothing in it changes the plan.
- **Every reminder has a row of its own,** at its time: two stops, its time, its title, where its step is, and on its track its mark at its time. It is still a dot on its step's bar. A tap on the row opens its step's sheet. Not confirmed, it is in the "To confirm" group; finished and confirmed, it folds with the other finished rows, and so do the reminders of a step that is over. Said "Not started", it stays as a row still to do. Its card in the now column, when it has one, is the same job: a tick on either shows on both. A fix that's only proposed moves no reminder's row: it keeps its place and shows its new time, with no "Was" of its own, which its step's row says.
- **Titles say the food first,** then what to do, reminders included: "Turkey: baste", "Double oven: turn up to 200°C".
- **A row's time is when the plan expects it,** not when it was ticked, and the list is in that order. The line under the title says what really happened: "Started 10:30 · finishes at 11:10", or for an oven step "Started 10:30 · ready at 13:30". A time someone gave is a link, which shows the "when" line again (see "Saying when"). An oven step's ready time is a link too, to its finish time (see "Setting a finish time"). A grill or microwave step still says "out at".
  - A tick never moves its own row.
  - A step started late does move the later steps of the same food, to when they can now happen: with the turkey in 25 minutes late, its rest shows 13:50, after the 13:45 jobs.
  - Rows at the same time are in alphabetical order, so that a tick can't swap them.
- **Nothing moves while a tick can be undone** (8 seconds): not the ticked row, not the rows its tick moves, and no row changes height. A row the plan no longer needs, such as heating an oven that's now already on, stays until then with its stops off. A second tick starts the 8 seconds again for all of them. The "To confirm" group holds in the same way, and its header keeps its place. Then the rows slide to their places, or into the fold, in about 200 ms; with reduced motion set they move without the slide.
- **The Next cards hold too,** and the "In the oven" cards with them. For the same 8 seconds, whichever tick started them, no card comes or goes. A tap on a finish time's "− 5 mins" or "+ 5 mins" holds everything as a tick does. An "In the oven" card whose step is finished meanwhile leaves a gap its height. A card whose job has been ticked stays where it is, the same height, its stops at its foot showing where it now is. Then it leaves and the cards below move up with the same slide.
- **The status slot holds too. The rule is the same everywhere: anything ticked holds, so nothing moves under a finger.** For those 8 seconds a late card or late band stays where it is, the same shape and height, showing its new stop; two bands stay two bands, and the one still late takes the full card only afterwards. "and 2 more late" keeps counting the late jobs it stands for. A block with nothing left to say, such as the to-confirm band once everything is confirmed, leaves a gap its own height, so what's under it stays put. Then what has gone leaves and the rest slides to its place.
  - What's new doesn't wait: the broken box comes in at the top at once, a job that turns late gets a band under the late ones, and the to-confirm band comes in at the foot of the slot.
  - If the held slot and one card no longer fit the column, the slot is let go at once where that makes them fit. Where it doesn't, the column scrolls and the slot holds.
- **The last line,** pinned under the list: "14 to go before the main goes out". It counts every row that isn't finished and is due before that course, reminders included. The Undo line takes its place while there's something to undo, so it covers nothing; so do the "when" line and the finish-time line.
- **The Key** opens as a sheet over the timeline. Its title, the Light / Auto / Dark switch and Close are in one row at the top, which stays in view; on a phone the switch has the line under Close. The version is its last line. On a 13-inch iPad it shows whole; on a shorter screen it scrolls inside itself, and the sheet never runs off the screen.
- **After 60 seconds without a touch** the list goes back to its top.

**Placido's fix is previewed before it's applied.** "Placido, please fix this!" puts his bubble where the broken box was: the headline ("Serve the main at 14:50, not 14:30."), what else moves ("Pudding moves to 16:50. 17 steps move 20 minutes later. 2 table jobs move too."), then **Not now** and, on its right, **Make it so**, as on Plan: each as wide as its words need, the two filling the row, on one line at every width. The number is of steps and oven moments, and is always given; table jobs have their own sentence. While the bubble shows, the timeline shows the plan as it would be:

- a bar that would move is drawn at its new time, with a ghost at its old one;
- its row shows the new time and "Was 13:45";
- a row that's under way says "stays where it is";
- the old serving flag fades and reads "was 14:30"; the new one reads "serve 14:50";
- rows keep their places, so the times may be out of order until **Make it so**.

**Make it so** applies it, and the rows slide to their places. The rows it moved keep "Was 13:45" for as long as its Undo shows. **Not now** brings the broken box back.

### Food (the editor): `#dishes` in the prototype, `#food` here (redirect `#menu` and `#dishes`)

Top to bottom: Placido's verdict, the plan's panel, the menu, and the table and drinks jobs.

**Placido's verdict** is his bubble, with his face, in the first person. Only one bubble shows at a time: while he is proposing a fix, that is the bubble.

- "I chose an oven, shelf and kit for 6 steps, and nothing clashes." or "… but 2 things clash." He counts oven and grill steps where he chose the oven, the kit, or both; a microwave step has no shelf or kit to choose.
- Then the pinned steps by name, each a quiet link that opens that step: "One is pinned: Cauliflower cheese (bake) in the WX 30 deep." Up to three are named, then "and 2 more". A step is pinned when its oven or its kit is kept to one; a step in the same dish as the one before isn't.
- **Unpin it and let me choose**, or "Unpin all 3 and let me choose".
- Under the bubble: the **broken box**, like Plan's, when something is broken, then the list of clashes ("!") and "Check this" items ("?"). Nothing is listed when there's nothing to say.
- If nothing fits, the fix box offers a **suggestion** with a **Make it so** button, as on Plan.

**The plan's panel:**

- One row: **Currently showing plan** (the plan picker, only with two or more plans), **Plan name**, **Date**, **Cooks to count on** (default 1), **Kitchen**.
- The next row: the courses, each a name and **Served at**, with a bare "✕" to remove it, then **+ Add a new course**. Clearing a serving time keeps the old one, because a course is always served at some time. **Table jobs move with their course,** by the same amount (see "On the day").
- **+ New plan**, **Copy this plan**, **+ Add plans from a file** (a link to Save), **✕ Remove this plan** (only with two or more).

**On the menu**, with **+ Add a food** beside it and **Open all food / Close all food** at the right. With at least one food there is a second **+ Add a food** under the last one, which does the same. Either adds one food at the end of the menu, open, with its name ready to type.

- **Folded:** the food's name, course, start → served, number of parts, and a "!" or "?" if it has issues. The whole row opens it.
- **Open:** a header that stays at the top while its card scrolls: the triangle that folds it, the name, edited in place, the course and times, and ↑ ↓ to move the food up and down the menu. Under it one row of details: course, serve in, recipe link, notes. Then the food's issues, and its parts.

**Parts are tabs,** joined to the panel under them. One thing is open at a time across the whole page: a step, or a part's "About".

- Each tab has the part's number, its name, its start and ready times, and a small mark for each step. A "!" or "?" comes before the name when the part is broken or has a "Check this". The chosen tab's name is edited in place: press the tab again, or F2.
- Finishing steps are the last tab: **LAST**, then "Finish and serve". It has no name to change and never moves.
- **+ Add a part** follows the tabs. With no finishing steps, **+ Add a finishing step** follows it.
- A food with one part and no finishing steps has no tabs, only the panel, with **+ Add a part** and **+ Add a finishing step** under it. **+ Add a part** does there what it does after the tabs: it adds a second part, and opens that part's About with its name ready to type. The first part keeps its name and its steps.
- **Keys:** the tabs are one stop in the Tab order. Left and Right, Home and End move between them and choose as they go. In a name typed in place, Enter keeps it and Escape drops it.
- **Entering a field** on any page: a one-line text or number field selects what's in it when it's tapped, clicked or reached by Tab, so typing replaces it. A second tap puts the cursor down. A note of several lines keeps its cursor, and a time or a date keeps the browser's own parts.
- **Enter moves on** along a row of fields: a piece of kit, a hob zone, a shelf, a step, a reminder, a job or a course. It goes to the row's next typed field, passing over lists and tick boxes (Tab still stops at them), and from the last one it presses that table's "+ Add" and puts the cursor in the new row's first field, selected. A step's row is its editor, without its reminders. Held down, Enter moves once. In a note Enter is a new line, and in a list it is the browser's.
- **Just opened,** the panel is full-width rows: "About the chestnuts" first (ready early, how long it sits, how tall, where it is), then each step with its start time, its mark, its name and how long it takes, and where it goes; then **+ Add a step**, "ready 14:25" and **✕ Remove this part**, in that order from the left. The details have a dot between them, and a row that wraps keeps each dot with the words before it: no line starts with one.
- **✕ Remove this part** at the foot of the steps removes the part whose tab is chosen. On the last tab it is **✕ Remove finishing steps**, which removes them all at once. A food's only part has neither: it goes when the food does, with "✕ Remove Turkey from the menu" under the panel. While a part's About is open the removal is in its editor, and the foot has none. At every width the part's removal is on the left: it follows "ready 14:25" on the row where there is room, and where there is none, as on a phone, it starts a line of its own inside the panel. Beside an open step, where the rows are a column, it is under "+ Add a step" in that column. The removal of a food with tabs is at the right, under the panel, and under 600 px each of its lines ends there, also when a long name wraps it onto two. Afterwards the tab before the one that went is chosen and has the focus (the first tab, when the first went); with no tabs left, the food's own fold button has it. Removing the last finishing step from its own editor takes the finishing steps and their tab with it, and ends the same way.
- **With a step or About open,** the rows become a 300 px column and the editor is beside them, joined to its row. **Done** goes back to full-width rows and gives the focus back to the row. Below 900 px wide the editor opens under its own row, and the tabs scroll sideways inside their strip, never the page.

**A step's editor** is headed "Step 1 of the chestnuts: Roast", or "Step 1 of finishing: Carve", with the step's mark, and ↑ ↓ to move the step within its part. Its fields are in groups, and a group with nothing in it is left out:

- **WHAT**, for every kind: **Kind of step** (by hand, in the oven, under the grill, in the microwave, on the hob, resting or waiting), **Name**, **Takes (mins)**, **Can start early from** (a time of day, optional). By hand and resting steps have only this group.
- **OVEN**, in the oven: **Which oven** (Placido decides, or one of them), **°C, fan**, **Wants crisping**. Under the grill: which oven, from those that grill. In the microwave: which oven, from those that microwave, each with its power ("Single oven (800 W)").
  - **Which oven** lists the ovens that can do that kind of step, and the one the step is pinned to if it can't, so that the pin can be seen and changed.
- **HOB**, on the hob: **Which zone**: "Placido decides", then every zone of the kitchen by its name and note, bridged zones included. A new hob step starts on "Placido decides".
- **KIT**, for oven, grill and hob steps: **Cooks in**, one choice.
  - Oven and grill: "Same dish as step 3: WX 30 deep" when there's a dish before it in its part to stay in, then "Placido decides", then each piece of kit. **What kind** (roasting tin, tin or tray, baking tray, ovenproof dish, casserole, plates, anything ovenproof) and **At least** (small, medium, large) show only under "Placido decides".
  - Hob: "Nothing", then "Placido decides", then every pan, frying pan and casserole. **At least** (small, medium, large) shows only under "Placido decides", which starts on small; there is no "What kind", because he chooses only pans. A new hob step starts on "Nothing", unless the step before it in its part, or in its food's finishing steps, is a hob step: then it starts with that step's pan, or "Placido decides" with the same "At least".
  - A microwave step has no kit.
- **Reminders,** under the groups: [Baste] after / every … mins, each with a bare "✕". A by-hand step has none.
- **Cooks in:** a line with the "✓" badge and where Placido put it ("Double oven, lower shelf, large roasting tin"), or the "!" badge and why nowhere fits.
- **Cooks on:** the same line for a hob step: "Top left, medium saucepan", or "Top left" for a step in nothing, or the "!" badge and the issue when there is no zone or no pan for it. The line, the step's row, the Plan and the Cook page say the zone and the pan in the same words whoever chose them: nothing marks which.
- Its foot: **✕ Remove this step** at the left end, then **Undo changes**, **+ Add a reminder** and, at the right end, **Done** (the editor's one primary button). Where the foot wraps on a narrow screen, **Done** is still last and on the right. That is their order in the page too, so Tab follows it.
- On a phone: under 600 px wide the foot's buttons are closer together, so that at 390 px an oven or hob step's foot is two lines: the removal and **Undo changes**, then **+ Add a reminder** and **Done**.

**About the part:** **Name**, **Where is it?**, **Needed for**, **Finish this many mins before serving**, **Can sit for (mins)**, **Made ahead as**, **How tall is it? (cm)**, with ← → to move the part along the tabs, and a foot like a step's: **✕ Remove this part** at the left end, **Undo changes** and **Done** at the right. A food of one part has no name for it, no "Needed for", no arrows and no removal. Finishing steps have only when they're ready and how long they sit. Where there is a **Name**, the title "About the chestnuts" can be pressed: a tap on it, or Enter or Space with the focus on it, puts the cursor in **Name** with the name selected, as pressing the chosen tab does while About is open. It is a button inside the editor's heading, and the name in it is underlined as a name typed in place is. With no **Name** (a food's only part, and the finishing steps) the title is plain words.

**Needed for** is a list on a row of its own, in a food with more than one part. It says what the part is needed for:

- **Serving** comes first and is what every part starts as. It says "Serving" whether or not the food has finishing steps.
- Then each other part in the food's order, each of its steps in order, and under each step each of its reminders: "Ham: roast", "Ham: roast (glaze)". A part is named as its tab names it. A step is named as titles name it, without its first capital, and one with no name takes its kind's word. A reminder with no name is "Check".
- A choice that would lead back to the part is left out: with the glaze needed for the ham, the ham's list offers nothing of the glaze's.
- With anything but "Serving" chosen, the field after it reads **Finish this many mins before it's needed**, and the About row starts with what the part is needed for: "Needed for ham: roast (glaze) · holds 10". "Straight to the finish" is said only of a part needed for serving.
- The part's tab, and the food's own times, follow: a glaze needed at 15:15 and warmed for 15 minutes reads "15:00 → 15:15".
- "Undo changes" puts it back with the part's other details. Removing the step, the reminder or the part it names puts the part back on "Serving", and the question says so first (see Removing things).
- "Undo changes" in a step's editor also puts back what every part needed for that step, or for one of its reminders, said when the editor was opened, where it counts again. So removing a reminder that the glaze is needed for, then undoing, leaves the glaze needed for it as before.
- When a step that "can start early" is planned sooner to fit the cooks, a part needed for it, or for one of its reminders, is planned sooner with it, and so is any part needed for that part. Steps that have begun stay where they are, and a part goes only as far as its step went: where the step began later than it is now planned, or can't begin until then because the step before it began late, the part is planned as much later, and never later than it would be with cooks enough. Time passing moves no part by itself. Where that puts the part's own by-hand step at the same time as another, "Check this" says so, and says nothing about the time it was planned for before.
- Nothing joins the two parts on Plan or in cook mode. A part that won't be ready for its moment on the day is a "Check this" wherever one shows, and Next's line for its unconfirmed step counts to the moment (PLANNER.md, section 6b).

**Undo changes** puts the open step, reminders included, or the open part's details, back as they were when it was opened. It's off until something has changed, and it doesn't undo a move.

**Moving things:** the arrows are off when there's nowhere to go, and the focus stays on the one pressed. A step stays in its part, and finishing steps stay last. Ids, ticks and where Placido last put a step go with what moved. A ticked step moved after an unticked one keeps its tick: the plan then takes the step now before it as done, not confirmed, as it does any step before a ticked one.

**"Same dish as step 3":** an oven or grill step can stay in the dish the step before it in its part is in (the nearest earlier step with a dish that can go in an oven; steps by hand, resting or in the microwave between them don't break the run). Placido then makes one choice for the run. A new oven or grill step with a dish before it starts this way, and so does a step whose kind changes to one of those. If a move or a removal leaves it with no dish before it, it goes back to "Placido decides". It doesn't count as pinned.

**Every add button says what it adds,** and they all look the same (DESIGN.md, "Controls"): "+ Add a food", "+ Add a part", "+ Add a step", "+ Add a finishing step", "+ Add a reminder". Every removal is a quiet "✕ Remove …", or a bare "✕" in a row whose words say what it is.

**Table and drinks jobs** are a table, with **+ Add a job** beside the heading: **Job**, **For**, **Finished by** (a time; blank means any time), **Takes (mins)**, **Note**, and a bare "✕". **For** is the course the job is for and moves with; its first choice, "Whichever is next", leaves that to the job's time. On a phone each job is a small form of its own.

### Kitchen: `#kitchen`

- Title **Kitchen**.
- **Kitchens are tabs** joined to one panel. Each tab has the kitchen's name and one line: "Christmas dinner cooks here", "Christmas dinner and Boxing Day cook here", "3 plans cook here" or "No plans cook here yet". **+ Add a kitchen** follows the tabs.
- **The panel's head:** the kitchen's name, typed in place; **Copy this kitchen**; **✕ Remove this kitchen** when there is more than one.
- **Ovens**, each a card that folds, then **+ Add an oven**. More than one can be open. A new oven starts open, and so does a kitchen's only oven. What is open, and which setup an oven shows, belong to the page: they aren't saved.
  - **Folded:** the whole card is one button: the oven's name, one line ("Fan, grill, microwave 800 W · 48 × 40cm inside · 250°C at most"), and a small picture of each shelf setup with its name.
  - **Open:** the name, typed in place, and **✕ Remove Bottom oven**. Then one row: **Roasts** (Fan, Conventional, Doesn't roast), **Grills**, **Microwaves**, **Microwave power (W)** for one that microwaves (blank, hinted "not known", when it isn't), **Inside width (cm)**, **Inside depth (cm)** (faint hints "wall to wall", "door to back wall"), and **Hottest it goes (°C)** and **Heats up from cold in (mins)** for one that roasts.
  - **Heats up from cold in** is 10 unless it's changed, and blank means 10, shown faintly. The oven's "turn on" row comes that long before its first food. A hot oven is turned up 5 minutes before the next food and turned down as it goes in.
  - **Hottest it goes**, blank for none, is the number on the oven's own dial. Placido never puts a hotter step there (for a conventional oven he compares it with the fan temperature plus 20). "Nowhere fits" says when temperature is the reason, and a step pinned to an oven that doesn't go hot enough is a clash that says so.
  - An oven that neither roasts nor grills has no shelves: "Microwave only: Placido never roasts in it.", or, for one that does nothing yet, "Say what this oven does: roast, grill or microwave."
- **Shelf setups**, in an open oven: "the ways its racks can go. Placido picks one, and may change it mid-cook."
  - **The picture.** Each setup is drawn as the inside of the oven, to scale (`insideOf()` in `js/model/ovens.js`). A shelf's depth is the headrooms from the top down to it, its own included. A place that is in two or more setups (matched as the planner matches them: by name, whatever the capitals) is drawn at one depth in every setup that has it, the deepest it comes to in any: food there stays in while the shelves move between those setups, so it mustn't seem to move. One that is in every setup stays put, and is drawn as a heavier line. The inside is as tall as its deepest shelf.
  - **The pictures are the tabs:** a setup's name over its picture, the chosen one joined to the panel below, then **+ Add a shelf setup**. Where the tabs and the button don't fit on one line, the button goes under the setup's panel, at its left, so it is never scrolled out of sight; the tabs still scroll sideways by themselves when they alone don't fit. An oven with one setup shows its one picture with no name.
  - **The panel**, with more than one setup: **Name of this setup**, **How to set it** ("Upper rack on the middle runner") and **✕ Remove this setup**, which asks first. Then a table of its shelves, top first: **Order** (↑ ↓), **Shelf**, **Headroom (cm)**, **Crisps well**, **When moving**, **What fits**, and a bare "✕".
  - **When moving**, only with more than one setup: **Stays put** (the place is in every setup), "Same place in Two shelves" (in some), or "↕ Moves".
  - **What fits** is one sentence about every piece of kit but pans, the shorter list winning: "Everything is fine.", "Only QZ 90 medium, QZ 90 shallow (1) and (2).", "Everything but WX 50 cast iron, which is too big for this oven.", "Everything but WX 70 oval casserole and 2 more, which are too tall.", or "Nothing fits here." with the "?" badge. Up to three pieces are named for each reason. A piece fits when it goes in the oven alone on its width and depth and is no taller than the shelf's headroom (`fitsOn()`).
  - **↑ ↓** move a shelf one place within its setup; each keeps its own headroom. One with nowhere to go is disabled, and the focus stays on the button.
  - **+ Add a shelf** puts the new shelf first, at the top, with half the headroom of the shelf that was first, which keeps the other half, so the shelves below stay where they were. In an empty setup it gets the whole inside. It is named "Shelf", or the first of "Shelf 2", "Shelf 3" and so on that no shelf in any setup of its oven has, whatever the capitals and the spaces at a name's ends: a shelf of the same name in another setup would be taken for the same shelf.
  - Under the table, when a shelf stays put: "Base shelf is in every setup, so food on it stays in while the others move." In an oven that grills: "The top shelf is the one under the grill."
  - **Adding a setup** opens a new tab, "New shelf setup", brought into view at the end of the strip, with a question in its panel: "Which shelves stay where they currently are?", then "Food on a shelf that stays can keep cooking while the others move." One tick for each shelf name in the oven, those in every setup first and ticked; **Name of shelf setup** and **How to set it**; then **Not now** and, on its right, **Make this setup**. Under 600 px wide the two are at the right of the panel: on one line where they fit, and where they don't, as at 390 px, **Make this setup** is under **Not now**. The new setup starts with the ticked shelves only, each with the headroom that keeps it at its depth; with none ticked, one shelf as tall as the inside, named as a new shelf is so that it is no shelf the oven already has. A ticked shelf keeps its name. With no name it is "Setup 3"; the first time, the setup already there becomes "Setup 1". Nothing is made until **Make this setup**.
- **Hob:** a table of **Zone**, **Note**, **Also takes up** and a bare "✕", then **+ Add a cooking zone**. "Also takes up" names the zones a bridged zone covers, and is read only. "Zone" is the only word for a place on the hob; a new one is named "New cooking zone".
- **Kit:** "One list, shared by every kitchen. Outside sizes in cm, handles in." One table, grouped by type in the order of `KIT_KINDS`, each group under its name; a type with no kit has no group. A piece moves group when its type changes, and the focus goes with it.
  - Columns: **Name**, **Type**, **Size**, **Width**, **Depth**, **Height**, **Fits, in this kitchen**, and a bare "✕". A pan or a frying pan has a name, type and size only.
  - **Type** is roasting tin, baking tray, ovenproof dish, casserole, plate, pan or frying pan. Frying pans have their own group, after Pans. A frying pan is only ever chosen by hand, on a hob step.
  - A piece that only some plans use, because it was loaded with them, says so under its name: "Only Boxing Day uses this."
  - **Fits, in this kitchen:** "Every oven", or the ovens by name ("Top oven and Bottom oven"), or "No oven here: too big" or "No oven here: too tall" with the "?" badge. An oven counts when the piece fits on at least one shelf of one of its setups (`ovensFor()`); one that only microwaves has no shelves and isn't counted.
  - **+ Add a tin or dish** and **+ Add a pan**, which adds a pan; its Type makes it a frying pan.
- **The same tin twice.** Two pieces look like one when they are the same kind and their names match but for capitals, outer spaces and a "(loaded …)" ending. One band above the table asks about the first such pair: "WX 30 deep is here twice, 34 × 25 × 7cm and 34 × 25 × 6cm. Is that one tin?", with **Make them one** and **They're two**.
  - **Make them one:** if they measure differently the band asks "Which measurements are right?", with a button for each, and "Not now". Then one entry stays, with those measurements, for every plan; every step that used either uses it, pins and where Placido last put things included. Plans that used the other may now place things differently.
  - **They're two:** the second gets a name of its own, "WX 30 deep (2)".
- No words on the page say "you" or "your".
- Sizes start as placeholders. Helen will measure.

### Saving

- **Autosave** to localStorage on every change, and only on a change.
- **Two tabs** of the app share the one saved document. Each takes in what the other has saved before it adds a change of its own, and redraws when the other saves. Which plan is showing, and which foods are open, are each tab's own.
- **Nothing saved is lost in silence.** Each of these shows a notice on every page, cook mode included, for as long as it's true:
  - **Saved plans that can't be read**, or are damaged: a new plan shows in their place. The originals stay where they are until that plan is changed, and are then kept separately. The notice says "What was saved here can't be read, so this is a fresh start. The unreadable copy is safe, and Save has it.", where "Save" is a link to that page. Save doesn't repeat it: it has Placido's bubble (below).
  - **The browser can't save** (full, or a private window): **Download a copy**.
  - **A newer version has saved in another tab:** this tab stops saving, and says to reload.

### Save

A page of its own, at `#backup`: the header's "Save" tab opens it, and so do the first visit's "Load a saved plan", Food's "+ Add plans from a file" and the notice about plans that can't be read. Its heading is "Save". Under it are three blocks, side by side from 900 px wide and one under another below that, each a panel with its heading in the display face. A 48 px page.

**Keep a copy**

- "Everything goes in one file: 2 plans, 2 kitchens and all the kit.", with the real counts, and "1 plan" or "1 kitchen" for one.
- "Last copy 16:40 on Friday 18 December." (the time in mono), or "No copy yet."
- Then what has changed since, as one sentence after the date:
  - one plan: "Christmas dinner has changed since."
  - two or three: "Christmas dinner and Boxing Day have changed since."
  - more: "4 plans have changed since."
  - only a kitchen or the kit: "The kitchen and kit have changed since."
  - plans and a kitchen or kit: the plans' sentence alone
  - nothing: "Nothing has changed since."
- **How it knows.** At each download the browser keeps a fingerprint of each plan and one of the kitchens and kit together, under a storage key of its own beside the plans (DATA_MODEL.md), never in the file. Ticks, a rehearsal's ticks and a rehearsal's time are not changes, and nor are the undo a tick leaves, where Placido last put things, which page or plan is showing, or which plans a piece of kit came with. A plan added since counts as changed. A plan removed doesn't.
- Where there is a date but no fingerprints of that copy (a file from another browser, or a browser from before this page), the date line shows alone.
- **Download a copy** is the page's one primary button. It downloads a dated `.json` file of everything: kitchens, kit, plans and settings. While plans that can't be read are still in place, they are what it downloads.

**Bring a copy back**

- "These plans join the ones that are already here, with any kitchen and kit they need. Nothing that is already here changes."
- **Choose a file** is a secondary button, with a real file field behind it so that an iPad opens its chooser straight from the tap. Once a file is chosen its plans are brought in at once: there is no second button.
- **Paste JSON instead** is a link. It opens a text box under the buttons, with the focus in it and a secondary button **Bring it in**; pressed again, it closes the box, which keeps what was typed.
- What happened is said in the block, in a status region: the plans added, each with **Switch to this plan** (which opens Plan with it), then what was already here, and the kitchens and kit added. A file that can't be read is refused there, with the broken badge, and nothing here changes.
- Under that, one quiet line: "No file to hand? Add the built-in Christmas example." **Add the built-in Christmas example** is a link in the sentence: it adds the prototype's sample data, kept as a fixture, the same way a file is added.
- The open plan stays open. Nothing already here is ever changed by a load, and each loaded plan comes out as it did where it came from: the same times, and the same oven, shelf and tin for every step.
  - **A plan that's already here, the same,** isn't added again. Where Placido last put things, and ticks, real or rehearsed, don't count as differences: the ticks here are kept. A plan that used tins of another size does differ.
  - **A plan that's here but differs** is added beside the one here with when it was loaded: "Christmas 2026 (loaded 16 Dec 18:40)".
  - **A kitchen** with the same ovens, shelves and hob, with the same sizes, is the same kitchen. One that differs is added beside the one here, "(loaded)", and the loaded plan cooks in it.
  - **Kit** with the same name, kind and sizes is the same piece. One that differs, or that isn't here at all, is added as its own piece, "(loaded)" if the name is taken.
  - **Loaded kit is kept apart.** A piece that came with a plan is used only by that plan, and that plan uses none of the kit already here that it didn't have. Otherwise a tin added by a load could change where Placido puts things in every other plan. A copy of the plan shares its kit, and deleting the last plan that uses a piece takes the piece too, and the box that asks first names it. Kit added on the Kitchen page is for every plan.
  - **The kit that comes is all the plan could have used,** not only what it does use, so Placido has the same choices on the day.
  - **A starter plan nobody has touched gives way** to the file, and then so does an untouched starter kitchen, and each untouched piece of starter kit. The plan the file had open is then the one that opens.
- It must accept **prototype exports** (`v:4`, see DATA_MODEL.md), because Helen's real Christmas plans may start life in the prototype.

**Start again**

- "Both of these take away every plan, kitchen and piece of kit here. They ask first."
- **Swap everything for a file** is a link, with a real file field behind it. It opens the chooser, then asks "Swap everything here for this file?", naming the file's plans, with **Keep what's here** and **Swap**. Afterwards Plan opens. A file that can't be read is refused in Bring a copy back, and nothing is asked.
- **Empty the lot** is a link. It asks "Empty the lot?", with **Keep what's here** and **Empty it**. Afterwards the app is as on a first visit: the starter plan and kitchen, the first visit showing, and nothing kept of the last copy.

**Under the blocks,** a quiet panel: "**Laptop to iPad:** download a copy here, open the app from the iPad's Home Screen, and bring the copy back there."

**When what was saved can't be read,** Placido's bubble sits above the blocks, told by its "!" badge and its words, not by a colour: "I can't read what was saved here." and "It's still here and I haven't touched it. Keep the unreadable copy before anything else." Its secondary button **Download the unreadable copy** downloads the original, and **✕ Remove the unreadable copy** asks first.

### Offline and on weak wifi

Once it has loaded, the app opens with no network. Online, it looks for a newer version first, but waits at most 3 seconds: then the whole of that opening comes from the copy kept on the device, and the next opening tries again.

**Which version this is** shows in the footer, and as the last line of the Key in cook mode, which has no footer: the short commit it was published from, and that commit's date. Publishing writes it (`js/version.js`). A copy that wasn't published says so.

### Removing things

Every removal opens a box that names exactly what's going, adds any knock-on effect, and offers **Keep it**, first and pink, or **Remove**. Focus starts on **Keep it**. The word is always "remove". Examples:

- "Remove step 2 ("Roast") from Turkey?"
- "Remove the “Glaze” reminder on Ham? The glaze will be needed for serving instead." A step, a reminder or a part that another part is needed for says so, naming each part: "The glaze and the marmalade will be needed for serving instead." For a part, that is any of its steps or reminders, after "All its steps go with it."
- "Remove the finishing steps of Turkey? “Finish and serve” has 2 steps, and all will be removed."
- "Remove the kitchen "Mum's"? Plans cooking in it will switch to Home."
- "Remove the “Tall” shelf setup of the Double oven? Its shelves go with it."
- "Remove Medium roasting tin from the kit? Steps that used it go back to letting Placido choose."
- "Remove the plan "Christmas 2026"? There's no undo. Download a copy first to be able to get it back."

**After Remove, the focus is on the nearest thing left of the same kind,** or on the button that adds one. It is always on a button: a field would bring up the keyboard on an iPad.

- **A step:** the row of the step that took its place, or of the one before when it was the last. When its part has no step left, **+ Add a step**. A part and the finishing steps: the tab before, as Food says.
- **A reminder:** **+ Add a reminder**, whichever one went. A step by hand has no such button, and **Done** has it.
- **A food:** the button that opens the next food, or the one before, then **+ Add a food**.
- **A course, a table job, a shelf, a cooking zone and a piece of kit,** which are rows of fields: the "✕" of the row that took its place, or of the one before, then the row's own "+ Add" button. A shelf's rows are its oven's own. One course alone has no "✕", so **+ Add a new course** has it. After the last piece of kit, **+ Add a pan** if that was a pan.
- **An oven:** the button that folds the next oven, or the one before, then **+ Add an oven**.
- **A shelf setup:** the tab before it is chosen and has the focus, or the one that took its place when it was the first. With one setup left there are no tabs, and **+ Add a shelf setup** has it.
- **A kitchen:** the tab of the kitchen now shown, which is the one its plans went to.
- **A plan:** **✕ Remove this plan**, for the plan now shown, or **+ New plan** when that is the only one left.
- **The unreadable copy,** on Save: **✕ Remove the unreadable copy** of an older one, if Save now shows one, or **Download a copy**.

What takes the focus is on the screen: where the removal left it wholly out of sight, as "+ Add a food" is after the only food goes from the foot of a long page, the page brings it to the middle of the screen. Where any of it is in sight the app doesn't move the page: a button at the very edge of the window stays there, and one partly showing is the browser's to bring in, by no more than it takes.

**Enter held on Remove** until it repeats removes one thing. The repeats press nothing, though the focus is by then on another button, and another key pressed meanwhile changes nothing. The next press of Enter is a press of its own, and repeats as it always did.

### A fresh browser

Opens with a **skeleton**:

- one plan, "New plan", with a Main course at 13:00
- roast potatoes: peel and cut (20 mins) → parboil (hob, 10) → steam-dry (10) → roast (oven, 50, 200°C, roasting tin medium or bigger, wants crisping, with a "Shake" reminder at 25 mins)
- "Lay the table" by 12:45
- a generic "My kitchen" with one fan oven (two shelves) and four hob zones
- five pieces of basic kit

**+ New plan** creates the same skeleton in the current kitchen. Adding plans from a file is the main way to bring back last year's plan.

## On the day: early windows, cooks, ticks and fixes

The plan shows each job at its **latest** start. That's honest, but not placid. These four pieces make the day forgiving, and keep the plan true when real life drifts.

### Can be done early

- Any step may have **"Can be done early, from [12:00]"**. Its window runs from then to its latest start. Done early, the result simply waits for the next step; where waiting matters, the part's "holds for" already covers it.
- **On the plan:** a thin line runs back from the bar, through its centre, to the window's start, with a short upright cap there (no cap when the start is off the left edge). The row's time shows the latest start, with "from 12:00" small under it.
- **could do** (in the Next strip): jobs not started, not late, whose window has opened, at most three, soonest deadline first, each "*Food*: *step* by 12:50". Hands-on jobs only appear when fewer hands-on jobs are under way than the cooks you can count on. Nothing already in the Next lines is repeated.

### Cooks you can count on

- Each plan says **how many cooks you can count on** (default 1). It's a guaranteed minimum; extra helpers are a bonus.
- Placido treats hands-on steps as needing one cook each. Steps without a window are fixed; if more of them overlap than there are cooks, that's a "?" naming them.
- Steps with a window are fitted around the others, each starting as late as it can without overlapping more hands-on jobs than there are cooks. A window squeezed to nothing (less than 5 minutes) loses its line and gets the "?" badge: "Sprouts: trim and halve has no wiggle room left. It has to start at 13:30 to fit around other hands-on jobs." A window too small to fit at all is a "?" too.
- **A warning goes when its job is over.** A step someone has finished, or started at another time than the plan has it, drops out of all three: it isn't counted or named among jobs that overlap, and its own "no wiggle room" or "not enough hands" goes. One that's only assumed finished stays. Every other step stays fitted where it was: a tick never moves a row nobody touched.
- Never "!": helpers often turn up.

### Grill and microwave steps

- An oven roasts (fan or conventional, or not at all), grills and microwaves, in any mix, and does one of them at a time.
- **A grill step** is like an oven step with no temperature. It goes only in an oven that grills, on the top shelf of a setup (the first listed), as close under the grill as the food and its kit fit. Two grill steps can share that shelf if their kit fits side by side.
- **A microwave step** has minutes and an oven. It takes the whole oven for its length, and prefers one that hasn't roasted or grilled in the 30 minutes before.
- **Clashes:** "The Top oven can't grill Toast while Ham roasts"; "The Top oven can't microwave Peas while Ham is in it"; a step pinned to an oven that can't grill, or can't microwave; no oven that can; no top shelf with room.
- **The rows' detail lines:** grill "Top oven, upper shelf · grill · small roasting tin"; microwave "Top oven · 800 W", or just the oven when its power is blank. On Plan the kind comes first, as for other steps: "Grill · Top oven, upper shelf · grill · small roasting tin". Kit names are lower case there, as on oven rows.
- **The grill's own row:** "Top oven: turn the grill on", 5 minutes before the first grill step of a run, worded and ticked like the other oven rows; on Plan, under the oven's name, "Turn the grill on"; in Plan's Next lines, "Turn the Top oven grill on". Then "turn off", or the next roast's turn-on row (PLANNER.md, section 4, has the rules). A microwave step has no rows of its own.
- **Too little time to heat:** a roast that follows a grill or microwave step in its oven by less than the oven takes to heat from cold is a "Check this": "Only 5 mins to heat the Top oven after Toast", or with none at all, "No time to heat the Top oven after Toast".
- **Next lines:** "Put the toast under the Top oven grill" and "Put the peas into the Top oven to microwave", then for each "Take the … out of the Top oven". In cook mode a step under way has a card to take it out: "Take the toast out from under the grill", "Take the peas out of the microwave".
- Both tick, hold, catch up and go "not confirmed" exactly as oven steps do, count as cooking steps for the rule about the first Next card, and are in Placido's fix, its undo and "Unpin it and let me choose".
- The step sheet says where each is ("Grill: Top oven, upper shelf, under the grill, 10 mins, in the small roasting tin"; "Microwave: Top oven, 800 W, 5 mins") and offers **Keep it here**.

### Shelf setups

- Placido chooses the setup an oven is in, and may change it during the cook. Everything in the oven at one moment is on a shelf of the setup it's in then, and fits that shelf's headroom.
- To change setup, every shelf that isn't in both must be empty. Food on a shelf that is in both stays in, if it fits both.
- A started or done step stays on its shelf, so the oven stays in a setup that has it.
- Moving the shelves is a small cost to him: he does it to crisp something or to avoid a compromise temperature, not to save one lot of sharing (PLANNER.md, section 2a).
- **The rows** (only for an oven with more than one setup):
  - "Bottom oven: set the shelves to tall below", as the oven is turned on: it takes no time of its own, and its row comes just before the "turn on" row at the same minute, on Plan, in Next, in cook mode and in the oven's sheet.
  - "Bottom oven: move the shelves to two shelves", due when the last food that can't stay comes out, or as the oven is turned on again if it went off.
  - The words are composed like the other oven rows'. In cook mode's rows and Next cards and in the sheet: "Bottom oven: move the shelves to two shelves". On Plan, under the oven's name: "Move the shelves to two shelves". Where the oven's name sits inside the sentence, as in Plan's Next lines: "Move the Bottom oven shelves to two shelves".
  - Detail: what it's for, then the setup's "how" line: "Before Roast potatoes go in at 13:10 · Upper rack on the middle runner" Where a row has to cut it short, the how line is cut from its end, never the food or the time.
  - At one time, for one oven: the food comes out, then the shelves row, then turn up or down.
  - They behave like oven-on moments: two stops; due for 5 minutes, then not confirmed and assumed finished on the day; settled by **Everything up to now went to plan**; a late one moves nothing.
  - They're on Plan in both orders, in cook mode's timeline and Next cards, and have a step sheet, which lists the setup's shelves and headrooms.
- **Clash:** "The Bottom oven can't be set for both Turkey and Roast potatoes at 13:10". **Check this:** under 2 minutes to move the shelves.

### Started and done

- **The three stops** are **Not started**, **Going** and **Finished**, left to right: an ink ring, a blue ring half filled, and a pink disc with a ✓. A tap on a stop puts the job there. Nothing cycles, and no tap opens a box. Dotted, the chosen stop is only what the plan has assumed.
  - Not started, then **Going**: started now. Not started, then **Finished**: finished now.
  - Going, then **Finished**: finished now, its start kept. Finished, then **Going**: under way again, from its real start.
  - Going or Finished, then **Not started**: not started. Once the job's time has passed, that makes it late.
  - The stop a job is already at changes nothing. At Going or Finished it shows the "when" line.
  - With no "now" to tick at (not the plan's day), the stops are off.
- **Moments have two stops,** Not started and Finished: oven on, up, down and off, oven shelves to set or move, "out of the oven", a reminder (baste, turn), washing up, and any step or job that takes no time. "Out of the oven" marks the roast finished, even if nobody ticked it going in.
- **A moment stays in Next** until it's ticked or, 5 minutes after it's due, becomes not confirmed like anything else. What's already due never pushes out the next two things. Set back to **Not started** after its time, it's late: "Should have been finished at 10:10". That doesn't move the plan.
- A step that's over takes its reminders with it. One that's only assumed over leaves each of them to be confirmed.
- Rows are muted and drift off the top **because they're done**, never just because their time has passed.
- **Not confirmed:** on the day, a step or timed job whose time has passed with no tick is taken to have gone to plan: started if its end is still ahead, done if not. Forgetting to tick never rebuilds the plan, makes a clash or moves a serving time.
  - On Plan its row says "Not confirmed · assumed started" or "… assumed finished". Everywhere, its chosen stop is dotted: Going for assumed started, Finished for assumed finished.
  - A tap on the dotted stop confirms what was assumed, at its planned times. A tap on another stop answers instead:
    - assumed started: **Finished** (finished now), **Not started** (not started)
    - assumed finished: **Going** (still going), **Not started** (not started)
    - with no length: **Not started** (not finished)
  - A screen reader hears the dotted stop as "Going: not confirmed, assumed started".
  - Only **Not started** makes it late, and only then does the plan move.
  - **The Next line** asks about one of them: its dotted stop is chosen, and a tap on any of its stops answers. What it asks about, the first that applies:
    - **what the meal depends on**, tinted yellow, with no time limit:
      - an oven, grill, microwave or hob step, from the minute after it's due until someone answers it or ticks a later step of the same part, even after its own end. Of each part, only the latest one
      - any other step, while it's assumed under way and a course would be later than it already is if it hadn't started
    - **what came due in the last 15 minutes**, whatever it is
  - It says what hangs on it: "If this hasn't started, start it within 24 mins or the main will be late." Once that has run out: "If this hasn't started, the main will be 11 mins late." If the course is late already, it's "or the main will be even later". If several qualify, it's the one with the most minutes late or, failing that, the least time to spare.
  - Those sums leave out the oven search: they go by the times alone.
  - What comes after a step that isn't done waits for it, and isn't assumed.
- **Started but never finished:** on the day, a step or timed job ticked as started, whose time is up with no second tick, is taken to have finished on time, and is not confirmed in the same way. Only **Going**, which says it's still going, makes it late, and what follows then waits for it. A rehearsal has it run over without being told.
- **Catching up:** **Everything up to now went to plan**, on Plan's band, or **Yes, all 4 went to plan**, at the head of cook mode's "To confirm" group, confirms everything at once, started-but-never-finished jobs included. It leaves alone what's late.
- **Ticking a step settles what came before it:** the earlier steps of the same part are done. Ticking a finishing step settles all of that food's earlier steps, in every part.
- **A rest that starts early lasts until it was due to end,** and never less than its own minutes. It starts early in one of two ways. A rest that starts on time or late is as long as its step says.
  - **The step before it was said to be finished early.** A rest that comes straight after that step in the same part, or in the finishing steps, starts then: the turkey out at 12:45, not 13:25, rests from 12:45 to 14:10, and the rest's row is at 12:45.
  - **The rest itself was ticked "Going" before its time.** Ticked at 13:10, it runs from 13:10 to 14:10, and its row stays at 13:25. Unticked before its time, it is back where the plan has it; ticked again, it runs from then to the same end.
  - Only a rest does this: a step of any other kind keeps its time.
  - Only a finish someone gave brings a rest forward: by a tick, by confirming one that was assumed with its own stop, or by correcting its time. One that's only assumed, or settled by a tick on a later step, brings nothing forward, so a tick never moves its own row. Nor does one confirmed by **Yes, all 4 went to plan** or **Everything up to now went to plan**: it went to plan, so pressing the button leaves nothing new to confirm.
  - Early is counted from when the step was due as things stood when the plan last moved, so moving the meal later makes no finished step early.
  - **A rest brought forward that nobody has ticked goes by that finish,** for as long as the finish stands, whatever has moved the meal since. Correct the finish to another early time and the rest starts then, and still ends when it was going to. Put the step back to "Going" or "Not started", or correct its finish to a time that isn't early, and the rest is no longer brought forward: it's to do, after that step, for its own minutes. Finished early again, the rest starts then, and ends no later than it did before. A rest someone ticked keeps its own tick, and the end it had, whatever becomes of the step before it.
  - Where a rest that started early, in either way, is the last step of its part, or of the finishing steps, and the food would wait 5 minutes or more longer than it can sit for, the rest is "Check this": "Turkey is ready 40 mins before it's needed but only holds for 30". The minutes are how much sooner the rest could end, plus the part's "ready early" minutes. It goes once the rest is over. A rest in the middle of a part is never flagged for this.
  - Once it has begun, moving the meal, by hand or by Placido's fix, neither lengthens it nor starts it again. If the meal moves earlier, it ends earlier with it, never lasting less than its step says, and it doesn't grow again when the meal moves later: on the day, on another day and in a rehearsal alike. Undoing Placido's fix puts its end back to what it was before the fix. A change by hand has no Undo, and typing the old serving time back later doesn't lengthen the rest. The one exception is a serving time changed and put back without leaving its box: each time typed there is worked out from the plan as it was at the first change, so 14:30 to 14:10 and back to 14:30 leaves the rest ending when it did.
- **Undo:** for 8 seconds after any tap that changes a stop, a line docked along the foot of the page says what was done ("Ticked: Wash the small roasting tin") and offers **Undo**, which puts back exactly what that tap changed. Changing anything else in the plan ends the offer. The page gets as much longer, and Key moves up, so the line never covers the end of the list. Confirming everything can settle many rows at once, so its Undo ("Everything up to 13:20 went to plan") stays until the next tick or change to the plan, even after a reload.
- **Saying when:** after a tap that leaves a job Going or Finished, that line is the "when" line for the same 8 seconds.
  - It has the job's name, then "Started 13:40. Did it start earlier?" or "Finished 13:40. Did it finish earlier?", and these buttons in order: **At 13:10, as planned**, **5 mins earlier**, **15 mins earlier**, **Undo**.
  - "As planned" is the plan's time: when the job was due for a start, and that plus its length for a finish. It's offered only when it's earlier than the time now set.
  - Each earlier tap moves the time back again, changes the line, and starts the 8 seconds again.
  - A start is never later than now. A finish is never before its start: moved before it, it takes the start with it. A job with no length has only a finish time.
  - Undo puts back everything from before the tap on the stop.
  - Afterwards a row that's going says "Started 13:40" and one that's finished "Finished 13:55", in cook mode's rows and in the job's sheet, with the time a link. A tap on it shows the "when" line for another 8 seconds, and that line's Undo puts back the time from before the link was tapped.
  - A changed time works the plan out again, as any tick does.
- **Late:** a job someone has marked as not started after its time, or that a change to the plan has put in the past before it came due: "Should have started 13:10". It leads Next until someone starts it. If the plan then moves it to a later time, it's due afresh at that time. Not so a step of a part that went back with the step it's needed for when that step began late, nor a reminder of such a step, nor an oven's row or a washing-up row timed from one: said to be to do where the part was, it is to do still, and late once its new time has passed ("Should have started 13:40"). Setting **Not started** before a step's time just takes its tick away.
- **Running over:** a job someone says is still going past its time is late too: "should be out by 13:30". What follows waits for it.
- **Real starts move the plan:** a started or done step keeps its real times, and everything after it moves as it must. Its oven, shelf and kit stay put.
- **One rule for what holds still:** on the day, a step or job that's ticked or not confirmed never moves, whatever moves the plan: Placido's fix, undoing it, a new serving time, or any other change by hand. It keeps its times, and a step its oven, shelf and tin. Two exceptions, both a change to the thing itself: a step under way that's given longer ends later, and a job nobody has ticked goes by its own new time. A rest that follows a step finished early, and that nobody has ticked, is held to its end only: where it starts is that finish's to say (above).
- **Never assumed by moving:** something that hadn't come due, and that a change puts in the past, is not started and late, not "not confirmed". Nobody has started it, so the plan says what won't be ready. "Everything up to now went to plan" leaves it.
- On any other day, and in a rehearsal, a change by hand moves the whole plan: what's only taken to have happened moves with it, and nothing is said to be not started. What someone ticked stays where it was ticked, and its row keeps the time it had, so the move makes no finished step early. The rows that belong to a ticked step stay beside it: its oven's "turn on", and the shelves set before that. A rest that a tick started, or brought forward, keeps when it ends, as it does on the day: the end comes in with a meal moved earlier and doesn't grow again. One brought forward and not ticked still goes by the finish before it. A rest that was only taken to have begun moves with the plan, at its own length.
- **Table jobs move with their course.** A job is for the course it names or, where it names none, the first served at or after its "Finished by" time. One finished by a time after the last course is for none. When a course's serving time moves, its jobs move by the same amount, except any that are ticked or not confirmed. Any-time jobs never move. There's no way to choose a job's course on Food yet.
- **Rehearsal ticks are separate** from real ones and are cleared when you go back to real time. A rehearsal makes the same assumption as the day, with the same dotted stops, but doesn't ask anyone to confirm it, so it has no "To confirm" group and you only tick what you want to differ.

### Setting a finish time

The cook can say when an oven step that's under way will be ready. Only a step of kind oven has one, and only while it's going, ticked or assumed. There is no probe and no temperature: the cook sets the time.

- **The "In the oven" card,** in cook mode's now column: cream with a 2 px ink outline, and nothing on it pink. The step's title; "Set finish time to"; then **− 5 mins**, the time, and **+ 5 mins** in one row; then a line that compares the time with the plan's.
  - The time starts on the end the plan expects, and each tap moves it 5 minutes. It never goes earlier than now: there, "− 5 mins" is off.
  - The line says "As planned", "Planned 13:30 · 25 mins early" or "Planned 13:30 · 15 mins late", and changes on every tap. "Planned" is the end the plan expected: when the step was due, plus its length.
  - Read aloud, the buttons say "Set the turkey's finish time 5 minutes earlier" and "… later", and the time and the line are read after a change.
  - A step that was only assumed to be going is confirmed as going, from its assumed start, by the first tap.
  - A time put back on the plan's own end is no finish time: the step is as it was.
- **The row** of an oven step that's going reads "Started 10:30 · ready at 13:30". With a finish time: "Started 10:30 · ready at about 13:05 · planned 13:30", and then it says nothing else; where the line can't hold it all, "planned 13:30" goes on a second line, with no dot before it. The ready time is a link, in the same style as the "Started" link. Its room to tap is the time, a little to each side, and below it: never the row's title, where a tap opens the sheet. Beside the stops it goes down to 5 px into the row below, clear of that row's stops and under its title, which makes it 44 px tall once a finish time is set. On a phone it stops a little below the time, short of the stops. A row that's late or broken says that instead, and has no link.
- **The finish-time line,** at the foot of the timeline where the "when" line goes, opens with a tap on that link: "Turkey: set finish time to", the same two buttons with the time between them, "25 mins early", "15 mins late" or "As planned", and **Close**. Its row is tinted as the "when" line's is. It closes on Close, or 8 seconds after the last tap on it; a tap on a stop closes it too.
- **Plan and a step's sheet** read the same way. Plan's row says the words; the sheet, on Plan and in cook mode, has the ready time as the link, under its stops beside the "Started" link. There the line opens in the bar at the foot of the page.
- **What a finish time moves:** the step's own end, its "out of the oven" moment, its oven's rows after it (turn up, down or off, and the shelves) and the washing up of its kit. A rest straight after it starts at the finish time, and ends when it was going to ("A rest that starts early", above). The bar ends at the finish time.
  - **Earlier than planned,** no other step's time or place changes: every other step keeps its time, its oven, its shelf and its kit. The rest of the bar the plan had is drawn as a pale ghost behind the bar, as Placido's preview draws one. The Key says "Pale end of a bar: planned until here, now ready sooner".
  - **Later than planned,** it is a step that runs over: what follows waits, a food that can't take it is late, and steps that haven't begun may be placed afresh.
- **Finished** ends it: the step ended when the cook says. **Not started** clears it. **Undo** puts back the time there was before the tap it undoes. Moving the plan, by hand or by a fix, keeps it. A rehearsal has its own, in its own ticks.
- A step whose finish time has passed with no tick is taken to have come out then, not confirmed, as any step whose time is up.
- Every tap on a finish time holds the column and the list still for 8 seconds, as a tick does.

### A roast that will be ready early

When a finish time is well before the plan, Placido asks what to do about it. Cook mode only.

- **When he asks:** the step's finish time is 15 minutes or more earlier than planned; only resting steps come after it in its part, or none; and 8 seconds have passed since the last tap on a finish time. At 14 minutes or fewer he says nothing.
- **Where:** his bubble in the status slot, under the broken box and under his own fix when either shows. On a column that can't hold it, the "In the oven" cards give way to it and the column scrolls. The row's link still sets the time.
- **What he says:** "The turkey will be ready at about 13:05, 25 mins early.", its time in mono and as bold as the words around it, then "It was planned to rest for 45 mins, and in theory holds for up to 60 mins."
  - *planned* is the minutes from the step's planned end to when its part is needed: its resting steps plus the part's "ready early" minutes. *most* is its resting steps plus how long the part holds. *now* is what it will wait as things stand.
  - A food with no resting step "sits" where others "rest". A food whose name ends in "s" takes "They were planned … and in theory hold …".
- **The answers,** each a whole outlined button with a title and a line. None is pink, because every answer is fine. There is no preview: three answers can't share one.
  - **Rest the turkey for longer** ("… than ideal" when *now* is more than *most*): "Still serve at 14:30. Turkey rests for 70 mins instead of 45." Always offered. Nothing moves.
  - **Serve 10 mins earlier:** the smallest move, in 5-minute steps, that brings the wait back to *most* or under. It is offered only when *now* is more than *most*, the move is 10 minutes or more, and it is 10 minutes or more short of the answer after it. A move of 5 is too small to offer, and one 5 short of the next is too like it.
  - **Serve 25 mins earlier,** the whole way: "Serve at 14:05. Turkey rests for 45 mins as planned. 17 other steps move 25 mins sooner."
  - With more than one course the lines name the course, and each later course that moves: "Serve the main at 14:05. Pudding moves to 16:05."
- **Only what can happen is offered.** Serving earlier moves the roast's course and every later course. Each move is tried as Placido's fix tries one: what has begun keeps its times and its place, nothing else starts before now, no food and no step or job is newly late, and no problem is new. A course never moves to or before the one before it.
  - Where the whole way can't happen, the largest move in 5-minute steps that can takes its place, and he adds "Other steps can move 10 mins earlier at most."
  - Where the roast's part is needed for a step, a by-hand step that "can start early" is fitted to the cooks afresh when serving moves, and may go less far or further than serving does. Each answer says the rest the roast would really have: "Serve at 14:05. Bird rests for 65 mins instead of 45." A move the roast would rest no less for isn't offered, and nor is one that would have the step before the roast is ready.
  - Two answers that would be the same move are shown once.
  - Where no move can happen there are no answers: "Other steps can't be moved earlier, so the turkey will need to rest for 70 mins rather than 45 mins, which is longer than the ideal maximum of 60 mins.", with **OK**. The last clause is left off when the wait is within what the food holds.
- **Decide later** is a link under the answers, with what it does on the line under it: "Stays as the first answer for now. I'll ask again at 12:50, the last chance to serve 25 mins earlier." It closes the bubble. Not answering is the same: nothing moves until an answer is given.
- **He asks again** 5 minutes before the last chance of the largest serving answer still on offer: the minute the first step it moves would have to start. Then the headline is "Last chance to serve 25 mins earlier.", with the same facts and answers. Answers that can no longer happen are left out. Put off again: "The 25 mins answer goes. I'll ask again at 13:05, the last chance to serve 10 mins earlier." With no serving answer left he doesn't ask again, and he never asks again about an answer that isn't on offer: with only the whole way offered, putting that off at its last chance is the end of it, and the line says "The 25 mins answer goes, and the turkey rests for longer." If the first asking is already inside those 5 minutes, it has the "Last chance" headline.
- **After an answer:**
  - "Rest … longer", or **OK**: nothing moves, and the question is closed for that step.
  - A serving answer moves the plan exactly as **Make it so** does: the line at the foot says "Placido's fix is in. Main at 14:05" with **Undo**, for as long as a fix's does, and moved rows say "Was 14:30" while it shows. The lengthened rest ends earlier with the meal. Undo puts the plan back, and the question is open again.
- **A new question** comes only when the finish time has moved 10 minutes or more from the time he last asked about. While his question is open and unanswered, it follows every move of the time.
- **"Resting too long" stays quiet** for a rest lengthened by a finish time once he has asked about it, whether his question is open, put off or answered, and after the roast is out. In cook mode it is quiet as soon as he is about to ask, which covers the 8 seconds before he does: his bubble says it. Where he doesn't ask it is raised as before: on Plan, until he has asked in cook mode, and anywhere for a time under 15 minutes early.
- What he asked about, what he offered, the answer and when to ask again are saved with the plan (DATA_MODEL.md): a reload keeps them, and a rehearsal has its own.

### Placido, please fix this!

- Whenever something is **broken** (a food won't be ready by its serving time, or a clash), the **broken box** appears at the top of Plan, cook mode and Food: hazard stripes across its top, the "!" badge, the problem in one sentence, and a pink **Placido, please fix this!** button.
- Pressing it swaps the box for Placido, in a speech bubble, with **one proposal, never a list**, and **Not now** / **Make it so**, the one that goes ahead on the right and second in the page, so Tab reaches them as they're seen:
  - **Running late:** push serving back in 5-minute steps until nothing is late and no new clash appears. Later courses move by the same amount, and so do their table jobs. "Serve the main at 14:50, not 14:30. Pudding moves to 16:50. 2 table jobs move too. Sprouts go in the single oven instead. Everything else is fine." It names up to two oven moves for steps not yet started. Cook mode also says how many steps move, and shows the fix on the timeline first (above).
  - **A plain clash:** the smallest single "ready earlier" (PLANNER.md, section 6), of something that hasn't started.
  - **No fix:** say so plainly, with an **OK**.
  - He speaks in the first person, wherever he speaks: "I can't find a single change that fixes this".
- **Only what hasn't started moves.** A ticked step never does, and nor does one nobody has ticked that's taken to have happened: it keeps its times, its oven, its shelf and its tin, and stays "not confirmed". The same in a rehearsal. No step or table job is moved into the past either: a proposal that does hasn't cleared the problem.
- **Every proposal is tried first**, from the day as it stands: the clock and the ticks. It's offered only if it clears the problem in the box and makes no new one. Any other clash it leaves is said: "That still leaves 1 clash." Left on screen, it's checked again at each redraw, and goes if it would no longer work.
- **"Placido's fix is in. Main at 14:50":** after **Make it so**, the line at the foot of the page says so and offers **Undo** until the plan is edited, a serving time is changed by hand or another fix is made, even after a reload. It puts back the serving times, the table jobs, and the oven, shelf and tin choices, exactly. Ticks don't end it, and ticks made since are kept: what has begun since stays where it is.
- "Not now" brings back the broken box. Late-but-it-holds (yellow) never gets a button.

## Visual design

Designed, and recorded in **DESIGN.md**. Follow it. Helen's design review has happened: what it settled is in `design-decisions.md`, and its steps are being built one at a time. Restyling must never mean restructuring: every colour, font and spacing value is in `css/tokens.css`.

The colour-blind rules are not optional: each status has a shape of its own, with words, before it has a colour, and there's no red or green.

## Wording

- **All interface text lives in one strings module** (`js/strings.js`), keyed. Helen's wording is now **built into the prototype as its default text**: take every string from `prototype-v0.10.html` (the second argument of each `T(...)` and `Tp(...)` call, and the HTML text), and rename keys to the new words as you go. There's no separate wording file any more.
- The prototype had a "wording mode" for Helen to rewrite text in place. **It is not part of the product.**
- Handle singular and plural properly. The prototype says "1 have something pinned by you", which is wrong.
- Copy style: British English, sentence case, no exclamation marks, numbers as digits. Inside a line, a kit, shelf or setup name loses its first capital when it starts with an ordinary word ("large roasting tin", "tall below") and keeps it when it starts with a word in capitals ("QZ 90 deep", "WX 30 deep"). The rest of the name is left as typed: "blue Le Creuset". Times are 24-hour `14:30`. Durations are "mins" in labels and "minutes" in sentences. Temperatures are °C fan.

## Deliberately not built (decided, don't re-add)

- **Who does what:** no names, no "Helen only", no claiming. Ticks say a job has started or is done, never who's doing it.
- **The job board** and **run sheet.** The Plan timeline replaced both.
- **Packing lists** and "we bring it". The kit-used list replaces them.
- **Shopping lists and ingredients.** Helen Triages Food already does shopping. A recipe link per item is the only connection for now.
- **Live sync between devices.** One iPad is the hub. Files move plans between devices.
- **Made-ahead prep days.** Out of scope for now. "Made ahead as" just records the state an item starts the day in.
- **Wording mode.**

## Later, not now

- Pinning a step to a specific shelf, not just an oven and kit.
- Editing which zones a bridged zone covers, in the Kitchen page.
- Counting racks across ovens: a rack is in one oven's setups only.
- Fixes beyond "push serving back" and "ready earlier" (move to the hob, use a different kit).
- Timers or sounds when something's due out.
- kitchen-sync: linking items to Helen Triages Food recipes properly.
