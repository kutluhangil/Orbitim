import { create } from 'zustand';
import { fetchDsnNow, type DsnSnapshot } from '../services/dsnNow';

interface DsnState {
  snapshot: DsnSnapshot | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  /** Whether live DSN radio beams are drawn in the 3D scene while in Now mode. */
  beamsVisible: boolean;
  toggleBeams: () => void;
  refresh: (signal?: AbortSignal) => Promise<void>;
}

export const useDsnState = create<DsnState>((set) => ({
  snapshot: null,
  status: 'idle',
  error: null,
  beamsVisible: true,
  toggleBeams: () => set((s) => ({ beamsVisible: !s.beamsVisible })),
  refresh: async (signal) => {
    set({ status: 'loading', error: null });
    try {
      const snapshot = await fetchDsnNow(signal);
      if (signal?.aborted) return;
      set({ snapshot, status: 'ready', error: null });
    } catch (cause) {
      if (signal?.aborted || (cause instanceof DOMException && cause.name === 'AbortError')) return;
      set({
        status: 'error',
        error: cause instanceof Error ? cause.message : String(cause)
      });
    }
  }
}));
