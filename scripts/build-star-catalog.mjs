#!/usr/bin/env node
/**
 * Builds compact binary deep-sky assets from open astronomical catalogues
 * (Hipparcos / Yale Bright Star via d3-celestial MIT dataset):
 *
 * 1. `public/data/stars.bin` — real J2000 stars sorted brightest-first (V <= 7.2),
 *    with Ballesteros (2012) B–V blackbody chromaticity.
 *    Record layout (12 bytes/star, little-endian):
 *      int16 x, int16 y, int16 z (unit vector in Orbitim scene axes, scaled by 32767)
 *      uint8 r, uint8 g, uint8 b (linear-calibrated star tint)
 *      uint8 magEncoded (clamp((mag + 2.0) / 10.0, 0, 1) * 255)
 *      uint8 spikeEncoded (0..255 optical diffraction spike weight)
 *      uint8 reserved (0)
 *
 * 2. `public/data/constellations.bin` — all 88 IAU constellation asterisms
 *    (89 figure paths including Serpens Caput/Cauda) as unit-sphere line segment
 *    pairs in Orbitim scene axes (`Float32Array`, 6 floats per segment).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const DEG = Math.PI / 180;
const MAG_LIMIT = 7.2;

/**
 * Converts J2000 RA (degrees, -180..360) and Dec (degrees) into a unit vector
 * in Orbitim's EQJ-mapped scene axes: EQJ (x, y, z) -> scene (x, z, -y).
 */
function raDecToScene(raDeg, decDeg) {
  const ra = ((raDeg % 360) + 360) % 360;
  const raRad = ra * DEG;
  const decRad = decDeg * DEG;
  const cosDec = Math.cos(decRad);
  const x = cosDec * Math.cos(raRad);
  const yEqj = cosDec * Math.sin(raRad);
  const zEqj = Math.sin(decRad);
  return [x, zEqj, -yEqj];
}

/**
 * Ballesteros (2012) B–V colour index to effective blackbody temperature (K),
 * mapped to a physically restrained sRGB chromaticity suitable for space stars.
 */
function bvToRgb(bvRaw) {
  const bv = Number.isFinite(bvRaw) ? Math.max(-0.4, Math.min(2.0, bvRaw)) : 0.65;
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));

  // Tanner Helland / Mitchell Charity blackbody fit tuned for stellar white balance (5772K ≈ pure white).
  let r, g, b;
  const k = t / 100;
  if (k <= 66) {
    r = 1;
    g = Math.max(0, Math.min(1, (99.4708025861 * Math.log(Math.max(k, 1)) - 161.1195681661) / 255));
    b = k <= 19 ? 0 : Math.max(0, Math.min(1, (138.5177312231 * Math.log(k - 10) - 305.0447927307) / 255));
  } else {
    r = Math.max(0, Math.min(1, (329.698727446 * Math.pow(k - 60, -0.1332047592)) / 255));
    g = Math.max(0, Math.min(1, (288.1221695283 * Math.pow(k - 60, -0.0755148492)) / 255));
    b = 1;
  }

  // Blend slightly toward neutral white so subtle stellar hues look photographic rather than neon.
  const sat = 0.62;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  r = Math.max(0, Math.min(1, lum + (r - lum) * sat));
  g = Math.max(0, Math.min(1, lum + (g - lum) * sat));
  b = Math.max(0, Math.min(1, lum + (b - lum) * sat));

  const peak = Math.max(r, g, b, 1e-4);
  return [
    Math.round((r / peak) * 255),
    Math.round((g / peak) * 255),
    Math.round((b / peak) * 255)
  ];
}

async function buildStars() {
  const url = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/stars.8.json';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`stars.8.json HTTP ${res.status}`);
  const geo = await res.json();

  const stars = [];
  for (const f of geo.features ?? []) {
    const mag = Number(f?.properties?.mag);
    const coords = f?.geometry?.coordinates;
    if (!Number.isFinite(mag) || mag > MAG_LIMIT || !Array.isArray(coords) || coords.length < 2) continue;
    const raDeg = Number(coords[0]);
    const decDeg = Number(coords[1]);
    if (!Number.isFinite(raDeg) || !Number.isFinite(decDeg)) continue;
    const bv = Number(f?.properties?.bv);
    stars.push({ id: f.id, raDeg, decDeg, mag, bv });
  }

  // Brightest first so low-tier devices can trivially slice the leading N stars.
  stars.sort((a, b) => a.mag - b.mag);

  // Sanity-check Sirius (Hipparcos 32349, mag ~ -1.46, RA ~ 101.29 deg, Dec ~ -16.72 deg)
  const sirius = stars[0];
  console.log('[stars] brightest:', sirius);
  if (Math.abs(sirius.mag - -1.46) > 0.1 || Math.abs(sirius.decDeg - -16.72) > 0.5) {
    throw new Error(`Unexpected brightest star (expected Sirius): ${JSON.stringify(sirius)}`);
  }

  const STRIDE = 12;
  const headerBytes = 8; // uint32 magic ('STR1'), uint32 count
  const buf = new ArrayBuffer(headerBytes + stars.length * STRIDE);
  const view = new DataView(buf);
  view.setUint32(0, 0x53545231, true); // 'STR1'
  view.setUint32(4, stars.length, true);

  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const [x, y, z] = raDecToScene(s.raDeg, s.decDeg);
    const [r, g, b] = bvToRgb(s.bv);
    const magNorm = Math.max(0, Math.min(1, (s.mag + 2.0) / 10.0));
    const spikeNorm = s.mag < 1.5 ? Math.max(0, Math.min(1, (1.5 - s.mag) / 3.0)) : 0;

    const off = headerBytes + i * STRIDE;
    view.setInt16(off + 0, Math.round(x * 32767), true);
    view.setInt16(off + 2, Math.round(y * 32767), true);
    view.setInt16(off + 4, Math.round(z * 32767), true);
    view.setUint8(off + 6, r);
    view.setUint8(off + 7, g);
    view.setUint8(off + 8, b);
    view.setUint8(off + 9, Math.round(magNorm * 255));
    view.setUint8(off + 10, Math.round(spikeNorm * 255));
    view.setUint8(off + 11, 0);
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  const outPath = path.join(DATA_DIR, 'stars.bin');
  await fs.writeFile(outPath, Buffer.from(buf));
  console.log(`[stars] wrote ${stars.length} Hipparcos stars (V <= ${MAG_LIMIT}) to ${outPath} (${(buf.byteLength / 1024).toFixed(1)} KB)`);
}

async function buildConstellations() {
  const url = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`constellations.lines.json HTTP ${res.status}`);
  const geo = await res.json();

  const segments = [];
  let figureCount = 0;
  for (const f of geo.features ?? []) {
    const lines = f?.geometry?.coordinates;
    if (!Array.isArray(lines)) continue;
    figureCount++;
    for (const polyline of lines) {
      if (!Array.isArray(polyline) || polyline.length < 2) continue;
      for (let i = 0; i < polyline.length - 1; i++) {
        const a = raDecToScene(Number(polyline[i][0]), Number(polyline[i][1]));
        const b = raDecToScene(Number(polyline[i + 1][0]), Number(polyline[i + 1][1]));
        segments.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
    }
  }

  const floats = new Float32Array(segments);
  const outPath = path.join(DATA_DIR, 'constellations.bin');
  await fs.writeFile(outPath, Buffer.from(floats.buffer));
  console.log(`[constellations] wrote ${figureCount} IAU figures (${segments.length / 6} segments) to ${outPath} (${(floats.byteLength / 1024).toFixed(1)} KB)`);
}

await buildStars();
await buildConstellations();
