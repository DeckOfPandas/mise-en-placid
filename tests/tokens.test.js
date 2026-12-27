import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(p, 'utf8');
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
// The day's marks, drawn on the timeline and in its Key: their shapes are drawn in pixels of their own.
const MARK = /\.k-|\.mk-|\.dbar|\.dwin|\.vl\b/;

// [where, selector, property, value] for every declaration in some CSS.
function declared(where, css) {
  const out = [];
  for (const [, sel, body] of bare(css).matchAll(/([^{}]*)\{([^{}]*)\}/g))
    for (const d of body.split(';')) {
      const at = d.indexOf(':');
      if (at > 0) out.push([where, sel.trim(), d.slice(0, at).trim(), d.slice(at + 1).trim()]);
    }
  return out;
}
const inline = (where, text) => [...text.matchAll(/style="([^"]*)"/g)].flatMap(([, s]) => declared(where, `[inline]{${s.replace(/[{}]/g, '')}}`));
const styleTags = (where, html) => [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].flatMap(([, s]) => declared(where, s));

const scripts = ['js/app.js', ...readdirSync('js/views').map((f) => `js/views/${f}`)];
const all = () => [
  ...declared('css/app.css', read('css/app.css')),
  ...['index.html', 'kitchen-sink.html'].flatMap((f) => [...styleTags(f, read(f)), ...inline(f, read(f))]),
  ...scripts.flatMap((f) => inline(f, read(f))),
];

const LENGTH = /(?<![\w.-])(?:\d*\.)?\d+(?:px|rem|em|pt|%|vw|vh)/;
const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color|light-dark|color-mix)\(|(?<![\w-])(?:white|black|red|green|blue|yellow|pink|orange|purple|brown|gold|teal|navy|beige|ivory|gr[ae]y|silver|canvas|buttonface)(?![\w-])/i;
const SPACE = /^(?:(?:row-|column-)?gap|(?:margin|padding)(?:-\w+)*)$/;

const literal = {
  'font size': ([, , p, v]) => (p === 'font-size' || p === 'font') && LENGTH.test(v),
  colour: ([, , , v]) => COLOUR.test(v),
  radius: ([, sel, p, v]) => /^border(-\w+)*-radius$/.test(p) && LENGTH.test(v) && !MARK.test(sel),
  space: ([, sel, p, v]) => SPACE.test(p) && /(?<![\w.-])(?:\d*\.)?\d+px/.test(v) && !MARK.test(sel),
};

for (const [what, found] of Object.entries(literal)) {
  test(`no ${what} is written out anywhere but css/tokens.css`, () => {
    const ds = all();
    assert.ok(ds.length > 700, `expected to read the stylesheet's declarations, got ${ds.length}`);
    assert.deepEqual(ds.filter(found).map((d) => d.join(' | ')), []);
  });
}

test('the checks above catch what they are for', () => {
  const caught = (css) => Object.keys(literal).filter((k) => declared('x', css).some(literal[k]));
  assert.deepEqual(caught('.a { font-size: 15px }'), ['font size']);
  assert.deepEqual(caught('.a { font: 700 1.2rem/1.3 var(--font-text) }'), ['font size']);
  assert.deepEqual(caught('.a { border-top: 2px solid #abc }'), ['colour']);
  assert.deepEqual(caught('.a { background: white }'), ['colour']);
  assert.deepEqual(caught('.a { border-radius: 12px }'), ['radius']);
  assert.deepEqual(caught('.a { border-top-left-radius: 50% }'), ['radius']);
  assert.deepEqual(caught('.a { padding: var(--space-1) 6px }'), ['space']);
  assert.deepEqual(caught('.a { font: 700 var(--type-body) var(--font-text); color: var(--pink); white-space: nowrap; margin: 0 }'), []);
});

test('no colour is set from a script, or by a presentation attribute', () => {
  for (const f of ['index.html', ...scripts]) {
    const text = read(f).replace(/<meta name="theme-color"[^>]*>/g, '');
    assert.doesNotMatch(text, /(?:fill|stroke|color)="#|#[0-9a-f]{6}\b|\brgba?\(/i, f);
  }
});

test('every token used exists, and every token named is used', () => {
  const tokens = bare(read('css/tokens.css')), css = bare(read('css/app.css'));
  const named = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const local = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const used = new Set([...(tokens + css).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  // --tick, the width of half an hour, comes from app.js.
  assert.deepEqual([...used].filter((n) => !named.has(n) && !local.has(n)), ['--tick']);
  assert.deepEqual([...named].filter((n) => !used.has(n)), []);
});

test('--line is for dividers: no control or field that works has it as its edge', () => {
  const edged = declared('css/app.css', read('css/app.css')).filter(([, , p, v]) => /^(border|outline)/.test(p) && v.includes('--line)'));
  assert.ok(edged.length > 5);
  assert.deepEqual(edged.map(([, sel]) => sel).filter((sel) => !sel.includes(':disabled') && /\.btn|\.quiet|\.toggle|row-btn|input|select|textarea|:where/.test(sel)), []);
});

// A container query can't read a token, so the width where a microwave bar changes to half-size pulses is written
// out in css/app.css. It has to stay what the tokens make it.
test('a microwave bar takes half-size pulses under the width of three full-size ones, and the small ones are half the size', () => {
  const tokens = read('css/tokens.css'), px = (name) => +tokens.match(new RegExp(`--${name}: (\\d+)px;`))[1];
  const [pulse, gap, small, smallGap] = ['pulse', 'pulse-gap', 'pulse-small', 'pulse-gap-small'].map(px);
  assert.deepEqual([small, smallGap], [pulse / 2, gap / 2]);
  const at = [...read('css/app.css').matchAll(/@container \(width < (\d+)px\) \{\s*\.k-microwave/g)].map((m) => +m[1]);
  assert.deepEqual(at, [3 * pulse + 2 * gap]);
  // Each tile is four pulses, a whole wave.
  const tile = (name) => +tokens.match(new RegExp(`--${name}: url\\("[^"]*?width='(\\d+)'`))[1];
  assert.deepEqual(['pulses', 'lane-pulses', 'pulses-small', 'lane-pulses-small'].map(tile), [4 * (pulse + gap), 4 * (pulse + gap), 4 * (small + smallGap), 4 * (small + smallGap)]);
});
