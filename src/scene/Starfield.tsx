import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getStarfieldTexture } from '../lib/textures/registry';
import { graphicsTier } from '../lib/device';
import { BRIGHT_STARS, CONSTELLATIONS, NORTH_GALACTIC_POLE } from '../data/constellations';
import { useViewSettings } from './viewSettings';

/** Radius of the deep sky dome, well inside the camera's far clip plane. */
const SKY_RADIUS = 40000;
/** Radius where resolved stars and constellation segments sit in front of the sky dome. */
const STAR_RADIUS = SKY_RADIUS * 0.92;
/** Background star population scaled cleanly to device capability. */
const DEEP_STAR_COUNT = graphicsTier === 'high' ? 22000 : 10000;
/** Extra faint micro-dust points seeded inside rich Milky Way star clouds. */
const GALACTIC_CLOUD_COUNT = graphicsTier === 'high' ? 8000 : 3500;
const TOTAL_FIELD_STARS = DEEP_STAR_COUNT + GALACTIC_CLOUD_COUNT;

/** Angular thickness of the galactic plane in radians of galactic latitude. */
const GALACTIC_THICKNESS = 0.21;
/** Galactic center direction in J2000 equatorial coordinates (Sagittarius A*). */
const GALACTIC_CENTER = { ra: 17.7611, dec: -29.0078 };

const DEG = Math.PI / 180;

/**
 * Planckian / spectral class palette from hot O/B blue-white stars through solar
 * G yellow-white to cool K/M amber-orange giants. Weighted towards realistic sky
 * frequencies (A/F/G most common in visible light, rare hot blue and deep amber).
 */
const STAR_COLORS = [
  '#9ab4ff', // O/B blue
  '#b4c7ff', // B blue-white
  '#d8e2ff', // A white-blue
  '#f4f6ff', // A pure white
  '#fff8ef', // F warm white
  '#fff1db', // G solar
  '#ffdfb4', // K pale amber
  '#ffbe85'  // M/K orange-amber
];

/**
 * Unit vector in the J2000 mean-equator (EQJ) scene frame from RA (hours) and
 * Dec (degrees). Eastward RA turns anticlockwise viewed from the north pole.
 */
function equatorialDirection(raHours: number, decDeg: number, target: THREE.Vector3): THREE.Vector3 {
  const ra = raHours * 15 * DEG;
  const dec = decDeg * DEG;
  const cosDec = Math.cos(dec);
  return target.set(cosDec * Math.cos(ra), Math.sin(dec), -cosDec * Math.sin(ra));
}

/**
 * Orthonormal rotation orienting the Milky Way sphere texture (equatorial band
 * along local y = 0, Galactic Center at texture center u = 0.5 -> +X) into the
 * J2000 equatorial frame matching `BRIGHT_STARS` and `NORTH_GALACTIC_POLE`.
 */
function createGalacticSkyQuaternion(): THREE.Quaternion {
  const up = equatorialDirection(NORTH_GALACTIC_POLE.ra, NORTH_GALACTIC_POLE.dec, new THREE.Vector3()).normalize();
  const center = equatorialDirection(GALACTIC_CENTER.ra, GALACTIC_CENTER.dec, new THREE.Vector3()).normalize();
  // Project center orthogonal to galactic pole to guarantee an exact orthonormal frame.
  const xAxis = center.clone().addScaledVector(up, -center.dot(up)).normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, up).normalize();
  const basis = new THREE.Matrix4().makeBasis(xAxis, up, zAxis);
  return new THREE.Quaternion().setFromRotationMatrix(basis);
}

interface StarBuffers {
  positions: Float32Array;
  colors: Float32Array;
  /** CSS-pixel diameter before DPR scaling. */
  sizes: Float32Array;
  phases: Float32Array;
  twinkles: Float32Array;
  /** 0..1 optical diffraction cross weight (only prominent stars). */
  spikes: Float32Array;
}

function allocate(count: number): StarBuffers {
  return {
    positions: new Float32Array(count * 3),
    colors: new Float32Array(count * 3),
    sizes: new Float32Array(count),
    phases: new Float32Array(count),
    twinkles: new Float32Array(count),
    spikes: new Float32Array(count)
  };
}

/** Deterministic hash in [0, 1) so the sky stays identical across reloads. */
function rand(i: number, salt: number): number {
  const value = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** Smooth 3D value noise used only at startup for realistic star clustering & dust rifts. */
function hash3(x: number, y: number, z: number): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return v - Math.floor(v);
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;

  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

function fbm3(v: THREE.Vector3, scale: number): number {
  const x = v.x * scale;
  const y = v.y * scale;
  const z = v.z * scale;
  return 0.55 * noise3(x, y, z) + 0.3 * noise3(x * 2.1, y * 2.1, z * 2.1) + 0.15 * noise3(x * 4.3, y * 4.3, z * 4.3);
}

/**
 * Realistic multi-scale background star field:
 * 1) `DEEP_STAR_COUNT` field stars shaped by galactic latitude, organic star clusters,
 *    and dark interstellar dust lanes along the Milky Way midplane.
 * 2) `GALACTIC_CLOUD_COUNT` ultra-fine unresolved star dust crowded into bright clouds.
 */
function createStars(): StarBuffers {
  const buffers = allocate(TOTAL_FIELD_STARS);
  const color = new THREE.Color();
  const pole = equatorialDirection(NORTH_GALACTIC_POLE.ra, NORTH_GALACTIC_POLE.dec, new THREE.Vector3()).normalize();
  const center = equatorialDirection(GALACTIC_CENTER.ra, GALACTIC_CENTER.dec, new THREE.Vector3()).normalize();
  const direction = new THREE.Vector3();

  for (let i = 0; i < TOTAL_FIELD_STARS; i++) {
    const isGalacticDust = i >= DEEP_STAR_COUNT;

    for (let attempt = 0; attempt < 10; attempt++) {
      const salt = attempt * 4;
      const theta = rand(i, salt + 1) * Math.PI * 2;
      const cosPhi = isGalacticDust
        ? (rand(i, salt + 2) - 0.5) * 2
        : rand(i, salt + 2) * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      direction.set(sinPhi * Math.cos(theta), cosPhi, sinPhi * Math.sin(theta));

      const latDot = direction.dot(pole);
      const fromPlane = Math.abs(latDot) / (isGalacticDust ? GALACTIC_THICKNESS * 0.65 : GALACTIC_THICKNESS);
      const bandProfile = Math.exp(-fromPlane * fromPlane);
      const cluster = fbm3(direction, 4.2);

      // Dark dust lane slicing close to the galactic equator near the inner core.
      const centerProx = Math.max(0, direction.dot(center));
      const riftBand = Math.exp(-(latDot * latDot) / 0.0045);
      const dustRift = fbm3(direction, 7.5);
      const extinction = riftBand * Math.max(0, (dustRift - 0.36) * 2.2) * (0.45 + 0.55 * centerProx);

      const density = isGalacticDust
        ? bandProfile * (0.3 + 0.7 * cluster) * (0.55 + 0.45 * centerProx) * Math.max(0.08, 1 - extinction)
        : (0.14 + 0.86 * bandProfile * (0.35 + 0.65 * cluster)) * Math.max(0.22, 1 - extinction * 0.85);

      if (rand(i, salt + 3) < density) break;
    }

    buffers.positions[i * 3] = direction.x * STAR_RADIUS;
    buffers.positions[i * 3 + 1] = direction.y * STAR_RADIUS;
    buffers.positions[i * 3 + 2] = direction.z * STAR_RADIUS;

    // Slight warm tint bias near the older galactic bulge; bluer in spiral arms.
    const centerBias = Math.max(0, direction.dot(center));
    const colorRoll = rand(i, 33);
    const colorIndex = Math.min(
      STAR_COLORS.length - 1,
      Math.floor((colorRoll * 0.82 + centerBias * 0.18) * STAR_COLORS.length)
    );
    color.set(STAR_COLORS[colorIndex]);

    if (isGalacticDust) {
      const mag = Math.pow(rand(i, 34), 2.8);
      const lum = 0.14 + mag * 0.42;
      buffers.colors[i * 3] = color.r * lum;
      buffers.colors[i * 3 + 1] = color.g * lum;
      buffers.colors[i * 3 + 2] = color.b * lum;
      buffers.sizes[i] = 1.05 + mag * 1.1;
      buffers.phases[i] = rand(i, 35);
      buffers.twinkles[i] = 0.03 + rand(i, 38) * 0.06;
      buffers.spikes[i] = 0;
    } else {
      // Steep Pogson-like brightness curve: vast majority faint pinpoints, rare bright stars.
      const rarity = Math.pow(rand(i, 34), 4.2);
      const lum = 0.2 + rarity * 1.15;
      buffers.colors[i * 3] = color.r * lum;
      buffers.colors[i * 3 + 1] = color.g * lum;
      buffers.colors[i * 3 + 2] = color.b * lum;

      buffers.sizes[i] = rarity > 0.72 ? 3.2 + rarity * 3.0 : 1.15 + Math.sqrt(rarity) * 2.1;
      buffers.phases[i] = rand(i, 35);
      buffers.twinkles[i] = rand(i, 36) > 0.78 ? 0.16 + rand(i, 37) * 0.24 : 0.04 + rand(i, 38) * 0.08;
      buffers.spikes[i] = rarity > 0.86 ? (rarity - 0.86) * 4.5 : 0;
    }
  }

  return buffers;
}

/** Named catalogue stars at J2000 coordinates, scaled logarithmically by visual magnitude. */
function createBrightStars(): StarBuffers {
  const buffers = allocate(BRIGHT_STARS.length);
  const color = new THREE.Color();
  const direction = new THREE.Vector3();

  BRIGHT_STARS.forEach((star, i) => {
    equatorialDirection(star.ra, star.dec, direction).multiplyScalar(STAR_RADIUS);
    buffers.positions[i * 3] = direction.x;
    buffers.positions[i * 3 + 1] = direction.y;
    buffers.positions[i * 3 + 2] = direction.z;

    // Slight HDR lift on Sirius, Canopus, Arcturus, Vega so Bloom catches their hot cores cleanly.
    const flux = Math.pow(2.512, 1.5 - star.magnitude);
    const hdrGain = THREE.MathUtils.clamp(0.85 + Math.log1p(flux) * 0.24, 0.8, 1.55);
    color.set(star.color);
    buffers.colors[i * 3] = color.r * hdrGain;
    buffers.colors[i * 3 + 1] = color.g * hdrGain;
    buffers.colors[i * 3 + 2] = color.b * hdrGain;

    // Crisp telescope/naked-eye pinpoint scaling (~5 px faint stars to ~14 px Sirius).
    const magNorm = THREE.MathUtils.clamp((3.4 - star.magnitude) / 4.86, 0, 1);
    buffers.sizes[i] = 4.6 + Math.pow(magNorm, 1.35) * 9.2;
    buffers.phases[i] = rand(i, 51);
    buffers.twinkles[i] = 0.08 + rand(i, 52) * 0.14;
    buffers.spikes[i] = star.magnitude < 1.35 ? THREE.MathUtils.clamp((1.35 - star.magnitude) / 2.6, 0.18, 1) : 0;
  });

  return buffers;
}

/** Endpoint pairs of every constellation figure, as one line-segment buffer. */
function createFigures(): Float32Array {
  const byId = new Map(BRIGHT_STARS.map((star) => [star.id, star]));
  const direction = new THREE.Vector3();
  const segments = CONSTELLATIONS.flatMap((constellation) => constellation.lines);
  const positions = new Float32Array(segments.length * 6);

  segments.forEach(([fromId, toId], i) => {
    for (const [offset, id] of [
      [0, fromId],
      [3, toId]
    ] as const) {
      const star = byId.get(id);
      if (!star) throw new Error(`Constellation figure references unknown star: ${id}`);
      equatorialDirection(star.ra, star.dec, direction).multiplyScalar(STAR_RADIUS * 0.998);
      positions[i * 6 + offset] = direction.x;
      positions[i * 6 + offset + 1] = direction.y;
      positions[i * 6 + offset + 2] = direction.z;
    }
  });

  return positions;
}

/**
 * Sky dome shader: renders the galactic band aligned to J2000 coordinates, lifts
 * crushed shadows from the photographic plate into a subtle high-dynamic-range
 * Milky Way ribbon with warm core, cool outer arms, and dark interstellar dust lanes.
 */
const SKY_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalDir;

  void main() {
    vUv = uv;
    vLocalDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vLocalDir;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x),
        f.y
      ),
      mix(
        mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm(vec3 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      s += a * vnoise(p);
      p = p * 2.07 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return s;
  }

  void main() {
    vec3 dir = normalize(vLocalDir);
    vec3 plate = texture2D(uMap, vUv).rgb;
    float texLum = dot(plate, vec3(0.2126, 0.7152, 0.0722));

    // Lift subtle photographic structure while keeping empty sky deep velvet black.
    float boosted = pow(max(texLum, 0.0), 0.72) * 1.45;

    // Galactic coordinates on the oriented dome: y = latitude, +x = galactic core.
    float lat = dir.y;
    float coreWeight = smoothstep(-0.25, 0.95, dir.x);
    float bandMask = exp(-(lat * lat) / 0.055);
    float thinBand = exp(-(lat * lat) / 0.012);

    float cloud = fbm(dir * 5.5 + vec3(2.4, -1.1, 0.8));
    float detail = fbm(dir * 13.0 + cloud * 1.4);
    float rift = smoothstep(0.43, 0.74, detail) * thinBand * (0.45 + 0.55 * coreWeight);

    // Slow cosmic nebula drift and ionized filament iridescence.
    float drift = uTime * 0.015;
    float filamentFlow = fbm(dir * 8.5 + vec3(drift, -drift * 0.72, drift * 0.54));
    float ionWave = 0.5 + 0.5 * sin(uTime * 0.18 + filamentFlow * 6.28318 + cloud * 3.1);
    float corePulse = 0.94 + 0.06 * sin(uTime * 0.14 + cloud * 2.4);

    // Subtle deep-space backdrop gradient + astronomical Milky Way hues.
    vec3 deepVoid = vec3(0.004, 0.006, 0.014);
    vec3 outerArmHue = mix(vec3(0.088, 0.132, 0.245), vec3(0.082, 0.175, 0.275), ionWave * 0.55);
    vec3 coreBulgeHue = vec3(0.32, 0.23, 0.16) * corePulse;
    vec3 nebulaGlow = mix(vec3(0.11, 0.075, 0.145), vec3(0.155, 0.085, 0.185), ionWave);

    vec3 bandHue = mix(outerArmHue, coreBulgeHue, coreWeight * 0.78);
    float wispy = bandMask * smoothstep(0.28, 0.82, cloud);
    vec3 sky = deepVoid;
    sky += plate * 0.72;
    sky += bandHue * (boosted * 0.36 + wispy * (0.11 + 0.16 * coreWeight));
    sky += nebulaGlow * bandMask * smoothstep(0.50, 0.86, detail) * (0.075 + 0.045 * ionWave);

    // Delicate glittering background stardust scintillation at cosmic scale.
    float dustCells = vnoise(dir * 115.0 + vec3(0.3, 0.7, 1.1));
    float dustShimmer = vnoise(dir * 34.0 + vec3(uTime * 0.22, -uTime * 0.17, uTime * 0.13));
    float microDust = smoothstep(0.76, 0.95, dustCells) * smoothstep(0.38, 0.90, dustShimmer);
    float dustWeight = (0.14 + 0.86 * bandMask) * (0.28 + 0.72 * boosted);
    vec3 dustTint = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.89, 0.74), coreWeight * 0.68);
    sky += dustTint * microDust * dustWeight * 0.095;

    // Dark interstellar dust lanes absorb background starlight along the midplane.
    sky *= 1.0 - rift * 0.68;

    gl_FragColor = vec4(max(sky, deepVoid * 0.5), 1.0);
  }
`;

/**
 * Optical star shader: renders screen-calibrated pinpoint cores with subtle Airy
 * haloes and razor-thin 4-axis diffraction spikes for first-magnitude stars.
 */
const STAR_VERTEX = /* glsl */ `
  attribute vec3 color;
  attribute float aSize;
  attribute float aPhase;
  attribute float aTwinkle;
  attribute float aSpike;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vSpike;

  void main() {
    float p1 = sin(uTime * (0.85 + aPhase * 2.4) + aPhase * 6.2831853);
    float p2 = sin(uTime * (1.7 + aPhase * 3.9) + aPhase * 19.7);
    float wave = 0.65 * p1 + 0.35 * p2;
    vTwinkle = 1.0 + aTwinkle * wave;
    vColor = color;
    vSpike = aSpike;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Constant screen-space angular spot size normalized by DPR so 4K/8K captures stay crisp.
    float pointPx = aSize * mix(1.0, vTwinkle, 0.22) * uPixelRatio;
    gl_PointSize = clamp(pointPx, 1.0, 48.0);
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  uniform float uOpacity;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vSpike;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d2 = dot(uv, uv);
    if (d2 > 0.25) discard;

    float r = sqrt(d2);

    // Razor-sharp Gaussian core + soft optical scatter halo.
    float core = exp(-d2 * 64.0);
    float halo = exp(-d2 * 14.0) * 0.26;
    float outer = exp(-r * 9.0) * 0.08;

    // Faint 4-ray diffraction cross reserved for bright stars.
    float spikeH = exp(-abs(uv.y) * 52.0) * exp(-abs(uv.x) * 6.5);
    float spikeV = exp(-abs(uv.x) * 52.0) * exp(-abs(uv.y) * 6.5);
    float spikes = (spikeH + spikeV) * vSpike * 0.42;

    float alpha = (core + halo + outer + spikes) * clamp(vTwinkle, 0.25, 1.45) * uOpacity;
    if (alpha < 0.003) discard;

    // Hot white-core desaturation reproduces real sensor/eye dynamic response.
    vec3 rgb = mix(vColor, vec3(1.0), clamp(core * 0.55, 0.0, 0.72));
    gl_FragColor = vec4(rgb * alpha, alpha);
  }
`;

interface StarLayerProps {
  buffers: StarBuffers;
  opacity: number;
  pixelRatioRef: { value: number };
  timeRef: { value: number };
}

function StarLayer({ buffers, opacity, pixelRatioRef, timeRef }: StarLayerProps) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        uniforms: {
          uTime: timeRef,
          uPixelRatio: pixelRatioRef,
          uOpacity: { value: opacity }
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      }),
    [opacity, pixelRatioRef, timeRef]
  );

  useEffect(() => {
    material.uniforms.uOpacity.value = opacity;
  }, [material, opacity]);

  useEffect(() => () => material.dispose(), [material]);

  return (
    <points frustumCulled={false} material={material}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffers.positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[buffers.colors, 3]} />
        <bufferAttribute attach="attributes-aSize" args={[buffers.sizes, 1]} />
        <bufferAttribute attach="attributes-aPhase" args={[buffers.phases, 1]} />
        <bufferAttribute attach="attributes-aTwinkle" args={[buffers.twinkles, 1]} />
        <bufferAttribute attach="attributes-aSpike" args={[buffers.spikes, 1]} />
      </bufferGeometry>
    </points>
  );
}

/**
 * Deep sky.
 *
 * Layered in J2000 equatorial coordinates:
 * 1) Galactic-aligned Milky Way dome with lifted dust lanes & warm core bulge,
 * 2) Clustered background pinpoint stars + dense galactic cloud micro-dust,
 * 3) Catalogue first-to-third magnitude stars with subtle diffraction spikes,
 * 4) Faint constellation guide asterisms when enabled.
 */
export function Starfield() {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const textureRef = useRef<THREE.Texture | null>(null);
  const stars = useMemo(createStars, []);
  const brightStars = useMemo(createBrightStars, []);
  const figures = useMemo(createFigures, []);
  const skyQuaternion = useMemo(createGalacticSkyQuaternion, []);
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const pixelRatioUniform = useMemo(() => ({ value: 1 }), []);
  const figuresVisible = useViewSettings((s) => s.figuresVisible);
  const renderQuality = useViewSettings((s) => s.renderQuality);
  const skyTextureUrl = getStarfieldTexture(renderQuality);

  const skyMaterial = useMemo(() => {
    if (!texture) return null;
    return new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: {
        uMap: { value: texture },
        uTime: timeUniform
      },
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false
    });
  }, [texture, timeUniform]);

  useEffect(() => () => skyMaterial?.dispose(), [skyMaterial]);

  useEffect(() => {
    let cancelled = false;
    new THREE.TextureLoader().load(skyTextureUrl, (loaded) => {
      if (cancelled) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = THREE.SRGBColorSpace;
      setTexture((prev) => {
        if (prev && prev !== loaded) prev.dispose();
        textureRef.current = loaded;
        return loaded;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [skyTextureUrl]);

  useEffect(() => {
    return () => {
      textureRef.current?.dispose();
      textureRef.current = null;
    };
  }, []);

  useFrame((state) => {
    timeUniform.value = state.clock.elapsedTime;
    pixelRatioUniform.value = state.gl.getPixelRatio();
  });

  return (
    <group>
      {skyMaterial && (
        <mesh quaternion={skyQuaternion} material={skyMaterial}>
          <sphereGeometry args={[SKY_RADIUS, 64, 32]} />
        </mesh>
      )}

      {figuresVisible && (
        <lineSegments>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[figures, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color="#8fb4ff" transparent opacity={0.15} depthWrite={false} toneMapped={false} />
        </lineSegments>
      )}

      <StarLayer buffers={stars} opacity={0.92} pixelRatioRef={pixelRatioUniform} timeRef={timeUniform} />
      <StarLayer buffers={brightStars} opacity={1} pixelRatioRef={pixelRatioUniform} timeRef={timeUniform} />
    </group>
  );
}
