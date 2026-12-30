# Claude Code Rules for Mise en Placid

@.claude/kit/RULES.md

## This project
The rules above come from the kit and change only through `/kit-sync`. This
project's own rules go here. A rule that deliberately differs from the kit's
says so: "this project overrides the kit's <rule>: …".

- Mise en Placid (*When do the potatoes go in?*): a planner for cooking a big
  hosted meal. Start from `docs/design-decisions.md`, `docs/DESIGN.md` and
  `docs/SPEC.md`. `docs/CLAUDE_CODE_PROMPT.md` (the original build prompt) and
  `docs/review-answers.md` are history: neither says what to build now.
- **Order of authority.** This project overrides the kit's "do not trust a
  document over the code": `docs/design-decisions.md` comes first, then the
  code, then the other docs. Where the code differs from the decisions, say
  so and leave the code until a step asks for the change. Where another doc
  differs from the code, the code wins and the doc gets fixed.
- `docs/design-decisions.md` is Helen's export of the design decisions page.
  Never edit it: it changes only by being replaced, whole, with a newer
  export.
- Kit tests: `python3 -m pytest tests/kit`. A bare `python3 -m pytest` runs the
  browser tests as well.
- App tests: `node --test 'tests/**/*.test.js'` (Node's built-in runner; no
  npm packages). `tests/model/parity.test.js` runs the prototype in
  `docs/prototype-v0.10.html` as the reference for the planner.
- Browser tests: `python3 -m pytest tests/browser -n 8` (WebKit and Chromium
  through Playwright): typing, two tabs, saving and the service worker. CI
  doesn't run them, so run them before a PR that touches `js/app.js` or
  `sw.js`. While working, run the file for what you changed, in one engine:
  `python3 -m pytest tests/browser/test_cook.py --engine webkit`. After a
  failure, `--lf` runs only what failed: never pass `-p no:cacheprovider`.
- **The browser tests have a budget of 10 minutes**, and a run over it says so
  in its last lines. Tell me when it does, with the slowest tests
  (`--durations=20`) and what would bring it back under; don't wait to be
  asked. A test that opens the app goes through `App` in
  `tests/browser/conftest.py`, and shares no port, file or folder with
  another test.
- **To show that a test can fail,** `python3 tools/app/mutate.py <file> <old>
  <new> <command...>` breaks one piece of text in a file, runs the command and
  puts the file back: CAUGHT if the command failed, SURVIVED if it passed. Use
  it rather than breaking a file by hand, and one at a time.
- A Python package the tests or tools need goes in
  `.devcontainer/requirements.txt`, pinned. Add it and tell me to rebuild.
- `.github/workflows/pages.yml` runs the app tests on every PR and push.
  **Publishing to GitHub Pages is by hand:** Helen runs that workflow, "Test
  and publish", on `main` (Actions → Test and publish → Run workflow). A merge
  publishes nothing. It publishes only the paths it lists (`index.html`,
  `css/`, `js/`, `fonts/` and the like). A new top-level file the app needs
  goes on that list.
  The app lives under `/mise-en-placid/`, so every URL in it is relative.
