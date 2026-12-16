# Mise en Placid — design

The look was agreed with Helen on 14 December 2026, in the prototype (`prototype-v0.10.html`). This file records it. Her design review followed, and what it settled is in `design-decisions.md`. Its steps are being built one at a time: the tokens and the six control styles below are in; how broken, late and fine are drawn, the timeline marks and cook mode's own layout are still the prototype's.

## Where it comes from

The palette and type are borrowed from Helen's site **Is It Rhubarb Yet** (`DeckOfPandas/is-it-rhubarb-yet`, `assets/site.css`): custard background, Rhubarb pink, warm ink, Anton and Atkinson Hyperlegible Next. The bar colours are Helen Triages Food's food colours, brightened. The footer is copied from Is It Rhubarb Yet.

## Hard rules

- **Colour-blind safe.** Three of Helen's family are severely red-green colour blind. Status colours are **pink** (clash), **yellow** (worth a look) and **blue** (fine), and every status also carries a symbol (**!**, **?**, **✓**) and words. No red, no green, and colour is never the only signal.
- **Bars are told apart by shape** (solid, striped, outlined, hatched, dashed, thin), never by colour alone. See SPEC.md, "Plan".
- **One tokens file.** Every colour, type size, space, corner, border and control height lives in `css/tokens.css`. Nothing else writes one down, and `tests/tokens.test.js` fails if it does. `kitchen-sink.html` shows them all: tune them in the one file and look there.
- **Light and dark** come from the same tokens, using `light-dark()`. A footer switch chooses Light, Auto (follow the device) or Dark, remembered per browser.
- **Touch:** the tappable part of every control is at least 48 px tall and wide, 52 on Plan and in cook mode and for every tick, even where what's drawn is smaller; a press always shows; inputs at least 16 px (stops iOS zooming); focus always visible; motion off under `prefers-reduced-motion`.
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

Cook mode has its own, so that nothing in it is smaller than it was before it gets its own layout:

| Token | Size | Used for now |
|---|---|---|
| `--cook-clock` | 60 | The clock |
| `--cook-late` | 34 | Nothing yet |
| `--cook-next` | 30 | Sheet titles |
| `--cook-could` | 24 | The Next strip's titles and times; the plan's name |
| `--cook-row` | 21 | Row titles and times; "Placido, please fix this!" |
| `--cook-detail` | 16 | Row detail, the Next strip's detail, any-time jobs, the Key |

- **Two weights,** 400 and 700, apart from the logo's 300 and the status symbols' 800. IBM Plex Mono comes in one weight, so a time is never bold.
- The logo and the status symbols have sizes of their own (`--logo-*`, `--symbol-*`).
- Load Anton, Atkinson Hyperlegible Next (300, 400, 700, italic 400) and IBM Plex Mono (500).

### Times

**A standalone time of day is always mono**, hours and minutes only, at the size of the text it sits with. `timeHTML()` in `js/views/plan.js` draws every one: row times, Next, the axis, "by 14:05", "from 11:00", part and food times ("13:35 → 14:30"), Kit used, sheets and the clocks. Time fields are mono too. Durations ("20 mins") and step and part numbers are in the body face: mono means a time on the clock. The tagline is mono because it belongs to the clock.

Times inside sentences and status lines are still in the sentence's own face. They follow in January. Their strings, in `js/strings.js`:

- `status.late`, `status.momentLate`, `status.overdue`, `status.started`, `status.done`
- `next.late`, `next.momentLate`, `next.overdue`
- `event.washDetail`, `data.lastDownloaded`
- `issue.handsCrowded`, `issue.handsShort`, `issue.noSlack`, `issue.notReady`, `issue.stepLate`, `issue.jobLate`, `issue.tempClash`, `issue.tempCompromise`, `issue.shelfFull`, `issue.hobClash`, `issue.kitTwice`
- `fix.push`, `fix.pushOther`

### Space, corners, borders and heights

| Tokens | Values | Used for |
|---|---|---|
| `--space-1` to `--space-4` | 4, 8, 16, 24 | Every gap, padding and margin. More than 24 is a multiple of 24, or a layout token named for its job |
| `--radius-control`, `--radius-card`, `--radius-sheet` | 10, 16, 20 | A control, or a box inside a card; a box at the top level of a page; a sheet |
| `--radius-pill`, `--radius-bar` | round, 4 | Pills and circles; timeline bars and checkboxes |
| `--border-hair`, `--border`, `--border-strong` | 1, 2, 3 | Dividers; controls, fields and folded food cards; sheets, oven cards and the open food card |
| `--nav-underline`, `--row-edge`, `--part-edge` | 4, 5, 8 | The current page; a row under way or late; a part on Food and an oven on Kitchen |
| `--control`, `--control-big` | 48, 52 | How tall a control's tappable part is: 52 on Plan and in cook mode, and for every tick |
| `--gutter` | 20 | The page's left and right edges |

**One left edge per page.** Plan is full width with the gutter, and its header, clock bar, Kit used and footer line up with it. Food and Kitchen keep a 1200 px column, and their header lines up with the column.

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
| `--pressed` | `#d6caa6` | `#4a413a` | Pressed rows and ticks |
| `--pink` | `#ff2d78` | `#ff2d78` | Rhubarb: fills, lines and outlines |
| `--pink-text` | `#c2185b` | `#ff7aa5` | Pink text |
| `--pinkk` | `#c4009a` | `#ff5fae` | The served line and "(rehearsal)", until the status step |
| `--bad`, `--warn`, `--ok` and partners | | | The three statuses |
| `--oven` | `#6d49d2` | `#a98bff` | Ovens only: oven bars, and oven cards on Kitchen |
| `--hob`, `--hands`, `--rest`, `--heat`, `--wash`, `--task` | | | The other bars |

`--edge` is at least 3:1 on the page, cards, tinted panels and the pale status boxes in both themes; its lowest is 3.59:1 in light and 3.45:1 in dark. The kitchen sink works the numbers out.

## Controls

Six styles. Every control uses exactly one, and `tests/views/controls.test.js` checks.

| Style | Class | Look | Used for |
|---|---|---|---|
| Primary | `.btn.primary` | Pink fill, `--ink-fixed` text and 2 px border | One per container: the page itself, and each box, sheet or editor. "Do it", "Placido, please fix this!", "Start cooking", "Download", "Done" in the step editor, and the keep button in a confirm box. "Start cooking" and Placido's box both belong to the page, so while the box is showing "Start cooking" is secondary |
| Secondary | `.btn.secondary` | 2 px ink outline, ink text | Every other button |
| Add | `.btn.add` | 2 px dashed ink outline, "+" | Every add. "Add its plans" is secondary: it carries out the paste box and the file above it |
| Quiet | `.quiet` | Bold ink text, 2 px pink underline | Links and low-stakes actions; every removal, as "✕ Remove …" |
| Toggle | `.toggle` | Joined segments: the chosen one ink with `--bg` text, the rest outlined | The two view toggles, the theme switch, the kitchen picker |
| Row | `.row-btn` | A whole row you can press. A › sits straight after its text on Food | Plan rows, step rows, food cards |

- **Pressed:** the first three and toggles turn ink with `--bg` text; quiet text turns `--pink-text`; rows and ticks take `--pressed`. Hover is never the only sign that something can be pressed.
- **Disabled:** solid 2 px `--line` outline, `--soft` text, no fill. Dashed always means add, so a disabled add keeps its dashes, in `--line`.
- **Focus:** a 3 px `--ok` ring.
- **Not one of the six:** ticks, nav links, fields, checkboxes, the rehearsal slider, the clash note and the GitHub mark.
- **Fields:** `--paper` fill, 2 px `--edge` underline, a small muted label above. Placeholders are muted italic. Selects, checkboxes, number fields (no spinners) and the file button are drawn to match, in both themes. A checkbox is 24 px in a 48 px target.

## The wordmark

Text and Placido only. The name is **Mise en Placid**; Placido is a character beside it, never a letter in it.

- **Placido** on the left, 64 px, stroke 1.3, `--ok` blue, vertically centred on the whole block.
- To his right, stacked:
  - **MISE EN** in Anton, uppercase, 36 px, tight (`letter-spacing: -0.01em`), ink
  - **placid** under it in Atkinson Hyperlegible Next **Light (300)**, lowercase, 28 px, wide (`letter-spacing: 0.18em`), `--ok` blue. Blue is also the "all fine ✓" colour, so placid means everything's OK.
  - the tagline, *When do the potatoes go in?*, in IBM Plex Mono 500, 14 px, `--pink-text`
- The header is about 105 px tall with this. That's fine: it scrolls away under the plan's sticky strip, and cook mode hides it.
- No square, dot or other mark before the name. Placido alone is not the logo: anyone without context needs the words.

## Placido

The oven planner is a character called **Placido**. Wherever the interface names him, his face comes first: "Placido's verdict:", "Placido uses this equipment list…". Dropdown options can't hold pictures, so "Placido decides" in pickers is text only.

This is a placeholder drawn in the prototype. Helen may supply her own: a single-colour SVG, square viewBox, `currentColor`, readable at 16 px.

```html
<svg class="bot" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="2.6" r="1.2" fill="currentColor" stroke="none"/><path d="M12 3.8V6"/><rect x="4" y="6" width="16" height="13" rx="4.5"/><path d="M8 12.2q1.5-1.6 3 0M13 12.2q1.5-1.6 3 0"/><path d="M9.6 15.2q2.4 1.6 4.8 0"/><path d="M2 11v4M22 11v4"/></svg>
```

`.bot` is 1.15em square, `vertical-align: -0.2em`, colour `--ok`.

## Header and footer

- **Header:** the wordmark on the left; on the right the nav (**Plan** in ink, a short divider, then **Food**, **Kitchen**, **Save and load**, muted). Nav links are `--text-heading`, bold, with a 4 px Rhubarb underline on the current page. No meal picker in the header.
- **Rehearsal bar** under the header on Plan: see SPEC.md.
- **Footer**, copied from Is It Rhubarb Yet (`_layouts/default.html` and the "Footer" section of `assets/site.css`), minus everything about data: every word small caps, muted, centred; links underlined in Rhubarb.
  - the **Light / Auto / Dark** switch (a toggle made of radios; sun, screen and moon icons)
  - the GitHub mark, linking to the repository
  - "Code: MIT · © 2026"
  - the Rhubarb hearts signature
- **Cook mode** hides the header, rehearsal bar and footer entirely (SPEC.md).

## Plan page

- Sticky top strip on `--bg`: the **Next** lines (time and instruction in `--text-heading`, detail small and muted), 52 px apart where they have ticks so that no two can be tapped at once; then the meal name, Switch meal, Start cooking, any-time jobs, the clash link and the two toggles.
- **Meal name:** a field like any other, in `--text-heading`, with a ✎ after it and a 3 px Rhubarb underline while editing. It must look editable.
- Rows: label column on the left, bars on the right, hairline rules. Every row keeps the tick's place, a course being served included, so the times make one straight edge and so do the titles. Finished rows dimmed; rows under way get a blue left edge.
- Bars (22 px tall, `--radius-bar`, no text on them):
  - oven: solid `--oven` (Damson purple)
  - hob: `--hob` (orange) with pale stripes
  - hands-on: `--handsbg` fill, 2.5 px `--hands` (teal) border
  - rest or wait: hatched `--rest` on `--restbg`
  - oven heating: thin 8 px `--heat` (Rhubarb) pill
  - oven off: 4 px ink tick
  - wash: `--washbg`, 2 px dashed `--wash`
  - table job: transparent, 2.5 px dashed `--task`
  - served: a 16 px Rhubarb dot, and a dashed pink line down the page
  - in marker: a custard arrow at the start; out marker: a custard square at the end
  - reminder: a 12 px custard dot with an ink ring
  - clash: 3 px pink outline; worth a look: 3 px dashed yellow outline
- **Now line:** blue, full height. No now line when there's no now (real time, another day).
- **Tick circle** at the left of each step and timed-job row: 32 px, 3 px border, in a 52 px tappable square.
  - not started: empty, ink ring
  - started: left half `--ok` blue, blue ring
  - done: ink fill, custard ✓
  - assumed (not ticked), on the day or in a rehearsal: a dotted ring
  - on the day, an assumed row is also yellow, with the "? not ticked" pill and, under it, a secondary button: **Not started**, **Not done** (for something with no length) or **Still going** (ticked as started, never as finished). The last keeps its blue "Started 12:55 · done at 13:05" line.
- **Undo bar:** a box over the foot of the page, 3 px ink border, `--radius-card`. It goes after 8 seconds for a tick; for "Everything up to now went to plan" and for a fix it stays (SPEC.md says until when). With more than one to undo, it shows the last.
- **Kit that only some plans use** (Kitchen): "Used by: …" on a line of its own under the fields, small and muted, like a kitchen's. A label, not a control.
  - status line under the title, small and bold: "Started 13:14 · out at 14:04" (blue on started rows), "Done 12:40", "Should have started 13:10"
- **Late rows:** `--warnbg` label background with a 5 px `--warnline` left edge, and a "?" before the title.
- **Early window:** a 2 px `--soft` line from the window's start to the bar, through its centre, with a 2×14 px upright cap at the start. Under the row's time, "from 12:00", small, `--soft`.
- **Next strip additions:** late lines lead, with a yellow "? late" pill in the time column; **Could do now** is one line at the bottom: a small bold muted label, then items in body text, each with "by 12:50" in `--soft`.
- **Fix box:** full width at the top of the sticky strip. Broken: `--badbg`, 2 px `--bad` border, `--radius-card`, a bold "!" and one sentence, then the button, primary. Proposal: the same box in `--okbg` and `--ok`, Placido's face, the first sentence bold, then **Do it** (primary) and **Not now** (secondary).
- **Key:** floating secondary button, bottom right, opening a panel that draws every bar and marker, including the early-window line, the three tick states and the late pill.

## Cook mode

- Nothing but the plan: top strip, toggles, axis, rows, the Key.
- **Clock** at the top right: `--cook-clock`, mono, tabular figures, ink, with the **colon in Rhubarb, blinking** once a second (`steps(1)`, 2 s cycle). No blink under reduced motion.
- **(rehearsal)** under it, small and mono, `--pinkk`, only when not on real time.
- **Exit cook mode**: a secondary button under the clock, in the pinned top, where it covers nothing. With Placido's box showing it's beside Next, below the box. Below 600 px wide it and the clock have their own line above Next. Esc also leaves.

## Food page (the editor)

This page was the hardest. The pattern that works:

- **Items** are cards (2 px `--edge` border, `--radius-card`, `--panel`). A folded item with an issue takes its status's colour; the open item's border is 3 px ink.
- **Item names are loud:** `--text-title` in Anton, folded and open, with a › straight after that turns down when it's open. The open item's header stays pinned at the top while you scroll its parts.
- **Parts are cards inside the item:**
  - 2 px `--line` border, 8 px ink left edge, `--radius-control`, `--bg` background (a step darker than the item), 24 px apart
  - header: a **numbered circle** (32 px, ink fill) then "For the chestnuts" in `--text-heading`, times on the right. Pinned under the item's header while you scroll that part.
  - a single-part item shows a plain "Steps" tag instead of a number and name
  - the finishing card has a Rhubarb edge and "Last of all" where the number would be
- **Steps are one-line rows** inside a part: number, a mini swatch of the step's bar, what (bold), mins, where, any reminders, then a **›**; the whole row opens the step. One step open at a time, in a 2 px ink box, with a **Done** button (primary).
- **Hold sentence:** "Ready [30] mins earlier than it's needed, and holds for [60] mins." with the numbers as inline inputs.
- **Status** uses pills: pink "!" clash, yellow "?" worth a look, blue "✓" fine.

## Removing things

A modal box names what's going and offers **Keep it** (primary, first and focused) and **Remove** (secondary). The other boxes that ask before something goes work the same way: "Keep rehearsing", "Keep what's here", "Keep it done". On the iPad it rises from the bottom.
