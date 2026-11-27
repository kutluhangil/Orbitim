import { MakeTime, RotationAxis } from 'astronomy-engine';
import { gstime } from 'satellite.js';
import { getBodyRecord, type BodyId } from './bodies';
import { horizonsPoleDirection, laplaceOrbitNormal, laplacePoleDirection } from './moonElements';

/** J2000.0 epoch, the reference instant for all spin angles. */
export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const EARTH_CLOUD_DRIFT_DAYS = 12.5;
const VENUS_CLOUD_ROTATION_HOURS = -96;
const DEG = Math.PI / 180;
const OBLIQUITY = 23.439291 * DEG;
const COS_OBLIQUITY = Math.cos(OBLIQUITY);
const SIN_OBLIQUITY = Math.sin(OBLIQUITY);

export interface EquatorialDirection {
  x: number;
  y: number;
  z: number;
}

/**
 * Spin angle of a body about its own axis at the given instant, radians.
 * Retrograde rotators carry a negative rotation period and therefore a
 * decreasing angle.
 */
export function getSpinAngle(id: BodyId, date: Date): number {
  // Earth spins by Greenwich Mean Sidereal Time so that its surface stays in
  // register with satellite positions, which are propagated in the same
  // Earth-centred inertial frame.
  if (id === 'earth') return gstime(date);

  const { rotationHours } = getBodyRecord(id);
  const elapsedHours = (date.getTime() - J2000_MS) / 3600000;
  const turns = elapsedHours / rotationHours;
  return turns * 2 * Math.PI;
}

/**
 * Rotation of the layer visible from space. It matches the body's sidereal spin
 * except on Venus, whose opaque texture represents the cloud tops rather than
 * the solid surface. Those clouds circle retrograde in roughly four Earth days.
 */
export function getVisibleSurfaceAngle(id: BodyId, date: Date): number {
  if (id !== 'venus') return getSpinAngle(id, date);
  const elapsedHours = (date.getTime() - J2000_MS) / 3_600_000;
  return (elapsedHours / VENUS_CLOUD_ROTATION_HOURS) * 2 * Math.PI;
}

/**
 * Earth cloud-shell orientation at the given instant.
 *
 * Weather is not a rigid layer and no single rotation rate can represent every
 * latitude. The shell follows sidereal Earth rotation plus a slow eastward
 * advection that completes one extra turn in 12.5 days, a restrained global
 * proxy for the moving systems visible in satellite mosaics.
 */
export function getEarthCloudAngle(date: Date): number {
  const elapsedDays = (date.getTime() - J2000_MS) / 86_400_000;
  return getSpinAngle('earth', date) + (elapsedDays / EARTH_CLOUD_DRIFT_DAYS) * 2 * Math.PI;
}

/**
 * Direction of a body's north pole in the J2000 mean-equator frame (EQJ).
 *
 * The scene's ephemerides and satellite coordinates are EQJ vectors, so every
 * spin axis must resolve in EQJ (+Z north):
 * 1. `astronomy-engine` supplies the IAU rotational-axis model for the Sun,
 *    planets, Moon and Pluto.
 * 2. Moons use their EQJ Laplace pole (`laplacePoleDirection`), Horizons orbital
 *    normal (`horizonsPoleDirection`), or their parent planet's spin axis.
 * 3. Non-engine heliocentric bodies (e.g. Ceres) tilt relative to their
 *    osculating ecliptic orbital plane rotated into EQJ.
 */
export function getSpinAxis(id: BodyId, date: Date): EquatorialDirection {
  const record = getBodyRecord(id);
  if (record.engineBody) {
    const north = RotationAxis(record.engineBody, MakeTime(date)).north;
    return { x: north.x, y: north.y, z: north.z };
  }

  // Tidally locked moons on markedly inclined orbits (e.g. Triton at 157.2°
  // to Neptune's equator) spin about their instantaneous orbital normal rather
  // than their parent's Laplace pole. Negative rotationHours follows the IAU
  // north-of-invariable-plane convention (-h = -(r × v)).
  if (id === 'triton') {
    const orbitNormal = laplaceOrbitNormal(id, date);
    if (orbitNormal) {
      const sign = record.rotationHours < 0 ? -1 : 1;
      return { x: sign * orbitNormal.x, y: sign * orbitNormal.y, z: sign * orbitNormal.z };
    }
  }

  const laplacePole = laplacePoleDirection(id);
  if (laplacePole) return laplacePole;

  const horizonsPole = horizonsPoleDirection(id);
  if (horizonsPole) return horizonsPole;

  if (record.parent) return getSpinAxis(record.parent, date);

  // Heliocentric fallback in ecliptic coordinates: start from the body's
  // orbital normal (or ecliptic +Z) and rotate by obliquity into EQJ.
  let hxEc = 0;
  let hyEc = 0;
  let hzEc = 1;
  if (record.elements) {
    const inc = record.elements.inclinationDeg * DEG;
    const node = record.elements.ascendingNodeDeg * DEG;
    hxEc = Math.sin(inc) * Math.sin(node);
    hyEc = -Math.sin(inc) * Math.cos(node);
    hzEc = Math.cos(inc);
  }
  const tilt = getAxialTilt(id);
  // Apply small axial obliquity relative to the ecliptic orbit normal.
  const yTilted = hyEc * Math.cos(tilt) - hzEc * Math.sin(tilt);
  const zTilted = hyEc * Math.sin(tilt) + hzEc * Math.cos(tilt);
  const x = hxEc;
  const y = yTilted * COS_OBLIQUITY - zTilted * SIN_OBLIQUITY;
  const z = yTilted * SIN_OBLIQUITY + zTilted * COS_OBLIQUITY;
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

/** Obliquity of the body's rotation axis, radians. */
export function getAxialTilt(id: BodyId): number {
  return (getBodyRecord(id).axialTiltDeg * Math.PI) / 180;
}
