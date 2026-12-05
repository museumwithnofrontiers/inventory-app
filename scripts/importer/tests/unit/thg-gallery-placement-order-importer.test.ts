import { describe, expect, it, vi } from 'vitest';

import {
  ThgGalleryPlacementOrderImporter,
  legacyRecordOrder,
} from '../../src/importers/phase-10/thg-gallery-placement-order-importer.js';
import { UnifiedTracker } from '../../src/core/tracker.js';
import type { ImportContext, ILegacyDatabase, ILogger } from '../../src/core/base-importer.js';
import type { IWriteStrategy } from '../../src/core/strategy.js';

describe('legacyRecordOrder (MySQL primary-key order of a legacy record)', () => {
  it('compares numbers as numbers', () => {
    expect(
      legacyRecordOrder('mwnf3:objects:ISL:jo:Mus01:9', 'mwnf3:objects:ISL:jo:Mus01:10')
    ).toBeLessThan(0);
  });

  it('compares text as utf8mb3_general_ci does: case aside, "_" after letters', () => {
    expect(legacyRecordOrder('mwnf3:objects:isl:jo:Mus01:1', 'mwnf3:objects:ISL:jo:Mus01:1')).toBe(
      0
    );
    expect(
      legacyRecordOrder('mwnf3:objects:ISL:jo:Mus01_H:1', 'mwnf3:objects:ISL:jo:Mus01A:1')
    ).toBeGreaterThan(0);
    expect(
      legacyRecordOrder('mwnf3:objects:ISL:jo:Mus01:1', 'mwnf3:objects:ISL:jo:Mus01_H:1')
    ).toBeLessThan(0);
  });

  it('puts a record without a key last', () => {
    expect(legacyRecordOrder(null, 'mwnf3:objects:ISL:jo:Mus01:1')).toBeGreaterThan(0);
    expect(legacyRecordOrder('mwnf3:objects:ISL:jo:Mus01:1', null)).toBeLessThan(0);
  });
});

describe('ThgGalleryPlacementOrderImporter', () => {
  it("numbers every gallery's placements from 1 in legacy record order", async () => {
    const set = vi.fn();
    const strategy = {
      findChildCollectionIds: vi.fn().mockResolvedValue(['gallery-1']),
      findCollectionItemKeys: vi.fn().mockResolvedValue([
        { item_id: 'c', backward_compatibility: 'mwnf3:objects:ISL:jo:Mus01:10' },
        { item_id: 'a', backward_compatibility: 'mwnf3:objects:ISL:jo:Mus01:9' },
        { item_id: 'b', backward_compatibility: null },
      ]),
      setCollectionItemDisplayOrder: set,
    };
    const tracker = new UnifiedTracker();
    tracker.set('mwnf3_thematic_gallery:galleries_root', 'root-uuid', 'collection');
    const logger = {
      info: vi.fn(),
      warning: vi.fn(),
      skip: vi.fn(),
      error: vi.fn(),
      exception: vi.fn(),
      showProgress: vi.fn(),
      showSkipped: vi.fn(),
      showError: vi.fn(),
      showSummary: vi.fn(),
    } as unknown as ILogger;
    const context: ImportContext = {
      legacyDb: {
        query: vi.fn(),
        execute: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as ILegacyDatabase,
      strategy: strategy as unknown as IWriteStrategy,
      tracker,
      logger,
      dryRun: false,
    };
    const importer = new ThgGalleryPlacementOrderImporter(context);

    const result = await importer.import();

    expect(result.success).toBe(true);
    expect(strategy.findChildCollectionIds).toHaveBeenCalledWith('root-uuid', 'gallery');
    expect(set.mock.calls).toEqual([
      ['gallery-1', 'a', 1],
      ['gallery-1', 'c', 2],
      ['gallery-1', 'b', 3],
    ]);
  });
});
