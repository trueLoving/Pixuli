# @pixuli/storage-github

Pixuli 官方 **GitHub** 同步插件。核心层，随包常开。

- **npm 包名**：`@pixuli/storage-github`
- **Monorepo 目录**：`packages/plugin-storage-github`
- **插件 ID**：`github`
- **设计文档**：[docs/architecture.md](../../docs/architecture.md)

实现 GitHub Contents / Git Data 与 sidecar 元数据（`.metadata/`），符合
[`@pixuli/core/plugins`](../core/README.md) 中的 `StorageProvider`
契约。库内增删改只动本机；同步由用户显式触发。

App 经 `@pixuli/storage-github/runtime` 的 `createGitHubRuntimePlugin()` 注册。

## 导出

| 路径                              | 内容                                                                        |
| --------------------------------- | --------------------------------------------------------------------------- |
| `@pixuli/storage-github`          | `GitHubStorageProvider`、`GitHubStorageService`（兼容层）、`githubManifest` |
| `@pixuli/storage-github/register` | `registerGitHubProvider(registry)`                                          |
| `@pixuli/storage-github/runtime`  | `createGitHubRuntimePlugin()`                                               |
| `@pixuli/storage-github/ui`       | 连接表单 / 源图标贡献                                                       |
| `@pixuli/storage-github/types`    | `GitHubConfig` 等                                                           |
| `@pixuli/storage-github/manifest` | `githubManifest`                                                            |

## 注册到 Registry

新代码优先走 Runtime。下面是契约层最小示例：

```typescript
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { registerGitHubProvider } from '@pixuli/storage-github/register';

const registry = createStoragePluginRegistry();
registerGitHubProvider(registry);

const provider = registry.create('github', {
  platform: 'web',
  platformAdapter: getPlatformAdapter(),
});
provider.configure({
  owner,
  repo,
  branch,
  token,
  path,
});
await provider.listAssets();
```

## 配置形状

与本包 [`GitHubConfig`](./src/types.ts) 一致：

| 字段     | 说明                                 |
| -------- | ------------------------------------ |
| `owner`  | 仓库所有者                           |
| `repo`   | 仓库名                               |
| `branch` | 分支                                 |
| `token`  | Personal Token（本机连接簿，可明文） |
| `path`   | 远端 configRoot；空串 = 仓根镜像     |

## 兼容层（`GitHubStorageService`）

仍可从本包导入 `GitHubStorageService`（委托
`GitHubStorageProvider`）。新代码请使用 Runtime + `StorageProvider` 契约。

## 依赖边界

- **仅依赖** `@pixuli/core`（types、platform、plugins）；`/ui` 另需 React peer
- **禁止** core / 本包逻辑层依赖 `app/src/ui`

## 测试

```bash
pnpm --filter @pixuli/storage-github test
```

## License

MIT
