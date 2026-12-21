import { registerLanServerHandlers } from './lanServerService';
import { registerPluginHandlers } from './pluginsService';
import { registerSettingsHandlers } from './settingsService';
import { registerSourcesHandlers } from './sourcesService';
import { registerWorkspaceHandlers } from './workspaceService';

export function registerServiceHandlers() {
  registerWorkspaceHandlers();
  registerLanServerHandlers();
  registerPluginHandlers();
  registerSettingsHandlers();
  registerSourcesHandlers();
}
