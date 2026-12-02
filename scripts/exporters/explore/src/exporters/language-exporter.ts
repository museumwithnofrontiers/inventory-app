import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { isoLanguageSql } from '../../../shared/iso-codes.mjs'

interface LangRow {
  id: string
  internal_name: string
  code: string | null
  is_default: number
}

interface LangTranslationRow {
  language_id: string
  display_language_id: string
  name: string
}

export class LanguageExporter extends BaseExporter {
  getName(): string {
    return 'Languages'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting languages.json...')

    const langs = await this.db.query<LangRow>(
      `SELECT id, internal_name, ${isoLanguageSql('id')} AS code, is_default
       FROM languages
       ORDER BY id`
    )

    // Row order is unspecified; sorted so each language's `names` key order is
    // byte-identical across two exports of one database.
    const translations = await this.db.query<LangTranslationRow>(
      `SELECT language_id, display_language_id, name FROM language_translations
       ORDER BY language_id, display_language_id`
    )

    // id -> ISO 639-1 code (e.g. 'en', 'sv')
    const idToCode = new Map<string, string>(
      langs
        .filter(l => l.code !== null)
        .map(l => [l.id, l.code as string])
    )

    // language_id -> display_language_id (2-char code) -> name
    const translationMap = new Map<string, Map<string, string>>()
    for (const t of translations) {
      if (!translationMap.has(t.language_id)) {
        translationMap.set(t.language_id, new Map())
      }
      const displayCode = idToCode.get(t.display_language_id)
      if (displayCode) {
        translationMap.get(t.language_id)!.set(displayCode, t.name)
      }
    }

    const output = langs.map(lang => {
      const rawNames = translationMap.get(lang.id) ?? new Map<string, string>()
      const names: Record<string, string> = {}
      for (const [code, name] of rawNames) {
        names[code] = name
      }
      return {
        id: lang.id,
        code: lang.code,
        is_default: lang.is_default === 1,
        names,
      }
    })

    await this.writeJson('languages.json', output)
    this.logger.success(`languages.json (${output.length} languages)`)

    return { file: 'languages.json', count: output.length }
  }
}
