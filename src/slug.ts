const SLUG_MAX = 60;

/** The filename part made from a capture's title. A long title is cut after its last whole word that
 * fits. A title with no usable break (one very long word, or a script written
 * without spaces) is cut at the limit instead. */
export function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= SLUG_MAX) return slug || "capture";
  // One character past the limit, so a word ending exactly there is kept.
  const lastBreak = slug.slice(0, SLUG_MAX + 1).lastIndexOf("-");
  return slug.slice(0, lastBreak >= SLUG_MAX / 3 ? lastBreak : SLUG_MAX).replace(/-+$/, "");
}
