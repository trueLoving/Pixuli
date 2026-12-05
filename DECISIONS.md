# DECISIONS

> 产品与架构「为什么这样定」。进度见 [PLANS.md](./PLANS.md) 与 GitHub Issues。

---

## D1 · 为什么从 1.x 走向 2.0

1.x 本质是**远端图床客户端**：列表与上传贴着 Git
API，断网难用，删改与远端纠缠，工程面偏碎（独立 RN、曾探索 Server/WASM）。

需求扩大为：用开源云（GitHub /
Gitee 等）管自己的图、文档、视频——**云是同步与外链通道，本机工作区才是真相**。

| 决策        | 选择                                              |
| ----------- | ------------------------------------------------- |
| 产品主轴    | **本地工作区**；远端 = 可选同步 + 复制链接        |
| 官方 Server | **不做**                                          |
| 库内增删改  | **仅本地**；与同步分离                            |
| 工程        | 单仓 `app` + `@pixuli/core` + `@pixuli/storage-*` |

### 相对 1.x

| 维度     | 1.x                | 2.0                    |
| -------- | ------------------ | ---------------------- |
| 数据主轴 | 配源 → 读写远端    | 先开本地目录；同步显式 |
| 对象     | 以图为主           | 图 / PDF / 视频等同库  |
| Mobile   | 独立 Expo RN       | Capacitor，同 UI       |
| 存储     | 应用内硬编码       | provider 插件          |
| 展示     | 幻灯片 / 时间线等  | 已裁剪；资源库为主     |
| 后端     | 曾探索 Nest / WASM | 无官方 Server          |
| 删改     | 易与远端缠在一起   | 仅本地；同步单独入口   |

不建议新用户安装 1.x tag。

---

## D2 · 相关决策（摘要）

| ID    | 决策                        | 要点                                             |
| ----- | --------------------------- | ------------------------------------------------ |
| D2.1  | 无官方 NestJS Server        | 存储走 Provider                                  |
| D2.2  | core / provider 禁止依赖 UI | 契约可独立演进                                   |
| D2.3  | UI 内联 `app/src/ui`        | 少一层包税                                       |
| D2.4  | 展示裁剪                    | 聚焦资源管理                                     |
| D2.5  | Mobile = Capacitor          | 与 Web/Desktop 同 UI                             |
| D2.6  | 默认 TypeScript             | 业务 `.ts`/`.tsx`                                |
| D2.7  | 外链 = 复制链接             | 无用户向「发布」                                 |
| D2.8  | 处理在库内弹窗              | 按类型扩展；结果仅本机写回                       |
| D2.9  | 用户安装插件端策略          | 仅 Desktop + Mobile；**Web 永不开放**            |
| D2.10 | App 核心精简 + 插件扩展场景 | 首启最轻；特性进插件；场景包挂工作区会话（后置） |

### D2.9 · 用户安装插件（external）三端策略

| 端      | Builtin 官方插件 | 用户自行安装 / 卸载（external）         |
| ------- | ---------------- | --------------------------------------- |
| Web     | 有               | **不做**（无 sideload / 远程脚本）      |
| Desktop | 有               | **做**（本机目录；Loader PoC 已有）     |
| Mobile  | 有               | **做**（应用私有目录；Loader PoC 已有） |

理由：Web 无法安全、持久地托管第三方代码（CSP、无可靠本机插件目录、供应链风险）；Desktop
/ Mobile 具备应用私有文件系统，与 Obsidian 式本机插件一致。商店 UI
/ 签名仍可后置，但不改变「Web 不装第三方」边界。

详见 [docs/plugins-runtime.md](docs/plugins-runtime.md)。

### D2.10 · App 核心精简与插件扩展场景

**目的（两条）：**

1. **首启尽量轻**：默认能力集小，体验围绕最短主路径，不把可选增强堆进第一眼。
2. **用插件体系覆盖多样需求**：特性 / 增强从 App 剥离为插件；用户按需启用 builtin 或（Desk/Mobile）安装 external；后续可用**场景化插件包**（清单导入 → 批量启停/安装）组合能力。

**分端产品角色（与 D2.9 配套，接受能力不对称）：**

| 端                   | 产品偏向                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Web**              | **快速使用的小工具**：浏览器内核心链路 + 启停 builtin；不提供第三方安装；**不做 PWA**（可安装 / 离线壳）                 |
| **Desktop / Mobile** | **深度使用、高度自定义**：同核心链路 + 离线安装 / 卸载 external + 更重的平台能力（如局域网等）；持久化客户端以这两端为准 |

三端共壳、主路径对齐；差的是**扩展深度**，不是两套产品。官方增强优先做成
**builtin（可默认关）**，避免「只装桌面才能用到的官方能力」。

**Web 不做 PWA：** 持久化与「装成 App」已有 Desktop / Mobile；再维护 Service
Worker / manifest / 离线缓存只会抬成本，并与「Web
= 轻入口」定位冲突。浏览器里打开即用即可。

| 层                 | 职责                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------- |
| **App**            | 核心链路与壳：本机 Vault / 库浏览、同步引擎挂钩、复制链接、平台适配器、Plugin Runtime 宿主                           |
| **插件**           | 可选能力：Storage / Kind / Feature（如局域网、操作日志等）                                                           |
| **场景包（后置）** | 命名的 `SceneProfile`：一组 pluginId + 启用态（及可选安装源）；**绑定工作区会话**（§4.1 页签），不另造窗口级插件矩阵 |

**场景包与页签（产品口径，实现后置）：**

- 用户说的「多窗口」= Chrome 式**工作区页签会话**（含首页 / 最近会话启动器），见
  [docs/product.md](docs/product.md) §4.1。
- 灵活性来自「每会话一套 SceneProfile」：换页签 = 换库 + 换能力面；Runtime 仍进程级安装，按活动会话过滤 UI
  / Feature 贡献。
- 落地顺序：单插件生命周期稳定 → SceneProfile 数据与切换 → 多工作区页签挂载
  `sceneProfileId`。不与系统多窗口、快捷键场景栈混名。

**核心链路（默认应在）：**
本机保管 → 浏览 / 上传 / 编辑（基础 Kind）→ 显式同步（默认以 GitHub 为官方同步入口）→ 复制远端链接；同步成功后的本地检查点等
**Vault 安全轨留在核心，不做可关插件**。

**默认开关经验（产品口径，非一次性搬迁清单）：**

| 类型                        | 例子                         | 默认                     |
| --------------------------- | ---------------------------- | ------------------------ |
| 主路径所需                  | GitHub Storage、基础 Kind    | 开                       |
| 并行 / 可选同步或强平台增强 | Gitee；局域网（Desk/Mobile） | 关或按平台显式（目标态） |
| 旁路可观测                  | 操作日志                     | 开（目标态可关）         |
| Vault 契约                  | 同步检查点                   | **非可选插件**           |

**工程约束：** Storage / Kind / UI 槽已有；Feature API（settings / command /
overlay / events / host / `PluginApi.app`）已落地；`manifest.platforms`
由插件自声明（缺省全平台）。官方 **LAN** =
`@pixuli/feature-lan-share`（Desk+Mobile，默认开）；官方 **操作日志** =
`@pixuli/feature-operation-log`（全平台，默认开；App 经
`PLUGIN_EVENT.operationLogAdd` 写入）。官方 **Gitee
builtin 默认关闭**（`defaultEnabled: false`）。场景包（挂工作区会话）与商店、多页签实现均后置；Web 仍遵守 D2.9。

与 [#126](https://github.com/trueLoving/Pixuli/issues/126) 同向。详见
[docs/product.md](docs/product.md)、[docs/plugins-runtime.md](docs/plugins-runtime.md)。

---

## D3 · 同步路径（configRoot）与 manifest

| 项                        | 选择                                          |
| ------------------------- | --------------------------------------------- |
| 远端 `path`               | **configRoot**（可为空 = 仓根镜像）           |
| 路径映射                  | 工作区相对路径 ↔ 远端相对 configRoot **1:1** |
| `.pixuli/`                | **永不同步**                                  |
| `.metadata/manifest.json` | **同步**；描述本层直接文件                    |
| UI                        | 本层浅列表；进夹可懒拉                        |
| 兼容                      | 不做 1.x 路径迁移                             |

详见 [docs/architecture.md](docs/architecture.md)。

---

## D4 · 库内条目类型用 Asset\*

产品对象已是图 / PDF / 视频 / Markdown / txt 等同库，契约层条目与 Storage API 用
`Asset*`（如
`types/asset.ts`、`StorageProvider.listAssets/uploadAsset`、`assetStore`）。位图
**process**（压缩/裁剪/转换）在 `@pixuli/kind-image`；core 仅保留
`AssetCaptureMetadata`（sidecar）与栅格宽高探测等跨类型基础设施。

---

## D5 · 同步忽略规则（本机）

| 项             | 选择                                                          |
| -------------- | ------------------------------------------------------------- |
| 规则文件       | `.pixuli/sync-ignore.json`（落在永不同步目录）                |
| 范围           | 工作区级；push / pull 双向跳过匹配路径                        |
| 库内           | 匹配文件仍可见、可编辑；过滤只作用于同步                      |
| 已同步后加忽略 | **不自动删远端**；仅停止后续同步                              |
| 匹配语义       | gitignore 子集（`*` / `**` / 精确路径）；v1 无 `!` 取反       |
| 与系统排除     | 分开：`.pixuli/` 硬排除 + 用户 ignore + 扩展名/白名单拉取策略 |

详见 [docs/architecture.md](docs/architecture.md)。

新增重大取舍时追加 `D6…`，并在 PR / Issue 引用编号。
