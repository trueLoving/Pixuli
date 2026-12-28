import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  RefreshCw,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/i18n/useI18n';
import {
  isPixuliTextPath,
  type PixuliTreeNode,
} from '@/features/workspace/pixuliInventory';
import {
  loadPixuliInventory,
  readPixuliFilePreview,
} from '@/features/workspace/pixuliInventoryLoad';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { getWorkspaceAdapter } from '@/platforms/workspacePlatform';

function roleText(
  t: (key: string, params?: Record<string, string>) => string,
  node: PixuliTreeNode,
): string {
  return t(node.role.key, node.role.params);
}

function TreeRows({
  node,
  depth,
  expanded,
  selectedPath,
  onToggle,
  onSelect,
  t,
}: {
  node: PixuliTreeNode;
  depth: number;
  expanded: Set<string>;
  selectedPath: string | null;
  onToggle: (path: string) => void;
  onSelect: (node: PixuliTreeNode) => void;
  t: (key: string, params?: Record<string, string>) => string;
}) {
  const open = node.kind === 'dir' && expanded.has(node.path);
  return (
    <li>
      <button
        type="button"
        onClick={() => {
          if (node.kind === 'dir') onToggle(node.path);
          onSelect(node);
        }}
        className={`flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-gray-50 ${
          selectedPath === node.path ? 'bg-gray-100' : ''
        }`}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        <span className="mt-0.5 shrink-0 text-gray-500">
          {node.kind === 'dir' ? (
            open ? (
              <ChevronDown size={14} />
            ) : (
              <ChevronRight size={14} />
            )
          ) : (
            <FileText size={14} />
          )}
        </span>
        <span className="mt-0.5 shrink-0 text-gray-500">
          {node.kind === 'dir' ? <Folder size={14} /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-gray-900">
            {node.name}
          </span>
          <span className="block text-xs text-gray-500">
            {roleText(t, node)}
          </span>
        </span>
      </button>
      {open && node.children.length > 0 ? (
        <ul>
          {node.children.map(child => (
            <TreeRows
              key={child.path}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              selectedPath={selectedPath}
              onToggle={onToggle}
              onSelect={onSelect}
              t={t}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** 管理工作区：只读查看当前库 `.pixuli` 的文件、子文件夹和作用。 */
export function WorkspacePixuliPanel() {
  const { t } = useI18n();
  const rootPath = useWorkspaceStore(state => state.rootPath);
  const [tree, setTree] = useState<PixuliTreeNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(['.pixuli']),
  );
  const [selected, setSelected] = useState<PixuliTreeNode | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const previewSeq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    previewSeq.current += 1;
    setLoading(true);
    setError(null);
    setTree(null);
    setSelected(null);
    setPreview(null);
    setPreviewNote(null);
    void loadPixuliInventory(getWorkspaceAdapter())
      .then(next => {
        if (cancelled) return;
        setTree(next);
        setExpanded(new Set(['.pixuli']));
      })
      .catch(() => {
        if (!cancelled) {
          setTree(null);
          setError(t('workspace.pixuliLoadFailed'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rootPath, reloadToken, t]);

  const selectedRole = useMemo(
    () => (selected ? roleText(t, selected) : ''),
    [selected, t],
  );

  const selectNode = (node: PixuliTreeNode) => {
    const seq = previewSeq.current + 1;
    previewSeq.current = seq;
    setSelected(node);
    setPreview(null);
    setPreviewNote(null);
    if (node.kind !== 'file') return;
    if (!isPixuliTextPath(node.path)) {
      setPreviewNote(t('workspace.pixuliPreviewBinary'));
      return;
    }
    void readPixuliFilePreview(getWorkspaceAdapter(), node.path)
      .then(result => {
        if (seq !== previewSeq.current) return;
        if (result.text == null) {
          setPreviewNote(t('workspace.pixuliPreviewBinary'));
          return;
        }
        setPreview(result.text);
        if (result.truncated) {
          setPreviewNote(t('workspace.pixuliPreviewTruncated'));
        }
      })
      .catch(() => {
        if (seq !== previewSeq.current) return;
        setPreviewNote(t('workspace.pixuliPreviewFailed'));
      });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">
            {t('workspace.pixuliSectionTitle')}
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            {t('workspace.pixuliSectionHint')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadToken(token => token + 1)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-800 hover:bg-gray-100 md:min-h-0"
        >
          <RefreshCw size={14} />
          {t('workspace.pixuliRefresh')}
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">{t('workspace.pixuliLoading')}</p>
      ) : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {!loading && !error && !tree ? (
        <p className="text-sm text-gray-500">{t('workspace.pixuliMissing')}</p>
      ) : null}

      {tree ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <ul className="rounded-lg border border-gray-200 bg-white py-1">
            <TreeRows
              node={tree}
              depth={0}
              expanded={expanded}
              selectedPath={selected?.path ?? null}
              onToggle={path => {
                setExpanded(prev => {
                  const next = new Set(prev);
                  if (next.has(path)) next.delete(path);
                  else next.add(path);
                  return next;
                });
              }}
              onSelect={selectNode}
              t={t}
            />
          </ul>
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
            {selected ? (
              <>
                <p className="break-all text-sm font-medium text-gray-900">
                  {selected.path}
                </p>
                <p className="mt-1 text-xs text-gray-600">{selectedRole}</p>
                {previewNote ? (
                  <p className="mt-3 text-xs text-gray-500">{previewNote}</p>
                ) : null}
                {preview != null ? (
                  <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-md bg-white p-3 text-xs text-gray-800">
                    {preview}
                  </pre>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-gray-500">
                {t('workspace.pixuliSelectHint')}
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
