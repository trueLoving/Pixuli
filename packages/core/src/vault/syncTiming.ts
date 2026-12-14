/**
 * 同步分阶段耗时日志（诊断 Mobile/Desktop 差异用）。
 * 统一前缀，便于 Console / logcat 过滤：`[pixuli.sync]`
 */

export type SyncTimingPhases = Record<string, number>;

export interface SyncTimingLog {
  /** 结束上一阶段并开始下一阶段；可附带额外字段 */
  mark(phase: string, extra?: Record<string, unknown>): void;
  /** 结束并返回各阶段与总耗时（ms） */
  done(extra?: Record<string, unknown>): {
    totalMs: number;
    phases: SyncTimingPhases;
  };
  /** 当前已记录的阶段（只读快照） */
  snapshot(): SyncTimingPhases;
}

export function createSyncTimingLog(scope: string): SyncTimingLog {
  const startedAt = Date.now();
  let lastAt = startedAt;
  const phases: SyncTimingPhases = {};

  return {
    mark(phase, extra) {
      const now = Date.now();
      const ms = now - lastAt;
      phases[phase] = (phases[phase] ?? 0) + ms;
      lastAt = now;
      if (extra && Object.keys(extra).length > 0) {
        console.info(`[pixuli.sync] ${scope}.${phase} ${ms}ms`, extra);
      } else {
        console.info(`[pixuli.sync] ${scope}.${phase} ${ms}ms`);
      }
    },
    done(extra) {
      const totalMs = Date.now() - startedAt;
      const payload = { totalMs, phases: { ...phases }, ...extra };
      console.info(`[pixuli.sync] ${scope}.total ${totalMs}ms`, payload);
      return { totalMs, phases: { ...phases } };
    },
    snapshot: () => ({ ...phases }),
  };
}
