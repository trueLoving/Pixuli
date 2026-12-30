import type { PluginApi, RuntimePlugin } from '@pixuli/core/plugin-runtime';
import { createElement } from 'react';
import {
  DEFAULT_ROOT,
  PLUGIN_ID,
  ROOT_SETTING_KEY,
  VIEW_ID,
  textKey,
} from './helpers';
import { NotesSettingsPanel } from './NotesSettingsPanel';
import { NotesView, ensureStyle, removeStyle } from './NotesView';
import { closeMermaidViewer, installMermaidZoomHandlers } from './mermaidZoom';

const LOCALES = {
  'zh-CN': {
    title: '笔记',
    new: '新建',
    save: '保存',
    back: '返回',
    cancel: '取消',
    folder: '笔记文件夹',
    folderApply: '使用',
    folderHint: '选择或输入工作区文件夹；默认 /（工作区根）。按当前库保存。',
    folderCustom: '或输入路径',
    folderSettingsHint: '在设置 → 笔记 中更改文件夹',
    rootSaved: '已更新笔记文件夹',
    empty: '这个文件夹里还没有 Markdown。新建一篇，或换一个文件夹。',
    placeholder: '开始写笔记…',
    titlePlaceholder: '文件名',
    unavailable: '先打开一个工作区，再记笔记。',
    saved: '已写入本机',
    dirty: '未保存',
    undo: '撤销',
    redo: '重做',
    toolbarMore: '更多',
    expand: '展开',
    collapse: '折叠',
    hideExplorer: '隐藏文件目录',
    showExplorer: '显示文件目录',
    resizeExplorer: '拖拽调整文件目录宽度',
    bookmarks: '书签',
    bookmark: '加入书签',
    unbookmark: '取消书签',
    bookmarkMissing: '文件已不在当前笔记目录',
    bookmarkNeedWorkspace: '请先打开工作区，再使用书签',
    bookmarkFailed: '书签保存失败：{error}',
    enterZen: '沉浸阅读',
    exitZen: '退出阅读',
    zenBadge: '只读',
    createTitle: '新建笔记',
    createHint: '填写标题并选择要放入的文件夹。移动端可点列表项后确认。',
    createNoteTitle: '标题',
    createNoteTitlePlaceholder: '未命名',
    createFolder: '目标文件夹',
    createChild: '子文件夹（可选）',
    createChildPlaceholder: '例如 diary',
    createTarget: '将创建到',
    createConfirm: '创建',
    merge: '合并',
    mergeTitle: '合并笔记',
    mergeHint:
      '把一个文件夹里的多篇 Markdown 合成一篇。填写 YYYY-MM 时，只合并该月的 YYYY-MM-DD.md，并按日期从新到旧排列。源文件会保留。',
    mergeSource: '来源文件夹',
    mergeTarget: '写入文件夹',
    mergeMonth: '月份（可选）',
    mergeMonthInvalid: '月份格式应为 YYYY-MM。',
    mergeOutput: '合并后的文件名',
    mergeCount: '将合并 {count} 篇笔记',
    mergeConfirm: '合并到本机',
    mergeEmpty: '这个文件夹里没有可合并的笔记。',
    mergeOverwriteTitle: '覆盖已有笔记',
    mergeOverwrite: '「{name}」已存在。继续会覆盖该文件，仅写入本机。',
    merged: '已合并 {count} 篇笔记',
    copy: '复制',
    copyTitle: '复制笔记',
    copyHint: '选择副本要放入的文件夹。',
    copyConfirm: '复制到此处',
    copySuffix: '副本',
    copied: '已复制',
    move: '移动',
    moveTitle: '移动笔记',
    moveHint: '选择要移入的文件夹。',
    moveConfirm: '移动到此处',
    moved: '已移动',
    search: '搜索笔记',
    searchPlaceholder: '搜索文件名或正文',
    searchEmpty: '没有匹配的笔记',
    searching: '正在搜索…',
    searchProgress: '正在搜索 {loaded}/{total}…',
    searchFailed: '部分笔记读取失败，搜索结果可能不完整。',
    delete: '删除',
    deleteTitle: '删除笔记',
    deleteConfirm: '确定删除「{name}」？仅本机先移除，同步时才会删远端。',
    deleteSelected: '删除所选',
    deleteSelectedTitle: '批量删除笔记',
    deleteSelectedConfirm:
      '确定删除这 {count} 篇笔记？仅本机先移除，同步时才会删远端。',
    deleted: '已删除',
    deletedCount: '已删除 {count} 篇笔记',
    selectNotes: '选择',
    selectAllNotes: '全选',
    selectDone: '完成',
    selectedCount: '已选 {count} 篇',
    saving: '保存中…',
    saveFailed: '保存失败',
    retrySave: '重试',
    savedToConflictCopy: '已保存到冲突副本',
    conflictOriginal: '原文件',
    conflictCopy: '冲突副本',
    openConflictOriginal: '查看原文件',
    openConflictCopy: '打开冲突副本',
    compareConflict: '对比两者',
    conflictOriginalMissing: '原文件已不存在。',
    close: '关闭',
    moveImagesFailed: '笔记已移动，但图片路径更新失败：{error}',
    deletedNote: '已删除「{name}」',
    undoDelete: '撤销',
    deleteUndone: '已恢复笔记',
    undoDeleteFailed: '恢复笔记失败：{error}',
    conflictSuffix: '冲突副本',
    conflictSaved:
      '磁盘上的笔记已被其他修改更新。当前编辑已另存为「{path}」，原文件保留磁盘上的内容。',
  },
  'en-US': {
    title: 'Notes',
    new: 'New',
    save: 'Save',
    back: 'Back',
    cancel: 'Cancel',
    folder: 'Notes folder',
    folderApply: 'Use',
    folderHint:
      'Pick or type a workspace folder; default / (workspace root). Saved per library.',
    folderCustom: 'Or type a path',
    folderSettingsHint: 'Change this folder in Settings → Notes',
    rootSaved: 'Notes folder updated',
    empty:
      'No Markdown in this folder yet. Create one, or pick another folder.',
    placeholder: 'Start writing…',
    titlePlaceholder: 'File name',
    unavailable: 'Open a workspace before taking notes.',
    saved: 'Saved on this device',
    dirty: 'Unsaved',
    undo: 'Undo',
    redo: 'Redo',
    toolbarMore: 'More',
    expand: 'Expand',
    collapse: 'Collapse',
    hideExplorer: 'Hide file explorer',
    showExplorer: 'Show file explorer',
    resizeExplorer: 'Drag to resize file explorer',
    bookmarks: 'Bookmarks',
    bookmark: 'Add bookmark',
    unbookmark: 'Remove bookmark',
    bookmarkMissing: 'File is no longer under the notes folder',
    bookmarkNeedWorkspace: 'Open a workspace before using bookmarks',
    bookmarkFailed: 'Could not save bookmarks: {error}',
    enterZen: 'Focus reading',
    exitZen: 'Exit reading',
    zenBadge: 'Read-only',
    createTitle: 'New note',
    createHint:
      'Name the note and choose a folder. On mobile, tap a folder then confirm.',
    createNoteTitle: 'Title',
    createNoteTitlePlaceholder: 'Untitled',
    createFolder: 'Target folder',
    createChild: 'Subfolder (optional)',
    createChildPlaceholder: 'e.g. diary',
    createTarget: 'Create in',
    createConfirm: 'Create',
    merge: 'Merge',
    mergeTitle: 'Merge notes',
    mergeHint:
      'Combine Markdown files from one folder into a single note. If you enter YYYY-MM, only that month’s YYYY-MM-DD.md files are merged, newest first. Source files stay in place.',
    mergeSource: 'Source folder',
    mergeTarget: 'Save to folder',
    mergeMonth: 'Month (optional)',
    mergeMonthInvalid: 'Month must look like YYYY-MM.',
    mergeOutput: 'Merged file name',
    mergeCount: 'Will merge {count} notes',
    mergeConfirm: 'Merge locally',
    mergeEmpty: 'This folder has no notes to merge.',
    mergeOverwriteTitle: 'Overwrite existing note',
    mergeOverwrite:
      '“{name}” already exists. Continuing will overwrite it on this device only.',
    merged: 'Merged {count} notes',
    copy: 'Copy',
    copyTitle: 'Copy note',
    copyHint: 'Choose a folder for the copy.',
    copyConfirm: 'Copy here',
    copySuffix: 'copy',
    copied: 'Copied',
    move: 'Move',
    moveTitle: 'Move note',
    moveHint: 'Choose a folder to move this note into.',
    moveConfirm: 'Move here',
    moved: 'Moved',
    search: 'Search notes',
    searchPlaceholder: 'Search name or text',
    searchEmpty: 'No matching notes',
    searching: 'Searching…',
    searchProgress: 'Searching {loaded}/{total}…',
    searchFailed:
      'Some notes could not be read. Search results may be incomplete.',
    delete: 'Delete',
    deleteTitle: 'Delete note',
    deleteConfirm:
      'Delete “{name}”? Removed locally first; remote deletion happens on sync.',
    deleteSelected: 'Delete selected',
    deleteSelectedTitle: 'Delete notes',
    deleteSelectedConfirm:
      'Delete these {count} notes? Removed locally first; remote deletion happens on sync.',
    deleted: 'Deleted',
    deletedCount: 'Deleted {count} notes',
    selectNotes: 'Select',
    selectAllNotes: 'Select all',
    selectDone: 'Done',
    selectedCount: '{count} selected',
    saving: 'Saving…',
    saveFailed: 'Save failed',
    retrySave: 'Retry',
    savedToConflictCopy: 'Saved to conflict copy',
    conflictOriginal: 'Original',
    conflictCopy: 'Conflict copy',
    openConflictOriginal: 'View original',
    openConflictCopy: 'Open conflict copy',
    compareConflict: 'Compare',
    conflictOriginalMissing: 'The original file no longer exists.',
    close: 'Close',
    moveImagesFailed:
      'The note was moved, but image paths could not be updated: {error}',
    deletedNote: 'Deleted “{name}”',
    undoDelete: 'Undo',
    deleteUndone: 'Note restored',
    undoDeleteFailed: 'Could not restore note: {error}',
    conflictSuffix: 'conflict copy',
    conflictSaved:
      'This note was changed on disk. Your edits were saved as “{path}”, and the original file keeps the content on disk.',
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

const SETTINGS_ID = 'ext.notes';

function createNotesView(api: PluginApi) {
  return function NotesActivityView(props: { t: (key: string) => string }) {
    return createElement(NotesView, { ...props, api });
  };
}

function createNotesSettings(api: PluginApi) {
  return function NotesSettingsView(props: { t: (key: string) => string }) {
    return createElement(NotesSettingsPanel, { ...props, api });
  };
}

export function createRuntimePlugin(): RuntimePlugin {
  let ui: PluginApi['ui'] | null = null;
  let uninstallMermaidZoom: (() => void) | null = null;

  return {
    manifest: {
      id: PLUGIN_ID,
      name: 'Notes',
      version: '0.8.0',
      origin: 'external',
      capabilities: ['feature'],
      platforms: ['desktop', 'mobile'],
      contributes: {
        settings: [
          {
            key: ROOT_SETTING_KEY,
            type: 'string',
            default: DEFAULT_ROOT,
            scope: 'workspace',
            titleKey: textKey('folder'),
            descriptionKey: textKey('folderHint'),
          },
        ],
      },
    },
    onload(api) {
      ui = api.ui;
      ensureStyle();
      if (typeof document !== 'undefined') {
        uninstallMermaidZoom = installMermaidZoomHandlers();
      }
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
      api.ui.registerSettingsSection({
        id: SETTINGS_ID,
        pluginId: PLUGIN_ID,
        labelKey: textKey('title'),
        platforms: ['desktop', 'mobile'],
        icon: createIcon(),
        component: createNotesSettings(api),
      });
    },
    onunload() {
      ui?.unregisterActivityView(VIEW_ID);
      ui?.unregisterSettingsSection(SETTINGS_ID);
      ui?.unregisterLocales(PLUGIN_ID);
      ui = null;
      uninstallMermaidZoom?.();
      uninstallMermaidZoom = null;
      closeMermaidViewer();
      removeStyle();
    },
  };
}

export {
  assetDisplayName,
  buildFileTree,
  copyNotePath,
  defaultCreateFolder,
  fileDisplayName,
  foldersUnderNotesRoot,
  formatRootInput,
  isNotePath,
  joinRelative,
  noteFileNameFromTitle,
  noteFilePath,
  normalizeRoot,
  parentDirOfPath,
  resolveCreateFolder,
  sanitizeAssetDisplayName,
  sanitizeNoteTitle,
  stemOf,
  WORKSPACE_ROOT_LABEL,
} from './helpers';
