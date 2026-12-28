import { BookOpen } from 'lucide-react';
import type { PluginUiHost } from '@pixuli/core/plugin-runtime';
import { readerLocale } from '../locales/keys';
import { READER_ACTIVITY_VIEW_ID, readerManifest } from '../manifest';
import { ReaderActivityView } from './ReaderActivityView';

export function contributeReaderUi(ui: PluginUiHost): void {
  ui.registerActivityView({
    id: READER_ACTIVITY_VIEW_ID,
    pluginId: readerManifest.id,
    labelKey: readerLocale('title'),
    order: 32,
    icon: <BookOpen size={22} aria-hidden />,
    component: ReaderActivityView,
  });
}

export function unregisterReaderUi(ui: PluginUiHost): void {
  ui.unregisterActivityView(READER_ACTIVITY_VIEW_ID);
}
