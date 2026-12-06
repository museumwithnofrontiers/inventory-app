import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ExploreMonumentImporter } from '../../src/importers/phase-06/explore-monument-importer.js';
import { UnifiedTracker } from '../../src/core/tracker.js';
import type { ImportContext, ILegacyDatabase, ILogger } from '../../src/core/base-importer.js';
import type { IWriteStrategy } from '../../src/core/strategy.js';

describe('ExploreMonumentImporter', () => {
  let tracker: UnifiedTracker;
  let legacyDb: ILegacyDatabase;
  let strategy: IWriteStrategy;
  let context: ImportContext;
  let queryMock: ReturnType<typeof vi.fn>;
  let writeItemMock: ReturnType<typeof vi.fn>;
  let writeCollectionItemMock: ReturnType<typeof vi.fn>;
  let museumRows: Array<{ monumentId: number; museum_id: string; country: string }>;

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
    tracker.set('mwnf3_explore:location:2', 'location-collection-uuid', 'collection');
    tracker.set('mwnf3:monuments:IAM:eg:Mus01:5', 'canonical-item-uuid', 'item');
    tracker.setMetadata('default_language_id', 'eng');
    museumRows = [];

    queryMock = vi.fn(async (sql: string) => {
      if (sql.includes('FROM mwnf3_explore.exploremonument_museums')) {
        return museumRows;
      }

      if (sql.includes('FROM mwnf3_explore.exploremonument_vm')) {
        return [
          {
            monumentId: 123,
            REF_monuments_project_id: 'IAM',
            REF_monuments_country: 'eg',
            REF_monuments_institution_id: 'Mus01',
            REF_monuments_number: 5,
          },
        ];
      }

      if (sql.includes('FROM mwnf3_explore.exploremonument_tr')) {
        return [];
      }

      if (sql.includes('FROM mwnf3_explore.exploremonument_sh')) {
        return [];
      }

      if (sql.includes('FROM mwnf3_explore.exploremonumentext')) {
        return [
          {
            monumentId: 123,
            langId: 'en',
            name: 'Referenced monument',
          },
        ];
      }

      if (sql.includes('FROM mwnf3_explore.exploremonument')) {
        return [
          {
            monumentId: 123,
            locationId: 2,
            title: 'Referenced monument',
            geoCoordinates: null,
            zoom: null,
            special_monument: null,
            related_monument: null,
            countryId: 'eg',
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

    writeItemMock = vi.fn();
    writeCollectionItemMock = vi.fn().mockResolvedValue(undefined);

    strategy = {
      exists: vi.fn().mockResolvedValue(false),
      findByBackwardCompatibility: vi.fn().mockResolvedValue(null),
      writeItem: writeItemMock,
      writeCollectionItem: writeCollectionItemMock,
      getCollectionItemExtra: vi.fn().mockResolvedValue(null),
    } as unknown as IWriteStrategy;

    context = {
      legacyDb,
      strategy,
      tracker,
      logger,
      dryRun: false,
    };
  });

  it('reuses the canonical source item for referenced Explore monuments instead of creating a shell item', async () => {
    const importer = new ExploreMonumentImporter(context);
    const result = await importer.import();

    expect(writeItemMock).not.toHaveBeenCalled();
    expect(writeCollectionItemMock).toHaveBeenCalledWith({
      collection_id: 'location-collection-uuid',
      item_id: 'canonical-item-uuid',
      display_order: null,
      extra: { explore_monument_ids: [123] },
    });
    expect(result.success).toBe(true);
    expect(result.imported).toBe(1);
  });

  // Legacy lists a monument with no name rows of its own under the record it
  // references (1682, a Sharing History monument): the record brings its name.
  it('links a referenced monument that has no name of its own', async () => {
    const rows = queryMock.getMockImplementation() as (sql: string) => Promise<unknown>;
    queryMock.mockImplementation(async (sql: string) =>
      sql.includes('FROM mwnf3_explore.exploremonumentext') ? [] : rows(sql)
    );

    const result = await new ExploreMonumentImporter(context).import();

    expect(writeItemMock).not.toHaveBeenCalled();
    expect(writeCollectionItemMock).toHaveBeenCalledWith({
      collection_id: 'location-collection-uuid',
      item_id: 'canonical-item-uuid',
      display_order: null,
      extra: { explore_monument_ids: [123] },
    });
    expect(result.success).toBe(true);
    expect(result.imported).toBe(1);
  });

  // The reused record's own key says nothing of Explore, so the location
  // membership is where legacy's monument id survives; the upsert replaces
  // `extra`, so what the membership already holds is merged, not lost.
  it("keeps legacy's monument id on the membership, merged with what it already holds", async () => {
    vi.mocked(strategy.getCollectionItemExtra).mockResolvedValue({ explore_monument_ids: [456], note: 'kept' });

    await new ExploreMonumentImporter(context).import();

    expect(writeCollectionItemMock).toHaveBeenCalledWith({
      collection_id: 'location-collection-uuid',
      item_id: 'canonical-item-uuid',
      display_order: null,
      extra: { explore_monument_ids: [123, 456], note: 'kept' },
    });
  });

  // The reused record's position is its own database's, if any: Explore's
  // position of the monument survives on the membership too, by monument id.
  it("keeps legacy's position of the monument on the membership, next to another monument's", async () => {
    const rows = queryMock.getMockImplementation() as (sql: string) => Promise<unknown>;
    queryMock.mockImplementation(async (sql: string) => {
      const result = (await rows(sql)) as Array<Record<string, unknown>>;
      return sql.includes('FROM mwnf3_explore.exploremonument m')
        ? result.map((row) => ({ ...row, geoCoordinates: '39.8584, -4.0236', zoom: 17 }))
        : result;
    });
    vi.mocked(strategy.getCollectionItemExtra).mockResolvedValue({
      explore_monument_ids: [456],
      explore_geo: { '456': { latitude: 1, longitude: 2, map_zoom: null } },
    });

    await new ExploreMonumentImporter(context).import();

    expect(writeCollectionItemMock).toHaveBeenCalledWith({
      collection_id: 'location-collection-uuid',
      item_id: 'canonical-item-uuid',
      display_order: null,
      extra: {
        explore_monument_ids: [123, 456],
        explore_geo: {
          '123': { latitude: 39.8584, longitude: -4.0236, map_zoom: 17 },
          '456': { latitude: 1, longitude: 2, map_zoom: null },
        },
      },
    });
  });

  it('drops a position legacy no longer has', async () => {
    vi.mocked(strategy.getCollectionItemExtra).mockResolvedValue({
      explore_monument_ids: [123],
      explore_geo: { '123': { latitude: 1, longitude: 2, map_zoom: null } },
    });

    await new ExploreMonumentImporter(context).import();

    expect(writeCollectionItemMock).toHaveBeenCalledWith(
      expect.objectContaining({ extra: { explore_monument_ids: [123] } })
    );
  });

  // Legacy shows a monument that is a museum by the museum's own texts and
  // pictures: the membership keeps which museums, as their partner keys, in
  // the order legacy's query gives them.
  it('keeps the museums the monument is, by partner key, leaving out one not imported', async () => {
    tracker.set('mwnf3:museums:Mus01_A:pt', 'isl-museum-uuid', 'partner');
    tracker.set('mwnf3:museums:Mus13:pt', 'bar-museum-uuid', 'partner');
    museumRows = [
      { monumentId: 123, museum_id: 'Mus01_A', country: 'pt' },
      { monumentId: 123, museum_id: 'Mus13', country: 'pt' },
      { monumentId: 123, museum_id: 'Mus99', country: 'pt' },
    ];
    vi.mocked(strategy.getCollectionItemExtra).mockResolvedValue({
      explore_monument_ids: [456],
      explore_museums: { '456': ['mwnf3:museums:Mus02:pt'] },
    });

    await new ExploreMonumentImporter(context).import();

    expect(writeCollectionItemMock).toHaveBeenCalledWith({
      collection_id: 'location-collection-uuid',
      item_id: 'canonical-item-uuid',
      display_order: null,
      extra: {
        explore_monument_ids: [123, 456],
        explore_museums: {
          '123': ['mwnf3:museums:Mus01_A:pt', 'mwnf3:museums:Mus13:pt'],
          '456': ['mwnf3:museums:Mus02:pt'],
        },
      },
    });
    const museumQuery = queryMock.mock.calls
      .map(([sql]) => String(sql))
      .find((sql) => sql.includes('FROM mwnf3_explore.exploremonument_museums'));
    expect(museumQuery).toContain("FIELD(project_id, 'ISL', 'BAR', 'DGA')");
  });

  it('drops the museums legacy no longer has', async () => {
    vi.mocked(strategy.getCollectionItemExtra).mockResolvedValue({
      explore_monument_ids: [123],
      explore_museums: { '123': ['mwnf3:museums:Mus01_A:pt'] },
    });

    await new ExploreMonumentImporter(context).import();

    expect(writeCollectionItemMock).toHaveBeenCalledWith(
      expect.objectContaining({ extra: { explore_monument_ids: [123] } })
    );
  });

  /**
   * The dedup guard for #1593. A referenced monument reuses an existing
   * BAR/Travels/Sharing-History item whose `country_id` is authoritative —
   * the Explore-derived country ('eg' on this row) must never be written over
   * it. The guard is structural: the referenced path never writes an item at
   * all, and nothing else may start writing a country there.
   */
  it('never writes a country onto the item a referenced monument reuses', async () => {
    const importer = new ExploreMonumentImporter(context);
    await importer.import();

    expect(writeItemMock).not.toHaveBeenCalled();
    expect(writeCollectionItemMock).toHaveBeenCalledTimes(1);
    expect(writeCollectionItemMock.mock.calls[0]![0]).not.toHaveProperty('country_id');
  });

  // Monument 777 matches no cross-reference table → native creation path.
  const nativeMonumentQuery = async (sql: string) => {
    if (
      sql.includes('FROM mwnf3_explore.exploremonument_museums') ||
      sql.includes('FROM mwnf3_explore.exploremonument_vm') ||
      sql.includes('FROM mwnf3_explore.exploremonument_tr') ||
      sql.includes('FROM mwnf3_explore.exploremonument_sh')
    ) {
      return [];
    }
    if (sql.includes('FROM mwnf3_explore.exploremonumentext')) {
      return [{ monumentId: 777, langId: 'en', name: 'Native monument' }];
    }
    if (sql.includes('FROM mwnf3_explore.exploremonument')) {
      return [
        {
          monumentId: 777,
          locationId: 2,
          title: 'Native monument',
          geoCoordinates: null,
          zoom: null,
          special_monument: null,
          related_monument: null,
          countryId: 'in',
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
  };

  it('links a monument imported before the Explore id was kept, on a re-run', async () => {
    tracker.set('mwnf3_explore:monument:777', 'native-item-uuid', 'item');
    queryMock = vi.fn(nativeMonumentQuery);
    context = {
      ...context,
      legacyDb: { query: queryMock as ILegacyDatabase['query'], execute: vi.fn(), connect: vi.fn(), disconnect: vi.fn() },
    };

    const result = await new ExploreMonumentImporter(context).import();

    expect(writeItemMock).not.toHaveBeenCalled();
    expect(writeCollectionItemMock).toHaveBeenCalledWith({
      collection_id: 'location-collection-uuid',
      item_id: 'native-item-uuid',
      display_order: null,
      extra: { explore_monument_ids: [777] },
    });
    expect(result.skipped).toBe(1);
  });

  it('derives country_id from the joined location for a natively created monument', async () => {
    queryMock = vi.fn(nativeMonumentQuery);

    context = {
      ...context,
      legacyDb: {
        query: queryMock as ILegacyDatabase['query'],
        execute: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      },
    };
    writeItemMock.mockResolvedValue('native-item-uuid');

    const result = await new ExploreMonumentImporter(context).import();

    expect(writeItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        backward_compatibility: 'mwnf3_explore:monument:777',
        country_id: 'ind',
      })
    );
    expect(writeCollectionItemMock).toHaveBeenCalledWith(
      expect.objectContaining({ item_id: 'native-item-uuid', extra: { explore_monument_ids: [777] } })
    );
    expect(result.success).toBe(true);
  });

  it('writes period_from and period_to as the start and end years of a natively created monument (M16 G2 #2697)', async () => {
    queryMock = vi.fn(async (sql: string) => {
      if (sql.includes('period_from')) {
        return [{ monumentId: 777, langId: 'en', period_from: '1731', period_to: '1781' }];
      }
      return nativeMonumentQuery(sql);
    });
    context = {
      ...context,
      legacyDb: { query: queryMock as ILegacyDatabase['query'], execute: vi.fn(), connect: vi.fn(), disconnect: vi.fn() },
    };
    writeItemMock.mockResolvedValue('native-item-uuid');

    await new ExploreMonumentImporter(context).import();

    expect(writeItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        backward_compatibility: 'mwnf3_explore:monument:777',
        start_date: 1731,
        end_date: 1781,
      })
    );
  });

  it('never writes period years onto the item a referenced monument reuses', async () => {
    const baseQuery = queryMock.getMockImplementation() as (sql: string) => Promise<unknown[]>;
    queryMock.mockImplementation(async (sql: string) =>
      sql.includes('period_from')
        ? [{ monumentId: 123, langId: 'en', period_from: '1731', period_to: '1781' }]
        : baseQuery(sql)
    );

    await new ExploreMonumentImporter(context).import();

    expect(writeItemMock).not.toHaveBeenCalled();
    expect(logger.warning).toHaveBeenCalledWith(
      expect.stringContaining('mwnf3_explore:monument:123 resolves onto another record'),
      undefined
    );
  });

  it('joins the monument location so the legacy country code is available', async () => {
    await new ExploreMonumentImporter(context).import();

    const monumentCall = queryMock.mock.calls.find(
      (args: unknown[]) =>
        (args[0] as string).includes('FROM mwnf3_explore.exploremonument m') &&
        (args[0] as string).includes('LEFT JOIN mwnf3_explore.locations')
    );
    expect(monumentCall).toBeDefined();
    expect(monumentCall![0] as string).toContain('l.countryId');
  });

  it('logs info (not warning) when a monument resolves to multiple source candidates', async () => {
    // Monument 500 appears in both vm and travels tables → resolvedCandidates mode
    tracker.set('mwnf3:monuments:IAM:eg:Mus01:7', 'vm-candidate-uuid', 'item');
    tracker.set('mwnf3_travels:monument:IAM:pt:1:I:1:c', 'travels-candidate-uuid', 'item');

    queryMock = vi.fn(async (sql: string) => {
      if (sql.includes('FROM mwnf3_explore.exploremonument_museums')) return [];
      if (sql.includes('FROM mwnf3_explore.exploremonument_vm')) {
        return [
          {
            monumentId: 500,
            REF_monuments_project_id: 'IAM',
            REF_monuments_country: 'eg',
            REF_monuments_institution_id: 'Mus01',
            REF_monuments_number: 7,
          },
        ];
      }
      if (sql.includes('FROM mwnf3_explore.exploremonument_tr')) {
        return [
          {
            monumentId: 500,
            REF_tr_monuments_project_id: 'IAM',
            REF_tr_monuments_country: 'pt',
            REF_tr_monuments_itinerary_id: 'I',
            REF_tr_monuments_location_id: '1',
            REF_tr_monuments_number: 'c',
            REF_tr_monuments_trail_id: 1,
          },
        ];
      }
      if (sql.includes('FROM mwnf3_explore.exploremonument_sh')) return [];
      if (sql.includes('FROM mwnf3_explore.exploremonumentext')) {
        return [{ monumentId: 500, langId: 'en', name: 'Multi-candidate monument' }];
      }
      if (sql.includes('FROM mwnf3_explore.exploremonument')) {
        return [
          {
            monumentId: 500,
            locationId: 2,
            title: 'Multi-candidate monument',
            geoCoordinates: null,
            zoom: null,
            special_monument: null,
            related_monument: null,
            countryId: 'eg',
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

    context = {
      ...context,
      legacyDb: {
        query: queryMock as ILegacyDatabase['query'],
        execute: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      },
    };

    const importer = new ExploreMonumentImporter(context);
    await importer.import();

    // resolvedCandidates must NOT trigger a warning — it's expected multi-link behavior
    expect(logger.warning).not.toHaveBeenCalledWith(
      expect.stringContaining('resolves to multiple source items'),
      undefined
    );
    // But it should be logged at info level
    expect(logger.info).toHaveBeenCalledWith(
      expect.stringContaining('resolves to multiple source items')
    );
  });
});
describe('ExploreMonumentImporter: complexes (pass 10 M2)', () => {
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
  const monumentRow = {
    monumentId: 840,
    locationId: 42,
    title: 'Haram al-Sharif',
    geoCoordinates: '31.778116, 35.235993',
    zoom: 16,
    special_monument: 0,
    related_monument: '',
    countryId: 'pa',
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
  };
  const vm = (number: number) => ({
    monumentId: 840,
    REF_monuments_project_id: 'ISL',
    REF_monuments_country: 'pa',
    REF_monuments_institution_id: 'Mon01',
    REF_monuments_number: number,
  });
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('FROM mwnf3_explore.exploremonument_museums')) return [];
    if (sql.includes('FROM mwnf3_explore.exploremonument_vm')) return [vm(4), vm(3)];
    if (sql.includes('FROM mwnf3_explore.exploremonument_tr')) {
      return [
        {
          monumentId: 840,
          REF_tr_monuments_project_id: 'IAM',
          REF_tr_monuments_country: 'pa',
          REF_tr_monuments_itinerary_id: 'I',
          REF_tr_monuments_location_id: '1',
          REF_tr_monuments_number: 'c',
          REF_tr_monuments_trail_id: 1,
        },
      ];
    }
    if (sql.includes('FROM mwnf3_explore.exploremonument_sh')) return [];
    if (sql.includes('FROM mwnf3_explore.exploremonumentext')) {
      return sql.includes('period_from') ? [] : [{ monumentId: 840, langId: 'en', name: 'Haram al-Sharif' }];
    }
    if (sql.includes('FROM mwnf3_explore.exploremonument')) return [monumentRow];
    return [];
  });

  const setup = (ownItem: string | null) => {
    vi.clearAllMocks();
    const tracker = new UnifiedTracker();
    tracker.set('mwnf3_explore:context', 'explore-context-uuid', 'context');
    tracker.set('mwnf3_explore:location:42', 'haram-location', 'collection');
    tracker.set('mwnf3:monuments:ISL:pa:Mon01:3', 'aqsa-vm', 'item');
    tracker.set('mwnf3:monuments:ISL:pa:Mon01:4', 'dome-vm', 'item');
    tracker.set('mwnf3_travels:monument:IAM:pa:1:I:1:c', 'dome-tr', 'item');
    tracker.setMetadata('default_language_id', 'eng');
    if (ownItem) tracker.set('mwnf3_explore:monument:840', ownItem, 'item');
    const strategy = {
      exists: vi.fn().mockResolvedValue(false),
      findByBackwardCompatibility: vi.fn().mockResolvedValue(null),
      writeItem: vi.fn().mockResolvedValue('haram-own'),
      writeCollectionItem: vi.fn().mockResolvedValue(undefined),
      getCollectionItemExtra: vi.fn().mockResolvedValue(null),
      setItemParentIfUnset: vi.fn().mockResolvedValue(1),
    };
    const context: ImportContext = {
      legacyDb: { query: query as ILegacyDatabase['query'], execute: vi.fn(), connect: vi.fn(), disconnect: vi.fn() },
      strategy: strategy as unknown as IWriteStrategy,
      tracker,
      logger,
      dryRun: false,
    };
    return { strategy, tracker, context };
  };

  it("creates the complex's own item from legacy Explore's monument, places it, and makes the records its parts", async () => {
    const { strategy, tracker, context } = setup(null);
    const result = await new ExploreMonumentImporter(context).import();

    expect(result.success).toBe(true);
    expect(strategy.writeItem).toHaveBeenCalledTimes(1);
    expect(strategy.writeItem).toHaveBeenCalledWith(
      expect.objectContaining({
        backward_compatibility: 'mwnf3_explore:monument:840',
        internal_name: 'Haram al-Sharif',
        type: 'monument',
        latitude: 31.778116,
        longitude: 35.235993,
        map_zoom: 16,
        parent_id: null,
      })
    );
    // Parts in order: Virtual Museum by number, then Exhibition Trails.
    expect(strategy.setItemParentIfUnset.mock.calls).toEqual([
      ['aqsa-vm', 'haram-own', 1],
      ['dome-vm', 'haram-own', 2],
      ['dome-tr', 'haram-own', 3],
    ]);
    const placed = strategy.writeCollectionItem.mock.calls.map((c) => c[0].item_id);
    expect(placed).toEqual(['haram-own', 'dome-vm', 'aqsa-vm', 'dome-tr']);
    expect(strategy.writeCollectionItem).toHaveBeenCalledWith(
      expect.objectContaining({
        collection_id: 'haram-location',
        item_id: 'haram-own',
        extra: expect.objectContaining({ explore_monument_ids: [840] }),
      })
    );
    // The monument's own key names its own item, never a part.
    expect(tracker.getUuid('mwnf3_explore:monument:840', 'item')).toBe('haram-own');
  });

  it('creates nothing again on a rerun and keeps a part that has another parent, reported', async () => {
    const { strategy, context } = setup('haram-own');
    strategy.setItemParentIfUnset.mockResolvedValueOnce(0);
    await new ExploreMonumentImporter(context).import();

    expect(strategy.writeItem).not.toHaveBeenCalled();
    expect(strategy.setItemParentIfUnset).toHaveBeenCalledTimes(3);
    expect(logger.warning).toHaveBeenCalledWith(
      expect.stringContaining('part mwnf3:monuments:ISL:pa:Mon01:3 already has a parent'),
      undefined
    );
  });
});
