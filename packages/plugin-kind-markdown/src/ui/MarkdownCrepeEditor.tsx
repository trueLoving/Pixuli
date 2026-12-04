import { Crepe } from '@milkdown/crepe';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import React, { useEffect, useRef } from 'react';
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
        [Crepe.Feature.TopBar]: false,
        // 预览面不需要选区浮动工具栏
        [Crepe.Feature.Toolbar]: !isPreview,
      },
      featureConfigs: {
        [Crepe.Feature.Placeholder]: {
          text: placeholderRef.current ?? '',
          mode: 'doc',
        },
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
