import { create } from 'zustand';

/**
 * Two view-level switches that change how the whole scene is drawn rather than
 * what it contains: whether the traced orbit lines are shown, and whether the
 * scene sits in space (dark) or on a plain light field for reading the bodies
 * against.
 */
export type Theme = 'dark' | 'light';
export type ExperienceMode = 'explore' | 'scientific' | 'now';
export type RenderQuality = 'auto' | '4k' | '8k';

interface ViewSettingsState {
  /** Whether the planet, comet and minor-body orbit traces are drawn. */
  orbitsVisible: boolean;
  /** Whether the classical constellation figures joining the named stars are drawn. */
  figuresVisible: boolean;
  theme: Theme;
  /** Changes evidence density rather than the astronomical state itself. */
  mode: ExperienceMode;
  /** Viewport DPR / tessellation / texture-resolution tier. */
  renderQuality: RenderQuality;
  /** Switches Venus between optical cloud tops and Magellan 8K SAR surface. */
  venusRadar: boolean;
  toggleOrbits: () => void;
  toggleFigures: () => void;
  toggleTheme: () => void;
  setMode: (mode: ExperienceMode) => void;
  setRenderQuality: (quality: RenderQuality) => void;
  toggleVenusRadar: () => void;
}

export const useViewSettings = create<ViewSettingsState>((set) => ({
  orbitsVisible: false,
  figuresVisible: true,
  theme: 'dark',
  mode: 'explore',
  renderQuality: 'auto',
  venusRadar: false,
  toggleOrbits: () => set((s) => ({ orbitsVisible: !s.orbitsVisible })),
  toggleFigures: () => set((s) => ({ figuresVisible: !s.figuresVisible })),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
  setMode: (mode) => set({ mode }),
  setRenderQuality: (renderQuality) => set({ renderQuality }),
  toggleVenusRadar: () => set((s) => ({ venusRadar: !s.venusRadar }))
}));
