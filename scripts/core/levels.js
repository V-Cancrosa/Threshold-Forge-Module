/**
 * Foundry V14 scene levels. A placeable's `levels` is a set of Level ids (an array in
 * stored data); an empty set means "on every level". On V13 there are no levels, and
 * everything counts as being on the viewed level.
 */

/** The level ids of a document as a sorted array (empty = all levels). */
export function levelIds(doc) {
  const levels = doc?.levels ?? doc?._source?.levels;
  return levels ? [...levels].sort() : [];
}

/** Do two documents sit on the same levels? */
export function sameLevels(a, b) {
  const x = levelIds(a);
  const y = levelIds(b);
  return x.length === y.length && x.every((id, i) => id === y[i]);
}

/** Is the document on the level the canvas is showing? True when levels don't apply. */
export function onViewedLevel(doc, level = globalThis.canvas?.level) {
  if (!level) return true;
  if (typeof doc?.includedInLevel === "function") return doc.includedInLevel(level);
  const ids = levelIds(doc);
  return !ids.length || ids.includes(level.id ?? level);
}
