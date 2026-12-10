import {
  FolderNameDialog,
  sanitizeFolderName,
} from '@/features/workspace/FolderNameDialog';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useUIStore } from '@/stores/uiStore';
import { ChevronLeft, CornerLeftUp, Folder, Loader2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  isFolderPendingUpdate,
  normalizeFolderSyncKey,
} from '@/features/workspace/folderSyncUi';
import {
  isLibraryGoUpPath,
  libraryBreadcrumbSegments,
  parentLibraryFolderPath,
  resolveLibraryFolderNavPath,
  type LibraryChildFolder,
} from './libraryNavigation';

interface LibraryFolderNavProps {
  currentPath: string;
  folders: LibraryChildFolder[];
  showFolders: boolean;
  solo: boolean;
  isMobile: boolean;
  canMutate: boolean;
  t: (key: string) => string;
  onOpenFolder: (path: string) => void;
  onHighlightFolder: (path: string | null) => void;
  highlightedPath: string | null;
}

export const LibraryFolderNav: React.FC<LibraryFolderNavProps> = ({
  currentPath,
  folders,
  showFolders,
  solo,
  isMobile,
  canMutate,
  t,
  onOpenFolder,
  onHighlightFolder,
  highlightedPath,
}) => {
  const indexPaths = useWorkspaceStore(state => state.indexPaths);
  const dirtyFolders = useWorkspaceStore(state => state.dirtyFolders);
  const folderPull = useWorkspaceStore(state => state.folderPull);
  const createLocalFolder = useWorkspaceStore(state => state.createLocalFolder);
  const renameLocalFolder = useWorkspaceStore(state => state.renameLocalFolder);
  const deleteLocalFolder = useWorkspaceStore(state => state.deleteLocalFolder);
  const currentPulling =
    folderPull?.status === 'pulling' &&
    folderPull.folderKey === normalizeFolderSyncKey(currentPath);
  const setSelectedFolderPath = useUIStore(
    state => state.setSelectedFolderPath,
  );
  const selectedFolderPath = useUIStore(state => state.selectedFolderPath);
  const [pathOpen, setPathOpen] = useState(false);
  const [folderMenu, setFolderMenu] = useState<{
    path: string;
    sheet: boolean;
    x: number;
    y: number;
  } | null>(null);
  const [nameDialog, setNameDialog] = useState<{
    mode: 'create' | 'rename';
    path: string;
    initialValue: string;
  } | null>(null);
  const longPressRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const rootLabel = t('image.library.rootFolder');
  const segments = libraryBreadcrumbSegments(currentPath, rootLabel);
  const current = segments[segments.length - 1] ?? segments[0];
  const parentPath = parentLibraryFolderPath(currentPath);

  const closeSheets = () => {
    setPathOpen(false);
    setFolderMenu(null);
  };

  useEffect(() => {
    const onClose = () => closeSheets();
    window.addEventListener('pixuli:closeLibrarySheets', onClose);
    return () =>
      window.removeEventListener('pixuli:closeLibrarySheets', onClose);
  }, []);

  useEffect(() => {
    if (!pathOpen && !folderMenu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSheets();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pathOpen, folderMenu]);

  const clearLongPress = () => {
    if (longPressRef.current != null) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  const openFolderActions = (path: string, sheet: boolean, x = 0, y = 0) => {
    if (!canMutate || !path) return;
    setFolderMenu({ path, sheet, x, y });
  };

  const openCreateDialog = (parent: string) => {
    setFolderMenu(null);
    setNameDialog({
      mode: 'create',
      path: parent,
      initialValue: '',
    });
  };

  const openRenameDialog = (path: string) => {
    setFolderMenu(null);
    setNameDialog({
      mode: 'rename',
      path,
      initialValue: path.split('/').pop() || path,
    });
  };

  const submitNameDialog = async (rawName: string) => {
    if (!nameDialog) return;
    const safe = sanitizeFolderName(rawName);
    if (!safe) return;

    if (nameDialog.mode === 'create') {
      const parent = nameDialog.path;
      const target = parent ? `${parent}/${safe}` : safe;
      await createLocalFolder(target);
      setSelectedFolderPath(target);
      setNameDialog(null);
      return;
    }

    const path = nameDialog.path;
    const currentName = path.split('/').pop() || path;
    if (safe === currentName) {
      setNameDialog(null);
      return;
    }
    const parent = path.includes('/')
      ? path.slice(0, path.lastIndexOf('/'))
      : '';
    const next = parent ? `${parent}/${safe}` : safe;
    await renameLocalFolder(path, next);
    if (
      selectedFolderPath === path ||
      selectedFolderPath.startsWith(`${path}/`)
    ) {
      setSelectedFolderPath(
        selectedFolderPath === path
          ? next
          : `${next}/${selectedFolderPath.slice(path.length + 1)}`,
      );
    }
    setNameDialog(null);
  };

  const handleDelete = async (path: string) => {
    setFolderMenu(null);
    const count = indexPaths.filter(
      local => local === path || local.startsWith(`${path}/`),
    ).length;
    const message = t('image.library.confirmDeleteFolder')
      .replace('{name}', path.split('/').pop() || path)
      .replace('{count}', String(count));
    if (!confirm(message)) return;
    await deleteLocalFolder(path);
    if (
      selectedFolderPath === path ||
      selectedFolderPath.startsWith(`${path}/`)
    ) {
      setSelectedFolderPath(parentLibraryFolderPath(path));
    }
  };

  return (
    <>
      <nav
        className="library-breadcrumb"
        aria-label={t('image.library.pathSheetTitle')}
      >
        {isMobile ? (
          <>
            <button
              type="button"
              className="library-back-btn"
              aria-label={t('image.library.backToParent')}
              disabled={!currentPath}
              onClick={() => onOpenFolder(parentPath)}
            >
              <ChevronLeft size={18} aria-hidden />
            </button>
            <button
              type="button"
              className="library-crumb library-crumb--current"
              onClick={() => setPathOpen(true)}
            >
              {current?.name}
              {currentPulling ? (
                <Loader2
                  size={14}
                  className="library-crumb-pulling animate-spin"
                  aria-hidden
                />
              ) : null}
            </button>
          </>
        ) : (
          segments.map((segment, index) => {
            const isCurrent = index === segments.length - 1;
            // 根标签已是 `/` 时不再前置分隔符，避免 `/ /images/...`
            const showSep =
              index > 0 && !(index === 1 && segments[0]?.name === '/');
            return (
              <React.Fragment key={segment.path || 'root'}>
                {showSep ? (
                  <span className="library-crumb-sep" aria-hidden>
                    /
                  </span>
                ) : null}
                <button
                  type="button"
                  className={`library-crumb${isCurrent ? ' library-crumb--current' : ''}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => {
                    if (!isCurrent) onOpenFolder(segment.path);
                  }}
                >
                  {segment.name}
                  {isCurrent && currentPulling ? (
                    <Loader2
                      size={14}
                      className="library-crumb-pulling animate-spin"
                      aria-hidden
                    />
                  ) : null}
                </button>
              </React.Fragment>
            );
          })
        )}
      </nav>

      {showFolders ? (
        <div
          className={`library-folder-list${solo ? ' library-folder-list--solo' : ''}`}
        >
          {folders.map(folder => {
            const isGoUp = isLibraryGoUpPath(folder.path);
            const openPath = resolveLibraryFolderNavPath(
              folder.path,
              currentPath,
            );
            const pendingUpdate =
              !isGoUp && isFolderPendingUpdate(dirtyFolders, openPath);
            return (
              <button
                key={folder.path}
                type="button"
                data-folder-path={folder.path}
                className={`library-folder-row${isGoUp ? ' library-folder-row--up' : ''}${highlightedPath === folder.path ? ' library-folder-row--active' : ''}`}
                aria-label={
                  isGoUp
                    ? t('image.library.backToParent')
                    : pendingUpdate
                      ? `${folder.name} · ${t('workspace.folderPendingUpdate')}`
                      : undefined
                }
                onClick={() => {
                  if (longPressFiredRef.current) {
                    longPressFiredRef.current = false;
                    return;
                  }
                  if (isMobile) onOpenFolder(openPath);
                  else onHighlightFolder(folder.path);
                }}
                onDoubleClick={() => {
                  if (!isMobile) onOpenFolder(openPath);
                }}
                onKeyDown={event => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  onOpenFolder(openPath);
                }}
                onContextMenu={event => {
                  event.preventDefault();
                  onHighlightFolder(folder.path);
                  if (isGoUp) return;
                  openFolderActions(
                    folder.path,
                    false,
                    event.clientX,
                    event.clientY,
                  );
                }}
                onPointerDown={event => {
                  if (event.pointerType !== 'touch' || isGoUp) return;
                  longPressFiredRef.current = false;
                  clearLongPress();
                  longPressOriginRef.current = {
                    x: event.clientX,
                    y: event.clientY,
                  };
                  longPressRef.current = window.setTimeout(() => {
                    longPressFiredRef.current = true;
                    openFolderActions(folder.path, true);
                  }, 480);
                }}
                onPointerUp={clearLongPress}
                onPointerCancel={clearLongPress}
                onPointerMove={event => {
                  const origin = longPressOriginRef.current;
                  if (!origin) return;
                  const dx = event.clientX - origin.x;
                  const dy = event.clientY - origin.y;
                  if (dx * dx + dy * dy > 100) clearLongPress();
                }}
              >
                {isGoUp ? (
                  <CornerLeftUp size={18} aria-hidden />
                ) : (
                  <Folder size={18} aria-hidden />
                )}
                <span className="library-folder-row-name">
                  {isGoUp ? t('image.library.backToParent') : folder.name}
                </span>
                {pendingUpdate ? (
                  <span className="library-folder-pending">
                    {t('workspace.folderPendingUpdate')}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {pathOpen ? (
        <>
          <button
            type="button"
            className="library-sheet-backdrop"
            aria-label={t('image.actions.dismissMenu')}
            onClick={() => setPathOpen(false)}
          />
          <div
            className="library-path-sheet"
            role="dialog"
            aria-label={t('image.library.pathSheetTitle')}
          >
            {segments.map(segment => (
              <button
                key={segment.path || 'root'}
                type="button"
                className="library-sheet-action"
                aria-current={
                  segment.path === (current?.path ?? '') ? 'page' : undefined
                }
                onClick={() => {
                  setPathOpen(false);
                  onOpenFolder(segment.path);
                }}
              >
                {segment.name}
              </button>
            ))}
          </div>
        </>
      ) : null}

      {folderMenu ? (
        <>
          <button
            type="button"
            className="library-sheet-backdrop"
            aria-label={t('image.actions.dismissMenu')}
            onClick={() => setFolderMenu(null)}
          />
          <div
            className={
              folderMenu.sheet
                ? 'library-folder-sheet'
                : 'asset-library-menu library-folder-menu'
            }
            style={
              folderMenu.sheet
                ? undefined
                : {
                    left: Math.min(folderMenu.x, window.innerWidth - 176),
                    top: Math.min(folderMenu.y, window.innerHeight - 160),
                  }
            }
            role="menu"
          >
            <button
              type="button"
              role="menuitem"
              className="library-sheet-action"
              onClick={() => openRenameDialog(folderMenu.path)}
            >
              {t('workspace.renameFolder')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="library-sheet-action"
              onClick={() => openCreateDialog(folderMenu.path)}
            >
              {t('image.library.newSubfolder')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="library-sheet-action asset-library-menu-danger"
              onClick={() => void handleDelete(folderMenu.path)}
            >
              {t('workspace.deleteFolder')}
            </button>
          </div>
        </>
      ) : null}

      <FolderNameDialog
        open={Boolean(nameDialog)}
        title={
          nameDialog?.mode === 'rename'
            ? t('workspace.renameFolder')
            : t('image.library.newSubfolder')
        }
        initialValue={nameDialog?.initialValue ?? ''}
        inputLabel={
          nameDialog?.mode === 'rename'
            ? t('workspace.renameFolderPrompt')
            : t('workspace.newFolderPrompt')
        }
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        onClose={() => setNameDialog(null)}
        onSubmit={submitNameDialog}
      />
    </>
  );
};
