# Pixuli App — Web · Desktop · Android

三端合一主应用（`pixuli-app`）：**Web**、**Desktop（Electron）**、**Mobile（Capacitor
Android）** 共用 `src/`（含 `src/ui`）。

工程约定与常用脚本见本文件下文及仓库根 `package.json`（`pnpm dev:*` / `build:*`
/ `ci`）。产品用法见 [docs/guide.md](../docs/guide.md)。

---

## 快速开始

在**仓库根目录**执行：

```bash
pnpm install

# 开发
pnpm dev:web          # Web → http://localhost:5500
pnpm dev:desktop      # Electron
pnpm dev:android      # Android 模拟器/真机 + Live Reload
pnpm run:android      # Vite 已在跑时重连

# 构建（一律在仓库根目录）
pnpm build:web
pnpm build:desktop
pnpm build:android    # 已签名 release APK；debug 用 pnpm build:android:debug
```

### 安装包（用户）

- 从 [GitHub Releases](https://github.com/trueLoving/Pixuli/releases)
  下载。当前 2.0 预发布是统一 tag
  [`v2.0.0-alpha.0`](https://github.com/trueLoving/Pixuli/releases/tag/v2.0.0-alpha.0)
  下的 Web zip、Desktop 安装包与 Android APK。
- 分端工作流仍可打 `v{版本}-desktop` / `v{版本}-android`。
- 使用说明：[docs/guide.md](../docs/guide.md)。
- Expo RN 已退役；当前 Mobile 交付路径仅为 Capacitor Android。

---

## 目录摘要

### 源码与配置（版本库）

| 路径               | 说明                                               |
| ------------------ | -------------------------------------------------- |
| `src/`             | 应用源码（features、layouts、plugins、router）     |
| `src/plugins/`     | Plugin Runtime 宿主、UI 槽位、外部插件 Loader      |
| `src/platforms/`   | 平台检测、各端适配器、Web 浏览器壳层               |
| `electron/`        | Desktop 主进程 / preload                           |
| `android/`         | Capacitor Android 工程                             |
| `brand/`           | 三端品牌图 SSOT（`pnpm -F pixuli-app sync:brand`） |
| `public/`          | 静态资源（部分由 sync:brand 生成）                 |
| `tooling/scripts/` | Android 联调、品牌资源同步、插件打包               |
| `tooling/vite/`    | Vite 分轨与插件组装                                |

### 本地产物（勿提交）

构建或开发后可能出现在包根目录，已在 `app/.gitignore` 忽略：

| 路径             | 说明                            |
| ---------------- | ------------------------------- |
| `dist/`          | Web / Desktop renderer 构建输出 |
| `dist-electron/` | Desktop 主进程构建              |
| `release/`       | electron-builder 安装包         |

日常浏览以 `src/`、`electron/`、`android/`
为准；若本地已有上述产物目录，可安全删除后重新构建。

---

## 测试

```bash
pnpm test    # 在 app 或仓库根 vitest workspace
```

更多贡献说明见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
