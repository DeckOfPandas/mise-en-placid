# Mise en Placid — tests to write first

The test runner is Node's built-in one (`node --test`), with no npm packages. Tests cover the logic modules, which never touch the page.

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

## Events (`events.js`)

- First use turns the oven on 15 mins before; up 10, down 5; off after more than 45 mins idle; off at the end.
- A conventional oven shows +20°C in the text, never in the stored data.
- Kit reused by two different parts creates a wash row between the uses. A gap under 10 mins raises a worth-a-look. Plates never create a wash row.
- The hob bridge clashes with either of its zones.

## Saving and loading (`store.js`)

- A schema 1 document round-trips through download and load unchanged.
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
- In a browser (`browser/test_controls.py`): how big every control's tappable part is, that no two ticks in Next overlap, one left edge per page, the times and titles on Plan in straight lines, "Start cooking" pink only when nothing is broken, and that a press shows.

## Status (`views/status.test.js`)

- A row has one status, the worst, and never the badge of another: over every example plan and the real day at several times.
- No status symbol is drawn outside its badge or its tick, and each is written once in the code.
- The answer box's choices for each kind of job.
- The hazard stripe is measured against the bar's own course.
- The Key has every mark those days draw.
- In a browser (`browser/test_ticks.py`): nothing covers a tick while Undo shows, on an iPad either way up and on a phone.

## A few smoke checks on the page (optional, later)

If Helen wants them, add Playwright smoke tests at the end:

- Plan renders the example with no console errors.
- Tapping a row opens its detail sheet.
- Removing a step asks first.

## Which version this is (`version.test.js`)

- What publishing writes is the short commit and its date, and the app can read it. A copy that wasn't published says so.
- In a browser (`browser/test_offline.py`): the first opening after publishing is the new version, even within the 10 minutes GitHub Pages lets a browser reuse a file.
