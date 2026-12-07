import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isoCountryCode, isoLanguageCode } from '../../../shared/iso-codes.mjs'
import { buildTree } from './exhibition-tree.js'
import type { TreeNode } from './exhibition-tree.js'
import type { ModelPackage } from './package.js'
import { compact } from './rules.js'

/**
 * The writer stage (inventory-app#2727, plan step 3): turns a collection-site
 * package into the exhibition contract that the exhibition viewer reads
 * (`scripts/exporters/docs/dxa-exhibition-data-package.md`, "Legacy-free
 * producer").
 *
 * It reads the package only, never the database, and writes no legacy key.
 * Every selection and fallback works on the inventory's three-letter ids;
 * two-letter codes are made at output, through the ISO tables of
 * `shared/iso-codes.mjs`.
 *
 * The site's runtime (banner and home picture, popup, timeline pages, hidden
 * partners, sibling sites, sponsor logos) is not written: it is the site's
 * own choice, set in its `exhibitionConfig`.
 */

type Row = Record<string, unknown>
type Rec = Row & { id: string }
/** A per-language map, keyed by ISO 639-1 code. */
type ByLang = Record<string, string>

/** The viewer's base language, in the inventory's id and as the viewer writes it. */
const BASE_ID = 'eng'
const BASE_CODE = 'en'

/** The link types the viewer shows as audio or video, not as related content. */
const MEDIA_LINK_TYPES = new Set(['audio', 'video'])

/**
 * item_translation_author's role → the contract's credit key. The credits are
 * the linked Author records, as legacy (dxa-api, exhibitions-client) printed
 * them; the as-written credit columns are not a fallback (pass 6, N6).
 */
const CREDIT_ROLES = [
  ['author', 'author', 'author_id'],
  ['text_copy_editor', 'copy_editor', 'text_copy_editor_id'],
  ['translator', 'translator', 'translator_id'],
  ['translation_copy_editor', 'translation_copy_editor', 'translation_copy_editor_id'],
] as const

/** Model text column → contract key, for the item sheet (same-named columns are listed as such). */
const ITEM_TEXT_KEYS: [string, string][] = [
  ['name', 'name'],
  ['alternate_name', 'alternate_name'],
  ['description', 'description'],
  ['short_description', 'short_description'],
  ['type', 'type'],
  ['holder', 'holder'],
  ['owner', 'owner'],
  ['initial_owner', 'initial_owner'],
  ['dates', 'dates'],
  ['location', 'location'],
  ['region', 'province'],
  ['dimensions', 'dimensions'],
  ['place_of_production', 'place_of_production'],
  ['method_for_datation', 'method_for_datation'],
  ['method_for_provenance', 'method_for_provenance'],
  ['provenance', 'provenance'],
  ['obtention', 'obtention'],
  ['bibliography', 'bibliography'],
  ['history', 'history'],
  ['patrons', 'patrons'],
  ['architects', 'architects'],
  ['workshop', 'workshop'],
  ['dynasty', 'dynasty'],
  ['artist', 'artist'],
  ['artist_birth_date', 'artist_birthdate'],
  ['artist_birth_place', 'artist_birthplace'],
  ['artist_death_date', 'artist_deathdate'],
  ['artist_death_place', 'artist_deathplace'],
  ['artist_period_of_activity', 'period_activity'],
  ['scribe', 'scriber'],
  ['image_rights', 'copyright'],
  ['catalogue_references', 'linkcatalogs'],
]

export interface WriteOptions {
  log?: (line: string) => void
  /** Puts every legacy MWNF address a file holds on the new sites (pass 12, as `ExportOptions`). */
  newSiteLinks?: (value: unknown) => unknown
}

export interface ExhibitionSummary {
  files: number
  languages: string[]
  themes: number
  pictures: number
  items: number
}

/**
 * A theme's cover when the panel sets none: its first picture that has an
 * image, else the first such picture of its sub-themes, in their order. The
 * viewer shows a theme by its cover (the themes page), and every legacy theme
 * has one.
 */
export function fallbackCover(
  pictures: { picture_item_id: string; image_url: string | null }[],
  subThemes: { pictures: { picture_item_id: string; image_url: string | null }[] }[] = []
): string | null {
  for (const list of [pictures, ...subThemes.map(sub => sub.pictures)]) {
    const shown = list.find(p => p.image_url)
    if (shown) return shown.picture_item_id
  }
  return null
}

/** Builds the contract's files from a package: file path → content. */
export function buildExhibition(pkg: ModelPackage, log: (line: string) => void = () => undefined): Map<string, unknown> {
  const files = new Map<string, unknown>()
  const entity = (name: string): Rec[] => pkg.entities[name] ?? []
  const texts = (name: string, language: string): Record<string, Row> => (pkg.texts[name]?.[language] ?? {}) as Record<string, Row>
  const languagesOf = (name: string): string[] => Object.keys(pkg.texts[name] ?? {}).sort()
  const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

  /** A text field per ISO 639-1 code, from the per-language texts of one record. */
  const perLanguage = (name: string, id: string, field: string): ByLang => {
    const out: ByLang = {}
    for (const language of languagesOf(name)) {
      const value = str(texts(name, language)[id]?.[field])
      if (value !== null) out[isoLanguageCode(language)] = value
    }
    return out
  }
  /** Writes `translations/<name>.<code>.json` for each language, skipping empty ones. */
  const writeTexts = (name: string, byLanguage: Map<string, Record<string, Row>>) => {
    for (const [code, records] of [...byLanguage.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (Object.keys(records).length > 0) files.set(`translations/${name}.${code}.json`, sortKeys(records))
    }
  }
  const bucket = (map: Map<string, Record<string, Row>>, code: string): Record<string, Row> => {
    let entry = map.get(code)
    if (!entry) map.set(code, (entry = {}))
    return entry
  }

  // --- The root and the site's languages ---------------------------------------------------
  const collections = entity('collections')
  const root = collections.find(c => c['parent_id'] === null || c['parent_id'] === undefined)
  if (!root) throw new Error('the package has no root collection')
  const titles = perLanguage('collections', root.id, 'title')
  if (!titles[BASE_CODE]) {
    throw new Error(`the root collection has no title in ${BASE_ID}, the viewer's base language: run the readiness check`)
  }
  const siteLanguages = Object.keys(titles).sort()
  const site = (pkg.manifest['site'] ?? {}) as Row
  const slug = String(site['slug'] ?? '')

  // --- Items: the members, under the contract's names ------------------------------------------
  const allItems = entity('items')
  const itemById = new Map(allItems.map(i => [i.id, i]))
  const members = allItems.filter(i => i['member'] === true)
  const memberIds = new Set(members.map(i => i.id))
  const memberOf = (id: string): string | null => {
    let current = itemById.get(id)
    for (let depth = 0; depth < 3 && current; depth++) {
      if (memberIds.has(current.id)) return current.id
      current = typeof current['parent_id'] === 'string' ? itemById.get(current['parent_id']) : undefined
    }
    return null
  }
  const childrenOf = new Map<string, Rec[]>()
  for (const item of allItems) {
    const parent = item['parent_id']
    if (typeof parent !== 'string') continue
    const list = childrenOf.get(parent)
    if (list) list.push(item)
    else childrenOf.set(parent, [item])
  }
  const order = (r: Row) => (typeof r['display_order'] === 'number' ? r['display_order'] : Number.MAX_SAFE_INTEGER)
  const byOrder = <T extends Rec>(rows: T[]) => [...rows].sort((a, b) => order(a) - order(b) || a.id.localeCompare(b.id))

  /** An item's images: its own, then those of its pictures, in their order. */
  const imageRows = (item: Rec): Row[] => [
    ...((item['images'] as Row[] | undefined) ?? []),
    ...byOrder((childrenOf.get(item.id) ?? []).filter(c => c['type'] === 'picture')).flatMap(
      c => (c['images'] as Row[] | undefined) ?? []
    ),
  ]
  const firstImageUrl = (id: string): string | null => {
    const item = itemById.get(id)
    return item ? (str(imageRows(item)[0]?.['url']) ?? null) : null
  }
  const imageEntry = (image: Row, index: number): Row => {
    const id = String(image['id'])
    const captions = perLanguage('item_images', id, 'caption')
    const photographers = perLanguage('item_images', id, 'photographer')
    const copyrights = perLanguage('item_images', id, 'copyright')
    // The languages an image has texts in; the viewer shows it on those
    // sheets only. An image with no text is shown in every language, which
    // the viewer reads from an absent `languages` (an empty list would hide it
    // everywhere).
    const languages = Object.keys({ ...captions, ...photographers, ...copyrights }).sort()
    return {
      url: image['url'],
      display_order: index + 1,
      alt_text: str(image['alt_text']),
      ...(languages.length > 0 ? { languages } : {}),
      captions,
      ...(Object.keys(photographers).length > 0 ? { photographers } : {}),
      ...(Object.keys(copyrights).length > 0 ? { copyrights } : {}),
      photographer: str(image['photographer']),
      copyright: str(image['copyright']),
    }
  }

  // Authors and glossary, for the credits and the glossary links of each text.
  const authorById = new Map(entity('authors').map(a => [a.id, a]))
  const glossaryOfSpelling = new Map(entity('glossary_spellings').map(s => [s.id, String(s['glossary_id'])]))
  const creditName = (authorId: string, language: string): Row | null => {
    const author = authorById.get(authorId)
    if (!author) return null
    if (language === 'ara' && str(author['originalname'])) return { name: author['originalname'] }
    if (str(author['lastname'])) return { firstname: str(author['firstname']) ?? '', lastname: author['lastname'] }
    return str(author['name']) ? { name: author['name'] } : null
  }
  const creditText = (entry: Row): string =>
    'name' in entry ? String(entry['name']) : [entry['firstname'], entry['lastname']].filter(p => str(p)).join(' ')

  /** A member's text in one language, under the contract's keys (S: no null or empty value). */
  const itemText = (text: Row, language: string): Row => {
    const out: Row = {}
    for (const [column, key] of ITEM_TEXT_KEYS) {
      const value = str(text[column])
      if (value !== null) out[key] = value
    }
    for (const column of ['keywords', 'materials']) {
      const value = str(text[column])
      if (value !== null) out[column] = [value]
    }
    const authors = (text['authors'] as Row[] | undefined) ?? []
    const creditNames: Record<string, Row[]> = {}
    for (const [role, key, idColumn] of CREDIT_ROLES) {
      const ids = authors.filter(a => a['role'] === role).map(a => String(a['author_id']))
      if (ids.length === 0 && str(text[idColumn])) ids.push(String(text[idColumn]))
      const names = ids.map(id => creditName(id, language)).filter((n): n is Row => n !== null)
      if (names.length > 0) {
        creditNames[key] = names
        out[key] = names.map(creditText).join(', ')
      }
    }
    if (Object.keys(creditNames).length > 0) out['credit_names'] = creditNames
    return out
  }

  // Item links (R8): the related records of each member and the related pictures of each placement.
  const itemLinks = entity('item_links')
  const outsideById = new Map(entity('outside_items').map(o => [o.id, o]))
  const linkTexts = (id: string, field: string) => perLanguage('item_links', id, field)
  const englishName = (id: string): string =>
    str(texts('items', BASE_ID)[id]?.['name']) ?? str(texts('outside_items', BASE_ID)[id]?.['name']) ?? ''

  const relatedItems = (memberId: string): Row[] => {
    const seen = new Set<string>()
    const out: { row: Row; order: number; type: string; name: string }[] = []
    for (const link of itemLinks) {
      const source = String(link['source_id'])
      if (memberOf(source) !== memberId) continue
      const target = String(link['target_id'])
      const inside = memberOf(target)
      const id = inside ?? target
      if (id === memberId || seen.has(id)) continue
      seen.add(id)
      const justifications = linkTexts(link.id, 'description')
      if (inside !== null) {
        const t = itemById.get(inside)!
        out.push({
          row: { id, type: t['type'] ?? null, project_id: t['project_id'] ?? null, in_package: true, justifications },
          order: Number(link['display_order'] ?? 0),
          type: String(t['type'] ?? ''),
          name: englishName(id),
        })
      } else {
        const o = outsideById.get(target)
        if (!o) continue
        out.push({
          row: {
            id,
            type: o['type'] ?? null,
            project_id: o['project_id'] ?? null,
            in_package: false,
            justifications,
            names: perLanguage('outside_items', target, 'name'),
            country_id: o['country_id'] ?? null,
            image: o['image_url'] ?? null,
          },
          order: Number(link['display_order'] ?? 0),
          type: String(o['type'] ?? ''),
          name: englishName(target),
        })
      }
    }
    // The links' display order (M1, pass 10), then a stable one: by type, English name and id.
    return out
      .sort(
        (a, b) =>
          a.order - b.order ||
          a.type.localeCompare(b.type) ||
          a.name.localeCompare(b.name) ||
          String(a.row['id']).localeCompare(String(b.row['id']))
      )
      .map(r => r.row)
  }

  // Links of items and collections: audio and video are media, the rest related content.
  const links = entity('links')
  const linksOf = (type: string, id: string) =>
    byOrder(links.filter(l => l['linkable_type'] === type && l['linkable_id'] === id)).sort(
      (a, b) => String(a['type']).localeCompare(String(b['type'])) || order(a) - order(b)
    )
  const mediaOf = (type: string, id: string): Row[] =>
    linksOf(type, id)
      .filter(l => MEDIA_LINK_TYPES.has(String(l['type'])))
      .map(l => ({
        type: l['type'],
        title: str(l['title']),
        description: str(l['description']),
        url: l['url'],
        language: typeof l['language_id'] === 'string' ? isoLanguageCode(l['language_id']) : null,
      }))

  const tagIdsOf = (item: Rec) => (item['tag_ids'] as string[] | undefined) ?? []
  const artistNames = new Map(entity('artists').map(a => [a.id, str(a['name'])]))
  const itemTexts = new Map<string, Record<string, Row>>()
  const itemLanguages = new Map<string, string[]>()
  const glossaryIds = new Map<string, Set<string>>()
  for (const language of languagesOf('items')) {
    const code = isoLanguageCode(language)
    for (const [id, text] of Object.entries(texts('items', language))) {
      if (!memberIds.has(id)) continue
      bucket(itemTexts, code)[id] = itemText(text, language)
      itemLanguages.set(id, [...(itemLanguages.get(id) ?? []), code])
      for (const spelling of (text['glossary_spelling_ids'] as string[] | undefined) ?? []) {
        const glossary = glossaryOfSpelling.get(spelling)
        if (glossary) (glossaryIds.get(id) ?? glossaryIds.set(id, new Set()).get(id)!).add(glossary)
      }
    }
  }
  files.set(
    'items.json',
    members.map(item => ({
      id: item.id,
      type: item['type'] ?? null,
      internal_name: item['internal_name'] ?? null,
      project_id: item['project_id'] ?? null,
      partner_id: item['partner_id'] ?? null,
      country_id: item['country_id'] ?? null,
      owner_reference: item['owner_reference'] ?? null,
      mwnf_reference: item['mwnf_reference'] ?? null,
      start_date: item['start_date'] ?? null,
      end_date: item['end_date'] ?? null,
      latitude: item['latitude'] ?? null,
      longitude: item['longitude'] ?? null,
      images: imageRows(item).map(imageEntry),
      tag_ids: tagIdsOf(item),
      dynasty_ids: (item['dynasty_ids'] as string[] | undefined) ?? [],
      glossary_ids: [...(glossaryIds.get(item.id) ?? [])].sort(),
      artist_names: ((item['artist_ids'] as string[] | undefined) ?? []).map(id => artistNames.get(id)).filter(Boolean),
      media: mediaOf('item', item.id),
      related_items: relatedItems(item.id),
      gallery_references: [],
      exhibition_references: [],
      languages: (itemLanguages.get(item.id) ?? []).sort(),
    }))
  )
  writeTexts('items', itemTexts)

  // --- The theme tree --------------------------------------------------------------------------
  const { nodes, tooDeep } = buildTree(collections, entity('placements'), itemById)
  if (tooDeep.length > 0) log(`themes: ${tooDeep.length} collection(s) below a sub-theme left out: ${tooDeep.join(', ')}`)
  const collectionById = new Map(collections.map(c => [c.id, c]))
  const allNodes = nodes.flatMap(n => [n, ...(n.sub_themes ?? [])])
  const pictureAt = new Map<string, string>()
  for (const node of allNodes) {
    for (const p of node.pictures) {
      for (const id of [p.picture_item_id, p.parent_item_id]) if (!pictureAt.has(id)) pictureAt.set(id, p.picture_item_id)
    }
  }
  const relatedPictures = (pictureId: string, parentId: string): Row[] => {
    const out: { order: number; row: Row }[] = []
    const seen = new Set<string>()
    for (const link of itemLinks) {
      const source = String(link['source_id'])
      if (source !== pictureId && source !== parentId) continue
      const target = pictureAt.get(String(link['target_id'])) ?? pictureAt.get(memberOf(String(link['target_id'])) ?? '')
      if (!target || target === pictureId || seen.has(target)) continue
      seen.add(target)
      out.push({
        order: Number(link['display_order'] ?? 0),
        row: compact({
          picture_item_id: target,
          descriptions: linkTexts(link.id, 'description'),
          reciprocal_descriptions: linkTexts(link.id, 'reciprocal_description'),
        }),
      })
    }
    // The links' display order (M1, pass 10); links of equal order as listed (stable sort).
    return out.sort((a, b) => a.order - b.order).map(r => r.row)
  }
  const themeTexts = new Map<string, Record<string, Row>>()
  const nodeJson = (node: TreeNode, isAbout: boolean): Row => {
    const own = collectionById.get(node.id)!
    for (const language of languagesOf('collections')) {
      const text = texts('collections', language)[node.id]
      if (!text) continue
      const presentation = isAbout
        ? (str(text['introduction']) ?? str(text['description']))
        : (str(text['description']) ?? str(text['introduction']))
      const entry = compact({ title: str(text['title']), presentation, quote: str(text['quote']) })
      if (Object.keys(entry).length > 0) bucket(themeTexts, isoLanguageCode(language))[node.id] = entry
    }
    for (const p of node.pictures) {
      for (const language of languagesOf('placements')) {
        const text = texts('placements', language)[p.placement_id]
        if (!text) continue
        const entry = compact({ contextual_description: str(text['description']), image_caption: str(text['caption']) })
        if (Object.keys(entry).length > 0) bucket(themeTexts, isoLanguageCode(language))[`${node.id}/${p.picture_item_id}`] = entry
      }
    }
    const pictures = node.pictures.map(p => ({
      picture_item_id: p.picture_item_id,
      parent_item_id: p.parent_item_id,
      parent_in_package: memberIds.has(p.parent_item_id),
      display_order: p.display_order,
      image_url: firstImageUrl(p.picture_item_id) ?? firstImageUrl(p.parent_item_id),
      related: relatedPictures(p.picture_item_id, p.parent_item_id),
    }))
    const subThemes = node.sub_themes?.map(sub => nodeJson(sub, false))
    return {
      id: node.id,
      internal_name: own['internal_name'] ?? null,
      display_order: node.display_order,
      cover_picture_item_id:
        node.cover_picture_item_id ?? fallbackCover(pictures, (subThemes ?? []) as Parameters<typeof fallbackCover>[1]),
      pictures,
      media: mediaOf('collection', node.id),
      ...(subThemes ? { sub_themes: subThemes } : {}),
    }
  }
  files.set(
    'themes.json',
    nodes.map((node, index) => nodeJson(node, index === 0))
  )
  writeTexts('themes', themeTexts)

  // --- exhibition.json: the root's identity, no runtime ------------------------------------------
  const collectionPartners = entity('collection_partners')
  const rootPartners = collectionPartners.filter(cp => cp['collection_id'] === root.id)
  files.set('exhibition.json', {
    id: root.id,
    kind: 'exhibition',
    slug,
    languages: siteLanguages,
    languages_enabled: siteLanguages,
    titles,
    subtitles: perLanguage('collections', root.id, 'subtitle'),
    headlines: perLanguage('collections', root.id, 'quote'),
    abouts: perLanguage('collections', root.id, 'introduction'),
    banner_captions: perLanguage('collections', root.id, 'cover_caption'),
    partners: rootPartners.map((cp, index) => ({
      partner_id: cp['partner_id'],
      category: cp['level'] ?? null,
      visible: cp['visible'] !== false,
      display_order: index + 1,
    })),
    media: mediaOf('collection', root.id),
  })

  // --- Partners -------------------------------------------------------------------------------
  const memberCount = new Map<string, number>()
  for (const item of members) {
    const partner = item['partner_id']
    if (typeof partner === 'string') memberCount.set(partner, (memberCount.get(partner) ?? 0) + 1)
  }
  const partnerLink = (id: string): Row | undefined =>
    rootPartners.find(cp => cp['partner_id'] === id) ?? collectionPartners.find(cp => cp['partner_id'] === id)
  const partnerTexts = new Map<string, Record<string, Row>>()
  const partnerLanguages = new Map<string, string[]>()
  for (const language of languagesOf('partners')) {
    const code = isoLanguageCode(language)
    for (const [id, t] of Object.entries(texts('partners', language))) {
      const address = [t['address_line_1'], t['address_line_2'], t['postal_code']].map(str).filter(Boolean).join(', ')
      bucket(partnerTexts, code)[id] = compact({
        name: str(t['name']),
        description: str(t['description']),
        city: str(t['city_display']),
        address: address || null,
        website: str(t['contact_website']),
        phone: str(t['contact_phone']),
        fax: str(t['contact_fax']),
        email: str(t['contact_email_general']),
      })
      partnerLanguages.set(id, [...(partnerLanguages.get(id) ?? []), code])
    }
  }
  const partners = entity('partners')
  for (const p of partners) {
    // The viewer names a partner from its English text, else prints its id.
    const english = bucket(partnerTexts, BASE_CODE)
    const name = str(english[p.id]?.['name']) ?? str(p['internal_name'])
    if (name !== null) english[p.id] = { ...english[p.id], name }
  }
  files.set(
    'partners.json',
    partners.map(p => {
      const link = partnerLink(p.id)
      return {
        id: p.id,
        type: p['type'] ?? null,
        internal_name: p['internal_name'] ?? null,
        country_id: p['country_id'] ?? null,
        latitude: p['latitude'] ?? null,
        longitude: p['longitude'] ?? null,
        map_zoom: p['map_zoom'] ?? null,
        monument_item_id: p['monument_item_id'] ?? null,
        level: link?.['level'] ?? null,
        parent_id: link?.['parent_partner_id'] ?? null,
        project_uuids: typeof p['project_id'] === 'string' ? [p['project_id']] : [],
        own_project: null,
        item_count: memberCount.get(p.id) ?? 0,
        featured: false,
        languages: (partnerLanguages.get(p.id) ?? []).sort(),
        contact_persons: ((p['contacts'] as Row[] | undefined) ?? []).map(c =>
          compact({ name: c['name'], title: c['title'], phone: c['phone'], fax: c['fax'], email: c['email'] })
        ),
        additional_urls: [],
        images: ((p['images'] as Row[] | undefined) ?? []).map((i, index) => ({
          url: i['url'],
          alt_text: str(i['alt_text']),
          display_order: index + 1,
          photographer: str(i['photographer']),
          copyright: str(i['copyright']),
        })),
        logos: ((p['logos'] as Row[] | undefined) ?? []).map((l, index) => ({
          url: l['url'],
          logo_type: l['logo_type'] ?? null,
          alt_text: str(l['alt_text']),
          display_order: index + 1,
        })),
      }
    })
  )
  writeTexts('partners', partnerTexts)

  // --- Reference data ----------------------------------------------------------------------------
  const simpleTexts = (name: string, fields: string[], rename: Record<string, string> = {}) => {
    const out = new Map<string, Record<string, Row>>()
    for (const language of languagesOf(name)) {
      for (const [id, t] of Object.entries(texts(name, language))) {
        const entry = compact(Object.fromEntries(fields.map(f => [rename[f] ?? f, str(t[f])])))
        if (Object.keys(entry).length > 0) bucket(out, isoLanguageCode(language))[id] = entry
      }
    }
    return out
  }

  files.set(
    'countries.json',
    entity('countries').map(c => ({ id: c.id, code: isoCountryCode(c.id), internal_name: c['internal_name'] ?? null }))
  )
  writeTexts('countries', simpleTexts('countries', ['name']))

  files.set(
    'tags.json',
    entity('tags').map(t => ({
      id: t.id,
      category: t['category'] ?? null,
      label: str(t['description']) ?? str(t['internal_name']) ?? t.id,
    }))
  )

  files.set(
    'dynasties.json',
    entity('dynasties').map(d => ({
      id: d.id,
      from_ah: d['from_ah'] ?? null,
      to_ah: d['to_ah'] ?? null,
      from_ad: d['from_ad'] ?? null,
      to_ad: d['to_ad'] ?? null,
      image: null,
    }))
  )
  writeTexts(
    'dynasties',
    simpleTexts('dynasties', ['name', 'also_known_as', 'area', 'history', 'date_description_ah', 'date_description_ad'])
  )

  files.set(
    'glossary.json',
    entity('glossary').map(g => ({ id: g.id, word: g['internal_name'] ?? null }))
  )
  const glossaryTexts = simpleTexts('glossary', ['definition'])
  for (const s of entity('glossary_spellings')) {
    if (typeof s['language_id'] !== 'string' || !str(s['spelling'])) continue
    const entry = bucket(glossaryTexts, isoLanguageCode(s['language_id']))
    const id = String(s['glossary_id'])
    const spellings = ((entry[id]?.['spellings'] as string[] | undefined) ?? []).concat(String(s['spelling']))
    entry[id] = { ...entry[id], spellings }
  }
  writeTexts('glossary', glossaryTexts)

  files.set(
    'languages.json',
    entity('languages').map(l => ({
      id: l.id,
      code: isoLanguageCode(l.id),
      is_default: l['is_default'] === true,
      site_language: siteLanguages.includes(isoLanguageCode(l.id)),
      names: str(l['internal_name']) ? { [BASE_CODE]: l['internal_name'] } : {},
    }))
  )

  // --- Timelines tied to the tree (R6): the site's own chronology ---------------------------------
  const timelines = entity('timelines')
  const timelineCountry = new Map(timelines.map(t => [t.id, t['country_id'] ?? null]))
  files.set(
    'timelines.json',
    timelines.map(t => ({ id: t.id, internal_name: t['internal_name'] ?? null, country_id: t['country_id'] ?? null, source: 'site' }))
  )
  files.set(
    'timeline_events.json',
    entity('timeline_events').map(e => ({
      id: e.id,
      timeline_id: e['timeline_id'],
      country_id: timelineCountry.get(String(e['timeline_id'])) ?? null,
      year_from: e['year_from'] ?? null,
      year_to: e['year_to'] ?? null,
      year_from_ah: e['year_from_ah'] ?? null,
      year_to_ah: e['year_to_ah'] ?? null,
      date_from: e['date_from'] ?? null,
      date_to: e['date_to'] ?? null,
      display_order: e['display_order'] ?? null,
      images: [],
      item_ids: (e['item_ids'] as string[] | undefined) ?? [],
    }))
  )
  writeTexts(
    'timeline_events',
    simpleTexts('timeline_events', ['name', 'description', 'date_from_description', 'date_to_description', 'date_from_ah_description'])
  )

  // --- Related content: the root's links (R7), other than audio and video ---------------------------
  files.set(
    'related_content.json',
    linksOf('collection', root.id)
      .filter(l => !MEDIA_LINK_TYPES.has(String(l['type'])))
      .map((l, index) => {
        // A link in one language is that language's; a link with none is every site language's.
        const codes = typeof l['language_id'] === 'string' ? [isoLanguageCode(l['language_id'])] : siteLanguages
        const each = (v: unknown): ByLang => (str(v) ? Object.fromEntries(codes.map(c => [c, String(v)])) : {})
        // `country_code` is not written: it holds legacy's code, not the inventory's ISO id.
        return compact({
          id: l.id,
          category: l['type'],
          kind: 'link',
          display_order: index + 1,
          url: l['url'],
          titles: each(l['title']),
          descriptions: each(l['description']),
          authors: str(l['authors']),
          type_resource: str(l['resource_type']),
          further_reading: str(l['further_reading']),
          entity_location: str(l['location']),
        })
      })
  )

  // --- manifest.json ---------------------------------------------------------------------------
  const languageNames = new Map(entity('languages').map(l => [isoLanguageCode(l.id), str(l['internal_name'])]))
  const projects: Record<string, Row> = {}
  const projectIds = new Set(members.map(i => i['project_id']).filter((id): id is string => typeof id === 'string'))
  for (const p of entity('projects')) {
    if (!projectIds.has(p.id)) continue
    projects[p.id] = {
      name: perLanguage('projects', p.id, 'name'),
      site_url: p['site_url'] ?? null,
      related_database_url: p['related_database_url'] ?? null,
      artistic_introduction_url: p['artistic_introduction_url'] ?? null,
      // No `home_site`: the model doesn't say which site is a project's home,
      // and `null` would mean the galleries' common project to the viewer,
      // which would draw the Galleries chip. A site names a chip in its own
      // `projectColors`.
    }
  }
  const themeCount = allNodes.length - 1
  files.set('manifest.json', {
    generatedAt: pkg.manifest['generated_at'] ?? new Date().toISOString(),
    version: pkg.manifest['version'] ?? '0.0.0-local',
    rights: pkg.manifest['rights'],
    site: {
      key: slug,
      languages: siteLanguages.map(code => ({ code, label: languageNames.get(code) ?? code })),
      names: titles,
    },
    kind: 'exhibition',
    exhibition: { id: root.id, slug },
    languages: siteLanguages,
    itemCount: members.length,
    themeCount,
    projects,
  })

  log(
    `exhibition: ${themeCount} themes and sub-themes, ${allNodes.reduce((n, x) => n + x.pictures.length, 0)} pictures, ` +
      `${members.length} items, ${partners.length} partners; languages ${siteLanguages.join(', ')}`
  )
  return files
}

/** Writes the contract into `outDir`, replacing what was there. */
export function writeExhibition(pkg: ModelPackage, outDir: string, options: WriteOptions = {}): ExhibitionSummary {
  const files = buildExhibition(pkg, options.log)
  rmSync(outDir, { recursive: true, force: true })
  for (const [path, data] of files) {
    const full = join(outDir, path)
    mkdirSync(dirname(full), { recursive: true })
    const rewrite = options.newSiteLinks
    writeFileSync(full, JSON.stringify(rewrite ? rewrite(JSON.parse(JSON.stringify(data))) : data, null, 2) + '\n')
  }
  const themes = files.get('themes.json') as Row[]
  const count = (nodes: Row[]): number =>
    nodes.reduce((n, node) => n + (node['pictures'] as Row[]).length + count((node['sub_themes'] as Row[] | undefined) ?? []), 0)
  return {
    files: files.size,
    languages: (files.get('exhibition.json') as Row)['languages'] as string[],
    themes: themes.length,
    pictures: count(themes),
    items: (files.get('items.json') as Row[]).length,
  }
}

function sortKeys<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)))
}
