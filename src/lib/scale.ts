/**
 * Logarithmic hybrid scale — the single source of truth for every distance in
 * the scene.
 *
 * Real scale is unusable: at Neptune's true distance the Earth is far below one
 * pixel. Instead orbital radii are log-compressed so the whole system reads on
 * one screen, while body radii keep their true ratios (Jupiter still dwarfs
 * Mercury) with a constant exaggeration so planets remain visible against their
 * orbits.
 */

/** Scene units per astronomical unit at 1 AU, before log compression. */
const ORBIT_BASE = 60;
/** Strength of the log compression. 0 = linear, 1 = fully logarithmic. */
const ORBIT_COMPRESSION = 0.62;
/** Scene radius of an Earth-sized body. */
const EARTH_SCENE_RADIUS = 2.2;
/** Earth's equatorial radius, km — the reference for body scaling. */
const EARTH_RADIUS_KM = 6378.1;
/**
 * Radii are compressed too, or the Sun (109 Earth radii) would swallow
 * Mercury's compressed orbit. The exponent keeps the ordering and a legible
 * sense of relative size: Jupiter still reads as three times Earth.
 */
const RADIUS_EXPONENT = 0.45;

/** Orbital distance in AU to a radial distance in scene units. */
export function auToScene(au: number): number {
  if (au <= 0) return 0;
  return ORBIT_BASE * Math.pow(au, 1 - ORBIT_COMPRESSION) * (1 + ORBIT_COMPRESSION * Math.log10(1 + au));
}

/** Inverse of {@link auToScene}, solved numerically. */
export function sceneToAu(units: number): number {
  if (units <= 0) return 0;
  let lo = 0;
  let hi = 100;
  while (auToScene(hi) < units) hi *= 2;
  for (let i = 0; i < 64; i++) {
    const mid = (lo + hi) / 2;
    if (auToScene(mid) < units) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Body radius in kilometres to a radius in scene units. */
export function kmToSceneRadius(km: number): number {
  return EARTH_SCENE_RADIUS * Math.pow(km / EARTH_RADIUS_KM, RADIUS_EXPONENT);
}

/** Inverse of {@link kmToSceneRadius}. */
export function sceneRadiusToKm(units: number): number {
  return EARTH_RADIUS_KM * Math.pow(units / EARTH_SCENE_RADIUS, 1 / RADIUS_EXPONENT);
}

/**
 * Moon orbital radius in kilometres to scene units. Moons are positioned
 * relative to their parent, not to the Sun, so they use their own compression:
 * true distances would bury Phobos inside Mars at the exaggerated body radii.
 *
 * The distance is a log compression of the orbit expressed in parent radii,
 * anchored to a floor that clears the exaggerated parent disc. A previous
 * `max(raw, floor)` clamp collapsed every inner moon of a planet onto the floor
 * — all four Galileans landed on one circle and interpenetrated whenever their
 * longitudes met. Because ln(orbit/parentRadius) is strictly increasing and
 * positive for any real moon, siblings now keep their order and a visible gap.
 */
export function moonOrbitToScene(
  km: number,
  parentSceneRadius: number,
  parentRadiusKm: number,
  parentRingsOuterRadii?: number
): number {
  const ratio = Math.max(1.01, km / parentRadiusKm);
  // Start cleanly beyond the parent disc or ring envelope, then expand with a
  // parent-scaled log span so giant-planet moon systems never interpenetrate
  // at exaggerated moon radii while Earth's distant Moon stays well inside the
  // Earth-Venus corridor.
  if (parentRingsOuterRadii) {
    const minClear = parentSceneRadius * (parentRingsOuterRadii + 0.15);
    const refRatio = Math.max(1, parentRingsOuterRadii * 0.9);
    const excessLog = Math.log(Math.max(1.01, ratio / refRatio));
    const spread = Math.max(8.2, parentSceneRadius * 1.48);
    return minClear + spread * excessLog;
  }
  const minClear = parentSceneRadius * 1.65;
  const logRatio = Math.log(ratio);
  const softLog = logRatio / (1 + 0.1 * logRatio);
  const spread = 1.82 * Math.pow(parentSceneRadius / EARTH_SCENE_RADIUS, 1.5);
  return minClear + spread * softLog;
}

/**
 * True 1:1 local system moon orbital distance in scene units, keeping exact
 * physical separation in parent radii (e.g., Earth–Moon = 60.27 R_E,
 * Mars–Phobos = 2.76 R_M, Jupiter–Io = 5.90 R_J).
 */
export function trueLocalMoonOrbitToScene(
  orbitKm: number,
  parentSceneRadius: number,
  parentRadiusKm: number
): number {
  return parentSceneRadius * (orbitKm / parentRadiusKm);
}

/**
 * True 1:1 local moon radius in scene units relative to its parent planet
 * (e.g., Moon = 0.2725 R_E, Ganymede = 0.0368 R_J, Titan = 0.0427 R_S).
 */
export function trueLocalMoonRadiusToScene(
  moonRadiusKm: number,
  parentSceneRadius: number,
  parentRadiusKm: number
): number {
  return parentSceneRadius * (moonRadiusKm / parentRadiusKm);
}

/**
 * Position of a body in scene space. The heliocentric EQJ vector keeps its
 * direction; only its magnitude is compressed, so alignments and conjunctions
 * stay geometrically truthful.
 */
export function heliocentricToScene(v: { x: number; y: number; z: number }): [number, number, number] {
  const distance = Math.hypot(v.x, v.y, v.z);
  if (distance === 0) return [0, 0, 0];
  const scaled = auToScene(distance) / distance;
  // EQJ z becomes scene y, preserving the full three-dimensional bearing.
  return [v.x * scaled, v.z * scaled, -v.y * scaled];
}
