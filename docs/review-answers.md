# Mise en Placid: answers from the code

**Superseded, and kept as history.** This is a read of the code as it was on 15 December 2026, and most of it has since changed. What's decided now is in `design-decisions.md` and `DESIGN.md`.

15 December 2026. Line references are to commit `0d1ee49`, which is the current `origin/main`. Nothing but this file was changed.

**How it was checked.** I read all the app code, ran its tests (79 pass), and ran two kinds of experiment: the planning code on its own, and a local copy of the app in WebKit and Chromium. "Measured" below means one of those. I have no iPad here, so anything about iPadOS itself is marked as such.

**Five things to know first**

1. **The screenshots flatter the real day.** They are rehearsals, where the app assumes anything unticked went to plan. On the real day it assumes nothing. The calm-day plan at 13:20 on the day with no ticks shows 7 late jobs and 8 clashes, says the turkey will be ready at 17:40, and Placido can't fix it (D1).
2. **Typing on Food and Kitchen is thrown away every 30 seconds** in WebKit, Safari's engine, if you are mid-field (D2).
3. **Real ticks are safe from Placido's fix.** What moved in I2 was assumed, not ticked (A2).
4. **There is one bold typeface, not two** (A8).
5. **A share link and Add to Home Screen probably work against each other** on an iPad. Test that before building either (D, "Where the decisions meet the code").

---

## Part A: questions the screenshots could not answer

### 1. Does cook mode scroll to now? Is its header pinned?

**Yes to both, but the scroll does not help much.** On entry it scrolls to the first row that isn't finished (`js/app.js:144–152`). In mid-rehearsal that is the turkey, under way since 10:30, so it only moves 111px. Measured at 1366×1024:

| Plan | Scrolls | Rows on screen | Of those, finished | First not-started row |
|---|---|---|---|---|
| Mid-rehearsal | 111px | 13 | 11 | y = 1083, below the fold |
| Gone wrong | 131px | 12 | 10 | y = 1595 |
| Calm day | 111px | 14 | 1 | on screen |

- It scrolls on entry, when the rehearsal slider moves, when the order changes, when the plan changes, and when switching to or from real time. It does not follow the clock after that.
- With "Order by oven" on, or on a day that isn't the plan's, it opens at the top.
- The header is the same pinned strip as Plan's (`.daytop`, `css/app.css:58`).

### 2. When the fix is applied, which steps can move?

| Step | Moves? | Why |
|---|---|---|
| Ticked started | **No** | Start comes from the tick; end is start plus duration, or now once overdue (`js/model/progress.js:59`). It keeps its oven, shelf and tin (`js/model/planner.js:21`) |
| Ticked done | **No** | Start and end both come from the tick (`progress.js:58`) |
| Assumed (rehearsals only) | **Yes** | Nothing is stored. Its time and its state are worked out again from the new plan (`progress.js:44–50`), so "done" can become "started" or "not started" |
| Time passed, no tick, real day | **Yes** | It counts as not started, is drawn as starting now, and is "late" (`progress.js:60`). After the fix it gets its new start if that is still ahead; otherwise it stays at now |
| Not due yet | **Yes** | All move with their course, and oven steps may change oven |

**So I2 happened only because the ticks were assumed.** I replayed the gone-wrong moment as a real day with every past step ticked: 15 steps unchanged, including every ticked one, and the 12 not-started ones moved 20 minutes.

Three things around this:

- **A test exists**, "the fix never moves a started or done step" in `tests/model/fix.test.js`, but it checks two steps and only the "serve later" kind of fix.
- **Oven on, oven off and wash-up rows** are recalculated every time, so they always move.
- **Table jobs never move.** Their deadline is a clock time, so when dinner moves to 14:50, "Light the candles" is still due by 14:25.

### 3. One tap on an empty tick: started or done?

**Started.** A second tap means done; a third asks "Keep it done / Still going / Not started" (`progress.js:18–26`).

- A mistaken first tap can only be undone by tapping again to "done", then choosing "Not started".
- In a rehearsal, tapping an assumed-started tick marks it done.
- Zero-length jobs get no special treatment, so they need two taps. After the first, the job reads "overdue" a minute later (measured). The example has none; its shortest job is 5 minutes.

### 4. After "Not now", does the box come back? Is there a second proposal?

**The box is back immediately.** "Not now" only discards the proposal (`app.js:253`), and the broken box shows whenever something is broken. Asking again gives the **same proposal**, because the search always takes the first or best answer. A different one appears only if the time, a tick or the plan has changed. There is no "try something else".

### 5. What does "Rehearse" do that the slider does not?

**It starts at the beginning of the day,** at the first step's start (`app.js:265–271`). The slider starts a rehearsal at whatever time you drag to. While rehearsing, the same button becomes "Use real time", which **deletes the rehearsal's ticks without asking** (`progress.js:37–40`). A rehearsal's clock does not run; it moves only when you move it.

### 6. Can steps, parts or foods be reordered?

**No.** There is no move function in `js/model/edit.js` and no drag. New steps, parts and foods go on the end. To insert a step in the middle you retype everything after it.

### 7. Do edits save as typed? Is there any undo?

- **They save when you leave the field,** not per keystroke (`app.js:328–346`). Selects and checkboxes save at once. "Done" only closes the editor.
- **No undo anywhere.** Every "Remove" asks first. Escape does not revert a field.
- Text not yet committed can be lost: see D2.

### 8. Which font renders the headings? Is the wider face intended?

**It is the same font at the same weight: Atkinson Hyperlegible Next, 700,** for row titles, section headings, Next titles, sheet titles and name fields. The same words set at one size in each style come out the same width to a hundredth of a pixel.

**What you saw is an artefact of the shots.** They were taken at one pixel per point, where letter heights snap to whole pixels. At 17px the letters round up and look tall and narrow; at 14, 20 and 22px they round down and look wide. At double density, which the iPad has, the difference goes. Nothing to fix; the shots should be taken at 2×.

### 9. How are times stored? Do the inputs set a step? Why seconds?

- **Stored** as `"HH:MM"` text, 24-hour, no date (`js/model/time.js:3`). Ticks and the rehearsal time are minutes since midnight.
- **No `step` is set,** so the browser default of one minute applies. The stored value in the WebKit run is `14:30`; the seconds are how desktop Linux WebKit draws the control. I expect the iPad to show hours and minutes only, but can't confirm it.
- **A trap:** if a browser ever hands over seconds, the app stores `14:30:05`, can't read it back, and silently plans that course for midnight (measured). Worth a one-line guard.

### 10. What does a fresh "My kitchen" contain?

`js/model/store.js:152–171`: one fan oven, 46×40cm, with an upper shelf (18cm headroom) and a lower shelf (22cm), both "crisps well"; four hob zones, "Zone 1" to "Zone 4". Kit: large and medium roasting tins, a baking tray, a big and a medium saucepan. "+ New kitchen" gives nearly the same, called "New kitchen".

### 11. What happens to a deleted kitchen's plans?

**They switch to the first remaining kitchen,** and the confirm box says so (`js/model/kitchens.js:82–86`). The last kitchen can't be deleted. Hob zones and pinned ovens don't carry across. Deleting Home left the calm-day plan with 10 issues, starting with four foods needing a new hob zone (measured). There is no undo.

### 12. What does Download export? Is Food's import the same thing?

**Download is everything:** every plan, kitchen, piece of kit and tick, and which cards are open. Only the light/dark choice is left out.

**Food's "Import a saved plan" opens the same Save and load box** (`js/views/food.js:48`). Loading always **replaces everything**; it never adds one plan. That makes the label misleading: importing last year's Christmas would remove this year's, after a warning.

### 13. Is "Double oven" one temperature?

**Yes.** An oven here is one space with one temperature and any number of shelves. Two overlapping foods more than 15°C apart in it is a clash (`js/model/events.js:50`). The example's "Double oven" sits beside a separate "Single oven", so it reads as one cavity of a two-cavity cooker. If hers has two doors with separate controls, it should be entered as two ovens. **Question for Helen.**

### 14. Oven on, oven off and wash rows have no tick. Deliberate?

**Specified, but no reason is recorded.** `docs/SPEC.md` lists them as "rows that can't be ticked". The practical cause is that they aren't stored: they are worked out afresh each time, and their ids contain their time (`events.js:65`, `:72`, `:109`). A tick on one would be lost as soon as the plan moved. Making them tickable is right, but each needs an identity that survives a move. See phase 3.

---

## Part B: where the review is wrong

| Finding | What is really true | Evidence |
|---|---|---|
| Verdict, V5: "no token layer" | Half right. Every colour is already a token with light and dark values, and so are the fonts, the gutter and two radii. Type sizes, spacing and most radii are literals | `css/tokens.css`; no literal colours in `css/app.css` |
| V3: washing, resting and jobs use the status hues | They look alike but are separate tokens (`--wash`, `--rest`, `--task`), so reassigning them is a one-line change each | `tokens.css` |
| V5: two bold faces | One face, one weight. A 1× rendering artefact | A8 |
| V7: logo starts at 23 | The header's gutter is 20, like the rest of Plan. The other 3px is blank space inside the robot drawing | `css/app.css:19` |
| V9: white spinners, "Choose File", native select | Partly the desktop engine. The select on Food is themed; only "Switch meal" isn't. iPadOS draws its own controls and I don't expect number spinners there | `app.css:74`, `:205` |
| V17: serving times show seconds | Desktop WebKit's drawing; the value is `14:30` | A9 |
| V20: lines run through row text on the phone | Only on finished rows. Fading the row also fades the patch that hides the line. Fixing V10 fixes it | `app.css:110`, `:152` |
| I1: can't tell if it scrolls | It does, and the full-page shots were scrolled back to the top before capture. **The finding still stands** | A1; `tools/shots.py:227–230` |
| I2: past rows re-timed, done became started | Only assumed steps. Ticked ones don't move. The rest of the finding is right | A2 |
| I3: the target is 32px | The tappable area is 40×40, from an invisible border. Still under 44 | `app.css:92`; measured |
| I3: the tick box has no way to close | "Keep it done" closes it, as do tapping outside and Escape. Nothing says so | `app.js:233`, `:356` |
| I5: the cook-mode title is a live field | Touch is switched off on it; a tap does nothing. A keyboard's Tab key can still reach it | `app.css:177`; measured |
| I11: nothing marks the kitchen in use | "Used by: …" lists the plans by name. It doesn't single out the current one | `js/views/kitchen.js:54` |
| I11: headroom to the shelf or the roof? | The field's hint says "to the shelf above", but shows only when it is empty | `js/strings.js:468` |
| I13: the Key has no close control | Its button toggles it and stays on screen. Nothing inside the panel says so | `app.js:257–262` |
| I15: "the Microwave combi" capital | The oven's name as typed. The app doesn't change the case of names | `strings.js:198–201` |
| I16: a clash would show as an overlap | Not on a shelf. Two tins may share one at the same time if they fit, so an overlap is often fine | `js/model/geometry.js`, `events.js:53–62` |
| I17: the theme switch is 30px | The tappable area is 44px tall. Text links are 44px too, except "Open all / Close all" at 40 | `app.css:330`, `:280`, `:225` |

**Confirmed where the review was unsure**

- **I13:** "! 1 clash: see Food" does leave cook mode. It is a plain link to the Food page.
- **I6:** worse than described. The Next strip lists only moments at or after now, so "Turn the oven on" vanishes a minute after it falls due, ticked or not, and nothing goes late (measured). Reminders to baste or turn do the same.
- **I7:** worse than described. See D3.

---

## Part C: what the later phases will need

### Type

All in `css/app.css`. Three families: Anton, Atkinson Hyperlegible Next (variable, 200–800) and IBM Plex Mono (500 only). There are 19 distinct pixel sizes.

| Family | Weight | Size (px) | Where |
|---|---|---|---|
| Anton | 400 | 40 | Open food name; page titles and "Kit used" on wide screens (`clamp(28px, 4vw, 40px)`) |
| | | 36 | "MISE EN" |
| | | 34 | Folded food name |
| | | 28, 26 | Food names at phone width, open and folded |
| Atkinson | 300 | 28 | "placid" |
| | 400 | 26 | › on step rows |
| | | 17 | Body; quiet buttons and links |
| | | 16 | Field values; detail in the Next strip |
| | | 15 | Row detail, notes, hold sentence, Key |
| | | 14 | Reminder lines under a step; plan counts on kitchen chips (the browser's "small", 14.2) |
| | | 13 | Field labels, notes on Kitchen |
| | 700 | 26 | Sheet titles |
| | | 24 | Arrow on a food card |
| | | 22 | Next-strip titles, plan name, food name field, kitchen name field |
| | | 21 | Part headings |
| | | 20 | Section headings |
| | | 19 | "Plan" in the nav, part and oven name fields |
| | | 18 | Fix button, oven-group headings |
| | | 17 | Row titles, buttons, fix-box sentence, kitchen chips |
| | | 15 | Switch meal, "Step 1" |
| | | 14 | Row status line, pills, "Could do now" label |
| | | 13 | "Steps" and "Last of all" tags |
| | | 12 | Footer and theme switch (capitals) |
| | 800 | 20, 17, 11 | Status symbols, ticks, ticks in the Key |
| Plex Mono | 500 | 60 | Cook clock |
| | | 24, 22 | Next-strip times; clock-bar time |
| | | 18 | Part number |
| | | 16 | Row times, hold-sentence numbers |
| | | 15 | Step number |
| | | 14 | Tagline, "(rehearsal)", "by 14:05", part times, minutes, paste box |
| | | 13 | Axis, "late" pill |
| | | 12 | "from 12:00" under a row time |

One inline size sits outside the CSS: "Load a saved copy", 20px (`js/views/sheet.js:68`).

### Colours

**All are custom properties** in `css/tokens.css`, each with light and dark values. Literals exist only in `manifest.webmanifest`, the two `theme-color` tags in `index.html`, and `icons/`.

| Use | Token | Light | Dark |
|---|---|---|---|
| Page, card, tinted panel | `--bg`, `--panel`, `--paper` | `#fbf3d9` `#fdf8ea` `#f1e9d0` | `#16110e` `#221d1a` `#1d1815` |
| Text, muted text | `--ink`, `--soft` | `#1c1714` `#5e544b` | `#f3ede4` `#b9ae9f` |
| Text on pink, both themes | `--ink-fixed` | `#1c1714` | same |
| Dividers **and** edges of controls | `--line` | `#d3cbb5` | `#332e2a` |
| Brand pink | `--pink` | `#ff2d78` | same |
| Pink text, served line | `--pinkk` | `#c4009a` | `#ff5fae` |
| Broken: line, fill | `--bad`, `--badbg` | `#c4009a` `#fde0ef` | `#ff5fae` `#4a1032` |
| Late or worth a look: rail, line, fill | `--warn`, `--warnline`, `--warnbg` | `#f2c200` `#8a6d00` `#fff2b3` | `#ffd84d` `#ffd84d` `#3d3400` |
| Fine, under way, now, focus ring, Placido, "placid" | `--ok`, `--okbg` | `#1f5fbf` `#dde8fb` | `#5ab8f0` `#10324d` |
| Oven bars; also part edges and numbers, add-link underline | `--oven` | `#6d49d2` | `#a98bff` |
| Hob | `--hob`, `--hob-stripe` | `#c86000`, white 30% | `#ff9a4d`, same |
| Hands-on | `--hands`, `--handsbg` | `#00989d` `#d4f1ef` | `#4fd1d6` `#0f3a3b` |
| Rest | `--rest`, `--restbg` | `#a48300` `#f4e6b8` | `#d9b54a` `#3a3115` |
| Oven heating | `--heat` | `#ff2d78` | `#ff5f9a` |
| Wash | `--wash`, `--washbg` | `#4862dc` `#e3e8fb` | `#8a9cff` `#1c2554` |
| Table job | `--task` | `#b37600` | `#e0b24d` |
| Markers on bars | `--onoven` | `#fbf3d9` | `#16110e` |
| Behind boxes, shadow | `--scrim`, `--shadow` | `rgb(20 8 20 / .55)`, black 18% | same |

### Radii, borders, spacing

| | In use | Tokens |
|---|---|---|
| **Radius** | 4, 6 (bars); 10 (buttons, toggles, text boxes); 12 (step editor, shelves, table jobs, chips, issue list); 14 (fix box, parts, ovens, courses); 16 (food cards, panels, Key); 20 (sheets); 999px (pills); 50% | `--radius` 10, `--radius-card` 16 |
| **Border** | 1px rows and dividers; 2px almost everything; 2.5px ticks and some bars; 3px open food, sheets, now line, clash ring; 4px nav underline; 5px row edge (a shadow); 8px part and oven edge | `--part-edge` |
| **Gap** | 2, 4, 6, 8, 10, 12, 14, 16, 18 | none |
| **Padding** | 1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 40, 60, 64, 120 | `--gutter` 20 |
| **Margin** | 2, 4, 6, 8, 10, 12, 14, 16, 18, 22, 24, 28, 44 | none |
| **Control height** | 26, 36, 40, 44, 48, 52 | `--touch` 44 |

`sheet.js:54–59` also has three inline margins.

### Buttons and links

| Class | Looks like | Used for |
|---|---|---|
| `.btn` | 2px ink outline, bold | Not now, OK, Keep it here, nudges, the three tick-box choices, Load it, Let Placido choose everything |
| `.btn.pink` | **Ink** fill, custard text | Do it, Start cooking, Download, Add to the menu, Done (step editor) |
| `.btn.danger` | Identical to `.btn.pink` | Remove, Replace |
| `.btn.ghost` | Pale outline, regular weight | Close, Keep it, Keep what's here, Copy, Import, Delete, Load the example, Start again, most Removes |
| `.btn.add` | Dashed ink outline | Adds, except steps and foods |
| `.btn.fixbtn` | Rhubarb fill, ink text, 18px | Placido, please fix this! |
| `.tl` | Bold link, purple underline | Add a step |
| `.tl.soft` | Muted link, pale underline | Remove this part, Remove … from the menu |
| `.allbar button` | Muted bold underlined | Open all, Close all |
| `.seg button` | Joined pair, ink when pressed | The two toggles |
| `.clock button` | Pale outline, 40px | Rehearse, Use real time |
| `.kchip` | Pale card; pink inset when chosen | Kitchen picker |
| `.keybtn` | Ink pill with shadow, fixed | Key |
| `.cookexit` | Pale pill, fixed | Done × |
| `.clashnote` | Pink box | "! 1 clash: see Food" |
| `.tick` | 32px circle | Ticks |
| `.dmain`, `.sline`, `.dhead` | Whole rows | Open a step sheet, a step editor, a food |
| Nav links, footer links | Bold muted; capitals underlined pink | Header; footer |

**No class has a pressed style.** There is no `:active` rule in the CSS. Hover exists on five things: plan rows, step rows, the plan name, footer links and the GitHub mark.

### How cook mode is built

**It is the Plan page with parts hidden.** `#cook` shows the Plan view and puts `cook` on the body (`app.js:48`, `:78`); `css/app.css:174–186` hides the header, clock bar, footer, Kit used, Start cooking and Switch meal, and shows the clock and exit. The markup, rendering and row code are shared. The rows, the Next strip and the fix box are separate functions that return HTML (`dayHTML`, `nextHTML`, `fixHTML`), so a new layout can reuse the calculations behind them.

### Where each status comes from

"Where" is the code that decides it; the class is what `app.css` colours.

| Status | Decided in | Row | Elsewhere |
|---|---|---|---|
| Broken | Issues marked `bad`: `events.js`, or a food not ready in time, `progress.js:78–81` | `.bad`: pink ring on bar, "!" | `.fixbox`, `.p-bad`, `.issuelist .bad`, `.dish.is-bad`, `.clashnote` |
| Late | `progress.js:60` (steps), `:95` (jobs) | `.late`: yellow fill and edge, "?" | "? late" pill in Next |
| Overdue | `progress.js:59`, `:94` | Also `.late` | Same pill |
| Worth a look | Issues marked `warn`: `hands.js`, `events.js`, `progress.js` | `.warn`: dashed ring, "?" | `.p-warn`, `.issuelist .warn`, `.dish.is-warn` |
| Fine | No issues | Nothing | `.p-ok`, `.issuelist .ok`, "✓" |
| Under way | State `started` | `.cur`: blue edge and status line; half-blue tick | |
| Done | State `done` | `.past`: 42% opacity; ink tick with ✓ | |
| Assumed | `implicit` on the state, rehearsals only | `.imp`: dotted if started; same disc at 75% if done | |

**Symbols are plain text characters** typed into templates in about ten places: `plan.js:109`, `:125`, `:204`, `:207`; `sheet.js:51`, `:60`, `:96`; `food.js:19`, `:31`, `:148`; and the "!" inside the `day.clashes` string. Rows pick a symbol in one place (`plan.js:125`), but the fill, ring and blue edge are independent classes. That is why V11 shows three colours at once.

### What is saved

- **Where:** one JSON document in the browser's localStorage, key `mise-en-placid`. The light/dark choice has its own key.
- **Shape:** `{ app, schema: 1, currentPlanId, kitchens[], kit[], plans[], ui }`. Each plan holds its courses, foods, parts, steps, jobs, and two separate sets of ticks: `progress` (real) and `rehearsalProgress`. Full shape in `docs/DATA_MODEL.md`.
- **When:** after every redraw, including the 30-second one, changed or not (`app.js:76`).
- **Size:** the four-plan example is 52KB as saved, 31KB without its spacing. Compressed for a link it is about 4,400 characters, or 3,400 for one plan with its kitchen and kit. **A share link is feasible.**

| When it can't be read or saved | What happens | On screen |
|---|---|---|
| Broken JSON, or from a newer version | Starter plan shown, saving stops, the original left alone (`app.js:24–31`) | Nothing |
| Readable but damaged, such as a plan with no foods list | The app crashes while drawing | Header only, blank page |
| Storage full or refused | Carries on without saving (`app.js:33`) | Nothing |
| A file being loaded can't be read | Refused, nothing changed | A clear message |

### What the screenshot script can do

`tools/shots.py` shoots fixed scenes in WebKit (forced states in Chromium) at three sizes in both themes, with the clock fixed. Each scene can alter the example plan first, then click things.

| Wanted | Today | What it takes |
|---|---|---|
| Colour-blind version | No | Small, and proven here. PIL and numpy are not in the container, so do it in the browser with an SVG filter using the Machado matrices. It reproduced V2: the fix button went grey and the box blue |
| One-third "glance" version | No | Small; the same trick, also tried |
| A step late at its own time | No; only a late *job* and an overdue turkey | Small. Mark one step "not started" in the mid-rehearsal scene. Tried: "Roast potatoes: should have started 13:15". No change to the example file, which the planner tests also use |
| Cook mode as it really opens | **No.** Full-page shots scroll to the top first | Add viewport shots for `cook-*` |
| iPad pixel density | No, 1× only | One setting. Fixes the A8 artefact; files get bigger |
| A real day | One Plan scene, three ticks | Add cook mode with no ticks, some ticks and all ticks. **The most valuable addition** |

`kitchen-sink.html` draws its components through the app's own code. It leaves out the Kitchen page, the clock bar, Save and load, the Next strip and cook mode as a whole. Those need adding in phase 1, or changes to them won't be seen.

---

## Part D: my view

### Fragile or unfinished, and not in the review

**D1. The real day depends on every tick.** On the day, an unticked step is treated as not started, so everything after it is pushed back from now. The calm-day plan with nobody ticking (measured):

| Time | Late | Clashes | What Placido offers |
|---|---|---|---|
| 11:00 | 1 | 2 | Serve at 15:20 instead of 14:30 |
| 12:00 | 2 | 2 | Serve at 16:20 |
| 13:20 | 7 | 8 | "This one needs a human" |

- One forgotten tick stays late for ever, even if a later step of the same food is ticked done.
- This is what cook mode will look like on the 25th after a busy half hour, and no screenshot shows it.
- **I'd add two things:** ticking a step also settles the earlier steps of the same food, and one button says "Everything up to now went to plan". Both fit anonymous ticks. **Question for Helen.**

**D2. The 30-second refresh discards typing.** On real time, which is how every new plan starts, each page is rebuilt every 30 seconds (`app.js:372`). In WebKit, text in a field you haven't left is lost and the old value returns; Chromium keeps it. It may also close an open time or date picker on the iPad; I couldn't test that. Coming back to the tab redraws too (`app.js:369`). Small fix, and it should go first.

**D3. Saved data can be lost in four more ways.**
- **Two tabs open:** the older one overwrites the newer one's edits within 30 seconds (measured).
- **After unreadable data:** "Download" exports the starter plan, not the unreadable one. "Start again" or a successful load then overwrites the original.
- **Damaged but readable data:** a blank page, as above.
- **Storage full:** no message.

**D4. Placido's clash fix ignores the clock and the ticks.** The "ready earlier" fix works from the plan as written (`js/model/fix.js:43`). With the turkey truly in the oven it offered "Have Turkey ready 10 mins earlier… Everything else fits." Doing it changed nothing and the clash stayed (measured). The "serve later" fix is sound.

**D5. Brushing the slider on the day starts a rehearsal.** Real ticks are kept but hidden, and the clock stops. Nothing warns you. Cook mode has no slider, but it does stay in the rehearsal.

**D6. Smaller things.**
- **Midnight:** "now" exists only on the plan's date. Work the night before can't be ticked, and a late dinner loses its now line at 00:00.
- **Any-time jobs** can't be ticked at all, so "empty the dishwasher" never goes away.
- **Speed:** a normal redraw is about 50ms here. With nothing ticked at 13:20 it is 0.5s, and the fix search 1.7s. The iPad is untested. Every tick calculates twice.
- **Keeping awake:** if the iPad refuses, nothing says so. Support in Home Screen apps came later than in Safari, so check on hers.
- **Poor wifi:** the app tries the network first with no time limit (`sw.js:55`), so a weak signal could stall opening it. Fully offline is fine.
- **Rehearse with an empty plan** shows "NaN:NaN".

### Where the decisions meet the code

These need an answer before the phase that uses them.

| Decision | The catch | Suggestion |
|---|---|---|
| The fix never moves a step "whose time has passed" | On the real day, a passed and unticked step may simply not have happened. If it can't move, it stays late for ever | Never move ticked steps. In a rehearsal, also freeze the assumed ones. On the day, let unticked steps move |
| A share link, and Add to Home Screen | As far as I know, an iPad Home Screen app keeps its own storage apart from Safari's, and links open in Safari. A shared plan would land in the wrong place | Test on her iPad first. "Paste a plan" inside the app would work either way |
| A share link carries one plan | Loading replaces everything (A12) | "Add this plan" has to be built first |
| The list starts at the first late or under-way row | A three-hour roast is always under way, so that row is near the top (A1) | Fold **every** finished row, wherever it sits, not just those above the start |
| A 56px tick on each Next card | Many Next entries aren't steps: "Turkey out of the oven", "Baste", "Turn the oven on". Only a step's start has a tick today | Decide what a tick means on each. I'd say: out = done, baste = done, oven on = done in one tap |
| `#8f8672` is at least 3:1 | It is 3.25 on the page, but **2.97** on the tinted panel, which is the now column's background, and 2.82 on the late tint | Slightly darker, or ink on tinted surfaces |
| All times in mono, inside sentences too | Sentences are built as plain text, some of them in the planning code, then made safe as a whole. 25 strings contain a time | Mark times in the text and convert at the last step. A job in itself |
| Lanes by oven shelf | Two tins on one shelf is legal (Part B, I16) | Let a lane split in two. Mark clashes explicitly |
| Four button styles | Toggles, kitchen chips, whole-row buttons and the nav fit none of them | Name a "toggle" and a "row" style as well |

`docs/SPEC.md` and `docs/DESIGN.md` still say pink means broken, Placido is blue and cook mode has toggles. Each phase should update them, or the next session will follow the old rules.

### Answers to the open questions in the decisions file

- **What one tap means:** started (A3).
- **Which steps the fix may move:** everything not ticked (A2).
- **The second typeface:** there isn't one (A8).

### The phases

| Phase | Size | Main risk | Needed first |
|---|---|---|---|
| **1. Tokens** | Medium | Every page shifts slightly at once, and parts of the app aren't in the kitchen sink. The time component is the fiddly piece | Dark-theme values. The 3:1 edge on tinted panels. Missing components added to the sink |
| **2. Status system** | Medium | Status is drawn in ten or so places, so old and new can mix. The hazard stripe past serving needs each row to know its serving time | Phase 1. Colour-blind shots, so every change is checked |
| **3. Cook mode** | Large | Splitting it from Plan without two copies of the timeline. Tick meanings on cards. It can only be proved on the iPad | Phases 1 and 2. Oven and wash ticks that survive a move. An answer on D1. The canvas pictures |
| **4. Safety** | Large as written; its logic is medium | Undo must restore the serving times **and** Placido's oven choices. Anything new in the saved data must be optional, so old files still load | Nothing, for the logic. Phase 3's layout, for the preview and the banners |
| **5. Plan details** | Medium to large; lanes are most of it | Shared shelves in lanes. Regressions in cook mode, which shares the timeline | Phases 2 and 3 |
| **6. Food, Kitchen, first run, wording** | Large | Food's layout isn't agreed yet, and it is the biggest form in the app | Phase 1, a yes on board "D", and the iPad test for the share link |

Three notes that change the sizes:

- **The fix preview is cheaper than it looks.** Placido already works out the whole new plan to make his proposal, then discards it (`fix.js:22`).
- **"Why he chose this oven" is dearer than it looks.** The search keeps scores, not reasons. Explaining a choice means scoring the alternatives again.
- **The share link, "last backed up" and reordering are in no phase.** I'd put the first two with phase 4 and reordering with phase 6.

### The order I would use

**Yes, differently: split phase 4 and bring its logic forward.**

0. **First, small fixes with no design in them:** D2, the two-tab overwrite, the seconds guard, and a warning when saving fails. Then publish and put it on the iPad, because four answers above depend on that device. Publishing is by hand; I could not see a live site.
1. **Tokens.**
2. **Status system,** with the colour-blind and glance shots.
3. **Safety, the logic:** freezing and undo for the fix, D4, tickable oven and wash rows, catching up on missed ticks, and keeping an unreadable copy. Nearly all of it is testable without a screen.
4. **Cook mode,** with the preview, undo and banners built straight into the new layout.
5. **Stop and rehearse on the iPad,** then change nothing before the 25th.
6. **Plan details,** then **Food and Kitchen,** in January.

**Why:** built in the order given, cook mode would be made without ticks on oven rows or any undo, then reopened for both. The safety logic is also what matters most if time runs out before the new layout is ready.

**If only three things are done before the 25th:** D2, a way to catch up on missed ticks (D1), and an undo for the fix.
