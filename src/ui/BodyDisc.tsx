import { getBodyRecord, type BodyId } from '../lib/ephemeris/bodies';
import { getTextureSet } from '../lib/textures/registry';
import { ATMOSPHERES } from '../scene/atmospheres';
import { useViewSettings } from '../scene/viewSettings';

interface BodyDiscProps {
  id: BodyId;
  /** Tailwind size classes for the disc, e.g. `h-14 w-14`. */
  className?: string;
  /** Continuously spin the equirectangular surface map like a living 3D globe. */
  rotating?: boolean;
}

/**
 * A body drawn as a small lit disc: its albedo cropped to a circle, a shading
 * overlay standing in for the terminator, and a soft envelope in the body's own
 * atmosphere colour. A world with no published map falls back to its registry
 * colour rather than an empty hole.
 *
 * Pure CSS, no WebGL — it is a chip for the dossier header, not a second render
 * of the sphere already on screen.
 */
export function BodyDisc({ id, className, rotating = false }: BodyDiscProps) {
  const record = getBodyRecord(id);
  const textureUrl = getTextureSet(id)?.map.far ?? null;
  const sunSpectrum = useViewSettings((s) => s.sunSpectrum);
  const isStar = record.kind === 'star';
  const whiteSun = isStar && sunSpectrum === 'visible';
  const glow = whiteSun ? '#f5f8ff' : (ATMOSPHERES[id]?.color ?? record.color);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full ${className ?? ''}`}
      style={{
        boxShadow: whiteSun
          ? '0 0 34px -2px rgba(244,248,255,0.82), inset 0 0 12px rgba(255,255,255,0.9)'
          : isStar
            ? `0 0 32px -4px ${glow}, inset 0 0 10px rgba(255,244,214,0.45)`
            : `0 0 28px -6px ${glow}, inset 0 0 10px -2px ${glow}55`,
        backgroundColor: whiteSun ? '#fffcf8' : record.color
      }}
    >
      {textureUrl && (
        <span
          className={`absolute inset-0 ${rotating ? 'globe-spin' : 'globe-spin-hover'}`}
          style={{
            backgroundImage: `url(${textureUrl})`,
            backgroundSize: '200% 100%',
            backgroundRepeat: 'repeat-x',
            backgroundPosition: '25% 50%',
            filter: whiteSun ? 'grayscale(0.92) brightness(1.85) contrast(0.75)' : undefined
          }}
          aria-hidden
        />
      )}
      {/* Spherical limb curvature, crescent terminator depth, and sunlit dome. */}
      <span
        className="absolute inset-0"
        style={{
          background: whiteSun
            ? 'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.92) 0%, rgba(255,253,248,0.55) 56%, rgba(240,224,205,0.32) 86%, rgba(165,142,118,0.48) 100%)'
            : isStar
              ? 'radial-gradient(circle at 36% 32%, rgba(255,255,240,0.42), rgba(255,190,85,0.06) 52%, rgba(120,35,0,0.45) 100%)'
              : 'radial-gradient(circle at 30% 28%, rgba(255,255,255,0.38), rgba(255,255,255,0.07) 26%, rgba(255,255,255,0) 48%), radial-gradient(circle at 74% 72%, rgba(2,6,18,0.88) 0%, rgba(2,6,18,0.5) 36%, rgba(2,6,18,0.06) 64%, rgba(0,0,0,0) 78%), radial-gradient(circle at 50% 50%, transparent 56%, rgba(0,0,0,0.48) 100%)'
        }}
        aria-hidden
      />
      {/* Subtle atmospheric rim + Apple glass edge glint. */}
      <span
        className="absolute inset-0 rounded-full ring-1 ring-inset ring-white/20"
        style={{
          boxShadow: 'inset 1px 1px 2px rgba(255,255,255,0.28)'
        }}
        aria-hidden
      />
    </div>
  );
}
