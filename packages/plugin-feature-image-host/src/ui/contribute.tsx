import { Image } from 'lucide-react';
import type { PluginUiHost } from '@pixuli/core/plugin-runtime';
import { imageHostLocale } from '../locales/keys';
import { IMAGE_HOST_ACTIVITY_VIEW_ID, imageHostManifest } from '../manifest';
import { ImageHostActivityView } from './ImageHostActivityView';

export function contributeImageHostUi(ui: PluginUiHost): void {
  ui.registerActivityView({
    id: IMAGE_HOST_ACTIVITY_VIEW_ID,
    pluginId: imageHostManifest.id,
    labelKey: imageHostLocale('title'),
    order: 40,
    icon: <Image size={22} aria-hidden />,
    component: ImageHostActivityView,
  });
}

export function unregisterImageHostUi(ui: PluginUiHost): void {
  ui.unregisterActivityView(IMAGE_HOST_ACTIVITY_VIEW_ID);
}
