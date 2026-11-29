import { useEffect, useMemo, useState } from 'react';
import { api, message } from '../services/api';
import { useWorkspace } from '../stores/workspace';
import type { Analysis, Mode } from '../types';

export function useApi<T>(path: string | null, revision = 0) {
  const [state, set] = useState<{ data: T | null; loading: boolean; error: string | null }>({ data: null, loading: Boolean(path), error: null });
  useEffect(() => {
    if (!path) return;
    const abort = new AbortController();
    set({ data: null, loading: true, error: null });
    void api<T>(path, { signal: abort.signal }).then((data) => set({ data, loading: false, error: null })).catch((error: unknown) => {
      if (!abort.signal.aborted) set({ data: null, loading: false, error: message(error) });
    });
    return () => abort.abort();
  }, [path, revision]);
  return path ? state : { data: null, loading: false, error: null };
}

export function useAnalysis(mode: Mode) {
  const squad = useWorkspace((state) => state.squad);
  const tactics = useWorkspace((state) => state.tactics?.[mode]);
  const gameplay = useWorkspace((state) => state.gameplay);
  const input = useMemo(() => squad && tactics && { squad, tactics, mode, gameplay_id: gameplay }, [squad, tactics, mode, gameplay]);
  const [state, set] = useState<{ data: Analysis | null; loading: boolean; error: string | null }>({ data: null, loading: true, error: null });
  useEffect(() => {
    if (!input) return;
    const abort = new AbortController();
    set((current) => ({ ...current, loading: true, error: null }));
    const timer = setTimeout(() => {
      void api<Analysis>('/analysis', { method: 'POST', body: input, signal: abort.signal }).then((data) => set({ data, loading: false, error: null }))
        .catch((error: unknown) => { if (!abort.signal.aborted) set({ data: null, loading: false, error: message(error) }); });
    }, 160);
    return () => { abort.abort(); clearTimeout(timer); };
  }, [input]);
  return state;
}
