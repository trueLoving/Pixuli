import type { PluginUiHost } from '@pixuli/core/plugin-runtime';
import { Wand2 } from 'lucide-react';
import { imgLocale } from '../locales/keys';
import { matchImageKind } from '../match';
import { ImageDocumentView } from './ImageDocumentView';
import { ImageProcessPanel } from './ImageProcessPanel';

function matchImageUiInput(input: {
  name: string;
  mimeType?: string;
  kind?: string;
}): boolean {
  if (input.kind === 'image') return true;
  return matchImageKind({ name: input.name, mimeType: input.mimeType });
}

export function contributeImageUi(ui: PluginUiHost): void {
  ui.registerPreview({
    id: 'kind.image',
    priority: 10,
    match: matchImageUiInput,
    component: function ImageKindPreviewSlot({
      asset,
      src,
      variant,
    }: {
      asset: { name: string };
      src: string | null;
      localPath?: string | null;
      variant: 'inspector' | 'modal';
      t: (key: string) => string;
    }) {
      return (
        <ImageDocumentView assetName={asset.name} src={src} variant={variant} />
      );
    },
  });

  ui.registerThumbnail({
    id: 'kind.image',
    priority: 10,
    match: matchImageUiInput,
    capture: async url => url || null,
  });

  ui.registerKindAction({
    id: 'kind.image.process',
    order: 10,
    match: matchImageUiInput,
    labelKey: imgLocale('actionProcess'),
    titleKey: imgLocale('actionProcessHint'),
    icon: Wand2,
    selection: 'both',
    panel: 'process',
    placement: 'modal',
    resultKeys: {
      success: imgLocale('processSuccess'),
      partial: imgLocale('processPartial'),
      failed: imgLocale('processFailed'),
      emptyFailed: imgLocale('cropFailed'),
    },
    component: ImageProcessPanel,
  });
}

export function unregisterImageUi(ui: PluginUiHost): void {
  ui.unregisterPreview('kind.image');
  ui.unregisterThumbnail('kind.image');
  ui.unregisterKindAction('kind.image.process');
}
