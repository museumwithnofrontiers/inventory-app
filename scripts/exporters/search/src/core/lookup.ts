/**
 * The card lookup of `mwnf.search/2` (inventory-app #2427): per item a site
 * shows, what a card needs and no more: its name and a short plain-text
 * description per language, its picture and the routes of the sites that
 * show it. My Collection reads it to show and refresh the cards a visitor
 * keeps; the documents (about 3 MB a shard) are too heavy for that.
 *
 * Split by the id's first two hexadecimal characters, so a card needs one
 * small file. A link keeps only the slug and the route: the address is
 * rebuilt from `sites.json`, so a site that moves needs no new lookup.
 *
 * Pure functions over the documents and the translation rows.
 */

import { SCHEMA, type SearchDocument, type TranslationRow } from './documents.js'

/** The longest description a card shows, in characters, the ellipsis included. */
export const DESCRIPTION_MAX = 300

export interface LookupTexts {
  /** Plain text: the name as written, its Markdown markers taken out. */
  name: string
  /** Plain text, at most DESCRIPTION_MAX characters; empty when the language has none. */
  description: string
}

export interface LookupEntry {
  picture: string | null
  sites: { site: string; path: string }[]
  texts: Record<string, LookupTexts>
}

export interface LookupFile {
  schema: string
  items: Record<string, LookupEntry>
}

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

/** The lookup files, keyed by path (`lookup/<00-ff>.json`), every one of the 256 written, ids in order. */
export function lookupFiles(
  documents: SearchDocument[],
  translations: TranslationRow[]
): Map<string, LookupFile> {
  const descriptions = descriptionsByItem(translations)
  const files = new Map<string, LookupFile>()
  for (let i = 0; i < 256; i++)
    files.set(`lookup/${i.toString(16).padStart(2, '0')}.json`, { schema: SCHEMA, items: {} })
  for (const doc of [...documents].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const file = files.get(`lookup/${lookupShardOf(doc.id)}.json`) as LookupFile
    const texts: Record<string, LookupTexts> = {}
    for (const lang of doc.languages) {
      const name = plainText(doc.texts[lang]?.name ?? '')
      if (name === '') continue
      texts[lang] = { name, description: descriptions.get(doc.id)?.get(lang) ?? '' }
    }
    file.items[doc.id] = {
      picture: doc.picture,
      sites: doc.sites.map(link => ({ site: link.site, path: link.path })),
      texts,
    }
  }
  return files
}

/** The lookup file of an id: its first two hexadecimal characters. */
export function lookupShardOf(id: string): string {
  const head = id.slice(0, 2).toLowerCase()
  if (!/^[0-9a-f]{2}$/.test(head)) throw new Error(`Item id ${JSON.stringify(id)} is not a UUID.`)
  return head
}
