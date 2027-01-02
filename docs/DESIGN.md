# Mise en Placid — design

The look was agreed with Helen on 14 December 2026, in the prototype (`prototype-v0.10.html`). This file records it. Her design review followed, and what it settled is in `design-decisions.md`, which wins where the two differ. Its steps are being built one at a time: the tokens, the six control styles, the statuses, the timeline marks and cook mode's own layout are in. Food, Kitchen and the details of Plan are still as first built.

## Where it comes from

The palette and type are borrowed from Helen's site **Is It Rhubarb Yet** (`DeckOfPandas/is-it-rhubarb-yet`, `assets/site.css`): custard background, Rhubarb pink, warm ink, Anton and Atkinson Hyperlegible Next. The bar colours are Helen Triages Food's food colours, brightened. The footer is copied from Is It Rhubarb Yet.

## Hard rules

- **Colour-blind safe.** Three of Helen's family are severely red-green colour blind. Every status has a shape of its own and words, and colour only backs them up: see "Status". No red and no green.
- **Bars are told apart by shape** (solid, striped, outlined, dotted, dashed, thin), never by colour alone. See SPEC.md, "Plan".
- **One tokens file.** Every colour, type size, space, corner, border and control height lives in `css/tokens.css`. Nothing else writes one down, and `tests/tokens.test.js` fails if it does. `kitchen-sink.html` shows them all: tune them in the one file and look there.
- **Light and dark** come from the same tokens, using `light-dark()`. A footer switch chooses Light, Auto (follow the device) or Dark, remembered per browser.
- **Touch:** the tappable part of every control is at least 48 px tall and wide, 52 on Plan, even where what's drawn is smaller. The three stops are one control 52 px tall, and each stop in it is at least 44 px wide. The rehearsal bar is 48 on every page. A bar in "Order by oven" is drawn at its own size, with a tap area of at least `--lane-tap` (44 px) each way: its sheet has the stops. A time that's a link is 44 px each way too, but for a ready time in a cook mode row, whose tap area starts under the row's title, which opens the sheet. Beside the stops (700 px wide and more) it runs from there to `--tap-into` (5 px) into the row below, whose title stays over it: 44 px tall once a finish time is set, when the row's line is two lines, and 35 before. On a phone, with the stops under it, it is about 25 px tall. Beyond that, a press always shows; inputs at least 16 px (stops iOS zooming); focus always visible; motion off under `prefers-reduced-motion`.
- **Text only, no images**, apart from small line icons (Placido, the footer's sun, screen, moon and GitHub marks, and the hearts).

## Tokens

`css/tokens.css` has the values. These are the jobs.

### Type

One scale, for sans and mono alike, each step with one line height.

| Token | Size | Face | Used for |
|---|---|---|---|
| `--text-display` | 44, and 28 below 600 px wide | Anton | Page titles only |
| `--text-title` | 28 | Anton | Food names, folded and open; "Kit"; "Kit used" |
| `--text-heading` | 20 | Atkinson 700 | Section, part and oven-group headings; sheet titles; the Next strip's titles and times; the plan, food, kitchen, part and oven name fields; nav links; the › arrows |
| `--text-body` | 17 | Atkinson 400 and 700 | Row titles (700), body text, buttons, field values, selects |
| `--text-small` | 14 | Atkinson 400 and 700 | Field labels, row detail, status lines, reminders, notes, tags, the axis, the footer |

Cook mode uses these six and no others. There, the sizes above are set to them, so what it shares with other pages (sheets, badges, buttons) comes out at one of the six:

| Token | Size | Used for |
|---|---|---|
| `--cook-clock` | 52 | The clock |
| `--cook-late` | 34 | The late card's title |
| `--cook-next` | 26 | The full Next card's time and title; the serving time; sheet titles |
| `--cook-queue` | 20 | A queue card's title; an any-time card's title; the broken sentence; the bubble's headline; "Main on the table" |
| `--cook-row` | 19 | Row times and titles; a queue card's time; band text; the Anton labels (NEXT, CAN BE DONE ANY TIME, LATE, REHEARSAL); the primary buttons; "Any time: 2 jobs"; the Undo line; the rows of the oven and wash-up sheet |
| `--cook-detail` | 14 | Row detail; card reasons; the oven and wash-up line; the pages and Key; the axis and its flags; the plan's name; the fold and last lines; secondary buttons; everything else in a sheet but its title |

- **Two weights,** 400 and 700, apart from the logo's 300 and the status symbols' 800. IBM Plex Mono comes in one weight, so a time is never bold.
- The logo and the status symbols have sizes of their own (`--logo-*`, `--symbol-*`).
- Load Anton, Atkinson Hyperlegible Next (300, 400, 700, italic 400) and IBM Plex Mono (500).

### Times

**A standalone time of day is always mono**, hours and minutes only, at the size of the text it sits with. `timeHTML()` in `js/views/plan.js` draws every one: row times, Next, the axis, "by 14:05", "from 11:00", part and food times ("13:35 → 14:30"), Kit used, sheets and the clocks. Time fields are mono too. Durations ("20 mins") and step and part numbers are in the body face: mono means a time on the clock. The tagline is mono because it belongs to the clock.

**A time of day inside a sentence is mono too.** `mono()` in `js/views/plan.js` marks up each one in words that came with their times already in them: a row's status and detail, the late band, a Next line's detail, a clash, Placido's box and bubble, and when the last copy was made. Their strings, in `js/strings.js`:

- `status.late`, `status.momentLate`, `status.overdue`, `status.started`, `status.done`
- `next.late`, `next.momentLate`, `next.overdue`
- `event.washDetail`, `backup.last`
- `issue.handsCrowded`, `issue.handsShort`, `issue.noSlack`, `issue.notReady`, `issue.stepLate`, `issue.jobLate`, `issue.tempClash`, `issue.tempCompromise`, `issue.shelfFull`, `issue.hobClash`, `issue.kitTwice`
- `fix.push`, `fix.pushOther`

Cook mode draws its own lines and is not in this: its sentences follow with cook mode.

### Space, corners, borders and heights

| Tokens | Values | Used for |
|---|---|---|
| `--space-1` to `--space-4` | 4, 8, 16, 24 | Every gap, padding and margin. More than 24 is a multiple of 24, or a layout token named for its job |
| `--radius-control`, `--radius-card`, `--radius-sheet` | 10, 16, 20 | A control, or a box inside a card; a box at the top level of a page; a sheet |
| `--radius-pill`, `--radius-bar` | round, 4 | Pills and circles; timeline bars and checkboxes |
| `--border-hair`, `--border`, `--border-strong` | 1, 2, 3 | Dividers; controls, fields and folded food cards; sheets, oven cards and the open food card |
| `--nav-underline`, `--row-edge`, `--part-edge` | 4, 5, 8 | The current page; a row under way or late; a part on Food and an oven on Kitchen |
| `--shelf`, `--shelf-stays` | 3, 4 | A shelf drawn inside its oven; one that stays put when the others move |
| `--setup-small`, `--setup-tab`, `--number` | 86, 160, 96 | A setup's picture on a folded oven; as narrow as a setup's tab goes before its strip scrolls; a field for a few digits in a table |
| `--control`, `--control-big`, `--control-small` | 48, 52, 44 | How tall a control's tappable part is: 52 on Plan and in cook mode, and for the three stops; 44 for cook mode's pages and its oven and wash-up line |
| `--stop`, `--stops`, `--stops-words` | 44, 136, 340 | One of the three stops, at least; the three with their edge, as shapes; with their words, in a sheet |
| `--stop-mark`, `--stop-mark-small`, `--stop-mark-word` | 40, 20, 26 | The mark of the stop a job is at; of the other two; of the chosen one beside its word |
| `--key-stops` | 0.8 | How much smaller the Key draws a picture of the three stops, so that the Key shows whole on a 13-inch iPad |
| `--gutter` | 20 | The page's left and right edges |

**One left edge per page.** Plan is full width with the gutter, and its header, clock bar, Kit used and footer line up with it. Food and Kitchen keep a 1200 px column, and their header lines up with the column.

Plan's own layout tokens: `--key-dock` (270, the Key as a column), `--flag-step` (22, a row of flags on the axis), `--thumb` and `--track` (34 and 8, the rehearsal slider), `--lane-label` (176), `--lane-label-above` (20), `--lane-caption` (24), `--lane-hob` (34), `--lane-hand` (32), `--lane-heat` (6), `--lane-pad` (14) and `--lane-tap` (44, the least a bar's tap area is each way), all for "Order by oven". `--key` and `--shadow` are gone with the floating Key.

### Colour

| Token | Light | Dark | Job |
|---|---|---|---|
| `--bg` | `#fbf3d9` | `#16110e` | The page: custard |
| `--panel` | `#fdf8ea` | `#221d1a` | Cards |
| `--paper` | `#f1e9d0` | `#1d1815` | Tinted panels and fields |
| `--ink` | `#1c1714` | `#f3ede4` | Text, outlines, chosen segments |
| `--ink-fixed` | `#1c1714` | `#1c1714` | Text and border on pink, in both themes |
| `--soft` | `#5e544b` | `#b9ae9f` | Muted text |
| `--line` | `#d3cbb5` | `#332e2a` | Dividers, the outline of a card you can't press, and the edge of anything disabled. Never the edge of anything you can press |
| `--edge` | `#807765` | `#8f8672` | The edge of anything you can press or type into |
| `--pressed` | `#d6caa6` | `#4a413a` | Pressed rows and stops |
| `--pink` | `#ff2d78` | `#ff2d78` | Rhubarb: fills, lines and outlines |
| `--pink-text` | `#c2185b` | `#ff7aa5` | Pink text |
| `--late` | `#ffd84d` | `#ffd84d` | The late band, and the "?" badge on custard. Text on it is always `--ink-fixed` |
| `--late-tint` | `#ffe27a` | `#3d3400` | A late row, the to-confirm band and the header of the "To confirm" group, and a Next line with something at stake |
| `--done-text` | `#6f675a` | `#948b78` | Titles of finished rows |
| `--ok`, `--okbg` | `#1f5fbf`, `#dde8fb` | `#5ab8f0`, `#10324d` | Fine, under way, the now line, the Undo line, "placid" |
| `--hazard` | | | Diagonal stripes, 8 px of `--ink` and 8 px of `--pink`: broken, and nothing else |
| `--oven` | `#6d49d2` | `#a98bff` | Ovens only: oven, grill and microwave bars, heating and off lines, and on Kitchen an oven card's edge, the outline of its inside and a shelf that moves |
| `--oven-pale` | `#ddd3f7` | `#33295c` | A grill bar's lower half, away from the heat |
| `--oven-inside` | `#eee8f6` | `#2a2440` | The inside of an oven, in a picture of its shelves |
| `--pulses`, `--lane-pulses` | | | A microwave bar's shape: a mask of four pulses, one whole wave, for a 22 px bar and for the 28 px bar in an oven's lane |
| `--pulses-small`, `--lane-pulses-small` | | | The same for a short bar: pulses half as wide and half as far apart, the same height and wave |
| `--hob`, `--hob-stripe` | `#c86000`, `#e7a468` | `#ff9a4d`, `#ffd9b3` | Hob bars |
| `--hands`, `--handsbg` | `#00989d`, `#d4f1ef` | `#4fd1d6`, `#0f3a3b` | Hands-on bars |
| `--dots` | | | Resting bars: `--ink` dots, 8 px apart |

`--edge` is at least 3:1 on the page, cards, tinted panels and the pale status tints in both themes; its lowest is 3.59:1 in light and 3.45:1 in dark. The kitchen sink works the numbers out.

## Controls

Six styles. Every control uses exactly one, and `tests/views/controls.test.js` checks.

| Style | Class | Look | Used for |
|---|---|---|---|
| Primary | `.btn.primary` | Pink fill, `--ink-fixed` text and 2 px border | One per container: the page itself, and each box, sheet or editor. "Make it so", "Placido, please fix this!", "Start cooking", "Download", "Done" in the step editor, and the keep button in a confirm box. "Start cooking" and Placido's box both belong to the page, so while the box is showing "Start cooking" is secondary |
| Secondary | `.btn.secondary` | 2 px ink outline, ink text | Every other button |
| Add | `.btn.add` | 2 px dashed ink outline, "+" | Every add, with one exception: "Add the built-in Christmas example" on Save is a quiet link inside a sentence ("No file to hand? Add the built-in Christmas example."). `views/controls.test.js` names it |
| Quiet | `.quiet` | Bold ink text, 2 px pink underline | Links and low-stakes actions; every removal, as "✕ Remove …" |
| Toggle | `.toggle` | Joined segments: the chosen one ink with `--bg` text, the rest outlined | The two view toggles and the theme switch |
| Row | `.row-btn` | A whole row you can press. A › sits at its end on Food | Plan rows, step rows, food cards |

- **Pressed:** the first three and toggles turn ink with `--bg` text; quiet text turns `--pink-text`; rows and stops take `--pressed`. Hover is never the only sign that something can be pressed.
- **Disabled:** solid 2 px `--line` outline, `--soft` text, no fill. Dashed always means add, so a disabled add keeps its dashes, in `--line`.
- **Focus:** a 3 px `--ok` ring.
- **Not one of the six:** the three stops, the header's tabs, a food's tabs, the first visit's numbered rows, fields, checkboxes, the rehearsal slider and the GitHub mark.
- **A file chooser** is a label in one of the six styles ("Choose a file" secondary, "Swap everything for a file" quiet) with the real file field inside it, unseen, so a tap opens the chooser with no script between. The label takes the focus ring.
- **A bare "✕"** is a quiet removal with no words beside it, in a row whose own words say what goes: a course, a reminder, a table job. Its words are spoken.
- **A button that is off but keeps the focus** (an arrow with nowhere to go, "Undo changes" with nothing to undo) is `aria-disabled`, and looks as a disabled one does.
- **Fields:** `--paper` fill, 2 px `--edge` underline, a small muted label above. Placeholders are muted italic. Selects, checkboxes, number fields (no spinners) and the file button are drawn to match, in both themes. A checkbox is 24 px in a 48 px target.

## Status

Each status looks the same everywhere and is told apart by shape before colour. A row shows one, the worst: `rowStatus()` in `js/views/plan.js` picks it.

| Status | Badge | Row | Elsewhere |
|---|---|---|---|
| Broken | "!" | 10 px `--hazard` left edge; its status line says what's wrong | The broken box; a food card's left edge; the clash button |
| Late | "?" | `--late-tint` behind the label | The late band |
| Not confirmed | "?" | A dotted stop, no tint on Plan; `--confirm-tint` in cook mode's "To confirm" group, with no badge | The band, the Next line, the "To confirm" group |
| Done | none | Title in `--done-text`, detail muted, bar faded. The row itself never fades: its label must hide the now line behind it | |
| Check this | "?" | The badge alone | The issue list and food cards |
| Under way | none | 5 px `--ok` left edge, Going chosen, status line in `--ok` | |

- **Colours have one job each.** Yellow: late, not confirmed, or "Check this". Blue: fine, under way and now. Purple: ovens. Pink: the brand, primary actions, serving, Placido and the Finished stop. Ink carries "broken", and the patterns for resting, washing up and table jobs.
- **Badges** come from `badge()` in `js/views/plan.js`, and their symbols are written nowhere else. 24 px in rows and lines, 36 px in boxes and bands.
  - "!" is a solid `--ink` square with rounded corners. Solid ink means broken and nothing else. (Pressed buttons and chosen toggles aren't status.)
  - "?" is a circle with a 2 px `--ink` edge, never solid: `--late` on custard, `--panel` on anything yellow.
  - "✓" is an `--ok` pill.
- **The three stops** come from `stopsHTML()`: Not started, Going, Finished, left to right, each a button, in one pill (`--paper` fill, 2 px `--edge` border, `--control-big` tall). A job with no length has Not started and Finished, at the two ends of a pill the same width. The stop chosen has its mark from `markHTML()`, 3 px border:
  - to do: `--ink` ring on `--panel`
  - going: `--ok` ring, left half filled
  - finished: `--pink`, `--ink` ring, "✓"
  - assumed started: dotted `--ok` ring, left half filled
  - assumed finished: dotted `--ink` ring, no fill, "✓"
  - the two not chosen: the same shapes small, in `--edge`
  - off, when it isn't the plan's day: `--line` for the pill's edge and every mark, no fill
- **Two forms.** Shapes only, 136 px wide (`--stops`), the chosen mark 40 px and the others 20: rows, late bands and rows in an oven's sheet. With words: Next cards, the late card and the top of a step's or job's sheet, where the chosen stop has a 2 px `--ink` outline on `--panel` (dotted when assumed), a 26 px mark and its word in bold, and the others a pale mark and their word in `--soft`. On a card the control is the card's full width; in a sheet it's `--stops-words` wide at most, and under 600 px it's under the title and Close, the sheet's whole width. Under 400 px the words stand closer to their marks, under 380 they're small, and under 340 only the chosen stop keeps its mark.
- **Never colour alone:** where a job is reads from which stop is large and where it is in the row of three. A screen reader hears a group named for the job, and three buttons named by their words, pressed or not; a dotted one adds "not confirmed, assumed started".
- **The "when" line** is the Undo line with more in it: `--okbg`, the "✓" pill, the job's name in bold over "Started 13:40. Did it start earlier?" (the time in mono), then secondary buttons. Where they don't fit beside the words they wrap under them.

## The wordmark

Text and Placido only. The name is **Mise en Placid**; Placido is a character beside it, never a letter in it. It comes in two shapes, both in `--logo-*` tokens.

**In the header,** on one line:

- **Placido** on the left, 38 px, stroke 1.3.
- **MISE EN** in Anton, uppercase, 28 px, tight (`letter-spacing: -0.01em`), ink.
- **placid** beside it on the same baseline, in Atkinson Hyperlegible Next **Light (300)**, lowercase, 27 px, wide (`letter-spacing: 0.18em`), `--ok` blue. Blue is also the colour of "fine", so placid means everything's OK.
- No tagline.

**On the first visit,** the full logo, centred:

- **Placido** on the left, vertically centred on the two lines of the name.
- **MISE EN** over **placid**, in the same faces and colours, as big as fits: `--logo-full` runs from 48 to 112 px with the width of the screen, and every other measure of this logo is in proportion to it.
- the tagline, *When do the potatoes go in?*, under both, centred, in IBM Plex Mono 500, `--pink-text`.

No square, dot or other mark before the name. Placido alone is not the logo: anyone without context needs the words.

## Placido

The oven planner is a character called **Placido**. Wherever the interface names him, his face comes first: "Placido's verdict:", "Placido uses this equipment list…". Dropdown options can't hold pictures, so "Placido decides" in pickers is text only.

This is a placeholder drawn in the prototype. Helen may supply her own: an SVG with a square viewBox and lines in `currentColor`, readable at 16 px.

```html
<svg class="bot" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="2.6" r="1.2" fill="currentColor" stroke="none"/><path d="M12 3.8V6"/><rect class="face" x="4" y="6" width="16" height="13" rx="4.5"/><g class="features"><path d="M8 12.2q1.5-1.6 3 0M13 12.2q1.5-1.6 3 0"/><path d="M9.6 15.2q2.4 1.6 4.8 0"/></g><path d="M2 11v4M22 11v4"/></svg>
```

`.bot` is 1.15em square, `vertical-align: -0.2em`. His face is `--pink` and his outline, antenna and ears `--ink`. His eyes and mouth are `--ink-fixed`, so that they show on the pink in both themes. The favicon and the Home Screen icons are the same drawing.

In the header the logo is a link to Plan (`.lockup > a`): as tall as a control (`--control`), in the text's own colour, with no underline. **Opened from the Home Screen** (`display-mode: standalone`) the header has `--space-3` more above its content and cook mode's top the same above the face and clock, clear of the status bar; in a browser tab neither moves.

What he says is in a **speech bubble**: `--panel`, 3 px `--pink` outline, `--radius-card`, with a small tail pointing at his face. Nothing else has a pink outline. He says "I" only inside one: a fix he proposes, his verdict on Food, his hello on the first visit (where the tail points up, at his face in the logo over it), and on Save that he can't read what was saved.

**A quiet panel** (`.aside`) is something worth knowing with nothing to press: `--paper`, `--radius-card`, no outline. The "Laptop to iPad" line on Save and the Home Screen note on the first visit.

**A block** on Save is a panel you can't press: `--panel`, a 2 px `--line` outline, `--radius-card`, its heading in the display face. Side by side, the three blocks share their rows, so their headings, words and buttons line up.

## Header and footer

- **Header:** one line, 60 px tall with its rule (`--header`), on every page but cook mode and the first visit. The wordmark on the left; on the right the tabs (**Cook** and **Plan** in ink, a short divider, then **Food**, **Kitchen**, **Save**, muted). Tabs are `--text-heading`, bold, 48 px tall, with a 4 px Rhubarb underline on the open page. Save is a tab like the others. From 600 to 640 px the tabs sit 8 px apart, so that the five fit beside the logo. Under 600 px the tabs take a line of their own under the logo, and the header is as tall as that; under 390 px they sit 8 px apart, and under 360 px 4 px apart with no divider, to stay on one line. No meal picker in the header.
- **Rehearsal bar** under the header on Plan: see SPEC.md.
- **Footer**, copied from Is It Rhubarb Yet (`_layouts/default.html` and the "Footer" section of `assets/site.css`), minus everything about data: every word small caps, muted, centred; links underlined in Rhubarb.
  - the **Light / Auto / Dark** switch (a toggle made of radios; sun, screen and moon icons)
  - the GitHub mark, linking to the repository
  - "Code: MIT · © 2026"
  - the version, not in capitals, so that it reads as GitHub writes it
  - the Rhubarb hearts signature
- **Cook mode** has none of the header, rehearsal bar or footer: its Key holds the theme switch and the version.

## Plan page

- Sticky top strip on `--bg`: the **Next** lines (time and instruction in `--text-heading`, detail small and muted), each with its stops as shapes; then the day bar and the axis.
- **The day bar** is one layout at every width, its two halves pushed apart and wrapping where they must. Left: the meal's name, its date, Select plan, Start cooking and the clash button (secondary, with the "!" badge). Right: the two toggles and **Key**, which is a toggle of one button: ink while the Key is open.
- **Plan name:** a field like any other, in `--text-heading`, with the solid underline every field has and a 3 px Rhubarb underline while editing. No pen.
- **The plan's date:** "Fri 25 Dec" in body text, `--soft`, and a button; tapped, a date field. With no date, **Date**, a quiet link. **Start cooking** is primary once there's a date and Placido has nothing to fix, and secondary until then.
- Rows: label column on the left, bars on the right, hairline rules. Every row keeps the stops' place, a course being served included, so the times make one straight edge and so do the titles. How each status looks is under "Status".
- Bars (22 px tall, `--radius-bar`, no text on them in "Order by time"):
  - oven: solid `--oven` (Damson purple)
  - grill: a 2.5 px `--oven` outline, the top half solid `--oven` and the rest `--oven-pale`. No in and out markers
  - microwave: upright pulses of `--oven`, each `--pulse` (8 px) wide and `--pulse-gap` (4 px) apart, riding a wave 3 px up and down that repeats every four pulses. A pulse is 16 px tall in the 22 px bar, and 22 px in a lane's 28 px bar. The bar is as wide as its minutes come to, without the 2 px other bars give up as a gap, and the pulses are drawn inside it. Whole pulses only: they're rounded down to fit and are never under one. A bar too short for three pulses (under 32 px) takes half-size ones, `--pulse-small` (4 px) wide and `--pulse-gap-small` (2 px) apart, with the same height and wave, so cook mode's 5-minute step shows three. The Key's swatch and Food's are pictures of a bar and keep the full-size pulses. No outline, no corner radius and no in and out markers. A reminder dot sits whole on top of the pulses. Where the browser has no `round()`, the last pulse may be cut; where it has no container queries, a short bar keeps full-size pulses
  - hob: horizontal stripes of `--hob` (orange) and `--hob-stripe`
  - hands-on: `--handsbg` fill, 2.5 px `--hands` (teal) border
  - rest or wait: `--ink` dots on `--paper`, 2 px `--ink` outline
  - oven heating up or changing: a thin 8 px `--oven` line
  - oven shelves to set or move: the same line, from when it's due to when the food goes in. The words tell the two apart
  - oven off: a 4 px upright `--oven` line
  - wash: 2 px dashed `--ink` outline, no fill
  - table job: 2 px dotted `--ink` outline, no fill
  - served: a 16 px Rhubarb dot, and a dashed pink line down the page
  - in marker: a custard arrow at the start; out marker: a custard square at the end
  - reminder: a 12 px custard dot with an ink ring
  - running past serving: the part beyond the food's own course is `--hazard`, with a 2 px `--ink` outline
- **Now line:** blue, full height, with a 2 px `--bg` casing so that it shows over bars, and in front of everything. The serving lines are behind the bars. No now line when there's no now (real time, another day).
- **The three stops** at the left of each row, 136 px wide and 52 tall; under 700 px wide, on a line of their own under the title. See "Status".
- **Undo line:** docked along the foot of the page at its full width, `--okbg`: the "✓" badge, the words in ink and a secondary **Undo**. `--dock` is its height: the page is that much longer, so it never covers the end of the list. It goes after 8 seconds for a tick; for "Everything up to now went to plan" and for a fix it stays (SPEC.md says until when). With more than one to undo, it shows the last.
- **Grill and microwave** on Food: the step editor shows the fields each kind has, in the order an oven step has them. On Kitchen they are two ticks in an oven's row of fields (see "Kitchen page").
- **Early window:** a 2 px `--soft` line from the window's start to the bar, through its centre, with a 2×14 px upright cap at the start. Under the row's time, "from 12:00", small, `--soft`.
- **In Next**, from the top:
  - **late band:** `--late`, 3 px ink border, `--radius-card`: the big "?" badge, LATE in Anton, the job in bold, its detail small, and its stops, as shapes, at the right. It's the same bright yellow in both themes, so what's on it keeps its light-theme colours
  - **the band:** `--late-tint`, no border: the big "?" badge, "7 not confirmed" and a secondary button. One line, with a shorter button, when the broken box and a late band show too
  - **the Next line:** a line like the others, with its stops, the dotted one chosen, and the "?" badge. With something at stake it's on `--late-tint`, and says what under its title
  - **could do**, at the bottom: a small bold muted label, then items in body text, each with "by 12:50" in `--soft`; then the any-time jobs, each with its stops before it and "(any time)" in `--soft`
- **Broken box:** full width at the top of the sticky strip: `--panel`, 4 px `--ink` border, `--radius-card`, a 20 px band of `--hazard` across the top, the big "!" badge, one sentence, then the button, primary. Placido's bubble takes its place.
- **Trouble with saving:** the same border and badge, without the stripes.
- **Flags:** on the axis, above its times, at the head of their lines: "now" in `--ok` and "serve 14:30" in `--pink` with `--ink-fixed` text. Each flies to the right of its line, or to the left where it would run off the end or into another, or one row higher (`--flag-step`, 22 px) where neither side is free: the axis grows a row for it. `axisHTML()` places them from the axis's width in px. An hour's label that a flag's line would cross is left out; the last label is drawn inside the end of the axis, and the first too where the lane labels are above their lanes.
- **Key:** open, a column `--key-dock` (270 px) wide on the right, on `--paper` with a 2 px ink left edge, from the axis down to the foot of the screen: the axis, the rows and Kit used are that much narrower. Below 1100 px, a full-width block on `--paper` above the axis, and the top strip stops following the screen. A heading and four groups: bars, marks on bars, ticks and rows, lines, in one column docked and in as many as fit as a block. Every mark is drawn at its real size, by the same code and styles as the timeline. No close button: its button on the day bar closes it.
- **Rehearsal bar,** on `--paper`, its buttons and slider 48 px tall on every page, Plan included, like the header above it: REHEARSAL (or "Real time"), the time, **−5 min**, the plan's first time, the slider, its last time, **+ 5 min**, then **Use real time** (or **Rehearse**). The two times are mono, small, `--soft`. The slider's thumb is `--thumb` (34 px), `--pink` with a 3 px ink edge; its track is `--track` (8 px), ink up to the thumb and `--panel` after it, with a hairline ink edge. Off, on the plan's own day, the thumb is `--paper` with a `--soft` edge.

### Order by oven: lanes

`lanesOf()` in `js/model/lanes.js` gives every position: minutes across, which the view turns into shares of the track, and px down. Its sizes are the `LANE` constants there; the ones the stylesheet draws are tokens.

- **Sections:** Ovens, Hob, By hand, Resting, each under a `--text-heading` bold heading, with a hairline under it. The label column is `--lane-label` (176 px); below 700 px there is no column, and a lane's label is above it, `--lane-label-above` (20 px) tall on the hob: as wide as its words, on `--bg`, and in front of the axis's lines.
- **An oven's lane:** its name, bold, at the left: a button. A strip of captions `--lane-caption` (24 px) tall, then the oven's space: 2 px `--oven` lines along its top and foot, `--paper` while off and `--oven-inside` while on.
- **Shelves:** `--shelf` (3 px) `--oven` lines. **Heating:** the top edge `--lane-heat` (6 px) thick.
- **A move gap:** `--bg`, with a 2 px `--oven` edge each side, behind the bars. "↕ Move the shelves" in bold `--text-small`, in the tallest band of the gap no bar crosses, and on the wider side of the now line.
- **A bar** is a button the size of its bar, with the fill, marks and dots its kind has by time. Its tap area is a `::before` that grows evenly around a bar smaller than `--lane-tap`, and lies under every bar's fill. Its name is bold `--text-small`: inside an oven or grill bar in `--onoven`, `--lane-pad` (14 px) in, clear of the bar's marks, with the temperature under it in regular weight; inside any other bar, and beside any bar, on a `--bg` chip. A badge comes before the name, on its line; a badge alone, where the name has no room, has `--space-1` each side and no chip behind it. A broken bar's fill has a `--border` (2 px) outline in `--bg`.
- **Layers,** from the back: the lanes' tints, lines and gaps; bars' tap areas and the serving lines; bars' fills; names and chips; the now line; rows with nowhere to go and a phone's lane labels; the sticky top strip.
- **A microwave bar** in a lane is 28 px tall, and has pulses of that height (`--lane-pulses`) at their own size, from the foot: where it shares its space and is shorter, they aren't scaled, so they stay whole ones.
- **A row with nowhere to go** is on `--bg` and in front of the axis's lines: its words run the width of the page.
- **Captions:** bold `--text-small` on `--bg`, starting 4 px after their time.
- **Hob:** lanes `--lane-hob` (34 px) tall with a hairline between, zone names in regular weight. **By hand** and **Resting:** lines `--lane-hand` (32 px) tall. Bars there are 22 px tall.
- **The half-hours** show as hairlines behind every lane, as they do behind the rows.
- **A sheet that starts with its row** has the row's tick, time, name and detail at the left and **Close** at the right, on one line. An oven's sheet has its name as the heading, then its rows with a hairline between.

## Cook mode

What it does is in SPEC.md. The pictures it was built from are the boards "Jobs first: ink cards", "Final · Broken and late", "Final · Placido previews his fix", "Final · Not confirmed" and "Final · Ticks, the answer box and Undo". Layout, shapes, colours and wording are theirs; the sizes are the six above. Its measures are the `--ck-*` tokens.

**The now column:** `--paper`, 440 px, a 4 px `--pink` right edge, padding 20 px 28 px 24 px, 16 px between blocks.

**Where it scrolls** (SPEC.md says when): everything under the pages row moves, and the top line and the pages row don't. There is no scrollbar. The cue is a fade to nothing at the edge with more beyond it: 24 px (`--ck-fade`) under the pages row while there is more above, and 48 px at the column's foot while there is more below. The serving block follows the block before it, 16 px under it, in place of sitting at the foot.

- **Top:** Placido's face at 48 px on the left; the **clock** on the right in mono at `--cook-clock`, with the **colon in Rhubarb, blinking** once a second (`steps(1)`, 2 s cycle). No blink under reduced motion. No wordmark. When rehearsing, **REHEARSAL** is between them (a solid `--pink` tag, Anton, `--ink-fixed` text).
- **The pages and Key:** the pages are one joined toggle in the Toggle style, 44 px tall (`--control-small`), the column's width less Key: "Cook", chosen (ink fill), then "Plan", "Food" and "Kitchen", each a link. "Key" is beside it, secondary, 48 px tall.
- **The broken box** as on Plan, with its sentence at `--cook-queue` and the button the box's full width.
- **Placido's bubble:** his face at 48 px, the headline bold at `--cook-queue`, what else moves at `--cook-detail` in ink, then "Not now" (secondary) and, on its right, "Make it so" (primary), each as wide as its words need and the two filling the row, 52 px tall, 14 px apart.
- **The late card:** `--late` fill, 3 px `--ink` border, the "?" badge and "LATE" in Anton, the title at `--cook-late`, one line of detail (two sentences where it says what the step will be late for, wrapping as they need to and never trimmed), then its stops with their words, the card's full width.
- **A late band:** the same fill and border in one line, text at `--cook-row`, its stops as shapes at the right.
- **The to-confirm band:** `--late-tint`, no border, one line at `--cook-row`: the "?" badge and "4 jobs to confirm". No button.
- **The full Next card:** "NEXT" in Anton in `--pink-text`; the card `--panel`, 3 px `--ink` border, `--radius-card`; the time in mono and the title bold, both at `--cook-next`; one line of reason at `--cook-detail` in `--soft`; its stops with their words across its foot. A card for a job at stake is `--late-tint`, its reason in ink behind the "?" badge.
- **A queue card:** `--panel`, 2 px `--ink` border, `--radius-card`, 8 px under the one before; the time in mono at `--cook-row` over the title bold at `--cook-queue`, two lines at most; its stops as shapes, 136 px wide, at the right. No reason.
- **The oven and wash-up line:** one quiet line at `--cook-detail`, 2 px `--edge` border, `--radius-control`, at least 44 px tall, with a "›" at its right. Its sheet has "Oven and wash-up" as its title and its jobs as rows, the time and title at `--cook-row`.
- **"Any time":** a secondary button the column's width, 48 px tall, its words bold at `--cook-row`, with a "›" at its right.
- **The any-time panel:** `--bg`, with a 3 px `--ink` line across its top, from the column's edges to its foot, under the pages. Its head is "CAN BE DONE ANY TIME" in Anton in `--pink-text` with "Close" (secondary, 48 px) at the right; then one sentence at `--cook-detail` in `--soft`; then a card a job: `--panel`, 2 px `--ink` border, the title bold at `--cook-queue`, one line of detail, and its stops with their words, the card's width. The serving block is at its foot.
- **Serving,** at the foot: `--pink` fill, `--radius-card`, `--ink-fixed` text, at least 56 px tall (`--ck-serve`), "Main on the table" bold at `--cook-queue`, the time in mono at `--cook-next`.

**The timeline:**

- **Header,** 48 px, with a 3 px `--ink` line under it: the plan's name bold at `--cook-detail` over the titles; the axis times in mono in `--soft`; the "now" and "serve" flags as on Plan, in two rows: the top of the header, and a row down, where the axis's times are and over them (`.low`). A flag a row down is in front of every flag's line. A flag pinned to an end of a short axis (`.pin`) has its line `--pole` px in from that end. A proposed serving time is a row down, beside the faded one it would replace, and in the top row only where it has no room there.
- **The fold,** 44 px, on `--paper`: a pink "✓" disc and "8 finished", then "Show" in `--soft` with a pink underline.
- **The "To confirm" group,** under the fold: a header 60 px tall on `--late-tint`, with the big "?" badge, "4 jobs to confirm since 13:22" bold at `--cook-row` and a secondary button at its right; then its rows on `--confirm-tint`, with dotted stops and no badge.
- **Rows,** 64 px (`--ck-row`): the three stops, 52 px tall; the time in mono and the title bold, both at `--cook-row`; and one line of detail at `--cook-detail` in `--soft`, cut with "…" if it's long (a time at its end stays whole). The title may wrap to two lines, close-set (a line height of 1.1), so that two lines and the detail fit the row. Bars are 22 px (`--ck-bar`), each kind as on Plan.
- **Statuses** as on Plan, one a row. The hazard edge sits inside the row; a late row is `--late-tint` across its whole width; an under-way row has the `--ok` edge.
- **Ghosts:** a bar's old place, at 30%. The old serving line and flag, at 45%.
- **The last line,** 68 px: `--cook-detail` in `--soft`. The Undo line in its place is `--okbg`, with the "✓" pill, its words bold at `--cook-row` (two lines at most) and the Undo button. The "when" line has its buttons there too, and is taller where they wrap. The row it's about is on `--okbg` while it shows.
- **Sheets** open over the timeline only, so the column stays in view. Their titles are `--cook-next`.

**One column** (SPEC.md says when): the column's contents, with the full card the column's width and the queue's cards side by side under it where there's room, then the timeline. The any-time panel takes the column's place in the same way. The header and the last line stay pinned. Below 600 px wide each row's bar is under its title, the lines run behind the ticks and times, and the header isn't pinned.

## Food page (the editor)

This page was the hardest. The pattern that works:

- **Placido's verdict** is his bubble (see "Placido"): the sentence in bold, then the pinned steps as quiet links and the unpin button. The broken box and the issue list, with the three badges, sit under it. It's the only pink outline on the page.
- **The plan's panel** and **the jobs table** are quiet boxes: 2 px `--line` border, `--radius-card`, `--panel`. Headings beside an add button ("On the menu", "Table and drinks jobs") are `--text-heading`.
- **Foods** are cards (2 px `--edge` border, `--radius-card`, `--panel`). One with something broken has the hazard edge down its left and the "!" badge before its name; one with a "Check this" has the "?" badge and nothing else. The open food's border is 3 px ink.
- **Food names are loud:** `--text-title` in Anton, folded and open, after a small triangle that turns down when it's open. The open food's header stays pinned at the top while its card scrolls, with ↑ ↓ at its right.
- **A name typed where it's read** (a food's, and the chosen tab's) has a solid 2 px `--edge` underline, never a dashed one: dashes mean add. Its field is in the same place at the same size, as wide as what's in it, and a food's wraps as its name does. The name in the title of a part's About ("About the chestnuts") has the same underline: the title is a row button (`.row-btn.edname`) as wide as its words and 48 px tall, and pressing it goes to the **Name** field under it.
- **Tabs,** one per part, joined to the panel: the chosen tab and the panel share `--paper` and one continuous 3 px ink outline; the others are `--panel` with a 2 px `--edge` outline. Each has an outlined number (32 px, 2 px ink), the part's name in `--text-heading`, its times in mono, and a small mark for each step. The finishing tab has **LAST** in Anton where the number would be. Tabs are `--tab` wide and give way together, to no narrower than `--tab-min`, before the strip scrolls: "+ Add a part" never gives way and is never cut off while they can. A chosen tab that is partly out of the strip is brought into it.
- **A step's mark** is its bar on Plan, as a swatch: 40 by 16 px in a row and an editor's heading, 24 by 12 px in a tab.
- **Rows** inside the panel: `--panel`, 2 px `--edge` outline, `--radius-control`. A step's row has its start time in mono (above the row, once the rows are a column), the mark, the name in bold with how long it takes, the details in `--soft`, and a **›**. The open row has a 3 px ink outline that runs into the editor's, with no line between.
- **The editor:** `--panel`, 3 px ink outline. Its groups are headed in Anton capitals (WHAT; OVEN or HOB; KIT; REMINDERS). **Done** is its one primary button, at the right end of its foot, with "Undo changes" (quiet) and "+ Add a reminder" before it; the removal is quiet, at the left end. The buttons are `--space-3` apart, and `--space-2` under 600 px.
- **Arrows** (↑ ↓ ← →) are secondary buttons, 48 px square. One with nowhere to go is drawn disabled and keeps the focus.
- **Durations and step numbers are in the body face.** Mono is for times of day only.

## Kitchen page

What it does is in SPEC.md. The pictures it was built from are in the design decisions, "Kitchen page".

- **Kitchens are tabs joined to one panel,** built as a food's parts are: the chosen tab and the panel share `--paper` and one 3 px ink outline. A tab has the kitchen's name in `--text-heading` and one small muted line. "+ Add a kitchen" follows the tabs, in their strip.
- **The panel's head:** the kitchen's name typed where it's read, in Anton at `--text-title`, with "Copy this kitchen" (secondary) and the quiet removal at the right. Then **Ovens** and **Hob**, each a `--text-heading` heading over its cards or table and its add button.
- **An oven is a card that folds:** `--panel`, `--radius-card`, an 8 px `--oven` left edge. Folded it has a 2 px `--edge` outline and the whole card is one button: "▸", the name in Anton at `--text-title`, one small muted line, and on the right a small picture of each setup with its name under it. Open it has a 3 px ink outline, "▾", the name typed in place and "✕ Remove Bottom oven" at the right; then one row of fields, the sizes pushed to the right.
- **The inside of an oven,** drawn to scale by `pictureHTML()` from `insideOf()`: a box with a 2 px `--oven` outline on its top and sides, open at the foot, filled `--oven-inside`. 4 px to a centimetre, or less if that would be over 130 px tall, and one scale for all of an oven's setups. A shelf that moves is a 3 px `--oven` line; one that stays put is a 4 px `--ink` line. It is a line, never a shape: solid ink shapes mean broken. Each space at least 18 px tall has the shelf's name on the left ("Base", for "Base shelf") and its headroom in bold on the right, at `--text-small`. The small pictures on a folded oven are 86 px wide at 2.4 px to a centimetre, with no words. Every picture is hidden from screen readers: the table says all of it.
- **The pictures are the tabs** of the oven's setups: a setup's name in bold over its picture, the chosen one joined to the panel of its shelves, "+ Add a shelf setup" after them. Where the tabs at their narrowest and the button don't fit on one line, the button sits under the panel instead, at its left edge, 8 px below it (`placeAdds()` in `js/app.js` measures, after every redraw and change of width). Inside an oven's card the chosen tab and its panel are `--panel`, so the fields in them show. A setup's tab goes no narrower than 160 px before the strip scrolls. An oven with one setup shows its one picture with no name.
- **Tables** (a setup's shelves, the hob, the kit, and Food's jobs) are one style, `.tbl`: one header row, small and bold, with a 2 px ink rule under it; rows at least 52 px tall with a hairline between; fields with no label of their own, each taking its column's name as its spoken label; and a bare "✕" in a 48 px target at the end of the row, spoken "Remove Top right". The hob and the kit sit in a quiet box (`.tblbox`: 2 px `--line` border, `--radius-card`, `--panel`). A tick in a table has a 48 px target of its own. Below 900 px wide a row of one of Kitchen's tables is a block of labelled fields, each named by its column, with the "✕" at the end of the block's last line.
- **Words in a row, where another row has a field,** are plain body text: "Stays put" in bold, "↕ Moves" muted, the sentence under "What fits", the ovens a piece fits. One that says nothing fits has the "?" badge and is bold.
- **The kit** is one table with a bold row over each type's pieces. A line under a piece's name ("Only Boxing Day uses this.") is small and muted: a label, not a control.
- **A new setup's question** is in the panel of a tab of its own, "New shelf setup", whose picture shows what the answer makes: the question in bold at `--text-heading`, one line under it, a tick for each shelf, two fields, then "Not now" and, on its right, **Make this setup** (the page's one primary button).
- **The same tin twice:** a band above the kit, `--late-tint`, `--radius-card`, with the big "?" badge on `--panel`, one sentence and two secondary buttons.
- **Dashed means add** and nothing else; purple is for ovens only.

## Removing things

A modal box names what's going and offers **Keep it** (primary, first and focused) and **Remove** (secondary). The other boxes that ask before something goes work the same way: "Keep rehearsing", "Keep what's here". On the iPad it rises from the bottom.
