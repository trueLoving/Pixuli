import { registerLanShareHandlers } from './lanShareService';
import { registerPluginHandlers } from './pluginsService';
import { registerSettingsHandlers } from './settingsService';
import { registerWorkspaceHandlers } from './workspaceService';

export function registerServiceHandlers() {
  registerWorkspaceHandlers();
  registerLanShareHandlers();
  registerPluginHandlers();
  registerSettingsHandlers();
}
