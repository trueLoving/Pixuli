import type { PluginUiHost } from '@pixuli/core/plugin-runtime';
import { graphLocale } from '../locales/keys';
import { GRAPH_ACTIVITY_VIEW_ID, graphManifest } from '../manifest';
import { GraphActivityView } from './GraphActivityView';
import { GraphSettingsPanel } from './GraphSettingsPanel';

const SETTINGS_ID = graphManifest.id;

function GraphIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <circle cx="6" cy="7" r="2.2" />
      <circle cx="18" cy="7" r="2.2" />
      <circle cx="12" cy="17" r="2.2" />
      <path d="M8 8.2 10.4 15.2" />
      <path d="M16 8.2 13.6 15.2" />
      <path d="M8.2 7h7.6" />
    </svg>
  );
}

export function contributeGraphUi(ui: PluginUiHost): void {
  ui.registerActivityView({
    id: GRAPH_ACTIVITY_VIEW_ID,
    pluginId: graphManifest.id,
    labelKey: graphLocale('title'),
    order: 34,
    icon: <GraphIcon />,
    component: GraphActivityView,
  });
  ui.registerSettingsSection({
    id: SETTINGS_ID,
    pluginId: graphManifest.id,
    labelKey: graphLocale('title'),
    platforms: ['desktop', 'mobile'],
    icon: <GraphIcon />,
    component: GraphSettingsPanel,
  });
}

export function unregisterGraphUi(ui: PluginUiHost): void {
  ui.unregisterActivityView(GRAPH_ACTIVITY_VIEW_ID);
  ui.unregisterSettingsSection(SETTINGS_ID);
}
