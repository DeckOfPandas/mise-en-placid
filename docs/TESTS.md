# Mise en Placid — tests

Two kinds. The logic modules, which never touch the page, and the views, as the HTML they return, run in Node's built-in runner with no npm packages: `node --test 'tests/**/*.test.js'`, which CI runs on every PR and push. What only a browser can show (typing, taps, two tabs, saving, offline, what's drawn in cook mode) runs in WebKit and Chromium through Playwright: `python3 -m pytest tests/browser`. CI doesn't run those.

As in Helen's other projects, tests are **experiments**: write down how it should work, then make it work. Prefer a few precise tests with failure messages that explain themselves ("expected the medium roasting tin and the enamel tray to share a 46×40 shelf") over many vague ones.

## Timing (`schedule.js`)

- A single-part item with no finish ends its last step at `servedAt − readyEarlyMins`. Its steps run back to back, ending there.
- With a finish: the finish ends at `served − finish.readyEarlyMins`, and each part ends at the finish's start minus its own `readyEarlyMins`.
- Two courses: items work back from their own course.
- Ready early by more than the hold raises a worth-a-look naming the part.
- Reminders: `afterMins` 20 and `everyMins` 20 on a 60-min step give moments at +20 and +40, not +60. With `everyMins` null, once only.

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

The fixture (`fourSetups()` in `tests/helpers.js`) is one oven with four setups: Two shelves (lower 10, upper 15), Tall below (lower 21, upper 5), Tall above (lower 6, upper 21) and One shelf (lower 26). The uppers crisp; the lower doesn't.

1. With one setup an oven, the four example plans come out as they did: placements, rows and issues (`tests/fixtures/plans-on-schema-1.json`).
2. A tall roast until 13:00, then two deep tins from 13:10: a tall setup first, one move, both tins placed.
3. A plan that fits one setup has the "Set" row, 5 minutes before the oven goes on, and no "Move" row.
4. Food on the lower shelf stays in through a move when it fits both headrooms, and blocks the move when it doesn't. Two foods that no one setup holds together are a clash that says so.
5. A tall dish that wants crisping, with a short one that doesn't: tall above.
6. A step ticked as started holds its shelf through a re-plan and through Placido's fix, and the oven is never set without it.
7. A shelf row's tick survives the plan moving 20 minutes, and its id is never built from its time. If Placido chooses another setup, its row is another row, not the one that was ticked.
8. On the day: unticked after its time is not confirmed; the answer works; "Everything up to now went to plan" settles it; a late one moves nothing.
9. Loading: a document saved before setups (`tests/fixtures/saved-by-schema-1.json`) loads and plans the same; saving again changes nothing; unknown fields are kept.
10. Maximum temperature: as the dial reads, so a conventional oven's is compared with fan plus 20; nowhere to go says temperature is why; a step pinned to an oven that's too cool is a clash that says so.

**Why the costs are what they are:** one lot of shelf-sharing doesn't justify a move; two lots do; a crisping miss does, and no crisping at stake doesn't; a compromise temperature does, and matching temperatures don't; a move with under 5 minutes costs 4 more, so Placido takes the roomier gap when there is one, and won't rush a move just to crisp something.

Also: an oven turned off before a move has its shelves moved before it's turned on again; shelf names match whatever their capitals and outer spaces, and twins pair up in order.

Drawn (`views/setups.test.js`): Kitchen with one setup (no name, no "how", no remove), with two, and the maximum field; the shelf rows on Plan in both orders, in Next and in cook mode, each with a tick; at one time, the food out, then the shelves, then the turn up; the row's sheet with its shelves; the Key's line.

In a browser (`browser/test_setups.py`): a setup is added on Kitchen, named and removed; the row that moves the shelves is cook mode's first Next card, and ticks and un-ticks; on its one-line row the how line is what's cut, with the food and the time whole; its sheet lists the setup's shelves.

## Events (`events.js`)

- First use turns the oven on 15 mins before; up 10, down 5; off after more than 45 mins idle; off at the end.
- A conventional oven shows +20°C in the text, never in the stored data.
- Kit reused by two different parts creates a wash row between the uses. A gap under 10 mins raises a worth-a-look. Plates never create a wash row.
- The hob bridge clashes with either of its zones.

## Saving and loading (`store.js`)

- A document of the current schema round-trips through download and load unchanged.
- One tap works the plan out once (`test_ticks.py`, in a browser).
- **Loading a file adds its plans** (`adding.test.js`): nothing here changes, each plan cooks as it did where it came from, the same file twice adds nothing, and SPEC.md's rules for plans, kitchens and kit that are nearly the same. The Christmas example comes out with the same schedule, ovens, shelves and tins in a fresh browser and beside kit with the same names at other sizes, and the plans already there don't change.
- **The prototype's Christmas example (`v:4`) imports:** 2 plans; 11 items in the first; the cabbage keeps its 3 parts and its finish; reminders become `reminders` with `everyMins` null where blank; `who` fields are gone; kit is a single shared list; kitchens become an array.
- A document from a future schema is refused with a clear message, not half-loaded.
- Unknown fields survive a load-and-save.
- A fresh browser gets the skeleton: one plan, roast potatoes, "My kitchen".

## Windows and hands (`schedule.js` or `hands.js`)

Use the fixture's *calm day* plan (one cook):

- Pigs in blankets' wrapping, from 09:00, is fitted to start at 13:00, clear of the sprouts and the stuffing.
- The sprouts' trimming, from 13:30, is squeezed to start at 13:30 exactly: critical, with a worth-a-look naming it.
- Two fixed hands-on steps overlapping with one cook give one worth-a-look; with two cooks, none.
- A step moved earlier pulls its part's earlier steps back with it.

## Progress (`progress.js`)

- *Mid-rehearsal* at 13:20: the turkey's roast is started at 10:30 and ends 13:30; "Lay the table" is late, "should have started 13:10"; unticked steps before 13:20 count as done.
- *It's all gone wrong* at 13:40: the turkey (started 10:50) makes the Turkey item ready at 14:50, after its 14:30 serving: broken.
- On the day itself (`unticked.test.js`), *a calm day* at 13:20 with nothing ticked: no clashes, nothing late, every step at its planned time, and each that's begun not confirmed. A tap on one only asks.
- "Not started" on one of them makes it late and moves what follows it.
- A step ticked as started and never as finished (`unfinished.test.js`).
- What holds still (`moving.test.js`): the same days, moved by Placido's fix and by hand; and what lands in the past is late, not assumed.
- Table jobs move with their course (`jobs.test.js`).
- Undoing a fix keeps the ticks made since (`undo.test.js`).
- Catching up, settling earlier steps, and undoing each of them exactly (`catchup.test.js`).
- Moments: one tap, an identity that survives the plan moving, five minutes in Next and then not confirmed (`moments.test.js`).
- The Next line (`stake.test.js`): a turkey due in at 10:30 with no tick keeps it from 10:31, its time to spare running down and then its minutes late growing, until someone answers or ticks a later step; the time to spare is right to the minute; a job nothing hangs on keeps it for 15 minutes.
- A started oven step keeps its oven, shelf and kit when placing runs again.
- On real time, a plan dated another day has no now: nothing is late and nothing is assumed done.
- Going back to real time clears rehearsal ticks, not real ones.

## Placido's fix (`fix.js`)

- *It's all gone wrong*: the fix moves Main to 14:50 and Pudding to 16:50; after applying it, nothing is late.
- A plan with only a clash gets the "ready earlier" suggestion, not a serving change.
- Over a day under way at several times, rehearsing or not, with nothing, some things or everything ticked: no kind of fix moves anything ticked or assumed, leaves the problem it was asked about, or starts anything in the past.
- Undo after a fix gives back exactly the plan there was.
- The proposal's plan is what "Do it" gives. One left on screen goes once it would no longer work.

## Tokens and controls

- No type size, colour, corner or space is written out anywhere but `css/tokens.css`: not in the stylesheet, the views or the kitchen sink (`tokens.test.js`). The shapes of the timeline marks are drawn in pixels of their own.
- Every button is exactly one of the six control styles; confirm boxes put keeping first and in pink; every removal looks the same and nothing is "deleted"; standalone times come from one function (`views/controls.test.js`).
- In a browser (`browser/test_controls.py`): how big every control's tappable part is, cook mode's included, that no two ticks in the now column overlap, one left edge per page, the times and titles on Plan in straight lines, "Start cooking" pink only when nothing is broken, and that a press shows.

## Status (`views/status.test.js`)

- A row has one status, the worst, and never the badge of another: over every example plan and the real day at several times.
- No status symbol is drawn outside its badge or its tick, and each is written once in the code.
- The answer box's choices for each kind of job.
- The hazard stripe is measured against the bar's own course.
- The Key has every mark those days draw.
- In a browser (`browser/test_ticks.py`): nothing covers a tick while Undo shows, on an iPad either way up and on a phone.

## Which version this is (`version.test.js`)

- What publishing writes is the short commit and its date, and the app can read it. A copy that wasn't published says so.
- In a browser (`browser/test_offline.py`): the first opening after publishing is the new version, even within the 10 minutes GitHub Pages lets a browser reuse a file.

## Cook mode

As HTML (`views/cook.test.js`):

- After any one tick, the rows are in the order of the plan's times, the ticked row's time is what it was, and rows whose times haven't changed are in the order they were in.
- While a tick can be undone, no row changes place or folds, whichever row was ticked.
- The fold's counts, done and not confirmed, and that Show puts those rows back in time order.
- Titles say the food first, reminders included.
- The preview: every row that would move says "Was" and its old time, shows its new one and keeps its place; a bar's ghost is as far behind it as it moves; nothing else has a ghost; rows under way say they stay; the old serving flag and line fade and the new ones are there.
- Placido's bubble gives the number of steps that move, and after Do it "Was" is on those rows only, for as long as the fix can be undone. Undoing the fix puts a step ticked since back at the time the plan first had.
- The status slot: the late card for one late job, bands for more, "and 2 more late" from a third; the not-confirmed band, whole and shrunk. A job at stake is the first card.
- The next course at the foot; the last line's count; another day's banner, with every tick off.
- Held cards: none comes or goes, and a ticked one shows its new tick and asks nothing more.
- The held status slot: a ticked late card keeps its shape and height with its new tick; two bands stay two bands whichever is ticked; "and 2 more late" counts what it stands for and leaves a gap when that's nothing; the not-confirmed band leaves a gap; a newly late job comes in under the held one, and the broken box at the top.
- In cook mode no step's sheet has a control that changes the plan, and it asks what its tick asks only while that's not confirmed. The Key starts with its title, the theme and Close, and ends with the version.

Drawn, in WebKit and Chromium (`browser/test_cook.py`), in the states `tools/shots.py` pictures (`COOK`):

- **Nothing covers a tick or a row,** in every state, at 1366 × 1024, 1024 × 1366 and 390 × 844: each tick and each row is scrolled into view and what's at its corners and middle must be itself. No row lies on another, no block of the column on another, no flag hangs below the header, and the page is no wider than the screen. The same with the Undo line showing.
- **The column never grows past the screen:** every mix of broken box or bubble, 0 to 3 late jobs, the not-confirmed band, the REHEARSAL tag and the "can't keep the screen on" line, at 1024 and 992 px tall, with the example's words and with very long ones. Each must fit with one to three whole cards, with nothing that mustn't be cut cut, and words given up only in the order in SPEC.md.
- A screen under 1100 px wide or 900 px tall has one column, and the page scrolls.
- Only the six cook sizes are on screen, sheets included.
- **A ticked row keeps its place for 8 seconds:** every row in turn is ticked, and no row's place in the list changes, at once or 7 seconds on; Undo puts everything back. Then the row slides into the fold, without the slide under reduced motion. A second tick holds the first.
- **A ticked card keeps its place for 8 seconds,** showing its new tick, in three states, and a tick on a row holds the cards too. Then it leaves and the next card slides to where it was, without the slide under reduced motion.
- **A ticked late job keeps its place for 8 seconds,** as the card, as a band, with the broken box above it and in rehearsal: nothing in the slot or among the cards moves, the same tick stays under the finger, and the row's tick agrees. Then it leaves and the rest slides, without the slide under reduced motion. A tick on the row holds the slot too; Undo puts it back as it was; a held slot that no longer fits is let go and the two columns stay.
- The step sheet in cook mode has no Keep it here and no earlier or later buttons, and has the dotted tick's three answers; Plan's sheet still has them.
- **Everything in the Key can be reached,** at 1366 × 1024, 1024 × 1366, 390 × 844, 1366 × 700 and 390 × 500: the sheet is all on screen, the switch is beside Close (under it on a phone), the top row stays in view when the Key is scrolled to its end, the version is in view there, no swatch runs into its words, and at 1366 × 1024 nothing needs scrolling.
- Show and Hide; the time is part of the tick's target; a minute without a touch takes the list to its top, and a touch starts the minute again.
- The fix: previewed with nothing changed, "Do it" and "Not now" the same size and 14 px apart, done, "Was" still there a minute later, and undone.
- **No control leaves the page:** the only link is Exit cook mode, with each kind of sheet open too; no field but the theme switch in the Key; the plan's name can't be typed in; sheets start at the column's edge.
- **A wake lock is requested** on entering, on coming back into view and on coming back from Plan; the line under the controls shows when it's refused.
- Each tap works the plan out once.
