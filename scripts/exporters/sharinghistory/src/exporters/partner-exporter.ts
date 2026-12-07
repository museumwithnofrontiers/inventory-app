import type {
  ExportResult,
  Partner,
  PartnerContactPerson,
  PartnerImage,
  PartnerLogo,
} from '../core/types.js'
import { partnerWebsites } from '../../../shared/partner-websites.mjs'
import { partnerParents } from '../../../shared/partner-parents.mjs'
import { BaseExporter } from './base-exporter.js'
import { mysqlJsonOrder } from '../../../shared/credits.mjs'
import { itemIdShipped, itemShipped } from '../../../shared/drafts.mjs'
import { projectPartnerRow } from '../../../shared/project-roots.mjs'

interface PartnerRow {
  id: string
  type: string
  internal_name: string
  backward_compatibility: string | null
  country_id: string | null
  latitude: string | null
  longitude: string | null
  map_zoom: number | null
  monument_item_id: string | null
  featured: number | boolean | null
  city: string | null
}

interface PartnerTranslationRow {
  partner_id: string
  language_id: string
  name: string
  description: string | null
  city_display: string | null
  address_line_1: string | null
  address_line_2: string | null
  postal_code: string | null
  address_notes: string | null
  contact_website: string | null
  contact_phone: string | null
  contact_fax: string | null
  contact_email_general: string | null
}

/** One of the partner's contacts (`partner_contacts`). */
export interface PartnerContactRow {
  partner_id: string
  display_order: number
  name: string | null
  title: string | null
  email: string | null
  phone: string | null
  fax: string | null
}

interface PartnerImageRow {
  partner_id: string
  path: string
  alt_text: string | null
  display_order: number
  copyright: string | null
  photographer: string | null
}

interface PartnerLogoRow {
  partner_id: string
  path: string
  logo_type: string
  alt_text: string | null
  display_order: number
}

interface PartnerLevelRow {
  partner_id: string
  level: string | null
  project_id: string
}

// The exported item set this partner shape's item_count sums over mirrors
// items.json's own scope (type IN ('object', 'monument', 'detail')) — the
// count means nothing if it disagrees with what the package actually ships
// as items.
interface PartnerItemCountRow {
  partner_id: string
  item_count: number
}

// Legacy tiers, most to least prominent. A partner attached at multiple
// levels across the exported projects is reported at its most prominent tier.
const LEVEL_RANK: Record<string, number> = {
  partner: 0,
  associated_partner: 1,
  minor_contributor: 2,
}

export class PartnerExporter extends BaseExporter {
  getName(): string {
    return 'Partners'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting partners.json...')

    const ph = this.placeholders(this.projectIds.length)

    // Partners listed in the curated legacy hierarchy (partner_museums/partner_institutions
    // and their associated/minor tiers, imported into collection_partner) for these projects.
    // This is deliberately narrower than "owns an item in this project": most institutions
    // attached to a monument are just the country's generic administrative authority (e.g.
    // a Ministry of Culture recorded as the monument's owner), not an actual listed project
    // partner — legacy's Partners page only ever shows the curated hierarchy, never every
    // institution that happens to own an item.
    //
    // `level IS NOT NULL` is what actually enforces that narrowing: monument/object import
    // also attaches every item's owning partner to the project's root collection (the same
    // `collection` rows) for ownership tracking, but leaves `level` null since that generic
    // attachment was never curated onto the legacy Partners page. Only the dedicated
    // hierarchy importers (partner-hierarchy-importer.ts / institution-hierarchy-importer.ts)
    // set a level, so requiring one here excludes the generic item-owner rows.
    //
    // A mini-site's package holds the partners its scope names only: the
    // museums its items name, and any the instance names itself.
    const scope = this.context.scope
    const partners = await this.db.query<PartnerRow>(
      scope
        ? `SELECT p.id, p.type, p.internal_name, p.backward_compatibility,
                  p.country_id, p.latitude, p.longitude, p.map_zoom, p.featured, p.city,
                  CASE WHEN ${itemIdShipped('p.monument_item_id', 'dr_monument')} THEN p.monument_item_id END AS monument_item_id
           FROM partners p
           WHERE p.id IN (${this.placeholders(Math.max(scope.partnerIds.length, 1))})
           ORDER BY p.type, p.internal_name`
        : `SELECT DISTINCT p.id, p.type, p.internal_name, p.backward_compatibility,
              p.country_id, p.latitude, p.longitude, p.map_zoom, p.featured, p.city,
              CASE WHEN ${itemIdShipped('p.monument_item_id', 'dr_monument')} THEN p.monument_item_id END AS monument_item_id
       FROM partners p
       WHERE EXISTS (
         SELECT 1
         FROM collection_partner cp
         JOIN collections c ON c.id = cp.collection_id
         JOIN projects proj ON proj.context_id = c.context_id
         WHERE ${projectPartnerRow()}
           AND cp.visible = true
           AND cp.level IS NOT NULL
           AND cp.partner_id = p.id
           AND proj.id IN (${ph})
       )
       ORDER BY p.type, p.internal_name`,
      scope ? (scope.partnerIds.length > 0 ? scope.partnerIds : ['']) : this.projectIds
    )

    if (partners.length === 0) {
      await this.writeJson('partners.json', [])
      this.logger.warning('partners.json (0 partners)')
      return { file: 'partners.json', count: 0 }
    }

    const partnerIds = partners.map(p => p.id)
    const partnerPh = this.placeholders(partnerIds.length)
    const langCodeMap = await this.buildLangCodeMap()

    const [translations, contacts, images, logos, levels, itemCounts] = await Promise.all([
      this.db.query<PartnerTranslationRow>(
        // A partner's texts in Sharing History's own contexts or the default
        // context, as an item's and a collection's: a text written for
        // another family's use is not this site's (N10). Row order is
        // unspecified; sorted so two exports of one database are
        // byte-identical, the default context first.
        `SELECT pt.partner_id, pt.language_id, pt.name, pt.description, pt.city_display,
                pt.address_line_1, pt.address_line_2, pt.postal_code, pt.address_notes,
                pt.contact_website, pt.contact_phone, pt.contact_fax, pt.contact_email_general
         FROM partner_translations pt
         JOIN contexts ctx ON ctx.id = pt.context_id
         WHERE pt.partner_id IN (${partnerPh})
           AND (ctx.is_default = 1 OR pt.context_id IN (${this.placeholders(this.context.contextIds.length)}))
         ORDER BY pt.partner_id, pt.language_id, ctx.is_default DESC, pt.context_id`,
        [...partnerIds, ...this.context.contextIds]
      ),
      // The partner's contact persons: the first two in display order, as
      // legacy's museum and institution rows held two.
      this.db.query<PartnerContactRow>(
        `SELECT partner_id, display_order, name, title, email, phone, fax
         FROM partner_contacts
         WHERE partner_id IN (${partnerPh}) AND display_order IN (1, 2)
         ORDER BY partner_id, display_order, id`,
        partnerIds
      ),
      this.db.query<PartnerImageRow>(
        `SELECT partner_id, path, alt_text, display_order, copyright, photographer
         FROM partner_images
         WHERE partner_id IN (${partnerPh})
         ORDER BY partner_id, display_order, id`,
        partnerIds
      ),
      this.db.query<PartnerLogoRow>(
        `SELECT partner_id, path, logo_type, alt_text, display_order
         FROM partner_logos
         WHERE partner_id IN (${partnerPh})
         ORDER BY partner_id, display_order, id`,
        partnerIds
      ),
      // Legacy tier (partner / associated_partner / minor_contributor), scoped to the
      // collections that represent the exported projects themselves. Also carries
      // which project each attachment belongs to, so a partner curated under more
      // than one exported project (e.g. ISL and EPM both list it) reports all of them.
      this.db.query<PartnerLevelRow>(
        // Row order is unspecified; sorted so `project_uuids` is byte-identical
        // across two exports of one database (levelMap's "most prominent tier"
        // pick is already order-independent by rank).
        `SELECT cp.partner_id, cp.level, proj.id AS project_id
         FROM collection_partner cp
         JOIN collections c ON c.id = cp.collection_id
         JOIN projects proj ON proj.context_id = c.context_id
         WHERE ${projectPartnerRow()}
           AND cp.visible = true
           AND proj.id IN (${ph})
           AND cp.partner_id IN (${partnerPh})
         ORDER BY cp.partner_id, proj.id`,
        [...this.projectIds, ...partnerIds]
      ),
      // Same item type/project scope as items.json (ItemExporter, which here
      // also ships 'detail' as a top-level item) — item_count is meant to
      // answer "how many of the shipped items does this partner hold", so it
      // has to agree with that file, not the raw items table.
      this.db.query<PartnerItemCountRow>(
        `SELECT partner_id, COUNT(*) AS item_count
         FROM items
         WHERE project_id IN (${ph})
           AND type IN ('object', 'monument', 'detail')
           AND ${itemShipped('items')}
           AND partner_id IN (${partnerPh})
         GROUP BY partner_id`,
        [...this.projectIds, ...partnerIds]
      ),
    ])

    // The partner each member belongs to in these projects (legacy's associated
    // partners): the root-collection row's parent_partner_id (M16 J2).
    const parentMap = await partnerParents(
      (sql, params) => this.db.query(sql, params),
      this.projectIds,
      partnerIds
    )

    // partner_id -> item_count, defaulting to 0 for a partner holding none.
    const itemCountMap = new Map(itemCounts.map(r => [r.partner_id, Number(r.item_count)]))

    // partner_id -> lang_code -> fields
    const translationMap = new Map<string, Record<string, Record<string, string | null>>>()
    // The partner's other websites: its links (M16 F3).
    const websites = await partnerWebsites((sql, params) => this.db.query(sql, params), partnerIds)
    const contactMap = contactPersonsByPartner(contacts)
    // Rows come default context first, own context last: an own-context text
    // replaces the default one for its language.
    for (const t of translations) {
      if (!translationMap.has(t.partner_id)) translationMap.set(t.partner_id, {})
      const code = langCodeMap.get(t.language_id)
      if (code) {
        translationMap.get(t.partner_id)![code] = {
          name: t.name,
          description: t.description,
          city: t.city_display,
          address_line_1: t.address_line_1,
          address_line_2: t.address_line_2,
          postal_code: t.postal_code,
          address: t.address_notes,
          website: t.contact_website,
          phone: t.contact_phone,
          fax: t.contact_fax,
          email: t.contact_email_general,
        }
      }
    }

    // Write one translations/partners.{lang}.json per language (null fields omitted)
    const byLang = new Map<string, Record<string, unknown>>()
    for (const [partnerId, langMap] of translationMap) {
      for (const [langCode, fields] of Object.entries(langMap)) {
        if (!byLang.has(langCode)) byLang.set(langCode, {})
        byLang.get(langCode)![partnerId] = this.stripNulls(fields as Record<string, unknown>)
      }
    }
    await this.writeTranslationFiles('partners', byLang)

    // partner_id -> images[]
    const imageMap = new Map<string, PartnerImage[]>()
    for (const img of images) {
      if (!imageMap.has(img.partner_id)) imageMap.set(img.partner_id, [])
      imageMap.get(img.partner_id)!.push({
        url: this.imageUrl(img.path),
        alt_text: img.alt_text,
        display_order: img.display_order,
        photographer: img.photographer ?? null,
        // The column holds legacy's text with the mark the burn adds (M16 I4, #2659).
        copyright: withoutCopyrightMark(img.copyright),
      })
    }

    // partner_id -> logos[]
    const logoMap = new Map<string, PartnerLogo[]>()
    for (const logo of logos) {
      if (!logoMap.has(logo.partner_id)) logoMap.set(logo.partner_id, [])
      logoMap.get(logo.partner_id)!.push({
        url: this.imageUrl(logo.path),
        logo_type: logo.logo_type,
        alt_text: logo.alt_text,
        display_order: logo.display_order,
      })
    }

    // partner_id -> most prominent level across the exported projects
    const levelMap = new Map<string, string>()
    // partner_id -> project UUIDs this partner is curated under (e.g. one
    // UUID, or two if listed under both ISL and EPM) — lets the viewer split
    // Partners by project the same way legacy keeps separate pages per
    // project (pm_partner_list.php vs pm_partner_list_eiac.php).
    const projectUuidsMap = new Map<string, Set<string>>()
    for (const row of levels) {
      if (!row.level) continue
      const current = levelMap.get(row.partner_id)
      if (!current || (LEVEL_RANK[row.level] ?? 99) < (LEVEL_RANK[current] ?? 99)) {
        levelMap.set(row.partner_id, row.level)
      }
      if (!projectUuidsMap.has(row.partner_id)) projectUuidsMap.set(row.partner_id, new Set())
      projectUuidsMap.get(row.partner_id)!.add(row.project_id)
    }

    const output: Partner[] = partners.map(p => ({
      id: p.id,
      type: p.type,
      backward_compatibility: p.backward_compatibility,
      country_id: p.country_id,
      latitude: p.latitude !== null ? parseFloat(p.latitude) : null,
      longitude: p.longitude !== null ? parseFloat(p.longitude) : null,
      map_zoom: p.map_zoom,
      monument_item_id: p.monument_item_id,
      level: levelMap.get(p.id) ?? null,
      parent_id: parentMap.get(p.id) ?? null,
      project_uuids: [...(projectUuidsMap.get(p.id) ?? [])],
      item_count: itemCountMap.get(p.id) ?? 0,
      // Legacy `showOnPortal`. The home page shows a random subset of the
      // featured partners, so the package ships the flag and the viewer picks.
      featured: p.featured === true || Number(p.featured) === 1,
      // The partner's own city (`partners.city`), as the partner list prints
      // it in every language ("Roma"), not a translation's own ("Rome").
      city: p.city ?? null,
      // Same derivation as each item's languages in items.json
      languages: Object.keys(translationMap.get(p.id) ?? {}).sort(),
      contact_persons: contactMap.get(p.id) ?? [],
      additional_urls: websites.get(p.id) ?? [],
      images: imageMap.get(p.id) ?? [],
      logos: logoMap.get(p.id) ?? [],
    }))

    await this.writeJson('partners.json', output)
    this.logger.success(
      `partners.json (${output.length} partners, ${output.filter(p => p.featured).length} featured)`
    )

    return { file: 'partners.json', count: output.length }
  }
}


const CONTACT_FIELDS = ['name', 'title', 'email', 'phone', 'fax'] as const

/**
 * Each partner's contact persons in display order (person 1 first), leaving
 * out the ones it doesn't have. A list keeps that order visible once one of
 * the two is missing. A contact holds only the fields it has, in MySQL JSON
 * key order (the order the package has always shipped). Rows come sorted by
 * partner and display order; the first row of an order wins.
 */
export function contactPersonsByPartner(rows: PartnerContactRow[]): Map<string, PartnerContactPerson[]> {
  const result = new Map<string, PartnerContactPerson[]>()
  const seen = new Set<string>()
  for (const row of rows) {
    const key = `${row.partner_id}:${row.display_order}`
    if (seen.has(key)) continue
    seen.add(key)
    const fields: Record<string, unknown> = {}
    for (const field of CONTACT_FIELDS) {
      if (typeof row[field] === 'string') fields[field] = row[field]
    }
    if (Object.keys(fields).length === 0) continue
    if (!result.has(row.partner_id)) result.set(row.partner_id, [])
    result.get(row.partner_id)!.push(mysqlJsonOrder(fields) as PartnerContactPerson)
  }
  return result
}

/**
 * A partner picture's copyright as legacy wrote it: the image row's column
 * holds it with the "© " the importer adds for the burn (toImageCopyright).
 */
export function withoutCopyrightMark(copyright: string | null | undefined): string | null {
  if (!copyright) return null
  return copyright.startsWith('© ') ? copyright.slice(2) : copyright
}
