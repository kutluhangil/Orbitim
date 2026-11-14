import type { BodyId } from '../lib/ephemeris/bodies';

export interface AtmosphereProfile {
  /** Scattering colour at the limb. */
  color: string;
  /** Forward scattering tint near grazing sunlight (Mie halo). */
  mieColor: string;
  /**
   * Height at which the air thins to 1/e of its density at the surface, as a
   * fraction of the body radius. This is what sets how far the glow reaches and
   * how gently it dies away — the one number that separates a soft envelope
   * from a drawn-on ring.
   */
  scaleHeight: number;
  /** Opacity where the shell meets the surface. */
  strength: number;
}

/**
 * Atmospheres, or the lack of them, are a real property of each world: Venus
 * carries an opaque sulphuric haze, Mars a thin dusty one, the gas giants a
 * deep hydrogen envelope, and Mercury and the moons essentially nothing — so
 * they get no shell at all rather than a decorative one.
 */
export const ATMOSPHERES: Partial<Record<BodyId, AtmosphereProfile>> = {
  venus: { color: '#f6dfa6', mieColor: '#fff2cc', scaleHeight: 0.019, strength: 0.72 },
  earth: { color: '#5fa8ff', mieColor: '#c7e3ff', scaleHeight: 0.013, strength: 0.66 },
  mars: { color: '#e2a273', mieColor: '#ffd4ad', scaleHeight: 0.011, strength: 0.28 },
  jupiter: { color: '#ffcf9b', mieColor: '#ffe7c7', scaleHeight: 0.012, strength: 0.34 },
  saturn: { color: '#f6e5b4', mieColor: '#fff2cf', scaleHeight: 0.012, strength: 0.3 },
  uranus: { color: '#9ff0f5', mieColor: '#d9fcff', scaleHeight: 0.015, strength: 0.36 },
  neptune: { color: '#7aa6ff', mieColor: '#bfd9ff', scaleHeight: 0.015, strength: 0.36 },
  titan: { color: '#f0b45f', mieColor: '#ffdca1', scaleHeight: 0.026, strength: 0.48 }
};
