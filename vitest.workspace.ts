import { defineWorkspace } from 'vitest/config';

export default defineWorkspace([
  './packages/core/vitest.config.ts',
  './packages/plugin-storage-github/vitest.config.ts',
  './packages/plugin-storage-gitee/vitest.config.ts',
  './packages/plugin-kind-pdf/vitest.config.ts',
  './packages/plugin-kind-markdown/vitest.config.ts',
  './packages/plugin-kind-text/vitest.config.ts',
  './packages/plugin-kind-video/vitest.config.ts',
  './packages/plugin-kind-image/vitest.config.ts',
  './packages/plugin-feature-image-host/vitest.config.ts',
  './packages/plugin-feature-lan-share/vitest.config.ts',
  './packages/plugin-feature-operation-log/vitest.config.ts',
  './packages/plugin-ext-reader/vitest.config.ts',
  './packages/plugin-ext-notes/vitest.config.ts',
  './packages/plugin-ext-graph/vitest.config.ts',
  './examples/plugin-example-kind/vitest.config.ts',
  // app - jsdom 环境（含内联 UI）
  './app/vitest.config.ts',
  // 根目录测试 - node 环境（如果有）
  './vitest.config.ts',
]);
