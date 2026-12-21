export {
  WORKSPACE_SESSIONS_KIND,
  WORKSPACE_SESSIONS_SCHEMA_VERSION,
} from './types';
export type {
  LegacyWorkspacePersistV1,
  WorkspaceSessionCreateInput,
  WorkspaceSessionRecord,
  WorkspaceSessionsState,
} from './types';

export { createWorkspaceSessionId } from './id';
export { defaultWorkspaceSessionTitle } from './title';
export {
  activateWorkspaceSessionForRoot,
  createEmptyWorkspaceSessionsState,
  createWorkspaceSessionRecord,
  findWorkspaceSessionByRootPath,
  getActiveWorkspaceSession,
  patchWorkspaceSession,
  removeWorkspaceSession,
  setActiveWorkspaceSession,
  upsertWorkspaceSession,
} from './state';
export {
  ensureWorkspaceSessionsState,
  parseWorkspaceSessionsState,
} from './parse';
export {
  buildWorkspaceSessionsFile,
  parseWorkspaceSessionsFileText,
  stringifyWorkspaceSessionsFile,
  type WorkspaceSessionsFile,
} from './file';
export {
  migrateLegacyWorkspaceToSessions,
  workspaceSessionToLegacyPersist,
} from './migrate';
