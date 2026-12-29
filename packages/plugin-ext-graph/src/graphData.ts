export const GRAPH_DATA_VERSION = 1 as const;

export interface GraphPluginData {
  version: typeof GRAPH_DATA_VERSION;
  selectedPath: string | null;
}

export const DEFAULT_GRAPH_DATA: GraphPluginData = {
  version: GRAPH_DATA_VERSION,
  selectedPath: null,
};

export function parseGraphPluginData(raw: unknown): Partial<GraphPluginData> {
  const record =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const parsed: Partial<GraphPluginData> = { version: GRAPH_DATA_VERSION };
  if (typeof record.selectedPath === 'string' && record.selectedPath) {
    parsed.selectedPath = record.selectedPath;
  } else if (record.selectedPath === null) {
    parsed.selectedPath = null;
  }
  return parsed;
}
