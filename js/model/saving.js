// The saved document in this browser, shared by every open tab. A tab writes only when its document has
// changed, and takes in what another tab has saved before making a change of its own.
// Saved data that can't be read is never written over: it's copied to its own key before anything replaces it.
import { load, serialize, STORAGE_KEY } from './store.js';

const KEPT = STORAGE_KEY + '.kept-';

export function saver(storage) {
  let seen = null; // what's in storage, as this tab last read or wrote it
  let mine = null; // this tab's document, as it was then
  let unread = null; // what's in storage, when it can't be read
  let starting = false; // the next document saved stands in for what can't be read, so isn't a change
  let paused = false; // another tab has saved something this one can't read

  const read = () => storage.getItem(STORAGE_KEY);
  const took = (text, doc) => { seen = text; mine = serialize(doc); return doc; };
  const lastKept = () => { let n = 0; while (storage.getItem(KEPT + (n + 1)) != null) n++; return n; };
  const keep = (text) => {
    const n = lastKept();
    if (n && storage.getItem(KEPT + n) === text) return;
    storage.setItem(KEPT + (n + 1), text);
  };
  const cantShow = () => { seen = unread = read(); starting = true; };

  return {
    // The saved document, or null in a fresh browser. Throws when it can't be read.
    open() {
      const text = read();
      if (!text) return null;
      try { return took(text, load(text)); } catch (e) { cantShow(); throw e; }
    },

    // For a document that loads but no page can draw. The one saved next isn't written until it changes.
    cantShow,

    // What another tab has saved since, or null. Which plan is showing, and what's open, stay this tab's own.
    news(doc) {
      if (paused) return null;
      const text = read();
      if (!text || text === seen) return null;
      let next;
      try { next = load(text); } catch { paused = true; return null; }
      if (next.plans.some((p) => p.id === doc.currentPlanId)) next.currentPlanId = doc.currentPlanId;
      next.ui = doc.ui;
      unread = null;
      starting = false;
      return took(text, next);
    },

    // 'saved', 'same' when there was nothing to write, 'newer' when another tab got there first, or 'paused'.
    // Throws when the browser refuses, with everything already saved left as it was.
    save(doc) {
      if (paused) return 'paused';
      const text = serialize(doc);
      if (starting) { mine = text; starting = false; }
      if (text === mine) return 'same';
      const stored = read();
      if (stored && stored !== seen) return 'newer';
      if (unread != null) keep(unread);
      storage.setItem(STORAGE_KEY, text);
      seen = mine = text;
      unread = null;
      return 'saved';
    },

    // For a load or a fresh start: what's there is being replaced on purpose. If it can't be read, it's still kept.
    replacing() {
      seen = read();
      if (paused) unread = seen;
      mine = null;
      starting = paused = false;
    },

    // The saved text that can't be read: still in its place, or the last one kept. Null when there's none.
    original() {
      if (unread != null) return unread;
      try { const n = lastKept(); return n ? storage.getItem(KEPT + n) : null; } catch { return null; }
    },
    inPlace: () => unread != null,
    isPaused: () => paused,
    forget() {
      if (unread == null) { const n = lastKept(); if (n) storage.removeItem(KEPT + n); return; }
      storage.removeItem(STORAGE_KEY);
      seen = unread = mine = null;
    },
  };
}
