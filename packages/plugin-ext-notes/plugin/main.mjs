/**
 * Pixuli 外部笔记插件（Desktop + Mobile 共用同一文件）。
 *
 * 约束与 examples/plugin-example-kind 相同：单文件 ESM、无相对 import。
 * React 用宿主挂上的 globalThis.PixuliReact，才能和壳共用 hooks。
 */

const PLUGIN_ID = 'ext.notes';
const VIEW_ID = 'ext.notes';
const NOTES_DIR = 'notes';
const STYLE_ID = 'ext-notes-style';

export function sanitizeNoteTitle(raw) {
  return String(raw ?? '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80);
}

export function noteFilePath(title, existingPaths) {
  const stem = sanitizeNoteTitle(title) || '未命名';
  const taken = new Set(existingPaths);
  let path = `${NOTES_DIR}/${stem}.md`;
  let n = 2;
  while (taken.has(path)) {
    path = `${NOTES_DIR}/${stem}-${n}.md`;
    n += 1;
  }
  return path;
}

export function isNotePath(relativePath) {
  const path = String(relativePath ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  return (
    path.startsWith(`${NOTES_DIR}/`) &&
    /\.md$/i.test(path) &&
    !path.endsWith('/.pixuli-keep')
  );
}

function stemOf(relativePath) {
  const base = String(relativePath).split('/').pop() || '';
  return base.replace(/\.md$/i, '');
}

const LOCALES = {
  'zh-CN': {
    title: '笔记',
    new: '新建',
    save: '保存',
    rename: '改名',
    empty: '还没有笔记。新建一篇后写在这里，文件在工作区的 notes 目录。',
    placeholder: '写点什么…',
    titlePlaceholder: '标题',
    unavailable: '先打开一个工作区，再记笔记。',
    saved: '已写入本机',
  },
  'en-US': {
    title: 'Notes',
    new: 'New',
    save: 'Save',
    rename: 'Rename',
    empty:
      'No notes yet. Create one; files live in the workspace notes folder.',
    placeholder: 'Write something…',
    titlePlaceholder: 'Title',
    unavailable: 'Open a workspace before taking notes.',
    saved: 'Saved on this device',
  },
};

const STYLE = `
.ext-notes{display:flex;height:100%;min-height:0;background:var(--pix-bg,#fff);color:var(--pix-fg,#111)}
.ext-notes-list{width:15rem;flex:0 0 15rem;display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--pix-border,#e5e7eb)}
.ext-notes-new{display:flex;gap:.5rem;padding:.75rem}
.ext-notes input,.ext-notes textarea{font:inherit;color:inherit;background:transparent;border:1px solid var(--pix-border,#e5e7eb);border-radius:.375rem;padding:.45rem .6rem}
.ext-notes-new input{min-width:0;flex:1}
.ext-notes-items{list-style:none;margin:0;padding:0;overflow:auto}
.ext-notes-items button{display:block;width:100%;margin:0;padding:.6rem .75rem;border:0;border-radius:0;background:transparent;color:inherit;text-align:left;cursor:pointer}
.ext-notes-items button[aria-current=true]{background:var(--pix-violet-soft,#ede9fe);color:var(--pix-violet-deep,#5b4fe0)}
.ext-notes-editor{flex:1;min-width:0;display:flex;flex-direction:column;gap:.75rem;padding:1rem}
.ext-notes-editor textarea{flex:1;min-height:12rem;resize:vertical}
.ext-notes-toolbar{display:flex;gap:.5rem;align-items:center}
.ext-notes-toolbar input{flex:1;min-width:0}
.ext-notes-muted{margin:0;padding:1rem;color:var(--pix-fg-muted,#6b7280)}
.ext-notes button.ext-notes-action{border:1px solid var(--pix-border,#e5e7eb);border-radius:.375rem;background:var(--pix-bg-elevated,#fff);color:inherit;padding:.4rem .7rem;cursor:pointer}
@media (max-width:720px){
  .ext-notes{flex-direction:column}
  .ext-notes-list{width:auto;flex:0 0 auto;max-height:40%;border-right:0;border-bottom:1px solid var(--pix-border,#e5e7eb)}
}
`;

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE;
  document.head.appendChild(style);
}

function removeStyle() {
  if (typeof document === 'undefined') return;
  document.getElementById(STYLE_ID)?.remove();
}

function textKey(name) {
  return `plugin.${PLUGIN_ID}.${name}`;
}

function createIcon() {
  const React = globalThis.PixuliReact;
  if (!React?.createElement) return undefined;
  const h = React.createElement;
  return h(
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
    h('path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' }),
    h('path', {
      d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
    }),
  );
}

function createNotesView(api) {
  return function NotesView(props) {
    const React = globalThis.PixuliReact;
    if (!React?.useState || !React.createElement) {
      return props.t(textKey('title'));
    }
    return React.createElement(NotesBody, { ...props, api });
  };
}

function NotesBody({ t, api }) {
  const React = globalThis.PixuliReact;
  const { useEffect, useState } = React;
  const h = React.createElement;
  const [notes, setNotes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [draft, setDraft] = useState('');
  const [title, setTitle] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function readNote(path) {
    const bytes = await api.app.getVault().adapter.readFile(path);
    return new TextDecoder().decode(bytes);
  }

  async function show(path, list) {
    setSelected(path);
    if (!path) {
      setDraft('');
      setTitle('');
      return;
    }
    setTitle(stemOf(path));
    setDraft(await readNote(path));
    if (list) setNotes(list);
  }

  async function load(focusPath) {
    const entries = await api.app.getVault().list();
    const next = entries
      .filter(entry => !entry.deletedAt && isNotePath(entry.relativePath))
      .map(entry => ({
        path: entry.relativePath,
        name: stemOf(entry.relativePath),
      }));
    const path =
      focusPath && next.some(item => item.path === focusPath)
        ? focusPath
        : (next[0]?.path ?? null);
    await show(path, next);
  }

  useEffect(() => {
    let cancelled = false;
    ensureStyle();
    load().catch(() => {
      if (!cancelled) setMessage(t(textKey('unavailable')));
    });
    return () => {
      cancelled = true;
    };
    // 只在打开视图时拉一次列表
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createNote() {
    setBusy(true);
    setMessage('');
    try {
      const vault = api.app.getVault();
      await vault.createFolder(NOTES_DIR);
      const path = noteFilePath(
        newTitle,
        notes.map(item => item.path),
      );
      const stem = stemOf(path);
      const file = new File(['\n'], `${stem}.md`, { type: 'text/markdown' });
      await vault.importFile(file, path);
      await api.app.loadAssets();
      setNewTitle('');
      await load(path);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveNote() {
    if (!selected) return;
    setBusy(true);
    setMessage('');
    try {
      const vault = api.app.getVault();
      const stem = sanitizeNoteTitle(title) || '未命名';
      let path = selected;
      if (stem !== stemOf(selected)) {
        path = noteFilePath(
          stem,
          notes.map(item => item.path).filter(item => item !== selected),
        );
        const file = new File([draft], `${stemOf(path)}.md`, {
          type: 'text/markdown',
        });
        await vault.importFile(file, path);
        await vault.softDelete(selected);
      } else {
        await vault.writeContent(selected, new TextEncoder().encode(draft));
      }
      await api.app.loadAssets();
      await load(path);
      api.app.showSuccess(t(textKey('saved')));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function openNote(path) {
    setMessage('');
    try {
      await show(path);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  }

  return h(
    'section',
    { className: 'ext-notes' },
    h(
      'div',
      { className: 'ext-notes-list' },
      h(
        'form',
        {
          className: 'ext-notes-new',
          onSubmit: event => {
            event.preventDefault();
            void createNote();
          },
        },
        h('input', {
          value: newTitle,
          placeholder: t(textKey('titlePlaceholder')),
          'aria-label': t(textKey('titlePlaceholder')),
          onChange: event => setNewTitle(event.target.value),
        }),
        h(
          'button',
          { type: 'submit', className: 'ext-notes-action', disabled: busy },
          t(textKey('new')),
        ),
      ),
      notes.length === 0
        ? h('p', { className: 'ext-notes-muted' }, t(textKey('empty')))
        : h(
            'ul',
            { className: 'ext-notes-items' },
            notes.map(item =>
              h(
                'li',
                { key: item.path },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-current': item.path === selected ? 'true' : undefined,
                    onClick: () => void openNote(item.path),
                  },
                  item.name,
                ),
              ),
            ),
          ),
    ),
    h(
      'div',
      { className: 'ext-notes-editor' },
      message ? h('p', { className: 'ext-notes-muted' }, message) : null,
      selected
        ? h(
            'div',
            { className: 'ext-notes-toolbar' },
            h('input', {
              value: title,
              'aria-label': t(textKey('rename')),
              onChange: event => setTitle(event.target.value),
            }),
            h(
              'button',
              {
                type: 'button',
                className: 'ext-notes-action',
                disabled: busy,
                onClick: () => void saveNote(),
              },
              t(textKey('save')),
            ),
          )
        : h('p', { className: 'ext-notes-muted' }, t(textKey('empty'))),
      selected
        ? h('textarea', {
            value: draft,
            placeholder: t(textKey('placeholder')),
            'aria-label': t(textKey('placeholder')),
            onChange: event => setDraft(event.target.value),
          })
        : null,
    ),
  );
}

export function createRuntimePlugin() {
  let ui = null;

  return {
    manifest: {
      id: PLUGIN_ID,
      name: '笔记',
      version: '0.1.0',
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
