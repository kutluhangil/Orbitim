import { MakeTime, RotationAxis } from 'astronomy-engine';
import { gstime } from 'satellite.js';
import { getBodyRecord, type BodyId } from './bodies';
import { horizonsPoleDirection, laplaceOrbitNormal, laplacePoleDirection } from './moonElements';

/** J2000.0 epoch, the reference instant for all spin angles. */
export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
export const EARTH_CLOUD_DRIFT_DAYS = 12.5;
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
 *
 * - Earth spins by Greenwich Mean Sidereal Time (measured from +X_EQJ, the
 *   vernal equinox) so its surface stays in exact register with SGP4 satellite
 *   positions propagated in ECI.
 * - Every other `astronomy-engine` world uses the IAU WGCCRE prime-meridian
 *   angle W (`RotationAxis.spin`, measured eastward from the ascending node Q
 *   of the body's equator on EQJ), so Mars, the Moon, Venus's solid crust and
 *   the gas giants match their true ephemeris orientations.
 * - Non-engine bodies use their sidereal period anchored to J2000 (and tidally
 *   locked moons orient their 0° meridian directly toward their parent in the
 *   scene via {@link getTidalLockAngle}).
 */
export function getSpinAngle(id: BodyId, date: Date): number {
  if (id === 'earth') return gstime(date);

  const record = getBodyRecord(id);
  if (record.engineBody) {
    return RotationAxis(record.engineBody, MakeTime(date)).spin * DEG;
  }

  const elapsedHours = (date.getTime() - J2000_MS) / 3600000;
  const turns = elapsedHours / record.rotationHours;
  return turns * 2 * Math.PI;
}

/**
 * Rotation of the layer visible from space. It matches the body's sidereal spin
 * except on Venus when viewing the opaque cloud deck (super-rotating retrograde
 * in ~4 Earth days); switching to Magellan radar shows the solid crust at its
 * true IAU sidereal orientation.
 */
export function getVisibleSurfaceAngle(id: BodyId, date: Date, venusRadar = false): number {
  if (id !== 'venus' || venusRadar) return getSpinAngle(id, date);
  const elapsedHours = (date.getTime() - J2000_MS) / 3_600_000;
  return (elapsedHours / VENUS_CLOUD_ROTATION_HOURS) * 2 * Math.PI;
}

/** True for non-engine moons whose 0° sub-primary meridian stays locked to their parent. */
export function isTidallyLockedMoon(id: BodyId): boolean {
  const record = getBodyRecord(id);
  return record.kind === 'moon' && record.engineBody === null;
}

/** Right-handed scene-space basis (xAxis = W=0 reference, yAxis = north pole, zAxis = x × y). */
export interface EquatorialSceneFrame {
  xAxis: EquatorialDirection;
  yAxis: EquatorialDirection;
  zAxis: EquatorialDirection;
}

/**
 * Builds the exact equatorial orientation basis in scene coordinates (EQJ x, z, -y).
 * For Earth, `xAxis` aligns with the vernal equinox (+X_EQJ) projected onto the
 * true equator so `rotation.y = gstime(date)` matches SGP4 ECI coordinates.
 * For every other body, `xAxis` is the IAU ascending node Q = ẑ_EQJ × pole so
 * `rotation.y = W` points the prime meridian (+X_local) along cos(W)·Q + sin(W)·(pole × Q).
 */
export function getEquatorialSceneFrame(id: BodyId, date: Date): EquatorialSceneFrame {
  const axis = getSpinAxis(id, date);
  const yAxis = normalizeDir({ x: axis.x, y: axis.z, z: -axis.y });

  let xAxis: EquatorialDirection;
  if (id === 'earth') {
    // Project vernal equinox (+1, 0, 0) perpendicular to the true pole.
    const dotX = yAxis.x;
    xAxis = normalizeDir({
      x: 1 - dotX * yAxis.x,
      y: -dotX * yAxis.y,
      z: -dotX * yAxis.z
    });
  } else {
    // Ascending node Q_EQJ = ẑ_EQJ × pole_EQJ = (-axis.y, axis.x, 0)
    // Mapped to scene (x, z, -y): (-axis.y, 0, -axis.x).
    const qLen = Math.hypot(axis.y, axis.x);
    if (qLen > 1e-6) {
      xAxis = { x: -axis.y / qLen, y: 0, z: -axis.x / qLen };
    } else {
      xAxis = { x: 1, y: 0, z: 0 };
    }
  }

  // Right-handed zAxis = xAxis × yAxis (points toward 90° W on the sphere).
  const zAxis = normalizeDir({
    x: xAxis.y * yAxis.z - xAxis.z * yAxis.y,
    y: xAxis.z * yAxis.x - xAxis.x * yAxis.z,
    z: xAxis.x * yAxis.y - xAxis.y * yAxis.x
  });
  return { xAxis, yAxis, zAxis };
}

/**
 * Local Y-rotation angle (radians) that aims a tidally locked moon's prime
 * meridian (+X_local, 0° longitude) directly toward its parent planet in scene space.
 */
export function getTidalLockAngle(
  moonScene: EquatorialDirection,
  parentScene: EquatorialDirection,
  frame: EquatorialSceneFrame
): number {
  const dx = parentScene.x - moonScene.x;
  const dy = parentScene.y - moonScene.y;
  const dz = parentScene.z - moonScene.z;
  // Project moon→parent vector onto the moon's equatorial plane.
  const dotY = dx * frame.yAxis.x + dy * frame.yAxis.y + dz * frame.yAxis.z;
  const px = dx - dotY * frame.yAxis.x;
  const py = dy - dotY * frame.yAxis.y;
  const pz = dz - dotY * frame.yAxis.z;
  const cosAngle = px * frame.xAxis.x + py * frame.xAxis.y + pz * frame.xAxis.z;
  const negSinAngle = px * frame.zAxis.x + py * frame.zAxis.y + pz * frame.zAxis.z;
  return Math.atan2(-negSinAngle, cosAngle);
}

function normalizeDir(v: EquatorialDirection): EquatorialDirection {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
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
