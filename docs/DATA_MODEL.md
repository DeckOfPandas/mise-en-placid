# Mise en Placid — data model

One JSON document holds everything. It lives in localStorage under `mise-en-placid`, and the same shape is what Download writes and Load reads.

**The non-negotiable:** every saved document carries a `schema` number. Every change to the shape adds a numbered migration, which is a pure function from version N to N+1, with tests. Helen's real use is importing last year's Christmas into a fresh browser, so a plan saved today must still load in December 2027. Unknown fields are kept, not dropped.

## Schema 7

All times are `"HH:MM"` (24-hour, local, no date). All durations are whole minutes. All sizes are centimetres. All temperatures are °C **fan**: a conventional oven displays +20°C, and that conversion is presentation, never stored. Ids are short random strings, unique within their list.

```js
{
  app: "mise-en-placid",
  schema: 7,
  lastDownloaded: "2026-12-16T14:05" | undefined,            // local time
  currentPlanId: "p_x1",

  kitchens: [{
    id, name,
    ovens: [{
      id, name,
      kind: "fan" | "conventional" | "none",                  // how it roasts; "none" never roasts
      grills: true | false,
      microwaves: true | false,
      microwaveWatts: 800 | null,                             // null = not known
      widthCm, depthCm,                                       // inside, wall to wall
      maxDialC: 230 | null,                                   // the most its own dial goes to; null = no limit
      heatMins: 10 | null,                                    // minutes to heat from cold; null = the usual 10
      setups: [{                                              // shelf setups: at least one
        id, name, how,                                        // how: "Upper rack on the middle runner"
        shelves: [{ id, name, headroomCm, crisps: true|false }]
      }]
    }],
    hobZones: [{ id, name, note, occupies: [zoneId, …] | undefined }]  // a bridge occupies two zones
  }],

  kit: [{                                                     // shared by every kitchen and, but for onlyFor and withoutKit, every plan
    id, name,
    kind: "roastingTin" | "bakingTray" | "ovenproofDish" | "casserole" | "plates" | "pan" | "fryingPan",
    size: "small" | "medium" | "large",
    widthCm, depthCm, heightCm,                               // outside, handles in; omitted for pans and frying pans
    noWash: true | undefined,                                 // plates: reusing them doesn't create a wash job
    onlyFor: [planId, …] | undefined                          // came with these plans, so only they use it
  }],

  plans: [{
    id, name, date: "YYYY-MM-DD" | "", kitchenId,
    cooks: 1,                                                 // cooks you can count on
    rehearsalTime: minutes | null,                            // null = real time; each plan has its own
    progress: { [tickId]: Progress },                         // real ticks
    rehearsalProgress: { [tickId]: Progress },                // cleared when going back to real time
    courses: [{ id, name, servedAt: "HH:MM" }],
    items: [{
      id, name, courseId, serveIn, recipeUrl, notes,
      parts: [{
        id, name,                                             // name optional when there's one part
        holdMins, readyEarlyMins,
        neededFor: undefined | { stepId, reminderId },        // what it's needed for when that isn't serving; no reminderId: the step's start
        heightCm,                                             // of the food; blank = low
        whereToFind, madeAheadAs,
        steps: [Step]
      }],
      finish: null | { holdMins, readyEarlyMins, steps: [Step] }
    }],
    jobs: [{ id, name, doneBy: "HH:MM" | null, mins, note,     // null = any time
             courseId: id | undefined }],                     // "For" on Food; none: the first course served at or after doneBy
    withoutKit: [kitId, …] | undefined,                       // kit that was here when it was loaded, and isn't its own
    undo: undefined | {                                       // what Placido's last fix changed, until the next change but a tick
      servedAt: { [courseId]: "HH:MM" }, doneBy: { [jobId]: "HH:MM" | null }, readyEarlyMins: { [partId | itemId + "~fin"]: mins },
      placements: { [stepId]: lastPlacement | null }, progress, rehearsalProgress,
      then: { progress, rehearsalProgress }                   // the ticks just after the fix: any that differ now are kept
    },
    undoAll: undefined | { progress, at }                      // before "Everything up to now went to plan", until the next tick or change
  }],

  ui: { planOrder: "time" | "oven", planWindow: "near" | "all", openItems: { [itemId]: true }, kitchenShown: kitchenId }
}

Step = {
  id, kind: "handsOn" | "oven" | "grill" | "microwave" | "hob" | "rest", label, mins,
  earliestFrom: "HH:MM" | null,           // can be done early, from
  reminders: [{ id, label, afterMins, everyMins: number | null }],   // null = once

  // oven, grill and microwave steps
  ovenId: id | "auto",
  lastPlacement: "ovenId|shelfId|kitId" | undefined,   // the planner's last choice, kept for stability, and where a begun step stays;
                                                       // a microwave step's is "ovenId||"

  // oven and grill steps
  kitId:  id | "auto" | "previous",       // "previous": the dish the step before it in its part is in
  needs: "roastingTin" | "tinOrTray" | "bakingTray" | "ovenproofDish" | "casserole" | "plates" | "any",
  minSize: "small" | "medium" | "large",

  // oven steps only
  tempC,                                   // fan
  wantsCrisping: true | false,

  // hob steps only
  hobZoneId: id | "auto",                  // "auto": Placido chooses the zone
  kitId: id | "auto" | null,               // a pan, frying pan or casserole; "auto": Placido chooses a pan; null: nothing
  minSize: "small" | "medium" | "large",   // used only while kitId is "auto"
  lastPlacement: "zoneId||kitId" | undefined   // Placido's last choice of zone and pan, and where a begun step stays;
                                               // the kit part is empty for a step in nothing
}
```

A hob step's `kitId` is never `"previous"`, and `"auto"` is never the id of a piece of kit. `hobZoneId` names a zone only
when it was set by hand. A zone id the plan's kitchen doesn't have is planned as `"auto"`, and becomes `"auto"` when a
page next draws (`settleZones()` in `js/model/edit.js`). A hob step's `lastPlacement` is written for a step whose zone or
pan is left to Placido, and for any hob step that has begun.

```js
Progress = {
  state: "notStarted" | "started" | "done", startedAt: minutes | null, doneAt: minutes | null,
  saidAt: minutes | undefined,             // when someone said it's not started or, once its time was up, still going
  assumed: true | undefined,               // nobody ticked it: written down when something moved the plan. A rest that
                                           // follows a step finished early has only `state: "notStarted"` and `until`:
                                           // its start is that finish's. In a rehearsal or on another day a move by
                                           // hand writes down nothing else
  due: minutes | undefined,                // when it was due, kept from when the plan first moved after it began
  until: minutes | undefined,              // a rest: when it was to end, kept in the same way
  settled: true | undefined,               // done because a later step was ticked, or by "went to plan": nobody said when it finished
  endsAt: minutes | undefined,             // a finish time someone set: an oven step, while `state` is "started" and
                                           // it isn't `assumed`. Gone once it's ticked done or not started
  asked: Asked | undefined                 // what Placido has asked about that finish time. Kept when the step is done
}

// Placido's question about a roast that will be ready early (PLANNER.md, section 6d).
Asked = {
  at: minutes,                             // the finish time he asked about
  offers: [minutes],                       // the serving moves he offered, the smallest first; [] with `none`
  atMost: minutes | undefined,             // the largest of them, where serving can't move the whole way
  none: true | undefined,                  // serving can't move at all: he said so, with "OK"
  later: true | undefined,                 // put off with "Decide later"
  again: minutes | undefined,              // put off: when to ask again. Missing: there is nothing to ask again about
  gone: minutes | undefined,               // a move put off at its last chance, so no longer offered
  answer: "rest" | "serve" | "ok" | undefined   // answered: he asks no more until the finish time moves 10 minutes
}
```

A tick with no `endsAt` and no `asked` is as it always was, so a document saved before finish times loads unchanged, and the schema number is the same. A tick whose `endsAt` isn't a number, or whose `asked` isn't an object, is damage (`js/model/damage.js`).

A `tickId` is a step's or job's id or, for a moment the plan works out, one built from the ids it depends on and never from its time, so that a tick survives the plan moving:

| Moment | `tickId` |
|---|---|
| Oven on, up or down | `heat:<ovenId>:<stepId>`, the step it's for |
| Grill on | `grill:<ovenId>:<stepId>`, the first grill step of the run |
| Oven off | `off:<ovenId>:<stepId>`, the last step out |
| Oven shelves to set or move | `setup:<ovenId>:<stepId>:<setupId>`, the step they're set for and the setup |
| Washing up | `wash:<kitId>:<stepId>`, the step that used it |
| A reminder | `check:<stepId>:<reminderId>:<n>`, `n` counting its repeats from 0 |

If Placido moves a step to another oven before it starts, that oven's moments are new ones. Entries whose moment has gone are kept and ignored.

An explicit `notStarted` matters: with no entry at all, a step whose time has passed is taken to have gone to plan. `assumed` marks one of those whose times were written down because a fix, or a change by hand, was about to move the plan they're worked out from; `doneAt` is then its planned end, even while it's `started`. It's still unconfirmed, and it counts as a tick only once someone confirms it.

`notStarted` holds for steps due at or before `saidAt`; one the plan has since moved later is due afresh. With no `saidAt`, it always holds. A change that puts something in the past before it came due writes one too.

`started` with no `saidAt` is taken to be done, on the day, once its time is up. With one, it's still going if it was due to end at or before then.

`due` is the time a row keeps, and what "finished early" is counted from (`docs/PLANNER.md`, section 6b). `until` stops a rest that has begun from being stretched when the meal moves: it ends at `until` or at the plan's end for it, whichever is sooner. On someone's own tick only a rest that started early has one. `settled` goes when someone gives the finish a time. None of the three changes the schema: a version of the app from before them loads a plan that has them, ignores them, and keeps them in the file.

The theme choice (`light`, `auto`, `dark`) is a per-browser setting, kept in localStorage on its own (the prototype uses the key `mep.theme`), not in the plan document. Cook mode is the `#cook` address, not saved state.

**The last copy's fingerprints** are a per-browser record too, in localStorage under `mise-en-placid.last-copy`, never in the plan document or the downloaded file:

```js
{
  at: "2026-12-18T16:40",          // the document's lastDownloaded when they were taken
  plans: { "p_x1": "9f3a…" },      // a fingerprint of each plan, by its id
  kitchen: "07c2…"                 // one of the kitchens and kit together
}
```

They are written at each download and compared with the document as it is now, to say what has changed since (`js/model/copy.js`). They count only for the copy they were taken at: where `at` isn't the document's `lastDownloaded`, or the record is missing or isn't this shape, nothing is said beyond the date. A plan's fingerprint leaves out `progress`, `rehearsalProgress`, `rehearsalTime`, `undo`, `undoAll` and `lastPlacement`; the kitchens' and kit's leaves out `onlyFor`. "Empty the lot" removes the record.

"auto" means the planner chooses. Any other id means Helen has pinned it.

`kitId: "previous"` is for an oven or grill step that stays in the dish it's already in ("Same dish as step 3"):

- The dish is the one the nearest earlier step in the same part, or the same food's finishing steps, cooks in, if that dish can go in an oven. Steps with no dish (by hand, resting, in the microwave) and a hob step in a saucepan are passed over.
- It's the planner's choice, not a pin: steps joined this way get one dish between them, which must suit them all. The step's own `needs` and `minSize` are kept and not used.
- With no such step before it, the planner treats it as "auto", and the app sets it back to "auto" the next time it draws a page.

## A part needed for another part

- A part with no `neededFor` is needed for serving, or for the food's finishing steps when it has them. Only a part has the field: finishing steps don't.
- `neededFor: { stepId }` says the part is needed when that step starts, and `{ stepId, reminderId }` when that reminder first comes (PLANNER.md, section 1). "Finish this many mins before it's needed" (`readyEarlyMins`) then counts back from that moment.
- It counts only when `stepId` is a step of another part of the same food (not a finishing step, and not another food's), `reminderId`, if there is one, is one of that step's reminders, and following `neededFor` from part to part never comes back to this part. One that doesn't count is planned as if it were absent, whatever it holds, and never stops a document loading. The app takes it away the next time it draws a page, as it settles a "same dish" step with no dish before it.
- A step and a reminder keep their ids when they move, when a plan is copied and when a file is loaded beside a plan with the same id, so the field needs nothing then.
- A change to it is a change to the plan since the last copy.

## Shelf setups and the maximum temperature

- An oven is in one setup at a time. A shelf id is unique within its oven, across setups, so `lastPlacement` (`oven|shelf|kit`) names the setup as well.
- A shelf with the same name in two setups of one oven is the same shelf in the same place (PLANNER.md, section 2a). Nothing is stored to say so: the name is the link. So a new shelf is given a name its oven doesn't have yet ("Shelf", "Shelf 2", "Shelf 3"); shelves already saved are never renamed.
- An oven with one setup shows no setup name and makes no shelf rows; its setup's `name` and `how` may be blank.
- `maxDialC` is the one temperature that isn't fan: it's the number on the oven's own dial. For a conventional oven the planner compares it with the step's fan temperature plus 20.

## What an oven can do

- `kind` says how an oven roasts: `fan`, `conventional`, or `none` for one that doesn't. `grills` and `microwaves` say what else it does, in any mix. An oven that does none of the three is allowed, and nothing is placed in it.
- `heatMins` is how long the oven takes to heat from cold, in minutes: its "turn on" row comes that long before its first food. `null`, which an emptied field gives, counts as 10. It's shown only for an oven that roasts, and kept when the oven stops roasting.
- `microwaveWatts` is kept when `microwaves` is unticked, so ticking it again brings the number back. It's shown only for an oven that microwaves.
- A grill step goes on the first shelf listed in a setup, so the order of `shelves` means something for an oven that grills: top down.
- A step that changes kind gets the fields its new kind needs and keeps the rest, unused. If it's pinned to an oven that can't do the new kind, it goes back to "auto". A step whose oven later stops grilling or microwaving stays pinned, and is a clash, until someone changes it.

## Migrations

| From | To | What changes |
|---|---|---|
| 1 | 2 | Each oven's `shelves` becomes `setups: [{ id: "s1", name: "", how: "", shelves }]`. Nothing else changes: shelf ids are kept, so every `lastPlacement` and tick still points where it did. `maxDialC` is absent, which means no limit. |
| 2 | 3 | Each oven gets `grills`, `microwaves` and `microwaveWatts`, and `kind` is narrowed to how it roasts. `fan` and `conventional`: unchanged, with `grills: false`, `microwaves: false`, `microwaveWatts: null`. `combi` becomes `kind: "fan"`, `microwaves: true`. `microwave` becomes `kind: "none"`, `microwaves: true`. Neither had a grill or a known power, so `grills: false`, `microwaveWatts: null`. Ids are kept; steps don't change. An oven that already has `grills` or `microwaves` is left as it is. |

| 3 | 4 | An oven or grill step left to Placido (`kitId: "auto"`) becomes `"previous"` when the nearest dish before it in its part, or its finishing steps, can suit it too: by kind and size where that dish is pinned, or where some piece of the plan's own kit suits both steps if that one is left to him as well. Nothing else changes. A plan made before this stays in one dish through a part where it can, as the planner now prefers, and plans the same except where a dish used to change mid-part. |

| 4 | 5 | Each oven gets `heatMins: 10`, how long it takes to heat from cold. One that already has `heatMins` is left as it is. Nothing else changes. The planner used to allow every oven 15 minutes, so a plan made before this has its ovens turned on 5 minutes later; no food, placement or clash moves. |

| 5 | 6 | Every hob step's zone is left to Placido, but for a bridge. A step on a bridged zone (one with `occupies`) is unchanged. Any other hob step gets `hobZoneId: "auto"`, and `lastPlacement: "<its old zone>||<its kitId, or empty>"` when its old zone is one of its plan's kitchen's; with no such zone it gets no `lastPlacement`. `kitId` is unchanged and no `minSize` is added. A step already on `"auto"` is left as it is. Nothing else changes. Placido keeps a step on the zone in `lastPlacement` where he can, so a plan with no hob clash comes out with every hob step on its old zone. |

| 6 | 7 | Nothing but the number. A part can now say what it's needed for (`neededFor`), and one that doesn't is needed for serving as it always was, so a plan made before this plans the same. |

A `combi` roasts as a fan oven does, so after the migration its temperatures read "180°C fan", as any fan oven's do.

`tests/fixtures/saved-by-schema-1.json` is the Christmas example as schema 1 saved it, `tests/fixtures/saved-by-schema-2.json` as schema 2 saved it, `tests/fixtures/saved-by-schema-3.json` as schema 3 saved it, `tests/fixtures/saved-by-schema-4.json` as schema 4 saved it, `tests/fixtures/saved-by-schema-5.json` as schema 5 saved it, `tests/fixtures/saved-by-schema-6.json` as schema 6 saved it, and `tests/fixtures/plans-on-schema-1.json` is what the planner made of its four plans then: placements, rows and issues. Every one must keep loading and matching, with every hob step on the zone it had. The plans were made when every oven took 15 minutes to heat, 10 to turn up and 5 to turn down, so the tests that match them give the planner those times (`oldSnapshot()` in `tests/helpers.js`); `tests/model/heating.test.js` shows that by today's times only the ovens' own rows move.

## Importing prototype exports (`v: 4`)

The prototype (`prototype-v0.10.html`) saves `{ v: 4, … }` under the localStorage key `hmd.proto.v1`, and exports the same object. Loading a `v:4` file converts it to schema 1, and the migrations take it on from there: its `combi` and `microwave` ovens go through migration 2 to 3 like any others. The prototype already upgrades its own v1–v3 saves to v4, so v4 is the only prototype shape to support.

| Prototype v4 | Schema 1 |
|---|---|
| `meals[]` | `plans[]` |
| `meal.title`, `date`, `kitchen` | `plan.name`, `date`, `kitchenId` |
| `meal.courses[].at` | `course.servedAt` |
| `meal.dishes[]` | `plan.items[]` |
| `dish.course`, `serveIn`, `recipe`, `notes` | `item.courseId`, `serveIn`, `recipeUrl`, `notes` |
| `dish.components[]` | `item.parts[]` |
| `component.hold`, `early`, `height`, `where`, `madeAhead` | `part.holdMins`, `readyEarlyMins`, `heightCm`, `whereToFind`, `madeAheadAs` |
| `dish.finish[]` (steps) with `dish.hold`, `dish.early` | `item.finish = { holdMins, readyEarlyMins, steps }`, or `null` when empty |
| step `kind`: `hands` / `oven` / `hob` / `passive` | `handsOn` / `oven` / `hob` / `rest` |
| step `oven`, `kit`, `temp`, `need`, `size`, `crisp`, `pick` | `ovenId`, `kitId`, `tempC`, `needs`, `minSize`, `wantsCrisping`, `lastPlacement` |
| step `need`: `tin` / `tin-or-tray` / `tray` / `dish` / `casserole` / `plates` / `any` | `roastingTin` / `tinOrTray` / `bakingTray` / `ovenproofDish` / `casserole` / `plates` / `any` |
| hob step `hob`, `kit` (`''` = none) | `hobZoneId`, `kitId` (`null`) |
| step `checks[]` with `label`, `after`, `every` (`''` = once) | `reminders[]` with `label`, `afterMins`, `everyMins` (`null`) |
| step `who`, check `who` | drop |
| `meal.tasks[]` with `by` (`''` = any time) | `plan.jobs[]` with `doneBy` (`null`) |
| `kitchens` (an object keyed by id) | `kitchens` (an array) |
| oven `w`, `d`, `shelves[].headroom`, `crisp` | `widthCm`, `depthCm`, `headroomCm`, `crisps` |
| `kitchen.hobs[]` | `hobZones[]` |
| `kit[]` `kind`: `tin` / `tray` / `dish` / `casserole` / `plates` / `pan`; `w`, `d`, `h` | `roastingTin` / `bakingTray` / `ovenproofDish` / `casserole` / `plates` / `pan`; `widthCm`, `depthCm`, `heightCm` |
| `mealId` | `currentPlanId` |
| `dayOrder` (`kit` = by oven), `dayZoom`, `open`, `setupK` | `ui.planOrder` (`oven`), `ui.planWindow`, `ui.openItems`, `ui.kitchenShown` |
| `meal.sim` (older exports: a top-level `sim` for every plan) | `plan.rehearsalTime` |
| `meal.cooks` | `plan.cooks` (default 1) |
| step `from` | `earliestFrom` |
| `meal.progress`, `meal.rehearsal`: `{ id: { st, start, done } }`, `st` = `todo` / `started` / `done` | `plan.progress`, `plan.rehearsalProgress`: `{ id: { state, startedAt, doneAt } }`, `notStarted` / `started` / `done` |
| `jobs` (old claim state), `copy` (wording overrides), `packed` | drop |

Empty strings for numbers (`hold: ''`) become `0`, except `heightCm` and `everyMins`, where blank means "none".

Keep one real prototype export as a test fixture: the examples, from its "Save and load → Load the Christmas example", then copy the text. It holds four plans: *a calm day* (early windows, a squeezed window), *mid-rehearsal* (ticks, a started turkey, a late job), *it's all gone wrong* (late, with a fix) and *Christmas Day away* (two cooks, not today).
