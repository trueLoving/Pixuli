# 插件运行时能力（架构结论）

> 现状与目标边界；**当前 Plugin API 方法表**见文中「Plugin API 一览」。  
> 产品底线见 [product.md](./product.md)；分层见
> [architecture.md](./architecture.md)；配置见
> [configuration.md](./configuration.md)。  
> 追踪：[#126](https://github.com/trueLoving/Pixuli/issues/126)（Obsidian 式体系）；热加载草案曾见 [#102](https://github.com/trueLoving/Pixuli/issues/102)（已关，待 #126 后再评）。  
> 产品决策：**首启精简 + 插件扩场景**见
> [DECISIONS.md](../DECISIONS.md) **D2.10**（含场景包后置、默认开关口径）。

---

## 0. 与 App 核心的关系（D2.10）

|                   | 含义                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App               | 核心链路与 Runtime 宿主；不把可选产品面永久焊死在 feature 里                                                                                                                         |
| 插件三层（D2.14） | 核心（随包，不可关）· 官方可选（Gitee / LAN / 图床等，**按工作区**启停）· 第三方（Desk/Mobile 离线安装，按工作区）                                                                   |
| Feature 插件      | API 已落地；官方 **LAN**（`@pixuli/feature-lan-share`）、**图床**（`@pixuli/feature-image-host`）与 **操作日志**（`@pixuli/feature-operation-log`）已迁入；**Web 不做 PWA**（D2.10） |
| 场景包            | 后置：`SceneProfile`（命名启停组合）**挂工作区会话**（[product.md](./product.md) §4.1 页签）；Runtime 按活动会话过滤贡献；建立在单插件生命周期稳定之后                               |

落地顺序建议：~~builtin 默认开关~~ → ~~Feature API 骨架~~ → ~~LAN Feature 迁入~~
→ ~~操作日志 Feature 迁入~~ → ~~图床 Feature 迁入~~ → ~~多工作区页签~~ →
SceneProfile 按活动会话过滤贡献（实现后置）。

### 0.1 分层与启停（摘要）

完整 **Plugin API 方法表**见下方 **§ Plugin
API 一览**。协调代码：`app/src/plugins/workspacePlugins.ts`；层级：`resolvePluginTier`
/ `isWorkspaceScopedPlugin`。

#### 插件层级（D2.14 · `tier`）

| 层级          | 来源                                     | 启停                             | 设置 UI                              | 说明                                                                                     |
| ------------- | ---------------------------------------- | -------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------- |
| `core`        | 随包；`tier` 缺省即为 core               | 不可关；`setEnabled(false)` 抛错 | 「始终启用」                         | 启动必加载。基础 Kind 经 `composeRuntimePlugins` 合并为 `core.files`（各 Kind 包仍独立） |
| `optional`    | 随包；`tier: 'optional'`                 | **按工作区**                     | 可开关                               | 官方可选：Gitee、LAN Share、图床等                                                       |
| `third-party` | `origin: external`（忽略 manifest.tier） | **按工作区**                     | 可开关；安装后默认关，需用户确认启用 | Desk / Mobile 离线安装；Web 禁止                                                         |

#### 工作区作用域启停（optional + third-party）

| 时机 / 规则       | 行为                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------- |
| App 启动          | 第三方只 `registerExternal`；官方可选**不**在全局 `start` 装载                         |
| 工作区挂载        | 读该库 `.pixuli/plugins.json`（`{ version, enabled: string[] }`），按差集 `load`       |
| 切换 / 关闭库     | 卸载本库不再需要的插件；各库 `enabled` **彼此独立**                                    |
| 换库前            | `pauseWorkspacePlugins()` → 再 reset vault；钉住当前库 adapter，避免启停写串库         |
| 无 `plugins.json` | 按升级前全局启用快照（第三方 + 官方可选）**迁移一次**；已有 Gitee 源会先 seed 再入快照 |
| 启用但本机未安装  | 设置内提示；**不**自动安装                                                             |

#### 默认启用与平台

| 项                   | 约定                                                                               |
| -------------------- | ---------------------------------------------------------------------------------- |
| `defaultEnabled`     | 仅对 **optional** 生效：首次写入状态仓时的默认；已有持久化记录不覆盖               |
| 官方可选默认         | Gitee / LAN / 图床 = `false`（D2.14）                                              |
| 已有源 / 会话        | `enablePersistedStoragePlugins` 在 `start` 前 `seedEnabled`                        |
| `manifest.platforms` | `web` / `desktop` / `mobile`；**缺省或空 = 全平台**；Runtime 在非声明平台不 `load` |
| 官方 LAN             | `platforms: ['desktop', 'mobile']`                                                 |

#### 插件工作区数据

| 项       | 约定                                                                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 路径     | `.pixuli/plugins/<id>/data.json`（`.pixuli/` **永不同步**）                                                                                              |
| 读写     | `app.loadPluginData` / `app.savePluginData`                                                                                                              |
| 推荐封装 | `createWorkspacePluginSettings({ app, pluginId, defaults, parse })`：同步 `get`/`set`，异步落盘，切库自动重载；无工作区只改内存                          |
| 已接入   | 操作日志：按工作区记录（无工作区回退 localStorage）；阅读进度 / 书签、笔记书签。LAN 导入目标夹 / 策略已迁到工作区 `settings.json`（`lanShare.import.*`） |

---

## Plugin API 一览（现状）

契约包：`@pixuli/core/plugin-runtime`。宿主在 `onload(api: PluginApi)`
注入；`component` / `icon` / `render` 在 core 为
`unknown`（避免依赖 React），App `uiRegistry` 侧为具体组件类型。

源码：[`packages/core/src/plugin-runtime/`](../packages/core/src/plugin-runtime/)（`types.ts`
· `uiHost.ts` · `app.ts` · `events.ts` · `host.ts` · `workspaceSettings.ts`）。

### 总览：`PluginApi`

```ts
interface PluginApi {
  storage: StoragePluginRegistry; // 注册 / 创建 StorageProvider
  kinds: KindPluginRegistry; // 注册 KindHandler
  ui: PluginUiHost; // UI 槽位贡献
  events: PluginEventBus; // 应用事件
  host: PluginHostApi; // 本机服务（如 LAN）
  app: PluginAppApi; // 壳能力（toast / vault / 插件数据…）
  settings: PluginSettingsApi; // 本插件声明的设置项（分层读写）
}
```

| 命名空间   | 职责                                                                            | 典型调用方                                |
| ---------- | ------------------------------------------------------------------------------- | ----------------------------------------- |
| `storage`  | Storage 插件工厂 registry                                                       | `@pixuli/storage-github` / `gitee` onload |
| `kinds`    | Kind 处理器 registry                                                            | `@pixuli/kind-*` onload                   |
| `ui`       | 预览 / 缩略 / 类型操作 / 连接表单 / 设置区 / 命令 / Overlay / Activity / 语言包 | Kind·Storage·Feature UI contribute        |
| `events`   | 跨插件 / App↔插件事件                                                          | 操作日志订阅 `operation-log:add`          |
| `host`     | 进程级长活服务                                                                  | LAN Host                                  |
| `app`      | 平台、反馈、工作区、Vault、插件 data、下载                                      | Feature / Kind / 外部插件                 |
| `settings` | 插件设置项（manifest `contributes.settings`）的合并读 / 按 scope 写             | 外部笔记插件（`ext.notes.root`）          |

---

### `api.storage`（`StoragePluginRegistry`）

| 方法                          | 作用                                    |
| ----------------------------- | --------------------------------------- |
| `register(manifest, factory)` | 注册存储插件                            |
| `unregister(id)`              | 移除注册                                |
| `get(id)` / `getManifest(id)` | 取工厂 / 清单                           |
| `listManifests()`             | 全部清单                                |
| `create(id, ctx)`             | 按 pluginId 创建 `StorageProvider` 实例 |

契约细节见 `@pixuli/core/plugins`（`StorageProvider`、同步扩展等）。

---

### `api.kinds`（`KindPluginRegistry`）

| 方法                                              | 作用      |
| ------------------------------------------------- | --------- |
| `register(manifest, factory)`                     | 注册 Kind |
| `unregister(id)`                                  | 移除      |
| `get(id)` / `getManifest(id)` / `listManifests()` | 查询      |

契约见 `@pixuli/core/kinds`。UI 预览/操作不经 kinds registry，而经 `api.ui`。

---

### `api.ui`（`PluginUiHost`）

注册均有对应 `unregister*`（成功返回 `boolean`）。`match`
输入：`{ name, mimeType?, kind? }`。

#### Kind 展示与操作

| 方法                    | 作用                   | 要点                                                                                                                                                             |
| ----------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registerPreview`       | Inspector / Modal 预览 | `id`、`priority?`、`match`、`component`                                                                                                                          |
| `registerThumbnail`     | 列表缩略图             | `capture(url) → Promise<string \| null>`                                                                                                                         |
| `registerKindAction`    | **类型操作入口**       | `labelKey`、`panel: 'editor' \| 'process'`、`selection?`、`order?`、`icon?`、`placement?`、`savedMessageKey?` / `resultKeys?`；editor 原地写回，process 旁路产物 |
| `getKindCapabilities()` | 宿主注入的读写能力     | `readFile` / `writeFile`（editor）；`readAssetBytes` / `saveProcessedAsset`（process）；`isLocalAvailable?`                                                      |

#### Storage 连接 UI

| 方法                       | 作用                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `registerConnectionFields` | 向导 / 编辑源表单字段；`pluginId`、`labelPrefix?`、`isConfigComplete?`、`component` |
| `registerSourceIcon`       | 源列表 / 向导图标；`pluginId`、`render`                                             |

#### Feature / 壳扩展

| 方法                      | 作用                                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `registerSettingsSection` | 设置 Activity 侧栏分区；`id`、`pluginId`、`labelKey`、`order?`、`groupKey?`、`platforms?`、`icon?`、`component` |
| `registerCommand`         | 命令；`placements?: ('toolbar' \| 'commandPalette')[]`、`platforms?`、`run`                                     |
| `registerOverlay`         | 根级 Overlay（如导入弹层）；`platforms?`、`component`                                                           |
| `registerActivityView`    | 活动栏视图；`labelKey`、`order?`、`icon?`、`component`；壳管排序/显隐                                           |
| `unregisterActivityView`  | 卸活动栏视图                                                                                                    |
| `registerLocales`         | 插件语言包 → i18next `plugin.<pluginId>.*`                                                                      |
| `unregisterLocales`       | 卸语言包                                                                                                        |

App 实现：[`app/src/plugins/uiRegistry.ts`](../app/src/plugins/uiRegistry.ts)。壳按 registry 解析，**禁止**按 pluginId 写死业务分支。

---

### `api.events`（`PluginEventBus`）

| 方法                    | 作用                              |
| ----------------------- | --------------------------------- |
| `on(event, handler)`    | 订阅；返回取消函数                |
| `off(event, handler)`   | 取消订阅                          |
| `emit(event, payload?)` | 广播（单 handler 抛错不阻断其它） |

约定事件名（`PLUGIN_EVENT`，可扩展）：

| 常量              | 事件名              | 用途                            |
| ----------------- | ------------------- | ------------------------------- |
| `assetsMutated`   | `assets:mutated`    | 资源变更                        |
| `workspaceSynced` | `workspace:synced`  | 工作区同步完成                  |
| `operationLogAdd` | `operation-log:add` | App emit；操作日志 Feature 写入 |

---

### `api.host`（`PluginHostApi`）

本机长活服务；插件只 register，不直调 Electron/Capacitor。

| 方法                                  | 作用                                                     |
| ------------------------------------- | -------------------------------------------------------- |
| `registerService(service)`            | `PluginHostService`：`id`、`start`、`stop`、`getStatus?` |
| `unregisterService(id)`               | 移除                                                     |
| `getService(id)` / `listServiceIds()` | 查询                                                     |
| `capabilities.has(name)`              | 当前环境是否提供某项宿主能力                             |
| `capabilities.lanServer`              | 局域网 HTTP 服务；当前环境不提供时为 `undefined`         |

#### 宿主能力与降级

宿主能力由各平台实现，插件通过 `api.host.capabilities`
使用统一接口。插件在调用前检查能力是否存在；不存在时只停用依赖该能力的功能，其余功能继续可用。
`manifest.platforms` 决定插件能否在该平台加载，能力检测决定加载后哪些功能可用。

`lanServer`：

- `start({ preferredPort, handle })` 返回 `{ port, addresses, stop }`
- 宿主监听端口，把请求转给插件的
  `handle`，再写回插件返回的状态码、响应头和响应体
- Desktop 由 Electron 主进程实现（`app/electron/main/services/lanServerService.ts`），经 preload 的通用通道
  `pixuliHostAPI.lanServer` 与页面通信
- Mobile 与 Web 暂不提供，相关功能降级
- 目前只开放给随包插件；第三方插件看到的是不支持
- 插件卸载、加载失败、页面重新加载或应用退出时，宿主关闭该插件启动的服务

LAN Share 的路由、令牌、文件读取和转移包都在插件包内（`lanShareServer.ts`）。

---

### `api.app`（`PluginAppApi`）

App 注入的通用壳能力（非插件专用 bridge）。实现：[`app/src/plugins/createAppPluginAppApi.ts`](../app/src/plugins/createAppPluginAppApi.ts)。

| 方法                                            | 作用                                                                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------- |
| `getPlatform()`                                 | `'web' \| 'desktop' \| 'mobile'`                                                |
| `showError` / `showSuccess`                     | Toast                                                                           |
| `closeSettingsModal()`                          | 关闭设置（历史命名；现设置多为 Activity）                                       |
| `getWorkspaceSnapshot()`                        | `{ localFolders, selectedFolderPath, workspaceLocalActive, workspaceRootPath }` |
| `subscribeWorkspace(listener)`                  | 工作区快照变化；返回 unsubscribe                                                |
| `loadAssets()`                                  | 刷新库列表                                                                      |
| `importDirForSelectedFolder(folder)`            | 导入目标相对路径辅助                                                            |
| `getVault()`                                    | 当前 `LocalVault`                                                               |
| `getSyncEngine()`                               | 当前 `SyncEngine`                                                               |
| `loadPluginData(pluginId)`                      | 读 `.pixuli/plugins/<id>/data.json`；无工作区 / 无文件 → `null`                 |
| `savePluginData(pluginId, data)`                | 写插件工作区数据；无活动工作区抛错                                              |
| `downloadTextFile({ name, content, mimeType })` | 导出文本到本机；返回 `'browser' \| 'downloads' \| 'documents'`                  |
| `getRemoteLinkSnapshot()`                       | `{ connected, privateRepo }`：是否已连接远端、选中仓库是否私有                  |
| `resolvePublicUrl(relativePath)`                | 已有远端路径时的公网 URL；否则 `null`                                           |
| `copyText(text)`                                | 复制到剪贴板（含 Mobile 回退）                                                  |

---

### `api.settings`（`PluginSettingsApi`）

manifest 声明 `contributes.settings`（可选
`contributes.settingsNamespace`，缺省 =
pluginId）后，Runtime 在 onload 前注册 schema，unload
/ 加载失败时注销。键必须以命名空间 + `.`
开头；只能读写本插件的键。实现：[`app/src/plugins/pluginSettingsHost.ts`](../app/src/plugins/pluginSettingsHost.ts)；契约：`packages/core/src/plugin-runtime/settings.ts`。

| 方法                  | 作用                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `ready()`             | 等待分层设置加载完毕（切换工作区后读取前调用，避免读到默认值）                                                   |
| `get<T>(key)`         | 合并值（默认 < 用户 < 工作区；按声明 scope 过滤层）                                                              |
| `isSet(key)`          | 是否有显式值（区分「默认」与「用户设为默认值」，用于迁移）                                                       |
| `set(key, value)`     | 按 scope 写：`workspace` → `.pixuli/settings.json`；`application` / `machine` → 用户层；`undefined` = 删除回默认 |
| `subscribe(listener)` | 设置或 schema 变化                                                                                               |

**设置界面**：App 不按 schema 自动生成表单。插件用
`api.ui.registerSettingsSection({ id, pluginId, labelKey, component })`
注册菜单名与渲染组件，在组件里经 `api.settings`
读写自己的键（笔记、LAN 均如此）。

### 辅助 API（同包导出，非 `PluginApi` 字段）

| API                                                                 | 作用                                                           |
| ------------------------------------------------------------------- | -------------------------------------------------------------- |
| `createWorkspacePluginSettings({ app, pluginId, defaults, parse })` | 工作区级设置：同步 `get` / `set`，异步落 `data.json`，切库重载 |
| `pluginLocaleKey(pluginId, key)`                                    | 生成 `plugin.<id>.<key>`                                       |
| `nestPluginLocaleMessages(...)`                                     | 嵌套语言包装入 i18next                                         |
| `createPluginEventBus` / `createPluginHostApi`                      | 默认总线 / Host（测试与 Runtime 装配）                         |
| `createEmptyPluginUiHost` / `createEmptyPluginAppApi`               | 空实现                                                         |
| `composeRuntimePlugins`                                             | 多 Kind 等合并为一个 Runtime 插件（如 `core.files`）           |
| `resolvePluginTier` / `isWorkspaceScopedPlugin`                     | 层级与是否进 `plugins.json`                                    |
| `parseDiskPluginManifest`                                           | 磁盘 `manifest.json` 解析（external）                          |

---

### `PluginRuntime`（宿主管理面，插件一般不直接调用）

| 方法                                          | 作用                             |
| --------------------------------------------- | -------------------------------- |
| `registerBuiltin` / `registerExternal`        | 注册工厂                         |
| `unregisterExternal`                          | 卸 external（先 onunload）       |
| `start` / `startSync`                         | 按启用态加载                     |
| `load` / `unload` / `setEnabled`              | 单插件生命周期                   |
| `seedEnabled`                                 | 仅改持久化启用态（start 前迁移） |
| `listStates` / `getLoadedIds` / `getManifest` | 查询                             |
| `api`                                         | 当前注入的 `PluginApi`           |

插件实现面：`RuntimePlugin` = `{ manifest, onload(api), onunload? }`。

---

## 1. 现状（Builtin + Desktop / Mobile 离线安装）

| 类      | 能力 registry                 | 启动                          |
| ------- | ----------------------------- | ----------------------------- |
| Storage | `@pixuli/core/plugins`        | `PluginRuntime` → onload 注册 |
| Kind    | `@pixuli/core/kinds`          | 同上                          |
| Runtime | `@pixuli/core/plugin-runtime` | `app/src/plugins/runtime.ts`  |
| UI 槽位 | `app/src/plugins/uiRegistry`  | Builtin Kind + 插件 onload    |

- 官方实现仍以 monorepo 包**静态依赖**提供工厂；经统一
  `PluginRuntime.registerBuiltin` + `startSync()` 加载。
- **三端策略（D2.9）**：Builtin 三端共用；**用户安装插件仅 Desktop + Mobile**；
  **Web 永不开放** sideload / 远程脚本。
- Desktop：扫描 `userData/plugins/*/manifest.json`；入口经 IPC `readText`
  后 Blob ESM `import`（与 Mobile 一致；`pixuli-plugin:` 仍可用于其它资源）。见
  `externalLoader.ts`、`loadDesktopExternalPlugins.ts`。
- Mobile：扫描 Capacitor
  `Directory.Data/plugins/<id>/manifest.json`，读入口源码后 Blob ESM
  `import`；与 Desktop 共用 `discover` / `registerExternal`
  契约（`loadMobileExternalPlugins.ts`）。
- 启动统一入口：`loadExternalPlugins`（Desktop ∥ Mobile；Web 皆跳过）。
- Web：仅 `registerBuiltin`；启动路径**不扫描** external。
- 支持 `load` / `unload` / `setEnabled`。核心启用记录与第三方安装记录在
  `localStorage`（`pixuli.plugin-runtime.v1`）；官方可选与第三方是否加载，以当前工作区
  `.pixuli/plugins.json` 为准。
- origin：`builtin` | `external`。
- 设置 → 插件：三端均可启用/关闭已注册插件；**Web 仅 builtin**。Desktop /
  Mobile 支持离线安装 / 卸载：
  - **导入插件包**：`.pixuli-plugin`（zip）或 `.zip`；根含 `manifest.json` +
    `main`；可带一层顶层目录。制作见
    `app/tooling/scripts/pack-pixuli-plugin.mjs`（`pnpm pack:plugin <pluginDir>`）。
  - **从文件夹安装**：本机开发覆盖用。
  - 写入本机 `plugins/<id>/` 后 `registerExternal`；单文件 `main`。商店 UI
    / 签名仍后置。

### 1.1 UI 槽位（App 拥有，core 无 React）

| 槽                         | 用途                               | 注册方                                               |
| -------------------------- | ---------------------------------- | ---------------------------------------------------- |
| `kind.preview`             | Inspector / Modal 预览             | Kind 插件 `contribute*Ui`、`contributeBuiltinKindUi` |
| `kind.thumbnail`           | 列表缩略图                         | image/video/pdf 等由 Kind 插件贡献                   |
| `kind.action`              | Inspector 类型操作入口（N 个按钮） | Kind 插件 `registerKindAction`；文案/图标/数量自定   |
| `storage.connectionFields` | 添加/编辑源表单                    | `contributeGitHubUi` / `contributeGiteeUi`           |
| `storage.sourceIcon`       | 源列表 / 向导图标                  | 同上                                                 |

- App 壳：`KindPreviewHost`、`KindActionHost`、
  `ConnectionWizard`、`StorageSourceIcon` —
  **按 registry 解析，不按 pluginId/kind 写死业务分支**；Wizard 持有不透明
  `StorageProviderConfig`。
- 无匹配预览时降级 `builtin.other`（下载打开）。
- **类型操作**：内置 Markdown（`kind.markdown.edit`）与 Image（`kind.image.process`）经
  `registerKindAction` 贡献；`panel: editor | process`
  只告诉宿主如何接线（原地写回 vs 旁路产物）。写回本机、**不自动 push**。元数据编辑（名称/标签）仍为 App 通用能力，不走 Kind 槽。无 App 侧独立 convert 槽位。
- 图片压缩/转换/尺寸工具与处理类型均在 `@pixuli/kind-image`（经 `kind.action` /
  `kind.image.process`；**上传流不做预压缩/裁剪**）；**core 不含**具体文件类型的处理逻辑。采集元数据（`AssetCaptureMetadata`）属资产/sidecar 契约，仍在 core。Kind
  `manifest.ingest` 声明专用类型与逻辑采集来源 `preferredSources`（`file` /
  `gallery` /
  `camera`）；**平台能力由 App 适配器提供**，二者取交后展示相机/相册入口。文件选择与拖放接受任意非隐藏库内文件；无匹配 Kind 时预览降级
  `builtin.other`。确认后直接入库。
- `PluginApi.ui`（`PluginUiHost`）由 app 注入；官方插件在
  **onload 贡献 UI、onunload 注销**；`setEnabled(false)`
  同步卸 capability 与 UI。app 仅保留 `builtin.other`
  降级预览（`contributeAllPluginUi`）。
- **插件语言包**：各插件在包内维护 `locales/`（如 `zh-CN.json` /
  `en-US.json`），onload 调用 `ui.registerLocales({ pluginId, resources })`；App
  `pluginLocales` 合并进 i18next `translation.plugin.<id>.*`（
  `pluginLocaleKey(id, key)`）。壳层入口文案优先读贡献上的 `labelKey` /
  `titleKey` / `savedMessageKey` / `resultKeys` / 连接表单
  `labelPrefix`，不写死 pluginId、不依赖 App 领域 JSON。卸载时
  `unregisterLocales`。官方 Storage（GitHub / Gitee）连接与 PAT 流程文案亦自持。
- **激活存储会话**：`storageType`（pluginId）+ `storageConfig`（一份
  `StorageProviderConfig`），不再 github/gitee 双轨；持久化
  `pixuli-storage-session.v1`（兼容旧分 key 迁移）。
- 后置槽：`kind.inspectorMeta`、configSchema 表单引擎；官方 `kind-markdown`
  editor（原地写回）与 `kind-image` process **已迁入**。

---

## 2. 目标态（后续）

**原则：** 内置与将来第三方走同一 Runtime；商店 UI 后置。

| 层             | 状态                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| 统一插件模型   | Manifest + `onload` / `onunload` + enable — **已有**                                                          |
| Plugin Loader  | Builtin — **已有**；Desktop + Mobile 目录、安装 UI、`registerExternal` — **已有**                             |
| Core API       | `{ storage, kinds, ui, events, host, app, settings }` — **已有**（详见上文 API 一览）                         |
| UI 槽位        | preview / thumbnail / kind.action / connection / settings / command / overlay / activity / locales — **已有** |
| 启用状态       | 核心 / 安装记录在 localStorage；官方可选与第三方启停以工作区 `.pixuli/plugins.json` 为准 — **已有**           |
| 三端策略       | Builtin 三端共用；external = Desktop + Mobile；**Web 禁止**                                                   |
| 安全（最小集） | 单插件 onload 失败隔离 — **已有**；签名 / allowlist — 未做                                                    |

「暂不开放」：商店 UI、签名；**Web 用户安装为永久非目标**。

---

## 3. 建议落地顺序（更新）

1. ~~设计定稿：统一 Manifest + Lifecycle~~
2. ~~Registry `unregister` + Builtin Runtime~~
3. ~~app 经 Runtime 启动 GitHub / Gitee / PDF~~
4. ~~UI 槽位：Kind 预览 + Storage 连接~~
5. ~~PluginApi.ui + 官方包 UI 进 onload~~
6. ~~Desktop 动态加载 + 安装 UI~~
7. ~~Mobile external Loader（应用私有目录，对齐 Desktop 契约；设置内可装卸）~~
8. ~~Core API：`app` / `events` / `host` / `settings` / Feature
   UI 槽~~；持续补文档与示例
9. ~~插件管理 UI（启用/禁用；Desktop/Mobile 离线目录安装与卸载）~~；**后置**：商店 UI、签名 /
   allowlist；SceneProfile
10. **永久非目标**：Web 用户安装 / 任意远程脚本

---

## 4. 与 Kind / Storage 的关系

- `@pixuli/kind-pdf` / `kind-markdown` / `kind-text` / `kind-video` /
  `kind-image`、`@pixuli/storage-*` 提供 `create*RuntimePlugin()`（经包
  `/runtime` 导出；App 仅 `registerBuiltin`）。
- Kind 与 Storage **正交**：同步归 Storage；预览等归 Kind。
- core 仍无 React；`PluginUiHost.component` 为 `unknown`；预览 / 连接 UI 经包
  `/ui`。
- 外部插件开发示例（Desk+Mobile 同一份产物）：
  [`examples/plugin-example-kind/`](../examples/plugin-example-kind/)（安装目录为
  `plugin/`）。其它演示代码见 [`examples/`](../examples/)。

### 4.1 已落地的 Feature / 第三方

| 包                              | id                      | 层               | 端               | 用户面           |
| ------------------------------- | ----------------------- | ---------------- | ---------------- | ---------------- |
| `@pixuli/feature-operation-log` | `feature.operation-log` | 核心             | 三端             | 活动栏操作日志   |
| `@pixuli/feature-lan-share`     | `feature.lan-share`     | 官方可选，默认关 | Desktop / Mobile | 活动栏局域网共享 |
| `@pixuli/feature-image-host`    | `feature.image-host`    | 官方可选，默认关 | 三端             | 活动栏图床       |
| `@pixuli/ext-reader`            | `ext.reader`            | 第三方           | Desktop / Mobile | 活动栏阅读       |
| `@pixuli/ext-notes`             | `ext.notes`             | 第三方           | Desktop / Mobile | 活动栏笔记       |
| `@pixuli/ext-graph`             | `ext.graph`             | 第三方           | Desktop / Mobile | 活动栏图谱       |

行为摘要见 [architecture.md](./architecture.md)
§7.1–§7.6；各第三方包另有README。

---

## 5. 非目标（重申）

- 官方 Server、跨端统一插件市场后端。
- **Web 用户自行安装插件**（含任意远程脚本 / 浏览器 sideload）。
- 商店式安装 UI 可后置；Desktop / Mobile 本机目录投放不受此限。
