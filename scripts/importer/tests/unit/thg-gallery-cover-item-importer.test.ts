import { describe, expect, it, vi } from 'vitest';

import {
  ThgGalleryCoverItemImporter,
  bannerItemBackwardCompatibility,
} from '../../src/importers/phase-10/thg-gallery-cover-item-importer.js';
import { UnifiedTracker } from '../../src/core/tracker.js';
import type { ImportContext, ILegacyDatabase, ILogger } from '../../src/core/base-importer.js';
import type { IWriteStrategy } from '../../src/core/strategy.js';

describe('bannerItemBackwardCompatibility (legacy thg_gallery.banner_item)', () => {
  it('turns an mwnf3 object or monument key into its item key', () => {
    expect(bannerItemBackwardCompatibility('mwnf#obj#EPM;at;Mus22;51')).toBe(
      'mwnf3:objects:EPM:at:Mus22:51'
    );
    expect(bannerItemBackwardCompatibility('mwnf#mon#ISL;ma;Mon01;1')).toBe(
      'mwnf3:monuments:ISL:ma:Mon01:1'
    );
  });

  it('lowercases a Sharing History key, which names no partner', () => {
    expect(bannerItemBackwardCompatibility('sh#obj#AWE;uk;107')).toBe(
      'mwnf3_sharing_history:sh_objects:awe:uk:107'
    );
  });

  it('rejects a key of another shape', () => {
    expect(bannerItemBackwardCompatibility(null)).toBeNull();
    expect(bannerItemBackwardCompatibility('mwnf#obj#EPM;at;Mus22')).toBeNull();
    expect(bannerItemBackwardCompatibility('mwnf#pic#EPM;at;Mus22;51')).toBeNull();
    expect(bannerItemBackwardCompatibility('thematic_gallery/banner.jpg')).toBeNull();
  });
});

describe('ThgGalleryCoverItemImporter', () => {
  it('sets the cover of each gallery whose banner item resolves, and reports the others', async () => {
    const setCover = vi.fn();
    const strategy = {
      setCollectionCoverItem: setCover,
      findByBackwardCompatibility: vi.fn().mockResolvedValue(null),
    };
    const tracker = new UnifiedTracker();
    tracker.set('mwnf3_thematic_gallery:thg_gallery:4', 'gallery-4', 'collection');
    tracker.set('mwnf3_thematic_gallery:thg_gallery:5', 'gallery-5', 'collection');
    tracker.set('mwnf3:objects:EPM:at:Mus22:51', 'item-a', 'item');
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
        query: vi.fn().mockResolvedValue([
          { gallery_id: 4, banner_item: 'mwnf#obj#EPM;at;Mus22;51' },
          { gallery_id: 5, banner_item: 'sh#obj#AWE;uk;107' },
        ]),
        execute: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as ILegacyDatabase,
      strategy: strategy as unknown as IWriteStrategy,
      tracker,
      logger,
      dryRun: false,
    };

    const result = await new ThgGalleryCoverItemImporter(context).import();

    expect(result.success).toBe(true);
    expect(setCover.mock.calls).toEqual([['gallery-4', 'item-a']]);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.warnings).toEqual(['Gallery 5: banner item sh#obj#AWE;uk;107 not found']);
  });
});
