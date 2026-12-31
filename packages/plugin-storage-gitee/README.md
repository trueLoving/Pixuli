# @pixuli/storage-gitee

Pixuli 官方 **Gitee** 同步插件。官方可选，默认关闭；启用后可在三端使用。

- **npm 包名**：`@pixuli/storage-gitee`
- **Monorepo 目录**：`packages/plugin-storage-gitee`
- **插件 ID**：`gitee`
- **设计文档**：[docs/architecture.md](../../docs/architecture.md)

实现 Gitee API v5 + sidecar 元数据，符合
[`@pixuli/core/plugins`](../core/README.md) 中的 `StorageProvider`
契约。不提供图片 Host 代理；预览走本地工作区，公网分享走 `buildPublicUrl` /
`getRawUrl` 直链。`syncPush` 优先批量 commit，失败时顺序回退。

App 经 `@pixuli/storage-gitee/runtime` 的 `createGiteeRuntimePlugin()`
注册（`defaultEnabled: false`）。

## 导出

| 路径                             | 内容                                                                                                 |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `@pixuli/storage-gitee`          | `GiteeStorageProvider`、`GiteeStorageService`（兼容层）、`giteeManifest`、`createGiteeRuntimePlugin` |
| `@pixuli/storage-gitee/register` | `registerGiteeProvider(registry)`                                                                    |
| `@pixuli/storage-gitee/manifest` | `giteeManifest`                                                                                      |
| `@pixuli/storage-gitee/runtime`  | `createGiteeRuntimePlugin()`                                                                         |
| `@pixuli/storage-gitee/ui`       | 连接表单 / 源图标贡献                                                                                |
| `@pixuli/storage-gitee/types`    | `GiteeConfig` 等                                                                                     |

## 注册到 Registry

```typescript
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { registerGiteeProvider } from '@pixuli/storage-gitee/register';

const registry = createStoragePluginRegistry();
registerGiteeProvider(registry);

const provider = registry.create('gitee', {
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

与本包 [`GiteeConfig`](./src/types.ts) 一致：

| 字段     | 说明                             |
| -------- | -------------------------------- |
| `owner`  | 仓库所有者                       |
| `repo`   | 仓库名                           |
| `branch` | 分支                             |
| `token`  | 私人令牌（本机连接簿，可明文）   |
| `path`   | 远端 configRoot；空串 = 仓根镜像 |

## 兼容层（`GiteeStorageService`）

仍可从本包导入 `GiteeStorageService`。新代码请使用 Runtime + `StorageProvider`
契约。

## 依赖边界

- **仅依赖** `@pixuli/core`；`/ui` 另需 React peer
- **禁止**依赖 `app/src/ui`

## 测试

```bash
pnpm --filter @pixuli/storage-gitee test
```

## License

MIT
