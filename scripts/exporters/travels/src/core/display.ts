/**
 * The display stage (pass 1 of the legacy-free work): what the Travels website
 * used to work out from the package itself — numbers parsed from legacy keys,
 * the themes and their colours, the hidden lists, the countries of its menus,
 * the main locations, the galleries, the book links —
 * is decided here, from the package the exporters wrote, so the website only
 * displays it. Every function is pure; `DisplayExporter` reads and writes the
 * files.
 *
 * Each field is added next to the ones the website reads today, which stay
 * until it reads these instead (the contract's additive step).
 */

export const TRAIL_TYPE = 'exhibition trail'
export const ITINERARY_TYPE = 'itinerary'
export const LOCATION_TYPE = 'location'

/** The site's own settings, keyed on inventory ids (`instances/travels.json`, `site_settings`). */
export interface SiteSettings {
  /** Projects whose trails the lists leave out (they keep their pages). */
  hidden_project_ids: string[]
  /** A theme's style name, by project id; the website maps a style to its colours. */
  theme_styles: Record<string, string>
  /** Countries the menu leaves out (ISO-3 ids). */
  menu_hidden_country_ids: string[]
}

export const NO_SETTINGS: SiteSettings = {
  hidden_project_ids: [],
  theme_styles: {},
  menu_hidden_country_ids: [],
}

export interface Image {
  url: string
  display_order?: number | null
  alt_text?: string | null
  captions?: Record<string, string>
  /** The language the picture is made for (M4); absent or null: every language. */
  language?: string | null
}

export interface Collection {
  id: string
  type: string
  parent_id: string | null
  country_id: string | null
  backward_compatibility?: string | null
  display_order?: number | null
  images?: Image[]
  /** The cover item's picture (collections.cover_item_id), or the cover image (cover_image_id, M4), when it has one. */
  cover_image?: Image
  items?: { id: string }[]
  publications?: { url?: string | null; titles?: Record<string, string> }[]
}

export interface Item {
  id: string
  type: string
  parent_id: string | null
  project_id: string | null
  images?: Image[]
}

export interface Language {
  code: string | null
  names?: Record<string, string>
}

/** Collection texts: language code → collection id → fields. */
export type Texts = Record<string, Record<string, Record<string, unknown>>>
/** Names by id, per language: language code → id → name. */
export type Names = Record<string, Record<string, string>>

export interface DisplayInput {
  collections: Collection[]
  items: Item[]
  languages: Language[]
  /** The site's languages, in switcher order. */
  siteLanguages: string[]
  texts: Texts
  countryNames: Names
  /** Each project's name per language (`manifest.projects[id].name`). */
  projectNames: Record<string, Record<string, string>>
  /** Each project's internal name, for its theme's slug. */
  projectSlugs: Record<string, string>
  /** Each collection's credits per language, one person a line. */
  credits: Map<string, Record<string, Credits>>
  settings: SiteSettings
  booksUrl: string | null
}

/**
 * A text's credits, one person a line: always its curators and photographers;
 * its other Contributors' categories only when it has some (`authors`,
 * `source_text_authors`, `preparers`, `exhibition_credits`,
 * `local_coordinators`, `local_team`).
 */
export type Credits = { curators: string[]; photographers: string[] } & Record<string, string[]>

/** The `credits` field of each Contributor category. */
export const CREDIT_FIELDS: Record<string, string> = {
  author: 'authors',
  source_text_author: 'source_text_authors',
  prepared_by: 'preparers',
  curated_by: 'curators',
  exhibition_credits: 'exhibition_credits',
  local_coordinator: 'local_coordinators',
  local_team: 'local_team',
  photo_by: 'photographers',
}

export interface Theme {
  id: string
  slug: string
  style: string | null
  names: Record<string, string>
  trail_ids: string[]
}

export interface DisplayOutput {
  /** Fields to add to each collection of collections.json, by id. */
  collections: Map<string, Record<string, unknown>>
  /** Fields to add to each collection text: language code → collection id → fields. */
  texts: Texts
  /** `manifest.travels`. */
  manifest: {
    themes: Theme[]
    countries: Record<string, { id: string; name?: string; trail_ids: string[] }[]>
    menu_countries: Record<string, { id: string; name?: string; trail_ids: string[] }[]>
    books_url: string | null
    /** The Travels root: its texts are the home page's (`introduction`). */
    root_id: string | null
  }
}


/**
 * `name` in `lang`, else ''. No other language's text stands in (pass 6, N5):
 * the site falls back by whole record at runtime.
 */
export function inLanguage(names: Record<string, string> | undefined, lang: string): string {
  return names?.[lang] ?? ''
}

/** A language's own name, else its code in capitals (as the manifest's site languages). */
export function languageLabel(languages: Language[], code: string): string {
  const entry = languages.find(l => l.code === code)
  return entry?.names?.[code] || code.toUpperCase()
}

/** Lines of a text written one per line (curators, photographers), trimmed, the empty ones dropped. */
export function lines(text: unknown): string[] {
  return String(text ?? '')
    .split(/\s*\n\s*/)
    .map(line => line.trim())
    .filter(Boolean)
}

/** Distinct names, sorted for `lang`. */
export function sortedUnique(names: string[], lang: string): string[] {
  const collator = new Intl.Collator(lang)
  return [...new Set(names.map(n => n.trim()).filter(Boolean))].sort(collator.compare)
}

/**
 * An itinerary's number: its place among its trail's itineraries, in display
 * order, as a Roman numeral. Null when one of them has no display order: no
 * legacy key is read for it (pass 6, D3; every imported itinerary has its
 * display order, which gives legacy's number).
 */
export function itineraryNumber(itinerary: Collection, siblings: Collection[]): string | null {
  if (siblings.length > 0 && siblings.every(s => typeof s.display_order === 'number')) {
    const ordered = [...siblings].sort(
      (a, b) => (a.display_order as number) - (b.display_order as number)
    )
    return toRoman(ordered.findIndex(s => s.id === itinerary.id) + 1)
  }
  return null
}

export function toRoman(n: number): string {
  if (n <= 0) return ''
  const table: [number, string][] = [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ]
  let out = ''
  let rest = n
  for (const [value, numeral] of table) {
    while (rest >= value) {
      out += numeral
      rest -= value
    }
  }
  return out
}

export function buildDisplay(input: DisplayInput): DisplayOutput {
  const { collections, items, languages, siteLanguages, texts, settings } = input
  const itemById = new Map(items.map(i => [i.id, i]))
  const children = new Map<string, Collection[]>()
  for (const c of collections) {
    if (!c.parent_id) continue
    children.set(c.parent_id, [...(children.get(c.parent_id) ?? []), c])
  }
  const childrenOf = (id: string, type?: string) =>
    (children.get(id) ?? []).filter(c => !type || c.type === type)
  const title = (id: string, lang: string) => {
    const value = texts[lang]?.[id]?.['title']
    return typeof value === 'string' ? value : ''
  }
  const byOrder = (a: Image, b: Image) => (a.display_order ?? 0) - (b.display_order ?? 0)
  const sorted = (images: Image[] | undefined) => [...(images ?? [])].sort(byOrder)
  // A record's images on `lang`'s page (M4): those of every language and those
  // made for `lang`. Null when the record has images made for other languages
  // and none for `lang`: the site then falls back by whole record.
  const imagesIn = (images: Image[] | undefined, lang: string): Image[] | null => {
    const all = images ?? []
    const own = all.filter(i => i.language === lang)
    if (own.length === 0 && all.some(i => i.language)) return null
    return sorted([...all.filter(i => !i.language), ...own])
  }

  const out = new Map<string, Record<string, unknown>>()
  const textsOut: Texts = {}
  const addText = (lang: string, id: string, fields: Record<string, unknown>) => {
    textsOut[lang] ??= {}
    textsOut[lang][id] = { ...(textsOut[lang][id] ?? {}), ...fields }
  }

  // The project of a trail, as its monuments name it: the first one's.
  const themeOf = (trail: Collection): string | null => {
    for (const itinerary of childrenOf(trail.id, ITINERARY_TYPE)) {
      for (const location of childrenOf(itinerary.id, LOCATION_TYPE)) {
        for (const entry of location.items ?? []) {
          const project = itemById.get(entry.id)?.project_id
          if (project) return project
        }
      }
    }
    return null
  }

  // Each itinerary's gallery: location after location, its own pictures then
  // each of its monuments' (each followed by its details'), the itinerary's own last.
  const detailsOf = new Map<string, Item[]>()
  for (const item of items) {
    if (item.type === 'detail' && item.parent_id)
      detailsOf.set(item.parent_id, [...(detailsOf.get(item.parent_id) ?? []), item])
  }
  const galleryOf = (itinerary: Collection) => {
    // A picture's captions only in the languages it has; its language-less
    // alt text next to them (the site's last fallback), as the image holds it.
    // A picture made for one language (an itinerary's sketch, M4) keeps its
    // `language`: the site shows it on that language's page only.
    const pictures: { url: string; captions: Record<string, string>; alt_text?: string; language?: string }[] = []
    const add = (images: Image[] | undefined) => {
      for (const image of sorted(images)) {
        if (!image.url) continue
        const captions: Record<string, string> = {}
        for (const lang of siteLanguages) {
          const caption = image.captions?.[lang] ?? ''
          if (caption) captions[lang] = caption
        }
        pictures.push({
          url: image.url,
          captions,
          ...(image.alt_text ? { alt_text: image.alt_text } : {}),
          ...(image.language ? { language: image.language } : {}),
        })
      }
    }
    for (const location of childrenOf(itinerary.id, LOCATION_TYPE)) {
      add(location.images)
      for (const entry of location.items ?? []) {
        add(itemById.get(entry.id)?.images)
        for (const detail of detailsOf.get(entry.id) ?? []) add(detail.images)
      }
    }
    add(itinerary.images)
    return pictures
  }

  const hidden = new Set(settings.hidden_project_ids)
  const menuHidden = new Set(settings.menu_hidden_country_ids)
  const themes = new Map<string, Theme>()
  const listedCountries: string[] = []
  const menuCountries: string[] = []

  for (const c of collections) {
    const fields: Record<string, unknown> = {
      child_ids: (children.get(c.id) ?? []).map(child => child.id),
    }
    if (c.type === TRAIL_TYPE) {
      const theme = themeOf(c)
      const listed = !(theme && hidden.has(theme))
      const inMenu = listed && !(c.country_id && menuHidden.has(c.country_id))
      const book = c.publications?.[0]
      const languagesWithText = siteLanguages.filter(lang => texts[lang]?.[c.id] !== undefined)
      const labelled = (codes: string[]) =>
        codes
          .map(code => ({ code, label: languageLabel(languages, code) }))
          .sort((a, b) => a.label.localeCompare(b.label))
      Object.assign(fields, {
        theme_id: theme,
        listed,
        in_menu: inMenu,
        cover_url: sorted(c.images)[0]?.url ?? null,
        languages: labelled(languagesWithText),
        book_languages: labelled(Object.keys(book?.titles ?? {})),
      })
      if (listed) {
        if (c.country_id && !listedCountries.includes(c.country_id))
          listedCountries.push(c.country_id)
        if (inMenu && c.country_id && !menuCountries.includes(c.country_id))
          menuCountries.push(c.country_id)
        if (theme) {
          if (!themes.has(theme)) {
            const names: Record<string, string> = {}
            for (const lang of siteLanguages) {
              const name = inLanguage(input.projectNames[theme], lang)
              if (name) names[lang] = name
            }
            themes.set(theme, {
              id: theme,
              slug: slugOf(input.projectSlugs[theme] ?? theme),
              style: settings.theme_styles[theme] ?? null,
              names,
              trail_ids: [],
            })
          }
          themes.get(theme)!.trail_ids.push(c.id)
        }
      }
      const locations = childrenOf(c.id, ITINERARY_TYPE).flatMap(i =>
        childrenOf(i.id, LOCATION_TYPE)
      )
      for (const lang of languagesWithText) {
        const countryName = c.country_id ? (input.countryNames[lang]?.[c.country_id] ?? '') : ''
        // The cover in this language (M4): the trail's first image on this
        // language's page, when it has one there. The collection's `cover_url`
        // (its first image whatever the language) stays for today's readers.
        const cover = imagesIn(c.images, lang)?.[0]?.url
        addText(lang, c.id, {
          ...(countryName ? { country_name: countryName } : {}),
          ...(cover ? { cover_url: cover } : {}),
          main_locations: sortedUnique(
            locations.map(l => title(l.id, lang)),
            lang
          ),
          ...(book?.url ? { book_url: `${book.url}/${encodeURIComponent(lang)}` } : {}),
        })
      }
    }
    if (c.type === ITINERARY_TYPE && c.parent_id) {
      const siblings = childrenOf(c.parent_id, ITINERARY_TYPE)
      const index = siblings.findIndex(s => s.id === c.id)
      const gallery = galleryOf(c)
      Object.assign(fields, {
        number: itineraryNumber(c, siblings),
        previous_id: siblings[index - 1]?.id ?? null,
        next_id: siblings[index + 1]?.id ?? null,
        gallery,
        // The main picture legacy's itinerary list shows: the cover item's
        // picture, else the itinerary's own first image (pass 8, D5); none else: the
        // gallery's first picture is not its main picture (pass 10, N9).
        cover_url: c.cover_image?.url ?? sorted(c.images)[0]?.url ?? null,
      })
      // Its main picture in each language (M4), when it has pictures made for
      // one language (the sketches) and no cover item: the first on that
      // language's page; none there, the site falls back by whole record.
      const perLanguage = !c.cover_image?.url && (c.images ?? []).some(i => i.language)
      for (const lang of siteLanguages) {
        if (texts[lang]?.[c.id] === undefined) continue
        const cover = perLanguage ? imagesIn(c.images, lang)?.[0]?.url : undefined
        addText(lang, c.id, {
          ...(cover ? { cover_url: cover } : {}),
          location_names: childrenOf(c.id, LOCATION_TYPE)
            .map(l => title(l.id, lang))
            .filter(Boolean),
        })
      }
    }
    out.set(c.id, fields)
  }

  // The texts every collection gets under named fields instead of `extra` keys
  // (which withoutLegacyExtra() then removes). `subtitle` is the text's own
  // column, shipped as it is by the collection exporter.
  for (const [lang, byId] of Object.entries(texts)) {
    for (const [id, text] of Object.entries(byId)) {
      const extra = (text['extra'] ?? {}) as Record<string, unknown>
      const credits = input.credits.get(id)?.[lang]
      const named: Record<string, unknown> = {}
      if (typeof extra['region_territory'] === 'string') named['region'] = extra['region_territory']
      if (credits && Object.values(credits).some(people => people.length > 0)) named['credits'] = credits
      if (Object.keys(named).length > 0) addText(lang, id, named)
    }
  }

  // Each country's listed trails, in tree order.
  const trailsOfCountry = new Map<string, string[]>()
  for (const c of collections) {
    if (c.type !== TRAIL_TYPE || !c.country_id || out.get(c.id)?.['listed'] !== true) continue
    trailsOfCountry.set(c.country_id, [...(trailsOfCountry.get(c.country_id) ?? []), c.id])
  }
  const countryList = (ids: string[]) => {
    const perLanguage: Record<string, { id: string; name?: string; trail_ids: string[] }[]> = {}
    for (const lang of siteLanguages) {
      const collator = new Intl.Collator(lang)
      perLanguage[lang] = ids
        // A country with no name in `lang` ships without one: the site takes the
        // country's name in its fallback language (whole record, at runtime).
        .map(id => ({
          id,
          ...(input.countryNames[lang]?.[id] ? { name: input.countryNames[lang][id] } : {}),
          trail_ids: trailsOfCountry.get(id) ?? [],
        }))
        .sort((a, b) => collator.compare(a.name ?? '', b.name ?? ''))
    }
    return perLanguage
  }

  return {
    collections: out,
    texts: textsOut,
    manifest: {
      themes: [...themes.values()],
      countries: countryList(listedCountries),
      menu_countries: countryList(menuCountries),
      books_url: input.booksUrl,
      root_id: collections.find(c => !c.parent_id)?.id ?? null,
    },
  }
}

/** A theme's slug: its project's internal name in lower-case words joined by hyphens. */
export function slugOf(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * The `extra` keys a named field replaces (`region`; `subtitle` and `credits`
 * from their columns and Contributors), removed if a text still holds them.
 */
export const LEGACY_EXTRA_KEYS = ['subtitle', 'region_territory', 'curated_by', 'photo_by'] as const

/** A text without the legacy `extra` keys the named fields replace; without `extra` when nothing else is left in it. */
export function withoutLegacyExtra(text: Record<string, unknown>): Record<string, unknown> {
  const extra = text['extra']
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return text
  const legacy = new Set<string>(LEGACY_EXTRA_KEYS)
  const rest = Object.fromEntries(Object.entries(extra).filter(([key]) => !legacy.has(key)))
  const others = Object.fromEntries(Object.entries(text).filter(([key]) => key !== 'extra'))
  return Object.keys(rest).length > 0 ? { ...others, extra: rest } : others
}
