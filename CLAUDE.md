# Claude Code Rules for Mise en Placid

@.claude/kit/RULES.md

## This project
The rules above come from the kit and change only through `/kit-sync`. This
project's own rules go here. A rule that deliberately differs from the kit's
says so: "this project overrides the kit's <rule>: …".

- Mise en Placid (*When do the potatoes go in?*): a planner for cooking a big
  hosted meal. Start from `docs/SPEC.md`; `docs/CLAUDE_CODE_PROMPT.md` gives
  the reading order and the order of work.
- Kit tests: `python3 -m pytest`.
- App tests: `node --test 'tests/**/*.test.js'` (Node's built-in runner; no
  npm packages). `tests/model/parity.test.js` runs the prototype in
  `docs/prototype-v0.10.html` as the reference for the planner.
- Browser tests: `python3 -m pytest tests/browser` (WebKit and Chromium through
  Playwright): typing, two tabs, saving and the service worker. CI doesn't run
  them, so run them before a PR that touches `js/app.js` or `sw.js`.
- `.github/workflows/pages.yml` runs the app tests on every PR and push.
  Publishing to GitHub Pages is by hand only (Helen runs it, from `main`,
  once there's an MVP), and publishes only the paths it lists (`index.html`,
  `css/`, `js/`, `fonts/` and the like). A new top-level file the app needs goes on
  that list.
  The app lives under `/mise-en-placid/`, so every URL in it is relative.
