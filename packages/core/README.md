# @pixuli/core

三端共享的业务内核：类型、平台适配、Vault / 同步、插件契约与运行时。无 UI。

## 子路径导出

| 路径                             | 内容                                                               |
| -------------------------------- | ------------------------------------------------------------------ |
| `@pixuli/core`                   | 主入口                                                             |
| `@pixuli/core/types`             | 资源、日志等类型                                                   |
| `@pixuli/core/plugins`           | `StorageProvider` 契约、`StoragePluginRegistry`、`manifestUi` 辅助 |
| `@pixuli/core/kinds`             | `KindHandler` 契约与 registry                                      |
| `@pixuli/core/plugin-runtime`    | Manifest / onload·onunload / `PluginApi`                           |
| `@pixuli/core/vault`             | LocalVault、SyncEngine、检查点、忽略规则                           |
| `@pixuli/core/settings`          | 用户层 / 工作区 `settings.json` 合并与 scope                       |
| `@pixuli/core/sources`           | `StoredSourceEntry` 持久化归一化、单条配置导入/导出                |
| `@pixuli/core/user-config`       | 个人配置信封 `pixuli-user-config`                                  |
| `@pixuli/core/platform`          | `PlatformAdapter`                                                  |
| `@pixuli/core/utils`             | filter、sort、fileSize、MIME 等                                    |
| `@pixuli/core/locales`           | 应用级词条与 `deepMerge`                                           |
| `@pixuli/core/operation-log`     | `OperationLogService`                                              |
| `@pixuli/core/workspace-session` | 工作区会话数据模型                                                 |

## 依赖边界

不得依赖：`react-dom`、`lucide-react`、`react-hot-toast`、`app/src/ui`
等 UI 库。

根目录 `pnpm lint` 通过 ESLint 强制执行。

存储实现见 `@pixuli/storage-github`、`@pixuli/storage-gitee`。文件类型见
`@pixuli/kind-*`。插件运行时见
[docs/plugins-runtime.md](../../docs/plugins-runtime.md)。
