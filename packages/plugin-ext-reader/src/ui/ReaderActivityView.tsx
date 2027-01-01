import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createWorkspacePluginSettings,
  type WorkspacePluginSettings,
} from '@pixuli/core/plugin-runtime';
import { clampPage } from '../format';
import {
  filterPdfAssets,
  listPdfAssets,
  type ReaderPdfAsset,
} from '../library';
import { readerLocale } from '../locales/keys';
import { readerManifest } from '../manifest';
import { requireReaderPluginApp } from '../pluginApp';
import { BookOpen } from './icons';
import {
  DEFAULT_READER_DATA,
  bookmarksForPath,
  parseReaderPluginData,
  toggleBookmark,
  type ReaderPluginData,
  type ReaderReadingMode,
} from '../readerData';
import { PdfReaderPane } from './PdfReaderPane';
import './ReaderActivity.css';

let settings: WorkspacePluginSettings<ReaderPluginData> | null = null;

function getReaderSettings(): WorkspacePluginSettings<ReaderPluginData> {
  if (!settings) {
    settings = createWorkspacePluginSettings({
      app: requireReaderPluginApp(),
      pluginId: readerManifest.id,
      defaults: DEFAULT_READER_DATA,
      parse: parseReaderPluginData,
    });
  }
  return settings;
}

export function disposeReaderSettings(): void {
  settings?.dispose();
  settings = null;
}

export function ReaderActivityView({ t }: { t: (key: string) => string }) {
  const app = requireReaderPluginApp();
  const store = getReaderSettings();
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<ReaderPluginData>(store.get());
  const [assets, setAssets] = useState<ReaderPdfAsset[]>([]);
  const [libraryStatus, setLibraryStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle');
  const [filter, setFilter] = useState('');
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const [openedPage, setOpenedPage] = useState(1);
  const restoredRef = useRef(false);
  const workspace = app.getWorkspaceSnapshot();
  const hasWorkspace = Boolean(
    workspace.workspaceLocalActive && workspace.workspaceRootPath,
  );

  useEffect(() => {
    let cancelled = false;
    void store.whenReady().then(() => {
      if (cancelled) return;
      setData(store.get());
      setReady(true);
    });
    const unsubscribe = store.subscribe(() => {
      setData(store.get());
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [store]);

  const reloadLibrary = useCallback(async () => {
    if (!hasWorkspace) {
      setAssets([]);
      setLibraryStatus('idle');
      return;
    }
    setLibraryStatus('loading');
    try {
      const entries = await app.getVault().list();
      setAssets(listPdfAssets(entries));
      setLibraryStatus('ready');
    } catch {
      setAssets([]);
      setLibraryStatus('error');
    }
  }, [app, hasWorkspace]);

  useEffect(() => {
    void reloadLibrary();
    return app.subscribeWorkspace(() => {
      restoredRef.current = false;
      setOpenedPath(null);
      void reloadLibrary();
    });
  }, [app, reloadLibrary]);

  useEffect(() => {
    if (!ready || !hasWorkspace || restoredRef.current) return;
    if (libraryStatus !== 'ready') return;
    restoredRef.current = true;
    const last = data.lastOpenedPath;
    if (last && assets.some(asset => asset.relativePath === last)) {
      setOpenedPath(last);
      setOpenedPage(data.progress[last]?.page ?? 1);
    }
  }, [
    assets,
    data.lastOpenedPath,
    data.progress,
    hasWorkspace,
    libraryStatus,
    ready,
  ]);

  const visibleAssets = useMemo(
    () => filterPdfAssets(assets, filter),
    [assets, filter],
  );

  const openAsset = (asset: ReaderPdfAsset) => {
    const page = data.progress[asset.relativePath]?.page ?? 1;
    setOpenedPath(asset.relativePath);
    setOpenedPage(page);
    store.set({ lastOpenedPath: asset.relativePath });
  };

  const persistTimer = useRef<number | null>(null);
  const persistPage = (path: string, page: number) => {
    if (persistTimer.current != null) {
      window.clearTimeout(persistTimer.current);
    }
    persistTimer.current = window.setTimeout(() => {
      const current = store.get();
      store.set({
        lastOpenedPath: path,
        progress: {
          ...current.progress,
          [path]: { page, updatedAt: new Date().toISOString() },
        },
      });
    }, 250);
  };

  useEffect(() => {
    return () => {
      if (persistTimer.current != null) {
        window.clearTimeout(persistTimer.current);
      }
    };
  }, []);

  if (!hasWorkspace) {
    return (
      <div className="reader-activity">
        <p className="reader-status">{t(readerLocale('unavailable'))}</p>
      </div>
    );
  }

  if (openedPath) {
    const current = assets.find(asset => asset.relativePath === openedPath);
    const bookmarks = bookmarksForPath(data.bookmarks, openedPath).map(
      item => item.page,
    );
    return (
      <div className="reader-activity reader-activity--reading">
        <PdfReaderPane
          path={openedPath}
          title={current?.name ?? openedPath}
          initialPage={openedPage}
          bookmarkedPages={bookmarks}
          invertPages={data.invertPages}
          readingMode={data.readingMode}
          t={t}
          locale={readerLocale}
          onBack={() => setOpenedPath(null)}
          onToggleInvert={() => {
            const latest = store.get();
            store.set({ invertPages: !latest.invertPages });
          }}
          onReadingModeChange={(readingMode: ReaderReadingMode) => {
            store.set({ readingMode });
          }}
          onPageChange={page => persistPage(openedPath, page)}
          onToggleBookmark={page => {
            const latest = store.get();
            store.set({
              bookmarks: toggleBookmark(latest.bookmarks, {
                path: openedPath,
                page,
                title: current?.name ?? openedPath,
              }),
            });
          }}
          onJumpBookmark={page =>
            setOpenedPage(clampPage(page, Number.MAX_SAFE_INTEGER))
          }
        />
      </div>
    );
  }

  return (
    <div className="reader-activity">
      <header className="reader-library-head">
        <div className="reader-library-title">
          <BookOpen size={20} aria-hidden />
          <h1>{t(readerLocale('title'))}</h1>
        </div>
        <input
          className="reader-library-filter"
          value={filter}
          aria-label={t(readerLocale('searchLibrary'))}
          placeholder={t(readerLocale('searchLibraryPlaceholder'))}
          onChange={event => setFilter(event.target.value)}
        />
      </header>

      {libraryStatus === 'loading' ? (
        <p className="reader-status">{t(readerLocale('loadingLibrary'))}</p>
      ) : null}
      {libraryStatus === 'error' ? (
        <p className="reader-status">{t(readerLocale('libraryFailed'))}</p>
      ) : null}
      {libraryStatus === 'ready' && assets.length === 0 ? (
        <p className="reader-status">{t(readerLocale('empty'))}</p>
      ) : null}
      {libraryStatus === 'ready' &&
      assets.length > 0 &&
      visibleAssets.length === 0 ? (
        <p className="reader-status">{t(readerLocale('noMatch'))}</p>
      ) : null}

      <ul className="reader-library-list">
        {visibleAssets.map(asset => {
          const progress = data.progress[asset.relativePath];
          return (
            <li key={asset.relativePath}>
              <button
                type="button"
                className="reader-library-item"
                onClick={() => openAsset(asset)}
              >
                <span className="reader-library-name">{asset.name}</span>
                <span className="reader-library-meta">
                  {asset.relativePath}
                  {progress ? ` · ${progress.page}` : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
