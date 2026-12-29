import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createWorkspacePluginSettings,
  type WorkspacePluginSettings,
} from '@pixuli/core/plugin-runtime';
import {
  DEFAULT_GRAPH_DATA,
  parseGraphPluginData,
  type GraphPluginData,
} from '../graphData';
import { GRAPH_NODE_TYPES, type GraphNodeType } from '../graphRoot';
import {
  resolveGraphWorkspaceRoot,
  subscribeGraphRoot,
} from '../graphWorkspaceRoot';
import {
  createGraphNode,
  exampleOf,
  linkSentence,
  loadGraph,
  nodesLinkedTo,
  saveGraphNode,
  sentencesOf,
  setPrimarySentence,
  unlinkSentence,
  type GraphNode,
} from '../graphStore';
import { graphLocale } from '../locales/keys';
import { graphManifest } from '../manifest';
import { requireGraphPluginApi } from '../pluginApp';
import './GraphActivity.css';

let settings: WorkspacePluginSettings<GraphPluginData> | null = null;

function getGraphSettings(): WorkspacePluginSettings<GraphPluginData> {
  if (!settings) {
    settings = createWorkspacePluginSettings({
      app: requireGraphPluginApi().app,
      pluginId: graphManifest.id,
      defaults: DEFAULT_GRAPH_DATA,
      parse: parseGraphPluginData,
    });
  }
  return settings;
}

export function disposeGraphSettings(): void {
  settings?.dispose();
  settings = null;
}

function GraphIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <circle cx="6" cy="7" r="2.2" />
      <circle cx="18" cy="7" r="2.2" />
      <circle cx="12" cy="17" r="2.2" />
      <path d="M8 8.2 10.4 15.2" />
      <path d="M16 8.2 13.6 15.2" />
      <path d="M8.2 7h7.6" />
    </svg>
  );
}

function typeLabel(t: (key: string) => string, type: GraphNodeType): string {
  return t(graphLocale(type));
}

function nodeTitle(node: GraphNode): string {
  const line = node.body.split('\n')[0]?.trim() || node.id;
  return line.length > 72 ? `${line.slice(0, 72)}…` : line;
}

export function GraphActivityView({ t }: { t: (key: string) => string }) {
  const api = requireGraphPluginApi();
  const store = getGraphSettings();
  const [workspaceTick, setWorkspaceTick] = useState(0);
  const [root, setRoot] = useState('');
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [filter, setFilter] = useState<GraphNodeType | 'all'>('all');
  const [createType, setCreateType] = useState<GraphNodeType | null>(null);
  const [createBody, setCreateBody] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [linkId, setLinkId] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rootRef = useRef(root);

  const workspace = api.app.getWorkspaceSnapshot();
  const hasWorkspace = Boolean(
    workspace.workspaceLocalActive && workspace.workspaceRootPath,
  );

  const selected = nodes.find(node => node.path === selectedPath) ?? null;
  const sentences = useMemo(() => sentencesOf(nodes), [nodes]);
  const visibleNodes = useMemo(
    () =>
      filter === 'all' ? nodes : nodes.filter(node => node.type === filter),
    [filter, nodes],
  );

  const reload = useCallback(async () => {
    if (!hasWorkspace) {
      setNodes([]);
      setStatus('idle');
      return;
    }
    setStatus('loading');
    try {
      const nextRoot = await resolveGraphWorkspaceRoot(api);
      const nextNodes = await loadGraph(api.app.getVault(), nextRoot);
      setRoot(nextRoot);
      setNodes(nextNodes);
      setStatus('ready');
      setError('');
    } catch (err) {
      setNodes([]);
      setStatus('error');
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [api, hasWorkspace]);

  useEffect(() => {
    return api.app.subscribeWorkspace(() => {
      setSelectedPath(null);
      setCreateType(null);
      setWorkspaceTick(tick => tick + 1);
    });
  }, [api]);

  useEffect(() => {
    void reload();
  }, [reload, workspaceTick]);

  useEffect(() => {
    let cancelled = false;
    void store.whenReady().then(() => {
      if (cancelled) return;
      setSelectedPath(store.get().selectedPath);
    });
    const unsubscribe = store.subscribe(() => {
      setSelectedPath(store.get().selectedPath);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [store, workspaceTick]);

  useEffect(() => {
    if (!selected) {
      setDraftBody('');
      setLinkId('');
      return;
    }
    setDraftBody(selected.body);
    setLinkId('');
  }, [selected]);

  const selectNode = (path: string | null) => {
    setSelectedPath(path);
    store.set({ selectedPath: path });
  };

  rootRef.current = root;

  useEffect(() => {
    const refreshIfRootChanged = () => {
      void resolveGraphWorkspaceRoot(api).then(next => {
        if (next === rootRef.current) return;
        selectNode(null);
        void reload();
      });
    };
    const unsubscribeSettings = api.settings.subscribe(refreshIfRootChanged);
    const unsubscribeRoot = subscribeGraphRoot(refreshIfRootChanged);
    return () => {
      unsubscribeSettings();
      unsubscribeRoot();
    };
  }, [api, reload, store]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await api.app.loadAssets();
      await reload();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      api.app.showError(message);
    } finally {
      setBusy(false);
    }
  };

  if (!hasWorkspace) {
    return (
      <div className="graph-activity">
        <header className="graph-activity-head">
          <GraphIcon />
          <h1>{t(graphLocale('title'))}</h1>
        </header>
        <div className="graph-activity-body">
          <p className="graph-activity-status">
            {t(graphLocale('unavailable'))}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="graph-activity">
      <header className="graph-activity-head">
        <GraphIcon />
        <h1>{t(graphLocale('title'))}</h1>
      </header>
      <div className="graph-toolbar">
        <p
          className="graph-root-current"
          title={t(graphLocale('rootSettingsHint'))}
        >
          {root || t(graphLocale('root'))}
        </p>
        <p className="graph-activity-status">
          {t(graphLocale('rootSettingsHint'))}
        </p>
        {GRAPH_NODE_TYPES.map(type => (
          <button
            key={type}
            type="button"
            disabled={busy}
            onClick={() => {
              setCreateType(type);
              setCreateBody('');
            }}
          >
            {t(graphLocale(`new${type[0]!.toUpperCase()}${type.slice(1)}`))}
          </button>
        ))}
      </div>
      {createType ? (
        <form
          className="graph-create"
          onSubmit={event => {
            event.preventDefault();
            void run(async () => {
              const created = await createGraphNode(
                api.app.getVault(),
                root,
                createType,
                createBody,
              );
              setCreateType(null);
              setCreateBody('');
              selectNode(created.path);
            });
          }}
        >
          <strong>
            {t(graphLocale('createTitle'))} · {typeLabel(t, createType)}
          </strong>
          <textarea
            value={createBody}
            onChange={event => setCreateBody(event.target.value)}
            placeholder={t(graphLocale(`${createType}Placeholder`))}
            rows={createType === 'sentence' ? 3 : 2}
            disabled={busy}
          />
          <div className="graph-create-actions">
            <button type="submit" disabled={busy || !createBody.trim()}>
              {t(graphLocale('create'))}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setCreateType(null)}
            >
              {t(graphLocale('cancel'))}
            </button>
          </div>
        </form>
      ) : null}
      {error ? <p className="graph-error">{error}</p> : null}
      <div className="graph-layout">
        <aside className="graph-list">
          <div className="graph-filters">
            <button
              type="button"
              className={filter === 'all' ? 'is-active' : undefined}
              onClick={() => setFilter('all')}
            >
              {t(graphLocale('all'))}
            </button>
            {GRAPH_NODE_TYPES.map(type => (
              <button
                key={type}
                type="button"
                className={filter === type ? 'is-active' : undefined}
                onClick={() => setFilter(type)}
              >
                {typeLabel(t, type)}
              </button>
            ))}
          </div>
          {status === 'loading' ? (
            <p className="graph-activity-status">{t(graphLocale('loading'))}</p>
          ) : visibleNodes.length === 0 ? (
            <p className="graph-activity-status">{t(graphLocale('empty'))}</p>
          ) : (
            <ul>
              {visibleNodes.map(node => (
                <li key={node.path}>
                  <button
                    type="button"
                    className={
                      node.path === selectedPath ? 'is-active' : undefined
                    }
                    onClick={() => selectNode(node.path)}
                  >
                    <span className="graph-node-type">
                      {typeLabel(t, node.type)}
                    </span>
                    <span>{nodeTitle(node)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
        <section className="graph-detail">
          {selected ? (
            <GraphNodeDetail
              t={t}
              node={selected}
              nodes={nodes}
              sentences={sentences}
              draftBody={draftBody}
              linkId={linkId}
              busy={busy}
              onDraftBody={setDraftBody}
              onLinkId={setLinkId}
              onOpen={selectNode}
              onSave={() =>
                void run(async () => {
                  await saveGraphNode(api.app.getVault(), selected, {
                    body: draftBody,
                  });
                })
              }
              onLink={() =>
                void run(async () => {
                  await linkSentence(api.app.getVault(), selected, linkId);
                })
              }
              onUnlink={sentenceId =>
                void run(async () => {
                  await unlinkSentence(
                    api.app.getVault(),
                    selected,
                    sentenceId,
                  );
                })
              }
              onPrimary={sentenceId =>
                void run(async () => {
                  await setPrimarySentence(
                    api.app.getVault(),
                    selected,
                    sentenceId,
                  );
                })
              }
            />
          ) : (
            <p className="graph-activity-status">{t(graphLocale('pick'))}</p>
          )}
        </section>
      </div>
    </div>
  );
}

function GraphNodeDetail({
  t,
  node,
  nodes,
  sentences,
  draftBody,
  linkId,
  busy,
  onDraftBody,
  onLinkId,
  onOpen,
  onSave,
  onLink,
  onUnlink,
  onPrimary,
}: {
  t: (key: string) => string;
  node: GraphNode;
  nodes: GraphNode[];
  sentences: GraphNode[];
  draftBody: string;
  linkId: string;
  busy: boolean;
  onDraftBody: (value: string) => void;
  onLinkId: (value: string) => void;
  onOpen: (path: string) => void;
  onSave: () => void;
  onLink: () => void;
  onUnlink: (sentenceId: string) => void;
  onPrimary: (sentenceId: string) => void;
}) {
  const example = exampleOf(nodes, node);
  const linkedSentences = sentences.filter(item =>
    node.links.includes(item.id),
  );
  const available = sentences.filter(item => !node.links.includes(item.id));
  const referrers =
    node.type === 'sentence' ? nodesLinkedTo(nodes, node.id) : [];

  return (
    <div className="graph-node">
      <p className="graph-node-kicker">
        {typeLabel(t, node.type)} · {node.id}
      </p>
      <label className="graph-field">
        <span>{t(graphLocale('body'))}</span>
        <textarea
          value={draftBody}
          onChange={event => onDraftBody(event.target.value)}
          rows={node.type === 'sentence' ? 4 : 2}
          disabled={busy}
        />
      </label>
      <button
        type="button"
        disabled={busy || !draftBody.trim()}
        onClick={onSave}
      >
        {t(graphLocale('save'))}
      </button>
      {node.type !== 'sentence' ? (
        <div className="graph-example">
          <h2>{t(graphLocale('example'))}</h2>
          {example ? (
            <button
              type="button"
              className="graph-example-text"
              onClick={() => onOpen(example.path)}
            >
              {example.body}
            </button>
          ) : (
            <p className="graph-activity-status">
              {t(graphLocale('noExample'))}
            </p>
          )}
          <h2>{t(graphLocale('links'))}</h2>
          {linkedSentences.length === 0 ? (
            <p className="graph-activity-status">{t(graphLocale('noLinks'))}</p>
          ) : (
            <ul className="graph-link-list">
              {linkedSentences.map(sentence => (
                <li key={sentence.id}>
                  <button type="button" onClick={() => onOpen(sentence.path)}>
                    {nodeTitle(sentence)}
                  </button>
                  {node.primary === sentence.id ? (
                    <span className="graph-primary">
                      {t(graphLocale('primary'))}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onPrimary(sentence.id)}
                    >
                      {t(graphLocale('setPrimary'))}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUnlink(sentence.id)}
                  >
                    {t(graphLocale('unlink'))}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="graph-link-add">
            <select
              value={linkId}
              onChange={event => onLinkId(event.target.value)}
              disabled={busy || available.length === 0}
            >
              <option value="">{t(graphLocale('pickSentence'))}</option>
              {available.map(sentence => (
                <option key={sentence.id} value={sentence.id}>
                  {nodeTitle(sentence)}
                </option>
              ))}
            </select>
            <button type="button" disabled={busy || !linkId} onClick={onLink}>
              {t(graphLocale('link'))}
            </button>
          </div>
        </div>
      ) : (
        <div className="graph-example">
          <h2>{t(graphLocale('usedBy'))}</h2>
          {referrers.length === 0 ? (
            <p className="graph-activity-status">
              {t(graphLocale('noUsedBy'))}
            </p>
          ) : (
            <ul className="graph-link-list">
              {referrers.map(item => (
                <li key={item.path}>
                  <button type="button" onClick={() => onOpen(item.path)}>
                    {typeLabel(t, item.type)} · {nodeTitle(item)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
