import { Crepe } from '@milkdown/crepe';
import { commandsCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import {
  liftListItemCommand,
  sinkListItemCommand,
} from '@milkdown/kit/preset/commonmark';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import { useEffect, useRef } from 'react';
import { renderMermaidPreview } from './mermaidPreview';
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/frame.css';

export type NotesCrepeEditorProps = {
  defaultMarkdown: string;
  onMarkdownChange?: (markdown: string) => void;
  readonly?: boolean;
  placeholder?: string;
  surface?: 'editor' | 'preview';
  className?: string;
};

const QUICK_LIST_ORDER = ['task-list', 'bullet-list', 'ordered-list'] as const;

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

function trimTopBarToQuickLists(builder: TopBarGroupBuilder): void {
  const listItems = builder.getGroup('list').group.items.slice();
  const byKey = new Map(listItems.map(item => [item.key, item]));
  builder.clear();
  const list = builder.addGroup('list', 'List');
  for (const key of QUICK_LIST_ORDER) {
    const item = byKey.get(key);
    if (!item) continue;
    const { key: itemKey, ...rest } = item;
    list.addItem(itemKey, rest);
  }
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
}

function NotesCrepeEditorInner({
  defaultMarkdown,
  onMarkdownChange,
  readonly = false,
  placeholder,
  surface = 'editor',
}: NotesCrepeEditorProps) {
  const onChangeRef = useRef(onMarkdownChange);
  onChangeRef.current = onMarkdownChange;
  const placeholderRef = useRef(placeholder);
  placeholderRef.current = placeholder;
  const crepeRef = useRef<Crepe | null>(null);
  const isPreview = surface === 'preview' || readonly;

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
        ...(!isPreview
          ? {
              [Crepe.Feature.TopBar]: {
                buildTopBar: trimTopBarToQuickLists,
              },
            }
          : {}),
      },
    });

    crepe.setReadonly(isPreview);
    if (onChangeRef.current) {
      crepe.on(listener => {
        listener.markdownUpdated((_ctx, markdown) => {
          onChangeRef.current?.(markdown);
        });
      });
    }

    crepeRef.current = crepe;
    return crepe;
  });

  useEffect(() => {
    if (loading) return;
    crepeRef.current?.setReadonly(isPreview);
  }, [isPreview, loading]);

  return <Milkdown />;
}

/** 笔记插件自带的 Crepe 编辑器（不依赖 kind-markdown） */
export function NotesCrepeEditor(props: NotesCrepeEditorProps) {
  const surface = props.surface ?? 'editor';
  return (
    <div
      className={[
        'ext-notes-crepe',
        `ext-notes-crepe--${surface}`,
        props.className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <MilkdownProvider>
        <NotesCrepeEditorInner {...props} />
      </MilkdownProvider>
    </div>
  );
}
