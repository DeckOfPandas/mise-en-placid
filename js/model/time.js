// Times of day are minutes since midnight; "HH:MM" only at the edges.

// Some browsers' time fields give seconds too ("14:30:05"): they're ignored.
export const toMin = (t) => {
  if (!t || !/^\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export const hm = (m) => {
  if (m == null) return '--:--';
  m = Math.round(m);
  const d = ((m % 1440) + 1440) % 1440;
  return String(Math.floor(d / 60)).padStart(2, '0') + ':' + String(d % 60).padStart(2, '0');
};

export const dropSeconds = (t) => (typeof t === 'string' && /^\d{1,2}:\d{2}:/.test(t) && toMin(t) != null ? hm(toMin(t)) : t);

export const overlap = (a, b) => {
  const s = Math.max(a.start, b.start), e = Math.min(a.end, b.end);
  return s < e ? [s, e] : null;
};

export const uid = (prefix) => prefix + Math.random().toString(36).slice(2, 7);

export const num = (v) => +v || 0;
