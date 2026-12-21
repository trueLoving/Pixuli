import { registerLanServerHandlers } from './lanServerService';
import { registerPluginHandlers } from './pluginsService';
import { registerSettingsHandlers } from './settingsService';
import { registerSourcesHandlers } from './sourcesService';
import { registerWorkspaceHandlers } from './workspaceService';
import { registerWorkspaceSessionsHandlers } from './workspaceSessionsService';

export function registerServiceHandlers() {
  registerWorkspaceHandlers();
  registerLanServerHandlers();
  registerPluginHandlers();
  registerSettingsHandlers();
  registerSourcesHandlers();
  registerWorkspaceSessionsHandlers();
}
