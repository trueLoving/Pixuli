import { PLUGIN_EVENT } from '@pixuli/core/plugin-runtime';
import type {
  LogActionType,
  LogStatus,
  OperationLogAddOptions,
} from '@pixuli/core/types';
import { pluginEvents } from '@/plugins/runtime';

/** App 侧写入操作日志：经事件总线；插件关闭时无订阅方即忽略 */
export function recordOperationLog(
  action: LogActionType,
  status: LogStatus,
  options?: OperationLogAddOptions,
): void {
  pluginEvents.emit(PLUGIN_EVENT.operationLogAdd, {
    action,
    status,
    options,
  });
}
