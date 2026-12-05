export type {
  OperationLog,
  LogFilter,
  LogQueryOptions,
  LogStatistics,
  OperationLogAddOptions,
  OperationLogClearOptions,
} from '@pixuli/core/types';
export { LogActionType, LogStatus } from '@pixuli/core/types';

/** App → 插件：`PLUGIN_EVENT.operationLogAdd` 载荷 */
export type OperationLogAddPayload = {
  action: import('@pixuli/core/types').LogActionType;
  status: import('@pixuli/core/types').LogStatus;
  options?: import('@pixuli/core/types').OperationLogAddOptions;
};
