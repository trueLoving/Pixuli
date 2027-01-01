# 变更日志

本文记录 Pixuli 各平台（Desktop、Web、Mobile）的重要变更。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)，版本号遵循
[语义化版本](https://semver.org/lang/zh-CN/)。

---

## [Unreleased]

**基线产品版本：2.0.0**（三端统一 semver，相对 1.x 为 MAJOR）。当前 GitHub 预发布为
[`v2.0.0-alpha.0`](https://github.com/trueLoving/Pixuli/releases/tag/v2.0.0-alpha.0)。正式 tag 预计为
`v2.0.0-desktop`、`v2.0.0-android`、`v2.0.0-web`。发版要点见
[docs/architecture.md](docs/architecture.md)。延后 / 不做见 [PLANS.md](PLANS.md)
与 [docs/product.md](docs/product.md)。

2.0 是**本地优先的资源工作区**：本机文件夹为 SSOT；GitHub /
Gitee 经同步插件；外链靠复制链接。Web / Desktop / Mobile 共用 `app`。

### 新增

- **本地工作区**
  — 打开或创建本机文件夹；库内添加 / 删改 / 移动只动本机，不自动上云
- **显式同步** — pull / push；同步成功后本机检查点可恢复
- **复制链接** — 无「发布」；无连接 / 仅本地 / 已同步公开链接三态引导
- **文件类型** — 图片 / PDF / Markdown
  / 文本 / 视频同库预览；无预览贡献时降级下载打开
- **插件运行时** — 核心常开；官方可选默认关（Gitee、局域网共享、图床）；Desktop
  / Mobile 可离线安装第三方（阅读、笔记、图谱）
- **操作日志** — 活动栏视图；同步成功 / 失败写入 `SYNC` 记录，可导出
- **工作区会话** — 管理多个本地库；同库多视图页签（场景包 SceneProfile 仍后置）
- **Mobile 工作区** — 应用沙箱默认；可选 Android SAF 打开本机文件夹
- **官网** — `website/` 产品介绍与场景

### 变更

- 资源库不再提供复制链接；库只做本机文件管理（D2.16）
- 资源库检查器不再放置禁用的 AI 占位按钮（D2.17）
- 数据主轴从「配置源后读写远端」改为「先开本地目录，再显式同步」
- 存储改为 `StorageProvider` 插件；应用不直接堆 Git API 细节
- UI 内联在 `app/src/ui`；三端同一套界面
- 图片处理使用 Canvas 裁剪 / 转换，结果写回原文件夹（仅本机）
- Gitee 走直连 raw URL；默认不再提供 Host 代理
- Web 为浏览器轻入口，不做 PWA
- 展示名与磁盘文件名一致；入库不再默认加时间戳前缀
- PAT 存在本机连接簿，不进 `.pixuli/`，不随 Git 同步

### 移除

- 幻灯片、时间线、照片墙与 3D 画廊
- 1.x 浏览模式 Tab 与独立「照片 · 压缩 · 转换 · 设置」导航
- Web 占位路由 `analyze`、`edit`、`generate`
- Expo React Native 的 `apps/mobile`；Mobile 改为 Capacitor Android
- 官方 NestJS Server、WASM / `pixuli-wasm`、`archive/`
- 又拍云等 1.x 仓库源

### 迁移说明

| 若你曾使用…                                | 现在…                                                       |
| ------------------------------------------ | ----------------------------------------------------------- |
| 幻灯片 / 时间线 / 照片墙                   | 使用资源库文件夹浏览；见 [docs/product.md](docs/product.md) |
| 1.x 图床网格 / `/photos`                   | 打开本地工作区，同步后再复制链接                            |
| Desktop WASM / Rust 处理                   | Canvas 处理；主应用不再需要 Rust                            |
| 官方 NestJS Server                         | 无官方后端；同步走你自己的 GitHub / Gitee 仓                |
| Expo RN `apps/mobile`                      | 使用 Capacitor Android APK                                  |
| Release `v1.3.0-desktop` / `v1.0.0-mobile` | 1.x 线；升级目标为 **2.0.0**（非 1.4.x）；请先读本节        |

---

## 🖥️ Desktop

### [Unreleased]

见上方 **[Unreleased](#unreleased)**。Desktop 与 Web / Mobile 共用 `app` +
`app/src/ui`。

---

### [1.3.0][1.3.0] - 2025-11-21

#### ✨ 新增

- **增强元数据标签**：支持多标签；修复上传时标签丢失
- **图片浏览器 UI**：统一卡片高度；修复列表模式问题
- **仓库源管理布局**：改为纵向列表；折叠动画
- **上传组件增强**：支持压缩

#### 🔧 变更

- 修复 Desktop 上传/编辑/删除时全屏 loading 卡死
- 优化图片尺寸与文件大小获取
- 优化 Gitee 存储服务元数据加载
- 优化 release-desktop 流水线；支持选分支与平台发版
- 代码优化与功能改进

#### 🐛 修复

- 修复 TypeScript 编译错误
- 修复 Gitee 元数据加载问题
- 修复标签相关缺陷

#### 🗑️ 移除

- **又拍云（Upyun）仓库源** — 已移除

#### 🎯 技术

- 全平台升级至 React 19.1.0
- 实现幻灯片功能并迁入 common 组件库

> **历史注记（REF-409）：** 幻灯片已在 post-M1 的 `main`
> 分支移除。安装本 Release 的旧版本仍含幻灯片。

---

### [1.2.0][1.2.0] - 2025-10-26

#### ✨ 新增

- **操作日志**：完整记录与查看
- **批量删除图片**
- **Gitee 存储**：与 GitHub 双源；配置页、导入/导出、清空；可与 GitHub 共存
- **系统托盘**：可从托盘打开压缩/转换独立窗口
- **版本信息查看**
- **左侧菜单折叠**（状态持久化）
- **ESC 快捷键**关闭对话框
- **预览增强**：左右键切换当前预览图
- **AI 分析优化**：迁移至 Rust WASM；优化标签与描述生成
- **图片尺寸优化**

#### 🔧 变更

- 重构目录与数据管理
- 组件国际化与压缩服务整理
- 优化 WASM 构建与校验
- 多架构 Mac 与 Linux 支持
- 优化 electron-builder；排除 pixuli-wasm 无用文件
- 修复 Desktop 布局滚动
- 统一 Dialog 开关方式
- 优化 App.tsx 状态归属

#### 🎯 技术

- 重构为 Monorepo
- Web/Desktop 共用组件迁入 packages/ui
- Desktop 替换重复组件
- 移除 Tailwind，改用自定义 CSS
- 增加 Prettier
- 语言包重构；Toast 国际化修复
- Electron CSP 优化

---

### [1.1.0][1.1.0] - 2025-09-15

#### ✨ 新增

- **图片压缩**：独立压缩窗口；WebP；可调质量；批量与预览
- **格式转换**：JPEG / PNG / WebP；批量与预览
- **GitHub 配置增强**：导入/导出/清空
- **又拍云存储**（后续版本已移除）
- **菜单栏**
- **国际化改进**
- **布局优化**

#### 🔧 变更

- 修复构建问题
- 优化文档结构
- 修复 wasm import 持久化问题

---

### [1.0.0][1.0.0] - 2025-09-13

> **发布说明：** Git tag `v1.0.0-desktop` 对应本条目；GitHub
> Release 页面于 2025-11-12 发布但**无**安装包。见
> [docs/architecture.md](docs/architecture.md)。

#### ✨ 新增

- Desktop 首个版本
- **图片管理**：网格、拖拽上传、全屏预览、元数据、搜索、标签
- **GitHub 集成**：配置管理；仓库作图床后端
- **主题**：明暗切换
- **多语言**：中/英
- **多窗口**：主窗口、压缩、转换、AI 分析

#### 🎯 技术

- Electron + React + TypeScript
- Rust WASM 高性能图片处理
- macOS（x64、ARM64）与 Windows（x64）
- WASM 重构与 AI 优化

---

## 🌐 Web

### [Unreleased]

见上方 **[Unreleased](#unreleased)**。Web 为浏览器轻入口，不做 PWA；三端共用
`app`。

---

## 📱 Mobile

### [Unreleased]

见上方 **[Unreleased](#unreleased)**。主线为 **Capacitor Android**，与 Web /
Desktop 同一套 UI。工作区默认为应用沙箱，可选本机文件夹。

---

### [1.0.0][1.0.0-mobile] - 2025-11-21

> **M1 前 Release。** 含幻灯片与浏览模式；重构分支已移除。从该 tag 升级请先读
> `[Unreleased]`。

#### ✨ 新增

- Android 首个版本（Expo RN）
- **图片管理**：浏览、上传、删除、预览
- **图片处理**：压缩、转换、尺寸调整、裁剪
- **云存储**：GitHub、Gitee
- **搜索与筛选**：名称、标签/尺寸/日期、排序
- **相机**：拍照上传、拍后编辑
- **幻灯片**：自动播放、顺序/随机、转场、循环、控制条、缩略图列表、信息面板
- **主题**：明/暗/跟随系统
- **多语言**：中/英
- **响应式布局**

#### 🎯 技术

- React Native 0.81.5 · Expo SDK 54 · TypeScript

#### ⚠️ 已知问题

- iOS 尚未发版
- 批量上传开发中

---

[Unreleased]: https://github.com/trueLoving/Pixuli/compare/v2.0.0-alpha.0...HEAD

<!-- Desktop -->

[1.3.0]: https://github.com/trueLoving/Pixuli/releases/tag/v1.3.0-desktop
[1.2.0]: https://github.com/trueLoving/Pixuli/releases/tag/v1.2.0-desktop
[1.1.0]: https://github.com/trueLoving/Pixuli/releases/tag/v1.1.0-desktop
[1.0.0]: https://github.com/trueLoving/Pixuli/releases/tag/v1.0.0-desktop

<!-- Mobile -->

[1.0.0-mobile]: https://github.com/trueLoving/Pixuli/releases/tag/v1.0.0-mobile
