// The saved document in this browser, shared by every open tab. A tab writes only when its document has
// changed, and takes in what another tab has saved before making a change of its own.
import { load, serialize, STORAGE_KEY } from './store.js';

export function saver(storage) {
  let seen = null; // what's in storage, as this tab last read or wrote it
  let mine = null; // this tab's document, as it was then

  const read = () => storage.getItem(STORAGE_KEY);
  const took = (text, doc) => { seen = text; mine = serialize(doc); return doc; };

  return {
    // The saved document, or null in a fresh browser. Throws when it can't be read.
    open() {
      const text = read();
      return text ? took(text, load(text)) : null;
    },

    // What another tab has saved since, or null. Which plan is showing, and what's open, stay this tab's own.
    news(doc) {
      const text = read();
      if (!text || text === seen) return null;
      const next = load(text);
      if (next.plans.some((p) => p.id === doc.currentPlanId)) next.currentPlanId = doc.currentPlanId;
      next.ui = doc.ui;
      return took(text, next);
    },

    // 'saved', 'same' when there was nothing to write, or 'newer' when another tab got there first.
    save(doc) {
      const text = serialize(doc);
      if (text === mine) return 'same';
      const stored = read();
      if (stored && stored !== seen) return 'newer';
      storage.setItem(STORAGE_KEY, text);
      seen = mine = text;
      return 'saved';
    },

    // For a load or a fresh start: what's there now is being replaced on purpose.
    replacing() { seen = read(); mine = null; },
  };
}
