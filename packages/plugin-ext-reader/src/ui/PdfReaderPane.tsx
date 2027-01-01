import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { clampPage, formatReaderText } from '../format';
import { flattenPdfOutline, type ReaderOutlineItem } from '../outline';
import { openPdfFromVault } from '../pdfEngine';
import { requireReaderPluginApp } from '../pluginApp';
import {
  clampReaderFitScale,
  clampReaderScale,
  isReaderTap,
  parsePageDraft,
  pinchDistance,
  readerSwipeDirection,
  readerTapZone,
} from '../readerGestures';
import type { ReaderReadingMode } from '../readerData';
import { searchPdfText, type ReaderSearchHit } from '../search';
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  List,
  Maximize,
  Moon,
  MoreHorizontal,
  RectangleVertical,
  Rows3,
  Search,
  ZoomIn,
  ZoomOut,
} from './icons';
import { PdfLazyPage } from './PdfPageCanvas';
import { useReaderNarrow } from './useReaderNarrow';

type Panel = 'outline' | 'search' | 'bookmarks' | null;

export type PdfReaderPaneProps = {
  path: string;
  title: string;
  initialPage: number;
  bookmarkedPages: number[];
  invertPages: boolean;
  readingMode: ReaderReadingMode;
  t: (key: string) => string;
  locale: (key: string) => string;
  onBack: () => void;
  onPageChange: (page: number) => void;
  onToggleBookmark: (page: number) => void;
  onJumpBookmark: (page: number) => void;
  onToggleInvert: () => void;
  onReadingModeChange: (mode: ReaderReadingMode) => void;
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function PdfReaderPane({
  path,
  title,
  initialPage,
  bookmarkedPages,
  invertPages,
  readingMode,
  t,
  locale,
  onBack,
  onPageChange,
  onToggleBookmark,
  onJumpBookmark,
  onToggleInvert,
  onReadingModeChange,
}: PdfReaderPaneProps) {
  const pageMode = readingMode === 'page';
  const narrow = useReaderNarrow();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const initialPageRef = useRef(initialPage);
  const didRestoreRef = useRef(false);
  const scaleRef = useRef(1);
  const pageRef = useRef(initialPage);
  const hitsRef = useRef<ReaderSearchHit[]>([]);
  const currentHitRef = useRef(-1);
  const readingModeRef = useRef(readingMode);
  initialPageRef.current = initialPage;
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [loadNonce, setLoadNonce] = useState(0);
  const [loadProgress, setLoadProgress] = useState({ loaded: 0, total: 0 });
  const [pageMetrics, setPageMetrics] = useState<
    Record<number, { width: number; height: number }>
  >({});
  const [page, setPage] = useState(initialPage);
  const [pageDraft, setPageDraft] = useState(String(initialPage));
  const [scale, setScale] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [outline, setOutline] = useState<ReaderOutlineItem[]>([]);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<ReaderSearchHit[]>([]);
  const [currentHit, setCurrentHit] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState({ loaded: 0, total: 0 });
  const [searchError, setSearchError] = useState(false);
  const [visiblePages, setVisiblePages] = useState<Set<number>>(
    () => new Set([initialPage]),
  );

  const numPages = doc?.numPages ?? 0;
  const bookmarked = bookmarkedPages.includes(page);
  scaleRef.current = scale;
  pageRef.current = page;
  hitsRef.current = hits;
  currentHitRef.current = currentHit;

  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    setStatus('loading');
    setDoc(null);
    setPageSize({ width: 0, height: 0 });
    setPageMetrics({});
    setLoadProgress({ loaded: 0, total: 0 });
    setOutline([]);
    setHits([]);
    setQuery('');
    setCurrentHit(-1);
    setPanel(null);
    setMoreOpen(false);
    setImmersive(false);
    didRestoreRef.current = false;

    const app = requireReaderPluginApp();
    void openPdfFromVault(
      path,
      relativePath => app.getVault().adapter.readFile(relativePath),
      {
        onProgress: (loaded, total) => {
          if (!cancelled) setLoadProgress({ loaded, total });
        },
      },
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
        setPageMetrics({
          1: { width: viewport.width, height: viewport.height },
        });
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
  }, [loadNonce, path]);

  const measureFitScale = useCallback(() => {
    const scroller = scrollerRef.current;
    const box = pageMode ? (pageMetrics[page] ?? pageSize) : pageSize;
    if (!scroller || box.width <= 0) return 1;
    const style = window.getComputedStyle(scroller);
    const padX =
      (Number.parseFloat(style.paddingLeft) || 0) +
      (Number.parseFloat(style.paddingRight) || 0);
    const padY =
      (Number.parseFloat(style.paddingTop) || 0) +
      (Number.parseFloat(style.paddingBottom) || 0);
    const width = Math.max(scroller.clientWidth - padX, 1);
    if (!pageMode) return clampReaderScale(width / box.width);
    const height = Math.max(scroller.clientHeight - padY, 1);
    const byHeight = box.height > 0 ? height / box.height : width / box.width;
    return clampReaderFitScale(Math.min(width / box.width, byHeight));
  }, [page, pageMetrics, pageMode, pageSize]);

  useEffect(() => {
    if (!fitWidth || status !== 'ready') return;
    const apply = () => setScale(measureFitScale());
    apply();
    window.addEventListener('resize', apply);
    const scroller = scrollerRef.current;
    const observer =
      scroller && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(apply)
        : null;
    if (scroller && observer) observer.observe(scroller);
    return () => {
      window.removeEventListener('resize', apply);
      observer?.disconnect();
    };
  }, [fitWidth, measureFitScale, status]);

  const jumpTo = useCallback(
    (nextPage: number) => {
      const safe = clampPage(nextPage, numPages || 1);
      setPage(safe);
      setPageDraft(String(safe));
      onPageChange(safe);
      if (pageMode) {
        scrollerRef.current?.scrollTo?.({ left: 0, top: 0 });
        return;
      }
      const node = pageRefs.current.get(safe);
      if (node && typeof node.scrollIntoView === 'function') {
        node.scrollIntoView({ block: 'start' });
      }
    },
    [numPages, onPageChange, pageMode],
  );

  const goHit = useCallback(
    (delta: number) => {
      const list = hitsRef.current;
      if (list.length === 0) return;
      const current = currentHitRef.current;
      const next =
        current < 0
          ? delta >= 0
            ? 0
            : list.length - 1
          : (current + delta + list.length) % list.length;
      const hit = list[next];
      if (!hit) return;
      setCurrentHit(next);
      jumpTo(hit.page);
    },
    [jumpTo],
  );

  const zoomBy = useCallback(
    (delta: number) => {
      setFitWidth(false);
      setScale(value =>
        pageMode
          ? clampReaderFitScale(value + delta)
          : clampReaderScale(value + delta),
      );
    },
    [pageMode],
  );

  const commitPageDraft = useCallback(() => {
    const parsed = parsePageDraft(pageDraft, numPages || 1);
    if (parsed == null) {
      setPageDraft(String(pageRef.current));
      return;
    }
    jumpTo(parsed);
  }, [jumpTo, numPages, pageDraft]);

  useEffect(() => {
    setPageDraft(String(page));
  }, [page]);

  useEffect(() => {
    if (status !== 'ready' || didRestoreRef.current) return;
    didRestoreRef.current = true;
    jumpTo(initialPageRef.current);
  }, [jumpTo, status]);

  useEffect(() => {
    if (readingModeRef.current === readingMode) return;
    readingModeRef.current = readingMode;
    setFitWidth(true);
    if (status !== 'ready' || !didRestoreRef.current) return;
    jumpTo(pageRef.current);
  }, [jumpTo, readingMode, status]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || status !== 'ready' || pageMode) return;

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
  }, [doc, onPageChange, pageMode, status]);

  useEffect(() => {
    if (!doc || !query.trim()) {
      setHits([]);
      setCurrentHit(-1);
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
        if (cancelled) return;
        setHits(next);
        setCurrentHit(next.length > 0 ? 0 : -1);
      })
      .catch(() => {
        if (!cancelled) {
          setHits([]);
          setCurrentHit(-1);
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

  useEffect(() => {
    if (panel !== 'search') return;
    searchInputRef.current?.focus();
  }, [panel]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || status !== 'ready') return;

    let startDist = 0;
    let startScale = 1;
    let pinching = false;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const a = event.touches[0];
      const b = event.touches[1];
      if (!a || !b) return;
      pinching = true;
      startDist = pinchDistance(a, b);
      startScale = scaleRef.current;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!pinching || event.touches.length !== 2) return;
      const a = event.touches[0];
      const b = event.touches[1];
      if (!a || !b || startDist <= 0) return;
      event.preventDefault();
      setFitWidth(false);
      const nextScale = startScale * (pinchDistance(a, b) / startDist);
      setScale(
        pageMode ? clampReaderFitScale(nextScale) : clampReaderScale(nextScale),
      );
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinching = false;
    };

    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: false });
    scroller.addEventListener('touchend', onTouchEnd);
    scroller.addEventListener('touchcancel', onTouchEnd);
    return () => {
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [pageMode, status]);

  useEffect(() => {
    if (status !== 'ready') return;

    const onKeyDown = (event: KeyboardEvent) => {
      const typing = isTypingTarget(event.target);
      const meta = event.metaKey || event.ctrlKey;

      if (meta && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setImmersive(false);
        setMoreOpen(false);
        setPanel('search');
        return;
      }

      if (event.key === 'Escape') {
        if (moreOpen) {
          setMoreOpen(false);
          return;
        }
        if (panel) {
          setPanel(null);
          return;
        }
        if (immersive) setImmersive(false);
        return;
      }

      if (typing) return;

      if (event.key === 'F3') {
        event.preventDefault();
        goHit(event.shiftKey ? -1 : 1);
        return;
      }
      if (pageMode && event.key === ' ') {
        event.preventDefault();
        jumpTo(pageRef.current + (event.shiftKey ? -1 : 1));
        return;
      }
      if (
        event.key === 'ArrowLeft' ||
        event.key === 'PageUp' ||
        (pageMode && event.key === 'ArrowUp')
      ) {
        event.preventDefault();
        jumpTo(pageRef.current - 1);
        return;
      }
      if (
        event.key === 'ArrowRight' ||
        event.key === 'PageDown' ||
        (pageMode && event.key === 'ArrowDown')
      ) {
        event.preventDefault();
        jumpTo(pageRef.current + 1);
        return;
      }
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        zoomBy(0.1);
        return;
      }
      if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        zoomBy(-0.1);
        return;
      }
      if (event.key === '0') {
        event.preventDefault();
        setFitWidth(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goHit, immersive, jumpTo, moreOpen, pageMode, panel, status, zoomBy]);

  const tapRef = useRef<{
    x: number;
    y: number;
    at: number;
    moved: boolean;
  } | null>(null);

  const onScrollerPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    tapRef.current = {
      x: event.clientX,
      y: event.clientY,
      at: Date.now(),
      moved: false,
    };
  };

  const onScrollerPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const tap = tapRef.current;
    if (!tap) return;
    if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 10) {
      tap.moved = true;
    }
  };

  const scrollerCanPan = () => {
    const scroller = scrollerRef.current;
    if (!scroller) return false;
    return (
      scroller.scrollWidth > scroller.clientWidth + 4 ||
      scroller.scrollHeight > scroller.clientHeight + 4
    );
  };

  const onScrollerPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const tap = tapRef.current;
    tapRef.current = null;
    if (!tap) return;
    const selected = window.getSelection()?.toString() ?? '';
    if (selected) return;
    if (panel || moreOpen) return;

    if (pageMode) {
      const swipe = readerSwipeDirection({
        startX: tap.x,
        startY: tap.y,
        endX: event.clientX,
        endY: event.clientY,
        elapsedMs: Date.now() - tap.at,
      });
      if (swipe && !scrollerCanPan()) {
        jumpTo(pageRef.current + (swipe === 'next' ? 1 : -1));
        return;
      }
    }

    if (
      !isReaderTap({
        startX: tap.x,
        startY: tap.y,
        endX: event.clientX,
        endY: event.clientY,
        elapsedMs: Date.now() - tap.at,
        moved: tap.moved,
      })
    ) {
      return;
    }

    if (pageMode && narrow) {
      const scroller = scrollerRef.current;
      const rect = scroller?.getBoundingClientRect();
      const zone = readerTapZone(
        event.clientX,
        rect?.left ?? 0,
        rect?.width ?? 0,
      );
      if (zone === 'prev') {
        jumpTo(pageRef.current - 1);
        return;
      }
      if (zone === 'next') {
        jumpTo(pageRef.current + 1);
        return;
      }
    }

    if (!narrow) return;
    setImmersive(value => !value);
  };

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || status !== 'ready' || !pageMode) return;

    let lockedUntil = 0;
    const onWheel = (event: WheelEvent) => {
      if (panel || moreOpen) return;
      if (scrollerCanPan()) return;
      if (Math.abs(event.deltaY) < 8 && Math.abs(event.deltaX) < 8) return;
      event.preventDefault();
      const now = Date.now();
      if (now < lockedUntil) return;
      lockedUntil = now + 220;
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      jumpTo(pageRef.current + (delta > 0 ? 1 : -1));
    };

    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [jumpTo, moreOpen, pageMode, panel, status]);

  const pageLabel = useMemo(
    () =>
      formatReaderText(t(locale('pageOf')), {
        page,
        total: numPages || 1,
      }),
    [locale, numPages, page, t],
  );

  const hitLabel = useMemo(() => {
    if (hits.length === 0) return '';
    return formatReaderText(t(locale('hitOf')), {
      current: Math.max(currentHit, 0) + 1,
      total: hits.length,
    });
  }, [currentHit, hits.length, locale, t]);

  const openPanel = (next: Panel) => {
    setMoreOpen(false);
    setImmersive(false);
    setPanel(current => (current === next ? null : next));
  };

  const rememberPageSize = useCallback(
    (pageNumber: number, width: number, height: number) => {
      setPageMetrics(prev => {
        const current = prev[pageNumber];
        if (current && current.width === width && current.height === height) {
          return prev;
        }
        return { ...prev, [pageNumber]: { width, height } };
      });
    },
    [],
  );
  const activeHit = currentHit >= 0 ? hits[currentHit] : null;
  const loadPercent =
    loadProgress.total > 0
      ? Math.min(
          100,
          Math.round((loadProgress.loaded / loadProgress.total) * 100),
        )
      : 0;

  if (status === 'loading') {
    return (
      <div className="reader-pane" role="status">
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
        </header>
        <div className="reader-loading">
          <div className="reader-page-skeleton" />
          <p className="reader-status">{t(locale('loadingDoc'))}</p>
          {loadProgress.total > 0 ? (
            <p className="reader-status">
              {formatReaderText(t(locale('loadingProgress')), {
                percent: loadPercent,
              })}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  if (status === 'error' || !doc) {
    return (
      <div className="reader-pane" role="alert">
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
        </header>
        <p className="reader-status">{t(locale('loadFailed'))}</p>
        <div className="reader-error-actions">
          <button
            type="button"
            className="reader-text-btn"
            onClick={() => setLoadNonce(value => value + 1)}
          >
            {t(locale('retry'))}
          </button>
        </div>
      </div>
    );
  }

  const pageJump = (
    <label className="reader-page-jump">
      <span className="reader-sr-only">{t(locale('jumpPage'))}</span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={t(locale('jumpPage'))}
        value={pageDraft}
        onChange={event => setPageDraft(event.target.value)}
        onBlur={commitPageDraft}
        onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commitPageDraft();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') {
            setPageDraft(String(page));
            event.currentTarget.blur();
          }
        }}
      />
      <span>{pageLabel}</span>
    </label>
  );

  const sidePanel = panel ? (
    <aside
      className={narrow ? 'reader-side reader-side--sheet' : 'reader-side'}
    >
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
                  className={
                    item.page === page
                      ? 'reader-side-item reader-side-item--active'
                      : 'reader-side-item'
                  }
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
            ref={searchInputRef}
            value={query}
            placeholder={t(locale('searchPlaceholder'))}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                goHit(event.shiftKey ? -1 : 1);
              }
            }}
          />
          {hits.length > 0 ? (
            <div className="reader-hit-nav">
              <button
                type="button"
                className="reader-icon-btn"
                aria-label={t(locale('prevHit'))}
                onClick={() => goHit(-1)}
              >
                <ChevronUp size={16} aria-hidden />
              </button>
              <span>{hitLabel}</span>
              <button
                type="button"
                className="reader-icon-btn"
                aria-label={t(locale('nextHit'))}
                onClick={() => goHit(1)}
              >
                <ChevronDown size={16} aria-hidden />
              </button>
            </div>
          ) : null}
          {searching ? (
            <p className="reader-status">
              {formatReaderText(t(locale('searching')), searchProgress)}
            </p>
          ) : null}
          {searchError ? (
            <p className="reader-status">{t(locale('searchFailed'))}</p>
          ) : null}
          {!searching && query.trim() && hits.length === 0 && !searchError ? (
            <p className="reader-status">{t(locale('searchEmpty'))}</p>
          ) : null}
          <ul className="reader-side-list">
            {hits.map((hit, index) => (
              <li key={`${hit.page}-${hit.occurrence}-${hit.snippet}`}>
                <button
                  type="button"
                  className={
                    index === currentHit
                      ? 'reader-side-item reader-side-item--active'
                      : 'reader-side-item'
                  }
                  onClick={() => {
                    setCurrentHit(index);
                    jumpTo(hit.page);
                  }}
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
  ) : null;

  return (
    <div
      className={[
        'reader-pane',
        narrow ? 'reader-pane--narrow' : '',
        immersive ? 'reader-pane--immersive' : '',
        invertPages ? 'reader-pane--invert' : '',
        pageMode ? 'reader-pane--page' : '',
        pageMode && !fitWidth ? 'reader-pane--page-zoomed' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {immersive ? null : (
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
            {narrow ? null : (
              <button
                type="button"
                className="reader-icon-btn"
                disabled={page <= 1}
                aria-label={t(locale('prevPage'))}
                onClick={() => jumpTo(page - 1)}
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
            )}
            {pageJump}
            {narrow ? null : (
              <button
                type="button"
                className="reader-icon-btn"
                disabled={page >= numPages}
                aria-label={t(locale('nextPage'))}
                onClick={() => jumpTo(page + 1)}
              >
                <ChevronRight size={16} aria-hidden />
              </button>
            )}
          </div>
          {narrow ? (
            <button
              type="button"
              className="reader-icon-btn"
              aria-label={t(locale('more'))}
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(value => !value)}
            >
              <MoreHorizontal size={16} aria-hidden />
            </button>
          ) : (
            <div className="reader-toolbar-actions">
              <button
                type="button"
                className="reader-icon-btn"
                aria-label={t(locale('zoomOut'))}
                onClick={() => zoomBy(-0.1)}
              >
                <ZoomOut size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="reader-icon-btn"
                aria-label={t(locale('zoomIn'))}
                onClick={() => zoomBy(0.1)}
              >
                <ZoomIn size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="reader-text-btn"
                onClick={() => setFitWidth(true)}
              >
                {t(locale(pageMode ? 'fitPage' : 'fitWidth'))}
              </button>
              <button
                type="button"
                className="reader-icon-btn"
                aria-pressed={pageMode}
                aria-label={t(locale(pageMode ? 'scrollMode' : 'pageMode'))}
                onClick={() =>
                  onReadingModeChange(pageMode ? 'scroll' : 'page')
                }
              >
                {pageMode ? (
                  <Rows3 size={16} aria-hidden />
                ) : (
                  <RectangleVertical size={16} aria-hidden />
                )}
              </button>
              <button
                type="button"
                className="reader-icon-btn"
                aria-pressed={panel === 'outline'}
                aria-label={t(locale('outline'))}
                onClick={() => openPanel('outline')}
              >
                <List size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="reader-icon-btn"
                aria-pressed={panel === 'search'}
                aria-label={t(locale('search'))}
                onClick={() => openPanel('search')}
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
                onClick={() => openPanel('bookmarks')}
              >
                {t(locale('bookmarks'))}
              </button>
              <button
                type="button"
                className="reader-icon-btn"
                aria-pressed={invertPages}
                aria-label={t(locale(invertPages ? 'dayPages' : 'nightPages'))}
                onClick={onToggleInvert}
              >
                <Moon size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="reader-icon-btn"
                aria-label={t(locale('immersive'))}
                onClick={() => setImmersive(true)}
              >
                <Maximize size={16} aria-hidden />
              </button>
            </div>
          )}
        </header>
      )}

      <div className="reader-body">
        <div
          ref={scrollerRef}
          className={
            pageMode
              ? 'reader-scroller reader-scroller--page'
              : 'reader-scroller'
          }
          onPointerDown={onScrollerPointerDown}
          onPointerMove={onScrollerPointerMove}
          onPointerUp={onScrollerPointerUp}
        >
          {pageMode ? (
            <div className="reader-page-stage">
              <div className="reader-page" data-page={page}>
                <PdfLazyPage
                  doc={doc}
                  pageNumber={page}
                  scale={scale}
                  active
                  query={query}
                  currentOccurrence={
                    activeHit?.page === page ? activeHit.occurrence : null
                  }
                  placeholderWidth={Math.ceil(
                    (pageMetrics[page] ?? pageSize).width * scale,
                  )}
                  placeholderHeight={Math.ceil(
                    (pageMetrics[page] ?? pageSize).height * scale,
                  )}
                  onMetrics={rememberPageSize}
                />
              </div>
            </div>
          ) : (
            Array.from({ length: numPages }, (_, index) => {
              const pageNumber = index + 1;
              const shouldRender =
                visiblePages.has(pageNumber) ||
                Math.abs(pageNumber - page) <= 1;
              const box = pageMetrics[pageNumber] ?? pageSize;
              return (
                <div
                  key={pageNumber}
                  className="reader-page"
                  data-page={pageNumber}
                  ref={node => {
                    if (node) pageRefs.current.set(pageNumber, node);
                    else pageRefs.current.delete(pageNumber);
                  }}
                >
                  <PdfLazyPage
                    doc={doc}
                    pageNumber={pageNumber}
                    scale={scale}
                    active={shouldRender}
                    query={query}
                    currentOccurrence={
                      activeHit?.page === pageNumber
                        ? activeHit.occurrence
                        : null
                    }
                    placeholderWidth={Math.ceil(box.width * scale)}
                    placeholderHeight={Math.ceil(box.height * scale)}
                    onMetrics={rememberPageSize}
                  />
                </div>
              );
            })
          )}
        </div>

        {narrow && panel ? (
          <button
            type="button"
            className="reader-sheet-backdrop"
            aria-label={t(locale('closePanel'))}
            onClick={() => setPanel(null)}
          />
        ) : null}
        {sidePanel}

        {narrow && moreOpen ? (
          <>
            <button
              type="button"
              className="reader-sheet-backdrop"
              aria-label={t(locale('closePanel'))}
              onClick={() => setMoreOpen(false)}
            />
            <div className="reader-more-sheet" role="dialog">
              <div className="reader-side-head">
                <strong>{t(locale('more'))}</strong>
                <button
                  type="button"
                  className="reader-text-btn"
                  onClick={() => setMoreOpen(false)}
                >
                  {t(locale('closePanel'))}
                </button>
              </div>
              <div className="reader-more-actions">
                <button
                  type="button"
                  className="reader-more-item"
                  onClick={() => zoomBy(-0.1)}
                >
                  {t(locale('zoomOut'))}
                </button>
                <button
                  type="button"
                  className="reader-more-item"
                  onClick={() => zoomBy(0.1)}
                >
                  {t(locale('zoomIn'))}
                </button>
                <button
                  type="button"
                  className="reader-more-item"
                  onClick={() => {
                    setFitWidth(true);
                    setMoreOpen(false);
                  }}
                >
                  {t(locale(pageMode ? 'fitPage' : 'fitWidth'))}
                </button>
                <button
                  type="button"
                  className="reader-more-item"
                  onClick={() => {
                    onReadingModeChange(pageMode ? 'scroll' : 'page');
                    setMoreOpen(false);
                  }}
                >
                  {t(locale(pageMode ? 'scrollMode' : 'pageMode'))}
                </button>
                <button
                  type="button"
                  className="reader-more-item"
                  onClick={() => openPanel('bookmarks')}
                >
                  {t(locale('bookmarks'))}
                </button>
                <button
                  type="button"
                  className="reader-more-item"
                  onClick={() => {
                    onToggleInvert();
                    setMoreOpen(false);
                  }}
                >
                  {t(locale(invertPages ? 'dayPages' : 'nightPages'))}
                </button>
                <button
                  type="button"
                  className="reader-more-item"
                  onClick={() => {
                    setMoreOpen(false);
                    setImmersive(true);
                  }}
                >
                  {t(locale('immersive'))}
                </button>
              </div>
            </div>
          </>
        ) : null}
      </div>

      {narrow && !immersive ? (
        <nav className="reader-bottom-bar" aria-label={t(locale('title'))}>
          <button
            type="button"
            className="reader-icon-btn"
            disabled={page <= 1}
            aria-label={t(locale('prevPage'))}
            onClick={() => jumpTo(page - 1)}
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            aria-pressed={panel === 'outline'}
            aria-label={t(locale('outline'))}
            onClick={() => openPanel('outline')}
          >
            <List size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            aria-pressed={panel === 'search'}
            aria-label={t(locale('search'))}
            onClick={() => openPanel('search')}
          >
            <Search size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            aria-pressed={bookmarked}
            aria-label={t(locale(bookmarked ? 'unbookmark' : 'bookmark'))}
            onClick={() => onToggleBookmark(page)}
          >
            {bookmarked ? (
              <BookmarkCheck size={18} aria-hidden />
            ) : (
              <Bookmark size={18} aria-hidden />
            )}
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            disabled={page >= numPages}
            aria-label={t(locale('nextPage'))}
            onClick={() => jumpTo(page + 1)}
          >
            <ChevronRight size={18} aria-hidden />
          </button>
        </nav>
      ) : null}

      {immersive ? (
        <button
          type="button"
          className="reader-immersive-exit"
          onClick={() => setImmersive(false)}
        >
          {t(locale('showChrome'))}
        </button>
      ) : null}
    </div>
  );
}
