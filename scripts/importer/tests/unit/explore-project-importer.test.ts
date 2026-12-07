import { describe, expect, it, vi } from 'vitest';

import {
  EXPLORE_PROJECT_KEY,
  ExploreProjectImporter,
} from '../../src/importers/phase-06/explore-project-importer.js';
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

function makeContext(tracker: UnifiedTracker, strategy: Partial<IWriteStrategy>) {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => [
    { lang_id: 'en', value: 'EXPLORE with MWNF' },
    { lang_id: 'es', value: 'Explorar con MWNF' },
    { lang_id: 'fr', value: ' ' },
  ]);
  const legacyDb: ILegacyDatabase = {
    query: query as unknown as ILegacyDatabase['query'],
    execute: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const context: ImportContext = {
    legacyDb,
    strategy: {
      exists: vi.fn().mockResolvedValue(false),
      findByBackwardCompatibility: vi.fn().mockResolvedValue(null),
      ...strategy,
    } as unknown as IWriteStrategy,
    tracker,
    logger,
    dryRun: false,
  };
  return { context, query };
}

describe('ExploreProjectImporter', () => {
  it("creates the project legacy lacks on the Explore context, named by legacy's own word", async () => {
    const tracker = new UnifiedTracker();
    tracker.set('mwnf3_explore:context', 'ctx-explore', 'context');
    tracker.set('en', 'eng', 'language');
    tracker.set('es', 'spa', 'language');
    tracker.setMetadata('default_language_id', 'eng');
    const writeProject = vi.fn().mockResolvedValue('project-explore');
    const writeProjectTranslation = vi.fn();
    const { context, query } = makeContext(tracker, { writeProject, writeProjectTranslation });

    const result = await new ExploreProjectImporter(context).import();

    expect(result.errors).toEqual([]);
    expect(query.mock.calls[0]![1]).toEqual([12, 'explore_mwnf']);
    expect(writeProject).toHaveBeenCalledWith({
      internal_name: 'Explore',
      backward_compatibility: EXPLORE_PROJECT_KEY,
      context_id: 'ctx-explore',
      language_id: 'eng',
      launch_date: null,
    });
    expect(writeProjectTranslation.mock.calls.map((c) => [c[0].language_id, c[0].name])).toEqual([
      ['eng', 'EXPLORE with MWNF'],
      ['spa', 'Explorar con MWNF'],
    ]);
    expect(tracker.getUuid(EXPLORE_PROJECT_KEY, 'project')).toBe('project-explore');
  });

  it('writes nothing when the project exists', async () => {
    const tracker = new UnifiedTracker();
    tracker.set(EXPLORE_PROJECT_KEY, 'project-explore', 'project');
    const writeProject = vi.fn();
    const { context } = makeContext(tracker, { writeProject });
    const result = await new ExploreProjectImporter(context).import();
    expect(result.skipped).toBe(1);
    expect(writeProject).not.toHaveBeenCalled();
  });
});
