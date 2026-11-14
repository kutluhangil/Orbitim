import { create } from 'zustand';

export type CapturePreset = '4k' | '8k';

interface CaptureFrameState {
  pending: CapturePreset | null;
  busy: boolean;
  lastError: string | null;
  requestCapture: (preset: CapturePreset) => void;
  setBusy: (busy: boolean) => void;
  finishCapture: (error?: string | null) => void;
}

/** Coordinates on-demand 4K (3840 px) and 8K (7680 px) WebGL PNG exports. */
export const useCaptureFrame = create<CaptureFrameState>((set) => ({
  pending: null,
  busy: false,
  lastError: null,
  requestCapture: (preset) => set({ pending: preset, busy: true, lastError: null }),
  setBusy: (busy) => set({ busy }),
  finishCapture: (lastError = null) => set({ pending: null, busy: false, lastError })
}));
