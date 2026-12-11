/**
 * The card lookup of `mwnf.search/3` (inventory-app #2427): per item a site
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
import { DESCRIPTION_MAX, capText, descriptionsByItem, plainText } from './summary.js'

export { DESCRIPTION_MAX, capText, descriptionsByItem, plainText }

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
