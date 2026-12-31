import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Body, Ecliptic, GeoVector, HelioVector, MakeTime, RotationAxis } from 'astronomy-engine';
import { BODY_FACTS, getBodyFacts } from '../../src/data/bodyFacts.ts';
import { getExploration } from '../../src/data/missions.ts';
import { isSpacecraftActive, SPACECRAFT, spacecraftPosition } from '../../src/data/spacecraft.ts';
import { ALL_BODIES, getBodyRecord, getMoonsOf } from '../../src/lib/ephemeris/bodies.ts';
import { upcomingEvents } from '../../src/lib/ephemeris/events.ts';
import { laplaceMoonVectorKm, laplaceOrbitNormal, laplacePoleDirection } from '../../src/lib/ephemeris/moonElements.ts';
import { getHeliocentric } from '../../src/lib/ephemeris/positions.ts';
import { getEquatorialSceneFrame, getSpinAngle, getSpinAxis, getTidalLockAngle, getVisibleSurfaceAngle } from '../../src/lib/ephemeris/rotation.ts';
import { auToScene, heliocentricToScene, kmToSceneRadius, moonOrbitToScene, sceneToAu, trueLocalMoonOrbitToScene, trueLocalMoonRadiusToScene } from '../../src/lib/scale.ts';
import { compareBodySizes, formatTravelDuration, measurePairSeparation } from '../../src/lib/ephemeris/measure.ts';
import { formatDataRate, parseDsnXml } from '../../src/services/dsnNow.ts';
import { buildGibsSnapshotUrl, clampGibsDate, GIBS_LAYERS, shiftGibsDate } from '../../src/services/gibs.ts';
import { DEEP_SKY_SKY_MARKERS } from '../../src/data/deepSkySkyMarkers.ts';
import { parseTLE } from '../../src/services/tle.ts';
import { serializeShareState } from '../../src/lib/urlState.ts';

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
    'deep-sky.json',
    'dsn-now.json'
  ];

  for (const file of expectedFiles) {
    const raw = await fs.readFile(path.join(ROOT, 'public', 'data', file), 'utf8');
    const parsed = JSON.parse(raw);
    assert.ok(parsed && typeof parsed === 'object', `${file} should parse as JSON object`);
  }

  // Verify precompiled binary Hipparcos star & 88-IAU constellation catalogues
  const starsBuf = await fs.readFile(path.join(ROOT, 'public', 'data', 'stars.bin'));
  const starsView = new DataView(starsBuf.buffer, starsBuf.byteOffset, starsBuf.byteLength);
  assert.equal(starsView.getUint32(0, true), 0x53545231, 'stars.bin magic header');
  assert.ok(starsView.getUint32(4, true) > 15000, 'stars.bin should hold >15,000 Hipparcos stars');

  const constBuf = await fs.readFile(path.join(ROOT, 'public', 'data', 'constellations.bin'));
  assert.ok(constBuf.byteLength % 24 === 0 && constBuf.byteLength / 24 > 600, 'constellations.bin should hold 88 IAU figures');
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
  const jupiter = getBodyRecord('jupiter');
  assert.equal(jupiter.radiusKm, 71488);
  assert.equal(jupiter.polarRadiusKm, 66842);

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

test('small-body.json resolves periodic comets with full precision and space-weather.json has no 429 failures', async () => {
  const sb = JSON.parse(await fs.readFile(path.join(ROOT, 'public', 'data', 'small-body.json'), 'utf8'));
  assert.equal(sb['1p/halley']?.kind, 'resolved');
  assert.equal(sb['2p/encke']?.kind, 'resolved');
  // Full precision (full-prec=1) yields > 6 decimal digits rather than 3 significant figures
  assert.ok(String(sb.ceres?.record?.semiMajorAu ?? '').length > 6, 'Ceres semiMajorAu should keep full SBDB precision');

  const sw = JSON.parse(await fs.readFile(path.join(ROOT, 'public', 'data', 'space-weather.json'), 'utf8'));
  for (const stream of sw.impactStreams ?? []) {
    assert.equal(stream.error, null, `DONKI impact stream ${stream.id} should not carry a rate-limit error`);
  }
});

test('no sibling moons overlap and all moons clear parent disc/rings across all systems', () => {
  for (const parent of ALL_BODIES.filter((b) => b.kind === 'planet' || b.kind === 'dwarf')) {
    const moons = getMoonsOf(parent.id).slice().sort((a, b) => a.orbitRadiusKm - b.orbitRadiusKm);
    if (moons.length === 0) continue;
    const pR = kmToSceneRadius(parent.radiusKm);
    const ringOuter = parent.rings ? pR * parent.rings.outerRadii : 0;
    let prev = null;
    for (const moon of moons) {
      const mR = kmToSceneRadius(moon.radiusKm);
      const orbit = moonOrbitToScene(moon.orbitRadiusKm, pR, parent.radiusKm, parent.rings?.outerRadii);
      assert.ok(
        orbit - mR > Math.max(pR, ringOuter),
        `${moon.id} (${orbit.toFixed(2)} - ${mR.toFixed(2)}) must clear ${parent.id} envelope (${Math.max(pR, ringOuter).toFixed(2)})`
      );
      if (prev) {
        assert.ok(
          orbit - mR > prev.orbit + prev.mR,
          `${moon.id} overlaps sibling ${prev.id} around ${parent.id}`
        );
      }
      prev = { id: moon.id, orbit, mR };
    }
  }
});

test('sceneToAu inverts deep-space distances beyond 100 AU (Voyager 1 at 172 AU)', () => {
  for (const au of [0.39, 1, 30.1, 144, 172.5]) {
    const recovered = sceneToAu(auToScene(au));
    assert.ok(Math.abs(recovered - au) < 1e-5, `sceneToAu(auToScene(${au})) returned ${recovered}`);
  }
});

test('Moon IAU frame faces Earth within physical libration and tidally locked moons face parent', () => {
  const frameM = getEquatorialSceneFrame('moon', SAMPLE_DATE);
  const spinM = getSpinAngle('moon', SAMPLE_DATE);
  const pmScene = {
    x: Math.cos(spinM) * frameM.xAxis.x - Math.sin(spinM) * frameM.zAxis.x,
    y: Math.cos(spinM) * frameM.xAxis.y - Math.sin(spinM) * frameM.zAxis.y,
    z: Math.cos(spinM) * frameM.xAxis.z - Math.sin(spinM) * frameM.zAxis.z
  };
  const eH = getHeliocentric('earth', SAMPLE_DATE);
  const mH = getHeliocentric('moon', SAMPLE_DATE);
  const m2e = { x: eH.x - mH.x, y: eH.z - mH.z, z: -(eH.y - mH.y) };
  const m2eLen = Math.hypot(m2e.x, m2e.y, m2e.z);
  const librationDeg = (Math.acos(Math.min(1, Math.max(-1, (pmScene.x * m2e.x + pmScene.y * m2e.y + pmScene.z * m2e.z) / m2eLen))) * 180) / Math.PI;
  assert.ok(librationDeg < 9, `Moon prime meridian should face Earth within libration (<9°), got ${librationDeg.toFixed(2)}°`);

  // Check tidal lock angle helper aims +X_local directly at parent
  const ioFrame = getEquatorialSceneFrame('io', SAMPLE_DATE);
  const jPos = { x: 100, y: 0, z: 0 };
  const ioPos = { x: 120, y: 0, z: 5 };
  const theta = getTidalLockAngle(ioPos, jPos, ioFrame);
  const aim = {
    x: Math.cos(theta) * ioFrame.xAxis.x - Math.sin(theta) * ioFrame.zAxis.x,
    y: Math.cos(theta) * ioFrame.xAxis.y - Math.sin(theta) * ioFrame.zAxis.y,
    z: Math.cos(theta) * ioFrame.xAxis.z - Math.sin(theta) * ioFrame.zAxis.z
  };
  const toParent = { x: jPos.x - ioPos.x, y: jPos.y - ioPos.y, z: jPos.z - ioPos.z };
  const tpLen = Math.hypot(toParent.x, toParent.y, toParent.z);
  const dot = (aim.x * toParent.x + aim.y * toParent.y + aim.z * toParent.z) / tpLen;
  assert.ok(dot > 0.99, `Tidally locked moon aim should point at parent (dot=${dot.toFixed(4)})`);

  // Venus radar uses solid-body spin while cloud deck uses 4-day super-rotation
  assert.equal(getVisibleSurfaceAngle('venus', SAMPLE_DATE, true), getSpinAngle('venus', SAMPLE_DATE));
  assert.notEqual(getVisibleSurfaceAngle('venus', SAMPLE_DATE, false), getSpinAngle('venus', SAMPLE_DATE));
});

test('spacecraft launch gating and Horizons velocity propagation work as specified', () => {
  const jwst = SPACECRAFT.find((c) => c.id === 'jwst');
  assert.ok(jwst);
  assert.equal(isSpacecraftActive(jwst, new Date('1969-07-20T20:17:00Z')), false);
  assert.equal(isSpacecraftActive(jwst, new Date('2026-11-28T12:00:00Z')), true);

  const voyager1 = SPACECRAFT.find((c) => c.id === 'voyager1');
  const epoch = new Date('2026-11-28T00:00:00Z');
  const live = {
    epochMs: epoch.getTime(),
    position: { x: 10, y: 20, z: 30 },
    velocity: { x: 0.01, y: -0.02, z: 0.03 },
    source: 'JPL Horizons API'
  };
  const twoDaysLater = new Date(epoch.getTime() + 2 * 86_400_000);
  const propagated = spacecraftPosition(voyager1, twoDaysLater, live);
  assert.ok(Math.abs(propagated.x - 10.02) < 1e-9);
  assert.ok(Math.abs(propagated.y - 19.96) < 1e-9);
  assert.ok(Math.abs(propagated.z - 30.06) < 1e-9);
});

test('conjunction bisection resolves ecliptic longitude crossing to sub-arcminute precision', () => {
  const events = upcomingEvents(SAMPLE_DATE);
  const conj = events.find((e) => e.id === 'conjunction');
  assert.ok(conj && conj.meta?.conjunctionPair, 'Upcoming conjunction should include pair metadata');
  const [idA, idB] = conj.meta.conjunctionPair;
  const lonA = Ecliptic(GeoVector(getBodyRecord(idA).engineBody, MakeTime(conj.date), true)).elon;
  const lonB = Ecliptic(GeoVector(getBodyRecord(idB).engineBody, MakeTime(conj.date), true)).elon;
  let diff = Math.abs(lonA - lonB) % 360;
  if (diff > 180) diff = 360 - diff;
  assert.ok(diff < 0.01, `Refined conjunction longitude difference should be <0.01°, got ${diff.toFixed(4)}°`);
});

test('TLE parser handles CRLF, blank lines, and nameless 2-line entries; URL state preserves empty groups & reverse rate', () => {
  const sample = `\r\nISS (ZARYA)\r\n1 25544U 98067A   26201.55430556  .00016717  00000-0  30000-3 0  9998\r\n2 25544  51.6397 270.1063 0005092 339.2481  20.8322 15.49002605369346\r\n\r\n1 48274U 21035A   26201.50000000  .00005000  00000-0  10000-3 0  9991\r\n2 48274  41.4789 123.4567 0001234  45.6789 314.3210 15.61000000123456\r\n`;
  const parsed = parseTLE(sample, 'stations');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'ISS (ZARYA)');
  assert.equal(parsed[1].name, 'NORAD 48274');

  const serialized = serializeShareState({
    date: SAMPLE_DATE,
    multiplier: -86400,
    playing: true,
    groups: [],
    body: 'mars',
    mode: 'scientific'
  });
  assert.ok(serialized.includes('g=none'), `Expected g=none in ${serialized}`);
  assert.ok(serialized.includes('r=-86400'), `Expected r=-86400 in ${serialized}`);
});

test('all 30 bodies carry TR facts and exploration histories', () => {
  for (const body of ALL_BODIES) {
    const trFacts = getBodyFacts(body.id, 'tr');
    assert.ok(trFacts.tagline.length > 0, `Missing TR tagline for ${body.id}`);
    const exploration = getExploration(body.id);
    assert.ok(exploration && exploration.milestones.length > 0, `Missing exploration history for ${body.id}`);
  }
});

test('Phase 5: all 10 spacecraft carry Horizons vectors, true-local scale preserves 1:1 ratios, and measure/shadow tools compute accurately', async () => {
  const horizons = JSON.parse(await fs.readFile(path.join(ROOT, 'public', 'data', 'horizons.json'), 'utf8'));
  const expectedIds = ['voyager1', 'voyager2', 'newhorizons', 'parker', 'jwst', 'bepicolombo', 'europaclipper', 'juice', 'psyche', 'mmx'];
  assert.equal(SPACECRAFT.length, expectedIds.length);
  for (const id of expectedIds) {
    assert.ok(horizons[id]?.position?.length === 3, `Missing Horizons vector for ${id}`);
  }

  // BepiColombo entered Mercury orbit in Nov 2026: Horizons vector should lie right beside Mercury.
  const bepiEpoch = new Date(horizons.bepicolombo.at);
  const merc = HelioVector(Body.Mercury, MakeTime(bepiEpoch));
  const [bx, by, bz] = horizons.bepicolombo.position;
  const bepiMercDist = Math.hypot(bx - merc.x, by - merc.y, bz - merc.z);
  assert.ok(bepiMercDist < 0.01, `BepiColombo should be at Mercury (<0.01 AU), got ${bepiMercDist.toFixed(5)} AU`);

  // True 1:1 local scale preserves exact Earth–Moon separation (60.27 R_E) and radius ratio (0.2725).
  const earth = getBodyRecord('earth');
  const moon = getBodyRecord('moon');
  const earthSceneR = kmToSceneRadius(earth.radiusKm);
  const localMoonOrbit = trueLocalMoonOrbitToScene(moon.orbitRadiusKm, earthSceneR, earth.radiusKm);
  const localMoonR = trueLocalMoonRadiusToScene(moon.radiusKm, earthSceneR, earth.radiusKm);
  assert.ok(Math.abs(localMoonOrbit / earthSceneR - 60.27) < 0.1, `Expected ~60.27 R_E, got ${(localMoonOrbit / earthSceneR).toFixed(2)}`);
  assert.ok(Math.abs(localMoonR / earthSceneR - 0.2725) < 0.002, `Expected ~0.2725 R_E, got ${(localMoonR / earthSceneR).toFixed(4)}`);

  // Comparator & Space Ruler accuracy
  const sunEarth = compareBodySizes('sun', 'earth');
  assert.ok(Math.abs(sunEarth.radiusRatio - 109.1) < 0.3, `Expected Sun/Earth ~109.1x, got ${sunEarth.radiusRatio.toFixed(2)}`);
  const earthMoon = measurePairSeparation({ kind: 'body', id: 'earth' }, { kind: 'body', id: 'moon' }, SAMPLE_DATE);
  assert.ok(earthMoon.distanceKm > 350_000 && earthMoon.distanceKm < 410_000, `Unexpected Earth-Moon distance ${earthMoon.distanceKm}`);
  assert.ok(earthMoon.lightOneWaySec > 1.15 && earthMoon.lightOneWaySec < 1.4, `Unexpected Earth-Moon light time ${earthMoon.lightOneWaySec}`);
  assert.ok(formatTravelDuration(earthMoon.lightOneWaySec, 'tr').endsWith('sn'));

  // Galilean shadow transit finder discovers an upcoming shadow crossing within 4 days
  const events = upcomingEvents(SAMPLE_DATE);
  const shadow = events.find((e) => e.id === 'galilean-shadow');
  assert.ok(shadow && shadow.focusBody === 'jupiter', 'Expected an upcoming Galilean moon shadow transit on Jupiter');
  const daysAhead = (shadow.date.getTime() - SAMPLE_DATE.getTime()) / 86_400_000;
  assert.ok(daysAhead >= 0 && daysAhead <= 4, `Galilean shadow transit should occur within 4 days, got ${daysAhead.toFixed(2)} d`);
});

test('Phase 6: DSN Now XML parser, GIBS daily Earth layers, and deep-sky celestial markers resolve cleanly', async () => {
  const sampleXml = `<dsn>
    <station name="mdscc" friendlyName="Madrid" timeUTC="1798698794000" timeZoneOffset="3600000.0"/>
    <dish name="DSS63" azimuthAngle="97" elevationAngle="26" windSpeed="5" isArray="false" activity="Spacecraft Telemetry">
      <downSignal active="true" signalType="data" dataRate="160" frequency="0" band="X" power="-160" spacecraft="VGR1" spacecraftID="-31"/>
      <target name="VGR1" id="31" uplegRange="-1" downlegRange="-1" rtlt="-1"/>
    </dish>
    <station name="cdscc" friendlyName="Canberra" timeUTC="1798698794000" timeZoneOffset="39600000.0"/>
    <dish name="DSS43" azimuthAngle="271" elevationAngle="38" windSpeed="11" isArray="false" activity="Spacecraft Telemetry">
      <upSignal active="true" signalType="data" dataRate="0" frequency="0" band="X" power="18" spacecraft="NHPC" spacecraftID="-98"/>
      <downSignal active="true" signalType="data" dataRate="749.4" frequency="0" band="X" power="-150" spacecraft="NHPC" spacecraftID="-98"/>
      <target name="NHPC" id="98" uplegRange="-1" downlegRange="-1" rtlt="33000"/>
    </dish>
    <timestamp>1798698794000</timestamp>
  </dsn>`;

  const parsed = parseDsnXml(sampleXml, true);
  assert.equal(parsed.stations.length, 2);
  assert.equal(parsed.activeLinks.length, 2);
  const vgr1 = parsed.activeLinks.find((l) => l.orbitimSpacecraftId === 'voyager1');
  const nh = parsed.activeLinks.find((l) => l.orbitimSpacecraftId === 'newhorizons');
  assert.ok(vgr1 && vgr1.dishName === 'DSS63' && vgr1.hasDownlink && !vgr1.hasUplink);
  assert.ok(nh && nh.hasUplink && nh.hasDownlink && nh.rtltSeconds === 33000);
  assert.equal(formatDataRate(160), '160 bps');
  assert.equal(formatDataRate(28_590_000), '28.59 Mbps');

  // Verify GIBS layer catalogue, URL construction & date bounds
  assert.equal(GIBS_LAYERS.length, 6);
  const now = new Date('2026-12-31T06:00:00Z');
  assert.equal(clampGibsDate('2099-01-01', now), '2026-12-30');
  assert.equal(clampGibsDate('2010-05-01', now), '2020-01-01');
  assert.equal(shiftGibsDate('2026-12-29', -2, now), '2026-12-27');
  const url = buildGibsSnapshotUrl('fires', '2026-12-29');
  assert.ok(url.includes('wvs.earthdata.nasa.gov/api/v1/snapshot'));
  assert.ok(url.includes('VIIRS_NOAA20_Thermal_Anomalies_375m_All'));

  // Verify every celestial-sphere deep-sky marker resolves in deep-sky.json
  const deepSky = JSON.parse(await fs.readFile(path.join(ROOT, 'public', 'data', 'deep-sky.json'), 'utf8'));
  assert.ok(DEEP_SKY_SKY_MARKERS.length >= 10);
  for (const marker of DEEP_SKY_SKY_MARKERS) {
    const entry = deepSky[marker.nedQuery.toLowerCase()];
    assert.ok(entry && entry.kind === 'resolved' && entry.record, `Missing NED record for sky marker ${marker.code}`);
  }
});
