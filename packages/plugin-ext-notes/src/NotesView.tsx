import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react';
import { ConfirmSheet } from './ConfirmSheet';
import { CreateNoteSheet } from './CreateNoteSheet';
import {
  MergeNotesSheet,
  type MergeNotesSheetConfirm,
} from './MergeNotesSheet';
import { NoteActionsSheet } from './NoteActionsSheet';
import {
  NoteConflictSheet,
  type NoteConflictComparison,
} from './NoteConflictSheet';
import { rewriteNoteBytes } from './notesLinks';
import type { LocalAssetIndexEntry, SyncEngine } from '@pixuli/core/vault';
import { useNoteLongPress } from './useNoteLongPress';
import { NotesCrepeEditor } from './NotesCrepeEditor';
import {
  loadNotesPluginData,
  remapBookmarkPaths,
  saveNotesBookmarks,
  saveNotesPluginData,
  toggleBookmarkPath,
} from './bookmarks';
import {
  AUTOSAVE_MS,
  DEFAULT_ROOT,
  STYLE_ID,
  assetDisplayName,
  buildFileTree,
  clampSidebarWidth,
  copyNotePath,
  defaultCreateFolder,
  expandNoteParents,
  fileDisplayName,
  foldersUnderNotesRoot,
  formatRootInput,
  isNotePath,
  normalizeRoot,
  noteFilePath,
  parentDirOfPath,
  readStoredExpandedFolders,
  readStoredSidebarOpen,
  readStoredSidebarWidth,
  sanitizeAssetDisplayName,
  textKey,
  writeStoredExpandedFolders,
  writeStoredSidebarOpen,
  writeStoredSidebarWidth,
  type FileTreeNode,
} from './helpers';
import {
  guessImageMimeType,
  relativeMarkdownAssetPath,
  resolveNoteAssetPath,
  uniqueAssetPath,
} from './notesAssets';
import {
  collectNoteSearchHits,
  normalizeSearchQuery,
  splitSearchMatches,
} from './notesSearch';
import {
  createNoteSearchCache,
  invalidateNoteSearchCache,
  loadNoteSearchContents,
  reconcileNoteSearchCache,
  setNoteSearchCache,
} from './notesSearchCache';
import { resolveNotesWorkspaceRoot, subscribeNotesRoot } from './notesRoot';
import {
  collectMergeSources,
  mergeNotesToFile,
  mergeOutputPath,
} from './notesMerge';
import { saveNoteSnapshot, type NoteSaveSnapshot } from './notesSave';
import type { PluginApi } from '@pixuli/core/plugin-runtime';
import type { LocalVault } from '@pixuli/core/vault';
import './styles.css';

type NotesViewProps = {
  t: (key: string) => string;
  api: PluginApi;
};

type ExtNotesCssBag = Record<string, string>;

function cssBag(): ExtNotesCssBag {
  const g = globalThis as typeof globalThis & {
    __pixuliExtNotesCssBag?: ExtNotesCssBag;
  };
  if (!g.__pixuliExtNotesCssBag) {
    g.__pixuliExtNotesCssBag = Object.create(null) as ExtNotesCssBag;
  }
  return g.__pixuliExtNotesCssBag;
}

/**
 * 注入 / 补回笔记 CSS。
 * 打包产物在模块求值时写入 `__pixuliExtNotesCssBag`；onunload 会删掉 style，
 * 工作区切换后再 load 时模块不再求值，必须由此重新挂上，否则布局错位。
 */
function ensureStyle(): void {
  if (typeof document === 'undefined') return;
  for (const [name, css] of Object.entries(cssBag())) {
    if (document.querySelector(`style[data-ext-notes-css="${name}"]`)) {
      continue;
    }
    const style = document.createElement('style');
    style.setAttribute('data-ext-notes-css', name);
    style.textContent = css;
    document.head.appendChild(style);
  }
  if (!document.getElementById(STYLE_ID)) {
    const marker = document.createElement('meta');
    marker.id = STYLE_ID;
    document.head.appendChild(marker);
  }
}

function removeStyle(): void {
  if (typeof document === 'undefined') return;
  document.getElementById(STYLE_ID)?.remove();
  document
    .querySelectorAll('style[data-ext-notes-css]')
    .forEach(node => node.remove());
}

function FolderIcon({ open }: { open: boolean }): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      {open ? (
        <path
          fill="currentColor"
          d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.172a1.5 1.5 0 0 1 1.06.44L8.5 3.72H13A1.5 1.5 0 0 1 14.5 5.22v.28H1.5v-2zM1.5 6.5h13v6A1.5 1.5 0 0 1 13 14H3a1.5 1.5 0 0 1-1.5-1.5v-6z"
        />
      ) : (
        <path
          fill="currentColor"
          d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.172a1.5 1.5 0 0 1 1.06.44L8.5 3.72H13A1.5 1.5 0 0 1 14.5 5.22v7.28A1.5 1.5 0 0 1 13 14H3a1.5 1.5 0 0 1-1.5-1.5v-9z"
        />
      )}
    </svg>
  );
}

function FileIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M3.5 1.5A1.5 1.5 0 0 1 5 0h4.293L13.5 4.207V13.5A1.5 1.5 0 0 1 12 15H5a1.5 1.5 0 0 1-1.5-1.5v-12zM9 1.5V4h2.5L9 1.5z"
      />
    </svg>
  );
}

function TrashIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M6 1.5A1.5 1.5 0 0 1 7.5 0h1A1.5 1.5 0 0 1 10 1.5V2h3.5a.5.5 0 0 1 0 1H13v9.5A1.5 1.5 0 0 1 11.5 14h-7A1.5 1.5 0 0 1 3 12.5V3H2.5a.5.5 0 0 1 0-1H6v-.5zM4 3v9.5a.5.5 0 0 0 .5.5h7a.5.5 0 0 0 .5-.5V3H4zm2.5 2.5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-1 0v-5a.5.5 0 0 1 .5-.5zm3 0a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-1 0v-5a.5.5 0 0 1 .5-.5z"
      />
    </svg>
  );
}

function MoveIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M2 3.5A1.5 1.5 0 0 1 3.5 2H7l1.2 1.5H12.5A1.5 1.5 0 0 1 14 5v1H8.7L7.5 4.5H3.5a.5.5 0 0 0-.5.5v7a.5.5 0 0 0 .5.5h9a.5.5 0 0 0 .5-.5V8H14v4.5A1.5 1.5 0 0 1 12.5 14h-9A1.5 1.5 0 0 1 2 12.5v-9z"
      />
      <path
        fill="currentColor"
        d="M9.2 7.2 11 5.4l.7.7-1.1 1.1H15v1h-4.4l1.1 1.1-.7.7-2.3-2.3z"
      />
    </svg>
  );
}

function CopyIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M5.5 1A1.5 1.5 0 0 0 4 2.5v8A1.5 1.5 0 0 0 5.5 12h6A1.5 1.5 0 0 0 13 10.5v-8A1.5 1.5 0 0 0 11.5 1h-6zM5 2.5a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 .5.5v8a.5.5 0 0 1-.5.5h-6a.5.5 0 0 1-.5-.5v-8z"
      />
      <path
        fill="currentColor"
        d="M2.5 4A1.5 1.5 0 0 0 1 5.5v8A1.5 1.5 0 0 0 2.5 15h6A1.5 1.5 0 0 0 10 13.5V13H9v.5a.5.5 0 0 1-.5.5h-6a.5.5 0 0 1-.5-.5v-8A.5.5 0 0 1 2.5 5H3V4h-.5z"
      />
    </svg>
  );
}

function BackIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M10.354 2.646a.5.5 0 0 1 0 .708L5.707 8l4.647 4.646a.5.5 0 0 1-.708.708l-5-5a.5.5 0 0 1 0-.708l5-5a.5.5 0 0 1 .708 0z"
      />
    </svg>
  );
}

function SaveIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M2.5 1A1.5 1.5 0 0 0 1 2.5v11A1.5 1.5 0 0 0 2.5 15h11a1.5 1.5 0 0 0 1.5-1.5V4.207a1.5 1.5 0 0 0-.44-1.06l-1.707-1.708A1.5 1.5 0 0 0 11.793 1H2.5zM4 2h6v3.5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5V2zm1 0v3h3V2H5zM3.5 9a.5.5 0 0 1 .5-.5h8a.5.5 0 0 1 .5.5v5h-9V9z"
      />
    </svg>
  );
}

function SidebarIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M2.5 2A1.5 1.5 0 0 0 1 3.5v9A1.5 1.5 0 0 0 2.5 14h11a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 13.5 2h-11zM2 3.5a.5.5 0 0 1 .5-.5H5v10H2.5a.5.5 0 0 1-.5-.5v-9zM6 13V3h7.5a.5.5 0 0 1 .5.5v9a.5.5 0 0 1-.5.5H6z"
      />
    </svg>
  );
}

function StarIcon({ filled }: { filled: boolean }): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      {filled ? (
        <path
          fill="currentColor"
          d="M8 1.2 9.96 5.2l4.4.64-3.18 3.1.75 4.36L8 11.24l-3.93 2.06.75-4.36L1.64 5.84l4.4-.64L8 1.2z"
        />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          d="M8 2.2 9.55 5.36l3.5.51-2.53 2.47.6 3.48L8 10.2l-3.12 1.62.6-3.48L2.95 5.87l3.5-.51L8 2.2z"
        />
      )}
    </svg>
  );
}

function ZenIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9zM3.5 3a.5.5 0 0 0-.5.5V5h10V3.5a.5.5 0 0 0-.5-.5h-9zM3 6v6.5a.5.5 0 0 0 .5.5H5V6H3zm3 0v7h4V6H6zm5 0v7h1.5a.5.5 0 0 0 .5-.5V6h-2z"
      />
    </svg>
  );
}

function MoreIcon(): ReactElement {
  return (
    <svg
      className="ext-notes-tree-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
    >
      <circle cx="3" cy="8" r="1.4" fill="currentColor" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" />
      <circle cx="13" cy="8" r="1.4" fill="currentColor" />
    </svg>
  );
}

function HighlightedSearchText({
  text,
  query,
}: {
  text: string;
  query: string;
}): ReactElement {
  return (
    <>
      {splitSearchMatches(text, query).map((part, index) =>
        part.match ? (
          <mark key={index} className="ext-notes-search-match">
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

function TreeNode({
  node,
  depth,
  selected,
  expanded,
  bookmarked,
  selectMode,
  checkedPaths,
  onToggle,
  onOpen,
  onToggleSelect,
  onToggleBookmark,
  onCopy,
  onMove,
  onDelete,
  onMore,
  t,
}: {
  node: FileTreeNode;
  depth: number;
  selected: string | null;
  expanded: Set<string>;
  bookmarked: Set<string>;
  selectMode?: boolean;
  checkedPaths?: Set<string>;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
  onToggleSelect?: (path: string) => void;
  onToggleBookmark: (path: string) => void;
  onCopy: (path: string) => void;
  onMove: (path: string) => void;
  onDelete: (path: string) => void;
  onMore?: (path: string) => void;
  t: (key: string) => string;
}): ReactElement {
  const pad = { paddingLeft: `${0.55 + depth * 0.75}rem` };
  const longPress = useNoteLongPress(
    onMore && node.type === 'file' ? () => onMore(node.path) : undefined,
  );
  if (node.type === 'file') {
    const active = node.path === selected;
    const starred = bookmarked.has(node.path);
    const checked = Boolean(checkedPaths?.has(node.path));
    return (
      <li>
        <div
          className={[
            'ext-notes-tree-row',
            'ext-notes-tree-row--file',
            active ? 'ext-notes-tree-row--active' : '',
            checked ? 'ext-notes-tree-row--checked' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={pad}
        >
          <button
            type="button"
            className="ext-notes-tree-main"
            aria-current={active ? 'true' : undefined}
            aria-pressed={selectMode ? checked : undefined}
            onPointerDown={selectMode ? undefined : longPress.onPointerDown}
            onPointerMove={selectMode ? undefined : longPress.onPointerMove}
            onPointerUp={selectMode ? undefined : longPress.onPointerUp}
            onPointerCancel={selectMode ? undefined : longPress.onPointerCancel}
            onPointerLeave={selectMode ? undefined : longPress.onPointerLeave}
            onContextMenu={selectMode ? undefined : longPress.onContextMenu}
            onTouchEnd={selectMode ? undefined : longPress.onTouchEnd}
            onClick={event => {
              if (!selectMode && longPress.consumeClick(event)) return;
              if (selectMode) {
                onToggleSelect?.(node.path);
                return;
              }
              onOpen(node.path);
            }}
          >
            {selectMode ? (
              <input
                className="ext-notes-tree-check"
                type="checkbox"
                checked={checked}
                readOnly
                tabIndex={-1}
                aria-hidden="true"
              />
            ) : (
              <span className="ext-notes-tree-toggle" aria-hidden="true" />
            )}
            <FileIcon />
            <span className="ext-notes-tree-label" title={node.name}>
              {node.name}
            </span>
          </button>
          {selectMode ? null : onMore ? (
            <button
              type="button"
              className="ext-notes-tree-action ext-notes-tree-action--more"
              aria-label={`${t(textKey('toolbarMore'))} · ${node.name}`}
              title={t(textKey('toolbarMore'))}
              aria-haspopup="dialog"
              onClick={event => {
                event.stopPropagation();
                onMore(node.path);
              }}
            >
              <MoreIcon />
            </button>
          ) : (
            <>
              <button
                type="button"
                className={[
                  'ext-notes-tree-action',
                  starred ? 'ext-notes-tree-action--star' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-pressed={starred}
                aria-label={
                  starred ? t(textKey('unbookmark')) : t(textKey('bookmark'))
                }
                title={
                  starred ? t(textKey('unbookmark')) : t(textKey('bookmark'))
                }
                onClick={event => {
                  event.stopPropagation();
                  onToggleBookmark(node.path);
                }}
              >
                <StarIcon filled={starred} />
              </button>
              <button
                type="button"
                className="ext-notes-tree-action"
                aria-label={t(textKey('copy'))}
                title={t(textKey('copy'))}
                onClick={event => {
                  event.stopPropagation();
                  onCopy(node.path);
                }}
              >
                <CopyIcon />
              </button>
              <button
                type="button"
                className="ext-notes-tree-action"
                aria-label={t(textKey('move'))}
                title={t(textKey('move'))}
                onClick={event => {
                  event.stopPropagation();
                  onMove(node.path);
                }}
              >
                <MoveIcon />
              </button>
              <button
                type="button"
                className="ext-notes-tree-action ext-notes-tree-action--danger"
                aria-label={t(textKey('delete'))}
                title={t(textKey('delete'))}
                onClick={event => {
                  event.stopPropagation();
                  onDelete(node.path);
                }}
              >
                <TrashIcon />
              </button>
            </>
          )}
        </div>
      </li>
    );
  }
  const open = expanded.has(node.path);
  return (
    <li>
      <button
        type="button"
        className="ext-notes-tree-row ext-notes-tree-row--dir"
        style={pad}
        aria-expanded={open}
        aria-label={open ? t(textKey('collapse')) : t(textKey('expand'))}
        onClick={() => onToggle(node.path)}
      >
        <span
          className={[
            'ext-notes-tree-chevron',
            open ? 'ext-notes-tree-chevron--open' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-hidden="true"
        />
        <FolderIcon open={open} />
        <span className="ext-notes-tree-label" title={node.name}>
          {node.name}
        </span>
      </button>
      {open ? (
        <ul className="ext-notes-tree-children">
          {(node.children || []).map(child => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              selected={selected}
              expanded={expanded}
              bookmarked={bookmarked}
              selectMode={selectMode}
              checkedPaths={checkedPaths}
              onToggle={onToggle}
              onOpen={onOpen}
              onToggleSelect={onToggleSelect}
              onToggleBookmark={onToggleBookmark}
              onCopy={onCopy}
              onMove={onMove}
              onDelete={onDelete}
              onMore={onMore}
              t={t}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function NotesView({ t, api }: NotesViewProps): ReactElement {
  const [root, setRoot] = useState(DEFAULT_ROOT);
  const [folders, setFolders] = useState<string[]>([]);
  const [tree, setTree] = useState<FileTreeNode | null>(null);
  const [mdPaths, setMdPaths] = useState<string[]>([]);
  const [namesByPath, setNamesByPath] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [baseline, setBaseline] = useState('');
  const [title, setTitle] = useState('');
  const [nameBaseline, setNameBaseline] = useState('');
  const [editorKey, setEditorKey] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [pane, setPane] = useState<'tree' | 'edit'>('tree');
  // 侧栏偏好按工作区记忆（本机 localStorage，见 helpers.UI_PREFS_STORAGE_KEY）
  const workspaceKeyRef = useRef<string | null>(
    api.app.getWorkspaceSnapshot?.()?.workspaceRootPath ?? null,
  );
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    readStoredSidebarOpen(workspaceKeyRef.current),
  );
  const [sidebarWidth, setSidebarWidth] = useState(() =>
    readStoredSidebarWidth(workspaceKeyRef.current),
  );
  const [sidebarResizing, setSidebarResizing] = useState(false);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [zenMode, setZenMode] = useState(false);
  const [bookmarksReady, setBookmarksReady] = useState(false);
  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);
  const [narrow, setNarrow] = useState(
    () => api.app.getPlatform() === 'mobile',
  );
  const [treeExpansion, setTreeExpansion] = useState<{
    paths: Set<string>;
    scope: { workspace: string | null; root: string } | null;
  }>(() => ({ paths: new Set([DEFAULT_ROOT]), scope: null }));
  const expanded = treeExpansion.paths;
  const setExpanded = useCallback(
    (action: Set<string> | ((previous: Set<string>) => Set<string>)) => {
      setTreeExpansion(previous => {
        const paths =
          typeof action === 'function' ? action(previous.paths) : action;
        return paths === previous.paths ? previous : { ...previous, paths };
      });
    },
    [],
  );
  const restoreExpanded = (nextRoot: string) => {
    const workspace = workspaceKeyRef.current;
    setTreeExpansion({
      paths: readStoredExpandedFolders(workspace, nextRoot),
      scope: { workspace, root: normalizeRoot(nextRoot) },
    });
  };
  useEffect(() => {
    if (!treeExpansion.scope) return;
    writeStoredExpandedFolders(
      treeExpansion.scope.workspace,
      treeExpansion.scope.root,
      treeExpansion.paths,
    );
  }, [treeExpansion]);
  const [actionsPath, setActionsPath] = useState<string | null>(null);
  const [preferredFolder, setPreferredFolder] = useState<string | null>(null);
  const [folderSheet, setFolderSheet] = useState<
    'create' | 'copy' | 'move' | null
  >(null);
  const [folderSheetInitial, setFolderSheetInitial] = useState('');
  const [copySourcePath, setCopySourcePath] = useState<string | null>(null);
  const [moveSourcePath, setMoveSourcePath] = useState<string | null>(null);
  const [deletePaths, setDeletePaths] = useState<string[] | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [checkedPaths, setCheckedPaths] = useState<Set<string>>(new Set());
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSourceInitial, setMergeSourceInitial] = useState('');
  const [mergeOverwrite, setMergeOverwrite] =
    useState<MergeNotesSheetConfirm | null>(null);
  const [saveState, setSaveState] = useState<{
    status: 'idle' | 'saving' | 'saved' | 'failed';
    error?: string;
  }>({ status: 'idle' });
  const [conflict, setConflict] = useState<{
    originalPath: string;
    copyPath: string;
  } | null>(null);
  const [comparison, setComparison] = useState<NoteConflictComparison | null>(
    null,
  );
  const [deletedNotes, setDeletedNotes] = useState<
    {
      items: {
        path: string;
        name: string;
        data: Uint8Array;
        entry: LocalAssetIndexEntry;
        bookmarked: boolean;
        wasSelected: boolean;
        restored: boolean;
      }[];
      vault: LocalVault;
      sync: SyncEngine;
      workspace: string | null;
    }[]
  >([]);
  const undoBusyRef = useRef(false);
  const libraryRefreshRef = useRef<{
    timer: ReturnType<typeof setTimeout>;
    workspace: string | null;
  } | null>(null);

  function flushLibraryRefresh() {
    const pending = libraryRefreshRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    libraryRefreshRef.current = null;
    const current = api.app.getWorkspaceSnapshot?.()?.workspaceRootPath ?? null;
    if (current === pending.workspace) {
      void api.app.loadAssets().catch(() => {});
    }
  }
  const flushLibraryRefreshRef = useRef(flushLibraryRefresh);
  flushLibraryRefreshRef.current = flushLibraryRefresh;

  function scheduleLibraryRefresh() {
    if (libraryRefreshRef.current) {
      clearTimeout(libraryRefreshRef.current.timer);
    }
    libraryRefreshRef.current = {
      workspace: workspaceKeyRef.current,
      timer: setTimeout(() => flushLibraryRefreshRef.current(), 5000),
    };
  }

  useEffect(
    () => () => {
      void saveChainRef.current.then(() => flushLibraryRefreshRef.current());
    },
    [],
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [searchContents, setSearchContents] = useState<Record<string, string>>(
    {},
  );
  const autosaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedRef = useRef<string | null>(null);
  /** 打开当前笔记时的工作区，换库后仍写回原库 */
  const noteVaultRef = useRef<LocalVault | null>(null);
  const conflictCopyPathRef = useRef<string | null>(null);
  const saveChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const mountedRef = useRef(true);
  const flushSaveRef = useRef<
    (
      options?: { toast?: boolean },
      snapshot?: NoteSaveSnapshot,
    ) => Promise<boolean>
  >(async () => true);
  const openGenerationRef = useRef(0);
  const renamedPathsRef = useRef(new Map<string, string>());
  const draftRef = useRef('');
  const baselineRef = useRef('');
  const titleRef = useRef('');
  const nameBaselineRef = useRef('');
  const namesByPathRef = useRef<Record<string, string>>({});
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchCacheRef = useRef(createNoteSearchCache());
  const [searchHighlight, setSearchHighlight] = useState('');
  const [searchRefresh, setSearchRefresh] = useState(0);
  const [searchStatus, setSearchStatus] = useState<{
    query: string;
    loaded: number;
    total: number;
    done: boolean;
    failed: boolean;
  } | null>(null);
  const foldersRef = useRef<string[]>([]);
  foldersRef.current = folders;
  const imageBlobRef = useRef<Map<string, string>>(new Map());
  const rootStateRef = useRef(root);
  const reloadForRootRef = useRef<(next: string) => Promise<void>>(
    async () => {},
  );
  selectedRef.current = selected;
  rootStateRef.current = root;
  draftRef.current = draft;
  baselineRef.current = baseline;
  titleRef.current = title;
  nameBaselineRef.current = nameBaseline;
  namesByPathRef.current = namesByPath;
  const dirty = Boolean(
    selected &&
      (draft !== baseline || sanitizeAssetDisplayName(title) !== nameBaseline),
  );

  async function refreshTree(nextRoot: string) {
    const vault = api.app.getVault();
    const base = normalizeRoot(nextRoot);
    const [entries, folderList] = await Promise.all([
      vault.list(),
      vault.listFolders(),
    ]);
    const availableFolders = [
      '',
      ...folderList
        .map(normalizeRoot)
        .filter(folder => folder && folder !== base),
    ]
      .filter((folder, index, all) => all.indexOf(folder) === index)
      .sort((a, b) => {
        if (a === '') return -1;
        if (b === '') return 1;
        return a.localeCompare(b, 'zh');
      });
    if (!availableFolders.includes(base)) {
      availableFolders.unshift(base);
    }
    const noteEntries = entries.filter(
      entry => !entry.deletedAt && isNotePath(base, entry.relativePath),
    );
    reconcileNoteSearchCache(searchCacheRef.current, noteEntries);
    const nextMd = noteEntries
      .map(entry => entry.relativePath)
      .sort((a, b) => a.localeCompare(b, 'zh'));
    const nextNames: Record<string, string> = {};
    for (const entry of noteEntries) {
      nextNames[entry.relativePath] = assetDisplayName(
        entry.relativePath,
        entry.name,
      );
    }
    setFolders(availableFolders);
    setMdPaths(nextMd);
    setNamesByPath(nextNames);
    setTree(buildFileTree(base, nextMd, availableFolders, nextNames));
    setExpanded(prev => {
      const next = new Set(prev);
      next.add(base);
      return next;
    });
    const path = selectedRef.current;
    if (path && nextNames[path]) {
      setTitle(nextNames[path]);
      setNameBaseline(nextNames[path]);
      nameBaselineRef.current = nextNames[path];
    }
    return path && nextMd.includes(path) ? path : null;
  }

  async function persistLastOpened(path: string | null) {
    if (!api.app.getWorkspaceSnapshot?.()?.workspaceRootPath) return;
    try {
      await saveNotesPluginData(api.app, { lastOpenedPath: path });
    } catch {
      // 无工作区时忽略
    }
  }

  function captureSaveSnapshot(): NoteSaveSnapshot | null {
    const path = selectedRef.current;
    const vault = noteVaultRef.current;
    if (!path || !vault) return null;
    return {
      path,
      body: draftRef.current,
      baseline: baselineRef.current,
      title: titleRef.current,
      nameBaseline: nameBaselineRef.current,
      vault,
      conflictCopyPath: conflictCopyPathRef.current,
    };
  }

  function cancelAutosave() {
    if (autosaveRef.current) {
      clearTimeout(autosaveRef.current);
      autosaveRef.current = null;
    }
  }

  async function openNote(path: string, highlight = '') {
    const generation = ++openGenerationRef.current;
    if (selectedRef.current) {
      const saved = await flushSaveRef.current();
      if (!saved) return;
    }
    if (generation !== openGenerationRef.current) return;
    setMessage('');
    const vault = api.app.getVault();
    const [bytes, entry] = await Promise.all([
      vault.adapter.readFile(path),
      vault.getByPath(path),
    ]);
    if (generation !== openGenerationRef.current) return;
    const text = new TextDecoder().decode(bytes);
    const display = assetDisplayName(path, entry?.name);
    noteVaultRef.current = vault;
    conflictCopyPathRef.current = null;
    setConflict(null);
    setComparison(null);
    setSaveState({ status: 'idle' });
    selectedRef.current = path;
    draftRef.current = text;
    baselineRef.current = text;
    titleRef.current = display;
    setSelected(path);
    setTitle(display);
    setNameBaseline(display);
    nameBaselineRef.current = display;
    setDraft(text);
    setBaseline(text);
    setNoteSearchCache(searchCacheRef.current, path, text);
    setSearchHighlight(highlight);
    setExpanded(prev => expandNoteParents(prev, rootStateRef.current, path));
    setEditorKey(key => key + 1);
    if (narrow) setPane('edit');
    void persistLastOpened(path);
  }

  async function bootstrap(nextRoot = root, lastOpenedPath?: string | null) {
    const path = await refreshTree(nextRoot);
    const restore =
      path ??
      (lastOpenedPath && isNotePath(nextRoot, lastOpenedPath)
        ? lastOpenedPath
        : null);
    if (restore) {
      try {
        await openNote(restore);
        return;
      } catch {
        // 上次打开的文件已不在
      }
    }
    setSelected(null);
    setDraft('');
    setBaseline('');
    setTitle('');
    setNameBaseline('');
    nameBaselineRef.current = '';
    if (narrow) setPane('tree');
  }

  useEffect(() => {
    mountedRef.current = true;
    const flushPending = () => {
      cancelAutosave();
      const snapshot = captureSaveSnapshot();
      if (snapshot) void flushSaveRef.current({}, snapshot);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };
    window.addEventListener('pagehide', flushPending);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    ensureStyle();
    const syncNarrow = () => {
      if (typeof window === 'undefined' || !window.matchMedia) {
        setNarrow(api.app.getPlatform() === 'mobile');
        return;
      }
      setNarrow(
        api.app.getPlatform() === 'mobile' ||
          window.matchMedia('(max-width: 720px)').matches,
      );
    };
    syncNarrow();
    const mq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(max-width: 720px)')
        : null;
    mq?.addEventListener?.('change', syncNarrow);
    void (async () => {
      try {
        const data = await loadNotesPluginData(api.app);
        if (cancelled) return;
        const nextRoot = await resolveNotesWorkspaceRoot(api);
        if (cancelled) return;
        setRoot(nextRoot);
        rootStateRef.current = nextRoot;
        restoreExpanded(nextRoot);
        setBookmarks(data.bookmarks);
        setBookmarksReady(true);
        await bootstrap(nextRoot, data.lastOpenedPath);
      } catch {
        if (!cancelled) setMessage(t(textKey('unavailable')));
      }
    })();
    return () => {
      cancelled = true;
      mq?.removeEventListener?.('change', syncNarrow);
      cancelAutosave();
      const snapshot = captureSaveSnapshot();
      mountedRef.current = false;
      if (snapshot) void flushSaveRef.current({}, snapshot);
      void saveChainRef.current.then(() => flushLibraryRefreshRef.current());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    let rootPath = api.app.getWorkspaceSnapshot?.()?.workspaceRootPath ?? null;
    const unsub = api.app.subscribeWorkspace?.(() => {
      const next = api.app.getWorkspaceSnapshot()?.workspaceRootPath ?? null;
      if (next === rootPath) return;
      rootPath = next;
      workspaceKeyRef.current = next;
      setSidebarOpen(readStoredSidebarOpen(next));
      setSidebarWidth(readStoredSidebarWidth(next));
      // 换库：补回可能被 unload 掉的 CSS，并重置编辑器 / 树，避免错位与脏状态
      ensureStyle();
      cancelAutosave();
      const pending = captureSaveSnapshot();
      if (pending) void flushSaveRef.current({}, pending);
      noteVaultRef.current = null;
      conflictCopyPathRef.current = null;
      selectedRef.current = null;
      openGenerationRef.current += 1;
      setZenMode(false);
      setBusy(false);
      setMessage('');
      setConflict(null);
      setComparison(null);
      setSaveState({ status: 'idle' });
      setDeletedNotes([]);
      setSelected(null);
      selectedRef.current = null;
      setDraft('');
      setBaseline('');
      setTitle('');
      setNameBaseline('');
      nameBaselineRef.current = '';
      setTree(null);
      setMdPaths([]);
      setNamesByPath({});
      setFolderSheet(null);
      setCopySourcePath(null);
      setMoveSourcePath(null);
      setDeletePaths(null);
      setSelectMode(false);
      setCheckedPaths(new Set());
      setActionsPath(null);
      setSearchQuery('');
      setSearchContents({});
      setSearchStatus(null);
      setSearchHighlight('');
      searchCacheRef.current = createNoteSearchCache();
      setTreeExpansion({ paths: new Set([DEFAULT_ROOT]), scope: null });
      setPane('tree');
      setEditorKey(key => key + 1);
      if (!next) {
        setRoot(DEFAULT_ROOT);
        rootStateRef.current = DEFAULT_ROOT;
        setBookmarks([]);
        setBookmarksReady(false);
        return;
      }
      void (async () => {
        try {
          const data = await loadNotesPluginData(api.app);
          if (cancelled) return;
          const nextRoot = await resolveNotesWorkspaceRoot(api);
          if (cancelled) return;
          setRoot(nextRoot);
          rootStateRef.current = nextRoot;
          restoreExpanded(nextRoot);
          setBookmarks(data.bookmarks);
          setBookmarksReady(true);
          await bootstrap(nextRoot, data.lastOpenedPath);
        } catch {
          if (!cancelled) setMessage(t(textKey('unavailable')));
        }
      })();
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  async function flushSave(
    options: { toast?: boolean } = {},
    prepared?: NoteSaveSnapshot,
  ): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      let snapshot = prepared ?? captureSaveSnapshot();
      if (!snapshot) return true;
      const renamedPath = renamedPathsRef.current.get(snapshot.path);
      if (renamedPath && renamedPath !== snapshot.path) {
        const original = await snapshot.vault.getByPath(snapshot.path);
        if (!original || original.deletedAt) {
          snapshot = { ...snapshot, path: renamedPath };
        }
      }
      const sameNote =
        selectedRef.current === snapshot.path &&
        noteVaultRef.current === snapshot.vault;
      const needsSave =
        snapshot.body !== snapshot.baseline ||
        sanitizeAssetDisplayName(snapshot.title) !== snapshot.nameBaseline;
      if (mountedRef.current && sameNote) {
        setBusy(true);
        setMessage('');
        if (needsSave) setSaveState({ status: 'saving' });
      }
      try {
        const result = await saveNoteSnapshot(
          snapshot,
          t(textKey('conflictSuffix')),
        );
        if (result.status === 'failed') {
          if (mountedRef.current && sameNote) {
            setMessage(result.error ?? '');
            setSaveState({ status: 'failed', error: result.error });
          }
          return false;
        }
        if (result.status === 'unchanged') {
          if (mountedRef.current && sameNote) {
            setSaveState(previous =>
              previous.status === 'failed' || previous.status === 'saving'
                ? { status: 'saved' }
                : previous,
            );
          }
          return true;
        }
        if (mountedRef.current && sameNote) {
          setSaveState({ status: 'saved' });
        }

        const stillCurrent =
          selectedRef.current === snapshot.path &&
          noteVaultRef.current === snapshot.vault;
        const body = snapshot.body;
        const livePath = result.path;

        if (result.status === 'conflict-copy') {
          if (stillCurrent) {
            conflictCopyPathRef.current = result.conflictCopyPath;
            // 保存期间继续输入时，基线仍要推进到刚写入的正文，否则下次保存会误判为外部修改
            baselineRef.current = body;
            if (mountedRef.current) setBaseline(body);
            if (mountedRef.current) {
              setConflict({
                originalPath: livePath,
                copyPath: result.conflictCopyPath ?? livePath,
              });
              try {
                await api.app.loadAssets();
                await refreshTree(rootStateRef.current);
              } catch {
                // 副本已写入，刷新列表失败不影响保存结果
              }
            }
          }
          invalidateNoteSearchCache(
            searchCacheRef.current,
            result.conflictCopyPath ?? livePath,
          );
          return true;
        }

        setNoteSearchCache(searchCacheRef.current, livePath, body);
        if (livePath !== snapshot.path) {
          renamedPathsRef.current.set(snapshot.path, livePath);
        }
        if (stillCurrent) {
          conflictCopyPathRef.current = null;
          // 保存期间继续输入时，基线仍要推进到刚写入的正文，否则下次保存会误判为外部修改
          baselineRef.current = body;
          if (mountedRef.current) setBaseline(body);
          if (livePath !== snapshot.path) {
            selectedRef.current = livePath;
            if (mountedRef.current) setSelected(livePath);
          }
          const finalName = fileDisplayName(livePath);
          if (
            sanitizeAssetDisplayName(titleRef.current) ===
            sanitizeAssetDisplayName(snapshot.title)
          ) {
            titleRef.current = finalName;
            nameBaselineRef.current = finalName;
            if (mountedRef.current) {
              setTitle(finalName);
              setNameBaseline(finalName);
            }
          }
        }
        if (livePath !== snapshot.path) {
          invalidateNoteSearchCache(searchCacheRef.current, snapshot.path);
          if (stillCurrent) void persistLastOpened(livePath);
          if (stillCurrent && bookmarks.includes(snapshot.path)) {
            const remapped = remapBookmarkPaths(
              bookmarks,
              snapshot.path,
              livePath,
            );
            if (mountedRef.current) setBookmarks(remapped);
            try {
              const savedBookmarks = await saveNotesBookmarks(
                api.app,
                remapped,
              );
              if (mountedRef.current && stillCurrent) {
                setBookmarks(savedBookmarks);
              }
            } catch {
              // 书签失败不阻断保存
            }
          }
        }
        if (!mountedRef.current) {
          scheduleLibraryRefresh();
          flushLibraryRefresh();
        }
        if (mountedRef.current && stillCurrent) {
          try {
            if (livePath !== snapshot.path) {
              if (libraryRefreshRef.current) {
                clearTimeout(libraryRefreshRef.current.timer);
                libraryRefreshRef.current = null;
              }
              await api.app.loadAssets();
              await refreshTree(rootStateRef.current);
            } else {
              scheduleLibraryRefresh();
              setSearchContents(previous =>
                previous[livePath] === body
                  ? previous
                  : { ...previous, [livePath]: body },
              );
            }
          } catch {
            // 内容已写入
          }
          if (options.toast) api.app.showSuccess(t(textKey('saved')));
        }
        return true;
      } finally {
        if (mountedRef.current && sameNote) setBusy(false);
      }
    };

    const task = saveChainRef.current.then(run, run);
    saveChainRef.current = task.catch(() => undefined);
    return task;
  }
  flushSaveRef.current = flushSave;

  function toggleSidebar() {
    if (zenMode) return;
    setSidebarOpen(prev => {
      const next = !prev;
      writeStoredSidebarOpen(workspaceKeyRef.current, next);
      return next;
    });
  }

  async function toggleBookmark(path: string) {
    if (!path || !bookmarksReady) return;
    if (!api.app.getWorkspaceSnapshot?.()?.workspaceRootPath) {
      api.app.showError(t(textKey('bookmarkNeedWorkspace')));
      return;
    }
    const next = toggleBookmarkPath(bookmarks, path);
    setBookmarks(next);
    try {
      setBookmarks(await saveNotesBookmarks(api.app, next));
    } catch (err) {
      setBookmarks(bookmarks);
      const message = err instanceof Error ? err.message : String(err);
      api.app.showError(
        t(textKey('bookmarkFailed')).replace('{error}', message),
      );
    }
  }

  async function enterZen() {
    if (!selected || zenMode) return;
    if (dirty) await flushSave();
    setZenMode(true);
    if (narrow) setPane('edit');
  }

  function exitZen() {
    setZenMode(false);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && zenMode) {
        if (document.querySelector('.ext-notes-mermaid-viewer')) return;
        event.preventDefault();
        exitZen();
        return;
      }
      if (zenMode) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void flushSave({ toast: true });
      }
      if ((event.metaKey || event.ctrlKey) && event.key === '\\') {
        event.preventDefault();
        toggleSidebar();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        if (narrow) setPane('tree');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flushSave / toggleSidebar 用 ref；只跟 zen 切换
  }, [zenMode]);

  function scheduleAutosave() {
    if (autosaveRef.current) clearTimeout(autosaveRef.current);
    autosaveRef.current = setTimeout(() => {
      void flushSave();
    }, AUTOSAVE_MS);
  }

  useEffect(() => {
    const query = normalizeSearchQuery(searchQuery);
    if (!query) {
      setSearchContents({});
      setSearchStatus(null);
      return;
    }
    let cancelled = false;
    const cache = searchCacheRef.current;
    const base = normalizeRoot(root);
    const isCancelled = () => cancelled || cache !== searchCacheRef.current;
    setSearchStatus({
      query,
      loaded: 0,
      total: 0,
      done: false,
      failed: false,
    });
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const vault = api.app.getVault();
          const entries = await vault.list();
          if (isCancelled()) return;
          const noteEntries = entries.filter(
            entry => !entry.deletedAt && isNotePath(base, entry.relativePath),
          );
          reconcileNoteSearchCache(cache, noteEntries);
          const paths = noteEntries
            .map(entry => entry.relativePath)
            .sort((a, b) => a.localeCompare(b, 'zh'));
          const names: Record<string, string> = {};
          for (const entry of noteEntries) {
            names[entry.relativePath] = assetDisplayName(
              entry.relativePath,
              entry.name,
            );
          }
          const pathsChanged =
            paths.length !== mdPaths.length ||
            paths.some((path, index) => path !== mdPaths[index]);
          const previousNames = namesByPathRef.current;
          const namesChanged =
            Object.keys(names).length !== Object.keys(previousNames).length ||
            paths.some(path => names[path] !== previousNames[path]);
          if (pathsChanged || namesChanged) {
            setMdPaths(paths);
            setNamesByPath(names);
            setTree(buildFileTree(base, paths, foldersRef.current, names));
            if (pathsChanged) return;
          }
          const result = await loadNoteSearchContents({
            cache,
            paths,
            readFile: path => vault.adapter.readFile(path),
            isCancelled,
            onProgress: ({ contents, loaded, total }) => {
              if (isCancelled()) return;
              setSearchContents(contents);
              setSearchStatus({
                query,
                loaded,
                total,
                done: false,
                failed: false,
              });
            },
          });
          if (isCancelled()) return;
          setSearchContents(result.contents);
          setSearchStatus({
            query,
            loaded: paths.length,
            total: paths.length,
            done: true,
            failed: result.failed > 0,
          });
        } catch {
          if (isCancelled()) return;
          setSearchStatus({
            query,
            loaded: 0,
            total: 0,
            done: true,
            failed: true,
          });
        }
      })();
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [api, mdPaths, root, searchQuery, searchRefresh]);

  useEffect(() => {
    if (!normalizeSearchQuery(searchQuery)) return;
    const refresh = () => {
      if (document.visibilityState !== 'hidden') {
        setSearchRefresh(value => value + 1);
      }
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [searchQuery]);

  useEffect(() => {
    const blobs = imageBlobRef.current;
    return () => {
      for (const url of blobs.values()) URL.revokeObjectURL(url);
      blobs.clear();
    };
  }, []);

  useEffect(() => {
    return subscribeNotesRoot(next => {
      if (next === rootStateRef.current) return;
      void reloadForRootRef.current(next).catch(() => {
        setMessage(t(textKey('unavailable')));
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  async function reloadForRoot(next: string) {
    if (autosaveRef.current) {
      clearTimeout(autosaveRef.current);
      autosaveRef.current = null;
    }
    const saved = await flushSave();
    if (!saved) return;
    setRoot(next);
    rootStateRef.current = next;
    setSelected(null);
    selectedRef.current = null;
    noteVaultRef.current = null;
    conflictCopyPathRef.current = null;
    setConflict(null);
    setComparison(null);
    setSaveState({ status: 'idle' });
    setDeletedNotes([]);
    setPreferredFolder(null);
    setFolderSheet(null);
    setCopySourcePath(null);
    setMoveSourcePath(null);
    setDeletePaths(null);
    setSelectMode(false);
    setCheckedPaths(new Set());
    setMergeOpen(false);
    setMergeOverwrite(null);
    setActionsPath(null);
    setSearchQuery('');
    setSearchStatus(null);
    setSearchHighlight('');
    restoreExpanded(next);
    await bootstrap(next, null);
    if (narrow) setPane('tree');
  }
  reloadForRootRef.current = reloadForRoot;

  const createFolders = useMemo(
    () => foldersUnderNotesRoot(root, folders),
    [root, folders],
  );

  function openCreateSheet() {
    setCopySourcePath(null);
    setMoveSourcePath(null);
    setFolderSheetInitial(
      defaultCreateFolder({
        notesRoot: root,
        selectedPath: selected,
        preferredFolder,
        folderPaths: folders,
      }),
    );
    setFolderSheet('create');
  }

  function requestMerge() {
    if (busy) return;
    const source = defaultCreateFolder({
      notesRoot: root,
      selectedPath: selected,
      preferredFolder,
      folderPaths: folders,
    });
    setMergeSourceInitial(source);
    setMergeOpen(true);
  }

  async function runMerge(payload: MergeNotesSheetConfirm, overwrite = false) {
    const sources = collectMergeSources(
      mdPaths,
      payload.sourceFolder,
      payload.month,
    );
    if (sources.length === 0) {
      setMessage(t(textKey('mergeEmpty')));
      return;
    }
    const outputPath = mergeOutputPath(payload.targetFolder, payload.title);
    const existingEntry = await api.app.getVault().getByPath(outputPath);
    const existing = Boolean(existingEntry && !existingEntry.deletedAt);
    if (existing && !overwrite) {
      setMergeOverwrite(payload);
      return;
    }
    if (dirty) {
      const saved = await flushSave();
      if (!saved) return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await mergeNotesToFile({
        vault: api.app.getVault(),
        sources,
        outputPath,
        overwrite: existing,
      });
      await api.app.loadAssets();
      setMergeOpen(false);
      setMergeOverwrite(null);
      await refreshTree(root);
      await openNote(result.path);
      api.app.showSuccess(
        t(textKey('merged')).replace('{count}', String(result.count)),
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function requestCopy(path: string) {
    if (!path || busy) return;
    setCopySourcePath(path);
    setMoveSourcePath(null);
    setFolderSheetInitial(
      defaultCreateFolder({
        notesRoot: root,
        selectedPath: path,
        preferredFolder: parentDirOfPath(path),
        folderPaths: folders,
      }),
    );
    setFolderSheet('copy');
  }

  function requestMove(path: string) {
    if (!path || busy) return;
    setMoveSourcePath(path);
    setCopySourcePath(null);
    setFolderSheetInitial(
      defaultCreateFolder({
        notesRoot: root,
        selectedPath: path,
        preferredFolder: parentDirOfPath(path),
        folderPaths: folders,
      }),
    );
    setFolderSheet('move');
  }

  function requestDelete(path: string) {
    if (!path || busy) return;
    setDeletePaths([path]);
  }

  function toggleChecked(path: string) {
    setCheckedPaths(previous => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setCheckedPaths(new Set());
  }

  async function copyNoteToFolder(targetDir: string) {
    const source = copySourcePath;
    if (!source) return;
    if (selectedRef.current === source && dirty) {
      await flushSave();
    }
    setBusy(true);
    setMessage('');
    try {
      const vault = api.app.getVault();
      const sync = api.app.getSyncEngine();
      const dir = normalizeRoot(targetDir);
      if (dir) {
        await vault.createFolder(dir);
      }
      const bytes = await vault.adapter.readFile(source);
      const path = copyNotePath(source, mdPaths, {
        targetDir: dir,
        copySuffix: t(textKey('copySuffix')),
      });
      const diskName = fileDisplayName(path);
      const rewritten = rewriteNoteBytes(bytes, source, path);
      const file = new File([rewritten.slice()], diskName, {
        type: 'text/markdown',
      });
      await vault.importFile(file, path, {
        name: diskName,
        mimeType: 'text/markdown',
        syncState: 'local-only',
      });
      await sync.enqueuePush({
        type: 'upload',
        relativePath: path,
      });
      await api.app.loadAssets();
      setPreferredFolder(dir);
      setExpanded(prev => {
        const next = new Set(prev);
        next.add(dir);
        if (root) next.add(root);
        return next;
      });
      setFolderSheet(null);
      setCopySourcePath(null);
      await refreshTree(root);
      await openNote(path);
      api.app.showSuccess(t(textKey('copied')));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function moveNoteToFolder(targetDir: string) {
    const source = moveSourcePath;
    if (!source) return;
    let liveSource = source;
    if (selectedRef.current === source && dirty) {
      await flushSave();
      liveSource = selectedRef.current ?? source;
    }
    setBusy(true);
    setMessage('');
    try {
      const vault = api.app.getVault();
      const dir = normalizeRoot(targetDir);
      if (dir) {
        await vault.createFolder(dir);
      }
      if (parentDirOfPath(liveSource) === dir) {
        setFolderSheet(null);
        setMoveSourcePath(null);
        return;
      }
      const moved = await vault.moveFile(liveSource, dir);
      const nextPath = moved.relativePath;
      let imageRewriteError = '';
      try {
        const bytes = await vault.adapter.readFile(nextPath);
        const rewritten = rewriteNoteBytes(bytes, liveSource, nextPath);
        if (rewritten !== bytes) {
          await vault.writeContent(nextPath, rewritten);
        }
      } catch (err) {
        imageRewriteError = t(textKey('moveImagesFailed')).replace(
          '{error}',
          err instanceof Error ? err.message : String(err),
        );
      }
      invalidateNoteSearchCache(searchCacheRef.current, nextPath);
      if (bookmarks.includes(liveSource) || bookmarks.includes(source)) {
        const remapped = remapBookmarkPaths(
          remapBookmarkPaths(bookmarks, source, liveSource),
          liveSource,
          nextPath,
        );
        setBookmarks(remapped);
        try {
          setBookmarks(await saveNotesBookmarks(api.app, remapped));
        } catch {
          // ignore bookmark persist failure after a successful move
        }
      }
      invalidateNoteSearchCache(searchCacheRef.current, liveSource);
      await api.app.loadAssets();
      setPreferredFolder(dir);
      setExpanded(prev => {
        const next = new Set(prev);
        next.add(dir);
        if (root) next.add(root);
        return next;
      });
      setFolderSheet(null);
      setMoveSourcePath(null);
      await refreshTree(root);
      if (
        selectedRef.current === liveSource ||
        selectedRef.current === source
      ) {
        await openNote(nextPath);
      }
      if (imageRewriteError) {
        setMessage(imageRewriteError);
        api.app.showError(imageRewriteError);
      } else {
        api.app.showSuccess(t(textKey('moved')));
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    const paths = [...new Set(deletePaths ?? [])].filter(Boolean);
    if (paths.length === 0) return;
    cancelAutosave();
    const current = selectedRef.current;
    const deletingCurrent = Boolean(current && paths.includes(current));
    const previousVault = noteVaultRef.current;
    const previousConflict = conflictCopyPathRef.current;
    if (!deletingCurrent) {
      const saved = await flushSave();
      if (!saved) return;
    } else {
      await saveChainRef.current;
      selectedRef.current = null;
      noteVaultRef.current = null;
      conflictCopyPathRef.current = null;
    }
    setBusy(true);
    setMessage('');
    const deletedItems: (typeof deletedNotes)[number]['items'] = [];
    try {
      const vault = api.app.getVault();
      const sync = api.app.getSyncEngine();
      const workspace = workspaceKeyRef.current;
      for (const path of paths) {
        const entry = await vault.getByPath(path);
        let backup: Uint8Array | null = null;
        if (
          entry &&
          !entry.deletedAt &&
          vault.restoreFile &&
          sync.enqueueRestore
        ) {
          backup = (await vault.adapter.readFile(path)).slice();
        }
        await vault.softDelete(path);
        const deletedEntry = await vault.getByPath(path);
        if (backup && deletedEntry) {
          deletedItems.push({
            path,
            name: namesByPath[path] || fileDisplayName(path),
            data: backup,
            entry: { ...deletedEntry },
            bookmarked: bookmarks.includes(path),
            wasSelected: current === path,
            restored: false,
          });
        }
        invalidateNoteSearchCache(searchCacheRef.current, path);
        await sync.enqueuePush({
          type: 'delete',
          relativePath: path,
        });
      }
      if (deletedItems.length > 0 && workspace === workspaceKeyRef.current) {
        setDeletedNotes(previous => [
          ...previous,
          { items: deletedItems, vault, sync, workspace },
        ]);
      }
      if (deletingCurrent) {
        setSelected(null);
        setDraft('');
        setBaseline('');
        setTitle('');
        setNameBaseline('');
        nameBaselineRef.current = '';
        setConflict(null);
        setComparison(null);
        setSaveState({ status: 'idle' });
        void persistLastOpened(null);
        if (narrow) setPane('tree');
      }
      await api.app.loadAssets();
      setDeletePaths(null);
      const nextBookmarks = bookmarks.filter(item => !paths.includes(item));
      if (nextBookmarks.length !== bookmarks.length) {
        setBookmarks(nextBookmarks);
        try {
          setBookmarks(await saveNotesBookmarks(api.app, nextBookmarks));
        } catch {
          // ignore
        }
      }
      exitSelectMode();
      await refreshTree(root);
      api.app.showSuccess(
        paths.length === 1
          ? t(textKey('deleted'))
          : t(textKey('deletedCount')).replace('{count}', String(paths.length)),
      );
    } catch (err) {
      if (
        deletedItems.length === 0 &&
        deletingCurrent &&
        previousVault &&
        current
      ) {
        selectedRef.current = current;
        noteVaultRef.current = previousVault;
        conflictCopyPathRef.current = previousConflict;
      }
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function undoDelete() {
    const undo = deletedNotes[deletedNotes.length - 1];
    if (!undo || busy || undoBusyRef.current) return;
    if (undo.workspace !== workspaceKeyRef.current) return;
    undoBusyRef.current = true;
    setBusy(true);
    setMessage('');
    try {
      if (!undo.vault.restoreFile) {
        throw new Error(t(textKey('unavailable')));
      }
      for (const item of undo.items) {
        if (!item.restored) {
          await undo.vault.restoreFile(item.path, item.data, item.entry);
          item.restored = true;
        }
        await undo.sync.enqueueRestore?.(item.path);
        invalidateNoteSearchCache(searchCacheRef.current, item.path);
      }
      if (undo.workspace !== workspaceKeyRef.current) return;
      const restoredBookmarks = undo.items
        .filter(item => item.bookmarked)
        .map(item => item.path);
      if (restoredBookmarks.length > 0) {
        const data = await loadNotesPluginData(api.app);
        const next = Array.from(
          new Set([...data.bookmarks, ...restoredBookmarks]),
        ).sort();
        const saved = await saveNotesBookmarks(api.app, next);
        if (undo.workspace === workspaceKeyRef.current) setBookmarks(saved);
      }
      await api.app.loadAssets();
      await refreshTree(rootStateRef.current);
      setDeletedNotes(previous => previous.filter(item => item !== undo));
      const reopen = undo.items.find(item => item.wasSelected);
      if (reopen && !selectedRef.current) {
        await openNote(reopen.path);
      } else {
        setExpanded(previous => {
          let next = previous;
          for (const item of undo.items) {
            next = expandNoteParents(next, rootStateRef.current, item.path);
          }
          return next;
        });
      }
      api.app.showSuccess(t(textKey('deleteUndone')));
    } catch (err) {
      setMessage(
        t(textKey('undoDeleteFailed')).replace(
          '{error}',
          err instanceof Error ? err.message : String(err),
        ),
      );
    } finally {
      undoBusyRef.current = false;
      setBusy(false);
    }
  }

  async function openConflictNote(path: string) {
    try {
      await openNote(path);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  }

  async function compareConflict() {
    if (!conflict) return;
    const vault = noteVaultRef.current;
    if (!vault) return;
    try {
      const saved = await flushSave();
      if (!saved) return;
      const originalEntry = await vault.getByPath(conflict.originalPath);
      let original: string | null = null;
      if (originalEntry && !originalEntry.deletedAt) {
        try {
          original = new TextDecoder().decode(
            await vault.adapter.readFile(conflict.originalPath),
          );
        } catch (err) {
          if (await vault.adapter.exists(conflict.originalPath)) throw err;
        }
      }
      const copy = new TextDecoder().decode(
        await vault.adapter.readFile(conflict.copyPath),
      );
      if (noteVaultRef.current !== vault) return;
      setComparison({
        originalPath: conflict.originalPath,
        copyPath: conflict.copyPath,
        original,
        copy,
      });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  }

  async function createNoteInFolder(targetDir: string, title = '') {
    setBusy(true);
    setMessage('');
    try {
      const vault = api.app.getVault();
      const dir = normalizeRoot(targetDir);
      if (dir) {
        await vault.createFolder(dir);
      } else if (root) {
        await vault.createFolder(root);
      }
      const path = noteFilePath(root, title, mdPaths, dir);
      const diskName = fileDisplayName(path);
      const file = new File(['\n'], diskName, {
        type: 'text/markdown',
      });
      await vault.importFile(file, path, { name: diskName });
      await api.app.loadAssets();
      setPreferredFolder(dir);
      setExpanded(prev => {
        const next = new Set(prev);
        next.add(dir);
        if (root) next.add(root);
        return next;
      });
      setFolderSheet(null);
      await refreshTree(root);
      await openNote(path);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmFolderSheet(payload: {
    folder: string;
    title: string;
  }) {
    if (folderSheet === 'copy') {
      await copyNoteToFolder(payload.folder);
      return;
    }
    if (folderSheet === 'move') {
      await moveNoteToFolder(payload.folder);
      return;
    }
    await createNoteInFolder(payload.folder, payload.title);
  }

  function toggleDir(path: string) {
    setPreferredFolder(path);
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  async function uploadNoteImage(file: File): Promise<string> {
    const notePath = selectedRef.current;
    if (!notePath) {
      throw new Error('No note selected');
    }
    const vault = api.app.getVault();
    const entries = await vault.list();
    const existing = entries
      .filter(entry => !entry.deletedAt)
      .map(entry => entry.relativePath);
    const dir = parentDirOfPath(notePath);
    const path = uniqueAssetPath(dir, file.name || 'image.png', existing);
    const diskName = fileDisplayName(path);
    await vault.importFile(file, path, {
      name: diskName,
      mimeType: file.type || guessImageMimeType(diskName),
      syncState: 'local-only',
    });
    await api.app.loadAssets();
    return relativeMarkdownAssetPath(notePath, path);
  }

  async function proxyNoteImageUrl(src: string): Promise<string> {
    const notePath = selectedRef.current;
    if (!notePath) return src;
    const resolved = resolveNoteAssetPath(notePath, src);
    if (!resolved) return src;
    const cached = imageBlobRef.current.get(resolved);
    if (cached) return cached;
    try {
      const bytes = await api.app.getVault().adapter.readFile(resolved);
      const blob = new Blob([bytes.slice()], {
        type: guessImageMimeType(resolved),
      });
      const url = URL.createObjectURL(blob);
      imageBlobRef.current.set(resolved, url);
      return url;
    } catch {
      return src;
    }
  }

  const onSidebarResizePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (narrow || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const startX = event.clientX;
      const startWidth = sidebarWidth;
      const pointerId = event.pointerId;
      setSidebarResizing(true);

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const next = clampSidebarWidth(startWidth + (ev.clientX - startX));
        setSidebarWidth(next);
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        setSidebarResizing(false);
        setSidebarWidth(current => {
          const clamped = clampSidebarWidth(current);
          writeStoredSidebarWidth(workspaceKeyRef.current, clamped);
          return clamped;
        });
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [narrow, sidebarWidth],
  );

  const className = [
    'ext-notes',
    narrow ? 'ext-notes--narrow' : '',
    narrow ? (pane === 'edit' ? 'ext-notes--edit' : 'ext-notes--tree') : '',
    zenMode || (!narrow && !sidebarOpen) ? 'ext-notes--sidebar-hidden' : '',
    zenMode ? 'ext-notes--zen' : '',
    sidebarResizing ? 'ext-notes--resizing' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const sidebarStyle = {
    ['--ext-notes-sidebar-width' as string]: `${sidebarWidth}px`,
  } as CSSProperties;

  const bookmarkRows = bookmarks
    .map(path => ({
      path,
      name: namesByPath[path] || fileDisplayName(path),
      missing: !mdPaths.includes(path),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'));

  const searchHits = useMemo(
    () =>
      collectNoteSearchHits({
        query: searchQuery,
        paths: mdPaths,
        namesByPath,
        contentsByPath:
          selected && draft !== baseline
            ? { ...searchContents, [selected]: draft }
            : searchContents,
      }),
    [
      searchQuery,
      mdPaths,
      namesByPath,
      searchContents,
      selected,
      draft,
      baseline,
    ],
  );
  const searching = Boolean(normalizeSearchQuery(searchQuery));
  const searchLoading =
    searching &&
    (!searchStatus ||
      searchStatus.query !== normalizeSearchQuery(searchQuery) ||
      !searchStatus.done);
  const searchFailed =
    searching && !searchLoading && Boolean(searchStatus?.failed);
  const searchStatusText = searchLoading
    ? searchStatus &&
      searchStatus.query === normalizeSearchQuery(searchQuery) &&
      searchStatus.total > 0
      ? t(textKey('searchProgress'))
          .replace('{loaded}', String(searchStatus.loaded))
          .replace('{total}', String(searchStatus.total))
      : t(textKey('searching'))
    : searchFailed
      ? t(textKey('searchFailed'))
      : '';

  return (
    <section className={className}>
      <aside className="ext-notes-sidebar" style={sidebarStyle}>
        {!narrow ? (
          <button
            type="button"
            className="ext-notes-sidebar-resize"
            aria-label={t(textKey('resizeExplorer'))}
            title={t(textKey('resizeExplorer'))}
            onPointerDown={onSidebarResizePointerDown}
          />
        ) : null}
        <div className="ext-notes-folder">
          <div className="ext-notes-folder-row">
            <span
              className="ext-notes-root-current"
              title={t(textKey('folderSettingsHint'))}
            >
              {formatRootInput(root)}
            </span>
            <button
              type="button"
              className="ext-notes-action"
              disabled={busy}
              onClick={openCreateSheet}
            >
              {t(textKey('new'))}
            </button>
            <button
              type="button"
              className="ext-notes-action"
              disabled={busy}
              onClick={requestMerge}
            >
              {t(textKey('merge'))}
            </button>
            <button
              type="button"
              className="ext-notes-action"
              disabled={busy || mdPaths.length === 0}
              onClick={() => {
                if (selectMode) exitSelectMode();
                else setSelectMode(true);
              }}
            >
              {selectMode
                ? t(textKey('selectDone'))
                : t(textKey('selectNotes'))}
            </button>
          </div>
          {selectMode ? (
            <div className="ext-notes-select-bar">
              <span className="ext-notes-select-count">
                {t(textKey('selectedCount')).replace(
                  '{count}',
                  String(checkedPaths.size),
                )}
              </span>
              <button
                type="button"
                className="ext-notes-action"
                disabled={busy || mdPaths.length === 0}
                onClick={() => setCheckedPaths(new Set(mdPaths))}
              >
                {t(textKey('selectAllNotes'))}
              </button>
              <button
                type="button"
                className="ext-notes-action ext-notes-action--danger"
                disabled={busy || checkedPaths.size === 0}
                onClick={() => setDeletePaths([...checkedPaths])}
              >
                {t(textKey('deleteSelected'))}
              </button>
            </div>
          ) : null}
          <p className="ext-notes-root-hint">
            {t(textKey('folderSettingsHint'))}
          </p>
        </div>
        <div className="ext-notes-search">
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            aria-label={t(textKey('search'))}
            placeholder={t(textKey('searchPlaceholder'))}
            onFocus={() => {
              if (normalizeSearchQuery(searchQuery)) {
                setSearchRefresh(value => value + 1);
              }
            }}
            onChange={event => {
              const value = event.target.value;
              setSearchQuery(value);
              if (
                normalizeSearchQuery(value) !==
                normalizeSearchQuery(searchQuery)
              ) {
                setSearchStatus(null);
              }
              if (!normalizeSearchQuery(value)) setSearchHighlight('');
            }}
          />
        </div>
        {bookmarkRows.length > 0 ? (
          <div className="ext-notes-bookmarks">
            <p className="ext-notes-bookmarks-title">
              {t(textKey('bookmarks'))}
            </p>
            <ul className="ext-notes-bookmarks-list">
              {bookmarkRows.map(row => (
                <li key={row.path}>
                  <button
                    type="button"
                    className={[
                      'ext-notes-bookmarks-item',
                      row.path === selected
                        ? 'ext-notes-bookmarks-item--active'
                        : '',
                      row.missing ? 'ext-notes-bookmarks-item--missing' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    disabled={row.missing || busy}
                    title={
                      row.missing ? t(textKey('bookmarkMissing')) : row.path
                    }
                    onClick={() => void openNote(row.path)}
                  >
                    <StarIcon filled />
                    <span className="ext-notes-tree-label" title={row.name}>
                      {row.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ext-notes-tree-action ext-notes-tree-action--star"
                    aria-label={t(textKey('unbookmark'))}
                    title={t(textKey('unbookmark'))}
                    disabled={busy}
                    onClick={() => void toggleBookmark(row.path)}
                  >
                    <StarIcon filled />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="ext-notes-tree-pane">
          {searching ? (
            <>
              {searchStatusText ? (
                <p
                  className="ext-notes-muted ext-notes-search-status"
                  role="status"
                >
                  {searchStatusText}
                </p>
              ) : null}
              {searchHits.length === 0 ? (
                !searchLoading && !searchFailed ? (
                  <p className="ext-notes-muted">{t(textKey('searchEmpty'))}</p>
                ) : null
              ) : (
                <ul
                  className="ext-notes-search-results"
                  aria-busy={searchLoading}
                >
                  {searchHits.map(hit => (
                    <li key={hit.path}>
                      <button
                        type="button"
                        className={[
                          'ext-notes-search-item',
                          hit.path === selected
                            ? 'ext-notes-search-item--active'
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onClick={() => {
                          if (selectMode) {
                            toggleChecked(hit.path);
                            return;
                          }
                          void openNote(
                            hit.path,
                            hit.matchedContent
                              ? normalizeSearchQuery(searchQuery)
                              : '',
                          );
                        }}
                      >
                        {selectMode ? (
                          <input
                            className="ext-notes-tree-check"
                            type="checkbox"
                            checked={checkedPaths.has(hit.path)}
                            readOnly
                            tabIndex={-1}
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="ext-notes-tree-label" title={hit.name}>
                          <HighlightedSearchText
                            text={hit.name}
                            query={searchQuery}
                          />
                        </span>
                        <span
                          className="ext-notes-search-snippet"
                          title={hit.snippet}
                        >
                          <HighlightedSearchText
                            text={hit.snippet}
                            query={searchQuery}
                          />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : !tree || (tree.children || []).length === 0 ? (
            <p className="ext-notes-muted">{t(textKey('empty'))}</p>
          ) : (
            <ul className="ext-notes-tree">
              {(tree.children || []).map(child => (
                <TreeNode
                  key={child.path}
                  node={child}
                  depth={0}
                  selected={selected}
                  expanded={expanded}
                  bookmarked={bookmarkSet}
                  selectMode={selectMode}
                  checkedPaths={checkedPaths}
                  onToggle={toggleDir}
                  onOpen={path => void openNote(path)}
                  onToggleSelect={toggleChecked}
                  onToggleBookmark={path => void toggleBookmark(path)}
                  onCopy={requestCopy}
                  onMove={requestMove}
                  onDelete={requestDelete}
                  onMore={narrow ? setActionsPath : undefined}
                  t={t}
                />
              ))}
            </ul>
          )}
        </div>
      </aside>
      <div className="ext-notes-editor">
        <div className="ext-notes-editor-head">
          {zenMode ? (
            <button
              type="button"
              className="ext-notes-action ext-notes-action--icon"
              aria-label={t(textKey('exitZen'))}
              title={`${t(textKey('exitZen'))} (Esc)`}
              onClick={exitZen}
            >
              <BackIcon />
            </button>
          ) : narrow ? (
            <button
              type="button"
              className="ext-notes-action ext-notes-action--icon"
              aria-label={t(textKey('back'))}
              title={t(textKey('back'))}
              onClick={() => {
                setPane('tree');
                if (normalizeSearchQuery(searchQuery)) {
                  setSearchRefresh(value => value + 1);
                }
              }}
            >
              <BackIcon />
            </button>
          ) : (
            <button
              type="button"
              className="ext-notes-action ext-notes-action--icon"
              aria-pressed={sidebarOpen}
              aria-label={
                sidebarOpen
                  ? t(textKey('hideExplorer'))
                  : t(textKey('showExplorer'))
              }
              title={`${
                sidebarOpen
                  ? t(textKey('hideExplorer'))
                  : t(textKey('showExplorer'))
              } (⌘/Ctrl+\\)`}
              onClick={toggleSidebar}
            >
              <SidebarIcon />
            </button>
          )}
          {selected ? (
            zenMode ? (
              <span className="ext-notes-zen-title">{title}</span>
            ) : (
              <input
                value={title}
                aria-label={t(textKey('titlePlaceholder'))}
                onChange={event => {
                  setTitle(event.target.value);
                  titleRef.current = event.target.value;
                }}
                onBlur={() => void flushSave()}
              />
            )
          ) : (
            <span className="ext-notes-muted">{t(textKey('empty'))}</span>
          )}
          {zenMode ? (
            <span className="ext-notes-badge-zen">
              {t(textKey('zenBadge'))}
            </span>
          ) : (
            <>
              {selected ? (
                <button
                  type="button"
                  className={[
                    'ext-notes-action',
                    'ext-notes-action--icon',
                    bookmarkSet.has(selected) ? 'ext-notes-action--star' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-pressed={bookmarkSet.has(selected)}
                  aria-label={
                    bookmarkSet.has(selected)
                      ? t(textKey('unbookmark'))
                      : t(textKey('bookmark'))
                  }
                  title={
                    bookmarkSet.has(selected)
                      ? t(textKey('unbookmark'))
                      : t(textKey('bookmark'))
                  }
                  disabled={busy || !bookmarksReady}
                  onClick={() => void toggleBookmark(selected)}
                >
                  <StarIcon filled={bookmarkSet.has(selected)} />
                </button>
              ) : null}
              <button
                type="button"
                className="ext-notes-action ext-notes-action--icon"
                aria-label={t(textKey('enterZen'))}
                title={t(textKey('enterZen'))}
                disabled={busy || !selected}
                onClick={() => void enterZen()}
              >
                <ZenIcon />
              </button>
              <button
                type="button"
                className={[
                  'ext-notes-action',
                  'ext-notes-action--icon',
                  dirty ? 'ext-notes-action--dirty' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={
                  dirty
                    ? `${t(textKey('save'))} · ${t(textKey('dirty'))}`
                    : t(textKey('save'))
                }
                title={dirty ? t(textKey('dirty')) : t(textKey('save'))}
                disabled={busy || !selected || !dirty}
                onClick={() => void flushSave({ toast: true })}
              >
                <SaveIcon />
              </button>
              {narrow ? (
                <button
                  type="button"
                  className="ext-notes-action ext-notes-action--icon"
                  aria-label={t(textKey('toolbarMore'))}
                  title={t(textKey('toolbarMore'))}
                  aria-haspopup="dialog"
                  disabled={busy || !selected}
                  onClick={() => {
                    if (selected) setActionsPath(selected);
                  }}
                >
                  <MoreIcon />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="ext-notes-action ext-notes-action--icon"
                    aria-label={t(textKey('copy'))}
                    title={t(textKey('copy'))}
                    disabled={busy || !selected}
                    onClick={() => {
                      if (selected) requestCopy(selected);
                    }}
                  >
                    <CopyIcon />
                  </button>
                  <button
                    type="button"
                    className="ext-notes-action ext-notes-action--icon"
                    aria-label={t(textKey('move'))}
                    title={t(textKey('move'))}
                    disabled={busy || !selected}
                    onClick={() => {
                      if (selected) requestMove(selected);
                    }}
                  >
                    <MoveIcon />
                  </button>
                  <button
                    type="button"
                    className="ext-notes-action ext-notes-action--icon ext-notes-action--danger"
                    aria-label={t(textKey('delete'))}
                    title={t(textKey('delete'))}
                    disabled={busy || !selected}
                    onClick={() => {
                      if (selected) requestDelete(selected);
                    }}
                  >
                    <TrashIcon />
                  </button>
                </>
              )}
            </>
          )}
        </div>
        {selected && !zenMode ? (
          <div
            className={[
              'ext-notes-save-status',
              saveState.status === 'failed'
                ? 'ext-notes-save-status--failed'
                : '',
            ]
              .filter(Boolean)
              .join(' ')}
            role="status"
          >
            <span>
              {saveState.status === 'saving'
                ? t(textKey('saving'))
                : saveState.status === 'failed'
                  ? t(textKey('saveFailed'))
                  : dirty
                    ? t(textKey('dirty'))
                    : conflict
                      ? t(textKey('savedToConflictCopy'))
                      : t(textKey('saved'))}
            </span>
            {saveState.status === 'failed' ? (
              <button
                type="button"
                className="ext-notes-action"
                disabled={busy}
                onClick={() => {
                  cancelAutosave();
                  void flushSave();
                }}
              >
                {t(textKey('retrySave'))}
              </button>
            ) : null}
          </div>
        ) : null}
        {conflict && selected ? (
          <div className="ext-notes-conflict" role="status">
            <p>
              {t(textKey('conflictSaved')).replace('{path}', conflict.copyPath)}
            </p>
            <div className="ext-notes-conflict-actions">
              <button
                type="button"
                className="ext-notes-action ext-notes-action--primary"
                disabled={busy}
                onClick={() => void openConflictNote(conflict.copyPath)}
              >
                {t(textKey('openConflictCopy'))}
              </button>
              <button
                type="button"
                className="ext-notes-action"
                disabled={busy}
                onClick={() => void openConflictNote(conflict.originalPath)}
              >
                {t(textKey('openConflictOriginal'))}
              </button>
              <button
                type="button"
                className="ext-notes-action"
                disabled={busy}
                onClick={() => void compareConflict()}
              >
                {t(textKey('compareConflict'))}
              </button>
            </div>
          </div>
        ) : null}
        {message ? <p className="ext-notes-muted">{message}</p> : null}
        {selected ? (
          <div className="ext-notes-editor-body">
            <NotesCrepeEditor
              key={`${selected}:${editorKey}:${zenMode ? 'zen' : 'edit'}`}
              defaultMarkdown={draft}
              searchHighlight={searchHighlight}
              placeholder={t(textKey('placeholder'))}
              undoLabel={t(textKey('undo'))}
              redoLabel={t(textKey('redo'))}
              moreLabel={t(textKey('toolbarMore'))}
              surface={zenMode ? 'preview' : 'editor'}
              readonly={zenMode}
              onUploadImage={file => uploadNoteImage(file)}
              proxyImageUrl={src => proxyNoteImageUrl(src)}
              onMarkdownChange={
                zenMode
                  ? undefined
                  : markdown => {
                      setDraft(markdown);
                      draftRef.current = markdown;
                      scheduleAutosave();
                    }
              }
            />
          </div>
        ) : null}
      </div>
      <CreateNoteSheet
        open={folderSheet !== null}
        narrow={narrow}
        folders={createFolders}
        initialFolder={folderSheetInitial}
        busy={busy}
        t={t}
        title={
          folderSheet === 'copy'
            ? t(textKey('copyTitle'))
            : folderSheet === 'move'
              ? t(textKey('moveTitle'))
              : t(textKey('createTitle'))
        }
        hint={
          folderSheet === 'copy'
            ? t(textKey('copyHint'))
            : folderSheet === 'move'
              ? t(textKey('moveHint'))
              : t(textKey('createHint'))
        }
        confirmLabel={
          folderSheet === 'copy'
            ? t(textKey('copyConfirm'))
            : folderSheet === 'move'
              ? t(textKey('moveConfirm'))
              : t(textKey('createConfirm'))
        }
        showTitle={folderSheet === 'create'}
        onClose={() => {
          if (!busy) {
            setFolderSheet(null);
            setCopySourcePath(null);
            setMoveSourcePath(null);
          }
        }}
        onConfirm={payload => confirmFolderSheet(payload)}
      />
      <MergeNotesSheet
        open={mergeOpen}
        narrow={narrow}
        folders={createFolders}
        notePaths={mdPaths}
        initialSource={mergeSourceInitial}
        busy={busy}
        t={t}
        onClose={() => {
          if (!busy) setMergeOpen(false);
        }}
        onConfirm={payload => void runMerge(payload)}
      />
      {deletedNotes.length > 0 ? (
        <div className="ext-notes-undo" role="status">
          <span className="ext-notes-undo-text">
            {narrow && pane === 'tree' && message
              ? message
              : deletedNotes[deletedNotes.length - 1]!.items.length === 1
                ? t(textKey('deletedNote')).replace(
                    '{name}',
                    deletedNotes[deletedNotes.length - 1]!.items[0]!.name,
                  )
                : t(textKey('deletedCount')).replace(
                    '{count}',
                    String(deletedNotes[deletedNotes.length - 1]!.items.length),
                  )}
          </span>
          <button
            type="button"
            className="ext-notes-action"
            disabled={busy}
            onClick={() => void undoDelete()}
          >
            {t(textKey('undoDelete'))}
          </button>
          <button
            type="button"
            className="ext-notes-action"
            disabled={busy}
            aria-label={t(textKey('close'))}
            onClick={() => setDeletedNotes(previous => previous.slice(0, -1))}
          >
            ×
          </button>
        </div>
      ) : null}
      {comparison ? (
        <NoteConflictSheet
          comparison={comparison}
          narrow={narrow}
          t={t}
          onClose={() => setComparison(null)}
          onOpenOriginal={() => void openConflictNote(comparison.originalPath)}
          onOpenCopy={() => void openConflictNote(comparison.copyPath)}
        />
      ) : null}
      {actionsPath ? (
        <NoteActionsSheet
          title={namesByPath[actionsPath] || fileDisplayName(actionsPath)}
          narrow={narrow}
          bookmarked={bookmarkSet.has(actionsPath)}
          busy={busy}
          bookmarksReady={bookmarksReady}
          t={t}
          onClose={() => setActionsPath(null)}
          onToggleBookmark={() => void toggleBookmark(actionsPath)}
          onCopy={() => requestCopy(actionsPath)}
          onMove={() => requestMove(actionsPath)}
          onDelete={() => requestDelete(actionsPath)}
        />
      ) : null}
      <ConfirmSheet
        open={Boolean(deletePaths?.length)}
        narrow={narrow}
        title={
          (deletePaths?.length ?? 0) > 1
            ? t(textKey('deleteSelectedTitle'))
            : t(textKey('deleteTitle'))
        }
        message={
          (deletePaths?.length ?? 0) > 1
            ? t(textKey('deleteSelectedConfirm')).replace(
                '{count}',
                String(deletePaths?.length ?? 0),
              )
            : t(textKey('deleteConfirm')).replace(
                '{name}',
                deletePaths?.[0]
                  ? namesByPath[deletePaths[0]] ||
                      fileDisplayName(deletePaths[0])
                  : '',
              )
        }
        confirmLabel={t(textKey('delete'))}
        busy={busy}
        danger
        t={t}
        onClose={() => {
          if (!busy) setDeletePaths(null);
        }}
        onConfirm={confirmDelete}
      />
      <ConfirmSheet
        open={Boolean(mergeOverwrite)}
        narrow={narrow}
        title={t(textKey('mergeOverwriteTitle'))}
        message={t(textKey('mergeOverwrite')).replace(
          '{name}',
          mergeOverwrite
            ? mergeOutputPath(mergeOverwrite.targetFolder, mergeOverwrite.title)
            : '',
        )}
        confirmLabel={t(textKey('mergeConfirm'))}
        busy={busy}
        danger
        t={t}
        onClose={() => {
          if (!busy) setMergeOverwrite(null);
        }}
        onConfirm={() => {
          if (mergeOverwrite) void runMerge(mergeOverwrite, true);
        }}
      />
    </section>
  );
}

export { removeStyle, ensureStyle };
