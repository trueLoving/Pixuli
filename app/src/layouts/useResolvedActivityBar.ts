import { useLayoutEffect, useMemo } from 'react';
import { useActivityViews } from '@/plugins/useActivityViews';
import { useActivityBarStore } from './activityBarStore';
import {
  resolveActivityBarEntries,
  type ActivityBarEntry,
} from './activityBarPrefs';

/** 内置项 + 当前已注册的插件视图。注册变化时写回活动栏顺序。 */
export function useResolvedActivityBar(): {
  entries: ActivityBarEntry[];
  pluginViewIds: string[];
} {
  const stored = useActivityBarStore(state => state.entries);
  const views = useActivityViews();
  const pluginViewIds = useMemo(() => views.map(view => view.id), [views]);
  const idsKey = pluginViewIds.join('\n');

  useLayoutEffect(() => {
    useActivityBarStore
      .getState()
      .retainPluginViews(idsKey ? idsKey.split('\n') : []);
  }, [idsKey]);

  const entries = useMemo(
    () => resolveActivityBarEntries(stored, idsKey ? idsKey.split('\n') : []),
    [stored, idsKey],
  );

  return { entries, pluginViewIds };
}
