import schema from '../../shared/gallery-document.cjs';
import { migrateDraft } from './migrate-draft.js';

/** Explicit validated server/tool upgrade; publication reads never call this. */
export function migrateDocument(input) {
  return schema.validateDocument(migrateDraft(schema.validateDocument(input)));
}
