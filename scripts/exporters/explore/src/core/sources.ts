/**
 * Where a record comes from, as Explore names it (pass 3). The rule is shared
 * since pass 8 (`scripts/exporters/shared/record-source.mjs`), so the global
 * search opens an Explore monument on the record Explore leads with.
 */
export {
  RECORD_SOURCES as SOURCE_ORDER,
  type RecordSource,
  recordSource,
} from '../../../shared/record-source.mjs'
