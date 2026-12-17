# 插件运行时能力（架构结论）

> 现状与目标边界。产品底线见 [product.md](./product.md)；分层见
> [architecture.md](./architecture.md)。  
> 追踪：[#126](https://github.com/trueLoving/Pixuli/issues/126)（Obsidian 式体系）；热加载草案曾见 [#102](https://github.com/trueLoving/Pixuli/issues/102)（已关，待 #126 后再评）。  
> 产品决策：**首启精简 + 插件扩场景**见
> [DECISIONS.md](../DECISIONS.md) **D2.10**（含场景包后置、默认开关口径）。

---

## 0. 与 App 核心的关系（D2.10）

|                   | 含义                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App               | 核心链路与 Runtime 宿主；不把可选产品面永久焊死在 feature 里                                                                                           |
| 插件三层（D2.14） | 核心（随包，不可关）· 官方可选（Gitee / LAN 等，**按工作区**启停）· 第三方（Desk/Mobile 离线安装，按工作区）                                           |
| Feature 插件      | API 已落地；官方 **LAN**（`@pixuli/feature-lan-share`）与 **操作日志**（`@pixuli/feature-operation-log`）已迁入；**Web 不做 PWA**（D2.10）             |
| 场景包            | 后置：`SceneProfile`（命名启停组合）**挂工作区会话**（[product.md](./product.md) §4.1 页签）；Runtime 按活动会话过滤贡献；建立在单插件生命周期稳定之后 |

落地顺序建议：~~builtin 默认开关~~ → ~~Feature API 骨架~~ → ~~LAN Feature 迁入~~
→ ~~操作日志 Feature 迁入~~ →
SceneProfile（可先数据模型）→ 多工作区页签挂载（实现后置）。

### 0.1 Feature 插件 API（骨架）

`PluginApi` 在 `storage` / `kinds` / `ui` 之外提供：

| API                          | 用途                                                             |
| ---------------------------- | ---------------------------------------------------------------- |
| `ui.registerSettingsSection` | 设置侧栏分区（`SettingsActivityView` 合并渲染）                  |
| `ui.registerCommand`         | 命令 / 工具栏（App 按 placements 挂载）                          |
| `ui.registerOverlay`         | 根级 Overlay（如导入 Host）；`PluginOverlaysHost` 渲染           |
| `ui.registerLocales`         | 插件自有语言包；嵌到 `plugin.<pluginId>.*`，App i18n 合并        |
| `events`（`PLUGIN_EVENT`）   | 应用事件总线；App `emit`，插件 `on`                              |
| `host.registerService`       | 本机服务（如 LAN）；插件注册，App 调度                           |
| `app`（`PluginAppApi`）      | 通用壳能力（平台 / toast / 工作区）；App 注入，非插件专用 bridge |

`tier`（D2.14）：随包插件填 `core`（缺省）或 `optional`；external 一律推导为
`third-party`（`resolvePluginTier`）。core 启动必加载、`setEnabled(false)`
抛错，设置内只展示「始终启用」；third-party 注册时默认关闭，安装后由用户确认启用。基础 Kind 经
`composeRuntimePlugins` 合并为一个核心插件 `core.files`（各 Kind 包仍独立）。

工作区作用域启停（`app/src/plugins/workspacePlugins.ts`）：含**第三方**与**官方可选**（LAN
Share、Gitee 等）。启动时第三方只 `registerExternal`、官方可选不在 `start`
装载；工作区挂载后读**该库** `.pixuli/plugins.json`
（`{ version, enabled: string[] }`）加载差集，切换 / 关闭时卸载多余。各库启用列表彼此独立。换库前先
`pauseWorkspacePlugins()` 再 reset
vault，并钉住当前库 adapter，避免启停写串库。无该文件时按升级前的全局启用快照（第三方 + 官方可选）迁移一次；已有 Gitee 源会先 seed 再入快照。工作区启用但本机未安装的 id 只在设置内提示，不自动安装。插件配置经
`app.loadPluginData(id)` / `app.savePluginData(id, data)` 落
`.pixuli/plugins/<id>/data.json`；`.pixuli/` 不参与同步，勿存明文密钥。

插件配置按工作区区分（三层通用）：推荐
`createWorkspacePluginSettings({ app, pluginId, defaults, parse })`——同步
`get()`、`set()` 异步落盘；新工作区用
`defaults`，切换工作区（`getWorkspaceSnapshot().workspaceRootPath`
变化）时自动重载，无工作区只改内存。已接入：LAN 导入目标夹 / 冲突策略；操作日志按工作区记录（无工作区落 localStorage）。设备级偏好与凭据仍全局。

`defaultEnabled`：首次写入状态仓默认启用态（仅对 optional 生效）。官方可选
**Gitee / LAN = false**（D2.14）；已有源/会话由 `enablePersistedStoragePlugins`
在 `start` 前 `seedEnabled`。

`manifest.platforms`：插件自声明可用端（`web` / `desktop` /
`mobile`）；**缺省或空 = 全平台**。Runtime 在非声明平台上不 `load`；设置分区 /
command / overlay 亦可再收窄 `platforms`。官方 **LAN** =
`['desktop','mobile']`。

---

## 1. 现状（Builtin + Desktop / Mobile external Loader PoC）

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
- Desktop（PoC）：扫描 `userData/plugins/*/manifest.json`；入口经 IPC `readText`
  后 Blob ESM `import`（与 Mobile 一致；`pixuli-plugin:` 仍可用于其它资源）。见
  `externalLoader.ts`、`loadDesktopExternalPlugins.ts`。
- Mobile（PoC）：扫描 Capacitor
  `Directory.Data/plugins/<id>/manifest.json`，读入口源码后 Blob ESM
  `import`；与 Desktop 共用 `discover` / `registerExternal`
  契约（`loadMobileExternalPlugins.ts`）。
- 启动统一入口：`loadExternalPlugins`（Desktop ∥ Mobile；Web 皆跳过）。
- Web：仅 `registerBuiltin`；启动路径**不扫描** external。
- 支持 `load` / `unload` / `setEnabled`；状态默认持久化到
  `localStorage`（`pixuli.plugin-runtime.v1`；含 external）。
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
  只告诉宿主如何接线（原地写回 vs 旁路产物）。`registerEditor` /
  `registerProcess` 为兼容糖，内部转到
  `registerKindAction`。写回本机、**不自动 push**。元数据编辑（名称/标签）仍为 App 通用能力，不走 Kind 槽。无 App 侧独立 convert 槽位。
- 图片压缩/转换/尺寸工具与处理类型均在 `@pixuli/kind-image`（经 `kind.action` /
  `kind.image.process`；**上传流不做预压缩/裁剪**）；**core 不含**具体文件类型的处理逻辑。采集元数据（`AssetCaptureMetadata`）属资产/sidecar 契约，仍在 core。Kind
  `manifest.ingest` 声明 upload accept 与逻辑采集来源 `preferredSources`（`file`
  / `gallery` /
  `camera`）；**平台能力由 App 适配器提供**，二者取交后展示入口。确认后直接入库，文案展示由 accept 推导的扩展名。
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

| 层             | 状态                                                                     |
| -------------- | ------------------------------------------------------------------------ |
| 统一插件模型   | Manifest + `onload` / `onunload` + enable — **已有**                     |
| Plugin Loader  | Builtin — **已有**；Desktop + Mobile 目录 + `registerExternal` — **PoC** |
| Core API       | `{ storage, kinds, ui }` — **已有**；workspace / commands — 未做         |
| UI 槽位        | preview / thumbnail / connection / icon — **已有**                       |
| 启用状态       | Memory + localStorage — **已有**（builtin + external）                   |
| 三端策略       | Builtin 三端共用；external = Desktop + Mobile（PoC）；**Web 禁止**       |
| 安全（最小集） | 单插件 onload 失败隔离 — **已有**；签名 / allowlist — 未做               |

「暂不开放」：商店 UI、签名；**Web 用户安装为永久非目标**。

---

## 3. 建议落地顺序（更新）

1. ~~设计定稿：统一 Manifest + Lifecycle~~
2. ~~Registry `unregister` + Builtin Runtime~~
3. ~~app 经 Runtime 启动 GitHub / Gitee / PDF~~
4. ~~UI 槽位：Kind 预览 + Storage 连接~~
5. ~~PluginApi.ui + 官方包 UI 进 onload~~
6. ~~Desktop 动态加载 PoC（无安装 UI）~~
7. ~~Mobile external Loader（应用私有目录，对齐 Desktop 契约）~~
8. Core API 扩展（workspace 读写等）与官方插件迁移文档
9. ~~插件管理 UI（启用/禁用；Desktop/Mobile 离线目录安装与卸载）~~；**后置**：商店 UI、签名 /
   allowlist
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

---

## 5. 非目标（重申）

- 官方 Server、跨端统一插件市场后端。
- **Web 用户自行安装插件**（含任意远程脚本 / 浏览器 sideload）。
- 商店式安装 UI 可后置；Desktop / Mobile 本机目录投放不受此限。
