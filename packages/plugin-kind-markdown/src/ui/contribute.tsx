import type { PluginUiHost } from '@pixuli/core/plugin-runtime';
import { mdLocale } from '../locales/keys';
import { matchMarkdownKind } from '../match';
import type { DocumentReadFile } from '../documentText';
import { MarkdownDocumentView } from './MarkdownDocumentView';
import { MarkdownEditorPanel } from './MarkdownEditorPanel';

export type ContributeMarkdownUiOptions = {
  readFile?: DocumentReadFile;
  isLocalAvailable?: () => boolean;
};

function matchMarkdownUiInput(input: {
  name: string;
  mimeType?: string;
  kind?: string;
}): boolean {
  if (input.kind === 'markdown') return true;
  return matchMarkdownKind({ name: input.name, mimeType: input.mimeType });
}

export function contributeMarkdownUi(
  ui: PluginUiHost,
  options: ContributeMarkdownUiOptions = {},
): void {
  const { readFile, isLocalAvailable } = options;

  ui.registerPreview({
    id: 'kind.markdown',
    priority: 10,
    match: matchMarkdownUiInput,
    component: function MarkdownKindPreviewSlot({
      src,
      localPath,
      variant,
      t,
    }: {
      asset: { name: string };
      src: string | null;
      localPath?: string | null;
      variant: 'inspector' | 'modal';
      t: (key: string) => string;
    }) {
      return (
        <MarkdownDocumentView
          src={src}
          localPath={localPath}
          variant={variant}
          readFile={readFile}
          isLocalAvailable={isLocalAvailable}
          loadingLabel={t(mdLocale('loading'))}
          errorLabel={t(mdLocale('loadFailed'))}
          inspectorHintLabel={t(mdLocale('inspectorHint'))}
        />
      );
    },
  });

  ui.registerKindAction({
    id: 'kind.markdown.edit',
    order: 10,
    match: matchMarkdownUiInput,
    labelKey: mdLocale('actionEditContent'),
    titleKey: mdLocale('actionEditContentHint'),
    selection: 'single',
    panel: 'editor',
    placement: 'modal',
    savedMessageKey: mdLocale('saveSuccess'),
    component: MarkdownEditorPanel,
  });
}

export function unregisterMarkdownUi(ui: PluginUiHost): void {
  ui.unregisterPreview('kind.markdown');
  ui.unregisterKindAction('kind.markdown.edit');
}
