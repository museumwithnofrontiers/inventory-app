/**
 * A collection text's bibliography (M3, pass 10): the entries as legacy wrote
 * them, in legacy's order, one after the other with a blank line between two,
 * in `collection_translations.bibliography`. Markdown prints each entry as a
 * paragraph of its own, as the sites printed them (Sharing History's "Further
 * Reading" list, a DXA exhibition's further-reading blocks), and the exporters
 * give the list back by splitting on the blank line
 * (`scripts/exporters/shared/bibliography.mjs`, keep the two equal).
 *
 * An entry may hold line breaks of its own (Markdown's two spaces and a
 * newline), never a blank line: a list with such an entry can't be split back,
 * so it is not joined and stays where the importer kept it before.
 */

/** What separates two entries in the column. */
export const BIBLIOGRAPHY_SEPARATOR = '\n\n';

/**
 * The entries as one text, or null when they can't be split back as they are:
 * none, one that is not a text or is empty, or one that holds a blank line or
 * starts or ends with a newline.
 */
export function bibliographyText(entries: readonly unknown[]): string | null {
  if (entries.length === 0) return null;
  for (const entry of entries) {
    if (typeof entry !== 'string' || entry === '') return null;
    if (entry.includes(BIBLIOGRAPHY_SEPARATOR)) return null;
    if (entry.startsWith('\n') || entry.endsWith('\n')) return null;
  }
  return (entries as readonly string[]).join(BIBLIOGRAPHY_SEPARATOR);
}
