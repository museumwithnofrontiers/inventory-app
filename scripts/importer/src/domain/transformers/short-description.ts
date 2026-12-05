/**
 * An mwnf3 object or monument row's short description: legacy's `description2`
 * (office4's "Short description" field), kept as written in the row's own
 * translation. The importer writes it to `extra.description2`, and the item
 * translation columns step moves it to `short_description`.
 *
 * Every row has one translation, in its own project's context. A row with
 * both texts keeps `description` as its description and `description2` as its
 * short description. A row with only `description2`, every EPM row among them,
 * has a short description and no description: legacy showed that text under
 * "Description" because the row had no long one, a choice the site makes,
 * not the data (decision A1, 2026-12-05).
 *
 * A text legacy kept twice is stored once: a `description2` equal to the
 * row's `description` (3 rows) is the description already and gives no short
 * description.
 */

import { convertHtmlToMarkdown } from '../../utils/html-to-markdown.js';

export function shortDescriptionText(
  description: string | null | undefined,
  description2: string | null | undefined
): string | null {
  const text = description2?.trim();
  if (!text) return null;
  if (text === description?.trim()) return null;
  return convertHtmlToMarkdown(description2!);
}
