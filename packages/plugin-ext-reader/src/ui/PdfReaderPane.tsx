import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  List,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clampPage, formatReaderText } from '../format';
import { flattenPdfOutline, type ReaderOutlineItem } from '../outline';
import { openPdfFromVault } from '../pdfEngine';
import { requireReaderPluginApp } from '../pluginApp';
import { searchPdfText, type ReaderSearchHit } from '../search';
import { PdfLazyPage } from './PdfPageCanvas';

type Panel = 'outline' | 'search' | 'bookmarks' | null;

export type PdfReaderPaneProps = {
  path: string;
  title: string;
  initialPage: number;
  bookmarkedPages: number[];
  t: (key: string) => string;
  locale: (key: string) => string;
  onBack: () => void;
  onPageChange: (page: number) => void;
  onToggleBookmark: (page: number) => void;
  onJumpBookmark: (page: number) => void;
};

export function PdfReaderPane({
  path,
  title,
  initialPage,
  bookmarkedPages,
  t,
  locale,
  onBack,
  onPageChange,
  onToggleBookmark,
  onJumpBookmark,
}: PdfReaderPaneProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const initialPageRef = useRef(initialPage);
  const didRestoreRef = useRef(false);
  initialPageRef.current = initialPage;
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [page, setPage] = useState(initialPage);
  const [scale, setScale] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [outline, setOutline] = useState<ReaderOutlineItem[]>([]);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<ReaderSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState({ loaded: 0, total: 0 });
  const [searchError, setSearchError] = useState(false);
  const [visiblePages, setVisiblePages] = useState<Set<number>>(
    () => new Set([initialPage]),
  );

  const numPages = doc?.numPages ?? 0;
  const bookmarked = bookmarkedPages.includes(page);

  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    setStatus('loading');
    setDoc(null);
    setPageSize({ width: 0, height: 0 });
    setOutline([]);
    setHits([]);
    setQuery('');
    setPanel(null);
    didRestoreRef.current = false;

    const app = requireReaderPluginApp();
    void openPdfFromVault(path, relativePath =>
      app.getVault().adapter.readFile(relativePath),
    )
      .then(async next => {
        if (cancelled) {
          await next.destroy();
          return;
        }
        loaded = next;
        const first = await next.getPage(1);
        if (cancelled) {
          await next.destroy();
          return;
        }
        const viewport = first.getViewport({ scale: 1 });
        setDoc(next);
        setPageSize({ width: viewport.width, height: viewport.height });
        setPage(clampPage(initialPageRef.current, next.numPages));
        setStatus('ready');
        setOutline(await flattenPdfOutline(next));
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
      void loaded?.destroy();
    };
  }, [path]);

  const measureFitScale = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller || pageSize.width <= 0) return 1;
    const width = Math.max(scroller.clientWidth - 24, 160);
    return Math.min(Math.max(width / pageSize.width, 0.4), 3);
  }, [pageSize.width]);

  useEffect(() => {
    if (!fitWidth || status !== 'ready') return;
    const apply = () => setScale(measureFitScale());
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [fitWidth, measureFitScale, status]);

  const jumpTo = useCallback(
    (nextPage: number) => {
      const safe = clampPage(nextPage, numPages || 1);
      setPage(safe);
      onPageChange(safe);
      const node = pageRefs.current.get(safe);
      node?.scrollIntoView({ block: 'start' });
    },
    [numPages, onPageChange],
  );

  useEffect(() => {
    if (status !== 'ready' || didRestoreRef.current) return;
    didRestoreRef.current = true;
    jumpTo(initialPageRef.current);
  }, [jumpTo, status]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || status !== 'ready') return;

    const observer = new IntersectionObserver(
      entries => {
        setVisiblePages(prev => {
          const next = new Set(prev);
          for (const entry of entries) {
            const pageNumber = Number(
              (entry.target as HTMLElement).dataset.page,
            );
            if (!pageNumber) continue;
            if (entry.isIntersecting) next.add(pageNumber);
            else next.delete(pageNumber);
          }
          return next;
        });

        const visible = entries
          .filter(entry => entry.isIntersecting)
          .map(entry => ({
            page: Number((entry.target as HTMLElement).dataset.page),
            ratio: entry.intersectionRatio,
          }))
          .filter(item => item.page > 0)
          .sort((a, b) => b.ratio - a.ratio);
        if (visible[0]) {
          setPage(visible[0].page);
          onPageChange(visible[0].page);
        }
      },
      { root: scroller, threshold: [0.25, 0.5, 0.75] },
    );

    for (const node of pageRefs.current.values()) observer.observe(node);
    return () => observer.disconnect();
  }, [doc, onPageChange, status]);

  useEffect(() => {
    if (!doc || !query.trim()) {
      setHits([]);
      setSearching(false);
      setSearchError(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setSearchError(false);
    setSearchProgress({ loaded: 0, total: doc.numPages });
    void searchPdfText(doc, query, {
      isCancelled: () => cancelled,
      onProgress: (loaded, total) => {
        if (!cancelled) setSearchProgress({ loaded, total });
      },
    })
      .then(next => {
        if (!cancelled) setHits(next);
      })
      .catch(() => {
        if (!cancelled) {
          setHits([]);
          setSearchError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [doc, query]);

  const pageLabel = useMemo(
    () =>
      formatReaderText(t(locale('pageOf')), {
        page,
        total: numPages || 1,
      }),
    [locale, numPages, page, t],
  );

  if (status === 'loading') {
    return (
      <div className="reader-pane" role="status">
        <p className="reader-status">{t(locale('loadingDoc'))}</p>
      </div>
    );
  }

  if (status === 'error' || !doc) {
    return (
      <div className="reader-pane" role="alert">
        <button type="button" className="reader-text-btn" onClick={onBack}>
          {t(locale('back'))}
        </button>
        <p className="reader-status">{t(locale('loadFailed'))}</p>
      </div>
    );
  }

  return (
    <div className="reader-pane">
      <header className="reader-toolbar">
        <button
          type="button"
          className="reader-icon-btn"
          onClick={onBack}
          aria-label={t(locale('back'))}
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <div className="reader-toolbar-title" title={title}>
          {title}
        </div>
        <div className="reader-toolbar-nav">
          <button
            type="button"
            className="reader-icon-btn"
            disabled={page <= 1}
            aria-label={t(locale('prevPage'))}
            onClick={() => jumpTo(page - 1)}
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <label className="reader-page-jump">
            <span className="reader-sr-only">{t(locale('jumpPage'))}</span>
            <input
              type="number"
              min={1}
              max={numPages}
              value={page}
              onChange={event => jumpTo(Number(event.target.value))}
            />
            <span>{pageLabel}</span>
          </label>
          <button
            type="button"
            className="reader-icon-btn"
            disabled={page >= numPages}
            aria-label={t(locale('nextPage'))}
            onClick={() => jumpTo(page + 1)}
          >
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
        <div className="reader-toolbar-actions">
          <button
            type="button"
            className="reader-icon-btn"
            aria-label={t(locale('zoomOut'))}
            onClick={() => {
              setFitWidth(false);
              setScale(value =>
                Math.max(0.4, Number((value - 0.1).toFixed(2))),
              );
            }}
          >
            <ZoomOut size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            aria-label={t(locale('zoomIn'))}
            onClick={() => {
              setFitWidth(false);
              setScale(value => Math.min(3, Number((value + 0.1).toFixed(2))));
            }}
          >
            <ZoomIn size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="reader-text-btn"
            onClick={() => setFitWidth(true)}
          >
            {t(locale('fitWidth'))}
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            aria-pressed={panel === 'outline'}
            aria-label={t(locale('outline'))}
            onClick={() =>
              setPanel(current => (current === 'outline' ? null : 'outline'))
            }
          >
            <List size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            aria-pressed={panel === 'search'}
            aria-label={t(locale('search'))}
            onClick={() =>
              setPanel(current => (current === 'search' ? null : 'search'))
            }
          >
            <Search size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            aria-pressed={bookmarked}
            aria-label={t(locale(bookmarked ? 'unbookmark' : 'bookmark'))}
            onClick={() => onToggleBookmark(page)}
          >
            {bookmarked ? (
              <BookmarkCheck size={16} aria-hidden />
            ) : (
              <Bookmark size={16} aria-hidden />
            )}
          </button>
          <button
            type="button"
            className="reader-text-btn"
            aria-pressed={panel === 'bookmarks'}
            onClick={() =>
              setPanel(current =>
                current === 'bookmarks' ? null : 'bookmarks',
              )
            }
          >
            {t(locale('bookmarks'))}
          </button>
        </div>
      </header>

      <div className="reader-body">
        <div ref={scrollerRef} className="reader-scroller">
          {Array.from({ length: numPages }, (_, index) => {
            const pageNumber = index + 1;
            const shouldRender =
              visiblePages.has(pageNumber) || Math.abs(pageNumber - page) <= 1;
            return (
              <div
                key={pageNumber}
                className="reader-page"
                data-page={pageNumber}
                ref={node => {
                  if (node) pageRefs.current.set(pageNumber, node);
                  else pageRefs.current.delete(pageNumber);
                }}
                style={{
                  width: Math.ceil(pageSize.width * scale),
                  minHeight: Math.ceil(pageSize.height * scale),
                }}
              >
                <PdfLazyPage
                  doc={doc}
                  pageNumber={pageNumber}
                  scale={scale}
                  active={shouldRender}
                />
              </div>
            );
          })}
        </div>

        {panel ? (
          <aside className="reader-side">
            <div className="reader-side-head">
              <strong>
                {panel === 'outline'
                  ? t(locale('outline'))
                  : panel === 'search'
                    ? t(locale('search'))
                    : t(locale('bookmarks'))}
              </strong>
              <button
                type="button"
                className="reader-text-btn"
                onClick={() => setPanel(null)}
              >
                {t(locale('closePanel'))}
              </button>
            </div>
            {panel === 'outline' ? (
              outline.length === 0 ? (
                <p className="reader-status">{t(locale('outlineEmpty'))}</p>
              ) : (
                <ul className="reader-side-list">
                  {outline.map((item, index) => (
                    <li key={`${item.title}-${index}`}>
                      <button
                        type="button"
                        className="reader-side-item"
                        style={{ paddingLeft: `${0.6 + item.depth * 0.75}rem` }}
                        disabled={!item.page}
                        onClick={() => item.page && jumpTo(item.page)}
                      >
                        <span>{item.title}</span>
                        {item.page ? <em>{item.page}</em> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
            {panel === 'search' ? (
              <div className="reader-search">
                <input
                  value={query}
                  placeholder={t(locale('searchPlaceholder'))}
                  onChange={event => setQuery(event.target.value)}
                />
                {searching ? (
                  <p className="reader-status">
                    {formatReaderText(t(locale('searching')), searchProgress)}
                  </p>
                ) : null}
                {searchError ? (
                  <p className="reader-status">{t(locale('searchFailed'))}</p>
                ) : null}
                {!searching &&
                query.trim() &&
                hits.length === 0 &&
                !searchError ? (
                  <p className="reader-status">{t(locale('searchEmpty'))}</p>
                ) : null}
                <ul className="reader-side-list">
                  {hits.map(hit => (
                    <li key={`${hit.page}-${hit.snippet}`}>
                      <button
                        type="button"
                        className="reader-side-item"
                        onClick={() => jumpTo(hit.page)}
                      >
                        <span>{hit.snippet}</span>
                        <em>{hit.page}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {panel === 'bookmarks' ? (
              bookmarkedPages.length === 0 ? (
                <p className="reader-status">{t(locale('bookmarkEmpty'))}</p>
              ) : (
                <ul className="reader-side-list">
                  {bookmarkedPages.map(bookmarkPage => (
                    <li key={bookmarkPage}>
                      <button
                        type="button"
                        className="reader-side-item"
                        onClick={() => {
                          onJumpBookmark(bookmarkPage);
                          jumpTo(bookmarkPage);
                        }}
                      >
                        <span>
                          {formatReaderText(t(locale('bookmarkPage')), {
                            page: bookmarkPage,
                          })}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
