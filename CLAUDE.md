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
