# Pixuli 架构说明

> 技术总览。产品规则见 [product.md](./product.md)；配置分层见
> [configuration.md](./configuration.md)；工程脚本见
> [app/README.md](../app/README.md)。

---

## 1. 原则

| 项       | 约定                                                                                           |
| -------- | ---------------------------------------------------------------------------------------------- |
| 三端     | Web + Desktop + Capacitor Android，共用 `app`                                                  |
| 存储     | `StorageProvider` + `@pixuli/storage-*`；**无官方 Server**                                     |
| 文件类型 | `KindHandler` + `@pixuli/kind-*`（与存储正交）                                                 |
| 本地优先 | LocalVault 为 SSOT；同步显式触发                                                               |
| 包边界   | `core` / `storage-*` / `kind-*` / `feature-*` **禁止**依赖 `app/src/ui`；kind 预览可经包 `/ui` |
| 语言     | 业务默认 TypeScript                                                                            |

---

## 2. 分层

```text
用户：Web / Desktop / Capacitor
        │
        ▼
┌────────────── app ──────────────┐
│ layouts · features · stores · ui │
│ platforms/* · storage/ · kinds/  │
└────┬──────────┬──────────┬──────┘
     ▼          ▼          ▼
 @pixuli/core  storage-*  kind-*  feature-*
 Vault·Sync    github/gitee  pdf…
 plugins/kinds （core）     引擎+/ui
```

| 层         | 职责                                                                            |
| ---------- | ------------------------------------------------------------------------------- |
| app        | 路由、状态、壳、工作区适配、注册 storage/kind/feature、UI                       |
| core       | 类型、Registry、LocalVault / Sync / Kind 契约、平台抽象                         |
| storage-\* | 云 API、sync、`buildPublicUrl`；无 React                                        |
| kind-\*    | 文件类型（识别、预览；可选 editor/process `/ui`）                               |
| feature-\* | 可选增强（局域网、图床、操作日志等）；经 settings/command/overlay/Activity 贡献 |

UI 分层：L1 `features/`+`stores/` · L2 薄 `src/ui` · L3
`layouts/`+`platforms/`+`boot/`。

---

## 3. 数据流

1. **浏览**：读本地 Vault 索引 → 当前文件夹浅层列表（虚拟窗口）。
2. **库内增删改 / 处理**：只写本地；`syncState: local-only` 等，不自动 enqueue
   push。
3. **同步**：用户触发 SyncEngine → Provider pull /
   push；不锁库。推送前若远端 sync-tree
   revision 相对本地已前进，则拒绝推送并要求先拉取。
4. **本地检查点**：同步成功后写入
   `.pixuli/checkpoints/latest`（永不同步，只留最近一次）；同步台（Activity）可恢复整库到该时间点。
5. **外链**：已同步资源用 `publicUrl` / `buildPublicUrl`；与同步分离。

Token 与连接配置仅存客户端。

**个人配置文件**（`pixuli-user-config`，`@pixuli/core/user-config`）：同一信封、
`blocks` 分块（现为 `preferences` /
`sources`）。导入按块覆盖、未知块跳过。设置 · 同步只读写 `sources`
块；整包「个人配置备份」入口暂藏（等 D2.15）。旧 `pixuli-settings`
/ 单插件 JSON 仍可导入。完整分层与键位见
[configuration.md](./configuration.md)。

---

## 4. 插件运行时与能力注册

- **Runtime**：`@pixuli/core/plugin-runtime`；app 入口
  [`app/src/plugins/runtime.ts`](../app/src/plugins/runtime.ts)（Builtin
  `startSync`）。核心启用与第三方安装记录在
  `localStorage`；官方可选与第三方按工作区 `.pixuli/plugins.json` 加载。
- **UI 槽位**：[`app/src/plugins/uiRegistry.ts`](../app/src/plugins/uiRegistry.ts)
  （preview / thumbnail / kind.action / connectionFields / sourceIcon / settings
  / command / overlay / Activity /
  locales）；壳组件按贡献渲染，禁止按 pluginId 写死分支。见
  [plugins-runtime.md](./plugins-runtime.md)。
- **Storage**：`storageRegistry`（经 Runtime onload 注册）→
  `storageRegistry.create(pluginId, ctx)` /
  `createConfiguredStorageProvider`。契约 `@pixuli/core/plugins`（配置为不透明
  `StorageProviderConfig`）；GitHub/Gitee 配置与 API 类型在 `@pixuli/storage-*`
  的 `types.ts`。authoring 见
  [`.cursor/skills/storage-provider`](../.cursor/skills/storage-provider/SKILL.md)。
- **Kind**：`kindRegistry`（经 Runtime）；契约
  `@pixuli/core/kinds`。Kind 包：`@pixuli/kind-pdf` / `kind-markdown` /
  `kind-text` / `kind-video` / `kind-image`（`/runtime` + `/ui`；文档类经
  `PluginApi.ui.getKindCapabilities()` 注入 `readFile`；image process 经
  `readAssetBytes` / `saveProcessedAsset`）。
- 包 `exports` 直指 `src`；不必先 `build:packages`。

Obsidian 式体系仍由 [#126](https://github.com/trueLoving/Pixuli/issues/126)
跟踪；商店 UI / 签名 / SceneProfile 后置。

---

## 5. 本地工作区与同步（摘要）

- **工作区会话**：`@pixuli/core/workspace-session` + App
  `workspaceSessionStore`；持久化 `workspace-sessions.json`（Web 为同构的
  `pixuli.workspace-sessions.file.v1`）。旧键 `pixuli.workspace-sessions.v1` 与
  `pixuli.workspace.v1`
  仅在新文件不存在时作为迁移来源。**新建 / 打开 / 切换工作区**经 Activity
  Bar「管理工作区」视图。每会话独立 `rootPath` /
  `boundSourceIds`；语言·主题等壳层偏好全局共享。
- **同库多视图页签**：`workspaceViewStore`；持久化
  `workspace-views.json`（Web 为同构的 `pixuli.workspace-views.file.v1`），按
  `workspaceId` 分桶。旧键 `pixuli.workspace-views.v1`
  仅在新文件不存在时作为迁移来源。工作区模式另存 `workspace-mode.json`（Web 为
  `pixuli.workspace-mode.file.v1`）；旧键 `pixuli.workspaceMode.v1`
  同样只作迁移来源。
  `WorkspaceSessionTabBar`（Desk/宽屏）只切换浏览路径，不换库。运行时仍单Vault。**SceneProfile 过滤尚未接线**。
- 远端配置 `path` =
  **configRoot**；工作区相对路径与远端（相对 configRoot）**1:1**。
- `.pixuli/` **永不同步**；各目录 `.metadata/manifest.json`
  描述本层文件并参与同步。
- 用户同步忽略：工作区 `.pixuli/settings.json` 的
  `sync.ignorePatterns`（本机）；匹配路径不参与 push/pull，库内仍可见（D5）。
- UI：含根「/」在内，选中目录只看本层文件 + 子文件夹入口；进子夹再看里面（可懒拉取脏层）。整库摊平仅用于「在全部中搜索」。
- 同步台 ·「同步检查点」可恢复到最近一次同步成功时的本机快照。
- 无历史路径迁移负担（产品路径已按现行模型）。

---

## 6. 性能边界

- 热路径：索引 + 可视区虚拟窗口 + 缩略节流。
- 大库提示阈值约 500 / 5000；各层浅列表（含根 `/`）与全库搜索有上限（约 5000）。
- 不追求全库瞬时缩略或远端热路径零延迟。
- Backlog：单文件夹游标、持久缩略、远端真分页。

---

## 7. 图片处理

- 入口：库内 `kind.action`（`@pixuli/kind-image` → `kind.image.process` →
  `KindActionHost`，`panel: process`）。
- 实现：Canvas（包内 `compressImage` / `imageProcessor` /
  `processEngine`）；产物经 `saveProcessedAsset`
  旁路写回 Vault（仅本机，不入同步队列，不覆盖原件）。
- **上传流不做处理**：选文件 → 确认 → 直接入库；裁剪/压缩等走 process 面板。
- 位图处理类型与 Canvas 工具均在 `@pixuli/kind-image`；core **不含**
  Kind 处理逻辑。
- 添加文件：任意非隐藏库内文件可写入当前文件夹；无 Kind 命中时记为
  `other`，预览降级下载打开。Kind `manifest.ingest`
  声明专用类型与采集来源；相机/相册按已注册 Kind 与平台能力取交。超大文件可入库，同步到远端时可能失败。
- core 资产中立面：`StorageProvider.listAssets/uploadAsset/...`、共享
  `utils/mime`（MIME / 默认同步扩展名）、`AssetCaptureMetadata`（sidecar）、
  `PlatformAdapter.getImageDimensions`（栅格宽高探测，失败为 0×0）。
- 对比 `panel: editor`：编辑是原地改内容（如
  `kind.markdown.edit`），不产新文件。

---

## 7.1 局域网只读共享（Feature 插件）

- 包：`@pixuli/feature-lan-share`（`feature.lan-share`；`platforms: ['desktop','mobile']`）
- 逻辑 / UI / 浏览器页在包内；经 `PluginApi.app` 使用通用壳能力（无 App 侧 LAN
  bridge）
- 服务：包内 `lanShareServer.ts` 处理路由、令牌、Vault 读取、访客页与转移包
- 宿主：经 `api.host.capabilities.lanServer` 启动监听；Desktop 由
  `electron/main/services/lanServerService.ts`
  提供通用 HTTP 监听与请求转发，不含 LAN 业务；Mobile 暂不提供该能力，共享功能降级，导入转移包仍可用
- 导出：`POST /api/export`、`POST /api/export/library` → zip + ticket；插件生成
  `pixuli://…&s=replace&sync=1` 整库同步深链
- 导入：包内 `importTransferPackage` + overlay `TransferImportHost`（Activity
  / 深链 / 拖放）
- Preload：通用 `pixuliHostAPI.lanServer`、`pixuliDeepLink`；Activity 视图 /
  commandPalette command / overlay / 设置分区由插件贡献，App 只按 registry 挂载
- 安全：口令；拒绝 `..`；不暴露 `.pixuli` / `.git` / `.metadata`
  目录浏览；票据 TTL
- 退出应用或插件 `onunload` 时停止服务

---

## 7.2 图床（Feature 插件）

- 包：`@pixuli/feature-image-host`（`feature.image-host`；全平台；官方可选，默认关）
- Activity
  Bar 独立视图列出当前库图片，按复制链接三态展示；可单张或批量复制公网 URL /
  Markdown
- 只读已同步且 Provider 能生成的公网链；不自动 push，不接第三方 CDN
- 经 `PluginApi.app.resolvePublicUrl` / `getRemoteLinkSnapshot` /
  `copyText`，无 App 侧图床专用 bridge

---

## 7.3 操作日志（Feature 插件）

- 包：`@pixuli/feature-operation-log`（`feature.operation-log`；全平台；核心，不可关）
- 契约仍在 `@pixuli/core/operation-log`；UI / store / localStorage 适配在插件包
- App 库突变与同步结果经 `PLUGIN_EVENT.operationLogAdd` emit
- Activity 视图经 `registerActivityView`（无设置分区）；导出经
  `PluginApi.app.downloadTextFile`（Android「下载」/ iOS「文稿」/
  Web·Desktop 浏览器下载）
- 版本页不再嵌日志区块

---

## 7.4 阅读（外部插件）

- 包：`@pixuli/ext-reader`（`ext.reader`；仅 Desktop /
  Mobile；第三方，安装后默认关）
- 活动栏「阅读」列出当前工作区 PDF；连续滚动或单页翻页、目录、全文搜索、书签与进度在包内
- 正文带文字层，可选择复制；搜索高亮命中；打开失败可重试；支持夜间反色
- PDF 解析自维护 `pdfjs-dist`，不依赖
  `@pixuli/kind-pdf`；库内预览仍由核心文件插件负责
- 进度 / 书签按工作区写入 `.pixuli/plugins/ext.reader/data.json`（永不同步）
- 原文件只读；添加文档仍走资源库

---

## 7.5 图谱（外部插件）

- 包：`@pixuli/ext-graph`（`ext.graph`；仅 Desktop /
  Mobile；第三方，安装后默认关）
- 活动栏「图谱」由宿主挂载；节点格式、节点数据与关系展示在包内
- 第一版试验节点：Word / Phrase / Sentence。节点写在工作区图谱目录（默认
  `graph/`，在设置 → 图谱中更改）的 `node.md`；Word / Phrase 的例句从 Primary
  Sentence 现读
- 改节点只写本机，不自动 push

---

## 7.6 笔记（外部插件）

- 包：`@pixuli/ext-notes`（`ext.notes`；仅 Desktop /
  Mobile；第三方，安装后默认关）
- 活动栏「笔记」在当前工作区管理 Markdown：选根目录、建文件、编辑、搜索、书签与沉浸阅读
- 笔记根写入工作区 `.pixuli/settings.json` 的
  `ext.notes.root`；书签与上次打开位置写入 `.pixuli/plugins/ext.notes/data.json`
- Markdown 编辑使用插件自带 Crepe，不依赖其它插件包；库内预览 / 轻量编辑仍由
  `kind-markdown` 负责
- 正文写回工作区文件，可随库同步；改文件只写本机，不自动 push

---

## 8. 发版

| 规则   | 说明                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------ |
| SemVer | `app/package.json` 为产品版本 SSOT                                                               |
| Tag    | 当前发版工作流打统一 `v{semver}`（如 `v2.0.0-alpha.0`）；1.x 历史 tag 带 `-desktop` / `-android` |
| CI     | `pnpm ci`（推 `main`）                                                                           |
| 发版   | `release.yml` 等 **workflow_dispatch**；Desktop / Android 手动触发                               |

检查清单：三端冒烟、主路径（添加→同步→复制链接）无阻塞缺陷、CHANGELOG 单一版本节。不建议新用户安装 1.x 历史 tag。

---

## 9. 技术栈（摘要）

React + Vite · Electron · Capacitor · Zustand · TypeScript strict · pnpm
workspace。
