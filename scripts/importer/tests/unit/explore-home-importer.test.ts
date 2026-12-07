import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ExploreHomeImporter,
  exploreBanner,
} from '../../src/importers/phase-06/explore-home-importer.js';
import { ExploreRootCollectionsImporter } from '../../src/importers/phase-06/explore-root-collections-importer.js';
import { exploreScope } from '../../src/importers/phase-06/explore-scope.js';
import { collectionUuid } from '../../src/site-config/collect.js';
import { UnifiedTracker } from '../../src/core/tracker.js';
import type { ImportContext, ILegacyDatabase, ILogger } from '../../src/core/base-importer.js';
import type { IWriteStrategy } from '../../src/core/strategy.js';

const logger: ILogger = {
  info: vi.fn(),
  warning: vi.fn(),
  skip: vi.fn(),
  error: vi.fn(),
  exception: vi.fn(),
  showProgress: vi.fn(),
  showSkipped: vi.fn(),
  showError: vi.fn(),
  showSummary: vi.fn(),
};

const legacyDb = (query: (sql: string) => unknown[]): ILegacyDatabase => ({
  query: vi.fn(async (sql: string) => query(sql)) as ILegacyDatabase['query'],
  execute: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
});

/** A scope's legacy ids as the collection ids the builders write (pass 6, G4/G5). */
const KIND: Record<string, string> = { themes: 'thematiccycle', countries: 'country', territories: 'region', locations: 'location', itineraries: 'itinerary' };
const scopeIds = (scope: Record<string, (number | string)[]>) =>
  Object.fromEntries(
    Object.entries(scope).map(([level, ids]) => [
      level,
      level === 'monuments' ? ids : ids.map((id) => collectionUuid(`mwnf3_explore:${KIND[level]}:${id}`)),
    ])
  );

describe('exploreScope', () => {
  // Each legacy id is written as the id of the Explore collection it names.
  const id = (kind: string, legacy: number | string) => collectionUuid(`mwnf3_explore:${kind}:${legacy}`);

  it("reads legacy's comma-separated lists, one level each, as collection ids", () => {
    expect(
      exploreScope([
        {
          themes: '1',
          countries: 'dz,eg, jo',
          locations: '42',
          territories: '',
          itineraries: '60,79,1',
        },
      ])
    ).toEqual({
      themes: [id('thematiccycle', 1)],
      countries: [id('country', 'dz'), id('country', 'eg'), id('country', 'jo')],
      locations: [id('location', 42)],
      itineraries: [id('itinerary', 1), id('itinerary', 60), id('itinerary', 79)],
    });
  });

  it('scopes a record stored over several rows by all of them, and leaves out empty levels', () => {
    expect(exploreScope([{ locations: '558' }, { locations: '558,12', monuments: null }])).toEqual({
      locations: [id('location', 12), id('location', 558)],
    });
  });

  it('names monuments by the items standing for them, leaving out one with no record (pass 10 M2)', () => {
    const items = new Map([
      [3, 'item-3'],
      [7, 'item-7'],
    ]);
    expect(exploreScope([{ monuments: '7,3,9' }], items)).toEqual({ monuments: ['item-3', 'item-7'] });
    expect(exploreScope([{ monuments: '9' }], items)).toEqual({});
  });
});

describe('exploreBanner', () => {
  it("keeps where the banner leads and legacy's image path", () => {
    expect(
      exploreBanner({
        bannerId: 2,
        name: 'Jesuitenkirche Innsbruck',
        locationId: 558,
        country: 'at',
        monumentId: 1501,
        img_url_type: 'E',
        img_url: 'https://explore.museumwnf.org/countries/c-at/l-558/m-1501',
        path: 'explore/banners/homebanners/10.jpg',
      },
      new Map([[1501, 'jesuitenkirche-item']]))
    ).toEqual({
      id: 2,
      name: 'Jesuitenkirche Innsbruck',
      country: collectionUuid('mwnf3_explore:country:at'),
      location: collectionUuid('mwnf3_explore:location:558'),
      monument: 'jesuitenkirche-item',
      link: 'monument',
      url: 'https://explore.museumwnf.org/countries/c-at/l-558/m-1501',
      image: 'explore/banners/homebanners/10.jpg',
    });
  });
});

describe('ExploreHomeImporter', () => {
  let tracker: UnifiedTracker;
  let strategy: IWriteStrategy;
  let context: ImportContext;

  beforeEach(() => {
    vi.clearAllMocks();
    tracker = new UnifiedTracker();
    tracker.set('mwnf3_explore:root', 'root-uuid', 'collection');
    tracker.set('en', 'eng', 'language');
    tracker.set('it', 'ita', 'language');

    strategy = {
      getCollectionExtra: vi.fn().mockResolvedValue({ note: 'kept' }),
      setCollectionExtra: vi.fn().mockResolvedValue(undefined),
      findByBackwardCompatibility: vi.fn().mockResolvedValue(null),
    } as unknown as IWriteStrategy;

    context = {
      legacyDb: legacyDb((sql) => {
        if (sql.includes('FROM mwnf3_explore.explore_home_banners')) {
          return [
            {
              bannerId: 15,
              name: 'Colourful Mosque',
              locationId: 638,
              country: 'mc',
              monumentId: 1638,
              img_url_type: 'O',
              img_url:
                'https://sharinghistory.museumwnf.org/database_item.php?id=monument;AWE;mc;10;en;N',
              path: 'explore/banners/homebanners/9.jpg',
            },
          ];
        }
        if (sql.includes('FROM mwnf3_explore.featured_partnerships_langs')) {
          return [
            {
              spon_id: 8,
              lang: 'en',
              title: 'Barakat',
              name: 'Barakat Trust',
              url: 'https://barakat.org/',
            },
            {
              spon_id: 8,
              lang: 'it',
              title: 'Barakat',
              name: 'Con il contributo di',
              url: 'https://barakat.org/',
            },
            {
              spon_id: 12,
              lang: 'en',
              title: 'Tirol Werbung',
              name: 'Tyrol Tourism Board',
              url: 'https://www.tyrol.com/',
            },
          ];
        }
        if (sql.includes('FROM mwnf3_explore.featured_partnerships')) {
          return [
            {
              spon_id: 8,
              cycleId: '1',
              country: 'dz,eg',
              locationId: '42',
              regionId: '',
              itineraryId: '60,79',
              path: 'explore/partners/8/8.jpg',
              home_display_status: 'Y',
            },
            {
              spon_id: 12,
              cycleId: '8',
              country: '',
              locationId: '558',
              regionId: '12',
              itineraryId: '',
              path: 'explore/partners/12/12.jpg',
              home_display_status: 'N',
            },
          ];
        }
        return [];
      }),
      strategy,
      tracker,
      logger,
      dryRun: false,
    };
  });

  it('builds the banners and partnerships for the site root', async () => {
    const entries = await new ExploreHomeImporter(context).siteConfiguration();

    expect(entries).toHaveLength(1);
    expect(entries[0]!.collection).toBe('mwnf3_explore:root');
    const written = entries[0]!.extra as {
      explore_home: { banners: unknown[]; featured_partnerships: unknown[] };
    };
    expect(Object.keys(written)).toEqual(['explore_home']);
    expect(written.explore_home.banners).toEqual([
      expect.objectContaining({
        id: 15,
        link: 'outside',
        image: 'explore/banners/homebanners/9.jpg',
      }),
    ]);
    expect(written.explore_home.featured_partnerships).toEqual([
      {
        id: 8,
        logo: 'explore/partners/8/8.jpg',
        home: true,
        scope: scopeIds({ themes: [1], countries: ['dz', 'eg'], locations: [42], itineraries: [60, 79] }),
        texts: {
          eng: { title: 'Barakat', name: 'Barakat Trust', url: 'https://barakat.org/' },
          ita: { title: 'Barakat', name: 'Con il contributo di', url: 'https://barakat.org/' },
        },
      },
      {
        id: 12,
        logo: 'explore/partners/12/12.jpg',
        home: false,
        scope: scopeIds({ themes: [8], territories: [12], locations: [558] }),
        texts: {
          eng: {
            title: 'Tirol Werbung',
            name: 'Tyrol Tourism Board',
            url: 'https://www.tyrol.com/',
          },
        },
      },
    ]);
  });

  it('no longer writes the home page records on import', async () => {
    const result = await new ExploreHomeImporter(context).import();

    expect(result.success).toBe(true);
    expect(result.imported).toBe(0);
    expect(strategy.setCollectionExtra).not.toHaveBeenCalled();
    expect(context.legacyDb.query).not.toHaveBeenCalled();
  });
});

describe('ExploreRootCollectionsImporter', () => {
  let tracker: UnifiedTracker;
  let strategy: IWriteStrategy;

  const run = () =>
    new ExploreRootCollectionsImporter({
      // Legacy's dictionary word, as mwnf3_explore.translation holds it.
      legacyDb: legacyDb((sql) =>
        sql.includes('FROM mwnf3_explore.translation')
          ? [
              { lang_id: 'en', value: 'EXPLORE with MWNF' },
              { lang_id: 'es', value: 'Explorar con MWNF' },
              { lang_id: 'it', value: '' },
            ]
          : []
      ),
      strategy,
      tracker,
      logger,
      dryRun: false,
    }).import();

  beforeEach(() => {
    vi.clearAllMocks();
    tracker = new UnifiedTracker();
    tracker.set('mwnf3_explore:context', 'context-uuid', 'context');
    tracker.setMetadata('default_language_id', 'eng');
    tracker.set('en', 'eng', 'language');
    tracker.set('es', 'spa', 'language');
    tracker.set('it', 'ita', 'language');
    // A section root imported before the site root existed.
    tracker.set('mwnf3_explore:root:explore_by_theme', 'themes-uuid', 'collection');

    strategy = {
      exists: vi.fn().mockResolvedValue(false),
      findByBackwardCompatibility: vi.fn().mockResolvedValue(null),
      writeCollection: vi.fn(async (data: { backward_compatibility: string }) =>
        data.backward_compatibility === 'mwnf3_explore:root'
          ? 'site-uuid'
          : `${data.backward_compatibility}-uuid`
      ),
      writeCollectionTranslation: vi.fn().mockResolvedValue(undefined),
      deleteCollectionTranslations: vi.fn().mockResolvedValue(undefined),
      getCollectionPurpose: vi.fn().mockResolvedValue('explore-themes-root'),
      getCollectionParentId: vi.fn().mockResolvedValue(null),
      updateCollectionParentId: vi.fn().mockResolvedValue(undefined),
      updateCollectionPurpose: vi.fn().mockResolvedValue(undefined),
    } as unknown as IWriteStrategy;
  });

  it('files the section roots under the site root, and moves ones that predate it', async () => {
    const result = await run();

    expect(result.success).toBe(true);
    const written = vi.mocked(strategy.writeCollection).mock.calls.map(([data]) => data);
    expect(written[0]).toMatchObject({
      backward_compatibility: 'mwnf3_explore:root',
      purpose: 'explore-root',
      parent_id: null,
    });
    expect(written.slice(1).map((data) => data.parent_id)).toEqual(['site-uuid', 'site-uuid']);
    expect(strategy.updateCollectionParentId).toHaveBeenCalledWith('themes-uuid', 'site-uuid');
  });

  // Dictionary or nothing: the site root is titled by legacy's word in each
  // language that has it, and described by nothing; a section root has no
  // legacy text of its own, so no translation.
  it("titles the site root with legacy's dictionary word, and the section roots with nothing", async () => {
    await run();

    const rows = vi.mocked(strategy.writeCollectionTranslation).mock.calls.map(([data]) => data);
    expect(rows).toEqual([
      expect.objectContaining({
        collection_id: 'site-uuid',
        language_id: 'eng',
        title: 'EXPLORE with MWNF',
        description: null,
      }),
      expect.objectContaining({
        collection_id: 'site-uuid',
        language_id: 'spa',
        title: 'Explorar con MWNF',
        description: null,
      }),
    ]);
  });

  it('removes the rows a section root was given before', async () => {
    await run();

    expect(strategy.deleteCollectionTranslations).toHaveBeenCalledWith(
      'themes-uuid',
      'context-uuid'
    );
    expect(strategy.writeCollectionTranslation).not.toHaveBeenCalledWith(
      expect.objectContaining({ collection_id: 'themes-uuid' })
    );
  });
});
