export const operationLogManifest = {
  id: 'feature.operation-log',
  name: 'Operation Log',
  version: '0.1.0',
} as const;

/** 设置分区 id（与 contribute 注册一致） */
export const OPERATION_LOG_SETTINGS_SECTION_ID = operationLogManifest.id;
