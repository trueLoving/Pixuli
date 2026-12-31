---
name: storage-provider
description: >-
  Implements or modifies Pixuli StorageProvider plugins (register, manifest,
  registry.create). Use when adding providers, editing @pixuli/storage-*,
  storageRegistry, createConfiguredStorageProvider, or StoragePluginRegistry.
---

# Storage Provider

## Quick map

| What               | Where                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------- |
| Registry factory   | `createStoragePluginRegistry()` — `@pixuli/core/plugins`                                |
| App registry       | `app/src/storage/registry.ts`                                                           |
| Create + configure | `createConfiguredStorageProvider()` — `app/src/storage/createProvider.ts`               |
| GitHub register    | `registerGitHubProvider` — `@pixuli/storage-github/register`                            |
| Gitee register     | `registerGiteeProvider` — `@pixuli/storage-gitee/register`                              |
| GitHub runtime     | `createGitHubRuntimePlugin` — `@pixuli/storage-github/runtime`                          |
| Gitee runtime      | `createGiteeRuntimePlugin` — `@pixuli/storage-gitee/runtime`（`defaultEnabled: false`） |

## Add or change a provider

1. Read `docs/architecture.md`（存储插件节）与 `@pixuli/core/plugins` 源码
2. In storage package: `types.ts`（配置/API 形状，**勿放进 `@pixuli/core`**）→
   `manifest.ts`（含可选 `hostIntegrations`）→ `*StorageProvider.ts` →
   `register.ts` → `runtimePlugin.ts` → `locales/`（自持词条，onload
   `ui.registerLocales`；连接表单 `labelPrefix` 用 `pluginLocaleKey`）→
   `package.json` `exports`（直指 `src`，含 `/runtime`）
3. App：`pluginRuntime.registerBuiltin(create*RuntimePlugin)`（`app/src/plugins/runtime.ts`）；**勿**在 app 内再写 storage 注册包装
4. Extend `createConfiguredStorageProvider` if new `pluginId` / config type
5. Add Vitest: `register.test.ts` + `runtimePlugin.test.ts` + storage 行为
6. **Do not** add UI or depend on `app/src/ui` (`@/ui`) from
   storage 包或 core；core 只认不透明 `StorageProviderConfig`

## ProviderContext

```typescript
storageRegistry.create(pluginId, {
  platform: 'web' | 'desktop' | 'mobile',
  platformAdapter: new DefaultPlatformAdapter(),
});
```

## Gitee-specific

- REF-607 P7：无 Host 图片代理；`buildPublicUrl` / `getRawUrl` 返回公网 raw 直链
- 复制链接：已同步资源走 `buildPublicUrl` / `getRawUrl`；App 侧经 `copyLink`
  / 图床插件的 `app.resolvePublicUrl`

## Verify

```bash
pnpm test --filter @pixuli/storage-github
pnpm test --filter @pixuli/storage-gitee
pnpm test --filter @pixuli/core
```
