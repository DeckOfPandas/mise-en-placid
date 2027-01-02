# Mise en Placid: design decisions

Dec 15, 2026 @Helen

These are the design decisions settled after the review. Where this page and the review disagree, this page wins. The reference pictures are on the [cook mode options canvas](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY).

**Exact words live in `js/strings.js`.** Where this page quotes the interface, the quote shows the idea and may lag behind a wording pass. For the exact words of a string that exists, the file wins. For how things behave and look, this page wins.

**Rules for words,** settled on 2 January 2027 (issue 95). Where a quotation further down differs, these and `js/strings.js` win.

- **Labels have one pattern: food or part, step, reminder.** “Ham: roast (glaze)”. A food’s finishing steps go by the food’s name alone: “Turkey: carve”, not “Turkey: finish: carve”. After another colon the step goes in brackets: “One is pinned: Fennel gratin (bake) in the oval gratin dish”.
- **The first stop is “Not started”,** not “To do”.
- **Jobs to confirm:** “4 jobs to confirm since 13:22”, with “Yes, all 4 went to plan”.
- **Food moves by instruction:** “Put the turkey into…”, “Take the turkey out of…”.
- **“Plan”, never “meal”,** for the thing that is saved, named and chosen. **“Available”, not “free”,** for zones and pans. **“Removed”, not “deleted”.**
- **“If this hasn’t started, start it within 20 mins or the main will be late.”** is the pattern for every line about what is at stake.
- **In a step’s sheet,** “Plan to have this ready:” stands over “15 mins earlier”, “5 mins earlier”, “5 mins later” and “15 mins later”, because they change the plan and aren’t an estimate. The “later” pair is switched off when there is nothing earlier to take back.

## Colour roles

Pink is the brand, not the problem colour. Each colour has one job.

| Colour | Job | Light-theme value |
| --- | --- | --- |
| Rhubarb pink | Brand, primary actions, serving moments, Placido | `#ff2d78` for fills, lines and outlines |
| Deeper pink | Pink text at small sizes (section labels, link hover) | `#c2185b` |
| Yellow | Late, or “Check this”. Nothing else | `#ffd84d` card, `#ffe27a` row tint |
| Blue | Fine, under way, the now line, and the word "placid" | `#1f5fbf`, fill `#dde8fb` |
| Purple | Ovens only: oven, grill and microwave bars, the oven heating line, oven cards on Kitchen | `#6d49d2` |
| Orange | Hob bars | `#c86000` with `#e7a468` stripes |
| Teal | Hands-on bars | `#00989d` outline on `#d4f1ef` |
| Ink | Text, borders, the "broken" signal, resting, washing and table-job patterns | `#1c1714` |
| Custard | Page `#fbf3d9`, cards `#fdf8ea`, tinted panels `#f1e9d0` |  |

- Muted text is `#5e544b`. The pale line `#d3cbb5` is for dividers only.
- Anything you can press or type into gets an edge of at least 3:1 (`#807765` in the light theme).
- Parts on Food lose their purple stripe and badge; they use ink.
- Dark theme keeps the same roles. Its values were built in step 2.

* Built in step 2: the control edge is `#8f8672` in the dark theme. Small pink text in the dark theme is `#ff7aa5`. A pressed row or tick takes a darker custard, `#d6caa6` in light and `#4a413a` in dark.

### Timeline marks

| Kind | Mark |
| --- | --- |
| In the oven | Solid purple bar, in and out markers |
| Under the grill | Purple outline, the top half solid purple, the rest pale purple |
| In the microwave | Upright purple pulses riding a gentle wave, with no outline |
| Oven heating up or changing | Thin purple line |
| On the hob | Orange horizontal stripes |
| Hands-on | Teal outline, pale fill |
| Resting or waiting | Ink dots on a tinted fill, ink outline |
| Wash-up | Dashed ink outline |
| Table and drinks job | Dotted ink outline |
| Serving | Pink flag on the axis ("serve 14:30"), dashed pink line |
| Now | Blue flag on the axis ("now"), solid blue line with a custard casing |
| Running past serving | Ink-and-pink hazard stripe on the part of the bar beyond the serving line |

Diagonal stripes mean "broken" and are used for nothing else.

## Status

Three statuses, each with its own shape so they differ without colour.

| Status | Symbol | Colour | Where it shows |
| --- | --- | --- | --- |
| Broken | "!" in an ink square | Ink, with the hazard stripe | The hazard box, the row's striped edge, a badge before the row title |
| Late, or “Check this” | "?" in a yellow circle with an ink edge | Yellow | The late card or band, a yellow row tint |
| Fine, under way | "✓" in a blue pill; half-filled blue tick while under way | Blue | Row edge and tick |

- **Broken box:** cream box, 4px ink border, a 20px band of ink-and-pink diagonal stripes across the top, the "!" badge, the sentence, and a pink "Placido, please fix this!" button. Reference: [A · Gone wrong, hazard stripe](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-GoneWrong) (superseded by the Final boards; see Cook mode).
- **Late card:** solid yellow, 3px ink border, "? LATE" in Anton, the job title, one line of detail, and its own three stops.
- **One status per row.** The worst wins. An overdue step that breaks the plan is "!" only, and its status line says how overdue.
- **Broken and late together:** the broken box sits on top at full size. Late jobs shrink to a one-line yellow band beneath it.
- **Finished rows** keep readable titles (at least 4.5:1). A step the app assumed is done gets a dotted ring with no fill, so it differs from one somebody ticked.
- **Symbols are badges,** 20–24px in rows and 36–44px in cards, never bare text glyphs.

### Not confirmed

A job whose time has passed with no tick is “not confirmed”. The app assumes it has started or finished, so nothing moves. It is quieter than “late”, because ticks always lag in a busy kitchen. References: [Final · Not confirmed](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-NotTickedB) and [Final · Ticks, the answer box and Undo](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-NotTickedDetail).

- **The band.** A pale yellow band with no border carries the count (“7 not confirmed”) and the button “Everything up to now went to plan”. It sits below the broken box and the late band, and shrinks to one line when all three show.
- **Rows.** Jobs not confirmed sit together at the top of the list as a “To confirm” group, in time order, with a pale yellow tint and dotted stops. Every one of them stays in view there until someone confirms or answers it, whether it is assumed started or assumed finished. Nothing that is not confirmed folds away. Every reminder has a row of its own at its time, with two stops, in this list and in Plan’s “Order by time”, and it counts in “to go”. In this list it reads “Sticky marmalade ham: glaze”. On Plan it reads like the rows around it: the food on top (“Sticky marmalade ham”), and under it the reminder and where its step is (“Glaze · Bottom oven, base shelf”). It is still a dot on its step’s bar, and in “Order by oven” it is only that. One that is not confirmed sits in the group like any other row; once finished and confirmed it folds away with the rest. Decided on 29 December: before that, a reminder had a row only while it was not confirmed. The group’s header reads “To confirm: 4 jobs since 13:22”. Its button is “All 4 went to plan”. The now column says only “4 to confirm in the list”, with no button.
- **Answering.** A dotted stop is answered on the control itself, with no box. A tap on the dotted stop confirms the job at its planned times. A tap on another stop says what really happened: for a job assumed started, Not started means that it hasn’t begun, and Finished means it has finished. For a job assumed finished, Going means “still going” and Not started means “not started”. For one with no length, Not started means “not done”.
- **The job that has just passed** stays as the first Next card for 15 minutes, with its three stops on the card and the dotted one chosen. A job the meal depends on keeps that card with no time limit. If the meal would be late had it not started, the card says so (“If it hasn’t started, the main will be 16 mins late”), takes the pale yellow fill, and stays until someone answers or ticks a later step of the same part, even after the job’s own end has passed. For each part it asks about the most recent oven or hob step, so it asks “is the turkey in?” and not “did you butter it?”. Prep and resting steps hold the card only while they are under way. The minutes late are what the meal would lose, after any time to spare, so a turkey 16 minutes overdue in a plan with 5 minutes spare reads “11 mins late”. When the meal is already late for another reason, a job counts only if it would make a course later still.
- **Three stops, and five looks told apart by shape.** Every job is ticked with one control of three stops: Not started, Going and Finished, in that order from left to right. A tap on a stop puts the job in that state, and nothing cycles. The chosen stop is drawn as the tick always was. Not started: an ink ring. Going: a blue ring, half filled. Finished: a pink disc with an ink tick. Assumed started: a dotted blue ring, half filled. Assumed finished: a dotted ink ring with an ink tick and no fill. The two stops not chosen are small and pale. A job with no length has two stops, Not started and Finished, at the two ends of the same control. Rows and late bands show the shapes only. Next cards, the late card and the top of a sheet show the words too.
- **Solid ink shapes mean “broken” and nothing else.** The “!” square and the hazard stripe are the only ones. The “?” badge is always an outlined circle: yellow on cream, cream on yellow.
- **Undo** shows in the last line of the timeline, in place of “14 to go before the main goes out”: a pale blue line with a blue tick pill, the words and an “Undo” button. It covers nothing. After a tap on Going or Finished the line also says when (“Started 13:40. Earlier?”) and offers earlier times: the planned time (“13:10, as planned”, shown only when it is earlier than the tap), “5 mins earlier” and “15 mins earlier”. Each “earlier” tap moves the time back again, and the time in the line changes with it. Afterwards the time on the row is a link that brings the line back.

**Ticking is three stops, decided 26 December 2026** (issues 43, 44 and 45). One control does every tick: rows, Next cards, the late card, late bands and sheets, in cook mode and on Plan. Where these decisions say “tick” for the control, they mean the three stops. A job’s start and finish can be set earlier than the tap, which also settles the first note from Christmas Day. References: [Final · Three stops in cook mode](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-TickB) and [Final · Three stops, in detail](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-TickStops).

- **No quiet gap for cooking steps.** An oven or hob step that is not confirmed keeps the first Next card from the minute after it is due, whether or not the plan has time to spare. With time to spare it reads “If it hasn’t started, you have 24 mins before the main is late.” With none left: “start it now or the main will be late.” After that: “the main will be 11 mins late.” The card is pale yellow throughout.

## Cook mode

Cook mode is its own layout: a fixed "now" column on the left and the timeline on the right. The next jobs matter more than the clock. Reference: [A · Jobs first: ink cards](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-JobsInk), drawn at 1366×1024.

### The now column

About 440px wide, tinted custard, with a 4px pink right edge. It never grows. From the top:

1. **Face and clock.** Placido’s face on the left, with no wordmark; the clock on the right at 52px mono with a pink colon. A solid pink “REHEARSAL” tag sits between them when the time is simulated. “Exit cook mode” is a button straight after the face, and leaves for Plan (added on 27 December). In a rehearsal, where the line has less room, it says “Exit”.
2. **Pages and Key.** A joined toggle of the app’s pages, Cook, Plan, Food and Kitchen, with Cook chosen, then "Key". A tap on a page leaves cook mode for that page. Where cook mode is one column, this row stays at the top of the screen while the page scrolls, so the way out is always in view (changed on 27 December). On a day that is not the plan's day, a banner says so, and when the plan has no date it offers “It’s today”, which sets the date and starts.
3. **Status slot.** The broken box, or the late card, or both by the rule under Status. Empty on a calm day.
4. **Next.** One full card, then a queue. The full card is cream with a 3px ink outline: time in 26px mono, title in 26px bold, one line of reason, and the three stops with their words across its foot. The queue is up to four smaller cards with a 2px ink outline: time in 19px mono, title in 20px bold, and the three stops as shapes on the right. Cards go to food jobs first. Oven, shelf and wash-up jobs have no card while any food job has one: a line under the queue counts them, “Oven and wash-up: 2 jobs, next at 13:39”, and opens a sheet of their rows. An oven job that is due now stays in the line and gets no card: kept on 27 December 2026, to see how it cooks. The risk is reaching an oven that is not hot enough.
5. **Any time.** A button, “Any time: 2 jobs”, counting jobs with no fixed time and steps that can start early. It opens a panel over the lower part of the column, under the pages, and never over the chart. The panel lists each job with its detail and the three stops with their words, and has “Close”. With no such jobs there is no button. This replaces “Could do” in cook mode.
6. **Serving.** A pink block at the foot: "Main on the table 14:30".

**The now column was redrawn on 26 December 2026** (issues 37, 39, 40 and 41): option A, a queue. The list above is as redrawn. References: [Now column A · A queue](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-NowA) and [Now column A · The any-time panel open](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-NowAny).

**Small fixes, decided 26 December 2026.** Cook is a page in the header on every page, first in the list (issue 41). The logo links to Plan on every page (issue 27). A tap in a one-line text or number field selects all of it; multi-line notes do not (issue 50). Enter moves to the next field in a row, and in a row’s last field it adds a row and moves into it (issue 49). Each oven has “heats up from cold in”, 10 minutes unless changed; turning an oven up takes 5 minutes and turning it down takes none (issue 38).

### The timeline

- A header with the plan name and the time axis, with "now" and "serve" flags on the axis.
- Finished rows fold into one line ("9 done", tap to show), with a pink tick badge.
- Rows are 64px, with 22px bars: the three stops, the time in 19px mono, a 19px bold title that may wrap to two lines, and one line of 14px detail.
- Every row has its stops, including oven on, oven off and wash-up.
- Titles read food first, then action: "Roast potatoes: roast in hot fat". Inside a line, the names of kit, shelves and setups lose their first capital, unless the name starts with a word in capitals: “large roasting tin”, but “QZ 90 deep”.
- Finished rows fold into the top line. Rows not confirmed sit in the “To confirm” group at the top of the list, and what is under way follows. A last line says how many jobs are still to go: “14 to go before the main goes out”.
- The window opens at "now": about 20 minutes back and two hours ahead. It can be dragged sideways to see the rest of the day, with a finger, the mouse or a sideways scroll, as far as the plan’s first and last rows. While now is out of view, a “now” flag sits at that edge of the axis, and a tap on it brings the window back. The window also comes back by itself a minute after it was last moved. So does the list: after a minute without a touch it scrolls back to its top, in one column and in two. Kept on 29 December, as it suits a kitchen with busy hands. A drag never ticks a job or opens a sheet. Changed on 27 December: the window used to be fixed.

**Flags never overlap.** At any width, wherever the timeline is dragged to, no flag covers another flag or a time. Where two serve flags don’t fit side by side, the later one goes a row down, among the times, and the times it would cover are left out. A flag with no room in either row is not drawn, and its line stays: an old time goes first, then “now”, then a serving time, with a proposed time last. While now is out of view its flag is the button that brings the window back, so it is never left out; a serving flag goes instead. Decided on 30 December (issue 94).

### Not in cook mode

- No "Show next 4 hours / Show whole day" or "Order by" toggles; those stay on Plan.
- No floating buttons. The pages toggle and Key live in the column, so nothing covers a tick.
- The plan name is not editable here.
- “Exit cook mode”, the pages toggle and the Escape key are the only ways out of cook mode to an editing page; an issue opens in a sheet. With a sheet or the any-time panel open, Escape closes that first. Escape was added here on 30 December.

### The day going wrong

- **Broken and late together:** [Final · Broken and late](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-FinalWrong).
- **Placido previews his fix:** [Final · Placido previews his fix](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-FinalFix). His bubble takes the place of the broken box. Each bar that would move is drawn at its new time with a faint ghost at the old one, and the row says "Was 13:45". The old serving line fades and the new one is labelled. Steps under way say they stay where they are.

### Decided on 17 December

- **When the now column is full,** things give way in a fixed order. The status slot comes first: the broken box or Placido’s bubble, then late, then not confirmed. The full Next card always shows. The queue fills what is left, as many whole cards as fit, up to four, and gives way from its last card; then the oven and wash-up line goes. The “Any time” button stays. “Could do” is now the “Any time” button. One late job alone is the full late card; two or more are one-line bands, and a third and beyond read “and 2 more late”.
- **After “Make it so”,** moved rows keep saying “Was 13:45” for as long as the Undo line is showing.
- **A light and dark switch** sits inside the Key.
- **Below about 1100px wide,** the now column sits above the timeline. A 13-inch iPad in landscape gets the two-column layout.
- **Rows are ordered by when each job can now happen,** not by when they were ticked. A tick changes a row’s tick and status line but not its place.
- **A row that has just been ticked stays put** while its Undo is showing, then slides to where it belongs.
- **Cook mode uses six type sizes and no others:** 52, 34, 26, 20, 19 and 14. A size on a board that is not one of these folds into the nearest.

* **A row’s place is the time it can now happen.** Ticking a row never moves that row, but a late start can move later steps of the same food down the list. Those moves wait until the Undo has gone, then slide.
* **Placido’s bubble gives the number that moves:** “17 steps move 20 minutes later.” It is always true, where “everything not yet started” sometimes is not.
* **When the column is tight, words are trimmed before anything is dropped,** in this order: card reasons, then Next titles, then late band titles. The broken sentence, the line about what is at stake and every time of day are never trimmed. Screens under 560px tall use the one-column layout, so a laptop window about 640px tall and a Chrome tab on an 11-inch iPad, about 715px tall, get two columns. Changed on 27 December: it was 800. A screen big enough for two columns always has two. Where the column can’t hold everything, even with the queue gone, it scrolls. The face, “Exit cook mode”, the clock and the pages row stay put, and the rest scrolls under them in its usual order: trouble first, then Next, then the serving band. The column’s edge fades while there is more beyond it. Words are trimmed only where that is enough to stop it scrolling. Decided on 28 December: until it is built, such a screen goes to one column instead.

- **Anything ticked holds for 8 seconds:** rows, Next cards, the late card and late bands. Nothing moves under a finger while an Undo is showing.
- **The step sheet in cook mode cannot change the plan.** It shows the step’s details and the same three stops with their words, so a job is ticked there exactly as on its row or card. A tap on the stops at the top of a sheet closes the sheet, in cook mode and on Plan, so the row, the “when” line and Undo are in view. An oven lane’s sheet of rows stays open.

## Placido

Placido has a solid pink face with ink lines, and he speaks in pink-outlined speech bubbles. Reference: [Placido: face and speech bubbles](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-Placido), face A.

- **Face:** the existing Placido icon recoloured: Rhubarb pink fill, ink outline and features. The drawing on the canvas is a stand-in, not a new icon.
- **Wordmark:** "MISE EN" in Anton ink over "placid" in blue. The main logo is his face beside those two lines, with the tagline running underneath at the full width. Square uses take the centred stack. The favicon is his full face at every size, antenna and ears included.
- **Bubble:** cream fill, 3px pink outline, 16px corners, a small tail pointing at his face. Nothing else in the app has a pink outline.
- **Voice:** first person. "I chose an oven, shelf and kit for 14 steps."
- **Where he speaks:**
  - his fix on the day, with an outlined "Not now" and, to its right, a pink "Make it so";
  - his verdict on Food, naming and linking any pinned step;
  - why he chose an oven, when the choice is surprising;
  - the first-visit welcome, with three numbered links;
  - empty states;
  - the warning that a saved plan could not be read, with an ink "!" badge.
- **Where he does not:** timeline rows, the Next cards, field labels.
- **His fix proposal is a pink bubble,** replacing the blue box in the review. Blue stays for "fine" and "now".

## Type, buttons and spacing

These are starting values, to be tuned once in the kitchen sink and then used everywhere.

### Type

| Step | Size | Used for |
| --- | --- | --- |
| Display | Anton 44 | Page title only |
| Title | Anton 28 | Food cards (folded and open), Kit, Kit used |
| Heading | Bold 20 | Section headings, sheet titles, Next-strip titles on Plan |
| Body | 17 | Row titles (bold), body text, buttons, field values |
| Small | 14 | Field labels, row detail, status lines, axis |
| Cook mode | 52 / 34 / 26 / 20 / 19 / 14 | Clock / late title / full Next card title and time / queue card title / row title / row detail |

- Every standalone time of day is IBM Plex Mono, through one shared component, including time inputs. Times inside sentences follow in the Plan details step. Times never show seconds.
- Mono follows the same size steps as the sans.
- Anton is for titles and the short capital labels ("NEXT", "LATE").

* Built in step 2: the page title drops to 28 below 600px wide, and sheet titles in cook mode are 26, the full card’s size.
* Durations (“20 mins”) and step and part numbers are in the body face. Mono always means a time on the clock.

### Buttons and links

| Style | Look | Used for |
| --- | --- | --- |
| Primary | Pink fill, ink text, ink border | The one main action in view: "Make it so", "Placido, please fix this!", "Start cooking" |
| Secondary | Ink outline, ink text | Everything else that is a button |
| Add | Dashed ink outline, "+" | Every "add", with no exceptions |
| Quiet | Bold ink text with a pink underline | Links and low-stakes actions |

- One removal style: a quiet "✕ Remove …", never the filled button. At the end of a table row it is a bare "✕" with a spoken label. In a confirm box, "Keep it" is the filled default.
- One verb: "Remove".
- Every control has a visible pressed state.
- Heights: 52px on Plan and 48px elsewhere. The rehearsal bar is 48px on every page, like the header. In cook mode, the pages toggle is 44px and “Key” is 48px, and “Placido, please fix this!”, “Make it so” and “Not now” are 52px. The three stops are 52px tall wherever they appear, and each stop is at least 44px wide.
- Native controls (select, checkbox, number and file inputs, placeholders) are themed to match in both themes.

* Two more styles, built in step 2. **Toggle:** joined segments with the chosen one filled in ink, for the view toggles, the theme switch and the kitchen picker. **Row:** a whole row you can press, for Plan rows, step rows and food cards.
* Primary is one per container: the page itself, and each box, sheet or editor. It also covers “Download”, “Done” in the step editor, and the “Keep…” button in a confirm box, which comes first. “Start cooking” is secondary while the broken box or Placido’s proposal is showing.
* Pressed: buttons and toggles turn to an ink fill, quiet text turns deeper pink, and rows and ticks take the darker custard.
* Radii are 10 (control), 16 (card) and 20 (sheet). Borders are 1 (dividers), 2 (controls and fields) and 3 (cards and sheets).
* Fields have a tinted fill and a 2px underline in the edge colour. Placeholders are muted and italic.

- Disabled: a solid 2px outline in the pale line colour, muted text and no fill. A disabled add keeps its dashes. Dashes otherwise always mean “add”.
- In cook mode, the pages toggle and “Key” sit in the now column. Nothing may cover a row or a tick.

**Which side a button goes,** decided on 30 December (issue 73).

- The button that goes ahead is on the right: “Done”, “Make it so”, “It’s today”, and the button that makes a new shelf setup. The one that cancels, puts off or removes is to its left. In the confirm boxes that means “Keep…” on the left and “Remove” on the right, as they were.
- In the Food editor, “✕ Remove …” is at the left end of the foot and “Done” at the right end.
- “Make it so” is the button on Placido’s fix everywhere, cook mode included. Its two buttons are as wide as their words need, so that it stays on one line.

### Spacing and layout

- One spacing scale: 4, 8, 16, 24.
- Three corner radii: control, card, sheet.
- One gutter per page, and the header lines up with it. Plan is full width with a 20px gutter; Food and Kitchen keep the 1200px column.
- The time column on Plan is one straight edge: every row keeps its tick slot.

## Behaviour decisions

- **"Order by oven" becomes lanes on Plan:** each oven is drawn from the inside, to scale. See Plan page below. It replaces the right-hand side of [C · Jobs and lanes](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-Lanes).
- **Oven on, oven off and wash-up rows are tickable,** and a late one raises "? late" like any other job.
- **Placido's fix is previewed before it is applied** and can be undone after. It moves only steps that have not started: never one that is ticked, and never one assumed to have happened.
- **No passwords, names or email addresses.** Changed on 29 December: plans will save online, encrypted. See “Saving online and sharing” below. Until that is built, a plan moves from laptop to iPad as a downloaded file, loaded inside the Home Screen app, and the app prompts for Add to Home Screen. The app shows when the plan was last backed up.
- **Unreadable saved data is announced,** with a way to download the unreadable copy. The app never falls back to the starter plan in silence.
- **A rehearsal is loud:** the solid pink "REHEARSAL" tag in cook mode and an equivalent on Plan.

### When a step finishes early

Decided on 30 December (issue 85).

- **Only a rest moves up.** When someone says a step has finished before the plan expected, a rest that comes straight after it starts then. A rest that is itself ticked “Going” early starts then too, because the step before it must be over. Either way it lasts until it was due to end, and never less than its own minutes. A rest that starts on time or late is unchanged, and every other step keeps its time.
- **Resting too long.** If the last step of a part or of the finishing steps now starts so early that the food would wait longer than it “can sit for”, by 5 minutes or more, it is “Check this”, in the words already used for food that is ready too soon.
- **It holds still after that.** Moving the meal later, by hand or by Placido’s fix, doesn’t lengthen or restart a rest that has begun. Moving it earlier brings the end of a lengthened rest forward with it. Undoing Placido’s fix puts the end back.
- **Not included:** an estimate made while the step is still going (issue 87). Decided on 31 December: see “Setting a finish time” below.

**Decided on 2 January 2027,** from cooking the example through.

- **Ticking a step Finished starts the rest after it.** The rest becomes “Going” from that moment, unless someone has already said something about it. One Undo takes back both. “All went to plan” doesn’t do this, and nor does a step that is only assumed finished.
- **A rest that opens “Finish and serve” counts as straight after** the food’s last part. It starts when someone says that the last of the parts has finished.
- **Waiting too long is said again when the meal moves later.** The rest keeps its end. If the food will then have waited for 5 minutes or more past its rest and what it “can sit for”, “Check this” comes back for it, whatever Placido asked or was told before.
- **A food that is out is not late any more.** “Won’t be ready” goes once the food’s last step is ticked Finished, and Placido never offers to serve a course at a time that has passed.
- **Undoing his fix gives back what the cook had said,** “Not started” included, unless someone has ticked that job since.

### Setting a finish time

Decided on 31 December (issue 87). This is the estimate made while a step is still going. The cook sets it by hand. The oven probe will set the same time later, and that is not built yet. References: [Set finish time](https://claude.ai/artifact/DULiFx7PZTNrjcDvDZw3wE#artboard-Finish), [Early roast: four cases](https://claude.ai/artifact/DULiFx7PZTNrjcDvDZw3wE#artboard-Early) and, for the bar, option B on [On the timeline](https://claude.ai/artifact/DULiFx7PZTNrjcDvDZw3wE#artboard-Timeline).

- **Words for times, everywhere.** “Ready at 13:30” is the plan’s time. “Ready at about 13:05” is an estimate.
- **Which steps.** An oven step that is Going, ticked or not confirmed. No other kind of step has a finish time yet. A first tap on a step that is not confirmed confirms it as Going.
- **The control.** “Set finish time to”, then “− 5 mins”, the time in mono, and “+ 5 mins”. It starts on the plan’s time. The line under it reads “As planned”, “Planned 13:30 · 25 mins early” or “Planned 13:30 · 15 mins late”, and updates on every tap. It never goes earlier than now: “− 5 mins” is switched off when it would. A time put back to the plan’s own is no finish time. The buttons say what the cook is setting; nothing else in the plan moves when they are tapped.
- **In the now column.** An “In the oven” block above Next, with a card for each oven step under way that takes 60 minutes or more: at most two, the one that finishes first on top. Each card has the step’s title, the control and its line.
- **When the column is full,** the queue gives way first, down to one card, then the oven and wash-up line, then the “In the oven” cards from the second, then the last queue card. The full Next card always shows.
- **On the row.** An oven step under way reads “Started 10:30 · ready at 13:30”. Once a time is set it reads “Started 10:30 · ready at about 13:05 · planned 13:30”. A tap on that time opens the same control at the foot of the timeline, as a tap on “Started” does. With a finish time set, the row leaves out the oven and shelf, and “planned 13:30” goes on a second line where there isn’t room. A row that is late or broken says what is wrong and has no link; its sheet has the link. On Plan the row has the words only, and the link is in the step’s sheet. At the foot, the control takes the place of the “when” and Undo lines: a tap on it ends a pending Undo, and a tick closes it. The ready time’s tap area is 44px tall on the iPad once a finish time is set, reaching 5px into the row below and never over that row’s title. Before a finish time is set it is 35px, and on a phone about 25px. The “Started” time’s tap area takes the same shape: none of it is on a title (issue 108, decided on 2 January). Rows don’t slide into place when cook mode is arrived at from another page. Both decided on 1 January.
- **On the timeline.** The bar ends at the finish time. Where that is earlier than planned, the rest of the planned bar stays as a pale ghost. The Key says “Pale end of a bar: planned until here, now ready sooner”.
- **What follows without asking.** The step’s own end, the row that takes it out, its oven’s rows after it, and the start of a rest straight after it, as under “When a step finishes early”. No other step moves. For a finish time earlier than planned, no other step changes oven, shelf or kit either.
- **A finish time later than planned** that the food can’t absorb makes the food late in the usual way: the broken box and “Placido, please fix this!”. A later time behaves in every way as a step that runs over, so Placido may choose another oven, shelf or kit for steps that haven’t begun, as he does today.
- **Ticking the step Finished** ends the estimate: what really happened takes over. If the finish time’s minute passes with no tick, the step is taken to have come out then, not confirmed.

### A roast that will be ready early

Decided on 31 December (issue 87). Reference: [Early roast: four cases](https://claude.ai/artifact/DULiFx7PZTNrjcDvDZw3wE#artboard-Early).

- **When Placido asks.** A finish time at least 15 minutes earlier than planned, on an oven step with only resting left after it in its part. He waits until 8 seconds after the last tap. Under 15 minutes the rest takes it up and nothing is asked.
- **Where.** His bubble, in the status slot, under the broken box and his fix when either is showing.
- **What he says first.** “The turkey will be ready at about 13:05, 25 mins early.” Then the facts: “It was planned to rest for 45 mins, and in theory holds for up to 60 mins.” Planned is the time from the step’s end to when the food is needed. The most is its resting minutes plus what it “can sit for”. A food with no resting step says “sit” in place of “rest”.
- **The answers** are buttons, each with a title and a line. None is pink: every answer is fine, and Placido doesn’t push one.
  1. “Rest the turkey for longer than ideal”: “Still serve at 14:30. Turkey rests for 70 mins instead of 45.” Where the longer rest is within the most it holds, the title is “Rest the turkey for longer”.
  2. “Serve 10 mins earlier”: “Serve at 14:20. Turkey rests for 60 mins instead of 45. 17 other steps move 10 mins sooner.” This is the smallest move that brings the rest back to the most it holds. It is offered only when the longer rest would pass that, the move is 10 minutes or more, and it is at least 10 minutes short of the third answer.
  3. “Serve 25 mins earlier”: “Serve at 14:05. Turkey rests for 45 mins as planned. 17 other steps move 25 mins sooner.”
- **Only answers that can happen.** Serving moves earlier under the rules of his fix: steps under way keep their times and nothing lands in the past. Where serving can move only part of the way, the largest move that works takes the third answer’s place, and the facts add “Other steps can move 10 mins earlier at most.” That swap is made at the first asking only; afterwards an answer that can no longer happen drops out. Where it can’t move at all, he tells and doesn’t ask: “Other steps can’t be moved earlier, so the turkey will need to rest for 70 mins rather than 45 mins, which is longer than the ideal maximum of 60 mins.”, with “OK”. The last clause is left off when the rest is within the most it holds.
- **“Decide later”** is a link under the answers, with a line: “Stays as the first answer for now. I’ll ask again at 12:50, the last chance to serve 25 mins earlier.” Not answering at all is the same as “Decide later”.
- **He asks again** five minutes before the largest answer would be lost: “Last chance to serve 25 mins earlier.”, with the same facts and answers. Its “Decide later” line reads “The 25 mins answer goes. I’ll ask again at 13:05, the last chance to serve 10 mins earlier.” An answer that can no longer happen drops out. With no serving answer left he doesn’t ask again, and the roast rests for longer. He never asks again about an answer that isn’t on offer. If the first asking is already inside those five minutes, it has the “Last chance” headline.
- **After an answer.** “Rest … for longer” moves nothing and closes the question. A serving answer moves the plan as his fix does, with the same Undo, and moved rows say “Was 14:30” while Undo shows. There is no preview before the answer, because three answers can’t share one: their lines say what moves.
- **A new question** comes only if the finish time later moves 10 minutes or more from the one he asked about, once his question has been put off or answered. While it is open and unanswered, his bubble follows every change to the time.
- **“Check this” stays quiet.** Once Placido has asked about a food, or is about to, “Resting too long” is not raised for it, whether his question is open, put off or answered: his bubble says it. That covers the 8 seconds before he asks. Where he doesn’t ask, as on Plan, it is raised as before.
- **Not included:** an oven step with more cooking after it in its part, which shows its estimate while Placido asks nothing; steps that aren’t in an oven; the probe.

**Decided on 2 January 2027.**

- **He keeps his word about asking again,** also when the roast is out and resting by then.
- **Each serving answer is tried through the whole plan first.** Its line counts every step that moves and by how much, and says if it leaves more by-hand jobs at once than there are cooks. It is still offered.
- **A reminder that falls after its step’s new finish time stays in the list,** at its own time, marked “Check this”. What is needed for that reminder is needed at the reminder’s time, not at the step’s start.

**With the probe, later.** The probe fills in the same time, in the same places. Reference: [Later, with the probe](https://claude.ai/artifact/DULiFx7PZTNrjcDvDZw3wE#artboard-Probe). It aims at the take-out temperature, at the lower edge of the range for the chosen doneness. Its five states read: “Ready at 13:30, as planned” while it is too early to say; “Ready at about 13:05” with “Between 12:55 and 13:20 · about 25 mins early”; “Ready at 13:04 to 13:08” with “Planned 13:30 · about 25 mins early”; “Take it out now”, which keeps “About 25 mins early”; and, when readings stop, “No reading for 4 mins. Last reading 52° at 12:36, about 25 mins ahead. Back to the plan: 13:30, but could be 13:05.”

**Boards on the “ready at about” canvas that are superseded:** 1 (B was chosen, with A’s line on the row), 2 (B was chosen), 3, 5 (B was chosen) and 6 (C was chosen). Boards 7 and 8 carry the settled wording.

### Shelf setups

Decided on 18 December. Shelves can move during a cook.

- **Each oven has one or more shelf setups.** A setup has a name, a line saying how to set it, and its own shelves, each with its headroom and whether it crisps. An oven with one setup behaves as it always has. Racks are not counted: Placido assumes any oven can be in any of its setups whatever the other ovens are doing, so a kitchen should only list setups its racks allow together.
- **The same shelf in two setups.** Within one oven, a shelf with the same name in two setups is in the same place in both. Food on it stays in while the other shelves move, if it fits the headroom in both. A shelf that moves must be empty first.
- **Placido chooses the setup** and may change it during the plan. He moves shelves when the plan is clearly better for it: to avoid a clash, a compromise temperature, a crisping miss, or food crowded onto shared shelves twice over. He prefers plans with fewer moves, and plans that leave at least 2 minutes for each move.
- **Rows.** Before an oven with more than one setup is first turned on, a row says how to set it: “Bottom oven: set the shelves to tall below”. A later change reads “Bottom oven: move the shelves to two shelves”, due when the last food that can’t stay comes out. The detail says what it is for, then gives the setup’s own line: “Before Roast potatoes go in at 13:10. Upper rack on the middle runner.” At the same time as a temperature change in the same oven, the shelves row comes first.
- **Ticks.** Each of these rows has a tick. Left unticked, it is not confirmed and assumed finished, like turning an oven on. If Placido re-plans to a different setup, the new row comes back unticked.
- **Mark.** Drawn like a temperature change: the thin purple line.
- **Less than 2 minutes to move the shelves** between one food coming out and the next going in is flagged “Check this”. Setting the shelves, or moving them in an oven that has been off, takes no time: that row is due at the same minute as “turn on” or “turn the grill on”, and comes first. Changed on 27 December (issue 57): both were 5 minutes.
- **Kitchen** gets a plain way to edit setups for now. Its layout is drawn with the rest of the Kitchen step, which must also make it plain which shelves stay put between setups: for now that rests on shelves sharing a name.
- **Maximum temperature.** Each oven can have a maximum, as its own dial reads. Placido never puts a hotter step in it.

**A new shelf’s name.** Shelves with the same name in two setups are the same place, so a new shelf never takes a name its oven already has: “Shelf”, then “Shelf 2”, “Shelf 3”. A shelf marked as staying put keeps its name in the new setup. Shelves already in a saved kitchen are not renamed. Decided on 31 December.

**Removing a shelf** gives its headroom to the shelf below it, so that the picture still adds up. Decided on 2 January 2027.

### Grill and microwave

Decided on 18 December. Grill and microwave are two more kinds of step, both in an oven. They are built after shelf setups.

- **Each oven says what it can do:** roast (fan or conventional), grill and microwave, in any mix, with the microwave’s watts.
- **A grill step** is like an oven step with no temperature. Placido picks an oven that grills, a tin or tray, and the shelf that puts the food closest to the element. That is always the top shelf of a setup, the one with nothing above it, and of those the one with the least headroom the food fits under. He will move the shelves to bring the food about 6cm or more closer, but not in a rush.
- **While an oven grills,** nothing in it roasts or microwaves. Two grill steps can share a shelf if their trays fit.
- **A microwave step** takes the whole oven for its length and uses no tin.
- **Which microwave.** Placido picks whichever is free and prefers one that has not just been roasting. A step can be pinned to one when the power matters. The row shows the power: “Top oven · 800 W”.
- **Rows.** “Top oven: turn the grill on” comes 5 minutes before. After a grill or microwave step the oven counts as off for roasting, so the next roast gets its usual turn-on row, no earlier than that step ends. Too little time to heat is flagged “Check this”. An oven that has been roasting is turned off as usual before a microwave step; before a grill step, turning the grill on is the switch.
- **Bars.** Both are purple. Grill is a purple outline with the top half solid and the rest pale. Microwave is upright pulses riding a gentle wave: 8px wide, 4px apart, 22px tall in a 28px bar, moving 3px up and down, whole pulses only. A bar too short for three of those uses pulses half as wide and half as far apart, so a 5-minute step still shows a wave. Reference: option B on [Grill and microwave bars: B was chosen](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-BarsGrillMicrowave).
- **Not included:** microwave and oven heat together on one dish.

### Hob zones and pans

Decided on 27 December. Nothing new is drawn: the hob group in the step editor copies the oven group.

- **Placido chooses the hob zone.** “Which zone” on a hob step starts with “Placido decides”, in the same words as for ovens, and a new hob step starts on it. There is no “Choose…”. A zone chosen by hand is a pin: he places those steps first and never moves them.
- **His rules for zones:**
  - Never two steps on one zone at once. A bridge counts as both of its zones.
  - He never chooses a bridge. A step that needs one is set to it by hand.
  - Back-to-back hob steps of one part stay on one zone and in one pan: the pan doesn’t move.
  - A step that has begun stays where it is.
  - When the plan is worked out again, a step keeps the zone and pan it had unless it has to move.
  - Otherwise he takes the first free zone in the order Kitchen lists them.
- **He knows nothing else about a zone:** not its power, not its size. A step that needs a particular zone, such as sprouts on the high-power one, is set to it by hand.
- **Plans made before this.** When one is loaded, every hob step becomes “Placido decides” and stays on the zone it had unless that clashes. A step on a bridge stays set by hand. A step set to a zone its kitchen doesn’t have is Placido’s to place.
- **Placido chooses the saucepan.** “Cooks in” on a hob step offers “Nothing”, “Placido decides”, and each pan, frying pan and casserole by name. “Placido decides” shows “At least”: small, medium or large. He takes the smallest free pan that is big enough, prefers a clean pan to one that needs washing, and keeps the pan he chose before unless it has to change, as he does with tins. A new hob step starts on “Nothing”, unless it comes straight after a hob step: then it starts with that step’s choice, “Placido decides” and its “At least” included (issue 60). Steps in plans made before this keep what they have.
- **A pan is a “Pan” or a “Frying pan”** in Kitchen’s Type list. Placido only ever chooses a “Pan”. A frying pan or a casserole is set on the step by hand.
- **When nothing is free,** the plan is broken, and the issue names the step and the time: no zone is free, or no pan big enough is free.
- **How it shows.** A result line under the hob fields: “Goes on: Top left, in the medium saucepan”. Everywhere else the names of the zone and the pan show as they did, with no mark for who chose them.
- **Not yet:** a zone’s power or size, reordering zones on Kitchen, changing a zone from a sheet mid-cook, and Placido choosing a frying pan.

### Food page

Decided on 23 December. References: [Food page](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-FoodPage), [card just opened](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-FoodCardOpen), [a step open](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-FoodCardStep), [the part itself open](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-FoodCardAbout).

- **Parts are tabs joined to their panel.** The chosen tab and the panel share the tinted fill and one 3px ink outline. Tabs are their own look, outside the six control styles, like ticks and menu links. A tab has an outlined number, the part’s name, its times and a small mark for each step. Finishing steps are the last tab, marked LAST. “+ Add a part” follows the tabs.
- **A food with one part has no tabs,** only the panel, unless it has finishing steps. “+ Add a part” gives it a second part: the steps it has become its first part, and the new, empty part opens with the cursor in its name. “+ Add a finishing step” gives it its first finishing step. Changed on 28 December (issue 62): the button said “+ Split into parts” and opened the first part’s name.
- **A card opens on its steps,** one full-width row each, with “About the …” first. Opening a step or About narrows the rows to a column on the left and puts the editor on the right, joined to its row. “Done” goes back to the full-width rows. Below 900px wide the editor opens under its row instead, and the tabs scroll sideways.
- **The step editor** is headed with the step and the part: “Step 1 of the chestnuts: Roast”. Its fields are in groups: What, Oven or Hob, and Kit. A group with nothing in it is left out. “Goes in” is a result line under the fields, and “Goes on” is a hob step’s.
- **Names are edited in place.** An editable name has a solid 2px underline in the edge colour, like a field. It is never dashed, because dashed means add.
- **Everything can be reordered** with arrow buttons on the open food, part or step. A step stays within its part, and finishing steps stay last. An arrow with nowhere to go is disabled.
- **Undo changes** puts an open step or part back to how it was when it was opened.
- **One dish through a part.** Food stays in its dish from one step to the next. A step that follows one cooked in a tin, tray, dish or casserole can say “Same dish as step 3”, and new steps start that way. Steps already in a saved plan change to it when the plan is loaded, wherever one dish suits both steps. Using a dish again within one part is not a wash-up.
- **Placido’s verdict** is his bubble at the top, in the first person. It names each pinned step as a link and offers “Unpin it and let me choose”.
- **The food’s own details** (course, serve in, recipe link, notes) are one row under its name.
- **Table and drinks jobs** are a table, with a picker for the course each job is for.

* **“+ Add a food” is at the foot of the menu as well as the top,** always, however long the menu is. Decided on 27 December (issue 59).

**Removing and naming a part,** decided on 30 December (issues 75 and 81).

- “✕ Remove this part” is at the foot of every part’s steps, not only in its About. “Finish and serve” has “✕ Remove the finishing steps” in the same place. Both are on the left, straight after “+ Add a step”, and the food’s own removal is on the right, so that one isn’t taken for the other. A food’s only part has neither: the food itself is removed.
- A tap on the “About the …” title in a part’s editor puts the cursor in its Name, with the name selected.

### A part needed for another part

Decided on 27 December (issue 58). Reference: [Needed for](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-NeededFor).

- **A part says what it is needed for.** “Needed for” on a part’s About offers “Serving”, each step of the food’s other parts, and each of those steps’ reminders: “Ham: roast, at Glaze”. A food with one part has no such field.
- **The part is timed backwards from that moment** instead of from serving. “Required this many mins before” and “Can sit for” count from that moment. A reminder that repeats means its first time.
- **The same food only.** A part can’t be needed for a step of another food.
- **If the step, the reminder or its part goes,** the part is needed for serving again. The question asked before removing it says so: “The glaze will be needed for serving instead.” “Undo changes” in a step’s editor puts back a “needed for” that removing a reminder there took away. Decided on 29 December.
- **Running late.** A part that won’t be ready for its moment is flagged “Check this”, and the line names what it is needed for. Nothing else moves, and the food is not late because of it.
- **In cook mode,** what is at stake for such a part counts to its own moment, not to serving: “If it hasn’t started, there’s 12 mins before the ham needs it.”
- **Not yet:** a step that waits for something in another food, such as gravy that needs the ham’s juices.

* **The late card keeps saying what it is late for,** once the job has been answered “Not started”: “Should have started 15:00. It will be 20 mins late for the sticky marmalade ham.” Both sentences are kept whole; on a short screen the column scrolls. Decided on 30 December (issue 96).

**The part follows its step.** When a step that “can start early” is planned sooner to fit the cooks there are, a part needed for it, or for one of its reminders, moves sooner with it, and so does any part needed for that part. Steps that have begun stay where they are. Decided on 31 December (issue 97).

### Kitchen page

Decided on 23 December. References: [Kitchen](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-KitchenPage) and [Adding a shelf setup](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-KitchenAddSetup).

- **Kitchens are tabs** joined to one panel, like parts on Food. A tab says which plans cook there: “Christmas dinner cooks here”.
- **An oven is a card** that folds. Folded, it shows a small picture of each of its shelf setups.
- **A shelf setup is a picture of the inside of the oven, to scale.** A shelf is a line and its headroom is the space above it, measured down from the top. A shelf with the same name in every setup is a thick ink line at the foot of its space, drawn at one height in all of them, and is labelled “Stays put”. The others are purple lines, labelled “Moves”. A shelf with the same name in some setups but not all is drawn at one height in those setups too, and its label names them: “Same place in Two shelves”. The labels are plain words, not buttons.
- **The pictures are the tabs** for a table of that setup’s shelves: order, name, headroom, crisps well, stays put or moves, and what fits. Where the tabs and “+ Add a shelf setup” don’t fit on one line, the button goes under the table, so it is never scrolled out of sight.
- **What fits** gives whichever list is shorter: “Only QZ 90 medium”, or “Everything but WX 50 cast iron, which is too big for this oven”.
- **Adding a setup** asks which shelves stay exactly where they are, and starts with only those.
- **Shelves can be reordered.** The top one comes first, because that is the one under the grill. A new shelf goes in at the top and takes half the headroom of the shelf that was first, so the picture still adds up.
- **Tables** have one header row and rows of about 52px. In a table, a remove is a bare “✕” at the end of the row, and the confirm box names what is going.
- **Kit is one list shared by every kitchen,** and the page says so. Each piece says which of this kitchen’s ovens it fits. A piece that fits no oven, or a shelf that nothing fits on, has the “?” badge.
- **Two entries for the same tin** are asked about in a pale yellow band: “Make them one” or “They’re two”. Making them one asks which measurements are right when they differ. Saying they’re two gives the second a name of its own.
- **A place on the hob is a “zone”** everywhere in the app.

### Plan page

Decided on 23 December. References: [Plan by oven](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-PlanLanesInside) and [Plan by time](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-PlanByTime).

- **Next lines stay across the top.** Only cook mode has the now column. Any-time jobs join “Could do”.
- **Order by oven draws the inside of each oven, to scale,** with time running across. Shelves are lines at their real heights and food sits on them, as tall as the food or its tin, whichever is taller. Two foods on one shelf at once are drawn one above the other in that shelf’s space, the first in at the bottom, each at its own height. If they are too tall for that, they share the space equally. The space is pale purple while the oven is on, and the shelf lines are drawn from when it comes on. When the shelves move, the lines stop, a gap says “Move the shelves”, and they start again at their new heights under the new setup’s name. A caption above each oven says what changes and when: “Two shelves · 200°C”, “grill”, “off”. While the oven heats up, the top edge of its space is thick. A shelf that stays put runs straight through the gap, and so does food on it.
- **An oven with one setup of one shelf** is not to scale: its lane is as tall as what goes in it.
- **Below the ovens** come one lane for each hob zone, with bridged zones side by side and one bar across both, and then “By hand”, with as many lines as there are jobs at once. Table jobs and wash-ups are in By hand. Resting steps have lines of their own under it. A step with nowhere to go is listed above the ovens as an ordinary row.
- **Food is named inside its bar,** or beside it when the bar is too short. Every bar opens a sheet for its step or job. A sheet starts with its row as Order by time draws it: tick, time, name and detail. Lanes have no ticks of their own. A bar that is late, broken or flagged “Check this” always shows its badge, with its name or alone. A bar is drawn to scale, and its tap area is never under 44px tall. Tapping an oven’s lane anywhere else opens a sheet of that oven’s shelf and heat jobs, each with its tick.
- **The Key docks** as a column on the right and the timeline narrows to make room.
- **The rehearsal bar** has a 34px thumb, the start and end times at its ends, and buttons to go 5 minutes back or on.
- **“Start cooking” is secondary until the plan has a date,** with “Date” beside the plan’s name. The date is edited in place, like a name.
- **Axis labels and flags** never overlap or run off the edge.

### First visit, and Save

Decided on 23 December. References: [First visit](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-FirstRun) and [Back up and restore](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-BackUp).

- **The first visit** has the full logo with the tagline large, then Placido’s bubble with three numbered links, “Load a saved plan” and “Look at an example”. On an iPad in a browser tab it says to add the app to the Home Screen first, until plans save online. It shows when the app is opened and nothing has been touched: there is only the starter plan and kitchen. “Look at an example” adds the Christmas example and opens its plan.
- **“Save and load” becomes “Save”,** a page of its own, with the same name in the menu. It has three blocks: Keep a copy, Bring a copy back, Start again. Keep a copy says when the last copy was made and which plans have changed since. Choosing a file brings its plans in straight away, because nothing already here changes. The Christmas example can be added from Bring a copy back, by a link in a sentence: the one add that is not a dashed button. Saved data that can’t be read can be downloaded from Save, and removed there after asking. The version is in the footer only. Both ways of starting over ask first.

### Saving online and sharing

Decided on 29 December and not built yet. This replaces “No accounts” and “No share link”. Until a part of it is built, the app goes on working as it does now. The reasons, risks and user flows are in [Saving, sharing and privacy](https://claude.ai/artifact/4nr5LPBZpHi6JKqH3pMeNx). Where the two differ, this page wins.

- **Plans save online, and the server can’t read them.** Plans, kitchens and kit are encrypted on the owner’s device with the browser’s own encryption, and the key is never sent. Nothing home-made, and no code loaded from other companies.
- **No personal details.** No passwords, names, email addresses, analytics or adverts. The server still sees a random account number, and the size and time of each save.
- **People get in with a passkey:** a face, a fingerprint or a PIN. A spare key, kept by the owner, gets them back in if every device is lost, and is the way in on a device that can’t unlock with a passkey. The Save page keeps reminding until the spare key has been kept somewhere.
- **“Add a device”** shows a code on a device that is already unlocked. The new device scans it and has the plan, even mid-cook. “Remove a device” locks a lost one out, and says that it can’t wipe what is already on it.
- **Helping with a meal takes one link and no account.** The link is the same for everyone helping. It opens that meal’s job names, times and ticks, and never kitchens, kit or other meals. The cook chooses whether people can tick jobs or only look. It ends a week after the meal, or as soon as the cook stops sharing.
- **The helpers’ page is the one exception to “No job board”.** Ticks stay anonymous. Starting a job shows it as Going, so nobody else does the same one, and never says who.
- **Saving online needs an invite from Helen.** Each invite works once. Invites are built when somebody asks to plan a meal of their own.
- **Everything can end.** “Delete everything online” works at once and offers a download first.
- **The app still works without the server.** Every device keeps its own copy, so a cook carries on without Wi-Fi. Downloading and loading a copy stays.
- **Nothing is overwritten in silence.** If a plan changed on two devices, the app asks which to keep. The last 10 saves are kept.
- **An ordinary web page on every device.** Once plans save online, the advice to add the app to the Home Screen goes.
- **The app moves to its own address on deckofpandas.com** before the first passkey is made, because a passkey works only at the address it was made at. The app warns people to download their plans before the move.
- **The server is one small Cloudflare Worker,** with a separate store for each person and each shared meal. The app itself stays a static site with no framework, published by hand.

Build order: the passkey test on each device; the address, saving online, the spare key and meal links; passkeys and “Add a device”; invites. The Save page and the sharing screens need drawing again before they are built, because the first drawings came before passkeys and the spare key.

Still to decide:

- [ ] The exact address. Suggested: placid.deckofpandas.com.
- [ ] The helpers’ page: A, B or C on [the sharing canvas](https://claude.ai/artifact/Cr1TmPhBQjGuzKbzJzqX7o). Suggested: B, spare hands first.
- [ ] Whether helpers see which oven a job uses. Suggested: no.
- [ ] Whether people without an invite can still plan on their own device. Suggested: yes, as now.

### Header

Decided on 23 December. One line, 60px tall: his face, then MISE EN and placid side by side, with no tagline. The tagline belongs to the first visit. Under 600px wide the tabs go on a line of their own. Reference: [the middle one here](https://claude.ai/artifact/JyHjotYcWDbxJ6rVxSMoLY#artboard-HeaderOptions).

### Unchanged from the brief

- No names or "who's doing what"; ticks are anonymous.
- No job board, run sheet, packing list or shopping list. The one exception is the helpers’ page, decided on 29 December.
- No red, no green.

## Still open

Answered from the code (docs/review-answers.md):

- A tap on a stop puts the job in that state: Not started, Going or Finished. Nothing cycles.
- Placido's fix already leaves ticked steps alone. What moved in the review's example was assumed, not ticked.
- There is one bold typeface. The "second face" was an artefact of single-density screenshots.

Raised by the code, and decided on 16 December:

- **Unticked steps on the real day.** A step whose time has passed with no tick is treated as having happened, and flagged yellow as "? not confirmed". The plan is not rebuilt around it until someone says "Not started".
- **Catching up.** The “To confirm” group’s button, “All 4 went to plan”, confirms every job in the group at its planned times. Ticking a step also settles the earlier steps of the same part.
- **Laptop to iPad.** Changed on 29 December: plans will save online and a meal will have a link to share, so this holds only until those are built. A downloaded file is loaded inside the Home Screen app, and loading adds its plans without replacing the rest. The Home Screen app is the one place plans live on the iPad. Checked on the iPad on 17 December: the app was added from Chrome, which is the only browser used there, it started with its own empty storage as expected, and a file downloaded in Chrome loaded into it. The app keeps the screen awake, ticks are easy to hit and feel instant, and time fields show no seconds.
- **Times in sentences.** Standalone times are mono now; times inside sentences follow in the Plan details step.
- **Build order.** Small fixes, tick and fix logic, tokens, status and cook mode were all built by 18 December. Work carries on before Christmas with shelves that can move mid-cook, then Food, Kitchen and Plan details. The freeze is the end of Wednesday 23 December: after it, only fixes from rehearsals.

* **Started but not finished.** A step ticked as started and never ticked as finished is treated as finished on time and flagged "? not confirmed". It runs over only when someone says "Still going".
* **What holds still.** A ticked or unconfirmed step never moves, whether the plan is moved by Placido's fix or by a serving time changed by hand.
* **Table jobs move with their course.** The course is worked out from the job's time for now. A picker on Food follows in the Food step.
* **Undo.** After a single tick it shows for 8 seconds. After "Everything up to now went to plan" it stays until the next tick or change to the plan. After Placido's fix it stays until the plan is edited, a serving time is changed or another fix is applied; a tick does not end it.
* **Loading a newer copy of a plan.** Both are kept. The loaded one is named with when it was loaded and has a "Switch to this plan" button. A loaded plan must come out exactly as it did where it was made, so kit of a different size is added beside the kit already here, not merged with it.

- **Kit that arrives with a loaded plan.** A loaded piece of kit that differs from the kit already here is used only by the plans it came with, and those plans do not use differing kit that was already here. Kitchen says which plans use it. Merging two entries for the same tin waits for the Kitchen step.
- **A step pushed into the past.** When a change to the plan, by hand or by Placido, puts a step that was not yet due into the past, that step is late and not started. Placido never proposes a fix that does this, and "Everything up to now went to plan" does not settle it.
- **Loading does not switch plans.** The plan that is open stays open; "Switch to this plan" opens a loaded one. An untouched starter plan gives way to the file.

Decided on 27 December, all built (issue 61):

- A step that is finished, or was started at another time, drops out of the check for more hands-on jobs than cooks.
- A step started early is drawn where it happened. Built: its bar is at its real time, and its row keeps the plan’s time.
- Two of the planner’s numbers stay as they are: the cost of changing an oven’s temperature within 10 minutes of food coming out, and the 15 minutes within which turning the grill on or off counts as the switch.

For later phases:

- [x] Header: one line, without the tagline.
- [x] Food: the open card as "D" on the canvas (parts as tabs joined to their panel, steps running down the left, a landscape editor on the right, names edited in place). Agreed on 23 December.
- [x] Kitchen: tables in place of one-line cards, pictures of the shelf setups, and a read-back of what fits each shelf. Agreed on 23 December.
- [x] Dark-theme values for every role above.

* [x] Cook mode, where the list starts: settled on 16 December. Finished rows fold into the top line wherever they sit. Changed on 26 December: rows not confirmed no longer fold, and sit in the “To confirm” group at the top of the list.

### Boards on the canvas that are superseded

Kept for reference only: A · Now column, B · Top band, the left half of C, Broken: three treatments (treatment 2 was chosen), Pink 1 to 3 (Pink 1 was chosen, then reworked as Jobs first), Jobs first: pink cards, all of C, Food cards A to C and the first drawings of D, Plan by oven B and C, and Kitchen B.

## Notes from cooking on Christmas Day 2026

Helen’s notes from using the app for the real meal. None of these is a decision unless it says so. Each needs options drawn before anything is built.

- **A step that was started before the app knew.** A step was already under way when it was added to its food mid-cook. There was no way to say it had started half an hour earlier, so the plan counted it from now and pushed serving back. Wanted: a way to say when a step really started.
- **Moving to the iPad mid-cook.** Not possible in a way that works during a cook. Helen raised keeping state somewhere and a login as worth considering, which reopens “no accounts, no share link”. Her family is keener to use the app than she expected. Decided on 29 December: see “Saving online and sharing”.
- **Jobs that can be done at any time, in cook mode.** They should be easy to see while cooking, so there is something to hand to a helper who is in the way.

* **What happened with the iPad move, as far as Helen could tell mid-cook.** Loading the file into Chrome on the iPad seemed to work. Deleting the Home Screen app and adding it again did not bring the plan into it. Not tested carefully. It fits what is already known: the Home Screen app keeps its own plans, apart from the Chrome tab’s, so a file has to be loaded inside the app itself.
