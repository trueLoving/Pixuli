const React = (globalThis as typeof globalThis & { PixuliReact?: any })
  .PixuliReact;

if (!React) {
  throw new Error(
    'PixuliReact is missing; host must call installHostReact() before loading ext.reader',
  );
}

export default React;

export const {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
  useContext,
  useReducer,
  useImperativeHandle,
  useDebugValue,
  useId,
  useSyncExternalStore,
  useDeferredValue,
  useTransition,
  useInsertionEffect,
  createElement,
  Fragment,
  Children,
  cloneElement,
  isValidElement,
  createContext,
  forwardRef,
  memo,
  lazy,
  Suspense,
  StrictMode,
  startTransition,
  version,
  createRef,
} = React;
