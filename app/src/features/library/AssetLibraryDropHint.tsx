import React from 'react';

type Props = {
  t: (key: string) => string;
};

export function AssetLibraryDropHint({ t }: Props): React.ReactElement {
  return (
    <div className="asset-library-drop-hint" aria-hidden>
      {t('image.upload.dragActive')}
    </div>
  );
}
