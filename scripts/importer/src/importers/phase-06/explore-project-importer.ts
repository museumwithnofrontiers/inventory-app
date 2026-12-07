/**
 * Explore Project Importer (pass 11, decided 2026-12-07)
 *
 * Legacy has no project row for Explore: its monuments and their pictures
 * belonged to no project, where every other site's records have one. This
 * importer creates the one project legacy lacks, a synthetic record keyed
 * `mwnf3_explore:project`:
 *
 * - internal_name "Explore", like the other projects' names;
 * - its context is the Explore context, so it is joined to Explore's root
 *   collection (`mwnf3_explore:root`) the way every project is joined to its
 *   root: the parentless collection of its context;
 * - its name per language is what legacy's Explore calls itself, its
 *   dictionary word `explore_mwnf` ("EXPLORE with MWNF"), in every language
 *   the dictionary has it, as the root collection's title is. No description,
 *   no URL, no launch date: legacy has none.
 *
 * ExploreMonumentImporter and ExploreMonumentPictureImporter set it as the
 * project of the records they write.
 *
 * Dependencies: ExploreRootCollectionsImporter (the context and the root), languages.
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import { EXPLORE_DICTIONARY_GROUP } from './explore-root-collections-importer.js';

export const EXPLORE_PROJECT_KEY = 'mwnf3_explore:project';
export const EXPLORE_PROJECT_NAME = 'Explore';
/** The dictionary word legacy's Explore names itself with. */
export const EXPLORE_PROJECT_WORD = 'explore_mwnf';

interface DictionaryWord {
  lang_id: string;
  value: string | null;
}

export class ExploreProjectImporter extends BaseImporter {
  getName(): string {
    return 'ExploreProjectImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();
    try {
      if (await this.entityExistsAsync(EXPLORE_PROJECT_KEY, 'project')) {
        this.logInfo(`Project ${EXPLORE_PROJECT_NAME} already exists, skipping`);
        result.skipped++;
        this.showSkipped();
        return result;
      }
      const contextId = await this.getEntityUuidAsync('mwnf3_explore:context', 'context');
      if (!contextId) {
        throw new Error(
          'Explore context not found (mwnf3_explore:context). Run ExploreContextImporter first.'
        );
      }
      const languageId = await this.getDefaultLanguageIdAsync();

      const words = await this.context.legacyDb.query<DictionaryWord>(
        `SELECT lang_id, value
         FROM mwnf3_explore.translation
         WHERE group_id = ? AND word_id = ?
         ORDER BY lang_id`,
        [EXPLORE_DICTIONARY_GROUP, EXPLORE_PROJECT_WORD]
      );
      const names: Array<{ languageId: string; name: string }> = [];
      for (const word of words) {
        const name = word.value?.trim() ?? '';
        if (name === '') continue;
        const id = await this.getLanguageIdByLegacyCodeAsync(word.lang_id);
        if (!id) {
          this.logWarning(
            `Unknown language code '${word.lang_id}' for ${EXPLORE_PROJECT_WORD}, skipping`
          );
          continue;
        }
        names.push({ languageId: id, name });
      }

      this.collectSample(
        'explore_project',
        { internal_name: EXPLORE_PROJECT_NAME, backward_compatibility: EXPLORE_PROJECT_KEY, names },
        'success'
      );

      if (this.isDryRun || this.isSampleOnlyMode) {
        this.registerEntity('', EXPLORE_PROJECT_KEY, 'project');
        result.imported++;
        this.showProgress();
        return result;
      }

      const projectId = await this.context.strategy.writeProject({
        internal_name: EXPLORE_PROJECT_NAME,
        backward_compatibility: EXPLORE_PROJECT_KEY,
        context_id: contextId,
        language_id: languageId,
        launch_date: null,
      });
      this.registerEntity(projectId, EXPLORE_PROJECT_KEY, 'project');
      for (const { languageId: id, name } of names) {
        await this.context.strategy.writeProjectTranslation({
          project_id: projectId,
          language_id: id,
          context_id: contextId,
          name,
        });
      }
      this.logInfo(
        `Created project ${EXPLORE_PROJECT_NAME} (${projectId}), ${names.length} name(s)`
      );
      result.imported++;
      this.showProgress();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.errors.push(`Error creating the Explore project: ${message}`);
      this.logError('ExploreProjectImporter', message);
      this.showError();
    }
    result.success = result.errors.length === 0;
    return result;
  }
}
