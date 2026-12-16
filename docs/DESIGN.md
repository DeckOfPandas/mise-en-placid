# Mise en Placid — design

The look was agreed with Helen on 14 December 2026, in the prototype (`prototype-v0.10.html`). This file records it. The prototype's CSS is the reference for anything not written here. Helen will get a design review after she has used the built app, so keep everything going through the tokens: restyling must never mean restructuring.

## Where it comes from

The palette and type are borrowed from Helen's site **Is It Rhubarb Yet** (`DeckOfPandas/is-it-rhubarb-yet`, `assets/site.css`): custard background, Rhubarb pink, warm ink, Anton and Atkinson Hyperlegible Next. The bar colours are Helen Triages Food's food colours, brightened. The footer is copied from Is It Rhubarb Yet.

## Hard rules

- **Colour-blind safe.** Three of Helen's family are severely red-green colour blind. Status colours are **pink** (clash), **yellow** (worth a look) and **blue** (fine), and every status also carries a symbol (**!**, **?**, **✓**) and words. No red, no green, and colour is never the only signal.
- **Bars are told apart by shape** (solid, striped, outlined, hatched, dashed, thin), never by colour alone. See SPEC.md, "Plan".
- **One tokens file.** Every colour, font and size lives in `css/tokens.css`. Nothing else writes a colour down.
- **Light and dark** come from the same tokens, using `light-dark()`. A footer switch chooses Light, Auto (follow the device) or Dark, remembered per browser.
- **Touch:** targets at least 44 px; inputs at least 16 px (stops iOS zooming); focus always visible; motion off under `prefers-reduced-motion`.
- **Text only, no images**, apart from small line icons (Placido, the footer's sun, screen, moon and GitHub marks, and the hearts).

## Tokens

These are the prototype's values. Copy them into `css/tokens.css` and rename freely (for example `--fd` to `--font-display`).

```css
:root {
  color-scheme:light dark;
  --bg:light-dark(#fbf3d9,#16110e);
  --panel:light-dark(#fdf8ea,#221d1a);
  --paper:light-dark(#f1e9d0,#1d1815);
  --ink:light-dark(#1c1714,#f3ede4);
  --soft:light-dark(#5e544b,#b9ae9f);
  --line:light-dark(#d3cbb5,#332e2a);
  --pink:#ff2d78;
  --pinkk:light-dark(#c4009a,#ff5fae);
  --bad:light-dark(#c4009a,#ff5fae);
  --badbg:light-dark(#fde0ef,#4a1032);
  --warn:light-dark(#f2c200,#ffd84d);
  --warnline:light-dark(#8a6d00,#ffd84d);
  --warnbg:light-dark(#fff2b3,#3d3400);
  --ok:light-dark(#1f5fbf,#5ab8f0);
  --okbg:light-dark(#dde8fb,#10324d);
  --bar:light-dark(#e7dcf0,#3a2a40);
  --barink:light-dark(#2e1a2c,#f3ede4);
  --wait:light-dark(#e8dfc6,#2a2421);
  --tempbg:light-dark(#ffcfe0,#5a1a38);
  --oven:light-dark(#6d49d2,#a98bff);
  --hob:light-dark(#c86000,#ff9a4d);
  --hands:light-dark(#00989d,#4fd1d6);
  --handsbg:light-dark(#d4f1ef,#0f3a3b);
  --rest:light-dark(#a48300,#d9b54a);
  --restbg:light-dark(#f4e6b8,#3a3115);
  --heat:light-dark(#ff2d78,#ff5f9a);
  --wash:light-dark(#4862dc,#8a9cff);
  --washbg:light-dark(#e3e8fb,#1c2554);
  --task:light-dark(#b37600,#e0b24d);
  --onoven:light-dark(#fbf3d9,#16110e);
  --fd:Anton,Impact,"Arial Narrow",sans-serif;
  --ft:"Atkinson Hyperlegible Next","Atkinson Hyperlegible",system-ui,sans-serif;
  --fm:"IBM Plex Mono",ui-monospace,monospace;
}
```

- `--bg` custard, `--ink` warm ink, `--soft` muted text, `--line` rules and borders, `--panel` and `--paper` the two surfaces around it.
- `--pink` is Rhubarb (`#ff2d78`). `--pinkk` is the darker pink for **text** on custard (Helen's "wicked woo-woo" from Helen Triages Cocktails, `#ff00c8`, darkened for contrast).
- `--bad`, `--warn`, `--ok` and their `bg`/`line` partners are the three statuses.
- `--oven`, `--hob`, `--hands`, `--rest`, `--heat`, `--wash`, `--task` are the bar colours.
- `--fd` display, `--ft` text, `--fm` mono.

## Type

Load Anton, Atkinson Hyperlegible Next (300, 400, 700, italic 400) and IBM Plex Mono (500).

| Use | Font |
|---|---|
| Page titles (`h2`), item names on the Food page | Anton |
| Everything else: body, labels, buttons, part names | Atkinson Hyperlegible Next |
| **Every time of day** (13:20), the axis, the tagline, the cook-mode clock | IBM Plex Mono 500, tabular figures |

Times are always mono. That consistency is why the tagline and clock are mono too: they belong to the clock.

## The wordmark

Text and Placido only. The name is **Mise en Placid**; Placido is a character beside it, never a letter in it.

- **Placido** on the left, 64 px, stroke 1.3, `--ok` blue, vertically centred on the whole block.
- To his right, stacked:
  - **MISE EN** in Anton, uppercase, 36 px, tight (`letter-spacing: -0.01em`), ink
  - **placid** under it in Atkinson Hyperlegible Next **Light (300)**, lowercase, 28 px, wide (`letter-spacing: 0.18em`), `--ok` blue. Blue is also the "all fine ✓" colour, so placid means everything's OK.
  - the tagline, *When do the potatoes go in?*, in IBM Plex Mono 500, 14 px, `--pinkk`
- The header is about 115 px tall with this. That's fine: it scrolls away under the plan's sticky strip, and cook mode hides it.
- No square, dot or other mark before the name. Placido alone is not the logo: anyone without context needs the words.

## Placido

The oven planner is a character called **Placido**. Wherever the interface names him, his face comes first: "Placido's verdict:", "Placido uses this equipment list…". Dropdown options can't hold pictures, so "Placido decides" in pickers is text only.

This is a placeholder drawn in the prototype. Helen may supply her own: a single-colour SVG, square viewBox, `currentColor`, readable at 16 px.

```html
<svg class="bot" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="2.6" r="1.2" fill="currentColor" stroke="none"/><path d="M12 3.8V6"/><rect x="4" y="6" width="16" height="13" rx="4.5"/><path d="M8 12.2q1.5-1.6 3 0M13 12.2q1.5-1.6 3 0"/><path d="M9.6 15.2q2.4 1.6 4.8 0"/><path d="M2 11v4M22 11v4"/></svg>
```

`.bot` is 1.15em square, `vertical-align: -0.2em`, colour `--ok`.

## Header and footer

- **Header:** the wordmark on the left; on the right the nav (**Plan** larger, a short divider, then **Food**, **Kitchen**, **Save and load**). Nav links are bold, muted, with a 4 px Rhubarb underline on the current page. No meal picker in the header.
- **Rehearsal bar** under the header on Plan: see SPEC.md.
- **Footer**, copied from Is It Rhubarb Yet (`_layouts/default.html` and the "Footer" section of `assets/site.css`), minus everything about data: every word small caps, muted, centred; links underlined in Rhubarb.
  - the **Light / Auto / Dark** switch (a radio group in a pill; sun, screen and moon icons)
  - the GitHub mark, linking to the repository
  - "Code: MIT · © 2026"
  - the Rhubarb hearts signature
- **Cook mode** hides the header, rehearsal bar and footer entirely (SPEC.md).

## Plan page

- Sticky top strip on `--bg`: the two **Next** lines (time in mono 24 px, instruction 22 px bold, detail 16 px muted), then the meal name, Start cooking, any-time jobs, the clash link and the two segmented toggles (2 px ink border; pressed segment ink with custard text).
- **Meal name:** an inline input, bold 22 px, dashed underline and a ✎, solid on hover, a 3 px Rhubarb underline while editing. It must look editable.
- Rows: label column (time in mono) on the left, bars on the right, hairline rules. Finished rows dimmed; rows under way get a blue left edge.
- Bars (22 px tall, 6 px radius, no text on them):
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
- **Tick circle** at the left of each step and timed-job row: 32 px, 2.5 px border, with a larger invisible tap area.
  - not started: empty, ink ring
  - started: left half `--ok` blue, blue ring
  - done: ink fill, custard ✓
  - assumed (not ticked), on the day or in a rehearsal: a dotted ring
  - on the day, an assumed row is also yellow, with the "? not ticked" pill and, under it, a ghost button: **Not started**, **Not done** (for something with no length) or **Still going** (ticked as started, never as finished). The last keeps its blue "Started 12:55 · done at 13:05" line.
- **Undo bar:** a pill over the foot of the page, 2 px ink border. It goes after 8 seconds for a tick; for "Everything up to now went to plan" and for a fix it stays (SPEC.md says until when). With more than one to undo, it shows the last.
- **Kit that only some plans use** (Kitchen): "Used by: …" on a line of its own under the fields, small and muted, like a kitchen's. A label, not a control.
  - status line under the title in bold 14 px: "Started 13:14 · out at 14:04" (blue on started rows), "Done 12:40", "Should have started 13:10"
- **Late rows:** `--warnbg` label background with a 5 px `--warnline` left edge, and a "?" before the title.
- **Early window:** a 2 px `--soft` line from the window's start to the bar, through its centre, with a 2×14 px upright cap at the start. Under the row's time, "from 12:00" in mono 12 px `--soft`.
- **Next strip additions:** late lines lead, with a yellow "? late" pill in the time column; **Could do now** is one line at the bottom: a small bold muted label, then items in 17 px with "by 12:50" in mono `--soft`.
- **Fix box:** full width at the top of the sticky strip. Broken: `--badbg`, 2 px `--bad` border, 14 px radius, a bold "!" and one sentence, then the button in Rhubarb fill with ink text, 18 px. Proposal: the same box in `--okbg` and `--ok`, Placido's face, the first sentence bold, then **Do it** (ink fill) and **Not now**.
- **Key:** floating pill button, bottom right, opening a panel that draws every bar and marker, including the early-window line, the three tick states and the late pill.

## Cook mode

- Nothing but the plan: top strip, toggles, axis, rows, the Key.
- **Clock** at the top right: IBM Plex Mono 500, **60 px**, tabular figures, ink, with the **colon in Rhubarb, blinking** once a second (`steps(1)`, 2 s cycle). No blink under reduced motion.
- **(rehearsal)** under it in mono 14 px `--pinkk`, only when not on real time.
- **Done ×**: a quiet pill (2 px `--line` border, muted text), fixed bottom left. Esc also leaves.

## Food page (the editor)

This page was the hardest. The pattern that works:

- **Items** are cards (2 px `--line` border, 16 px radius, `--panel`). The open item gets a 3 px ink border.
- **Item names are loud:** Anton 34 px folded, 40 px open. The open item's header stays pinned at the top while you scroll its parts.
- **Parts are cards inside the item:**
  - 2 px `--line` border, **8 px `--oven` left edge**, 14 px radius, `--bg` background (a step darker than the item), 22 px apart
  - header: a **numbered circle** (34 px, `--oven` fill, custard mono numeral) then "For the chestnuts" in Atkinson 700 21 px, times on the right in mono. Pinned under the item's header while you scroll that part.
  - a single-part item shows a plain "Steps" tag instead of a number and name
  - the finishing card uses Rhubarb for its edge and number
- **Steps are one-line rows** inside a part: number, a mini swatch of the step's bar, what (bold), mins (mono), where, and any reminders. A **›** at the end; the whole row opens the step. One step open at a time, in a bordered box, with a **Done** button.
- **Few buttons.** Inside a part, "+ Add a step to the chestnuts" is an underlined text link (ink, Damson underline) and "Remove this part" a muted link. "Remove … from the menu" is a muted link. Only item-level "+ Add another part" and "+ Add a finishing step" are buttons.
- **Fields** are quiet: a small muted label above an underlined input with no box.
- **Hold sentence:** "Ready [30] mins earlier than it's needed, and holds for [60] mins." with the numbers as inline inputs.
- **Status** uses pills: pink "!" clash, yellow "?" worth a look, blue "✓" fine.

## Removing things

A modal box names what's going and offers **Remove** (ink fill) and **Keep it** (focused first). On the iPad it rises from the bottom.
