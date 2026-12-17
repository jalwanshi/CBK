import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';

export interface PageMetaOverrides {
  title?: string;
  backTo?: string | null;
  backLabel?: string;
  actions?: ReactNode;
  stickyBar?: ReactNode;
}

interface PageLayoutControlValue {
  setOverrides: (meta: PageMetaOverrides | null) => void;
  scrollRef: MutableRefObject<HTMLDivElement | null>;
  saveScroll: (key: string, top: number) => void;
  getSavedScroll: (key: string) => number | undefined;
}

interface PageMetaReadValue {
  overrides: PageMetaOverrides | null;
}

const PageLayoutContext = createContext<PageLayoutControlValue | null>(null);
const PageMetaContext = createContext<PageMetaReadValue | null>(null);

export function PageLayoutProvider({ children }: { children: ReactNode }) {
  const [overrides, setOverridesState] = useState<PageMetaOverrides | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollPositionsRef = useRef<Map<string, number>>(new Map());

  const setOverrides = useCallback((meta: PageMetaOverrides | null) => {
    setOverridesState(meta);
  }, []);

  const saveScroll = useCallback((key: string, top: number) => {
    scrollPositionsRef.current.set(key, top);
  }, []);

  const getSavedScroll = useCallback((key: string) => {
    return scrollPositionsRef.current.get(key);
  }, []);

  // Stable control object: never changes identity when overrides update, so <Page> callers never loop
  const controlValue = useMemo(
    () => ({
      setOverrides,
      scrollRef,
      saveScroll,
      getSavedScroll,
    }),
    [setOverrides, saveScroll, getSavedScroll],
  );

  const metaValue = useMemo(() => ({ overrides }), [overrides]);

  return (
    <PageLayoutContext.Provider value={controlValue}>
      <PageMetaContext.Provider value={metaValue}>
        {children}
      </PageMetaContext.Provider>
    </PageLayoutContext.Provider>
  );
}

export function usePageLayout(): PageLayoutControlValue | null {
  return useContext(PageLayoutContext);
}

export function usePageMeta(): PageMetaOverrides | null {
  return useContext(PageMetaContext)?.overrides ?? null;
}

