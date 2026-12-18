# Prompt for Claude Code: build Mise en Placid

**Superseded, and kept as history.** This is the prompt the first build started from on 14 December 2026. What's decided now is in `design-decisions.md` and `DESIGN.md`.

Paste everything below the line into Claude Code, in a new repository `DeckOfPandas/mise-en-placid`, with these files in `docs/`:

- `SPEC.md`
- `DATA_MODEL.md`
- `PLANNER.md`
- `TESTS.md`
- `DESIGN.md`
- `prototype-v0.10.html`

---

We're building **Mise en Placid** (*When do the potatoes go in?*), a planner for cooking a big hosted meal. I'm Helen. I designed it, look and all, over many rounds of a clickable prototype, and I'm cooking two Christmas lunches with it, the first on **25 December 2026**. Today is 14 December.

## Read first, in this order

1. `docs/SPEC.md`: what we're building and what we've deliberately decided not to build.
2. `docs/PLANNER.md`: the scheduling and oven-placement rules.
3. `docs/DATA_MODEL.md`: the saved document, and how to import the prototype's exports.
4. `docs/TESTS.md`: the tests to write first.
5. `docs/DESIGN.md`: the look: tokens, type, the wordmark, Placido, cook mode and the Food page's card pattern.
6. `docs/prototype-v0.10.html`: a working single-file prototype. It's the **reference implementation** for the planner's behaviour, the pages' layout and the look, and its default text is my final wording. It is **not** a code template: it's one big file of template strings and wasn't written for maintenance.

**Precedence:** the spec wins over the prototype. If you find the docs and the prototype disagree, or neither answers something, **ask me in the conversation**. Don't guess, and don't keep a questions file. I'd rather answer three questions than unpick one confident mistake. Equally, the docs are summaries: check a claim against the prototype's code before building on it.

## How I work

- **Tests first.** For me, tests are experiments: write down how it should work, then make it do that. Make them few, precise, and with failure messages that explain themselves.
- **No framework, no bundler, no build step, no npm packages.** It's a static site of plain HTML, CSS and JavaScript modules loaded directly by the browser. Use Node's built-in test runner (`node --test`), with nothing to install. Check Node is in the devcontainer; if it isn't, ask me before adding anything.
- **Keep comments short.** One line on *why*, where it isn't obvious. I keep having to prune long explanatory comments.
- **Git:**
  - short-lived branches named `<type>/<what>` (types: feat, fix, refactor, chore, docs, styling)
  - commits written `(type) description`
  - merge to `main` via PR
- **Show me** working pages early. I check things in the browser straight away, on my iPad in landscape.

## Architecture

```
index.html                  the shell: header, three pages, footer, the detail sheet, the confirm box
css/tokens.css              every colour, font and spacing value; nothing else writes a colour
css/app.css
js/app.js                   routing (#plan default, #food, #kitchen, #cook), event delegation, rendering, theme
js/strings.js               every piece of interface text, keyed
js/model/schedule.js        working backwards from serving times → blocks
js/model/geometry.js        does this kit fit on this shelf?
js/model/planner.js         oven + shelf + kit search, costs, the single suggestion
js/model/hands.js           early windows and fitting hands-on steps to the cooks you can count on
js/model/progress.js        ticks, late, projected times, broken
js/model/fix.js             Placido's single proposal
js/model/events.js          heat, off, wash, reminder moments; clashes and worth-a-looks
js/model/store.js           load, save, migrate, import prototype v4, export
js/views/plan.js            the day timeline, Next strip, kit used; cook mode draws from its rows, bars and ticks
js/views/cook.js            cook mode: the now column and the day beside it
js/views/food.js            the editor
js/views/kitchen.js         kitchens and kit
js/views/sheet.js           the detail sheet and the confirm box
tests/                      node --test, plus fixtures (the prototype's Christmas example)
manifest.webmanifest, sw.js
```

- **Model modules never touch the page.** Views take what the model computes and draw it.
- Re-render a page from state after each change, as the prototype does. When re-rendering, keep focus and scroll position. Escape every user string.
- **Saved data:** versioned (`schema: 1`), with a migration per version and tests for each. Autosave to localStorage. Download and upload `.json` files; downloads work on GitHub Pages, unlike in the prototype's sandbox.
- **On the day:**
  - The page works offline once loaded: a service worker caches the app shell, with a versioned cache.
  - It can be added to the iPad home screen.
  - Cook mode (`#cook`) keeps the screen awake (Wake Lock API, which Safari supports).
- **Hosting:** GitHub Pages, deploying from `main`. No Actions needed yet.
- Planner performance: the search is bounded (25,000 nodes). If it ever feels slow on the iPad, tell me before moving it into a Web Worker.

## Order of work

Christmas is the deadline, so each step should leave something usable.

1. **Model and tests:** `schedule`, `geometry`, `planner`, `events`, `store`, including importing the prototype's Christmas example. No pages yet. Show me the test run.
2. **Plan page and cook mode, read-only,** from an imported plan, with the header, footer and theme switch. With this, I can keep editing in the prototype, export, and cook from the real app if we run short of time. Get it onto GitHub Pages and my iPad here.
2b. **On the day:** ticks, late, real starts moving the plan, early windows, cooks you can count on, Could do now, and Placido's fix box (SPEC.md, "On the day"; PLANNER.md, 6a–6c). Ticks and late matter most: without them the plan misleads as soon as anything slips.
3. **Food editor,** with numbered part cards, sticky item and part headers, named add links, and confirmation before any removal.
4. **Kitchen page:** kitchens and the shared kit.
5. **Offline, home screen, wake lock.** Polish download and upload. Fresh-browser skeleton.

The look is designed: follow `DESIGN.md` from the first page, with everything going through `tokens.css`. I'll get a design review once I've used it, so keep restyling cheap. The colour-blind rules aren't optional: pink, yellow and blue, always with a symbol, and no red or green. All the wording is final; take it from the prototype.

## Before you write code

Read the docs and skim the prototype's script. Then tell me:

- your plan for step 1
- anything in the docs that looks inconsistent with the prototype
- your questions

Then start.
