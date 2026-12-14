// Does this kit fit on this shelf? Guillotine packing: one piece in a corner, split what's left
// into two rectangles, share the rest between them, recurse. Exact enough for two or three pieces.

export const GAP = 2; // cm between pieces for airflow; the inside measurements already allow for the walls

const memo = new Map();

export function fits(pieces, W, D, cache = memo) {
  if (!pieces.length) return true;
  if (W <= 0 || D <= 0) return false;
  const key = pieces.map((p) => p.widthCm + 'x' + p.depthCm).sort().join(',') + '|' + W + '|' + D;
  if (cache?.has(key)) return cache.get(key);
  let ok = false;
  out: for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i], rest = pieces.filter((_, j) => j !== i);
    for (const [w, d] of [[+p.widthCm, +p.depthCm], [+p.depthCm, +p.widthCm]]) {
      if (w > W || d > D) continue;
      for (let mask = 0; mask < (1 << rest.length); mask++) {
        const A = rest.filter((_, j) => (mask >> j) & 1), B = rest.filter((_, j) => !((mask >> j) & 1));
        const right = W - w - GAP, front = D - d - GAP;
        if ((fits(A, right, D, cache) && fits(B, w, front, cache)) || (fits(A, right, d, cache) && fits(B, W, front, cache))) { ok = true; break out; }
      }
    }
  }
  cache?.set(key, ok);
  return ok;
}

export const fitsUncached = (pieces, W, D) => fits(pieces, W, D, null);
