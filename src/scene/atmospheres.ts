import type { BodyId } from '../lib/ephemeris/bodies';

export interface AtmosphereProfile {
  /** Scattering colour at the daylit limb. */
  color: string;
  /** Forward scattering tint near grazing sunlight (Mie halo). */
  mieColor: string;
  /** Warm Rayleigh extinction tint along the sunset/sunrise terminator band. */
  sunsetColor: string;
  /** Subtle night-side upper-atmosphere airglow tint (Earth 557.7 nm oxygen), or null. */
  airglowColor?: string;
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
  venus: { color: '#f4dea8', mieColor: '#fff5d8', sunsetColor: '#e89d58', scaleHeight: 0.019, strength: 0.72 },
  earth: { color: '#58a6ff', mieColor: '#d4e8ff', sunsetColor: '#ff7b3b', airglowColor: '#2cd69a', scaleHeight: 0.0135, strength: 0.72 },
  mars: { color: '#df9d6e', mieColor: '#ffd4ad', sunsetColor: '#7eb2d9', scaleHeight: 0.011, strength: 0.30 },
  jupiter: { color: '#f5cfa6', mieColor: '#fff0da', sunsetColor: '#d69964', scaleHeight: 0.012, strength: 0.32 },
  saturn: { color: '#efe0b8', mieColor: '#fff5db', sunsetColor: '#cfa86f', scaleHeight: 0.012, strength: 0.28 },
  uranus: { color: '#9ee8ee', mieColor: '#defcff', sunsetColor: '#69bfd4', scaleHeight: 0.015, strength: 0.34 },
  neptune: { color: '#6ea0ff', mieColor: '#c4dcff', sunsetColor: '#4876db', scaleHeight: 0.015, strength: 0.36 },
  titan: { color: '#eca850', mieColor: '#ffe0a8', sunsetColor: '#c85a1c', scaleHeight: 0.026, strength: 0.50 }
};
