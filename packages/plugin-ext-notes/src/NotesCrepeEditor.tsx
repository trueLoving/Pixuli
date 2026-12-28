import { Crepe } from '@milkdown/crepe';
import { commandsCtx, editorViewCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import { redoCommand, undoCommand } from '@milkdown/kit/plugin/history';
import {
  liftListItemCommand,
  sinkListItemCommand,
} from '@milkdown/kit/preset/commonmark';
import { redoDepth, undoDepth } from '@milkdown/kit/prose/history';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import { useEffect, useRef, type RefObject } from 'react';
import { $prose } from '@milkdown/kit/utils';
import { applyNotesHistoryButtons } from './notesHistory';
import {
  createNoteSearchHighlightPlugin,
  findSearchHighlightElement,
  noteSearchHighlightKey,
} from './notesSearchHighlight';
import { normalizeSearchQuery } from './notesSearch';
import {
  applyNotesToolbarOverflow,
  isApplyingNotesToolbarOverflow,
  resetNotesToolbarOverflow,
} from './notesToolbarOverflow';
import { renderMermaidPreview } from './mermaidPreview';
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/frame.css';

export type NotesCrepeEditorProps = {
  defaultMarkdown: string;
  searchHighlight?: string;
  onMarkdownChange?: (markdown: string) => void;
  readonly?: boolean;
  placeholder?: string;
  surface?: 'editor' | 'preview';
  className?: string;
  undoLabel?: string;
  redoLabel?: string;
  moreLabel?: string;
  onUploadImage?: (file: File) => Promise<string>;
  proxyImageUrl?: (src: string) => Promise<string> | string;
};

const QUICK_LIST_ORDER = ['task-list', 'bullet-list', 'ordered-list'] as const;

const undoIcon = `
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z"/>
  </svg>
`;

const redoIcon = `
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <path d="M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z"/>
  </svg>
`;

const indentIcon = `
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <path d="M3 21h18v-2H3v2zM3 8v8l4-4-4-4zm8 9h10v-2H11v2zM3 3v2h18V3H3zm8 6h10V7H11v2zm0 4h10v-2H11v2z"/>
  </svg>
`;

const outdentIcon = `
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <path d="M11 17h10v-2H11v2zm-8-5 4 4V8l-4 4zm0 9h18v-2H3v2zM3 3v2h18V3H3zm8 6h10V7H11v2zm0 4h10v-2H11v2z"/>
  </svg>
`;

type TopBarItemBag = {
  key: string;
  active: (ctx: Ctx) => boolean;
  icon: string;
  onRun?: (ctx: Ctx) => void;
  selector?: unknown;
};

type TopBarGroupBuilder = {
  clear: () => TopBarGroupBuilder;
  getGroup: (key: string) => {
    group: { items: TopBarItemBag[] };
    addItem: (key: string, item: Omit<TopBarItemBag, 'key'>) => unknown;
  };
  addGroup: (
    key: string,
    label: string,
  ) => {
    addItem: (key: string, item: Omit<TopBarItemBag, 'key'>) => unknown;
  };
};

function historyDepth(ctx: Ctx): { undo: number; redo: number } {
  try {
    const view = ctx.get(editorViewCtx);
    return {
      undo: undoDepth(view.state),
      redo: redoDepth(view.state),
    };
  } catch {
    return { undo: 0, redo: 0 };
  }
}

function copyGroupItems(
  builder: TopBarGroupBuilder,
  groupKey: string,
): TopBarItemBag[] {
  try {
    return builder.getGroup(groupKey).group.items.slice();
  } catch {
    return [];
  }
}

function addCopiedItems(
  group: {
    addItem: (key: string, item: Omit<TopBarItemBag, 'key'>) => unknown;
  },
  items: TopBarItemBag[],
  keys?: readonly string[],
): void {
  const byKey = new Map(items.map(item => [item.key, item]));
  const order = keys ?? items.map(item => item.key);
  for (const key of order) {
    const item = byKey.get(key);
    if (!item) continue;
    const { key: itemKey, ...rest } = item;
    group.addItem(itemKey, rest);
  }
}

function trimTopBarToQuickLists(builder: TopBarGroupBuilder): void {
  const headingItems = copyGroupItems(builder, 'heading');
  const formattingItems = copyGroupItems(builder, 'formatting');
  const listItems = copyGroupItems(builder, 'list');
  const insertItems = copyGroupItems(builder, 'insert');
  builder.clear();
  builder
    .addGroup('history', 'History')
    .addItem('undo', {
      icon: undoIcon,
      active: () => false,
      onRun: ctx => {
        if (historyDepth(ctx).undo === 0) return;
        ctx.get(commandsCtx).call(undoCommand.key);
      },
    })
    .addItem('redo', {
      icon: redoIcon,
      active: () => false,
      onRun: ctx => {
        if (historyDepth(ctx).redo === 0) return;
        ctx.get(commandsCtx).call(redoCommand.key);
      },
    });
  if (headingItems.length > 0) {
    addCopiedItems(builder.addGroup('heading', 'Heading'), headingItems);
  }
  addCopiedItems(
    builder.addGroup('formatting', 'Formatting'),
    formattingItems,
    ['bold'],
  );
  addCopiedItems(builder.addGroup('list', 'List'), listItems, QUICK_LIST_ORDER);
  builder
    .addGroup('indent', 'Indent')
    .addItem('indent', {
      icon: indentIcon,
      active: () => false,
      onRun: ctx => {
        ctx.get(commandsCtx).call(sinkListItemCommand.key);
      },
    })
    .addItem('outdent', {
      icon: outdentIcon,
      active: () => false,
      onRun: ctx => {
        ctx.get(commandsCtx).call(liftListItemCommand.key);
      },
    });
  addCopiedItems(builder.addGroup('insert', 'Insert'), insertItems, [
    'link',
    'image',
  ]);
}

function NotesCrepeEditorInner({
  defaultMarkdown,
  searchHighlight = '',
  onMarkdownChange,
  readonly = false,
  placeholder,
  surface = 'editor',
  undoLabel = 'Undo',
  redoLabel = 'Redo',
  moreLabel = 'More',
  onUploadImage,
  proxyImageUrl,
  hostRef,
}: NotesCrepeEditorProps & { hostRef: RefObject<HTMLDivElement | null> }) {
  const onChangeRef = useRef(onMarkdownChange);
  onChangeRef.current = onMarkdownChange;
  const placeholderRef = useRef(placeholder);
  placeholderRef.current = placeholder;
  const labelsRef = useRef({
    undo: undoLabel,
    redo: redoLabel,
    more: moreLabel,
  });
  labelsRef.current = { undo: undoLabel, redo: redoLabel, more: moreLabel };
  const uploadRef = useRef(onUploadImage);
  uploadRef.current = onUploadImage;
  const proxyRef = useRef(proxyImageUrl);
  proxyRef.current = proxyImageUrl;
  const crepeRef = useRef<Crepe | null>(null);
  const isPreview = surface === 'preview' || readonly;

  const refreshHistoryButtons = () => {
    const root = hostRef.current;
    const crepe = crepeRef.current;
    if (!root || !crepe || isPreview) return;
    let canUndo = false;
    let canRedo = false;
    try {
      crepe.editor.action(ctx => {
        const depth = historyDepth(ctx);
        canUndo = depth.undo > 0;
        canRedo = depth.redo > 0;
      });
    } catch {
      return;
    }
    applyNotesHistoryButtons(root, {
      canUndo,
      canRedo,
      undoLabel: labelsRef.current.undo,
      redoLabel: labelsRef.current.redo,
    });
    applyNotesToolbarOverflow(root, { moreLabel: labelsRef.current.more });
  };
  const refreshHistoryButtonsRef = useRef(refreshHistoryButtons);
  refreshHistoryButtonsRef.current = refreshHistoryButtons;

  const { loading } = useEditor(root => {
    const crepe = new Crepe({
      root,
      defaultValue: defaultMarkdown,
      features: {
        [Crepe.Feature.BlockEdit]: false,
        [Crepe.Feature.Latex]: false,
        [Crepe.Feature.AI]: false,
        [Crepe.Feature.TopBar]: !isPreview,
        // 选区悬浮工具栏与顶部 TopBar 重复，关掉
        [Crepe.Feature.Toolbar]: false,
      },
      featureConfigs: {
        [Crepe.Feature.Placeholder]: {
          text: placeholderRef.current ?? '',
          mode: 'doc',
        },
        [Crepe.Feature.CodeMirror]: {
          renderPreview: renderMermaidPreview,
          // 仅 mermaid 有预览；有预览时默认图示，可切回源码
          previewOnlyByDefault: true,
        },
        [Crepe.Feature.ImageBlock]: {
          onUpload: async file => {
            if (uploadRef.current) return uploadRef.current(file);
            return URL.createObjectURL(file);
          },
          proxyDomURL: async src => {
            if (proxyRef.current) return proxyRef.current(src);
            return src;
          },
        },
        ...(!isPreview
          ? {
              [Crepe.Feature.TopBar]: {
                buildTopBar: trimTopBarToQuickLists,
              },
            }
          : {}),
      },
    });

    crepe.editor.use(
      $prose(() =>
        createNoteSearchHighlightPlugin(normalizeSearchQuery(searchHighlight)),
      ),
    );
    crepe.setReadonly(isPreview);
    crepe.on(listener => {
      listener.mounted(() => {
        refreshHistoryButtonsRef.current();
      });
      listener.updated(() => {
        refreshHistoryButtonsRef.current();
      });
      if (onChangeRef.current) {
        listener.markdownUpdated((_ctx, markdown) => {
          onChangeRef.current?.(markdown);
        });
      }
    });

    crepeRef.current = crepe;
    return crepe;
  });

  useEffect(() => {
    if (loading) return;
    crepeRef.current?.setReadonly(isPreview);
  }, [isPreview, loading]);

  useEffect(() => {
    if (loading) return;
    const query = normalizeSearchQuery(searchHighlight);
    try {
      crepeRef.current?.editor.action(ctx => {
        const view = ctx.get(editorViewCtx);
        const current = noteSearchHighlightKey.getState(view.state);
        if (current && current.query !== query) {
          view.dispatch(
            view.state.tr
              .setMeta(noteSearchHighlightKey, query)
              .setMeta('addToHistory', false),
          );
        }
      });
    } catch {
      return;
    }
    if (!query) return;
    const frame = window.requestAnimationFrame(() => {
      const root = hostRef.current;
      if (!root) return;
      findSearchHighlightElement(root, query)?.scrollIntoView?.({
        block: 'center',
        inline: 'nearest',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hostRef, loading, searchHighlight]);

  useEffect(() => {
    if (loading || isPreview) return;
    const root = hostRef.current;
    if (!root) return;
    refreshHistoryButtonsRef.current();
    const observer = new MutationObserver(() => {
      if (isApplyingNotesToolbarOverflow()) return;
      refreshHistoryButtonsRef.current();
    });
    observer.observe(root, { childList: true, subtree: true });
    const onResize = () => refreshHistoryButtonsRef.current();
    window.addEventListener('resize', onResize);
    const media =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(max-width: 720px)')
        : null;
    media?.addEventListener?.('change', onResize);
    const resizeObserver =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(onResize)
        : null;
    resizeObserver?.observe(root);
    return () => {
      observer.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      media?.removeEventListener?.('change', onResize);
      resetNotesToolbarOverflow(root);
    };
  }, [hostRef, isPreview, loading, moreLabel, redoLabel, undoLabel]);

  return <Milkdown />;
}

/** 笔记插件自带的 Crepe 编辑器（不依赖 kind-markdown） */
export function NotesCrepeEditor(props: NotesCrepeEditorProps) {
  const surface = props.surface ?? 'editor';
  const hostRef = useRef<HTMLDivElement | null>(null);
  return (
    <div
      ref={hostRef}
      className={[
        'ext-notes-crepe',
        `ext-notes-crepe--${surface}`,
        props.className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <MilkdownProvider>
        <NotesCrepeEditorInner {...props} hostRef={hostRef} />
      </MilkdownProvider>
    </div>
  );
}
