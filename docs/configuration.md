# 配置体系

> **设计口径优先**（配置范围、字段、分层目录）；与现状对照见文末。  
> 决策锚点：[DECISIONS.md](../DECISIONS.md) **D2.15**（分层合并；本文在密钥上采用「本地明文、导出自选」口径，见 §1）；产品隔离见
> [product.md](./product.md) §4.1；插件见
> [plugins-runtime.md](./plugins-runtime.md)。

---

## 1. 总览

「设置」只描述**用户可调的偏好与策略**，按归属三层合并：

```text
默认（代码 / 插件 schema）  <  用户设置  <  当前工作区设置
```

| 层         | 归属           | 换工作区 | 换设备 / 拷库        |
| ---------- | -------------- | -------- | -------------------- |
| 默认       | 产品出厂       | 不变     | 不变                 |
| 用户设置   | 人 · 本机      | 不变     | 随 userData / 导入走 |
| 工作区设置 | 某一个库文件夹 | **变**   | 随库目录搬家         |

**硬边界：**

- **设置 ≠ 状态**：索引、同步队列、检查点、操作日志正文等不进设置文件（体积大、高频写、非「用户偏好」）。
- **明文密钥可以进本地配置**：PAT 等由用户在本机录入、本地保管，**不是**远端下发；用户完全决定是否写入、是否导出。本机
  `sources`
  / 相关设置里存明文是允许且符合产品心智的（与今日实现一致）。导出时默认由用户勾选是否包含密钥；**不会**随 Git 同步推到远端（`.pixuli/`
  不同步；用户层也不进仓）。
- **文件仍可拆分**：应用壳设置、连接簿、插件启停、会话列表等可以分文件存放（见 §6），但是**同一套「配置」概念**；拆分是为了手改与生命周期清晰，不是为了把密钥撵出配置域。

生效值 = 对每个键从高到低找**第一层写出的值**；未写出则回落下层，最终到默认。

---

## 2. 配置范围（设计：覆盖什么）

配置回答的是：「应用怎么表现、连哪、开哪些能力、各插件怎么干活」。按**领域**划分如下（与落在哪一层、哪个文件正交——见 §3
/ §6）。

### 2.1 应用配置（App）

壳层与跨插件的产品面；用户感知为「设置里的通用项」。

| 领域                  | 包含什么                                                              | 典型键 / 载体                                 | 说明                                                                                         |
| --------------------- | --------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **外观与语言**        | 界面语言、主题                                                        | `app.language`、`app.theme`                   | 仅用户层（`application`）；切库不变；**字段详表 §4.2**                                       |
| **壳布局**            | 活动栏顺序与显隐                                                      | `app.activityBar`                             | 仅用户层；**字段详表 §4.2**                                                                  |
| **Library（资源库）** | 浏览视图、排序、是否显示隐藏项等                                      | `library.viewMode` / `sortBy` / …             | 可工作区覆盖：用户层 = 新库默认，工作区 = 本库习惯                                           |
| **同步策略**          | 忽略规则、pull 默认范围（懒拉 / 全量脏夹）等                          | `sync.ignorePatterns`、`sync.pullModeDefault` | 偏工作区；不包含同步队列/revision 等**状态**                                                 |
| **远端连接簿**        | 已添加的 GitHub / Gitee 等源：owner、repo、path、**token 明文**、用途 | `{userData}/sources.json`（设计）             | 属用户保管的本地配置；工作区只绑定 `sourceId`，不复制整簿                                    |
| **插件启停**          | 本库启用哪些**官方可选 / 第三方**插件                                 | `.pixuli/plugins.json` → `enabled[]`          | 对标「启动哪些扩展」；**核心插件始终开**，不出现在列表里。启停按**工作区**隔离（换库可不同） |
| **工作区管理**        | 打开过哪些库、活动会话、浏览路径记忆                                  | `{userData}/workspace-sessions.json`          | 必须在选根前可读；属本机配置/记忆，不是库内资源                                              |

### 2.2 插件配置（每个插件一份命名空间）

每个插件（Storage / Kind / Feature
/ 第三方）可贡献**自己的设置项**；与 App 键同一套 `settings.json`
合并模型，但键必须落在插件命名空间内。

| 类别                        | 示例                                                                              | 命名                                    | 常见 scope                                               |
| --------------------------- | --------------------------------------------------------------------------------- | --------------------------------------- | -------------------------------------------------------- |
| 官方 Feature · LAN          | 设备名、导入目标夹、重名策略                                                      | `lanShare.*`                            | `machine`（设备名）/ `workspace`（导入策略）             |
| 官方 Feature · 操作日志     | 若有「保留条数、是否启用面板」等偏好                                              | `operationLog.*`（若声明）              | 多为 `workspace`；**日志正文**仍是状态 → `plugins/<id>/` |
| 官方 Storage · GitHub/Gitee | 连接字段主要在**连接簿**条目的 `config`（含 token）；插件若还有全局偏好可另贡献键 | `sources.json` 内 `pluginId` + `config` | 用户层地址簿                                             |
| 官方 Feature · 图床         | 当前无独立设置键；启停走 `plugins.json`                                           | —                                       | 列表与复制属运行时                                       |
| 第三方 · Notes              | 笔记根；编辑器习惯、侧栏宽度、Zen 默认等                                          | `ext.notes.*`                           | `ext.notes.root` 已落地；侧栏等为本机 UI 记忆            |
| 第三方 · Reader             | 当前无独立设置键                                                                  | —                                       | 进度 / 书签是状态 → `plugins/ext.reader/`                |
| 第三方 · Graph              | 图谱根目录                                                                        | `ext.graph.root`                        | `workspace`；节点正文在库内图谱目录                      |

**规则摘要：**

- **插件设置** = 用户可调、可进导出勾选的偏好 →
  `settings.json`（或连接簿里该插件的 `config`）。
- **插件状态** = 日志、缓存、运行时大数据 →
  `.pixuli/plugins/<id>/data.json`，**不算**设置范围。
- 未启用的插件：其工作区设置文件可保留在盘上，合并时可不暴露给 Runtime；启停权威仍是
  `plugins.json`。

### 2.3 范围一览（心智图）

```text
配置
├── 应用配置
│   ├── 语言 / 主题 / 活动栏          → §4.2
│   ├── Library 浏览与排序            → §4.3
│   ├── 同步策略（忽略、pull 默认…）  → §4.4
│   ├── 远端连接簿（可含 PAT 明文）    → §4.5
│   ├── 插件启停（每库 enabled[]）    → §4.6
│   └── 本机工作区会话列表            → §4.7
├── 库身份 .pixuli/config.json       → §4.8
└── 插件配置
    ├── lanShare.*                    → §4.9.1
    ├── operation-log（多为状态）     → §4.9.2
    ├── ext.notes.*                   → §4.9.3
    ├── ext.graph.root                → §4.9.4
    ├── ext.reader（多为状态）        → §4.9.5
    ├── 图床（无独立设置键）          → §4.9.6
    └── 其它第三方 pluginId.*         → §4.9.7
```

字段级「现状 ↔ 目标」均在 **§4**。  
**明确不在配置范围内：** 资源文件本身、`.pixuli/index.json`、同步队列与冲突、检查点快照、操作日志条目、Web
FSA / Mobile SAF **授权句柄**；另见 §4.10。

---

## 3. 分层与目录（设计）

### 3.1 默认层

| 项     | 约定                                                         |
| ------ | ------------------------------------------------------------ |
| 形态   | **不落独立配置文件**（避免与用户文件双源）                   |
| 来源   | App 内置 schema + 各插件 `contributes.settings` 的 `default` |
| 作用   | 填齐「用户 / 工作区都没写」的键；安装新插件时提供出厂值      |
| 可读性 | 设置 UI「恢复默认」按 schema 抹掉上层覆盖即可                |

可选：开发期导出一份只读 `defaults.catalog.json` 作文档，**运行时不读该文件**。

### 3.2 用户设置（推荐：用户数据目录）

同意「默认放到用户目录」：与 VS Code User
settings、Electron 惯例一致——与具体库解耦、卸载应用时边界清晰、备份 / 迁移路径单一。

| 端          | 路径（设计）                  | 说明                                                                                                                          |
| ----------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Desktop** | `{userData}/settings.json`    | Electron `app.getPath('userData')`，例如 macOS `~/Library/Application Support/Pixuli/settings.json`（具体产品名以打包名为准） |
| **Mobile**  | `{appData}/settings.json`     | 对齐 Capacitor `Directory.Data`（与 `plugins/` 同根），**不是**工作区 SAF 目录                                                |
| **Web**     | 浏览器持久化内的**同构 JSON** | 无真实「用户目录」；应用内提供「打开 / 导出 settings」以贴近手改体验，逻辑层仍当「用户层」                                    |

同目录建议并列（同属「用户配置」，分文件见 §6）：

```text
{userData}/
  settings.json           ← 用户层设置（壳 / library 默认 / 插件用户级键）
  sources.json            ← 远端连接簿（可含 PAT 明文）
  workspace-sessions.json ← 多工作区会话列表（打开过哪些库）
  workspace-views.json    ← 同库多视图（按 workspaceId 分桶）
  workspace-mode.json     ← 上次写入的工作区模式
  plugins/                ← 已安装第三方插件代码（D2.14）
```

**为何不放进工作区：**
语言、主题、设备名、连接簿换库不应跳变；也不该被「只拷贝库文件夹」误当成另一台机器的完整身份（连接簿在 userData）。

### 3.3 当前工作区设置

| 项       | 约定                                                                |
| -------- | ------------------------------------------------------------------- |
| 路径     | **`<工作区根>/.pixuli/settings.json`**                              |
| 根含义   | 用户选中的本机库文件夹（SSOT 根），不是 userData                    |
| 同步     | `.pixuli/` **永不同步**（D3）；设置随文件夹搬家，不随 Git push 出去 |
| 生命周期 | 打开 / 切换工作区时加载；关闭库后不再参与合并                       |

同目录内其它约定文件（旁路，§6）：

```text
<workspaceRoot>/
  .pixuli/
    settings.json     ← 工作区层设置（本层唯一权威）
    config.json       ← 库身份（workspaceId、displayName…）
    plugins.json      ← 本库启用的可选 / 第三方插件
    plugins/<id>/…    ← 插件状态数据（非设置）
    index.json · sync/ · checkpoints/ · …  ← 纯状态
  images/ · …         ← 用户资源
```

### 3.4 合并与 scope

每个设置键在 schema 上声明 `scope`，决定**允许写在哪一层**：

| scope         | 可写层                           | 工作区文件里出现该键时 |
| ------------- | -------------------------------- | ---------------------- |
| `application` | 仅用户                           | **忽略**（UI 提示）    |
| `machine`     | 仅用户（永不随库走）             | **忽略**               |
| `workspace`   | 用户 **或** 工作区（工作区优先） | 生效                   |

切工作区时：只替换工作区层文件再重算合并；`application` / `machine`
键视觉与行为保持稳定。

```mermaid
flowchart LR
  D[默认 schema] --> M[合并结果]
  U["用户 settings.json"] --> M
  W["工作区 .pixuli/settings.json"] --> M
  M --> UI[设置页 / Runtime.getSetting]
```

---

## 4. `settings.json` 文件格式（设计）

用户层与工作区层**同一格式**，便于手改、导入导出子集、插件贡献同一套 schema。

### 4.1 信封约定

```jsonc
// JSONC：允许注释与尾逗号（程序读写应尽量保格式）
{
  // 可选：便于工具识别；缺失时仍按「扁平设置对象」解析
  "$schema": "pixuli-settings",
  "schemaVersion": 1,

  // ——— 以下为设置键（点分命名空间）———
  "app.language": "zh-CN",
  "app.theme": "dark",
  "library.viewMode": "grid",
}
```

| 字段 / 规则     | 作用                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------ |
| `$schema`       | 可选标记，编辑器 / 校验器用                                                                      |
| `schemaVersion` | 文件格式版本；未知大版本拒绝或走迁移                                                             |
| **其余顶层键**  | 全部视为设置项；**只写要覆盖的键**，不要整表 dump 默认值                                         |
| 键名            | 点分命名空间：`app.*` / `library.*` / `sync.*` / `<pluginShort>.*` / `<pluginId>.*`              |
| 值类型          | schema 声明：`string` / `number` / `boolean` / `enum` / 小对象 / 数组                            |
| 校验失败        | **单键**回退默认并提示，不拖垮整文件                                                             |
| 未知键          | 保留（向前兼容）；UI 可标「未识别」                                                              |
| JSONC 读写      | ✅ 用户层与工作区 `settings.json` 可读取注释和尾逗号；程序写入时保留原文中未改动部分的注释和格式 |

**不采用**现行 `pixuli-user-config` 的 `blocks.preferences`
大包作为长期盘面格式；备份信封可在导出时**从合并结果生成**，与盘上
`settings.json` 解耦（§7）。

### 4.2 应用壳字段详表（`app.*` · 先画这一块）

应用壳 = 设置里「偏好」所覆盖的语言 / 外观 / 活动栏。  
**全部 `scope: application`**：只写用户层；工作区 `.pixuli/settings.json`
里出现则**忽略**。  
**不含**连接簿、插件启停、Library 浏览、同步策略（那些是后续块）。

#### 4.2.1 字段一览（目标键 ↔ 现状）

| 目标键            | 合法值                        | 出厂默认                                                                                                          | 作用                                                                 | **现状**（存储 / 读写）                                                                                                                                | **目标**                                                                                                           |
| ----------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `app.language`    | `zh-CN` \| `en-US`            | 启动时：读已存语言 → 否则看 `navigator` / 系统 locale；中文环境偏 `zh-CN`，否则 `en-US`（见 `resolveBootLocale`） | 界面与品牌文案语言；切工作区不变                                     | ✅ 用户层 `settings.json` 的 `app.language`（Desktop `{userData}/settings.json` / Mobile 应用数据目录 / Web `pixuli.settings.v1`）；设置 · 偏好 · 语言 | 已落地；键名 `app.language`                                                                                        |
| `app.theme`       | `system` \| `light` \| `dark` | `system`                                                                                                          | 色彩主题偏好；`system` 跟随 OS                                       | ✅ 用户层 `settings.json` 的 `app.theme`；设置 · 偏好 · 外观                                                                                           | 已落地；键名 `app.theme`；语义与合法值保持不变                                                                     |
| `app.activityBar` | `ActivityBarEntry[]`（见下）  | 内置目录全可见，顺序见目录                                                                                        | 活动栏条目**顺序**与**显隐**；插件 Activity 以动态 `id` 出现在列表中 | ✅ 用户层 `settings.json` 的 `app.activityBar`；设置 · 偏好 · 活动栏                                                                                   | 已落地；键名 `app.activityBar`；数组元素形状不变；归一化规则（补齐内置、钉住 settings、丢弃已移除 id）保留在读写层 |

#### 4.2.2 `app.activityBar` 值形状

```ts
type ActivityBarEntry = {
  id: string; // 内置或插件视图 id
  visible: boolean; // false = 不在栏上显示（仍可留在设置列表里调序）
};
```

**内置目录（现状 = 目标首期，顺序即默认顺序）：**

| `id`         | 含义       | 备注                                                   |
| ------------ | ---------- | ------------------------------------------------------ |
| `library`    | 资源库     | 可隐藏                                                 |
| `sync`       | 同步台     | 可隐藏                                                 |
| `workspaces` | 管理工作区 | 可隐藏                                                 |
| `settings`   | 设置       | **钉住**：归一化时强制 `visible: true`，不能从栏上拿掉 |

**其它约定（现状已有，目标保留）：**

| 规则        | 说明                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------- |
| 插件视图 id | 非目录内的 `id`（如 Feature 注册的 Activity）可读入并调序；卸载后由归一化与 live 插件列表对账   |
| 已移除 id   | 如历史 `keyboard`：读入时丢弃，避免残留                                                         |
| Mobile 底栏 | 最多展示 `MOBILE_ACTIVITY_BAR_MAX = 4` 个图标，超出收进「更多」——属**展示策略**，不是独立设置键 |
| 数组顺序    | 即栏上从左到右 / 从上到下的顺序                                                                 |

**默认值（等价于未写 `app.activityBar` 时）：**

```jsonc
[
  { "id": "library", "visible": true },
  { "id": "sync", "visible": true },
  { "id": "workspaces", "visible": true },
  { "id": "settings", "visible": true },
]
```

#### 4.2.3 目标用户层片段（仅应用壳）

```jsonc
// {userData}/settings.json 中与壳相关的部分（只写覆盖项）
{
  "schemaVersion": 1,
  "app.language": "zh-CN",
  "app.theme": "dark",
  "app.activityBar": [
    { "id": "library", "visible": true },
    { "id": "sync", "visible": true },
    { "id": "workspaces", "visible": false },
    { "id": "settings", "visible": true },
    { "id": "feature.lan-share", "visible": true }, // 示例：插件 Activity
  ],
}
```

导出「仅应用壳」时：可导出上述三键（或整份用户 `settings` 里所有
`app.*`），**不含** `sources` / token。

#### 4.2.4 旧持久化键对照

以下是迁移到用户层 `settings.json` 之前使用的旧键。当前读写以用户层
`settings.json` 为准，启动时**不迁移**这些旧键，并清除残留。

| 旧键                     | 旧值示例                                                | 对应用户层键                                          |
| ------------------------ | ------------------------------------------------------- | ----------------------------------------------------- |
| `i18nextLng`             | `"zh-CN"` / `"en"`（读时 `en*`→`en-US`，`zh*`→`zh-CN`） | `app.language`（规范化为 `zh-CN` \| `en-US`）         |
| `pixuli-theme`           | `"system"` \| `"light"` \| `"dark"`                     | `app.theme`                                           |
| `pixuli.activity-bar.v1` | `[{"id":"library","visible":true}, …]`                  | `app.activityBar`（先 `normalizeActivityBarEntries`） |

过渡期导出信封（今日 `pixuli-user-config` → `blocks.preferences`）与目标键对应：

| `preferences` 字段 | 目标键            |
| ------------------ | ----------------- |
| `language`         | `app.language`    |
| `theme`            | `app.theme`       |
| `activityBar`      | `app.activityBar` |

#### 4.2.5 实现进度（应用壳）

| 项                                                                                                                    | 状态                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 三字段语义与合法值                                                                                                    | ✅                                                                                                                                     |
| 设置 UI（语言 / 外观 / 活动栏）                                                                                       | ✅ `SettingsPreferencesPanel`                                                                                                          |
| 个人包 preferences 导入导出                                                                                           | ✅ 代码有；设置菜单入口暂藏                                                                                                            |
| 统一用户层 `settings` + `app.*`（Desk `userData/settings.json` / Mobile `Directory.Data` / Web `pixuli.settings.v1`） | ✅ `@pixuli/core/settings` + 启动 hydrate；**不做**旧 LS 三键迁移，启动后清除 `i18nextLng` / `pixuli-theme` / `pixuli.activity-bar.v1` |
| 工作区文件忽略 `app.*`                                                                                                | ✅ 合并时忽略；工作区写入也会丢掉 `app.*` / `machine` 键                                                                               |

### 4.3 Library（`library.*`）

浏览资源库时的视图 / 排序习惯。目标
`scope: workspace`（用户层可写「新库默认」）。

| 目标键               | 合法值                          | 默认    | 作用             | **现状**                                                                                     | **目标**                          |
| -------------------- | ------------------------------- | ------- | ---------------- | -------------------------------------------------------------------------------------------- | --------------------------------- |
| `library.viewMode`   | `grid` \| `list`                | `grid`  | 主区网格 / 列表  | ❌ **未持久化**（UI 以网格为主路径，无独立设置键）                                           | 写入用户 / 工作区 `settings.json` |
| `library.sortBy`     | `name` \| `updatedAt` \| `size` | `name`  | 排序字段         | ❌ 未持久化为设置                                                                            | 同上                              |
| `library.sortOrder`  | `asc` \| `desc`                 | `asc`   | 升降序           | ❌ 未持久化为设置                                                                            | 同上                              |
| `library.showHidden` | `boolean`                       | `false` | 是否显示点文件等 | ❌ 产品未开放                                                                                | 若开放再落地                      |
| （浏览路径）         | 库内相对路径；`""` = 根         | `""`    | 当前打开的文件夹 | ✅ 在**会话** `selectedFolderPath`（`uiStore` + `workspace-sessions`），**不是** settings 键 | 继续放会话；不进 `library.*`      |

**进度：** 键为设计占位；实现前勿在导出里承诺这些字段。

---

### 4.4 同步策略（`sync.*`）

| 目标键                 | 合法值                                                | 默认   | 作用                                 | **现状**                                                           | **目标**                                               |
| ---------------------- | ----------------------------------------------------- | ------ | ------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------ |
| `sync.ignorePatterns`  | `string[]`（gitignore 子集：`*` / `**`，无 `!` 取反） | `[]`   | 匹配路径不参与 push/pull，库内仍可见 | ✅ 工作区 `.pixuli/settings.json` 的本键；设置 · 同步可编辑        | 保持工作区 settings 键                                 |
| `sync.pullModeDefault` | `lazy` \| `all-dirty`                                 | `lazy` | 同步台 pull 预览的**默认**范围       | ✅ 工作区 `.pixuli/settings.json`；设置 · 同步可改；预览当次仍可改 | 保持：打开预览作初值，当次 `syncPanel.pullMode` 不落盘 |

**明确不是设置：**
`.pixuli/sync/state.json`、`queue.jsonl`、`conflicts.json`、检查点 —— 纯状态。

---

### 4.5 远端连接簿（`sources` · 敏感可含明文）

**载体（目标）：** `{userData}/sources.json`（与扁平 `settings`
分文件，仍属配置）。  
**现状：** Desktop `{userData}/sources.json`；Mobile 应用数据目录
`sources.json`；Web `localStorage`
`pixuli.sources.file.v1`（同构 JSON）。首次启动若文件不存在，从 `localStorage`
`pixuli.sources.v3`、`pixuli.selectedSourceId`
及 v1·v2 迁入。旧键只在新文件不存在时作为迁移来源读取，不再随连接簿更新。启动时在连接簿载入后，按其中的连接启用对应的存储插件。连接向导临时会话仍用
`pixuli-storage-session.v1` 及 legacy `pixuli-github-config` /
`pixuli-gitee-config`。

#### 文件级字段

| 字段               | 类型                  | 默认   | 作用          | 现状                                    | 目标                                      |
| ------------------ | --------------------- | ------ | ------------- | --------------------------------------- | ----------------------------------------- |
| `kind`             | `"pixuli-sources"`    | —      | 识别导出/文件 | ✅ `sources.json` 写入 `pixuli-sources` | 独立文件带 `kind`                         |
| `schemaVersion`    | `number`              | `1`    | 格式版本      | ✅ `sources.json` 写入 `1`              | 有                                        |
| `selectedSourceId` | `string \| null`      | `null` | 当前选中源    | ✅ 写入 `sources.json`；会话也会记      | 写入 sources 文件；会话可覆盖「本库绑定」 |
| `items`            | `StoredSourceEntry[]` | `[]`   | 连接列表      | ✅ 写入 `sources.json`                  | 同形迁文件                                |

#### `items[]` 条目（`StoredSourceEntry`）

| 字段                      | 类型                 | 作用                                     | 现状 | 目标            |
| ------------------------- | -------------------- | ---------------------------------------- | ---- | --------------- |
| `id`                      | `string`             | 稳定 id；会话 `boundSourceIds` 引用      | ✅   | ✅ 不变         |
| `label`                   | `string`             | 列表展示名（常为 `owner/repo`）          | ✅   | ✅              |
| `pluginId`                | `string`             | 存储插件：`github` / `gitee` / …         | ✅   | ✅              |
| `createdAt` / `updatedAt` | `number`（epoch ms） | 审计时间                                 | ✅   | ✅              |
| `config`                  | 对象（见下）         | Provider 不透明配置；**可含 token 明文** | ✅   | ✅ 明确允许明文 |

#### `config` 常见键（GitHub / Gitee）

| 键                  | 类型                          | 典型默认                                 | 作用                                | 现状        | 目标                      |
| ------------------- | ----------------------------- | ---------------------------------------- | ----------------------------------- | ----------- | ------------------------- |
| `owner`             | `string`                      | —                                        | 仓库所有者                          | ✅          | ✅                        |
| `repo`              | `string`                      | —                                        | 仓库名                              | ✅          | ✅                        |
| `branch`            | `string`                      | 常 `main`                                | 分支                                | ✅          | ✅                        |
| `token`             | `string`                      | `""`                                     | PAT **明文**                        | ✅ 已存明文 | ✅ **允许**；导出可选带上 |
| `path`              | `string`                      | 读源时缺省常当 `images`；空串 = 仓根镜像 | 远端 configRoot（D3）               | ✅          | ✅                        |
| `connectionPurpose` | `"defaultSync"` \| `"backup"` | `defaultSync`                            | 默认同步目标 vs 仅备份              | ✅ 向导写入 | ✅                        |
| `name`              | `string`（可选）              | —                                        | 保存前可作 label 来源，写入源后常删 | 编辑态      | 不强制进持久条目          |

**进度：** 语义与明文 token ✅；迁 `{userData}/sources.json`
✅；导出分文件 / 勾选含密钥 ✅ 设计、UI 部分可用（同步面板导 sources）。个人配置备份入口仍暂藏。

---

### 4.6 插件启停（工作区）

**载体：**
`<workspaceRoot>/.pixuli/plugins.json`（**不是**扁平 settings 键；属应用配置 · 启停）。

| 字段        | 类型                   | 默认                     | 作用                            | 现状              | 目标          |
| ----------- | ---------------------- | ------------------------ | ------------------------------- | ----------------- | ------------- |
| `version`   | `1`                    | `1`                      | 文件版本                        | ✅                | ✅            |
| `enabled`   | `string[]`（pluginId） | `[]`（无文件时迁移或空） | 本库启用的**官方可选 + 第三方** | ✅ 读写；换库独立 | ✅ 保持分文件 |
| `updatedAt` | ISO-8601               | 写入时                   | 最后修改                        | ✅                | ✅            |

| 规则       | 现状 / 目标                                             |
| ---------- | ------------------------------------------------------- | -------------------------------- |
| 核心插件   | 不出现在 `enabled`；始终加载                            |
| 无文件时   | 用升级前全局快照迁移一次（`pixuli.plugin-legacy-*.v1`） | 迁移逻辑保留；新库不写则全关可选 |
| 本机未安装 | 设置里提示；不自动装                                    | 同                               |

---

### 4.7 工作区会话（本机 · 选根前可读）

**载体（目标）：** `{userData}/workspace-sessions.json`  
**现状：** Desktop `{userData}/workspace-sessions.json`；Mobile 应用数据目录
`workspace-sessions.json`；Web `localStorage`
`pixuli.workspace-sessions.file.v1`（同构 JSON）。文件不存在时，从
`localStorage` `pixuli.workspace-sessions.v1` 和旧的 `pixuli.workspace.v1`
迁入。这两个旧键只在新文件不存在时作为迁移来源读取，文件载入后不再随会话更新。同库多视图和工作区模式见 §4.7.1。

#### 文件级

| 字段              | 类型                          | 作用         | 现状                                              | 目标          |
| ----------------- | ----------------------------- | ------------ | ------------------------------------------------- | ------------- |
| `kind`            | `"pixuli-workspace-sessions"` | 识别         | ✅ `workspace-sessions.json` 写入该值             | 导出/文件可带 |
| `schemaVersion`   | `1`                           | 版本         | ✅ `workspace-sessions.json` 写入 `schemaVersion` | ✅            |
| `activeSessionId` | `string \| null`              | 当前活动会话 | ✅                                                | ✅            |
| `sessions`        | 数组                          | 打开过的库   | ✅                                                | ✅            |

#### `sessions[]` 条目

| 字段                           | 类型             | 作用                          | 现状              | 目标                             |
| ------------------------------ | ---------------- | ----------------------------- | ----------------- | -------------------------------- |
| `id`                           | `string`         | 会话 id                       | ✅                | ✅                               |
| `title`                        | `string`         | 页签/列表名                   | ✅                | ✅                               |
| `rootPath`                     | `string`         | 本机根路径或虚拟根 id         | ✅                | ✅                               |
| `workspaceId`                  | `string`         | 与 `.pixuli/config.json` 对齐 | ✅                | ✅                               |
| `folderLabel` / `absolutePath` | `string?`        | 展示 / 绝对路径缓存           | ✅                | ✅                               |
| `selectedFolderPath`           | `string`         | 浏览记忆；`""` = 库根         | ✅                | ✅ 仍会话，不进 library settings |
| `selectedSourceId`             | `string \| null` | 本会话选中源                  | ✅                | ✅                               |
| `boundSourceIds`               | `string[]`       | 本库绑定的源 id               | ✅                | ✅                               |
| `sceneProfileId`               | `string \| null` | 场景包（后置）                | ✅ 字段有；未接线 | 后置                             |
| `createdAt` / `updatedAt`      | `number`         | 时间                          | ✅                | ✅                               |

### 4.7.1 同库多视图与工作区模式

**同库多视图：** Desktop `{userData}/workspace-views.json`；Mobile 应用数据目录
`workspace-views.json`；Web `localStorage` `pixuli.workspace-views.file.v1`
（同构 JSON）。按 `workspaceId` 分桶，属浏览记忆，不进库内
`.pixuli/`。文件不存在时，从 `localStorage` `pixuli.workspace-views.v1`
迁入。该旧键只在新文件不存在时作为迁移来源读取，文件载入后不再随视图更新。文件无法读取或无法解析时，本次运行不覆盖原文件。

```jsonc
{
  "kind": "pixuli-workspace-views",
  "schemaVersion": 1,
  "byWorkspaceId": {
    "workspace-id": {
      "activeViewId": "view-1",
      "views": [
        {
          "id": "view-1",
          "title": "库根",
          "selectedFolderPath": "",
          "createdAt": 0,
          "updatedAt": 0,
        },
      ],
    },
  },
}
```

**工作区模式：** Desktop `{userData}/workspace-mode.json`；Mobile 应用数据目录
`workspace-mode.json`；Web `localStorage` `pixuli.workspace-mode.file.v1`
（同构 JSON）。`mode` 为 `"local"` 或 `null`。文件不存在时，从 `localStorage`
`pixuli.workspaceMode.v1`
迁入。该旧键只在新文件不存在时作为迁移来源读取。启动恢复仍以会话里的库根为准，不靠这一项单独打开库。

```jsonc
{
  "kind": "pixuli-workspace-mode",
  "schemaVersion": 1,
  "mode": "local",
}
```

---

### 4.8 库身份（`.pixuli/config.json`）

| 字段            | 类型                 | 默认               | 作用             | 现状      | 目标                                                |
| --------------- | -------------------- | ------------------ | ---------------- | --------- | --------------------------------------------------- |
| `schemaVersion` | `1`                  | `1`                | 版本             | ✅        | ✅                                                  |
| `workspaceId`   | UUID                 | 新库生成           | 库稳定身份       | ✅        | ✅                                                  |
| `displayName`   | `string`             | `"Pixuli Library"` | 展示名           | ✅        | ✅；是否升为可编辑设置另议                          |
| `createdAt`     | ISO-8601             | 创建时             | 创建时间         | ✅        | ✅                                                  |
| `bindings`      | `WorkspaceBinding[]` | `[]`               | 引擎侧绑定元数据 | ✅ 结构有 | 与 UI 地址簿分工保持清晰；**不**替代 `sources.json` |

`WorkspaceBinding`：`id`、`label`、`pluginId`、`configRoot`、`config`。

---

### 4.9 插件配置字段（按插件）

插件设置项写入扁平
`settings.json`，键位于插件命名空间内。插件的运行状态仍可保存在 `data.json`
或本机存储中。

#### 4.9.1 LAN Share（`feature.lan-share` / 短前缀 `lanShare.*`）

| 目标键                         | 合法值                              | 默认           | scope       | 作用                             | **现状**                                                                                                                         | **目标**                              |
| ------------------------------ | ----------------------------------- | -------------- | ----------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `lanShare.import.targetFolder` | `string`（库内相对路径；`""` = 无） | `""`           | `workspace` | 导入默认目标夹                   | ✅ 插件设置项（`workspace` scope，写工作区 `.pixuli/settings.json`；`""` = 未记忆）；旧 `data.json` 的 `targetFolder` 一次性迁入 | **已落地**（经 `PluginApi.settings`） |
| `lanShare.import.strategy`     | `skip` \| `overwrite` \| `replace`  | `skip`         | `workspace` | 重名：跳过 / 覆盖 / 先清空再导入 | ✅ 同上；旧 `data.json` 的 `strategy` 一次性迁入                                                                                 | **已落地**                            |
| `lanShare.deviceName`          | `string`                            | 空或 OS 主机名 | `machine`   | 局域网展示名                     | ❌ **无独立持久设置**（Host 用运行时/系统名）                                                                                    | 用户层 settings；禁止进工作区文件     |

Host 启停、token 轮换等属**运行时状态**，不进上述设置键。

#### 4.9.2 操作日志（`feature.operation-log`）

| 项        | 现状                                                                                                               | 目标（配置 vs 状态）                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| 日志正文  | 有工作区 → `.pixuli/plugins/<id>/data.json` `{ version, logs }`；无工作区 → `localStorage` `pixuli-operation-logs` | **状态**，不进 settings                                          |
| `maxLogs` | 代码常量 `10000`                                                                                                   | 若做成可调 → `operationLog.maxLogs`（`workspace`）；否则保持常量 |
| 启用与否  | 随插件启停（`plugins.json` / 核心）                                                                                | 启停表，不单开设置键                                             |

#### 4.9.3 Notes（`ext.notes`）

| 目标键 / 数据    | 合法值                                     | 默认           | 作用                 | **现状**                                                                                                                                                                                                   | **目标**                                                                                                                |
| ---------------- | ------------------------------------------ | -------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `ext.notes.root` | 库内相对路径；`""` = 工作区根              | `""`           | 笔记树根             | ✅ 插件设置项 `ext.notes.root`（`workspace` scope，写工作区 `.pixuli/settings.json`）；设置 → 笔记 可改；旧 `data.json` 的 `root` / 全局 `localStorage` 一次性迁入后删除 `pixuli.plugin.ext.notes.root.v1` | **已落地**（v0.6.3）：经 `PluginApi.settings` 读写                                                                      |
| 侧栏展开 / 宽度  | `boolean` / `number` px，夹紧 `[240, 520]` | `true` / `320` | 宽屏侧栏             | ✅ localStorage `pixuli.plugin.ext.notes.ui.v1`：`{ [工作区根路径]: { "ext.notes.sidebar.open", "ext.notes.sidebar.width" } }`（最多 50 个工作区）                                                         | **已落地**：本机 UI 偏好，不进插件设置 / 不同步；按工作区分桶；无记录时回退旧全局键 `…sidebar.v1` / `…sidebar-width.v1` |
| 目录树展开       | `{ [笔记根]: string[] }`                   | 仅笔记根       | 记住展开的笔记文件夹 | ✅ localStorage `pixuli.plugin.ext.notes.ui.v1` 的 `ext.notes.tree.expanded`；按工作区和笔记根分桶，本机保存，不同步                                                                                       |
| 书签列表         | `string[]` 路径                            | `[]`           | 收藏的笔记路径       | ✅ 工作区 `data.json`：`{ version: 1, bookmarks, lastOpenedPath }`（`root` 为旧字段，仅迁移读取）                                                                                                          | **偏状态/库内容索引**；可留 data.json，或仅导出「插件包」时可选带                                                       |
| 上次打开         | 库内相对路径或空                           | 空             | 重进笔记时恢复       | ✅ 工作区 `data.json` 字段 `lastOpenedPath`                                                                                                                                                                | **状态**，留 data.json                                                                                                  |
| Zen 模式         | 布尔                                       | 关             | 沉浸阅读             | ⚠️ **仅会话 UI 状态**，不落盘                                                                                                                                                                              | 若要记忆 → `ext.notes.zenModeDefault`；否则保持非配置                                                                   |

#### 4.9.4 Graph（`ext.graph`）

| 目标键 / 数据    | 合法值                    | 默认    | 作用         | **现状**                                                                               | **目标**                              |
| ---------------- | ------------------------- | ------- | ------------ | -------------------------------------------------------------------------------------- | ------------------------------------- |
| `ext.graph.root` | 库内相对路径              | `graph` | 图谱根目录   | ✅ 插件设置项（`workspace` scope，写工作区 `.pixuli/settings.json`）；设置 → 图谱 可改 | **已落地**（经 `PluginApi.settings`） |
| 节点与 schema    | `node.md` / `schema.json` | —       | 库内容       | ✅ 写在图谱根下；可随库同步                                                            | **不是**设置；属工作区文件            |
| 选中节点等 UI    | —                         | —       | 本机交互状态 | ✅ `.pixuli/plugins/ext.graph/`                                                        | **状态**，留插件目录                  |

#### 4.9.5 Reader（`ext.reader`）

| 项          | 现状                                                          | 目标                    |
| ----------- | ------------------------------------------------------------- | ----------------------- |
| 设置键      | 无独立 `contributes.settings`                                 | 若有阅读偏好再声明      |
| 进度 / 书签 | `.pixuli/plugins/ext.reader/data.json`（含 `lastOpenedPath`） | **状态**，不进 settings |

#### 4.9.6 图床（`feature.image-host`）

当前无插件设置键。启停在工作区 `.pixuli/plugins.json`；列表与复制是运行时行为。

#### 4.9.7 第三方通则

- 设置键强制 **`pluginId.`** 前缀；`scope` 由 manifest 声明。
- 大体量 / 高频 → 继续 `.pixuli/plugins/<id>/data.json`。
- 未在 manifest 声明的 localStorage 键：迁移进 settings 或标明废弃。

---

### 4.10 易混项：UI 记忆（默认不进「配置导出」）

| 项                           | 现状                                  | 是否算配置目标                          |
| ---------------------------- | ------------------------------------- | --------------------------------------- |
| 搜索历史                     | `pixuli_search_history`（最多 10 条） | ❌ UI 记忆；可不进个人包                |
| 同步台当次 `pullMode` / 预览 | 内存 `syncPanel`                      | 仅当次；默认值见 `sync.pullModeDefault` |
| 连接向导临时会话             | `pixuli-storage-session.v1`           | ❌ 临时                                 |
| Runtime 安装记录             | `pixuli.plugin-runtime.v1`            | 安装态；启停权威在 `plugins.json`       |
| Web FSA / Mobile SAF 句柄    | IndexedDB / 系统授权                  | ❌ 授权材料，非手改 settings            |

---

### 4.11 合并示例（多域）

**用户** `{userData}/settings.json`：

```jsonc
{
  "schemaVersion": 1,
  "app.language": "zh-CN",
  "app.theme": "dark",
  "app.activityBar": [
    { "id": "library", "visible": true },
    { "id": "sync", "visible": true },
    { "id": "workspaces", "visible": true },
    { "id": "settings", "visible": true },
  ],
  "library.viewMode": "list",
  "lanShare.deviceName": "Starsky-MacBook",
}
```

**工作区** `<root>/.pixuli/settings.json`：

```jsonc
{
  "schemaVersion": 1,
  "library.viewMode": "grid",
  "sync.ignorePatterns": ["tmp/**", "*.local"],
  "sync.pullModeDefault": "lazy",
  "lanShare.import.targetFolder": "inbox/lan",
  "lanShare.import.strategy": "skip",
  "ext.notes.root": "notes",
  "ext.graph.root": "graph",
}
```

**连接簿**（另文件，可含明文）：见 §4.5 / §6.1。  
**启停：** `.pixuli/plugins.json` →
`{ "version": 1, "enabled": ["gitee", "feature.lan-share", "feature.image-host", "ext.notes"], "updatedAt": "…" }`。

---

## 5. 插件如何贡献设置（契约已落地；界面由插件自己写）

> 已实现：manifest
> `contributes.settings`（键、类型、默认值、scope 的**数据契约**）+
> `PluginApi.settings`（见
> [plugins-runtime.md](plugins-runtime.md)）；使用者为笔记 `ext.notes.root`、LAN
> `lanShare.import.*`、图谱 `ext.graph.root`。
>
> **设置界面不由 App 按 schema 生成**：插件通过 `registerSettingsSection`
> 提供菜单名与渲染组件，表单内容（控件、文件夹选择器、校验提示）由插件自己实现，App 只负责分区菜单与挂载。笔记、LAN、图谱都是这样。

manifest（示意）：

```jsonc
{
  "contributes": {
    "settings": [
      {
        "key": "lanShare.import.targetFolder",
        "type": "string",
        "default": null,
        "scope": "workspace",
        "descriptionKey": "lanShare.settings.targetFolder",
      },
      {
        "key": "lanShare.import.strategy",
        "type": "string",
        "enum": ["skip", "overwrite", "replace"],
        "default": "skip",
        "scope": "workspace",
        "descriptionKey": "lanShare.settings.strategy",
      },
      {
        "key": "lanShare.deviceName",
        "type": "string",
        "default": "",
        "scope": "machine",
        "descriptionKey": "lanShare.settings.deviceName",
      },
    ],
  },
}
```

| 规则           | 说明                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 读写           | 只经 Runtime「读合并值 / 写指定层」；插件**不**自己拼 `.pixuli/settings.json` 路径                                       |
| 命名空间       | 内置短前缀；第三方强制 `pluginId.`                                                                                       |
| UI             | 设置界面由插件通过 `registerSettingsSection` 提供菜单名与渲染组件，表单内容由插件自己实现；同时允许高级用户直接编辑 JSON |
| 与 `data.json` | **设置**进 `settings.json`；**大体量或高频状态**仍落 `.pixuli/plugins/<id>/data.json`（如操作日志）                      |

---

## 6. 旁路文件格式（设计：分文件仍属配置）

与扁平 `settings.json`
键并列的配置载体；**故意分文件**是为了生命周期清晰（连接簿 ≠ 主题；启停 ≠ 库视图），不是把它们踢出「配置」范围。

### 6.1 远端连接簿（用户数据目录）

**路径（设计）：** `{userData}/sources.json`  
**作用：** 本机远端连接配置（应用配置 · 连接簿）。**允许存 PAT 等明文**：本地生成、用户保管；导出是否带密钥由用户勾选（§7）。

```jsonc
{
  "kind": "pixuli-sources",
  "schemaVersion": 1,
  "selectedSourceId": "src_xxx",
  "items": [
    {
      "id": "src_xxx",
      "pluginId": "github",
      "label": "owner/repo",
      "config": {
        "owner": "owner",
        "repo": "repo",
        "branch": "main",
        "path": "", // configRoot；空 = 仓根
        "connectionPurpose": "defaultSync", // 或 backup
        "token": "ghp_…", // 明文密钥：本地配置的一部分；勿提交到 Git
      },
    },
  ],
}
```

| 字段           | 作用                                           |
| -------------- | ---------------------------------------------- |
| `items[].id`   | 稳定 id；工作区会话用 `boundSourceIds` 引用    |
| `pluginId`     | 存储插件（`github` / `gitee` / …）             |
| `config.path`  | 远端 configRoot                                |
| `config.token` | 访问令牌明文（用户本地配置；换机靠导入或重填） |

工作区**不**复制整份地址簿；只在会话里绑定用到的 `sourceId`。

### 6.2 工作区会话列表（用户数据目录）

**路径（设计）：** `{userData}/workspace-sessions.json`  
**作用：** 「本机打开过哪些库、活动哪个、浏览记忆」——必须在选根**之前**可读，故不能放进库内
`.pixuli/`。

```jsonc
{
  "kind": "pixuli-workspace-sessions",
  "schemaVersion": 1,
  "activeSessionId": "sess_1",
  "sessions": [
    {
      "id": "sess_1",
      "title": "旅行素材",
      "rootPath": "/Users/me/PixuliLibs/travel",
      "workspaceId": "与 .pixuli/config.json 对齐",
      "selectedFolderPath": "images/2024",
      "selectedSourceId": "src_xxx",
      "boundSourceIds": ["src_xxx"],
      "sceneProfileId": null,
      "createdAt": 0,
      "updatedAt": 0,
    },
  ],
}
```

Web 另存 FSA 句柄（IndexedDB）；Mobile 另存 SAF
URI——属于授权材料，仍不进 settings。同库多视图与工作区模式分别落在同目录的
`workspace-views.json` 与 `workspace-mode.json`（见 §4.7.1）。

### 6.3 库身份 `.pixuli/config.json`

**路径：** `<workspaceRoot>/.pixuli/config.json`  
**作用：** 库的稳定身份与展示名（**不是**可合并 settings 键）。

```jsonc
{
  "schemaVersion": 1,
  "workspaceId": "uuid",
  "displayName": "Pixuli Library",
  "createdAt": "ISO-8601",
  "bindings": [], // 历史 / 引擎绑定元数据；与 UI 地址簿分工以落地时为准
}
```

### 6.4 插件启停 `.pixuli/plugins.json`

**路径：** `<workspaceRoot>/.pixuli/plugins.json`  
**作用：** 本库启用哪些可选 / 第三方插件（应用配置 · 启停；对标 VS
Code 扩展启停，与扁平 settings 分文件）。

```jsonc
{
  "version": 1,
  "enabled": ["gitee", "feature.lan-share", "feature.image-host", "ext.notes"],
}
```

| 字段      | 作用                                               |
| --------- | -------------------------------------------------- |
| `enabled` | 启用的 pluginId 列表；核心插件不出现在此（始终开） |

### 6.5 插件状态目录

**路径：**
`<workspaceRoot>/.pixuli/plugins/<pluginId>/data.json`（及同目录其它文件）  
**作用：** 日志、缓存、非设置类状态；体积可变、可频繁写。**不属于**
§2 配置范围。

---

## 7. 导入 / 导出（设计）

**跨设备迁移只走本节的手动导出 / 导入**：用户配置不同步到远程仓库（见 D2.15）。

**可以。**
不同场景导出**不同文件（或同一信封里的不同块）**；导入时按块**合并进本机对应层**，互不要求一次到位。

### 7.1 导出场景

| 场景                     | 导出什么                                                                                           | 敏感信息                                 | 典型用途                                |
| ------------------------ | -------------------------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------- |
| **仅应用壳配置**         | 语言、主题、活动栏、library 默认、同步策略默认、已贡献的非连接类插件键等（用户层 `settings` 子集） | 无                                       | 分享主题/布局习惯；换机先恢复「怎么用」 |
| **仅连接 / 敏感配置**    | 远端连接簿（`sources`，含或不含 `token`）                                                          | **有**（token 由用户勾选是否写入该文件） | 单独保管密钥包；或只迁连接、壳配置另说  |
| **插件相关（可选细分）** | 某插件命名空间键；或工作区 `plugins.json` 启停列表                                                 | 视插件而定                               | 迁 LAN 导入策略、Notes 偏好等           |
| **全部（个人包）**       | 上述组合进**一个信封**（多 `blocks`），或打成多个文件的一包                                        | 由勾选决定是否带 token                   | 整机备份 / 换电脑一次带走               |
| **工作区**               | 拷贝库目录（含 `.pixuli/settings.json`、`plugins.json`…）                                          | 一般**不含** userData 里的连接簿         | 库搬家；连接仍靠用户层导入或重填        |

示意（分文件）：

```text
pixuli-app-settings.json      ← 壳 + library + 非敏感插件键
pixuli-sources.json           ← 连接簿（可选含 token）
pixuli-user-config.json       ← 全量信封：blocks 里同时带 preferences + sources + …
```

示意（全量信封，按块勾选）：

```jsonc
{
  "kind": "pixuli-user-config",
  "schemaVersion": 1,
  "exportedAt": "…",
  "blocks": {
    "appSettings": {
      /* 扁平 settings 子集 */
    },
    "sources": {
      /* 连接簿；token 随导出选项 */
    },
    // 将来可加 "workspacePlugins": { "enabled": […] } 等
  },
}
```

### 7.2 导入与合并

| 规则         | 说明                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| **按块合并** | 只导入「应用配置」文件 → 只改用户层 settings；只导入连接簿 → 只改 sources；两者先后导入 = 等价于分步合并成全量    |
| **全量包**   | 一次写入多个块；未包含的块**不动**本机已有值                                                                      |
| **覆盖粒度** | 同块内按产品约定：settings 建议**按键覆盖**（缺键保留本机）；sources 可整表替换或按 `id` 合并（落地时二选一写清） |
| **层安全**   | 不把 `application` / `machine` 键写进工作区 `.pixuli/settings.json`                                               |
| **敏感确认** | 导入含 token 的文件时提示「将写入本机配置」；导出含 token 时提示勿提交公开仓库                                    |
| **未知块**   | 跳过并记入 `skippedBlocks`，不导致整次失败                                                                        |

```text
本机用户层          导入 A（仅 app）     导入 B（仅 sources）
settings ────────►  合并 A ──────────►  settings'（已含 A）
sources  ────────────────────────────────► 合并 B → sources'
         （也可一次导入「全量包」= A∪B）
```

原则补充：校验失败的单键跳过；工作区配置以拷库为主，个人导出主路径服务
**userData 层**。

---

## 8. 现状对照（实现尚未对齐设计时）

| 设计                                             | 现状                                                                                                                                                  |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{userData}/settings.json`（及 Web/Mobile 同构） | ✅ 壳三键已落地（§4.2）；library.\* 等多数字段尚未存在（§4.3）                                                                                        |
| `<root>/.pixuli/settings.json`                   | ✅ 路径 + 切库加载合并；已接入 `sync.ignorePatterns` / `sync.pullModeDefault`（§4.4），以及 `lanShare.import.*` / `ext.notes.root` / `ext.graph.root` |
| `sync.ignorePatterns`                            | ✅ 工作区 `settings.json`（§4.4）                                                                                                                     |
| `{userData}/sources.json`（可含明文 token）      | ✅ Desktop / Mobile 文件；Web 同构 JSON `pixuli.sources.file.v1`（§4.5）                                                                              |
| 插件启停                                         | `.pixuli/plugins.json` 已落地（§4.6）                                                                                                                 |
| 会话文件                                         | ✅ Desktop / Mobile `workspace-sessions.json`；Web 同构 JSON（§4.7）                                                                                  |
| 同库多视图 / 工作区模式                          | ✅ Desktop / Mobile `workspace-views.json`、`workspace-mode.json`；Web 同构 JSON（§4.7.1）                                                            |
| Notes 侧栏/根                                    | 侧栏：localStorage 按工作区分桶；根：`ext.notes.root` 在工作区 settings.json（§4.9.3）                                                                |
| Graph 根 / Reader 进度                           | 根：`ext.graph.root` 在工作区 settings.json（§4.9.4）；阅读进度 / 书签在 `plugins/ext.reader/`（§4.9.5）                                              |
| 个人备份 UI                                      | transfer 保留；菜单暂藏                                                                                                                               |
| JSONC                                            | ✅ 用户层与工作区 `settings.json` 支持注释和尾逗号；写回时保留未改动部分的注释和格式                                                                  |

个人配置信封（过渡期仍可用）：

```jsonc
{
  "kind": "pixuli-user-config",
  "schemaVersion": 1,
  "exportedAt": "…",
  "blocks": {
    "preferences": { "language": "zh-CN", "theme": "dark", "activityBar": [] },
    "sources": { "selectedSourceId": "…", "items": [] },
  },
}
```

设置 · 同步面板今日只导入导出 `sources` 块。旧 `pixuli-settings`
/ 单插件 JSON 仍可解析。

---

## 9. 相关文档与代码

| 主题             | 位置                                                    |
| ---------------- | ------------------------------------------------------- |
| 决策全文         | [DECISIONS.md](../DECISIONS.md) D2.14 / D2.15 / D3 / D5 |
| 架构摘要         | [architecture.md](./architecture.md)                    |
| 插件启停与 data  | [plugins-runtime.md](./plugins-runtime.md)              |
| 过渡期信封实现   | `packages/core/src/user-config/`                        |
| 工作区路径常量   | `packages/core/src/vault/paths.ts`                      |
| 分层合并 / scope | `packages/core/src/settings/`                           |
| 工作区 settings  | `packages/core/src/vault/workspaceSettings.ts`          |
| App 加载器       | `app/src/features/settings/layeredSettings.ts`          |
| 同步忽略（现状） | `packages/core/src/vault/syncIgnore.ts`                 |
| 源地址簿（现状） | `app/src/features/settings/sourceStore.ts`              |
