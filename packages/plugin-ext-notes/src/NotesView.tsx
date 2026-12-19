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
import { NotesCrepeEditor } from './NotesCrepeEditor';
import {
  loadNotesBookmarks,
  saveNotesBookmarks,
  toggleBookmarkPath,
} from './bookmarks';
import {
  AUTOSAVE_MS,
  STYLE_ID,
  WORKSPACE_ROOT_LABEL,
  assetDisplayName,
  buildFileTree,
  clampSidebarWidth,
  copyNotePath,
  defaultCreateFolder,
  fileDisplayName,
  foldersUnderNotesRoot,
  formatRootInput,
  isNotePath,
  normalizeRoot,
  noteFilePath,
  parentDirOfPath,
  readStoredRoot,
  readStoredSidebarOpen,
  readStoredSidebarWidth,
  sanitizeAssetDisplayName,
  textKey,
  writeStoredRoot,
  writeStoredSidebarOpen,
  writeStoredSidebarWidth,
  type FileTreeNode,
} from './helpers';
import type { PluginApi } from '@pixuli/core/plugin-runtime';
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

function TreeNode({
  node,
  depth,
  selected,
  expanded,
  bookmarked,
  onToggle,
  onOpen,
  onToggleBookmark,
  onCopy,
  onDelete,
  t,
}: {
  node: FileTreeNode;
  depth: number;
  selected: string | null;
  expanded: Set<string>;
  bookmarked: Set<string>;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
  onToggleBookmark: (path: string) => void;
  onCopy: (path: string) => void;
  onDelete: (path: string) => void;
  t: (key: string) => string;
}): ReactElement {
  const pad = { paddingLeft: `${0.55 + depth * 0.75}rem` };
  if (node.type === 'file') {
    const active = node.path === selected;
    const starred = bookmarked.has(node.path);
    return (
      <li>
        <div
          className={[
            'ext-notes-tree-row',
            'ext-notes-tree-row--file',
            active ? 'ext-notes-tree-row--active' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={pad}
        >
          <button
            type="button"
            className="ext-notes-tree-main"
            aria-current={active ? 'true' : undefined}
            onClick={() => onOpen(node.path)}
          >
            <span className="ext-notes-tree-toggle" aria-hidden="true" />
            <FileIcon />
            <span className="ext-notes-tree-label" title={node.name}>
              {node.name}
            </span>
          </button>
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
            title={starred ? t(textKey('unbookmark')) : t(textKey('bookmark'))}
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
              onToggle={onToggle}
              onOpen={onOpen}
              onToggleBookmark={onToggleBookmark}
              onCopy={onCopy}
              onDelete={onDelete}
              t={t}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function NotesView({ t, api }: NotesViewProps): ReactElement {
  const [root, setRoot] = useState(() => readStoredRoot());
  const [rootDraft, setRootDraft] = useState(() =>
    formatRootInput(readStoredRoot()),
  );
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
  const [sidebarOpen, setSidebarOpen] = useState(() => readStoredSidebarOpen());
  const [sidebarWidth, setSidebarWidth] = useState(() =>
    readStoredSidebarWidth(),
  );
  const [sidebarResizing, setSidebarResizing] = useState(false);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [zenMode, setZenMode] = useState(false);
  const [bookmarksReady, setBookmarksReady] = useState(false);
  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);
  const [narrow, setNarrow] = useState(
    () => api.app.getPlatform() === 'mobile',
  );
  const [expanded, setExpanded] = useState(() => new Set([readStoredRoot()]));
  const [preferredFolder, setPreferredFolder] = useState<string | null>(null);
  const [folderSheet, setFolderSheet] = useState<'create' | 'copy' | null>(
    null,
  );
  const [folderSheetInitial, setFolderSheetInitial] = useState('');
  const [copySourcePath, setCopySourcePath] = useState<string | null>(null);
  const [deletePath, setDeletePath] = useState<string | null>(null);
  const autosaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedRef = useRef<string | null>(null);
  const draftRef = useRef('');
  const baselineRef = useRef('');
  const titleRef = useRef('');
  const nameBaselineRef = useRef('');
  const namesByPathRef = useRef<Record<string, string>>({});
  selectedRef.current = selected;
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

  async function openNote(path: string) {
    setMessage('');
    const vault = api.app.getVault();
    const [bytes, entry] = await Promise.all([
      vault.adapter.readFile(path),
      vault.getByPath(path),
    ]);
    const text = new TextDecoder().decode(bytes);
    const display = assetDisplayName(path, entry?.name);
    setSelected(path);
    setTitle(display);
    setNameBaseline(display);
    nameBaselineRef.current = display;
    setDraft(text);
    setBaseline(text);
    setEditorKey(key => key + 1);
    if (narrow) setPane('edit');
  }

  async function bootstrap(nextRoot = root) {
    const path = await refreshTree(nextRoot);
    if (path) await openNote(path);
    else {
      setSelected(null);
      setDraft('');
      setBaseline('');
      setTitle('');
      setNameBaseline('');
      nameBaselineRef.current = '';
      if (narrow) setPane('tree');
    }
  }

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
    bootstrap().catch(() => {
      if (!cancelled) setMessage(t(textKey('unavailable')));
    });
    return () => {
      cancelled = true;
      mq?.removeEventListener?.('change', syncNarrow);
      if (autosaveRef.current) clearTimeout(autosaveRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    let rootPath = api.app.getWorkspaceSnapshot?.()?.workspaceRootPath ?? null;
    const refreshBookmarks = () => {
      void loadNotesBookmarks(api.app).then(list => {
        if (cancelled) return;
        setBookmarks(list);
        setBookmarksReady(true);
      });
    };
    refreshBookmarks();
    const unsub = api.app.subscribeWorkspace?.(() => {
      const next = api.app.getWorkspaceSnapshot()?.workspaceRootPath ?? null;
      if (next === rootPath) return;
      rootPath = next;
      // 换库：补回可能被 unload 掉的 CSS，并重置编辑器 / 树，避免错位与脏状态
      ensureStyle();
      if (autosaveRef.current) {
        clearTimeout(autosaveRef.current);
        autosaveRef.current = null;
      }
      setZenMode(false);
      setBusy(false);
      setMessage('');
      setSelected(null);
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
      setDeletePath(null);
      setPane('tree');
      setEditorKey(key => key + 1);
      const nextRoot = readStoredRoot();
      setRoot(nextRoot);
      setRootDraft(formatRootInput(nextRoot));
      setExpanded(new Set([nextRoot]));
      refreshBookmarks();
      if (!next) return;
      void bootstrap(nextRoot).catch(() => {
        if (!cancelled) setMessage(t(textKey('unavailable')));
      });
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  async function flushSave(options: { toast?: boolean } = {}) {
    const path = selectedRef.current;
    if (!path) return;
    const body = draftRef.current;
    const nextName =
      sanitizeAssetDisplayName(titleRef.current) ||
      namesByPathRef.current[path] ||
      fileDisplayName(path);
    const contentDirty = body !== baselineRef.current;
    const nameDirty = nextName !== nameBaselineRef.current;
    if (!contentDirty && !nameDirty) return;
    setBusy(true);
    setMessage('');
    try {
      const vault = api.app.getVault();
      let livePath = path;
      if (contentDirty) {
        await vault.writeContent(livePath, new TextEncoder().encode(body));
      }
      if (nameDirty) {
        const currentBase = fileDisplayName(livePath);
        const extMatch = /\.[^./]+$/.exec(currentBase);
        const ext = extMatch?.[0] ?? '';
        const nextFile =
          ext && !nextName.toLowerCase().endsWith(ext.toLowerCase())
            ? `${nextName}${ext}`
            : nextName;
        if (nextFile !== currentBase) {
          const renamed = await vault.renameFile(livePath, nextFile);
          livePath = renamed.relativePath;
          selectedRef.current = livePath;
          setSelected(livePath);
        }
      }
      await api.app.loadAssets();
      setBaseline(body);
      baselineRef.current = body;
      const finalName = fileDisplayName(livePath);
      setTitle(finalName);
      setNameBaseline(finalName);
      nameBaselineRef.current = finalName;
      await refreshTree(root);
      if (options.toast) api.app.showSuccess(t(textKey('saved')));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function toggleSidebar() {
    if (zenMode) return;
    setSidebarOpen(prev => {
      const next = !prev;
      writeStoredSidebarOpen(next);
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

  async function applyRoot() {
    const next = normalizeRoot(rootDraft);
    setBusy(true);
    setMessage('');
    try {
      if (next) {
        await api.app.getVault().createFolder(next);
      }
      writeStoredRoot(next);
      setRoot(next);
      setRootDraft(formatRootInput(next));
      setSelected(null);
      selectedRef.current = null;
      setPreferredFolder(null);
      setFolderSheet(null);
      setCopySourcePath(null);
      setDeletePath(null);
      await bootstrap(next);
      if (narrow) setPane('tree');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const createFolders = useMemo(
    () => foldersUnderNotesRoot(root, folders),
    [root, folders],
  );

  function openCreateSheet() {
    setCopySourcePath(null);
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

  function requestCopy(path: string) {
    if (!path || busy) return;
    setCopySourcePath(path);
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

  function requestDelete(path: string) {
    if (!path || busy) return;
    setDeletePath(path);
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
      const file = new File([bytes.slice()], diskName, {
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

  async function confirmDelete() {
    const path = deletePath;
    if (!path) return;
    if (autosaveRef.current) {
      clearTimeout(autosaveRef.current);
      autosaveRef.current = null;
    }
    setBusy(true);
    setMessage('');
    try {
      const vault = api.app.getVault();
      const sync = api.app.getSyncEngine();
      await vault.softDelete(path);
      await sync.enqueuePush({
        type: 'delete',
        relativePath: path,
      });
      await api.app.loadAssets();
      setDeletePath(null);
      if (selectedRef.current === path) {
        selectedRef.current = null;
        setSelected(null);
        setDraft('');
        setBaseline('');
        setTitle('');
        setNameBaseline('');
        nameBaselineRef.current = '';
        if (narrow) setPane('tree');
      }
      await refreshTree(root);
      api.app.showSuccess(t(textKey('deleted')));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function createNoteInFolder(targetDir: string) {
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
      const path = noteFilePath(root, '', mdPaths, dir);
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

  async function confirmFolderSheet(targetDir: string) {
    if (folderSheet === 'copy') {
      await copyNoteToFolder(targetDir);
      return;
    }
    await createNoteInFolder(targetDir);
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
          writeStoredSidebarWidth(clamped);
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

  const folderOptions = [
    ...new Set([
      WORKSPACE_ROOT_LABEL,
      rootDraft,
      ...folders.map(formatRootInput),
    ]),
  ];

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
          <label htmlFor="ext-notes-folder">{t(textKey('folder'))}</label>
          <div className="ext-notes-folder-row">
            <input
              id="ext-notes-folder"
              list="ext-notes-folder-options"
              value={rootDraft}
              aria-label={t(textKey('folderHint'))}
              placeholder={WORKSPACE_ROOT_LABEL}
              onChange={event => setRootDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void applyRoot();
                }
              }}
            />
            <datalist id="ext-notes-folder-options">
              {folderOptions.map(folder => (
                <option key={folder} value={folder} />
              ))}
            </datalist>
            <button
              type="button"
              className="ext-notes-action"
              disabled={busy || normalizeRoot(rootDraft) === root}
              onClick={() => void applyRoot()}
            >
              {t(textKey('folderApply'))}
            </button>
            <button
              type="button"
              className="ext-notes-action"
              disabled={busy}
              onClick={openCreateSheet}
            >
              {t(textKey('new'))}
            </button>
          </div>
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
          {!tree || (tree.children || []).length === 0 ? (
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
                  onToggle={toggleDir}
                  onOpen={path => void openNote(path)}
                  onToggleBookmark={path => void toggleBookmark(path)}
                  onCopy={requestCopy}
                  onDelete={requestDelete}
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
              onClick={() => setPane('tree')}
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
        </div>
        {message ? <p className="ext-notes-muted">{message}</p> : null}
        {selected ? (
          <div className="ext-notes-editor-body">
            <NotesCrepeEditor
              key={`${selected}:${editorKey}:${zenMode ? 'zen' : 'edit'}`}
              defaultMarkdown={draft}
              placeholder={t(textKey('placeholder'))}
              undoLabel={t(textKey('undo'))}
              redoLabel={t(textKey('redo'))}
              surface={zenMode ? 'preview' : 'editor'}
              readonly={zenMode}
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
            : t(textKey('createTitle'))
        }
        hint={
          folderSheet === 'copy'
            ? t(textKey('copyHint'))
            : t(textKey('createHint'))
        }
        confirmLabel={
          folderSheet === 'copy'
            ? t(textKey('copyConfirm'))
            : t(textKey('createConfirm'))
        }
        onClose={() => {
          if (!busy) {
            setFolderSheet(null);
            setCopySourcePath(null);
          }
        }}
        onConfirm={folder => confirmFolderSheet(folder)}
      />
      <ConfirmSheet
        open={Boolean(deletePath)}
        narrow={narrow}
        title={t(textKey('deleteTitle'))}
        message={t(textKey('deleteConfirm')).replace(
          '{name}',
          deletePath
            ? namesByPath[deletePath] || fileDisplayName(deletePath)
            : '',
        )}
        confirmLabel={t(textKey('delete'))}
        busy={busy}
        danger
        t={t}
        onClose={() => {
          if (!busy) setDeletePath(null);
        }}
        onConfirm={confirmDelete}
      />
    </section>
  );
}

export { removeStyle, ensureStyle };
