import React from 'react';
import { BrandPixelMark } from '@/ui/brand/BrandPixelMark';

type Props = {
  t: (key: string) => string;
};

export function AssetLibraryLoadingState({ t }: Props): React.ReactElement {
  return (
    <div className="asset-library-loading" aria-busy="true">
      <BrandPixelMark variant="loading" size={72} />
      <p className="mt-3 text-sm text-gray-500">{t('image.library.loading')}</p>
    </div>
  );
}
