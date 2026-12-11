/**
 * The card text of a document (`texts.<language>.summary`, mwnf.search/3,
 * ADR 008): per language, its short description, else the start of its
 * description, from that language and that record only, as one line of plain
 * text of at most DESCRIPTION_MAX characters. My Collection shows it on a card.
 *
 * Pure functions over the translation rows.
 */

import type { TranslationRow } from './documents.js'

/** The longest description a card shows, in characters, the ellipsis included. */
export const DESCRIPTION_MAX = 300

/**
 * A text as one line of plain text: Markdown's emphasis, link, heading,
 * quote and list markers and any HTML tag taken out, backslash escapes
 * resolved, white space runs made one space. The words stay as written.
 */
export function plainText(value: string): string {
  return value
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*>[ \t]?/gm, '')
    .replace(/^[ \t]*[-*+][ \t]+/gm, '')
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/\*\*|__/g, '')
    .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g, '$1$2')
    .replace(/(^|[^\w_])_(?=\S)([^_\n]*?\S)_(?![\w_])/g, '$1$2')
    .replace(/\\([\\`*_{}[\]()#+\-.!>])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** A plain text cut to `max` characters at a word, with an ellipsis; counted in code points. */
export function capText(text: string, max: number = DESCRIPTION_MAX): string {
  const chars = Array.from(text)
  if (chars.length <= max) return text
  const head = chars.slice(0, max - 1).join('')
  const space = head.lastIndexOf(' ')
  const cut = space > (max * 2) / 3 ? head.slice(0, space) : head
  return `${cut.replace(/[\s.,;:!?·،؛-]+$/u, '')}…`
}

/**
 * Each item's description per language: its short description, else the
 * start of its description, both in that language and that record only,
 * the item's own context first (as its name).
 */
export function descriptionsByItem(
  translations: TranslationRow[]
): Map<string, Map<string, string>> {
  const grouped = new Map<string, Map<string, TranslationRow[]>>()
  for (const row of translations) {
    const byLang = grouped.get(row.item_id) ?? new Map<string, TranslationRow[]>()
    byLang.set(row.language, [...(byLang.get(row.language) ?? []), row])
    grouped.set(row.item_id, byLang)
  }
  const out = new Map<string, Map<string, string>>()
  for (const [id, byLang] of grouped) {
    const descriptions = new Map<string, string>()
    for (const [lang, rows] of byLang) {
      const own = (row: TranslationRow) =>
        row.own_context_id !== null && row.context_id === row.own_context_id
      const ordered = [...rows.filter(own), ...rows.filter(row => !own(row))]
      const pick = (column: 'short_description' | 'description') =>
        ordered
          .map(row => (typeof row[column] === 'string' ? plainText(row[column] as string) : ''))
          .find(text => text !== '')
      const text = pick('short_description') ?? pick('description')
      if (text) descriptions.set(lang, capText(text))
    }
    out.set(id, descriptions)
  }
  return out
}

