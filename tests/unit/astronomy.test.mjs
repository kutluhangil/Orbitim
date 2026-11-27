import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Body, HelioVector, MakeTime, RotationAxis } from 'astronomy-engine';
import { BODY_FACTS } from '../../src/data/bodyFacts.ts';
import { getBodyRecord } from '../../src/lib/ephemeris/bodies.ts';
import { laplaceMoonVectorKm, laplaceOrbitNormal, laplacePoleDirection } from '../../src/lib/ephemeris/moonElements.ts';
import { getSpinAngle, getSpinAxis } from '../../src/lib/ephemeris/rotation.ts';
import { auToScene, heliocentricToScene, kmToSceneRadius, moonOrbitToScene, sceneToAu } from '../../src/lib/scale.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SAMPLE_DATE = new Date('2026-11-14T12:00:00Z');

test('spin axes are normalized unit vectors with physically consistent tilts', () => {
  const ids = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'ceres', 'pluto', 'moon', 'miranda', 'triton', 'phobos'];
  for (const id of ids) {
    const axis = getSpinAxis(id, SAMPLE_DATE);
    const len = Math.hypot(axis.x, axis.y, axis.z);
    assert.ok(Math.abs(len - 1) < 1e-6, `${id} spin axis length ${len} should be 1`);
  }

  // Ceres should tilt ~4 deg from ecliptic north (EQJ ecliptic north = (0, sin(eps), cos(eps)) for right-handed eq->ecl? Let's verify against earth obliquity 23.439 deg!)
  const earth = getSpinAxis('earth', SAMPLE_DATE);
  const eps = (23.4392911 * Math.PI) / 180;
  // In EQJ, earth north pole is (0, 0, 1). Ecliptic north tilted +eps around +X gives (0, -sin(eps), cos(eps))!
  const eclipticNorthEqj = { x: 0, y: -Math.sin(eps), z: Math.cos(eps) };
  const earthDot = earth.x * eclipticNorthEqj.x + earth.y * eclipticNorthEqj.y + earth.z * eclipticNorthEqj.z;
  const earthObliqDeg = (Math.acos(Math.min(1, Math.max(-1, earthDot))) * 180) / Math.PI;
  assert.ok(Math.abs(earthObliqDeg - 23.44) < 0.1, `Earth obliquity was ${earthObliqDeg.toFixed(2)} deg`);

  const ceresRecord = getBodyRecord('ceres');
  const inc = (ceresRecord.elements.inclinationDeg * Math.PI) / 180;
  const node = (ceresRecord.elements.ascendingNodeDeg * Math.PI) / 180;
  const hxEc = Math.sin(inc) * Math.sin(node);
  const hyEc = -Math.sin(inc) * Math.cos(node);
  const hzEc = Math.cos(inc);
  const hEqj = {
    x: hxEc,
    y: hyEc * Math.cos(eps) - hzEc * Math.sin(eps),
    z: hyEc * Math.sin(eps) + hzEc * Math.cos(eps)
  };
  const ceres = getSpinAxis('ceres', SAMPLE_DATE);
  const ceresDot = ceres.x * hEqj.x + ceres.y * hEqj.y + ceres.z * hEqj.z;
  const ceresDeg = (Math.acos(Math.min(1, Math.max(-1, ceresDot))) * 180) / Math.PI;
  assert.ok(Math.abs(ceresDeg - 4) < 0.25, `Ceres tilt from orbital normal was ${ceresDeg.toFixed(2)} deg, expected ~4 deg`);
  assert.ok(ceres.z > 0.85, `Ceres north pole should point broadly north in EQJ (z=${ceres.z.toFixed(3)})`);

  // Venus's IAU north pole lies within ~3 deg of ecliptic north while retrograde spin is carried by negative rotationHours
  const venus = getSpinAxis('venus', SAMPLE_DATE);
  const venusDot = venus.x * eclipticNorthEqj.x + venus.y * eclipticNorthEqj.y + venus.z * eclipticNorthEqj.z;
  assert.ok(venusDot > 0.99, `Venus IAU north pole should stay near ecliptic north (dot=${venusDot})`);
  assert.ok(getBodyRecord('venus').rotationHours < 0, 'Venus rotationHours should be negative for retrograde spin');
});

test('ringed planet inner moons clear their parent ring envelope in scene units', () => {
  const uranus = getBodyRecord('uranus');
  const uranusR = kmToSceneRadius(uranus.radiusKm);
  const miranda = getBodyRecord('miranda');
  const mirandaOrbit = moonOrbitToScene(miranda.orbitRadiusKm, uranusR, uranus.radiusKm, uranus.rings.outerRadii);
  assert.ok(
    mirandaOrbit > uranusR * uranus.rings.outerRadii,
    `Miranda orbit (${mirandaOrbit.toFixed(3)}) must exceed Uranus outer ring (${(uranusR * uranus.rings.outerRadii).toFixed(3)})`
  );

  const saturn = getBodyRecord('saturn');
  const saturnR = kmToSceneRadius(saturn.radiusKm);
  const mimas = getBodyRecord('mimas');
  const mimasOrbit = moonOrbitToScene(mimas.orbitRadiusKm, saturnR, saturn.radiusKm, saturn.rings.outerRadii);
  assert.ok(
    mimasOrbit > saturnR * saturn.rings.outerRadii,
    `Mimas orbit (${mimasOrbit.toFixed(3)}) must exceed Saturn outer ring (${(saturnR * saturn.rings.outerRadii).toFixed(3)})`
  );
});

test('planetary radii and distance compression preserve ordering and invertibility', () => {
  const sunR = kmToSceneRadius(getBodyRecord('sun').radiusKm);
  const jupR = kmToSceneRadius(getBodyRecord('jupiter').radiusKm);
  const satR = kmToSceneRadius(getBodyRecord('saturn').radiusKm);
  const earthR = kmToSceneRadius(getBodyRecord('earth').radiusKm);
  const mercR = kmToSceneRadius(getBodyRecord('mercury').radiusKm);

  assert.ok(sunR > jupR && jupR > satR && satR > earthR && earthR > mercR);
  const earthSceneAu = auToScene(1);
  assert.ok(Math.abs(sceneToAu(earthSceneAu) - 1) < 1e-6);
});

test('static GitHub Pages data snapshots exist and parse cleanly', async () => {
  const expectedFiles = [
    'near-approaches.json',
    'horizons.json',
    'solar-observation.json',
    'earth-observation.json',
    'earth-events.json',
    'space-weather.json',
    'exoplanets.json',
    'tess-candidates.json',
    'pds-targets.json',
    'small-body.json',
    'deep-sky.json'
  ];

  for (const file of expectedFiles) {
    const raw = await fs.readFile(path.join(ROOT, 'public', 'data', file), 'utf8');
    const parsed = JSON.parse(raw);
    assert.ok(parsed && typeof parsed === 'object', `${file} should parse as JSON object`);
  }
});

test('horizons.json spacecraft vectors align in EQJ with astronomy-engine', async () => {
  const raw = await fs.readFile(path.join(ROOT, 'public', 'data', 'horizons.json'), 'utf8');
  const horizons = JSON.parse(raw);
  const jwst = horizons.jwst;
  assert.ok(jwst && Array.isArray(jwst.position) && jwst.position.length === 3);

  const epoch = new Date(jwst.at);
  const earth = HelioVector(Body.Earth, MakeTime(epoch));
  const [jx, jy, jz] = jwst.position;
  const distAu = Math.hypot(jx - earth.x, jy - earth.y, jz - earth.z);
  // JWST orbits Sun-Earth L2 (~0.01 AU beyond Earth). Ecliptic-vs-EQJ mismatch
  // would introduce ~0.3-0.4 AU error in Y/Z depending on season.
  assert.ok(distAu < 0.02, `JWST-Earth EQJ distance was ${distAu.toFixed(4)} AU, expected < 0.02 AU`);
  assert.ok(Math.sign(jz) === Math.sign(earth.z) || Math.abs(earth.z) < 0.02, 'JWST Z sign should match Earth EQJ Z');
});

test('Pluto and Charon spin positively around their inverted IAU pole', () => {
  const plutoAxis = RotationAxis(Body.Pluto, MakeTime(SAMPLE_DATE));
  assert.ok(plutoAxis.spin > 0, `astronomy-engine Pluto spin should be positive, got ${plutoAxis.spin}`);
  assert.ok(getBodyRecord('pluto').rotationHours > 0, 'Pluto rotationHours should be positive for its inverted north pole');
  assert.ok(getBodyRecord('charon').rotationHours > 0, 'Charon rotationHours should be positive for its prograde orbit around Pluto');

  const t0 = new Date('2026-11-14T12:00:00Z');
  const t1 = new Date('2026-11-15T12:00:00Z');
  assert.ok(getSpinAngle('pluto', t1) > getSpinAngle('pluto', t0), 'Pluto spin angle should advance positively');
  assert.ok(getSpinAngle('charon', t1) > getSpinAngle('charon', t0), 'Charon spin angle should advance positively');
});

test('Triton exhibits retrograde orbital angular momentum, nodal advance, and orbit-normal spin pole', () => {
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

  const neptunePole = laplacePoleDirection('triton');
  assert.ok(neptunePole, 'Triton Laplace pole should exist');

  // Verify analytic orbit normal matches instantaneous r x v
  const dtMs = 60_000;
  const r0 = laplaceMoonVectorKm('triton', SAMPLE_DATE);
  const r1 = laplaceMoonVectorKm('triton', new Date(SAMPLE_DATE.getTime() + dtMs));
  const rxv = cross(r0, r1);
  const rxvLen = Math.hypot(rxv.x, rxv.y, rxv.z);
  const rxvUnit = { x: rxv.x / rxvLen, y: rxv.y / rxvLen, z: rxv.z / rxvLen };
  const h = laplaceOrbitNormal('triton', SAMPLE_DATE);
  assert.ok(dot(rxvUnit, h) > 0.99999, 'laplaceOrbitNormal must match r x v');

  // Retrograde orbit: angular momentum points ~157 deg from Neptune pole (cos ~ -0.922)
  const cosInc = dot(h, neptunePole);
  assert.ok(cosInc < -0.9, `Triton orbit normal should be retrograde relative to Neptune pole (cos=${cosInc.toFixed(4)})`);

  // Nodal advance: ascending node on Neptune Laplace plane increases over decades,
  // so h(t0) x h(t1) aligns positively with Neptune's pole.
  const h2000 = laplaceOrbitNormal('triton', new Date('2000-01-01T12:00:00Z'));
  const h2050 = laplaceOrbitNormal('triton', new Date('2050-01-01T12:00:00Z'));
  const nodeDeltaDot = dot(cross(h2000, h2050), neptunePole);
  assert.ok(nodeDeltaDot > 0, `Triton retrograde node must advance (positive around Neptune pole), got ${nodeDeltaDot}`);

  // Triton's spin pole is perpendicular to its instantaneous orbital plane (~22.8 deg off Neptune pole)
  const spinAxis = getSpinAxis('triton', SAMPLE_DATE);
  assert.ok(Math.abs(dot(spinAxis, h)) > 0.9999, 'Triton spin axis must be perpendicular to its instantaneous orbital plane');
  const tiltFromNeptuneDeg = (Math.acos(Math.min(1, Math.max(-1, dot(spinAxis, neptunePole)))) * 180) / Math.PI;
  assert.ok(tiltFromNeptuneDeg > 20 && tiltFromNeptuneDeg < 25, `Triton spin axis tilt from Neptune pole was ${tiltFromNeptuneDeg.toFixed(2)} deg`);
  assert.ok(dot(spinAxis, h) < 0 && getBodyRecord('triton').rotationHours < 0, 'Triton IAU north pole (-h) pairs with negative rotationHours');
});

test('circular fallback scene Z sign matches EQJ-to-scene mapping', () => {
  // EQJ (x, y, z) -> scene (x, z, -y)
  const angle = 0.8;
  const inc = 0.25;
  const eqj = { x: Math.cos(angle), y: Math.sin(angle) * Math.cos(inc), z: Math.sin(angle) * Math.sin(inc) };
  const [sx, sy, sz] = heliocentricToScene(eqj);
  const scale = Math.hypot(sx, sy, sz);
  assert.ok(Math.abs(sx - scale * Math.cos(angle)) < 1e-9);
  assert.ok(Math.abs(sy - scale * Math.sin(angle) * Math.sin(inc)) < 1e-9);
  assert.ok(Math.abs(sz - (-scale * Math.sin(angle) * Math.cos(inc))) < 1e-9);
});

test('NASA and JPL physical parameters and moon counts are aligned', () => {
  const ceres = getBodyRecord('ceres');
  assert.equal(ceres.radiusKm, 482.6);
  assert.equal(ceres.polarRadiusKm, 445.6);
  assert.equal(getBodyRecord('tethys').radiusKm, 531.1);
  assert.equal(getBodyRecord('dione').radiusKm, 561.4);
  assert.equal(getBodyRecord('titania').radiusKm, 788.9);

  assert.equal(BODY_FACTS.uranus.moons, 29);
  assert.equal(BODY_FACTS.jupiter.moons, 115);
  assert.equal(BODY_FACTS.saturn.moons, 293);
  assert.equal(BODY_FACTS.neptune.moons, 16);
  assert.equal(BODY_FACTS.pluto.moons, 5);
  assert.equal(BODY_FACTS.titania.gravity, '0.365 m/s²');
  assert.equal(BODY_FACTS.oberon.gravity, '0.354 m/s²');
  assert.equal(BODY_FACTS.tethys.gravity, '0.146 m/s²');
});
