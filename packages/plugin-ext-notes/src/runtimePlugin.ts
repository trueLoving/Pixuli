import type { PluginApi, RuntimePlugin } from '@pixuli/core/plugin-runtime';
import { createElement } from 'react';
import { PLUGIN_ID, VIEW_ID, textKey } from './helpers';
import { NotesView, ensureStyle, removeStyle } from './NotesView';

const LOCALES = {
  'zh-CN': {
    title: '笔记',
    new: '新建',
    save: '保存',
    back: '返回',
    folder: '笔记文件夹',
    folderApply: '使用',
    folderHint: '选择或输入工作区文件夹；填 / 表示工作区根，默认 note',
    empty: '这个文件夹里还没有 Markdown。新建一篇，或换一个文件夹。',
    placeholder: '开始写笔记…',
    titlePlaceholder: '文件名',
    unavailable: '先打开一个工作区，再记笔记。',
    saved: '已写入本机',
    dirty: '未保存',
    expand: '展开',
    collapse: '折叠',
  },
  'en-US': {
    title: 'Notes',
    new: 'New',
    save: 'Save',
    back: 'Back',
    folder: 'Notes folder',
    folderApply: 'Use',
    folderHint:
      'Pick or type a workspace folder; use / for workspace root (default: note)',
    empty:
      'No Markdown in this folder yet. Create one, or pick another folder.',
    placeholder: 'Start writing…',
    titlePlaceholder: 'File name',
    unavailable: 'Open a workspace before taking notes.',
    saved: 'Saved on this device',
    dirty: 'Unsaved',
    expand: 'Expand',
    collapse: 'Collapse',
  },
};

function createIcon() {
  return createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: '22',
      height: '22',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '2',
      'aria-hidden': true,
    },
    createElement('path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' }),
    createElement('path', {
      d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
    }),
  );
}

function createNotesView(api: PluginApi) {
  return function NotesActivityView(props: { t: (key: string) => string }) {
    return createElement(NotesView, { ...props, api });
  };
}

export function createRuntimePlugin(): RuntimePlugin {
  let ui: PluginApi['ui'] | null = null;

  return {
    manifest: {
      id: PLUGIN_ID,
      name: '笔记',
      version: '0.3.7',
      origin: 'external',
      capabilities: ['feature'],
      platforms: ['desktop', 'mobile'],
    },
    onload(api) {
      ui = api.ui;
      ensureStyle();
      api.ui.registerLocales({
        pluginId: PLUGIN_ID,
        resources: LOCALES,
      });
      api.ui.registerActivityView({
        id: VIEW_ID,
        pluginId: PLUGIN_ID,
        labelKey: textKey('title'),
        icon: createIcon(),
        component: createNotesView(api),
      });
    },
    onunload() {
      ui?.unregisterActivityView(VIEW_ID);
      ui?.unregisterLocales(PLUGIN_ID);
      ui = null;
      removeStyle();
    },
  };
}

export {
  assetDisplayName,
  buildFileTree,
  fileDisplayName,
  formatRootInput,
  isNotePath,
  joinRelative,
  noteFileNameFromTitle,
  noteFilePath,
  normalizeRoot,
  sanitizeAssetDisplayName,
  sanitizeNoteTitle,
  stemOf,
  WORKSPACE_ROOT_LABEL,
} from './helpers';
