import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { getBodyRecord } from '../../src/lib/ephemeris/bodies.ts';
import { getSpinAxis } from '../../src/lib/ephemeris/rotation.ts';
import { auToScene, kmToSceneRadius, moonOrbitToScene, sceneToAu } from '../../src/lib/scale.ts';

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
