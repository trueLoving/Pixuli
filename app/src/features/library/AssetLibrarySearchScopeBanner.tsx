import React from 'react';
import type { LibrarySearchConfig } from './librarySearchTypes';

type Props = {
  search: LibrarySearchConfig;
  t: (key: string) => string;
};

/** 搜索范围提示条（全库 / 当前文件夹） */
export function AssetLibrarySearchScopeBanner({
  search,
  t,
}: Props): React.ReactElement | null {
  if (!search.searchQuery || !search.canSearchInAll) {
    return null;
  }
  return (
    <div
      className="asset-library-search-scope"
      role="status"
      aria-live="polite"
    >
      <span>
        {search.searchScope === 'workspace'
          ? t('image.library.searchScopeAll')
          : t('image.library.searchScopeFolder')}
      </span>
      {search.searchScope === 'workspace' && search.onSearchInFolder ? (
        <button
          type="button"
          className="asset-library-search-scope-btn"
          onClick={search.onSearchInFolder}
        >
          {t('image.library.searchInFolder')}
        </button>
      ) : null}
    </div>
  );
}
