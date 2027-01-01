# Pixuli — AI Agent Guide

协作者与 Cursor / Copilot 等助手的仓库级上下文。用户文档见
[docs/](docs/README.md)。

## 产品底线（不可破坏）

| 项       | 约定                                                                                |
| -------- | ----------------------------------------------------------------------------------- |
| 三端     | Web · Desktop · Capacitor Android，共用 `app`                                       |
| 存储     | GitHub / Gitee 经 `StorageProvider`；无官方 Server                                  |
| UI       | 共用 `app`（含 `src/ui`）                                                           |
| 分层     | features/stores · 薄 ui · layouts/platforms/boot；**core/provider 禁止依赖 ui**     |
| 库内操作 | 仅本机；Library 不放外链与 AI 占位；同步与复制链接分离；处理结果写回库且不自动 push |

进度：[PLANS.md](PLANS.md) ·
Issues。决策：[DECISIONS.md](DECISIONS.md)。产品/架构：[docs/product.md](docs/product.md)
· [docs/architecture.md](docs/architecture.md)。

## Monorepo

```text
app/          Web + Desktop + Mobile
website/      官网（pnpm dev:website → :5510）
examples/     示例与演示（如 plugin-example-kind）
packages/core/          # 含 workspace-session（页签前置数据模型）
packages/plugin-storage-github/
packages/plugin-storage-gitee/
packages/plugin-kind-pdf/      → @pixuli/kind-pdf
packages/plugin-kind-markdown/ → @pixuli/kind-markdown
packages/plugin-kind-text/     → @pixuli/kind-text
packages/plugin-kind-video/    → @pixuli/kind-video
packages/plugin-kind-image/    → @pixuli/kind-image
packages/plugin-feature-lan-share/ → @pixuli/feature-lan-share
packages/plugin-feature-image-host/ → @pixuli/feature-image-host
packages/plugin-feature-operation-log/ → @pixuli/feature-operation-log
packages/plugin-ext-reader/ → @pixuli/ext-reader（外部安装，仅 Desktop / Mobile）
packages/plugin-ext-notes/ → @pixuli/ext-notes（外部安装，仅 Desktop / Mobile）
packages/plugin-ext-graph/ → @pixuli/ext-graph（外部安装，仅 Desktop / Mobile）
```

连接 UI：`@pixuli/storage-github/ui`、`@pixuli/storage-gitee/ui`（各自维护，无共享 git-ui 包）。

常用：`pnpm test` · `pnpm ci` · `pnpm dev:web` · `pnpm dev:desktop` ·
`pnpm dev:android` · `pnpm build:web`

`@pixuli/core` 与 `storage-*` / `kind-*` / `feature-*` 的 `exports` 直指
`src`，不必先 `build:packages`。

## 插件运行时

- 契约：`@pixuli/core/plugin-runtime`（Manifest / onload·onunload / enable）
- 启动：`app/src/plugins/runtime.ts`（Builtin + Desk/Mobile external
  Loader；设置内插件管理）
- UI 槽位：`app/src/plugins/uiRegistry` + `contribute*`（preview / thumbnail /
  editor / process / settings / command / overlay / Activity；core 无 React）
- Feature：`@pixuli/feature-lan-share`（Activity / command / overlay / host；经
  `PluginApi.app`；`manifest.platforms`
  自声明）；`@pixuli/feature-image-host`（Activity；官方可选，默认关；经
  `app.resolvePublicUrl` / `app.copyText`
  复制已同步图片链接）；`@pixuli/feature-operation-log`（Activity；经
  `PLUGIN_EVENT.operationLogAdd` 写入 / `app.downloadTextFile` 导出）
- 外部阅读：`@pixuli/ext-reader`（Activity；库内 PDF 阅读，自维护 pdfjs；仅 Desktop
  / Mobile）
- 外部笔记：`@pixuli/ext-notes`（Activity；工作区 Markdown 笔记；仅 Desktop /
  Mobile）
- 外部图谱：`@pixuli/ext-graph`（Activity；宿主只挂页面，节点与关系由插件实现；仅Desktop
  / Mobile）
- 激活存储：`storageType` + `storageConfig`（非 github/gitee 双轨）
- 说明：[docs/plugins-runtime.md](docs/plugins-runtime.md)

## 存储插件

- 经 Runtime 注册；对外仍 `app/src/storage/registry.ts`
- 创建：`storageRegistry.create(pluginId, ctx)`
- 契约：`@pixuli/core/plugins`
- Skill：[.cursor/skills/storage-provider](.cursor/skills/storage-provider/SKILL.md)

## 文件 Kind 插件

- 与 Storage 正交；经 Runtime 注册（`app/src/kinds/registry.ts`）
- 契约：`@pixuli/core/kinds`
- Kind：`@pixuli/kind-image` / `kind-pdf` / `kind-markdown` / `kind-text` /
  `kind-video`；UI 在 onload 经 `PluginApi.ui` 贡献
- 用户安装插件（D2.9）：仅 Desktop +
  Mobile；**Web 禁止**。Desktop：`userData/plugins` +
  `registerExternal`；Mobile：`Directory.Data/plugins` + `registerExternal`
- 外部插件示例（Desk+Mobile 同一 `plugin/`）：`examples/plugin-example-kind/`
- 无 Kind 预览贡献时降级下载打开（`builtin.other`）

## 代码约束

- 默认 TypeScript（`.ts` / `.tsx`）
- 最小 diff；只改任务相关文件
- 完成功能后：`pnpm test`；涉及 Web 构建时考虑 `pnpm build:web`
- REF Issue：标题含编号；关闭用 `Fixes #n`；薄更新 [PLANS.md](PLANS.md)

## Cursor

Rules：`.cursor/rules/`（monorepo / storage-plugin / electron-desktop）。  
Skills：storage-provider · ref-issue-pr。
