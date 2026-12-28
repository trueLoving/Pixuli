import {
  createEmptyPluginAppApi,
  isManifestAvailableOnPlatform,
  type PluginPlatform,
} from './app';
import { createPluginEventBus } from './events';
import { createPluginHostApi, scopePluginHostApi } from './host';
import { MemoryPluginStateStore } from './memoryStateStore';
import {
  createMemoryPluginSettingsHost,
  scopePluginSettingsApi,
  type PluginSettingsHost,
} from './settings';
import type {
  PluginApi,
  PluginApiInput,
  PluginLoadResult,
  PluginOrigin,
  PluginRuntime,
  PluginStateRecord,
  PluginStateStore,
  RuntimePlugin,
  RuntimePluginFactory,
} from './types';
import { isWorkspaceScopedPlugin, resolvePluginTier } from './types';

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    value != null &&
    typeof value === 'object' &&
    typeof (value as PromiseLike<unknown>).then === 'function'
  );
}

function defaultEnabledFor(manifest: RuntimePlugin['manifest']): boolean {
  const tier = resolvePluginTier(manifest);
  if (tier === 'core') return true;
  // D2.14：用户安装后默认关，由用户自行启用
  if (tier === 'third-party') return false;
  return manifest.defaultEnabled !== false;
}

function withOrigin(
  factory: RuntimePluginFactory,
  origin: PluginOrigin,
): RuntimePluginFactory {
  return () => {
    const plugin = factory();
    if (plugin.manifest.origin === origin) return plugin;
    return {
      ...plugin,
      manifest: { ...plugin.manifest, origin },
    };
  };
}

export class DefaultPluginRuntime implements PluginRuntime {
  private readonly factories = new Map<string, RuntimePluginFactory>();
  private readonly manifests = new Map<string, RuntimePlugin['manifest']>();
  private readonly order: string[] = [];
  private readonly loaded = new Map<string, RuntimePlugin>();
  /** 各插件限定后的宿主能力，卸载时关闭其启动的局域网服务 */
  private readonly scopedHosts = new Map<
    string,
    ReturnType<typeof scopePluginHostApi>
  >();
  private readonly store: PluginStateStore;
  private readonly platform: PluginPlatform | undefined;
  private readonly settingsHost: PluginSettingsHost;
  readonly api: PluginApi;
  private started = false;

  constructor(api: PluginApiInput, store?: PluginStateStore) {
    const platform = api.platform ?? api.app?.getPlatform();
    this.platform = platform;
    this.settingsHost = api.settings ?? createMemoryPluginSettingsHost();
    this.api = {
      storage: api.storage,
      kinds: api.kinds,
      ui: api.ui,
      events: api.events ?? createPluginEventBus(),
      host: api.host ?? createPluginHostApi(),
      app: api.app ?? createEmptyPluginAppApi(platform ?? 'web'),
      settings: this.settingsHost,
    };
    this.store = store ?? new MemoryPluginStateStore();
  }

  /** 登记该插件声明的设置 schema，并返回限定在其命名空间内的 PluginApi */
  private apiFor(plugin: RuntimePlugin): PluginApi {
    const { id, contributes } = plugin.manifest;
    const namespace = contributes?.settingsNamespace ?? id;
    if (contributes?.settings?.length) {
      this.settingsHost.registerSchema(id, namespace, contributes.settings);
    }
    const host = scopePluginHostApi(this.api.host, id, {
      // 局域网服务先只开放给随包插件
      allowLanServer: plugin.manifest.origin !== 'external',
    });
    this.scopedHosts.set(id, host);
    return {
      ...this.api,
      host,
      settings: scopePluginSettingsApi(this.settingsHost, namespace),
    };
  }

  private isAvailable(id: string): boolean {
    const manifest = this.manifests.get(id);
    if (!manifest) return false;
    return isManifestAvailableOnPlatform(manifest, this.platform);
  }

  registerBuiltin(factory: RuntimePluginFactory): void {
    this.registerFactory(withOrigin(factory, 'builtin'), 'builtin');
  }

  registerExternal(factory: RuntimePluginFactory): void {
    this.registerFactory(withOrigin(factory, 'external'), 'external');
  }

  async unregisterExternal(id: string): Promise<void> {
    const manifest = this.manifests.get(id);
    if (!manifest) {
      throw new Error(`Unknown plugin: ${id}`);
    }
    if (manifest.origin !== 'external') {
      throw new Error(`Cannot unregister builtin plugin: ${id}`);
    }
    await this.unload(id);
    this.factories.delete(id);
    this.manifests.delete(id);
    this.loaded.delete(id);
    const orderIndex = this.order.indexOf(id);
    if (orderIndex >= 0) {
      this.order.splice(orderIndex, 1);
    }
    await this.store.delete(id);
  }

  private registerFactory(
    factory: RuntimePluginFactory,
    origin: PluginOrigin,
  ): void {
    const plugin = factory();
    const { id } = plugin.manifest;
    if (this.factories.has(id)) {
      throw new Error(
        origin === 'builtin'
          ? `Builtin plugin already registered: ${id}`
          : `External plugin already registered: ${id}`,
      );
    }
    this.factories.set(id, factory);
    this.manifests.set(id, plugin.manifest);
    this.order.push(id);

    if (!this.store.get(id)) {
      this.store.set({
        id,
        enabled: defaultEnabledFor(plugin.manifest),
        origin,
        version: plugin.manifest.version,
      });
    }
  }

  private isCore(id: string): boolean {
    const manifest = this.manifests.get(id);
    return manifest != null && resolvePluginTier(manifest) === 'core';
  }

  /**
   * core 无视持久化的关闭态（旧版本可能关过）。
   * 工作区作用域插件（第三方 / 官方可选）不在 start 时装载，
   * 等 vault 就绪后由工作区协调器按 plugins.json 加载。
   */
  private shouldSkipOnStart(id: string): boolean {
    if (!this.isAvailable(id)) return true;
    if (this.isCore(id)) return false;
    const manifest = this.manifests.get(id);
    if (manifest && isWorkspaceScopedPlugin(manifest)) return true;
    const state = this.store.get(id);
    return Boolean(state && !state.enabled);
  }

  async start(): Promise<PluginLoadResult[]> {
    this.started = true;
    const results: PluginLoadResult[] = [];
    for (const id of this.order) {
      if (this.shouldSkipOnStart(id)) {
        results.push({ id, ok: true });
        continue;
      }
      results.push(await this.load(id));
    }
    return results;
  }

  startSync(): PluginLoadResult[] {
    this.started = true;
    const results: PluginLoadResult[] = [];
    for (const id of this.order) {
      if (this.shouldSkipOnStart(id)) {
        results.push({ id, ok: true });
        continue;
      }
      results.push(this.loadSync(id));
    }
    return results;
  }

  async load(id: string): Promise<PluginLoadResult> {
    if (this.loaded.has(id)) {
      return { id, ok: true };
    }
    const factory = this.factories.get(id);
    if (!factory) {
      return { id, ok: false, error: `Unknown plugin: ${id}` };
    }
    if (!this.isAvailable(id)) {
      return {
        id,
        ok: false,
        error: `Plugin not available on platform: ${this.platform ?? 'unknown'}`,
      };
    }

    try {
      const plugin = factory();
      try {
        await plugin.onload(this.apiFor(plugin));
      } catch (err) {
        this.settingsHost.unregisterSchema(id);
        await this.releaseHost(id);
        throw err;
      }
      this.markLoaded(plugin);
      return { id, ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { id, ok: false, error: message };
    }
  }

  private loadSync(id: string): PluginLoadResult {
    if (this.loaded.has(id)) {
      return { id, ok: true };
    }
    const factory = this.factories.get(id);
    if (!factory) {
      return { id, ok: false, error: `Unknown plugin: ${id}` };
    }
    if (!this.isAvailable(id)) {
      return {
        id,
        ok: false,
        error: `Plugin not available on platform: ${this.platform ?? 'unknown'}`,
      };
    }

    try {
      const plugin = factory();
      let ret: ReturnType<RuntimePlugin['onload']>;
      try {
        ret = plugin.onload(this.apiFor(plugin));
      } catch (err) {
        this.settingsHost.unregisterSchema(id);
        void this.releaseHost(id);
        throw err;
      }
      if (isThenable(ret)) {
        this.settingsHost.unregisterSchema(id);
        void this.releaseHost(id);
        return {
          id,
          ok: false,
          error: 'async onload requires start()',
        };
      }
      this.markLoaded(plugin);
      return { id, ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { id, ok: false, error: message };
    }
  }

  private markLoaded(plugin: RuntimePlugin): void {
    this.loaded.set(plugin.manifest.id, plugin);
    this.store.set({
      id: plugin.manifest.id,
      enabled: true,
      origin: plugin.manifest.origin,
      version: plugin.manifest.version,
    });
  }

  private async releaseHost(id: string): Promise<void> {
    const host = this.scopedHosts.get(id);
    this.scopedHosts.delete(id);
    await host?.stopOwnedLanServers();
  }

  async unload(id: string): Promise<void> {
    const plugin = this.loaded.get(id);
    if (!plugin) return;
    try {
      await plugin.onunload?.();
    } finally {
      this.loaded.delete(id);
      this.settingsHost.unregisterSchema(id);
      await this.releaseHost(id);
    }
  }

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const manifest = this.manifests.get(id);
    if (!manifest) {
      throw new Error(`Unknown plugin: ${id}`);
    }
    if (!enabled && this.isCore(id)) {
      throw new Error(`Cannot disable core plugin: ${id}`);
    }
    if (enabled && !this.isAvailable(id)) {
      throw new Error(
        `Plugin not available on platform: ${this.platform ?? 'unknown'}`,
      );
    }
    const prev = this.store.get(id);
    this.store.set({
      id,
      enabled,
      origin: manifest.origin,
      version: prev?.version ?? manifest.version,
    });
    if (!enabled) {
      await this.unload(id);
      return;
    }
    // 允许 start 之后 registerExternal 再启停；load 对已加载 id 幂等
    await this.load(id);
  }

  seedEnabled(id: string, enabled: boolean): void {
    const manifest = this.manifests.get(id);
    if (!manifest) {
      throw new Error(`Unknown plugin: ${id}`);
    }
    const prev = this.store.get(id);
    this.store.set({
      id,
      enabled,
      origin: manifest.origin,
      version: prev?.version ?? manifest.version,
    });
  }

  listStates(): PluginStateRecord[] {
    return this.order
      .map(id => this.store.get(id))
      .filter((r): r is PluginStateRecord => r != null);
  }

  getLoadedIds(): string[] {
    return [...this.loaded.keys()];
  }

  getManifest(id: string): RuntimePlugin['manifest'] | undefined {
    return this.manifests.get(id);
  }
}

export function createPluginRuntime(
  api: PluginApiInput,
  store?: PluginStateStore,
): PluginRuntime {
  return new DefaultPluginRuntime(api, store);
}
