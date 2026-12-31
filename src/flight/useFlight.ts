import { create } from 'zustand';
import type { BodyId } from '../lib/ephemeris/bodies';

export type FlightPhase = 'overview' | 'flying' | 'orbiting';
export type CameraDirectorHint =
  | { kind: 'default' }
  | { kind: 'solar-eclipse' }
  | { kind: 'lunar-eclipse' }
  | { kind: 'transit'; transitBodyId: BodyId };

interface FlightState {
  phase: FlightPhase;
  /** Body the camera is heading to or already orbiting. */
  target: BodyId | null;
  /** Body the camera departed from, kept so the return leg reverses cleanly. */
  origin: BodyId | null;
  /** 0..1 along the current flight. */
  progress: number;
  /** Optional director vantage hint used when flying to eclipses or transits. */
  directorHint: CameraDirectorHint;
  flyTo: (id: BodyId) => void;
  flyToDirected: (id: BodyId, hint: CameraDirectorHint) => void;
  refocus: () => void;
  returnToOverview: () => void;
  setProgress: (value: number) => void;
  arrive: () => void;
}

const DEFAULT_HINT: CameraDirectorHint = { kind: 'default' };

export const useFlight = create<FlightState>((set, get) => ({
  phase: 'overview',
  target: null,
  origin: null,
  progress: 0,
  directorHint: DEFAULT_HINT,
  flyTo: (id) => {
    if (get().target === id && get().phase !== 'overview' && get().directorHint.kind === 'default') return;
    set({ phase: 'flying', target: id, origin: get().target, progress: 0, directorHint: DEFAULT_HINT });
  },
  flyToDirected: (id, hint) => {
    set({ phase: 'flying', target: id, origin: get().target, progress: 0, directorHint: hint });
  },
  // Flies the current target again without changing it. The camera can be taken
  // off a body — to ride a satellite — and needs a way back to the body's own
  // framing that glides rather than cuts.
  refocus: () => {
    if (!get().target) return;
    set({ phase: 'flying', progress: 0, directorHint: DEFAULT_HINT });
  },
  returnToOverview: () =>
    set({ phase: 'flying', origin: get().target, target: null, progress: 0, directorHint: DEFAULT_HINT }),
  setProgress: (value) => set({ progress: value }),
  arrive: () => set((s) => ({ phase: s.target ? 'orbiting' : 'overview', progress: 1 }))
}));

/** Level of detail a body should carry given the current flight state. */
export function lodFor(id: BodyId, phase: FlightPhase, target: BodyId | null): 'far' | 'near' {
  if (target !== id) return 'far';
  return phase === 'overview' ? 'far' : 'near';
}
