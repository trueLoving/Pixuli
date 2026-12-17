import React from 'react';

/** 进夹懒拉取时的列表骨架 */
export function AssetLibraryPullPlaceholder(): React.ReactElement {
  return (
    <div className="folder-pull-placeholder" aria-hidden>
      <div className="folder-pull-placeholder-row" />
      <div className="folder-pull-placeholder-row" />
      <div className="folder-pull-placeholder-row" />
    </div>
  );
}
