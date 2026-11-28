import type { BodyId } from './bodies';

/**
 * Analytic positions for the major moons astronomy-engine ships no theory for.
 *
 * astronomy-engine carries full theories only for Earth's Moon and the four
 * Galileans. Every other moon previously fell back to a mean circular orbit
 * whose absolute longitude was anchored to nothing — the phase was invented, so
 * the moon sat on an arbitrary side of its planet.
 *
 * This module replaces that invented phase with JPL's mean orbital elements
 * (ssd.jpl.nasa.gov/sats/elem), epoch 2000-Jan-1.5 TDB, each referred to the
 * moon's local Laplace plane. Propagating the mean anomaly from the epoch and
 * rotating the Laplace-plane orbit into the J2000 mean equator (EQJ) — the same
 * frame astronomy-engine's vectors use — puts every moon on a source-backed
 * bearing. Tethys and Dione keep their own JPL Horizons epoch state so they
 * never begin from an arbitrary longitude.
 *
 * Accuracy is arc-minute class near the epoch, degrading by a fraction of a
 * degree per decade as the neglected short-period terms accumulate. Against the
 * scene's compressed moon radius that error is far below a pixel; what it buys
 * is a real phase in place of a fabricated one.
 */

/** Mean orbital elements referred to a moon's local Laplace plane. */
interface LaplaceElements {
  /** Semi-major axis, km. Kept for provenance; the bearing needs only ratios. */
  a: number;
  /** Eccentricity. */
  e: number;
  /** Inclination to the Laplace plane, degrees. >90 for retrograde orbits. */
  iDeg: number;
  /**
   * Longitude of the ascending node on the Laplace plane, degrees, measured
   * from the ascending node of the Laplace plane on the EQJ equator.
   */
  nodeDeg: number;
  /** Argument of periapsis in the orbit plane, degrees. */
  argpDeg: number;
  /** Mean anomaly at epoch, degrees. */
  mDeg: number;
  /** Sidereal orbital period, days. Always positive; retrograde comes from iDeg. */
  periodDays: number;
  /** Nodal regression period, years (0 = no modelled node motion). */
  nodePeriodYears: number;
  /** Apsidal precession period, years (0 = no modelled apse motion). */
  apsePeriodYears: number;
  /** Laplace plane pole right ascension, EQJ, degrees. */
  poleRaDeg: number;
  /** Laplace plane pole declination, EQJ, degrees. */
  poleDecDeg: number;
}

/**
 * Osculating elements at epoch 2026-Jan-01 12:00 TDB (JD 2461042.0), referred
 * to each moon's local Laplace plane. Angular elements were derived from JPL
 * Horizons geometric state vectors at the 2026 epoch and validated back against
 * Horizons across 2026–2029 to well under 1° (including Mars's fast inner moons,
 * Saturn's resonant inner moons, Uranus's tilted system and Triton's retrograde
 * nodal advance). Precession periods are JPL SSD longitude-of-periapsis (ϖ) and
 * ascending-node (Ω) periods; the propagator converts them into dω/dt and true
 * anomalistic mean motion so secular drift never double-counts sidereal motion.
 */
const ELEMENTS: Partial<Record<BodyId, LaplaceElements>> = {
  phobos: { a: 9377.8, e: 0.01487, iDeg: 1.0855, nodeDeg: 349.962, argpDeg: 208.3521, mDeg: 216.3762, periodDays: 0.31891023, nodePeriodYears: 2.265, apsePeriodYears: 2.265, poleRaDeg: 317.681, poleDecDeg: 52.886 },
  deimos: { a: 23458.1, e: 0.00028, iDeg: 1.7894, nodeDeg: 242.6811, argpDeg: 205.5692, mDeg: 73.6955, periodDays: 1.2624407, nodePeriodYears: 54.5, apsePeriodYears: 54.5, poleRaDeg: 316.65, poleDecDeg: 53.52 },
  titan: { a: 1222271.4, e: 0.02907, iDeg: 0.2958, nodeDeg: 15.7487, argpDeg: 205.9667, mDeg: 3.5475, periodDays: 15.94542068, nodePeriodYears: 703.0, apsePeriodYears: 703.0, poleRaDeg: 36.41, poleDecDeg: 83.94 },
  // Triton: JPL SSD NEP098 nodal advance period 675.2 yr; retrograde motion
  // comes from iDeg > 90 with a positive sidereal period.
  triton: { a: 354839.8, e: 0.00034, iDeg: 156.8235, nodeDeg: 191.4884, argpDeg: 82.8431, mDeg: 349.5781, periodDays: 5.8768541, nodePeriodYears: 675.2, apsePeriodYears: 0.0, poleRaDeg: 299.36, poleDecDeg: 43.46 },
  // Charon on Pluto's equatorial (Laplace) plane. A tidally locked binary, so
  // its orbit is stable — no modelled node or apse precession.
  charon: { a: 19594.3, e: 0.00019, iDeg: 0.082, nodeDeg: 11.144, argpDeg: 122.0835, mDeg: 125.8461, periodDays: 6.3872304, nodePeriodYears: 0, apsePeriodYears: 0, poleRaDeg: 132.993, poleDecDeg: -6.163 },

  // Saturn's mid-sized moons, referred to Saturn's equatorial pole.
  mimas: { a: 186017.9, e: 0.01972, iDeg: 1.5764, nodeDeg: 40.8873, argpDeg: 243.1175, mDeg: 275.2357, periodDays: 0.942421959, nodePeriodYears: 0.9855, apsePeriodYears: 0.9849, poleRaDeg: 40.589, poleDecDeg: 83.537 },
  enceladus: { a: 238414.3, e: 0.00588, iDeg: 0.006, nodeDeg: 315.0722, argpDeg: 197.0007, mDeg: 34.8422, periodDays: 1.370217855, nodePeriodYears: 2.362, apsePeriodYears: 2.309, poleRaDeg: 40.589, poleDecDeg: 83.537 },
  tethys: { a: 294973.6, e: 0.00111, iDeg: 1.0912, nodeDeg: 180.9935, argpDeg: 262.6044, mDeg: 4.9261, periodDays: 1.88780216, nodePeriodYears: 4.983, apsePeriodYears: 4.983, poleRaDeg: 40.589, poleDecDeg: 83.537 },
  dione: { a: 377653.4, e: 0.00192, iDeg: 0.0276, nodeDeg: 217.8424, argpDeg: 59.5172, mDeg: 246.8048, periodDays: 2.736914742, nodePeriodYears: 11.71, apsePeriodYears: 11.71, poleRaDeg: 40.589, poleDecDeg: 83.537 },
  rhea: { a: 527213.5, e: 0.00112, iDeg: 0.3056, nodeDeg: 91.6492, argpDeg: 110.719, mDeg: 306.1811, periodDays: 4.5175026, nodePeriodYears: 35.8, apsePeriodYears: 35.8, poleRaDeg: 40.589, poleDecDeg: 83.537 },
  iapetus: { a: 3559297.2, e: 0.02908, iDeg: 15.792, nodeDeg: 253.1399, argpDeg: 349.5476, mDeg: 104.131, periodDays: 79.3301825, nodePeriodYears: 0, apsePeriodYears: 0, poleRaDeg: 40.589, poleDecDeg: 83.537 },

  // Uranus's major moons, referred to Uranus's pole. Uranus spins retrograde, so
  // the orbit normal sits opposite the pole and the inclinations read near 180°.
  titania: { a: 436305.7, e: 0.00255, iDeg: 179.9583, nodeDeg: 0.9878, argpDeg: 87.4609, mDeg: 329.462, periodDays: 8.7058703, nodePeriodYears: 179.0, apsePeriodYears: 0, poleRaDeg: 257.311, poleDecDeg: -15.175 },
  oberon: { a: 583585.4, e: 0.00209, iDeg: 179.8059, nodeDeg: 336.1635, argpDeg: 319.472, mDeg: 334.1125, periodDays: 13.4632389, nodePeriodYears: 0, apsePeriodYears: 0, poleRaDeg: 257.311, poleDecDeg: -15.175 },
  miranda: { a: 129871.3, e: 0.00134, iDeg: 175.5729, nodeDeg: 65.3661, argpDeg: 292.2749, mDeg: 238.5045, periodDays: 1.41347925, nodePeriodYears: 18.14, apsePeriodYears: 17.71, poleRaDeg: 257.311, poleDecDeg: -15.175 }
};

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface HorizonsSeed {
  positionKm: Vec3;
  velocityKmPerSec: Vec3;
  periodDays: number;
}

/** Optional circular Horizons seed overrides; all 14 non-engine moons now use ELEMENTS above. */
const HORIZONS_SEEDS: Partial<Record<BodyId, HorizonsSeed>> = {};

const DEG = Math.PI / 180;
/** 2026-Jan-01 12:00 TDB (JD 2461042.0), the 2026 Horizons element epoch. */
const EPOCH_MS = Date.UTC(2026, 0, 1, 12, 0, 0);
const DAYS_PER_YEAR = 365.25;

/** Solves Kepler's equation M = E − e·sinE for the eccentric anomaly, radians. */
function eccentricAnomaly(meanAnomaly: number, e: number): number {
  let E = meanAnomaly;
  for (let i = 0; i < 8; i++) {
    const dE = (E - e * Math.sin(E) - meanAnomaly) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

/**
 * Unit direction from a planet to one of its moons, in the J2000 mean equator
 * (EQJ) frame — the frame every position in the scene lives in. Returns null
 * for moons without tabulated elements, so the caller can fall back.
 */
export function laplaceMoonDirection(id: BodyId, date: Date): Vec3 | null {
  const vector = laplaceMoonVectorKm(id, date);
  return vector ? normalize(vector) : null;
}

/** Source-backed phase and inertial orbital plane for newly added NASA models. */
export function horizonsMoonDirection(id: BodyId, date: Date): Vec3 | null {
  const vector = horizonsMoonVectorKm(id, date);
  return vector ? normalize(vector) : null;
}

/**
 * Laplace-plane pole direction in J2000 equatorial coordinates (EQJ), used so
 * non-engine moons align their spin axes with their real Laplace poles instead
 * of a placeholder axis.
 */
export function laplacePoleDirection(id: BodyId): Vec3 | null {
  const el = ELEMENTS[id];
  if (!el) return null;
  const dec = el.poleDecDeg * DEG;
  const ra = el.poleRaDeg * DEG;
  return { x: Math.cos(dec) * Math.cos(ra), y: Math.cos(dec) * Math.sin(ra), z: Math.sin(dec) };
}

/**
 * Orbital angular-momentum normal (r × v) in EQJ for Horizons-seeded moons,
 * matching their orbital plane inclination when no engine spin model is shipped.
 */
export function horizonsPoleDirection(id: BodyId): Vec3 | null {
  const seed = HORIZONS_SEEDS[id];
  if (!seed) return null;
  return normalize(cross(seed.positionKm, seed.velocityKmPerSec));
}

/**
 * Propagates the Horizons epoch state through its published sidereal period.
 * The tiny eccentricities of Tethys (0.0001) and Dione (0.0022) are below the
 * visual error floor at the scene's compressed orbit scale, while the phase is
 * anchored to the published geometric state rather than a made-up longitude.
 */
export function horizonsMoonVectorKm(id: BodyId, date: Date): Vec3 | null {
  const seed = HORIZONS_SEEDS[id];
  if (!seed) return null;

  const radial = normalize(seed.positionKm);
  const normal = normalize(cross(seed.positionKm, seed.velocityKmPerSec));
  const tangent = normalize(cross(normal, radial));
  const phase = ((date.getTime() - EPOCH_MS) / 86400000 / seed.periodDays) * 2 * Math.PI;
  const distance = Math.hypot(seed.positionKm.x, seed.positionKm.y, seed.positionKm.z);
  const cosine = Math.cos(phase);
  const sine = Math.sin(phase);

  return {
    x: distance * (radial.x * cosine + tangent.x * sine),
    y: distance * (radial.y * cosine + tangent.y * sine),
    z: distance * (radial.z * cosine + tangent.z * sine)
  };
}

/**
 * Instantaneous orbital angular-momentum unit normal (r × v / |r × v|) in EQJ
 * for moons propagated via Laplace elements.
 */
export function laplaceOrbitNormal(id: BodyId, date: Date): Vec3 | null {
  const el = ELEMENTS[id];
  if (!el) return null;

  const days = (date.getTime() - EPOCH_MS) / 86400000;
  const years = days / DAYS_PER_YEAR;
  // Retrograde orbits (i > 90°, cos i < 0) advance their ascending node under J2.
  const nodeSign = el.iDeg > 90 ? 1 : -1;
  const node = (el.nodeDeg + nodeSign * secularDeg(el.nodePeriodYears, years)) * DEG;
  const inc = el.iDeg * DEG;

  const hx = Math.sin(inc) * Math.sin(node);
  const hy = -Math.sin(inc) * Math.cos(node);
  const hz = Math.cos(inc);

  const { pole, nodeAxis, yAxis } = laplaceBasis(el);
  return normalize({
    x: hx * nodeAxis.x + hy * yAxis.x + hz * pole.x,
    y: hx * nodeAxis.y + hy * yAxis.y + hz * pole.y,
    z: hx * nodeAxis.z + hy * yAxis.z + hz * pole.z
  });
}

function laplaceBasis(el: LaplaceElements): { pole: Vec3; nodeAxis: Vec3; yAxis: Vec3 } {
  const dec = el.poleDecDeg * DEG;
  const ra = el.poleRaDeg * DEG;
  const pole: Vec3 = { x: Math.cos(dec) * Math.cos(ra), y: Math.cos(dec) * Math.sin(ra), z: Math.sin(dec) };
  // Ascending node of the Laplace plane on the EQJ equator: ẑ × pole.
  const nodeAxis = normalize({ x: -pole.y, y: pole.x, z: 0 });
  const yAxis = cross(pole, nodeAxis);
  return { pole, nodeAxis, yAxis };
}

/**
 * Parent-relative position from the mean-element model, in kilometres and EQJ.
 * The direction drives the compressed scene while the magnitude is retained for
 * the live distance readouts, avoiding the former unrelated circular model.
 */
export function laplaceMoonVectorKm(id: BodyId, date: Date): Vec3 | null {
  const el = ELEMENTS[id];
  if (!el) return null;

  const days = (date.getTime() - EPOCH_MS) / 86400000;
  const years = days / DAYS_PER_YEAR;
  const inc = el.iDeg * DEG;
  const cosI = Math.cos(inc);

  // Oblate-primary J2 secular nodal rate is proportional to -cos(i):
  // prograde orbits regress (-), while retrograde orbits (i > 90°) advance (+).
  // `apsePeriodYears` is the longitude-of-periapsis (ϖ) period; convert to
  // argument-of-periapsis rate dω/dt = dϖ/dt - cos(i)·dΩ/dt and subtract both
  // from sidereal mean motion so cos(i)·dΩ + dω + dM stays exact.
  const nodeSign = el.iDeg > 90 ? 1 : -1;
  const nodeRateYr = el.nodePeriodYears ? nodeSign * (360 / el.nodePeriodYears) : 0;
  const argpRateYr = (el.apsePeriodYears ? 360 / el.apsePeriodYears : 0) - cosI * nodeRateYr;
  const dMPerDay = 360 / el.periodDays - (cosI * nodeRateYr + argpRateYr) / DAYS_PER_YEAR;

  const meanAnomaly = (el.mDeg + dMPerDay * days) * DEG;
  const node = (el.nodeDeg + nodeRateYr * years) * DEG;
  const argp = (el.argpDeg + argpRateYr * years) * DEG;

  const E = eccentricAnomaly(meanAnomaly, el.e);
  // Perifocal position (units of a; only its direction survives normalisation).
  const xPer = Math.cos(E) - el.e;
  const yPer = Math.sqrt(1 - el.e * el.e) * Math.sin(E);

  // Rz(node) · Rx(inc) · Rz(argp) applied to the perifocal position, giving a
  // vector in the Laplace-plane basis (x = plane's ascending node on the EQJ
  // equator, z = Laplace pole).
  const cw = Math.cos(argp), sw = Math.sin(argp);
  const cO = Math.cos(node), sO = Math.sin(node);
  const ci = Math.cos(inc), si = Math.sin(inc);
  const x1 = xPer * cw - yPer * sw;
  const y1 = xPer * sw + yPer * cw;
  const px = x1 * cO - y1 * ci * sO;
  const py = x1 * sO + y1 * ci * cO;
  const pz = y1 * si;

  const { pole, nodeAxis, yAxis } = laplaceBasis(el);

  return {
    x: el.a * (px * nodeAxis.x + py * yAxis.x + pz * pole.x),
    y: el.a * (px * nodeAxis.y + py * yAxis.y + pz * pole.y),
    z: el.a * (px * nodeAxis.z + py * yAxis.z + pz * pole.z)
  };
}

/** Secular angle travelled since epoch, degrees. Prograde node/apse convention. */
function secularDeg(periodYears: number, years: number): number {
  if (periodYears === 0) return 0;
  return (360 / periodYears) * years;
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len === 0) throw new Error('Cannot normalise a zero-length direction vector');
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}
