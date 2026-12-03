import React from 'react';
import { getPlatform } from '@/platforms/platform';
import { startPluginRuntime } from './runtime';
import { uiRegistry } from './uiRegistry';

/** 渲染 Feature 插件贡献的根级 Overlay（不按 pluginId 特判） */
export const PluginOverlaysHost: React.FC = () => {
  startPluginRuntime();
  const platform = getPlatform();
  const overlays = uiRegistry
    .listOverlays()
    .filter(
      overlay =>
        !overlay.platforms ||
        overlay.platforms.length === 0 ||
        overlay.platforms.includes(platform),
    );

  return (
    <>
      {overlays.map(overlay => {
        const Comp = overlay.component;
        return <Comp key={overlay.id} />;
      })}
    </>
  );
};
