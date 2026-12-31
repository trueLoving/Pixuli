import { useEffect, useState } from 'react';
import { requireReaderPluginApp } from '../pluginApp';

const NARROW_QUERY = '(max-width: 720px)';

function readNarrow(): boolean {
  try {
    if (requireReaderPluginApp().getPlatform() === 'mobile') return true;
  } catch {
    /* plugin unbound in isolated tests */
  }
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(NARROW_QUERY).matches;
}

export function useReaderNarrow(): boolean {
  const [narrow, setNarrow] = useState(readNarrow);

  useEffect(() => {
    const sync = () => setNarrow(readNarrow());
    sync();
    const mq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia(NARROW_QUERY)
        : null;
    mq?.addEventListener?.('change', sync);
    window.addEventListener('resize', sync);
    return () => {
      mq?.removeEventListener?.('change', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);

  return narrow;
}
