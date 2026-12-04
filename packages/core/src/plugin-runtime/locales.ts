/** 插件语言包：某语言下的词条树（相对 pluginId 叶子） */
export type PluginLocaleResourceTree = Record<string, unknown>;

/** lang → 词条树，如 `{ 'zh-CN': { loading: '…' } }` */
export type PluginLocaleResources = Partial<
  Record<string, PluginLocaleResourceTree>
>;

export type PluginLocaleContribution = {
  pluginId: string;
  resources: PluginLocaleResources;
};

/** `kind.markdown` + `loading` → `plugin.kind.markdown.loading` */
export function pluginLocaleKey(pluginId: string, key: string): string {
  return `plugin.${pluginId}.${key}`;
}

/**
 * 将插件词条嵌到 `{ plugin: { kind: { markdown: messages } } }`，
 * 供 i18next 单 namespace translation 合并。
 */
export function nestPluginLocaleMessages(
  pluginId: string,
  messages: PluginLocaleResourceTree,
): Record<string, unknown> {
  const parts = pluginId.split('.').filter(Boolean);
  if (parts.length === 0) {
    return { plugin: messages };
  }
  const leaf: Record<string, unknown> = {};
  let cursor: Record<string, unknown> = leaf;
  for (let i = 0; i < parts.length - 1; i++) {
    const next: Record<string, unknown> = {};
    cursor[parts[i]!] = next;
    cursor = next;
  }
  cursor[parts[parts.length - 1]!] = messages;
  return { plugin: leaf };
}
