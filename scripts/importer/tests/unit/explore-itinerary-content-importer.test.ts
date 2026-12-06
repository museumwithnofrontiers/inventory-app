import { beforeEach, describe, expect, it, vi } from 'vitest';

import { distinctStopRanks, ExploreItineraryContentImporter } from '../../src/importers/phase-06/explore-itinerary-content-importer.js';
import { UnifiedTracker } from '../../src/core/tracker.js';
import type { ImportContext, ILegacyDatabase, ILogger } from '../../src/core/base-importer.js';
import type { IWriteStrategy } from '../../src/core/strategy.js';

describe('ExploreItineraryContentImporter', () => {
  let tracker: UnifiedTracker;
  let legacyDb: ILegacyDatabase;
  let strategy: IWriteStrategy;
  let context: ImportContext;
  let queryMock: ReturnType<typeof vi.fn>;
  let writeCollectionTranslationMock: ReturnType<typeof vi.fn>;
  let writeCollectionItemMock: ReturnType<typeof vi.fn>;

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

  beforeEach(() => {
    vi.clearAllMocks();

    tracker = new UnifiedTracker();
    tracker.set('mwnf3_explore:context', 'explore-context-uuid', 'context');
    tracker.set('mwnf3_explore:root:explore_by_itinerary', 'explore-by-itinerary-root', 'collection');
    tracker.set('mwnf3_explore:itinerary:7', 'itinerary-7-uuid', 'collection');
    tracker.set('mwnf3_explore:itinerary:8', 'itinerary-8-uuid', 'collection');
    tracker.set('en', 'eng', 'language');
    tracker.set('mwnf3_travels:monument:IAM:pt:1:I:1:b', 'resolved-travel-monument-uuid', 'item');

    queryMock = vi.fn(async (sql: string) => {
      if (sql.includes('FROM mwnf3_explore.explore_itineraries_langs')) {
        return [
          {
            itineraries_id: 7,
            langId: 'en',
            title: 'The Seat of the Sultanate',
            introduction: '',
            duration: 'One day',
            local_team: '',
            author: null,
            introd_type: 'ET-short#-',
            et_title: 'IAM;eg;I;en;1',
            et_introduction: '',
          },
          {
            itineraries_id: 8,
            langId: 'en',
            title: null,
            introduction: '',
            duration: null,
            local_team: '',
            author: null,
            introd_type: null,
            et_title: null,
            et_introduction: null,
          },
        ];
      }

      if (sql.includes('FROM mwnf3_travels.tr_itineraries')) {
        return [
          {
            description:
              'When Salah al-Din al-Ayyubi had his Citadel built, his desire was for it to be both a defensive fortress and the seat of the Sultanate.',
            author: 'Travels Author ',
          },
        ];
      }

      if (sql.includes('FROM mwnf3_explore.explore_itineraries_rel_monuments')) {
        return [
          {
            itineraries_id: 7,
            monumentId: 150,
            locationId: 2,
            mn_order: 6,
            desc_types: null,
            explore_mn_desc: null,
            tr_mn_desc: null,
            vm_mn_desc: null,
          },
        ];
      }

      if (sql.includes('FROM mwnf3_explore.exploremonument_tr')) {
        return [
          {
            monumentId: 150,
            REF_tr_monuments_project_id: 'IAM',
            REF_tr_monuments_country: 'pt',
            REF_tr_monuments_itinerary_id: 'I',
            REF_tr_monuments_location_id: '1',
            REF_tr_monuments_number: 'b',
            REF_tr_monuments_trail_id: 1,
          },
        ];
      }

      if (sql.includes('FROM mwnf3_explore.exploremonument_vm')) {
        return [];
      }

      if (sql.includes('FROM mwnf3_explore.exploremonument_sh')) {
        return [];
      }

      if (sql.includes('FROM mwnf3_explore.exploremonument')) {
        return [
          {
            monumentId: 150,
            REF_tr_monuments_project_id: null,
            REF_tr_monuments_country: null,
            REF_tr_monuments_itinerary_id: null,
            REF_tr_monuments_location_id: null,
            REF_tr_monuments_number: null,
            REF_tr_monuments_lang: null,
            REF_tr_monuments_trail_id: null,
            REF_monuments_project_id: null,
            REF_monuments_country: null,
            REF_monuments_institution_id: null,
            REF_monuments_number: null,
            REF_monuments_lang: null,
          },
        ];
      }

      return [];
    });

    legacyDb = {
      query: queryMock as ILegacyDatabase['query'],
      execute: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    };

    writeCollectionTranslationMock = vi.fn().mockResolvedValue(undefined);
    writeCollectionItemMock = vi.fn().mockResolvedValue(undefined);

    strategy = {
      exists: vi.fn().mockResolvedValue(false),
      findByBackwardCompatibility: vi.fn().mockResolvedValue(null),
      writeCollectionTranslation: writeCollectionTranslationMock,
      writeCollectionItem: writeCollectionItemMock,
      getCollectionTranslationExtra: vi.fn().mockResolvedValue(null),
      setCollectionTranslationExtra: vi.fn().mockResolvedValue(undefined),
      getCollectionTranslationByKey: vi.fn().mockResolvedValue(null),
      setCollectionTranslationTitleByKey: vi.fn().mockResolvedValue(undefined),
      setCollectionTranslationDescriptionByKey: vi.fn().mockResolvedValue(undefined),
      setCollectionTranslationExtraByKey: vi.fn().mockResolvedValue(undefined),
      deleteCollectionTranslations: vi.fn().mockResolvedValue(undefined),
    } as unknown as IWriteStrategy;

    context = {
      legacyDb,
      strategy,
      tracker,
      logger,
      dryRun: false,
    };
  });

  it('imports the real itinerary title and falls back to the linked Travels description when Explore introduction is empty', async () => {
    const importer = new ExploreItineraryContentImporter(context);
    const result = await importer.import();

    expect(writeCollectionTranslationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection_id: 'itinerary-7-uuid',
        title: 'The Seat of the Sultanate',
        description:
          'When Salah al-Din al-Ayyubi had his Citadel built, his desire was for it to be both a defensive fortress and the seat of the Sultanate.',
        extra: expect.stringContaining('One day'),
      })
    );
    expect(logger.warning).toHaveBeenCalledWith(
      'Explore itinerary mwnf3_explore:itinerary:8 is missing a required source title for en, skipping translation',
      undefined
    );
    expect(result.success).toBe(true);
  });

  // The itinerary importer used to title every itinerary's English row itself,
  // legacy's untitled ones included.
  it('removes the row of a language legacy gives no title', async () => {
    await new ExploreItineraryContentImporter(context).import();

    expect(strategy.deleteCollectionTranslations).toHaveBeenCalledWith(
      'itinerary-8-uuid',
      'explore-context-uuid',
      'eng'
    );
    expect(strategy.deleteCollectionTranslations).toHaveBeenCalledTimes(1);
  });

  // The itinerary importer used to write the English row itself, titled from
  // the theme's name and with no description: legacy's texts replace them, and
  // the row's extra keeps what the metadata step put there.
  it("gives a row already written legacy's title, description and fields", async () => {
    vi.mocked(strategy.getCollectionTranslationByKey).mockImplementation(async (collectionId) =>
      collectionId === 'itinerary-7-uuid' ? { id: 'row-7', extra: { location_ids: [12] } } : null
    );

    await new ExploreItineraryContentImporter(context).import();

    expect(writeCollectionTranslationMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ collection_id: 'itinerary-7-uuid' })
    );
    expect(strategy.setCollectionTranslationTitleByKey).toHaveBeenCalledWith(
      'itinerary-7-uuid',
      'eng',
      'explore-context-uuid',
      'The Seat of the Sultanate'
    );
    expect(strategy.setCollectionTranslationDescriptionByKey).toHaveBeenCalledWith(
      'itinerary-7-uuid',
      'eng',
      'explore-context-uuid',
      expect.stringContaining('seat of the Sultanate')
    );
    const [, , , extra] = vi.mocked(strategy.setCollectionTranslationExtraByKey).mock.calls[0]!;
    expect(JSON.parse(extra)).toEqual({
      location_ids: [12],
      duration: 'One day',
      introd_type: 'ET-short#-',
      et_title: 'IAM;eg;I;en;1',
      travels_author: 'Travels Author',
    });
  });

  // Legacy credits a text it takes from a Travels itinerary to that
  // itinerary's author, and Explore's own text to Explore's.
  it("keeps the Travels itinerary's author with the text taken from it, apart from Explore's own", async () => {
    await new ExploreItineraryContentImporter(context).import();
    const written = writeCollectionTranslationMock.mock.calls.map((c) => c[0]);
    const seven = written.find((row) => row.collection_id === 'itinerary-7-uuid');
    expect(JSON.parse(seven.extra)).toMatchObject({ travels_author: 'Travels Author' });
    expect(JSON.parse(seven.extra)).not.toHaveProperty('author');

    queryMock.mockImplementation(async (sql: string) =>
      sql.includes('FROM mwnf3_explore.explore_itineraries_langs')
        ? [
            {
              itineraries_id: 7,
              langId: 'en',
              title: 'The Seat of the Sultanate',
              introduction: "Explore's own text.",
              duration: null,
              local_team: '',
              author: 'Explore Author',
              introd_type: null,
              et_title: 'IAM;eg;I;en;1',
              et_introduction: '',
            },
          ]
        : []
    );
    writeCollectionTranslationMock.mockClear();
    await new ExploreItineraryContentImporter(context).import();
    const own = writeCollectionTranslationMock.mock.calls[0][0];
    expect(own.description).toBe("Explore's own text.");
    expect(JSON.parse(own.extra)).toMatchObject({ author: 'Explore Author' });
    expect(JSON.parse(own.extra)).not.toHaveProperty('travels_author');
  });

  it('uses the resolved source item for itinerary membership instead of an Explore shell item', async () => {
    const importer = new ExploreItineraryContentImporter(context);
    await importer.import();

    expect(writeCollectionItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection_id: 'itinerary-7-uuid',
        item_id: 'resolved-travel-monument-uuid',
        backward_compatibility: 'mwnf3_explore:itinerary_monument:7:150',
        display_order: 6,
      })
    );
  });

  // The member is the Travels record; which Explore monument it stands for, and
  // under which location legacy files it, only legacy's row says.
  it('keeps the Explore monument and its location on the itinerary membership', async () => {
    await new ExploreItineraryContentImporter(context).import();

    expect(writeCollectionItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection_id: 'itinerary-7-uuid',
        extra: { explore_monument_id: 150, location_id: 2 },
      })
    );
  });

  // Monument 54 of legacy's sub-itinerary 38 is a Virtual Museum record only:
  // its membership points at that record, and still says which monument it is.
  it('links a monument Travels never described through the record it resolves to', async () => {
    tracker.set('mwnf3:monuments:ISL:pt:Mon01:33', 'vm-record-uuid', 'item');
    const rows = queryMock.getMockImplementation() as (sql: string) => Promise<unknown[]>;
    queryMock.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM mwnf3_explore.explore_itineraries_rel_monuments')) {
        return [
          {
            itineraries_id: 7,
            monumentId: 54,
            locationId: 79,
            mn_order: 1,
            desc_types: null,
            explore_mn_desc: null,
            tr_mn_desc: null,
            vm_mn_desc: null,
          },
        ];
      }
      if (sql.includes('FROM mwnf3_explore.exploremonument_tr')) return [];
      if (sql.includes('FROM mwnf3_explore.exploremonument_vm')) {
        return [
          {
            monumentId: 54,
            REF_monuments_project_id: 'ISL',
            REF_monuments_country: 'pt',
            REF_monuments_institution_id: 'Mon01',
            REF_monuments_number: 33,
            REF_monuments_lang: 'en',
          },
        ];
      }
      return rows(sql);
    });

    await new ExploreItineraryContentImporter(context).import();

    expect(writeCollectionItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection_id: 'itinerary-7-uuid',
        item_id: 'vm-record-uuid',
        extra: { explore_monument_id: 54, location_id: 79 },
      })
    );
  });

  it("keeps a sub-itinerary's locations in legacy's order, once each", async () => {
    const rows = queryMock.getMockImplementation() as (sql: string) => Promise<unknown>;
    queryMock.mockImplementation(async (sql: string) =>
      sql.includes('FROM mwnf3_explore.explore_itineraries_rel_locations')
        ? // As the query orders them: English rows by ln_order, then the others.
          [
            { itineraries_id: 7, locationId: 152 },
            { itineraries_id: 7, locationId: 101 },
            { itineraries_id: 7, locationId: 70 },
            { itineraries_id: 7, locationId: 101 },
          ]
        : rows(sql)
    );

    await new ExploreItineraryContentImporter(context).import();

    const [, , extra] = vi.mocked(strategy.setCollectionTranslationExtra).mock.calls.find(
      ([id]) => id === 'itinerary-7-uuid'
    )!;
    expect(JSON.parse(extra).location_ids).toEqual([152, 101, 70]);
    const sql = queryMock.mock.calls
      .map(([s]) => s as string)
      .find((s) => s.includes('explore_itineraries_rel_locations'))!;
    expect(sql).toMatch(/ORDER BY itineraries_id, lang_id <> 'en', ln_order/);
  });

  it('queries project_id, institution_id from monuments_explore_itineraries', async () => {
    const importer = new ExploreItineraryContentImporter(context);
    await importer.import();

    const crossSchemaCall = queryMock.mock.calls.find(
      (args: unknown[]) =>
        (args[0] as string).includes('monuments_explore_itineraries')
    );
    expect(crossSchemaCall).toBeDefined();
    const sql: string = crossSchemaCall![0] as string;
    expect(sql).toContain('project_id');
    expect(sql).toContain('institution_id');
  });
});

describe('distinctStopRanks (Explore pass 8, D8)', () => {
  const link = (itinerary: number, location: number, monument: number, order: number | null) => ({
    itineraries_id: itinerary,
    monumentId: monument,
    locationId: location,
    mn_order: order,
    desc_types: null,
    explore_mn_desc: null,
    tr_mn_desc: null,
    vm_mn_desc: null,
  });

  it("numbers a location's tied ranks in legacy's order (rank, then monument id)", () => {
    // Itinerary 38, Guadiana: location 79 lists monuments 53 and 54 at rank 1.
    const ranks = distinctStopRanks([
      link(38, 162, 257, 1),
      link(38, 79, 54, 1),
      link(38, 79, 53, 1),
      link(38, 162, 258, 2),
    ]);
    expect(ranks.get('38:53')).toBe(1);
    expect(ranks.get('38:54')).toBe(2);
    expect(ranks.get('38:257')).toBe(1);
    expect(ranks.get('38:258')).toBe(2);
  });

  it('keeps the ranks as written where a location has no tie, ranks repeating across locations', () => {
    const ranks = distinctStopRanks([link(1, 10, 5, 3), link(1, 10, 6, 7), link(1, 11, 8, 3)]);
    expect([...ranks]).toEqual([
      ['1:5', 3],
      ['1:6', 7],
      ['1:8', 3],
    ]);
  });
});
