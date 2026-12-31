# 应用内 UI（`app/src/ui`）

三端共用的薄 DOM UI 层，从 `@/ui` 导入：

- **primitives**（Search、Toaster、ContentFeedback…）
- **brand**（`BrandPixelMark`）
- hooks / toast / keyboard manager（`ui/utils/keyboardShortcuts`）

复合业务 UI 在 owning feature / layout / 插件包：

| 模块                                             | 位置                                         |
| ------------------------------------------------ | -------------------------------------------- |
| 资源库工作区 / 上传 / EmptyState / SearchContext | `features/library`（`LibraryWorkbench`）     |
| 编辑 / 预览 Modal                                | `features/inspector`                         |
| 设置 Activity、连接向导、插件管理                | `features/settings`                          |
| 图片处理（`kind.action` / process）              | `@pixuli/kind-image`                         |
| Markdown 预览 / 轻量编辑                         | `@pixuli/kind-markdown`                      |
| 工作区 / 同步台 / 管理工作区                     | `features/workspace`                         |
| 局域网 / 图床 / 操作日志 / 第三方插件 UI         | 各 `plugin-feature-*` / `plugin-ext-*` 包    |
| 启动 splash                                      | `boot/loading`（文案来自 `i18n/brand.json`） |
| 活动栏 / 工作区壳                                | `layouts/`                                   |

壳层与路由见 [../README.md](../README.md)（`/library`）。

文案 SSOT：`app/src/i18n/locales`（域 JSON）；preloading 等壳层用 `brand`
domain。插件文案在各包内。

## 边界

- 可依赖 `@pixuli/core`（类型、工具）
- **禁止**依赖 `@pixuli/storage-*` 与 `src/storage/providers`（ESLint）
- **core / provider 禁止**依赖本目录
- Kind / Feature 预览 UI 经包 `/ui` 导出，由 `plugins/uiRegistry` 挂载

应用级快捷键绑定（依赖 i18n）在 `hooks/keyboardShortcuts.ts`，不在本目录。
