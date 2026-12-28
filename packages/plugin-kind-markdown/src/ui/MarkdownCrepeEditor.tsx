import { Crepe } from '@milkdown/crepe';
import { commandsCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import {
  liftListItemCommand,
  sinkListItemCommand,
} from '@milkdown/kit/preset/commonmark';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import { useEffect, useRef } from 'react';
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/frame.css';

export type MarkdownCrepeEditorProps = {
  /** 仅作初始内容；换文档时请用 key 重挂载 */
  defaultMarkdown: string;
  onMarkdownChange?: (markdown: string) => void;
  readonly?: boolean;
  placeholder?: string;
  /** preview：只读展示，关闭选区工具栏，与 editor 同源渲染 */
  surface?: 'editor' | 'preview';
  className?: string;
};

/** Obsidian 移动端式：任务勾选 / 无序 / 有序 */
const QUICK_LIST_ORDER = ['task-list', 'bullet-list', 'ordered-list'] as const;

/** fill 路径，对齐 Crepe top-bar 的 fill 着色 */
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
  addGroup: (key: string, label: string) => TopBarGroupItems;
};

type TopBarGroupItems = {
  addItem: (key: string, item: Omit<TopBarItemBag, 'key'>) => TopBarGroupItems;
};

/** 裁掉标题/插入等噪音；保留列表 + Tab 缩进/反缩进 */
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

function MarkdownCrepeEditorInner({
  defaultMarkdown,
  onMarkdownChange,
  readonly = false,
  placeholder,
  surface = 'editor',
}: MarkdownCrepeEditorProps) {
  const onChangeRef = useRef(onMarkdownChange);
  onChangeRef.current = onMarkdownChange;
  const placeholderRef = useRef(placeholder);
  placeholderRef.current = placeholder;
  // useEditor().get() 返回底层 Editor，不是 Crepe；只读态需留 Crepe 引用
  const crepeRef = useRef<Crepe | null>(null);
  const isPreview = surface === 'preview' || readonly;

  const { loading } = useEditor(root => {
    const crepe = new Crepe({
      root,
      defaultValue: defaultMarkdown,
      features: {
        // 连续文档编辑，关掉显式块拖拽把手
        [Crepe.Feature.BlockEdit]: false,
        [Crepe.Feature.Latex]: false,
        [Crepe.Feature.AI]: false,
        // 编辑态常驻快速工具栏（列表/勾选）；预览关闭
        [Crepe.Feature.TopBar]: !isPreview,
        // 预览面不需要选区浮动工具栏
        [Crepe.Feature.Toolbar]: !isPreview,
      },
      featureConfigs: {
        [Crepe.Feature.Placeholder]: {
          text: placeholderRef.current ?? '',
          mode: 'doc',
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

/**
 * Obsidian 式连续文档实时编辑 / 只读预览（同源 Crepe 渲染）。
 * 换文件时对根节点设 key，避免沿用上一篇 defaultMarkdown。
 */
export function MarkdownCrepeEditor(props: MarkdownCrepeEditorProps) {
  const surface = props.surface ?? 'editor';
  return (
    <div
      className={[
        'markdown-crepe-host',
        `markdown-crepe-host--${surface}`,
        props.className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <MilkdownProvider>
        <MarkdownCrepeEditorInner {...props} />
      </MilkdownProvider>
    </div>
  );
}
