import { registerLanServerHandlers } from './lanServerService';
import { registerPluginHandlers } from './pluginsService';
import { registerSettingsHandlers } from './settingsService';
import { registerSourcesHandlers } from './sourcesService';
import { registerWorkspaceHandlers } from './workspaceService';
import { registerWorkspaceModeHandlers } from './workspaceModeService';
import { registerWorkspaceSessionsHandlers } from './workspaceSessionsService';
import { registerWorkspaceViewsHandlers } from './workspaceViewsService';

export function registerServiceHandlers() {
  registerWorkspaceHandlers();
  registerLanServerHandlers();
  registerPluginHandlers();
  registerSettingsHandlers();
  registerSourcesHandlers();
  registerWorkspaceSessionsHandlers();
  registerWorkspaceViewsHandlers();
  registerWorkspaceModeHandlers();
}
