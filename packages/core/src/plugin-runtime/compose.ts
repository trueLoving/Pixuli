import type {
  PluginApi,
  RuntimePlugin,
  RuntimePluginFactory,
  RuntimePluginManifest,
} from './types';

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    value != null &&
    typeof value === 'object' &&
    typeof (value as PromiseLike<unknown>).then === 'function'
  );
}

/**
 * 把多个插件合成一个对外插件（如「文件支持」= 各 Kind）。
 * 子插件按顺序 onload、逆序 onunload；子插件 manifest 仅内部使用。
 * 子插件 onload 均同步时整体保持同步，可走 startSync。
 */
export function composeRuntimePlugins(
  manifest: Omit<RuntimePluginManifest, 'capabilities'>,
  factories: RuntimePluginFactory[],
): RuntimePluginFactory {
  return () => {
    const parts = factories.map(factory => factory());
    const capabilities = [
      ...new Set(parts.flatMap(part => part.manifest.capabilities)),
    ];
    let loaded: RuntimePlugin[] = [];

    const unloadAll = async () => {
      const toUnload = loaded.slice().reverse();
      loaded = [];
      for (const part of toUnload) {
        await part.onunload?.();
      }
    };

    return {
      manifest: { ...manifest, capabilities },
      onload(api: PluginApi) {
        const pending: PromiseLike<unknown>[] = [];
        try {
          for (const part of parts) {
            const ret = part.onload(api);
            loaded.push(part);
            if (isThenable(ret)) pending.push(ret);
          }
        } catch (error) {
          // 半途失败时撤掉已加载的子插件，避免残留注册
          void unloadAll();
          throw error;
        }
        if (pending.length > 0) {
          return Promise.all(pending).then(() => undefined);
        }
      },
      onunload: unloadAll,
    };
  };
}
