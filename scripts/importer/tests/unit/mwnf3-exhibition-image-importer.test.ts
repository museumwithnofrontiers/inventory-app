import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UnifiedTracker } from '../../src/core/tracker.js';
import type { ImportContext, ILegacyDatabase, ILogger } from '../../src/core/base-importer.js';
import type { IWriteStrategy } from '../../src/core/strategy.js';
import {
  Mwnf3ExhibitionImageImporter,
  portalImagePath,
} from '../../src/importers/phase-01/mwnf3-exhibition-image-importer.js';

const absolutism = {
  exhibition_id: 46,
  portal_image: 'database/exhibitions/46/portal_image/1.jpg',
};
const none = { exhibition_id: 2, portal_image: '' };
const orphan = { exhibition_id: 99, portal_image: 'database/exhibitions/99/portal_image/1.jpg' };

describe('portalImagePath', () => {
  it('keeps the path the row names, and nothing for an empty one', () => {
    expect(portalImagePath(absolutism)).toBe(absolutism.portal_image);
    expect(portalImagePath({ portal_image: '  ' })).toBeNull();
    expect(portalImagePath({ portal_image: null })).toBeNull();
  });
});

describe('Mwnf3ExhibitionImageImporter', () => {
  let context: ImportContext;
  let writeCollectionImage: ReturnType<typeof vi.fn>;
  let tagWrites: ReturnType<typeof vi.fn>;
  let attachTagsToCollectionImage: ReturnType<typeof vi.fn>;
  let imageExists: ReturnType<typeof vi.fn>;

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
    const tracker = new UnifiedTracker();
    tracker.set('mwnf3:exhibitions:46', 'exh-46', 'collection');

    const legacyDb: ILegacyDatabase = {
      query: vi.fn(async () => [absolutism, none, orphan]) as ILegacyDatabase['query'],
      execute: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    };

    writeCollectionImage = vi.fn(async () => 'image-1');
    tagWrites = vi.fn(
      async (data: { backward_compatibility: string }) => `tag:${data.backward_compatibility}`
    );
    attachTagsToCollectionImage = vi.fn();
    imageExists = vi.fn().mockResolvedValue(null);
    const strategy = {
      exists: vi.fn().mockResolvedValue(false),
      findByBackwardCompatibility: vi.fn(async (table: string) =>
        table === 'languages' ? 'eng' : null
      ),
      imageExists,
      writeCollectionImage,
      writeTag: tagWrites,
      attachTagsToCollectionImage,
    } as unknown as IWriteStrategy;

    context = { legacyDb, strategy, tracker, logger, dryRun: false };
  });

  it("writes the exhibition's portal image on its collection, tagged portal image", async () => {
    const result = await new Mwnf3ExhibitionImageImporter(context).import();

    expect(result.errors).toEqual([]);
    expect(result.imported).toBe(1);
    expect(writeCollectionImage).toHaveBeenCalledTimes(1);
    expect(writeCollectionImage).toHaveBeenCalledWith(
      expect.objectContaining({
        collection_id: 'exh-46',
        path: absolutism.portal_image,
        original_name: '1.jpg',
        mime_type: 'image/jpeg',
        size: 1,
        alt_text: null,
        extra: null,
      })
    );
    expect(tagWrites).toHaveBeenCalledTimes(1);
    expect(attachTagsToCollectionImage).toHaveBeenCalledTimes(1);
  });

  it('skips a row without an image, and warns for an exhibition with no collection', async () => {
    const result = await new Mwnf3ExhibitionImageImporter(context).import();

    expect(result.skipped).toBe(1);
    expect(result.warnings?.[0]).toContain('mwnf3:exhibitions:99');
  });

  it('skips an image already imported, on a non-wiped rerun', async () => {
    imageExists.mockResolvedValue('existing-image');

    const result = await new Mwnf3ExhibitionImageImporter(context).import();

    expect(writeCollectionImage).not.toHaveBeenCalled();
    expect(result.skipped).toBe(2);
  });
});
