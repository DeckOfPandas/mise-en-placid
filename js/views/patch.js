// Draws new HTML into an element by changing only what differs, so the rest of the page stays as it is:
// the field someone is in keeps its text, an open picker stays open, and a button survives being pressed.

// What tells one control from another. An element with none of these goes by the first one inside it.
const IDENTITY = ['id', 'data-plan-field', 'data-plan-pick', 'data-edit', 'data-kedit', 'data-kind', 'data-id', 'data-step',
  'data-oven', 'data-owner', 'data-field', 'data-k', 'data-act', 'data-v'];
const IDENTIFIED = IDENTITY.map((a) => `[${a}]`).join();

const signature = (node) => {
  if (node.nodeType !== 1) return String(node.nodeType);
  const who = node.matches(IDENTIFIED) ? node : node.querySelector(IDENTIFIED);
  return node.nodeName + (who ? ' ' + who.nodeName + IDENTITY.map((a) => who.getAttribute(a) ?? '').join('|') : '');
};

// The longest run of pairs [i, j] with a[i] === b[j], in order in both lists.
export function pairs(a, b) {
  const best = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  }
  const out = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) out.push([i++, j++]);
    else if (best[i + 1][j] >= best[i][j + 1]) i++; else j++;
  }
  return out;
}

const isField = (el) => el.matches('select, textarea, input:not([type=checkbox], [type=radio], [type=range])');

function patchNode(old, next, settled) {
  if (old.nodeType !== 1) { if (old.data !== next.data) old.data = next.data; return; }
  // The field someone is in is theirs, unless its own change is being drawn and was stored as something else.
  if (old === old.ownerDocument.activeElement && isField(old) && !(old === settled && old.value !== next.value)) return;
  // A textarea's text is its children, and patching those moves them out of `next`: read it first.
  const text = old.nodeName === 'TEXTAREA' ? next.value : null;
  for (const { name } of [...old.attributes]) if (!next.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of next.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  patchChildren(old, next, settled);
  if (old.nodeName === 'SELECT') { if (old.selectedIndex !== next.selectedIndex) old.selectedIndex = next.selectedIndex; }
  else if (old.nodeName === 'INPUT') {
    if (old.checked !== next.checked) old.checked = next.checked;
    if (old.value !== next.value) old.value = next.value;
  } else if (text != null && old.value !== text) old.value = text;
}

function patchChildren(old, next, settled) {
  const was = [...old.childNodes], now = [...next.childNodes];
  const kept = new Map(pairs(was.map(signature), now.map(signature)).map(([i, j]) => [j, was[i]]));
  const keeping = new Set(kept.values());
  for (const n of was) if (!keeping.has(n)) n.remove();
  let at = old.firstChild;
  now.forEach((n, j) => {
    const o = kept.get(j);
    if (!o) { old.insertBefore(n, at); return; }
    at = o.nextSibling;
    patchNode(o, n, settled);
  });
}

// settled: the field whose change is being drawn, if that is why.
export function patch(el, html, settled = null) {
  const next = document.createElement('template');
  next.innerHTML = html;
  patchChildren(el, next.content, settled);
}
