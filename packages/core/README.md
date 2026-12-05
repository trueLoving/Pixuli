# @pixuli/core

三端共享的业务内核：类型、平台适配、纯函数工具、操作日志与存储插件契约。

## 子路径导出

| 路径                             | 内容                                                               |
| -------------------------------- | ------------------------------------------------------------------ |
| `@pixuli/core`                   | 主入口                                                             |
| `@pixuli/core/types`             | 图片、GitHub/Gitee、日志等类型                                     |
| `@pixuli/core/plugins`           | `StorageProvider` 契约、`StoragePluginRegistry`、`manifestUi` 辅助 |
| `@pixuli/core/sources`           | `StoredSourceEntry` 持久化归一化、单条配置导入/导出                |
| `@pixuli/core/platform`          | `PlatformAdapter`                                                  |
| `@pixuli/core/utils`             | filter、sort、fileSize、image 工具                                 |
| `@pixuli/core/locales`           | 应用级词条与 `deepMerge`                                           |
| `@pixuli/core/operation-log`     | `OperationLogService`                                              |
| `@pixuli/core/workspace-session` | 工作区会话数据模型（页签前置；与 v1 单根迁移）                     |

## 依赖边界

不得依赖：`react-dom`、`lucide-react`、`react-hot-toast`、`app/src/ui`
等 UI 库。

根目录 `pnpm lint` 通过 ESLint 强制执行（REF-209）。

存储实现见 `@pixuli/storage-github`、`@pixuli/storage-gitee`（REF-311 已删除
`pixuli-common`）。
