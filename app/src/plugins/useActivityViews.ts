import { useSyncExternalStore } from 'react';
import {
  uiRegistry,
  type ActivityViewContribution,
} from '@/plugins/uiRegistry';

export function useActivityViews(): readonly ActivityViewContribution[] {
  return useSyncExternalStore(
    listener => uiRegistry.subscribeActivityViews(listener),
    () => uiRegistry.listActivityViews(),
    () => uiRegistry.listActivityViews(),
  );
}
