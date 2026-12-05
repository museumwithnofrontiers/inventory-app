import type {
  ExportResult,
  Partner,
  PartnerContactPerson,
  PartnerImage,
  PartnerLogo,
  PartnerOwnProject,
  PartnerUrl,
} from '../core/types.js'
import { partnerWebsites } from '../../../shared/partner-websites.mjs'
import { partnerParents } from '../../../shared/partner-parents.mjs'
import { BaseExporter } from './base-exporter.js'
import { partnerColumnsSelect, restorePartnerColumns } from '../../../shared/partner-columns.mjs'
import { siteProjectId } from '../../../shared/site-configuration.mjs'
import { homeSiteByProject, projectTone } from '../core/site-urls.js'
import { itemIdShipped } from '../../../shared/drafts.mjs'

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
  item_count: number
}

interface PartnerTranslationRow {
  partner_id: string
  language_id: string
  name: string
  description: string | null
  city_display: string | null
  address_notes: string | null
  address_line_1: string | null
  address_line_2: string | null
  postal_code: string | null
  contact_website: string | null
  contact_phone: string | null
  contact_fax: string | null
  contact_email_general: string | null
  extra: unknown
}

interface PartnerExtraFields {
  contact_person_1?: PartnerContactPerson
  contact_person_2?: PartnerContactPerson
  urls?: PartnerUrl[]
  /** Legacy `museums.portal_display` ('y'): its `showOnPortal`, shipped as `featured`. */
  portal_display?: string
  opening_hours?: string
  how_to_reach?: string
}

interface PartnerImageRow {
  partner_id: string
  path: string
  alt_text: string | null
  display_order: number
  copyright: string | null
  photographer: string | null
  extra: unknown
}

interface PartnerLogoRow {
  partner_id: string
  path: string
  logo_type: string
  alt_text: string | null
  display_order: number
}

// The curated legacy hierarchy (partner / associated_partner / minor_contributor,
// the same project-tier rows and parent_partner_id the standalone exporters read) scoped to the
// gallery's own single native project — a gallery has at most one, unlike the
// project-scoped exporters which can carry several (e.g. ISL + EPM).
interface PartnerLevelRow {
  partner_id: string
  level: string | null
}

// item_id -> partner_id, for the member items actually held here — item_count
// and project_uuids are both derived from this same set, so they never
// disagree about which items back them. project_id is the item's own project
// UUID, resolved into project_uuids below.
interface PartnerHeldItemRow {
  partner_id: string
  item_id: string
  project_id: string | null
}

// The project a partner record belongs to — legacy's partner list badges each
// row with it (dxa-api's projectName / isPartner / projectSourceIsExhibition).
interface OwnProjectRow {
  partner_id: string
  own_project_id: string
  name: string
  backward_compatibility: string | null
  level: string | null
  exhibition: number | string
}

/**
 * `partners.json` — the museums the gallery's partner list shows.
 *
 * Legacy builds this list (app/MWNF/SQL/mwnf3/Partners.blade.php) as a
 * three-branch UNION: partners holding an object of the gallery's native
 * project, UNION partners holding an object linked to the gallery, UNION
 * museums created in the gallery's own project even when they hold nothing
 * (the branch legacy's own comment labels MWNF-384).
 *
 * The first two branches are exactly "holds a member item" — the membership
 * union is already materialized in `collection_item`, so they reduce to a join
 * against `memberItemIds`.
 *
 * The third branch is `partners.project_id = <the gallery's project>`, and it
 * is why the query is a LEFT JOIN with an OR rather than a plain join: such a
 * partner has `item_count: 0` and would otherwise be dropped. It is INERT on
 * some galleries (no museum was ever created under their native project) and
 * fires on others — a museum created under the gallery's own project, holding
 * no member item, carries `hasObjects: 0` in the legacy JSON and would
 * otherwise be silently missing from the exported list. Leaving the branch out
 * is how a gallery fork silently ships a short partner list; it is implemented
 * unconditionally here so every gallery gets it, whether or not it happens to
 * fire.
 *
 * `p.type = 'museum'` is part of that branch, not decoration: legacy selects it
 * from `mwnf3.museums` alone, while `partners.project_id` is also set on the
 * ISL schools — a gallery whose native project were ISL would otherwise list
 * schools legacy never shows.
 *
 * The project is `gallery.projectId`, resolved from the gallery's own
 * `extra.thg_gallery.mwnf3_project_id` anchor, never a hardcoded project code.
 * When a gallery has no mwnf3 project, it is null, `project_id = NULL` is
 * never true, and the branch contributes nothing.
 *
 * Legacy's other two filters were checked against the reference galleries this
 * exporter was built from and found to be no-ops there: the MWNF-371
 * not-live-project exclusion, and the hardcoded `uk/Mus51` / `us/Mus51`
 * exclusions. Neither is reproduced; re-check them if a future gallery's
 * partner count looks short.
 *
 * MWNF-371 is not a no-op everywhere: it hides a partner reached only through
 * the project of another gallery whose live date is still ahead, so legacy's
 * lists leave such a gallery's partners out until it goes live. It depends on
 * the day the page is read, which a package built once cannot follow; the
 * package lists them, as legacy does once that gallery is live.
 */
// dxa-api lists a mwnf3 museum in every language it has a name row in, but a
// Sharing History partner only in those whose row has a description: a page
// with a name and nothing else is not offered. The rows themselves are kept.
// A Sharing History partner is one whose own project is a project the
// Sharing History site is the home of (instances/sharinghistory.json's
// `project_ids`), not one whose legacy key has Sharing History's prefix.
export function partnerLanguages(
  sharingHistory: boolean,
  byLang: Record<string, Record<string, string | null>>
): string[] {
  return Object.entries(byLang)
    .filter(([, fields]) => !sharingHistory || !!fields['description']?.trim())
    .map(([code]) => code)
    .sort()
}

export class PartnerExporter extends BaseExporter {
  getName(): string {
    return 'Partners'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting partners.json...')

    if (this.memberItemIds.length === 0) {
      await this.writeJson('partners.json', [])
      this.logger.warning('partners.json (0 — gallery has no member items)')
      return { file: 'partners.json', count: 0 }
    }

    const itemPh = this.placeholders(this.memberItemIds.length)
    const galleryProjectId = this.gallery.projectId

    const partners = await this.db.query<PartnerRow>(
      `SELECT p.id, p.type, p.internal_name, p.backward_compatibility,
              p.country_id, p.latitude, p.longitude, p.map_zoom,
              CASE WHEN ${itemIdShipped('p.monument_item_id', 'dr_monument')} THEN p.monument_item_id END AS monument_item_id,
              COUNT(i.id) AS item_count
       FROM partners p
       LEFT JOIN items i ON i.partner_id = p.id AND i.id IN (${itemPh})
       WHERE i.id IS NOT NULL
          OR (p.type = 'museum' AND p.project_id = ?)
       GROUP BY p.id, p.type, p.internal_name, p.backward_compatibility,
                p.country_id, p.latitude, p.longitude, p.map_zoom, p.monument_item_id
       ORDER BY p.country_id, p.internal_name`,
      [...this.memberItemIds, galleryProjectId]
    )

    if (partners.length === 0) {
      await this.writeJson('partners.json', [])
      this.logger.warning('partners.json (0 partners)')
      return { file: 'partners.json', count: 0 }
    }

    const partnerIds = partners.map(p => p.id)
    const partnerPh = this.placeholders(partnerIds.length)
    // The projects an exhibition site is the home of: the `project_id` its
    // instance file names (developer configuration), by project id.
    const exhibitionProjects = await this.exhibitionProjectIds()
    const inExhibitionProjects = (column: string) =>
      exhibitionProjects.length === 0 ? 'FALSE' : `${column} IN (${this.placeholders(exhibitionProjects.length)})`
    const langCodeMap = await this.buildLangCodeMap()

    const [partnerTranslations, images, logos, levels, parentMap, heldItems, ownProjects] = await Promise.all([
      this.db.query<PartnerTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are
        // byte-identical (also makes the "first row wins" extra-fields pick below deterministic).
        `SELECT partner_id, language_id, name, description, city_display, address_notes,
                address_line_1, address_line_2, postal_code,
                contact_website, contact_phone, contact_fax, contact_email_general, extra,
                ${partnerColumnsSelect('partner_translations')}
         FROM partner_translations
         WHERE partner_id IN (${partnerPh})
         ORDER BY partner_id, language_id`,
        partnerIds
      ),
      this.db.query<PartnerImageRow>(
        `SELECT partner_id, path, alt_text, display_order, copyright, photographer, extra
         FROM partner_images
         WHERE partner_id IN (${partnerPh})
         ORDER BY partner_id, display_order`,
        partnerIds
      ),
      this.db.query<PartnerLogoRow>(
        `SELECT partner_id, path, logo_type, alt_text, display_order
         FROM partner_logos
         WHERE partner_id IN (${partnerPh})
         ORDER BY partner_id, display_order`,
        partnerIds
      ),
      // level/parent_id: the same curated project-tier hierarchy the
      // standalone (project-scoped) exporters read, scoped to this gallery's
      // one native project. Skipped entirely when the gallery has none (43,
      // 45) — there is no project to curate the hierarchy under.
      galleryProjectId
        ? this.db.query<PartnerLevelRow>(
            `SELECT cp.partner_id, cp.level
             FROM collection_partner cp
             JOIN collections c ON c.id = cp.collection_id
             JOIN projects proj ON proj.context_id = c.context_id
             WHERE cp.collection_type = 'project'
               AND cp.visible = true
               AND proj.id = ?
               AND cp.partner_id IN (${partnerPh})`,
            [galleryProjectId, ...partnerIds]
          )
        : Promise.resolve([] as PartnerLevelRow[]),
      // The partner each member belongs to (legacy's associated partners): the
      // project-tier row's parent_partner_id (M16 J2).
      galleryProjectId
        ? partnerParents((sql, params) => this.db.query(sql, params), [galleryProjectId], partnerIds)
        : Promise.resolve(new Map<string, string>()),
      // The member items counted into item_count, by partner — resolved to
      // project_uuids below. Row order is unspecified; sorted so `project_uuids`
      // is byte-identical across two exports of one database.
      this.db.query<PartnerHeldItemRow>(
        `SELECT partner_id, id AS item_id, project_id
         FROM items
         WHERE partner_id IN (${partnerPh})
           AND id IN (${itemPh})
         ORDER BY partner_id, project_id`,
        [...partnerIds, ...this.memberItemIds]
      ),
      // Each partner's own project: `partners.project_id`, or for a partner
      // created without one (the Sharing History partners, the Discover Islamic
      // Art institutions) the project whose collection lists it, an exhibition's
      // only when no other project lists it: a partner that lends to an
      // exhibition still belongs to its own project, as legacy's chip shows. Its tier is its level in that project's
      // collection. `exhibition`: an exhibition's collection anchors the
      // project (`extra.thg_gallery.mwnf3_project_id`), which is what legacy's
      // projectSourceIsExhibition says.
      this.db.query<OwnProjectRow>(
        `SELECT p.id AS partner_id, proj.id AS own_project_id, proj.internal_name AS name,
                proj.backward_compatibility,
                (SELECT cp.level
                   FROM collection_partner cp
                   JOIN collections c ON c.id = cp.collection_id
                  WHERE cp.partner_id = p.id
                    AND cp.collection_type = 'project'
                    AND c.context_id = proj.context_id
                  ORDER BY cp.level IS NULL, cp.level
                  LIMIT 1) AS level,
                ${inExhibitionProjects('proj.id')} AS exhibition
         FROM partners p
         JOIN projects proj ON proj.id = COALESCE(p.project_id, (
           SELECT pp.id
             FROM collection_partner cp
             JOIN collections c ON c.id = cp.collection_id
             JOIN projects pp ON pp.context_id = c.context_id
            WHERE cp.partner_id = p.id
              AND cp.collection_type = 'project'
            ORDER BY ${inExhibitionProjects('pp.id')},
                     pp.id
            LIMIT 1))
         WHERE p.id IN (${partnerPh})
         ORDER BY p.id`,
        [...exhibitionProjects, ...exhibitionProjects, ...partnerIds]
      ),
    ])
    const translations = restorePartnerColumns(partnerTranslations)

    const translationMap = new Map<string, Record<string, Record<string, string | null>>>()
    // Contact details, opening hours and the portal flag are properties of the
    // museum, not of a language, but the importer copies them onto every
    // language row — so the first row seen wins.
    // The partner's other websites: its links since M16 F3 (`extra.urls` before).
    const websites = await partnerWebsites((sql, params) => this.db.query(sql, params), partnerIds)
    const extraMap = new Map<string, PartnerExtraFields>()

    for (const row of translations) {
      const code = langCodeMap.get(row.language_id)
      if (code) {
        const byLang = translationMap.get(row.partner_id) ?? {}
        byLang[code] = {
          name: row.name,
          description: row.description,
          city: row.city_display,
          address: row.address_notes,
          // The structured address the panel edits (pass 1).
          address_line_1: row.address_line_1,
          address_line_2: row.address_line_2,
          postal_code: row.postal_code,
          website: row.contact_website,
          phone: row.contact_phone,
          fax: row.contact_fax,
          email: row.contact_email_general,
        }
        translationMap.set(row.partner_id, byLang)
      }

      if (!extraMap.has(row.partner_id) && row.extra) {
        const extra = parseJson<PartnerExtraFields>(row.extra)
        if (extra) extraMap.set(row.partner_id, extra)
      }
    }

    const byLang = new Map<string, Record<string, unknown>>()
    for (const [partnerId, langMap] of translationMap) {
      for (const [langCode, fields] of Object.entries(langMap)) {
        const bucket = byLang.get(langCode) ?? {}
        bucket[partnerId] = this.stripNulls(fields as Record<string, unknown>)
        byLang.set(langCode, bucket)
      }
    }
    await this.writeTranslationFiles('partners', byLang)

    const imageMap = new Map<string, PartnerImage[]>()
    for (const image of images) {
      const extra = parseJson<{ photographer?: string; copyright?: string }>(image.extra)
      const entry = {
        url: this.imageUrl(image.path),
        alt_text: image.alt_text,
        display_order: image.display_order,
        photographer: image.photographer ?? extra?.photographer ?? null,
        // The column holds legacy's text with the mark the burn adds (M16 I4, #2659).
        copyright: extra?.copyright ?? withoutCopyrightMark(image.copyright),
      }
      const bucket = imageMap.get(image.partner_id)
      if (bucket) bucket.push(entry)
      else imageMap.set(image.partner_id, [entry])
    }

    const logoMap = new Map<string, PartnerLogo[]>()
    for (const logo of logos) {
      const entry = {
        url: this.imageUrl(logo.path),
        logo_type: logo.logo_type,
        alt_text: logo.alt_text,
        display_order: logo.display_order,
      }
      const bucket = logoMap.get(logo.partner_id)
      if (bucket) bucket.push(entry)
      else logoMap.set(logo.partner_id, [entry])
    }

    // partner_id -> level (uncurated where the hierarchy has nothing to say)
    const levelMap = new Map<string, string>()
    for (const row of levels) {
      if (row.level) levelMap.set(row.partner_id, row.level)
    }

    // partner_id -> project UUIDs of the member items it holds here (each
    // item resolves to its OWN project — that's what "the projects this
    // partner belongs to" means for a partner whose held items were borrowed
    // from elsewhere, not just the gallery's own), same MWNF-384 fallback below.
    const projectUuidsMap = new Map<string, Set<string>>()
    for (const row of heldItems) {
      if (row.project_id) {
        if (!projectUuidsMap.has(row.partner_id)) projectUuidsMap.set(row.partner_id, new Set())
        projectUuidsMap.get(row.partner_id)!.add(row.project_id)
      }
    }

    const homes = homeSiteByProject(this.context.homeSites)
    const sharingHistoryProjects = new Set(
      [...this.context.homeSites.byProject].filter(([, slug]) => slug === 'sharinghistory').map(([id]) => id)
    )
    const ownProjectMap = new Map<string, PartnerOwnProject>()
    for (const row of ownProjects) {
      ownProjectMap.set(row.partner_id, {
        id: row.own_project_id,
        name: row.name,
        backward_compatibility: row.backward_compatibility,
        level: row.level,
        exhibition: Number(row.exhibition) === 1,
        tone: Number(row.exhibition) === 1 ? 'exh' : projectTone(homes.get(row.own_project_id) ?? null),
      })
    }

    const output: Partner[] = partners.map(partner => {
      const extra = extraMap.get(partner.id)
      const itemCount = Number(partner.item_count)
      // A partner with no held item here only appears via the MWNF-384
      // branch, which means it belongs to the gallery's own project even
      // though it contributes nothing to project_uuids above. gallery.projectId
      // is already the inventory UUID of that same native project.
      const heldProjectUuids = projectUuidsMap.get(partner.id)
      const projectUuids =
        heldProjectUuids && heldProjectUuids.size > 0
          ? [...heldProjectUuids]
          : itemCount === 0 && this.gallery.projectId
            ? [this.gallery.projectId]
            : []
      return {
        id: partner.id,
        type: partner.type,
        backward_compatibility: partner.backward_compatibility,
        country_id: partner.country_id,
        latitude: partner.latitude !== null ? parseFloat(partner.latitude) : null,
        longitude: partner.longitude !== null ? parseFloat(partner.longitude) : null,
        map_zoom: partner.map_zoom,
        monument_item_id: partner.monument_item_id,
        level: levelMap.get(partner.id) ?? null,
        parent_id: parentMap.get(partner.id) ?? null,
        project_uuids: projectUuids,
        own_project: ownProjectMap.get(partner.id) ?? null,
        // Member items held here — the count the partners list prints, and the
        // reason a partner appears at all.
        item_count: itemCount,
        // Legacy `showOnPortal`. Not what the home's carousel draws from: legacy
        // drew three of every partner of the gallery at random, whatever this flag.
        featured: extra?.portal_display?.toLowerCase() === 'y',
        // The languages the partner's page offers, as dxa-api lists them.
        languages: partnerLanguages(
          sharingHistoryProjects.has(ownProjectMap.get(partner.id)?.id ?? ''),
          translationMap.get(partner.id) ?? {}
        ),
        contact_persons: contactPersons(extra),
        additional_urls: websites.get(partner.id) ?? extra?.urls ?? [],
        images: imageMap.get(partner.id) ?? [],
        logos: logoMap.get(partner.id) ?? [],
      }
    })

    await this.writeJson('partners.json', output)
    // The zero-item count is called out because it is the MWNF-384 branch's
    // whole contribution: if it silently goes to 0 on a gallery whose project
    // owns museums, the museum→project link is missing from the database.
    const withoutItems = output.filter(p => p.item_count === 0).length
    this.logger.success(
      `partners.json (${output.length} partners, ${output.filter(p => p.featured).length} featured, ` +
        `${withoutItems} holding no member item)`
    )

    return { file: 'partners.json', count: output.length }
  }

  /** The projects an exhibition site names in its instance file (`project_id`). */
  private async exhibitionProjectIds(): Promise<string[]> {
    const exhibitions = await this.db.query<{ id: string }>(
      `SELECT id FROM collections WHERE type = 'exhibition' ORDER BY id`
    )
    const ids = new Set<string>()
    for (const { id } of exhibitions) {
      const projectId = siteProjectId(id)
      if (projectId) ids.add(projectId)
    }
    return [...ids].sort()
  }
}

/**
 * Parses a MySQL JSON column value. mysql2 auto-decodes native JSON columns
 * into JS objects already, so `raw` is usually an object/array, not a string
 * — only fall back to JSON.parse for the (defensive) string case.
 */
function parseJson<T>(raw: unknown): T | null {
  if (raw == null) return null
  if (typeof raw === 'object') return raw as T
  try {
    return JSON.parse(raw as string) as T
  } catch {
    return null
  }
}

/**
 * The partner's contact persons in legacy order (person 1 first), leaving
 * out the ones it doesn't have - the way DXA's API builds `contactPerson`.
 * A list keeps that order visible once one of the two is missing, which two
 * nullable keys can't.
 */
function contactPersons(extra: PartnerExtraFields | undefined): PartnerContactPerson[] {
  return [extra?.contact_person_1, extra?.contact_person_2].filter(
    (person): person is PartnerContactPerson => person != null
  )
}

/**
 * A partner picture's copyright as legacy wrote it: the image row's column
 * holds it with the "© " the importer adds for the burn (toImageCopyright).
 */
export function withoutCopyrightMark(copyright: string | null | undefined): string | null {
  if (!copyright) return null
  return copyright.startsWith('© ') ? copyright.slice(2) : copyright
}
