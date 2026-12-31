import { create } from 'zustand';

/**
 * View-level switches that change how the scene is presented rather than the
 * underlying ephemeris state.
 */
export type Theme = 'dark' | 'light';
export type ExperienceMode = 'explore' | 'scientific' | 'now';
export type RenderQuality = 'auto' | '4k' | '8k';
export type SunSpectrum = 'visible' | 'euv171';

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
  /** Switches the Sun between true visible white light (5772 K G2V) and false-color SDO EUV 171 Å. */
  sunSpectrum: SunSpectrum;
  toggleOrbits: () => void;
  toggleFigures: () => void;
  toggleTheme: () => void;
  setMode: (mode: ExperienceMode) => void;
  setRenderQuality: (quality: RenderQuality) => void;
  toggleVenusRadar: () => void;
  setSunSpectrum: (spectrum: SunSpectrum) => void;
  toggleSunSpectrum: () => void;
}

export const useViewSettings = create<ViewSettingsState>((set) => ({
  orbitsVisible: false,
  figuresVisible: true,
  theme: 'dark',
  mode: 'explore',
  renderQuality: 'auto',
  venusRadar: false,
  sunSpectrum: 'visible',
  toggleOrbits: () => set((s) => ({ orbitsVisible: !s.orbitsVisible })),
  toggleFigures: () => set((s) => ({ figuresVisible: !s.figuresVisible })),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
  setMode: (mode) => set({ mode }),
  setRenderQuality: (renderQuality) => set({ renderQuality }),
  toggleVenusRadar: () => set((s) => ({ venusRadar: !s.venusRadar })),
  setSunSpectrum: (sunSpectrum) => set({ sunSpectrum }),
  toggleSunSpectrum: () => set((s) => ({ sunSpectrum: s.sunSpectrum === 'visible' ? 'euv171' : 'visible' }))
}));
