import React from 'react';

const HOST_KEY = 'PixuliReact';

/** 外部插件单文件入口不能 import React；与宿主共用这一份才能用 hooks。 */
export function installHostReact(): void {
  (globalThis as typeof globalThis & { PixuliReact?: typeof React })[HOST_KEY] =
    React;
}
