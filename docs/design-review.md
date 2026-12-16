# Mise en Placid: design and interaction review

Dec 15, 2026 @Helen

## Verdict

The idea and the flows hold up, and the timeline has a real visual grammar. The build is not yet ready to sit on the counter on the 25th. Three things stand between this MVP and that day.

1. **Cook mode is sized for a laptop.** Shrunk to a third, only the clock still reads. The next two jobs, the late chip and the fix button do not.
2. **"Broken" pink vanishes for the people it is meant to protect.** Under a protanopia simulation the pink "it's broken" box and the blue "here's a fix" box are nearly the same colour, and the fix button turns grey.
3. **The busiest moments show the least.** At 13:20 the first cook screen is nine finished rows and two under way; the late job is below the fold. Placido's fix then rewrites the day with no preview, no undo and no trace.

The rough edges you listed are all real, and they share one cause: there is no token layer yet. I measured about 17 text sizes, nine button and link styles, two pinks, three page gutters and five corner radii. Fixing those once, in the kitchen sink, will do more than any number of 20px nudges.

Suggested order of work:

1. Cook mode: its own type scale, finished rows folded away, clock in its own column.
2. The status system: one job per colour, "broken" carried by shape and lightness, symbols at badge size.
3. Safety on the day: bigger ticks, a visible undo, a fix you can preview and reverse, a warning when saving has stopped.
4. Tokens: type scale, spacing, one gutter, four button styles, times in mono everywhere.
5. Food and Kitchen density, then the first-run welcome.

Findings carry a confidence level. "High" means measured in the original pixels and checked a second time. Sizes in px are read from cap heights, so treat them as within a pixel or two.

## What looks great

- **The bars are coded by shape, not only colour.** Solid with in and out markers (oven), horizontal stripes (hob), pale outline (hands-on), diagonal hatch (resting), thin line (heating), dashes (wash, jobs). Every type survives both colour-blind simulations as a shape, in both themes. `plan-mid-rehearsal-key-1366-light.png`
- **The tick set needs no colour at all.** Empty ring, half disc, tick disc. `kitchen-sink-1366-light.png`
- **The Next strip says why, not just what.** "Wash the small roasting tin: out of Stuffing balls, needed for Pigs in blankets at 14:00" is the best line in the app. `cook-mid-rehearsal-1366-light.png`
- **Placido's proposal leads with the consequence in plain English.** "Serve the main at 14:50, not 14:30." `plan-gone-wrong-fix-proposal-1366-light.png`
- **The folded Food list is the best-looking screen.** Anton food names on cream cards read like a menu, with the issue symbol in the title. `food-folded-1366-light.png`
- **The two-level pinned header solves "which part am I in"** for 129px of screen. `food-cabbage-sticky-1366-light.png`
- **"Placido decides" with the outcome spelled out** ("Goes in: Double oven, upper shelf, enamel tray") is the right way to show an automatic choice. `food-step-editor-1366-light.png`
- **Dark theme is a proper retune,** not an inversion. Every state keeps its shape and the bars gain contrast.
- **The header is pixel-identical on every page,** and the Next strip and time axis stay pinned as the plan scrolls.
- **Small copy with a voice:** "Cooking somewhere else? Pack these." and "Microwave only: Placido never roasts in it." More of this.

Aesthetic opinion: custard, near-black ink and Anton is a distinctive combination, and the dashed "+ Add" buttons have real character. What is missing is the pink. In the light theme's chrome the brand colour is one 44×4px nav underline and the footer hearts. Elsewhere it appears only as the alarm button, the clock colon and thin oven-heating lines. For a "more is more" owner this is a restrained app.

The screenshot kit deserves a mention too. A component sheet with forced states plus a manifest made this review far more exact than most.

## Visual findings

Most important first. Colours are sampled from the light theme unless stated.

### V1. Cook mode is sized for a laptop, not a metre

- **Shots:** `cook-mid-rehearsal-1366-light.png`, `cook-gone-wrong-1366-light.png`, both dark versions.
- **Wrong:** At one-third size only the clock reads (digits 43px tall). Next-job titles are about 21px, row titles 18px, row detail 16px, and the "? late" chip is 65×20px. On that iPad 21px type is roughly 2mm tall, close to the limit of normal eyesight at a metre.
- **Sure:** High.
- **Fix:** Give cook mode its own scale. Next two jobs at 36–40px with mono times the same size. Late as a full-width yellow band with "? LATE" at about 32px. Row titles at 22px or more. Give "Could do now" a clear line of its own at about 24px, because it is a helper's way in. Move "Any time" to a quieter tier.

&#91;image: Three cook-mode screens at one-third size\]

Cook mode at one-third size. The clock reads; the jobs, the late chip and the words on the fix button do not.

### V2. "Broken" pink turns blue or grey for red-green colour-blind viewers

- **Shots:** `cook-gone-wrong-1366-light.png`, `plan-gone-wrong-fix-broken-1366-light.png`, `plan-gone-wrong-fix-proposal-1366-light.png`, the four `*-key-*` shots, all in both themes.
- **Wrong:** Status pink `#c4009a` against status blue `#1f5fbf` has a colour difference (ΔE) of 65 normally and 12 under protanopia. The two box fills (`#fde0ef`, `#dde8fb`) drop from 14 to 4.5, which is indistinguishable. The fix button `#ff2d78` becomes khaki or slate and looks disabled.
- **Also:** The clash ring around an oven bar has 1.08:1 contrast with the bar. The "!" glyphs that should back the colour up are 2–4px wide.
- **Sure:** High on the numbers (two independent runs agree). The simulation is full dichromacy; I have not tested with a person.
- **Fix:** Carry "broken" by lightness and shape. A solid ink block with custard text and a 24px "!" badge reads as "the black one" to everybody. Yellow and blue survive the simulation and can stay. Make each symbol a filled 20–24px shape, a different shape per status.

&#91;image: The broken box and the proposal box as designed and under two colour-blind simulations\]

Top row: the "it's broken" box. Bottom row: Placido's proposal. Under protanopia (right) both are pale blue boxes with a blue border, and the fix button is grey.

### V3. Status colours are not reserved for status, and there are two pinks

- **Shots:** every Plan and Food shot; `kitchen-sink-1366-light.png`.
- **Wrong:** Each status hue does several unrelated jobs, so "yellow means worth a look" cannot be learned. Text and lines use magenta `#c4009a`; fills use Rhubarb `#ff2d78`. Dark theme adds a third pink.
- **Sure:** High.
- **Fix:** One job per colour, as below. The shapes already tell the bar types apart, so the hues are free to be reassigned.

| Colour | Jobs today | Suggested |
| --- | --- | --- |
| Pink | Nav underline, fix button, clock colon, "broken", clash ring, oven-heating bar, serve dot, served line, finishing-card stripe, tagline, "(rehearsal)" | Brand and action: primary buttons, serving moments, Placido's voice. One pink for fills (`#ff2d78`), one deeper for text and lines (try `#c2185b`, 5.3:1 on custard) |
| Yellow | Late, worth a look, resting hatch, table-and-drinks outline, reminder rule | Status only. Resting and jobs become ink hatch and ink dashes |
| Blue | Fine, under way, now line, proposal box, wash-kit bar, Placido, focus ring | Status and "now". Wash becomes an ink outline with its own dash |
| Purple | Oven bar, part stripe and badge (Food), oven card stripe (Kitchen), add-link underline | Ovens only, everywhere |

Opinion: "pink is my brand" and "pink means broken" are pulling against each other. The primary button class is already called `.btn.pink` and renders black, so the only pink button in the app is the alarm. I would let pink be the happy colour and give "broken" the ink block from V2, with a pink badge as its accent.

### V4. The clock sits on top of the fix box

- **Shots:** `cook-gone-wrong-1366-light.png`, `cook-gone-wrong-1024-light.png`, both dark versions.
- **Wrong:** The clock (x 1175–1344, y 16–84) lies wholly inside the alert box (x 20–1345, y 16–130). The box border cuts through the digits, and the pink colon drops to 2.9:1 on the pink fill. A longer alert sentence would run under the clock.
- **Sure:** High.
- **Fix:** Give the clock its own right-hand column in cook mode. The alert and Next strip fill the rest.

### V5. Too many type sizes, and two different bold faces

- **Shots:** `kitchen-sink-1366-light.png`, `food-cabbage-open-1366-light.png`, `plan-mid-rehearsal-1366-light.png`.
- **Wrong:** About 17 sizes are in use. Near-duplicates doing one job: mono times at 23 and 24px; supporting text at 15, 16 and 18px; bold headings at about 18, 20 and 21px. One Plan row carries five sizes.
- **Also:** Anton at one size (cap height 35px) is the page title, "Kit", "Kit used" and every open food title, while folded food titles are smaller (29–30px). A 15-food menu shows 16 page-title-sized headings.
- **Also:** Section headings, Next-strip titles, sheet titles and name fields are set in a wider bold face than row titles. The sheet title "Turkey" and the row title "Turkey" are visibly different fonts.
- **Sure:** High that the duplicates and the second face exist. Medium on exact px. I cannot name the second face from pixels.
- **Fix:** A five-step scale shared by sans and mono, plus a separate cook scale. Check the font stack: my guess is two Atkinson families, or one weight falling back.

| Step | Size | Used for |
| --- | --- | --- |
| Display | Anton 44 | Page title only |
| Title | Anton 28 | Food cards (folded and open), Kit, Kit used |
| Heading | Bold 20 | Section headings, sheet titles, Next-strip titles on Plan |
| Body | 17 | Row titles (bold), body text, buttons, field values |
| Small | 14 | Field labels, row detail, status lines, axis |
| Cook | 40 / 28 / 22 | Next jobs / late band / row titles |

### V6. Times of day are not all in Plex Mono

- **Shots:** `cook-mid-rehearsal-1366-light.png`, `food-cabbage-open-1366-light.png`, `fresh-plan-1366-light.png`, `plan-gone-wrong-fix-proposal-1366-light.png`, `plan-mid-rehearsal-sheet-1366-light.png`.
- **Wrong:** Mono: the clock, Next-strip times, row times, the axis, "by 14:05", part summaries. Body face: "should have started 13:10", "needed … at 14:00", "Started 10:30 · out at 13:30", the food header "13:35 → 14:30", all of Kit used, the fix box, the sheet. Mono is also used for non-times: the tagline, "(rehearsal)", the "? late" chip.
- **Sure:** High.
- **Fix:** One time component, used for every clock time including inputs and sentences. Decide separately whether durations ("20 mins") are mono; today they are both.

### V7. Three page gutters at 1366

- **Shots:** `plan-calm-day-1366-light.png`, `fresh-plan-1366-light.png`, `food-folded-1366-light.png`, `kitchen-home-1366-light.png`.
- **Wrong:** The logo starts at x=23. The Next strip, day bar and timeline start at 20. The clock bar, Kit used, Food and Kitchen sit in a 1200px column starting at 83. The Plan page therefore has three left edges on one screen. At 1024 everything is at 20.
- **Sure:** High.
- **Fix:** Pick one. I would keep the full-width 20px grid for Plan (the timeline needs the room), align the header and clock bar to it, and let Kit used reuse the 420px label column for its name column.

### V8. The time column zig-zags down the plan

- **Shots:** every `plan-*` and `cook-*` shot.
- **Wrong:** Rows with a tick put the time at x=72 and the title at 140. Rows without one (oven on and off, wash, serve) put them at 30 and 98. The column you scan most jumps 42px every few rows.
- **Sure:** High.
- **Fix:** Keep the tick slot on every row. Better, make those rows tickable (see I6).

### V9. Interactive edges are too faint to look clickable

- **Shots:** `kitchen-oven-1366-light.png`, `food-step-editor-1366-light.png`, both dark versions; `save-and-load-1366-light.png`.
- **Wrong:** Inputs are a 2px underline and quiet buttons a 2px outline in `#d3cbb5`, which is 1.46:1 on custard (1.24–1.40:1 in dark). An empty optional field is just a pale line. "Copy this plan" reads as a text field.
- **Also:** Native controls are unthemed: white checkbox and spinners, a grey "Switch meal" select, a system "Choose File" button. Placeholders are 2.1:1 in light. In dark they are 8:1, as strong as real text, so "Low" and "e.g. Braised, in the Le Creuset" look like entered values.
- **Sure:** High. Native controls will look different again on the iPad itself.
- **Fix:** A second border token at 3:1 or better for anything interactive (`#8f8672` gives 3.25:1). Give fields a faint fill. Theme the checkbox, hide spinners, style the select and file button, and set an italic placeholder colour per theme.

### V10. Finished rows fade below legibility, and "assumed" looks like "ticked"

- **Shots:** `cook-mid-rehearsal-1366-light.png`, `plan-mid-rehearsal-assumed-1366-light.png`, `plan-mid-rehearsal-done-1366-light.png`.
- **Wrong:** Past titles are 2.66:1 and their detail 1.96:1; past bars are under 2:1. "Did anyone do the potatoes?" cannot be answered at a glance. A step the cook ticked and one the app assumed are both grey discs with a white tick, about 1.3:1 apart.
- **Sure:** High.
- **Fix:** Keep past titles at 4.5:1 (`#6f675a` gives 5.0:1) and fade only the detail. Give assumed-done a dotted ring with no fill, matching assumed-started.

### V11. An overdue step shows all three status colours at once

- **Shots:** `plan-mid-rehearsal-overdue-1366-light.png`.
- **Wrong:** The overdue turkey row has a yellow fill (late), a pink "!" and pink bar ring (broken), and a blue edge with blue "Started 10:30 · should be out by 13:30" (fine). The Next strip calls the same step "? late".
- **Sure:** High.
- **Fix:** One severity per row; the worst wins. If it breaks the plan it is "!" only, with the status line saying "overdue 5 min" in the same colour.

### V12. Nine button and link styles; "add" and "remove" each have three looks

- **Shots:** `kitchen-sink-1366-light.png` (Buttons and links), `food-cabbage-open-1366-light.png`, `save-and-load-1366-light.png`, `food-pinned-1366-light.png`.
- **Wrong:** Filled black, dark outline, pale outline, dashed, pink, purple-underlined link, grey-underlined link, a shadowed pill (Key), plus one-off bold outlines ("Load it", "Let Placido choose everything"). "Add" is a dashed button, a purple link or a black button. "Remove" is a grey link, a pale outline button or, in the confirm box, the filled black primary.
- **Sure:** High.
- **Fix:** Four styles at one height: primary (pink), secondary (ink outline), add (dashed), and a quiet text button with a visible underline. One removal style everywhere, never the filled one.

### V13. The day bar changes shape from plan to plan

- **Shots:** `plan-calm-day-1366-light.png`, `plan-mid-rehearsal-1366-light.png`, `plan-gone-wrong-1366-light.png`, `fresh-plan-1024-light.png`.
- **Wrong:** With a short meal name "Order by…" sits at the right of row one. With a longer name or a clash chip it drops to a second row at the left. Controls are 34, 40, 44 and 46px tall. "Any time: empty the dishwasher" is a sentence wedged between buttons and wraps in the calm-day plan.
- **Sure:** High.
- **Fix:** Fix the layout: name on the left, the two toggles always together on the right, one control height. Move anytime jobs into the Next strip.

### V14. Timeline details that undercut a good grammar

- **Shots:** `cook-mid-rehearsal-1366-light.png`, `plan-mid-rehearsal-whole-day-1366-light.png`, `plan-calm-day-whole-day-1024-light.png`.
- **Wrong:**
  - The last axis label runs to x=1364 of 1366 and looks clipped.
  - At 1024 in Whole day, 38px labels sit on a 40px pitch and run together.
  - Bars are cut flat at the window edge with no "continues" cue; the Christmas pudding stops dead at 16:00.
  - In and out markers (10px each) fill a 35px hob bar. A zero-length job is a 6px dashed sliver.
  - The 4px "turn off" ticks at 14:30 hide under the served line.
  - Neither the now line nor the served line is labelled outside the Key.
  - "Next 4 hours" shows one hour back and three ahead.
- **Sure:** High.
- **Fix:** Inset the end labels and thin to hourly below a 60px pitch. Fade or arrow a cut bar. Set a 28px minimum bar and drop markers under 50px. Flag the lines on the axis ("now 13:20", "serve 14:30"). Rename the toggle "Now" / "Whole day".

### V15. An open food is mostly form; its steps are a sliver

- **Shots:** `food-cabbage-open-1366-light.png`, `food-single-part-1366-light.png`.
- **Wrong:** The open cabbage card is 1,786px tall and its five step rows total 260px. Each name appears twice: the Anton title above a "Name" field with the same words, and "For the chestnuts" above "Part: Chestnuts". Step rows share their divider and grey with the form fields, so a step reads as one more field.
- **Sure:** High.
- **Fix:** Make the titles themselves editable and delete both name rows. Put steps first in each part, in their own inset panel. Collapse the part's settings to one summary line ("Ready 30 mins early · holds 60 · vacuum packs, larder") that opens on tap. The cabbage drops to about 1,000px.

### V16. Kitchen is a 4,400px ledger of one-line cards

- **Shots:** `kitchen-home-1366-light.png`, `kitchen-kit-1366-light.png`, `kitchen-oven-1366-light.png`.
- **Wrong:** Twenty-one hob, tin and pan rows are each an 86px card repeating its own labels; together they are 45% of the page. Inside an oven card the columns miss each other: "Inside width" starts at x=873, "Headroom" at 921. The "Crisps well" checkbox sits 8px lower than its row. Ovens give units ("cm"); kit does not. Every row under "Pans" has a Type select reading "Pan".
- **Sure:** High.
- **Fix:** Real tables: one header row with units, rows of about 52px. That saves roughly 850px. One grid per oven card.

### V17. Small slips of the kind you said you hate

- **Shots and details:**
  - `food-fix-box-1366-light.png`: the alert sentence appears twice, in two stacked pink boxes.
  - `food-folded-1366-light.png`, `kitchen-home-1366-light.png`: "Placido's verdict:" and "Placido" sit 5px and 3px above the baseline of the sentence they introduce.
  - `food-folded-1366-light.png`: serving times show seconds ("14:30:00"). May be a capture artefact; check on the iPad.
  - `fresh-plan-1366-light.png`: the served line carries on 40px below the last row, and its dot is a different pink from its line.
  - `cook-*-1366-light.png`: Next-strip lines are 30px apart in two plans and 33px in the other two; "Could do now" wraps in a 58px label column.
  - `plan-mid-rehearsal-overdue-1366-light.png`: a reminder dot sits exactly on the out marker and hides it.
  - Corner radii of about 10, 12, 13, 14 and 16px; sibling gaps of 8, 10, 14 and 16px.
- **Sure:** High on each measurement; radii are within 1.5px.
- **Fix:** Three radii (control, card, sheet) and a 4 / 8 / 16 / 24 spacing scale will remove most of these at source.

### V18. The logo lockup looks unfinished

- **Shots:** header of any page, e.g. `plan-calm-day-1366-light.png`.
- **Wrong:** "MISE EN" is 104px wide, "placid" 94px and the tagline 234px, so no two lines share a width and "placid" reads as a missed justification. Three typefaces, three colours, and none of them Rhubarb pink (the tagline is the magenta used for "broken"). The header takes 113px, 11% of the iPad's height.
- **Sure:** High on the numbers; the rest is opinion.
- **Fix:** Set all three lines to one width. Make "placid" or Placido pink. Drop the tagline from the header once someone has a plan, and use it large on the first-run screen instead.

### V19. The Key is a flat list with gaps

- **Shots:** `plan-calm-day-key-1366-light.png`, `plan-gone-wrong-key-1366-light.png`, `plan-christmas-away-key-1366-dark.png`.
- **Wrong:** Fourteen rows with no title or grouping. The "!" swatch is left-aligned while the other small swatches are centred. Not explained anywhere: the black "turn off" tick, the pink serve dot, the clash ring, the dashed "worth a look" ring, the yellow row tint, the blue row edge, the dotted "assumed" circle, faded rows. On a day when ticks are off it still says "Tap the circle".
- **Sure:** High.
- **Fix:** Four titled groups (bars, marks on bars, row states, lines), real-size swatches, and every mark the timeline can draw.

### V20. Narrow widths (lower priority)

- **Shots:** `plan-mid-rehearsal-390-light.png`, `plan-mid-rehearsal-late-390-light.png`, `food-cabbage-open-390-light.png`, `fresh-plan-1024-light.png`.
- **Wrong:** On the phone the now line and served line are drawn straight through row text. The pinned header takes about 530 of 844px. The meal name is cut with no ellipsis ("Example: mid-rehears"), and the food name field clips to "Cabbage with pancett". At 1024 (iPad portrait) the day bar wraps and the step editor's fields fall into three ragged rows.
- **Sure:** High that these occur.
- **Fix:** On the phone pin only the Next strip, keep track lines out of the text block, and consider a list-only view with "starts in 25 min" chips. Nothing overflows sideways, which is a good base.

## Interaction findings

Most important first. The three flows (plan a new meal, rehearse, cook and recover) are covered across I1–I3, I7–I9 and I12–I14.

### I1. Cook mode opens on finished work, and the header grows as the day gets worse

- **Shots:** `cook-mid-rehearsal-1366-light.png`, `cook-gone-wrong-1366-light.png`, `plan-mid-rehearsal-overdue-1366-light.png`.
- **Wrong:** At 13:20 the first screen holds nine done or past rows and two under way. The late row starts 170px below the fold. In the gone-wrong plan the first not-started row is about 700px down. "Next 4 hours" zooms the axis but does not filter rows, so 10:05 rows with empty tracks lead the list.
- **Also:** The pinned header is 203px on a calm day and about 400px (39% of the screen) with an alert and two late lines.
- **Sure:** High on the counts. I cannot tell from screenshots whether cook mode scrolls itself to "now".
- **Fix:** Fold finished rows into one line ("9 done", tap to open). Start the list at the first late or current row. Shrink the header to one line when scrolled: clock, next job, late count, fix.

### I2. "Do it" rewrites the day with no preview, no undo and no trace

- **Shots:** `plan-gone-wrong-fix-proposal-1366-light.png`, `plan-gone-wrong-fix-done-1366-light.png`, `plan-gone-wrong-1366-light.png`.
- **Wrong:** The proposal names the new serving time and two oven swaps, then "Everything else fits". It does not say every unstarted job moves 20 minutes. The timeline underneath still shows the old plan. After "Do it" the box vanishes: no confirmation, no undo, no marks on moved rows.
- **Also:** Rows already in the past are re-timed. Roast potatoes "Peel and cut" moves from 11:45 to 12:05. Bread sauce changes from "Started 12:45" to "Started 13:05". Pigs in blankets changes from a done tick at 13:00 to "Started 13:20".
- **Sure:** High on what is shown. This is a rehearsal with assumed ticks; whether real ticks survive on the day needs checking in the code.
- **Fix:** Show the proposal as before and after (ghost bars, "+20 min" on the served line). Say "Everything not yet started moves 20 minutes later". After applying, show "Plan changed. Undo" and mark moved rows until someone acknowledges them. Never re-time a ticked or past step. Make "Do it" and "Not now" bigger and further apart (they are 70px and 98px wide, 8px apart).

&#91;image: The gone-wrong plan before and after Placido's fix\]

The same rows before and after "Do it". Finished rows have moved 20 minutes later, and Pigs in blankets has gone from done to "Started 13:20".

### I3. The tick is the main control on the day, and it is 32px

- **Shots:** `cook-mid-rehearsal-1366-light.png`, `plan-mid-rehearsal-tick-box-1366-light.png`, `plan-real-time-another-day-1366-light.png`, `cook-christmas-away-1366-light.png`.
- **Wrong:** Tick circles are 32×32px, under the 44px floor and far under what a knuckle wants. Undo exists only by tapping a grey finished tick, which opens "Keep it done / Still going / Not started"; nothing suggests a grey tick can be tapped, and that box has no Close. On a day that is not the plan's day the ticks are switched off but look identical to live ones.
- **Sure:** High.
- **Fix:** Make the whole tick-and-time cell the target (56px or more). Show a short "Undo" after every tick. Give the box a Close and mark the current state. Dash or grey disabled ticks and say why in one line.

### I4. The exit pill sits on the tick column and is called "Done"

- **Shots:** `cook-mid-rehearsal-1366-light.png`, bottom-left corner; all `cook-*` shots.
- **Wrong:** The fixed "Done ✕" pill covers x 12–101; tick circles are at x 30–61. Whichever row is at the bottom of the screen has its tick hidden. A missed tick there leaves cook mode. The label is the same word as the tick state.
- **Sure:** High.
- **Fix:** Move it to the top bar beside the clock and call it "Exit cook mode". Keep bottom padding so nothing tickable sits under a floating button.

### I5. Nothing acknowledges a press, and tappable rows are only revealed by hover

- **Shots:** `kitchen-sink-1366-light.png` (rest, hover and pressed columns), `forced-hover-plan-calm-day-1366-light.png`, `forced-hover-food-cabbage-1366-light.png`, `forced-focus-visible-cook-mid-rehearsal-1366-light.png`.
- **Wrong:** Every button looks the same at rest, hovered and pressed. A knuckle on the counter gets no feedback. Plan rows open a detail sheet, and Food step rows open the editor, but the only cue is a hover tint (1.06:1) that an iPad never shows. The step row's chevron is 7×11px, 900px from the text. In cook mode the meal name is still a live text field; a stray touch brings up the keyboard.
- **Sure:** High. Function is never hover-only; discovery is.
- **Fix:** A pressed state on every control (invert or inset). A visible "›" or "Edit" beside tappable rows. A read-only title in cook mode.

### I6. Nobody can confirm the oven went on

- **Shots:** every `plan-*` and `cook-*` shot (rows "Double oven: turn on to 160°C", "Wash the small roasting tin").
- **Wrong:** Oven on, oven off and wash-up rows have no tick. Forgetting to turn an oven on is the classic way a timed roast fails, and the wash rows are real jobs a helper can take.
- **Sure:** Medium. It may be deliberate; if so the reason is not visible.
- **Fix:** Give these rows ticks. A late "turn on" should raise "? late" like any other job.

### I7. The plan lives in one browser, and the safety net has holes

- **Shots:** `save-and-load-1366-light.png`; MANIFEST.md, "Empty and fresh states".
- **Wrong:**
  - If saved data cannot be read, the app shows the starter plan and stops saving, with nothing on screen. That looks exactly like a fresh browser.
  - "Load the Christmas example" and "Start again from scratch" replace everything and look like every other quiet button.
  - Nothing says what Download contains, or when you last downloaded.
  - The paste box is unlabelled and empty; "Load it" sits beside the file picker but belongs to the paste box.
  - Planning on the laptop and cooking on the iPad means a manual file transfer on Christmas Eve.
- **Also:** Safari can clear a site's stored data after seven days of browser use without a visit to that site; apps added to the Home Screen are counted separately ([WebKit, 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). Worth re-checking on current iPadOS, and worth an "Add to Home Screen" prompt either way.
- **Sure:** High on what is shown and what the manifest states.
- **Fix:** A pink "!" banner in Placido's voice when saved data is unreadable, with "Download the unreadable copy". Retitle the box "Back up and restore" in three blocks: keep a copy, bring a copy back, start over. Offer "Download a copy first" inside the replace confirmation. Show "Last downloaded: never".

### I8. A rehearsal, or the wrong day, is too quiet

- **Shots:** `cook-mid-rehearsal-1366-light.png`, `cook-christmas-away-1366-light.png`, `plan-real-time-another-day-1366-light.png`.
- **Wrong:** "(rehearsal)" is 13px pink mono under a 60px clock. In cook mode on a day that is not the plan's, a real 19:00 clock sits beside "next: 10:15 Ham: steam" with no explanation; the Plan page at least says "not this plan's day".
- **Sure:** High.
- **Fix:** A striped band or an Anton "REHEARSAL" beside the clock. In cook mode off the day, a banner: "Not today. This plan is for 27 Dec. Rehearse it?"

### I9. A new visitor gets a Gantt chart and no hello

- **Shots:** `fresh-plan-1366-light.png`, `fresh-food-1366-light.png`.
- **Wrong:** The first screen is a one-food timeline called "New plan". The only filled button is "Start cooking". The clock bar leads with "Real time 19:00 · not this plan's day · slide to rehearse". On Food the page opens with Placido's verdict on a plan you have not made, then a "+ New plan" button while you are in "New plan"; "+ Add to the menu" is 563px below the fold.
- **Sure:** High.
- **Fix:** A dismissible first-run panel in Placido's voice: "This is a starter plan. 1 Add your food. 2 Tell me about your kitchen. 3 Rehearse the day", each a link, plus "or load the Christmas example". Put "+ Add a food" beside the "On the menu" heading. Start the starter food folded. Demote "Start cooking" until the plan has a date.

### I10. The step sheet contradicts the alert and offers nudges that cannot apply

- **Shots:** `plan-gone-wrong-sheet-1366-light.png`, `plan-mid-rehearsal-sheet-1366-light.png`.
- **Wrong:** It says "Ready at 14:10 (just in time)" directly above "! Turkey won't be ready until 14:50. It's needed at 14:30." It offers "15 mins earlier / 5 earlier / 5 later / 15 later" on a turkey that went in at 10:50. "Keep it here" does not say what "it" or "here" is, and sits under "Serve in" as if it belonged to that line. There is no route from the sheet to the fix.
- **Sure:** High.
- **Fix:** Show planned and now-expected times side by side. Hide nudges once a step has started. Rename to "Pin this oven and tin" next to the "Placido decides" lines. Add "Ask Placido to fix this" when the step has an issue.

### I11. Kitchen does not say what belongs to what, or what its fields mean

- **Shots:** `kitchen-home-1366-light.png`, `kitchen-away-1366-light.png`, `kitchen-oven-1366-light.png`, `kitchen-kit-1366-light.png`.
- **Wrong:** The chips choose which kitchen you are editing but look like a switcher for the plan. Nothing marks the kitchen this plan cooks in. "Kit" is shared by every kitchen and nothing says so. "Delete this kitchen" sits beside "Copy" at the same weight, on a kitchen three plans use. Is "Headroom" to the next shelf or the roof? What does "Crisps well" change? There are 29 "Remove" buttons, the loudest thing in every row.
- **Sure:** High.
- **Fix:** Make the selected kitchen one panel with the chips as its tabs, and badge "this plan cooks here". Caption Kit "the same list in every kitchen". Add a read-back per shelf: "Fits: large roasting tin, baking tray. Too tall: Le Creuset." That one line explains the fields and lets you check them. Quiet the Remove buttons to an ✕ in a 44px target.

### I12. The Food editor has no reorder, no cancel, and labels that need translating

- **Shots:** `food-step-editor-1366-light.png`, `food-confirm-removal-1366-light.png`, `food-pinned-1366-light.png`, `food-cabbage-open-1366-light.png`.
- **Wrong:**
  - No control anywhere moves a step, part or food, and for chains of steps the order is the data.
  - "Done" is the only way out of the editor and is its smallest button (73×44px).
  - "°C fan" is a unit used as a label. "Kit" (which item) comes before "Kit needed" (what kind). "Which oven?" is a row away from the temperature.
  - The editor's title is "Step 1", the weakest text in the box; it does not name the step or the part.
  - In the confirm box "Remove" is the filled first button and "Keep it" the pale one.
  - "1 has something pinned by you" does not say which step. "Let Placido choose everything" would discard the pin without saying so.
  - "Delete this plan" is styled exactly like "Copy this plan" beside it.
- **Sure:** High that none of this is visible; whether drag-to-reorder exists without a handle is unknown.
- **Fix:** Up and down buttons in the editor. Three field groups: what (type, name, minutes, earliest start), oven (which, temperature, crisping), kit (kind, size, item), then "Goes in" as a blue ✓ line. Title it "Step 1 of the chestnuts: Roast". Make "Keep it" the filled default. Name and link the pinned step and reword the button "Unpin 1 step".

### I13. The Key covers what it explains, and cook mode has a way out by accident

- **Shots:** `plan-calm-day-key-1366-light.png`, `plan-mid-rehearsal-key-390-light.png`, `cook-gone-wrong-1366-light.png`.
- **Wrong:** Open, the Key covers 37% of the timeline's width at 1366 and all of the "coming up" side; on the phone it hides every row. It has no close control. Closed, its button hides the last 16 minutes of the track. In cook mode "! 1 clash: see Food" is a 34px link that appears to leave cook mode for an editing page.
- **Sure:** High on the overlap, medium on where the link goes.
- **Fix:** Dock the Key as a strip under the day bar or a bottom sheet with Close. In cook mode open the issue in a sheet.

### I14. The rehearsal slider is a fiddly native control

- **Shots:** `plan-mid-rehearsal-1366-light.png`, `fresh-plan-1366-light.png`.
- **Wrong:** A 20px thumb on a 6px track, about 9px per five minutes, with no end labels and no steppers. "slide to rehearse" stays on screen while rehearsing. In real time there is both a slider and a "Rehearse" button, and it is unclear what the button adds. Off the day the thumb sits jammed at the right.
- **Sure:** High on the measurements, medium on the button's purpose.
- **Fix:** A styled slider with a 44px thumb, −5 and +5 buttons, start and end labels, and one clear pair: "Rehearsing 13:20" and "Back to real time".

### I15. The words wobble

- **Shots:** Next strip in all `cook-*` shots; Kitchen; Food.
- **Wrong:** Steps read "Roast potatoes: peel and cut" but reminders read "Baste: Turkey" and "Baste and turn: Roast potatoes". "Done" is a tick state and the exit button. Delete (plan, kitchen) and Remove (everything else). The heading says "Hobs", the field "Zone", the button "+ Add a hob zone", the away kitchen "Ring 1". "Turn the Microwave combi up" capitalises mid-sentence.
- **Sure:** High.
- **Fix:** Food first, then action, everywhere. One verb for removal. One word for a hob position.

### I16. "Order by oven" does not show what an oven is doing

- **Shots:** `plan-mid-rehearsal-by-oven-1366-light.png`.
- **Wrong:** It lists one row per step under each oven, so a shelf's occupancy still has to be worked out by eye. The group heading "Single oven" has the same size and weight as the row title "Single oven" beneath it.
- **Sure:** High. Nothing is broken; this is a missed opportunity.
- **Fix:** One lane per shelf or hob zone with its bars on a shared row. A clash then shows as an overlap, and "is the top oven free at 2?" is answered at a glance.

### I17. Every target sits on the 44px floor, and the theme switch is out of reach

- **Shots:** `kitchen-sink-1366-light.png`; footer of `plan-calm-day-1366-light.png`.
- **Wrong:** Buttons are 44–46px tall, toggles 44px. Under the floor: "Use real time" (40px), the clash chip (34px), text links (38px), checkboxes (24px), the hold-sentence number inputs (about 32px), the theme switch (segments about 30px). The theme switch lives only in the footer, 4,500px down the Plan, and cook mode has no footer.
- **Sure:** High.
- **Fix:** 52px controls in cook mode and on Plan; 48px elsewhere. Put a light/dark switch in cook mode for a dim kitchen.

## The idea, the execution and the name

### The idea

It is a good idea, and a specific one. It answers a single question and automates the part people are worst at: working backwards from a serving time through shared ovens and tins. A spreadsheet can do the subtraction but not the allocation, which is the reason this deserves to be an app.

The settled choices suit it. One timeline that everyone reads, anonymous ticks and "Could do now" together answer "what can I do?" without a job board.

Four risks, in order:

1. **Cook mode is the product, and it is currently the Plan page with parts hidden.** Everything else is set-up. It deserves its own layout: on a landscape iPad, a fixed "now" column (clock, late, next two, could do now, fix) beside the timeline would stop the header growing and give the important things the most pixels.
2. **Entry cost.** Each food asks for parts, hold times, food height, kit kind and minimum size. For a meal cooked once a year the payoff has to come from reuse. A library of saved foods, yours or fetched from your recipe site, would make next year a ten-minute job.
3. **Trust in Placido.** He shows what he chose but never why. When a choice is surprising (stuffing balls in the microwave combi) one line of reason would earn trust: "single oven is full until 14:15".
4. **Drift on the day.** The plan is only as true as the ticks, so ticking has to be effortless (I3). Once ticks carry real times, a short "how did it go" summary after the meal is nearly free and improves next year's timings.

### The execution

Static, no framework, logic tested apart from the views: right for this project. The one constraint that bites is that a plan lives in a single browser (I7).

- **I would not add accounts to solve that.** The need is narrow: get the plan from laptop to iPad, and keep it safe. A share link that carries the plan in the URL fragment, sent by AirDrop, does the first without a server, if the plan compresses small enough. Add to Home Screen plus a visible "last backed up" does the second.
- **Do the token pass in the kitchen sink before adding features.** Type scale, spacing, radii, colour roles and four button styles as CSS custom properties. Most of V5, V7, V9, V12 and V17 then disappear together.
- **Teach the screenshot script two more tricks:** a colour-blind simulation and a one-third "glance" version of each cook shot. Both checks here were a few lines of PIL, and they would catch regressions for free.
- **Add a test for the fix:** a ticked or past step never changes time (I2).
- **Before the 25th, I would fix only:** cook-mode scale and folded finished rows (V1, I1), the broken box and clock (V2, V4), ticks and undo (I3), the exit pill (I4), the fix's preview and undo (I2), and the unreadable-data banner (I7). The rest can wait for January.

### The name

Keep it. "Mise en Placid" lands at once for anyone who cooks, "placid" is the promise, and it hands the robot his name. It is distinctive and easy to search for.

- **Its one cost:** it needs the tagline for anyone who does not know "mise en place", and the tagline is the smallest text in the header. "When do the potatoes go in?" is the best line you have. Use it large on the first-run screen.
- **The lockup already makes "placid" the brand word.** Lean into that with the pink (V18).
- **Placido is underused.** He speaks in three places. Let him voice every system message: the verdict, the fix, empty states, the unreadable-data warning. Keep him out of the rows.
- **"Rehearsal" is a lovely word for simulated time.** Keep it, and make it louder (I8).
- **Smaller naming notes:** the nav says "Kitchen" and the page says "Kitchens"; "Save and load" is really "Back up and restore", and it is a box, not a page, so it should not look like a fourth page in the nav.

## How this was checked

This review covers the 359 screenshots and MANIFEST.md only. There was no code and no running app.

- **Looked before reading.** Every page family was viewed before the manifest was opened.
- **Four parallel reviewers** took the kitchen sink, header, footer and Key; Plan and cook mode; Food; Kitchen, Save and load and the fresh browser. A fifth pass compared across all of them.
- **Measured, not eyeballed.** Tall pages were cut into tiles; every size, gap, alignment and colour claim comes from a crop of the original.
- **Colour-blind check.** Deuteranopia and protanopia were simulated at full severity (Machado 2009 matrices in linear RGB) on the cook shots, the mid-rehearsal and gone-wrong plans and the Key, in both themes. Colour differences are CIE76 ΔE.
- **Glance check.** Each 1366 cook shot was shrunk to a third.
- **Second look.** I re-checked these myself against the originals: V1–V4, V6–V9, V11, V15, V17, V18, I1, I2, I4, I7, I8, I10 and the confirm box in I12. The remaining measurements come from one reviewer each.

Limits worth knowing:

- The shots are desktop WebKit. Selects, number spinners, time inputs and placeholders will look different on the iPad itself.
- Touch-target sizes are the visible control, or inferred from the focus ring. Invisible padding would not show.
- Dark theme was checked fully at 1366 and sampled at the other widths.
- The simulation models complete red-green colour blindness. Your family's may be slightly milder, but V2's numbers collapse either way.

## What the screenshots could not tell me

- [ ] Does cook mode scroll itself to "now" on entry, and is its header pinned like Plan's?
- [ ] On the real day, does Placido's fix leave ticked steps and their times alone?
- [ ] Does one tap on an empty tick mean started or done? How do zero-length jobs behave?
- [ ] After "Not now", does the pink box come back? Is a second, different proposal ever offered?
- [ ] What does the "Rehearse" button do that the slider does not?
- [ ] Can steps, parts or foods be reordered at all?
- [ ] Do edits in the step editor save as typed, and is there any undo after "Remove"?
- [ ] What is the wider bold typeface, and is it intended?
- [ ] Do serving-time inputs show seconds on the iPad?
- [ ] What does a fresh "My kitchen" contain? There is no shot of it.
- [ ] What happens to its three plans if "Delete this kitchen" is confirmed?
- [ ] Does Download export everything or only the current plan? Is Food's "Import a saved plan" the same mechanism?
- [ ] Is "Double oven" one temperature? It is modelled as one oven with two shelves.
- [ ] Is leaving oven on, oven off and wash rows without ticks deliberate?
