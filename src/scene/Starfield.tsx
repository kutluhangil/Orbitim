import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { assetUrl } from '../lib/assets';
import { getStarfieldTexture } from '../lib/textures/registry';
import { loadKtx2Texture } from '../lib/textures/ktx2';
import { graphicsTier } from '../lib/device';
import { BRIGHT_STARS, CONSTELLATIONS, NORTH_GALACTIC_POLE } from '../data/constellations';
import { useFlight } from '../flight/useFlight';
import { effectiveSceneRadiusOf, type PositionRegistry } from './bodyPositions';
import { useViewSettings } from './viewSettings';

/** Radius of the deep sky dome, well inside the camera's far clip plane. */
const SKY_RADIUS = 40000;
/** Radius where resolved catalogue stars and constellation figures sit. */
const STAR_RADIUS = SKY_RADIUS * 0.92;
/** Low-tier devices render the brightest 7,500 Hipparcos stars; high-tier renders all 19,054. */
const MAX_CATALOG_STARS = graphicsTier === 'high' ? 24000 : 7500;

/** Galactic center direction in J2000 equatorial coordinates (Sagittarius A*). */
const GALACTIC_CENTER = { ra: 17.7611, dec: -29.0078 };
const DEG = Math.PI / 180;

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
 * J2000 equatorial frame matching Hipparcos stars and `NORTH_GALACTIC_POLE`.
 */
function createGalacticSkyQuaternion(): THREE.Quaternion {
  const up = equatorialDirection(NORTH_GALACTIC_POLE.ra, NORTH_GALACTIC_POLE.dec, new THREE.Vector3()).normalize();
  const center = equatorialDirection(GALACTIC_CENTER.ra, GALACTIC_CENTER.dec, new THREE.Vector3()).normalize();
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
  /** 0..1 optical diffraction cross weight (only prominent 1st-magnitude stars). */
  spikes: Float32Array;
}

function allocate(count: number): StarBuffers {
  return {
    positions: new Float32Array(count * 3),
    colors: new Float32Array(count * 3),
    sizes: new Float32Array(count),
    spikes: new Float32Array(count)
  };
}

/**
 * Decodes the precompiled binary Hipparcos catalogue (`public/data/stars.bin`).
 * 12 bytes/star: int16 xyz, uint8 rgb, uint8 magNorm, uint8 spikeNorm, uint8 pad.
 */
function decodeStarCatalog(buffer: ArrayBuffer): StarBuffers {
  const view = new DataView(buffer);
  if (buffer.byteLength < 8 || view.getUint32(0, true) !== 0x53545231) {
    throw new Error('Invalid stars.bin header');
  }
  const totalCount = view.getUint32(4, true);
  const count = Math.min(totalCount, MAX_CATALOG_STARS);
  const buffers = allocate(count);
  const stride = 12;

  for (let i = 0; i < count; i++) {
    const off = 8 + i * stride;
    const ux = view.getInt16(off + 0, true) / 32767;
    const uy = view.getInt16(off + 2, true) / 32767;
    const uz = view.getInt16(off + 4, true) / 32767;
    buffers.positions[i * 3] = ux * STAR_RADIUS;
    buffers.positions[i * 3 + 1] = uy * STAR_RADIUS;
    buffers.positions[i * 3 + 2] = uz * STAR_RADIUS;

    const r = view.getUint8(off + 6) / 255;
    const g = view.getUint8(off + 7) / 255;
    const b = view.getUint8(off + 8) / 255;
    const mag = (view.getUint8(off + 9) / 255) * 10.0 - 2.0;
    const spike = view.getUint8(off + 10) / 255;

    // Pogson logarithmic flux compressed gently for photographic dynamic range:
    // Sirius/Canopus/Vega carry crisp HDR energy while mag 6-7 stars read as
    // razor-sharp faint pinpoints.
    const flux = Math.pow(2.512, 2.2 - mag);
    const lum = THREE.MathUtils.clamp(0.11 + Math.log1p(flux * 0.42) * 0.42, 0.11, 2.15);
    buffers.colors[i * 3] = r * lum;
    buffers.colors[i * 3 + 1] = g * lum;
    buffers.colors[i * 3 + 2] = b * lum;

    const magNorm = THREE.MathUtils.clamp((7.2 - mag) / 8.7, 0, 1);
    buffers.sizes[i] = 1.35 + Math.pow(magNorm, 2.1) * 11.5;
    buffers.spikes[i] = spike;
  }

  return buffers;
}

/** Immediate fallback catalogue (50 brightest named stars) while stars.bin streams in. */
function createFallbackBrightStars(): StarBuffers {
  const buffers = allocate(BRIGHT_STARS.length);
  const color = new THREE.Color();
  const direction = new THREE.Vector3();

  BRIGHT_STARS.forEach((star, i) => {
    equatorialDirection(star.ra, star.dec, direction).multiplyScalar(STAR_RADIUS);
    buffers.positions[i * 3] = direction.x;
    buffers.positions[i * 3 + 1] = direction.y;
    buffers.positions[i * 3 + 2] = direction.z;

    const flux = Math.pow(2.512, 2.0 - star.magnitude);
    const lum = THREE.MathUtils.clamp(0.55 + Math.log1p(flux * 0.45) * 0.42, 0.55, 2.1);
    color.set(star.color);
    buffers.colors[i * 3] = color.r * lum;
    buffers.colors[i * 3 + 1] = color.g * lum;
    buffers.colors[i * 3 + 2] = color.b * lum;

    const magNorm = THREE.MathUtils.clamp((4.0 - star.magnitude) / 5.5, 0, 1);
    buffers.sizes[i] = 3.2 + Math.pow(magNorm, 1.55) * 9.5;
    buffers.spikes[i] = star.magnitude < 1.45 ? THREE.MathUtils.clamp((1.45 - star.magnitude) / 2.8, 0.15, 1) : 0;
  });

  return buffers;
}

/** Immediate 6-constellation fallback before the full 88-IAU figure buffer arrives. */
function createFallbackFigures(): Float32Array {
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
 * Photographic deep-space Milky Way dome:
 * - True #000000 intergalactic vacuum (zero blue/navy washout).
 * - No synthetic purple nebula wave or animated pulsation — space is calm.
 * - Dynamic camera auto-exposure (`uExposure`) dims the Milky Way subtly when
 *   facing the Sun or a brightly lit planetary limb, matching real spacecraft
 *   dynamic range.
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
  uniform float uExposure;

  varying vec2 vUv;
  varying vec3 vLocalDir;

  void main() {
    vec3 plate = texture2D(uMap, vUv).rgb;
    float lum = dot(plate, vec3(0.2126, 0.7152, 0.0722));

    // Preserve deep black vacuum while lifting genuine Milky Way dust lanes and
    // star clouds cleanly with a restrained neutral silver-cream tint.
    float bandSignal = smoothstep(0.025, 0.42, lum);
    vec3 naturalPlate = pow(max(plate, vec3(0.0)), vec3(1.18)) * 0.68;

    // Gentle warm bulge bias toward the Galactic Center (+X on the oriented dome),
    // neutral cool-silver in outer spiral arms — never neon blue or magenta.
    vec3 dir = normalize(vLocalDir);
    float coreWeight = smoothstep(0.15, 0.95, dir.x) * exp(-(dir.y * dir.y) / 0.045);
    vec3 tint = mix(vec3(0.95, 0.97, 1.0), vec3(1.06, 0.99, 0.91), coreWeight * 0.55);

    vec3 sky = naturalPlate * tint * (0.28 + 0.72 * bandSignal) * uExposure;
    gl_FragColor = vec4(sky, 1.0);
  }
`;

/**
 * Space-accurate optical star shader: steady, non-twinkling pinpoints (there is
 * no terrestrial atmosphere in space to scintillate starlight), with crisp Airy
 * cores and delicate 4-axis diffraction spikes reserved for 1st-magnitude stars.
 */
const STAR_VERTEX = /* glsl */ `
  attribute vec3 color;
  attribute float aSize;
  attribute float aSpike;

  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vSpike;

  void main() {
    vColor = color;
    vSpike = aSpike;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float pointPx = aSize * uPixelRatio;
    gl_PointSize = clamp(pointPx, 1.0, 44.0);
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  uniform float uExposure;

  varying vec3 vColor;
  varying float vSpike;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d2 = dot(uv, uv);
    if (d2 > 0.25) discard;

    float r = sqrt(d2);

    // Crisp telescope/eye PSF: tight Gaussian Airy core + faint optical scatter.
    float core = exp(-d2 * 76.0);
    float halo = exp(-d2 * 16.0) * 0.20;
    float outer = exp(-r * 10.5) * 0.05;

    // Fine 4-axis diffraction cross only for brightest stars (V < 1.5).
    float spikeH = exp(-abs(uv.y) * 58.0) * exp(-abs(uv.x) * 7.5);
    float spikeV = exp(-abs(uv.x) * 58.0) * exp(-abs(uv.y) * 7.5);
    float spikes = (spikeH + spikeV) * vSpike * 0.38;

    float energy = (core + halo + outer + spikes) * uExposure;
    if (energy < 0.0025) discard;

    // Desaturate bright star centres naturally toward pure white.
    vec3 rgb = mix(vColor, vec3(1.0), clamp(core * 0.62, 0.0, 0.78));
    gl_FragColor = vec4(rgb * energy, clamp(energy, 0.0, 1.0));
  }
`;

interface StarLayerProps {
  buffers: StarBuffers;
  pixelRatioRef: { value: number };
  exposureRef: { value: number };
}

function StarLayer({ buffers, pixelRatioRef, exposureRef }: StarLayerProps) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        uniforms: {
          uPixelRatio: pixelRatioRef,
          uExposure: exposureRef
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      }),
    [exposureRef, pixelRatioRef]
  );

  useEffect(() => () => material.dispose(), [material]);

  return (
    <points key={buffers.sizes.length} frustumCulled={false} material={material}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffers.positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[buffers.colors, 3]} />
        <bufferAttribute attach="attributes-aSize" args={[buffers.sizes, 1]} />
        <bufferAttribute attach="attributes-aSpike" args={[buffers.spikes, 1]} />
      </bufferGeometry>
    </points>
  );
}

/**
 * Deep sky in true J2000 equatorial coordinates:
 * 1) Galactic-aligned Milky Way photographic dome over #000000 vacuum,
 * 2) 19,054 real Hipparcos catalogue stars (Ballesteros B–V blackbody tints),
 * 3) All 88 IAU constellation figures (loaded from constellations.bin),
 * 4) Photographic camera auto-exposure dimming stars near solar/planetary glare.
 */
export function Starfield({ registry }: { registry?: PositionRegistry }) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const textureRef = useRef<THREE.Texture | null>(null);
  const [catalogStars, setCatalogStars] = useState<StarBuffers>(createFallbackBrightStars);
  const [figures, setFigures] = useState<Float32Array>(createFallbackFigures);

  const skyQuaternion = useMemo(createGalacticSkyQuaternion, []);
  const pixelRatioUniform = useMemo(() => ({ value: 1 }), []);
  const starExposureUniform = useMemo(() => ({ value: 1 }), []);
  const skyExposureUniform = useMemo(() => ({ value: 1 }), []);
  const scratch = useMemo(
    () => ({
      viewDir: new THREE.Vector3(),
      toSun: new THREE.Vector3(),
      toBody: new THREE.Vector3()
    }),
    []
  );

  const figuresVisible = useViewSettings((s) => s.figuresVisible);
  const renderQuality = useViewSettings((s) => s.renderQuality);
  const skyTextureUrl = getStarfieldTexture(renderQuality);

  // Load real binary Hipparcos star catalog + 88 IAU constellation figures asynchronously.
  useEffect(() => {
    const controller = new AbortController();
    void fetch(assetUrl('/data/stars.bin'), { signal: controller.signal })
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((buf) => {
        if (!controller.signal.aborted) setCatalogStars(decodeStarCatalog(buf));
      })
      .catch(() => {
        // Fallback 50 brightest named stars remain visible if offline.
      });

    void fetch(assetUrl('/data/constellations.bin'), { signal: controller.signal })
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((buf) => {
        if (controller.signal.aborted) return;
        const unit = new Float32Array(buf);
        const scaled = new Float32Array(unit.length);
        const r = STAR_RADIUS * 0.998;
        for (let i = 0; i < unit.length; i++) scaled[i] = unit[i] * r;
        setFigures(scaled);
      })
      .catch(() => {
        // Fallback 6 major asterisms remain visible if offline.
      });

    return () => controller.abort();
  }, []);

  const skyMaterial = useMemo(() => {
    if (!texture) return null;
    return new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: {
        uMap: { value: texture },
        uExposure: skyExposureUniform
      },
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false
    });
  }, [skyExposureUniform, texture]);

  useEffect(() => () => skyMaterial?.dispose(), [skyMaterial]);

  useEffect(() => {
    let cancelled = false;
    const onLoaded = (loaded: THREE.Texture) => {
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
    };

    if (skyTextureUrl.endsWith('.ktx2')) {
      void loadKtx2Texture(skyTextureUrl, THREE.SRGBColorSpace).then(onLoaded).catch(() => {
        // Deep black vacuum & 19,054 Hipparcos stars remain visible without the sky plate.
      });
    } else {
      new THREE.TextureLoader().load(skyTextureUrl, onLoaded);
    }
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

  useFrame((state, delta) => {
    pixelRatioUniform.value = state.gl.getPixelRatio();

    // Photographic eye/sensor auto-exposure: looking directly into the Sun or a
    // close sunlit planet softly compresses background star and Milky Way gain,
    // mimicking Apollo/ISS photography while keeping stars readable in orbit.
    state.camera.getWorldDirection(scratch.viewDir);
    scratch.toSun.copy(state.camera.position).negate();
    const sunDist = scratch.toSun.length();
    let glare = 0;
    if (sunDist > 1e-3) {
      scratch.toSun.divideScalar(sunDist);
      const sunAlign = Math.max(0, scratch.viewDir.dot(scratch.toSun));
      const sunProximity = THREE.MathUtils.clamp(160 / Math.max(sunDist, 25), 0.35, 1.4);
      glare = Math.pow(sunAlign, 5.0) * 0.62 * sunProximity;
    }

    // Close-up sunlit planetary disc also gently lowers background exposure.
    const flight = useFlight.getState();
    if (registry && flight.target && flight.target !== 'sun' && flight.phase !== 'overview') {
      const bodyPos = registry.get(flight.target);
      if (bodyPos) {
        scratch.toBody.copy(bodyPos).sub(state.camera.position);
        const bodyDist = scratch.toBody.length();
        const bodyRadius = effectiveSceneRadiusOf(flight.target, useViewSettings.getState().scaleMode);
        const angularFill = THREE.MathUtils.clamp(bodyRadius / Math.max(bodyDist, bodyRadius), 0, 0.7);
        // Stronger exposure reduction when viewing the sunlit side than the night side.
        const bodyLen = bodyPos.length();
        let dayView = 0.5;
        if (bodyLen > 1e-3 && bodyDist > 1e-3) {
          const sunFromBodyDotCam =
            (-bodyPos.x * -scratch.toBody.x - bodyPos.y * -scratch.toBody.y - bodyPos.z * -scratch.toBody.z) /
            (bodyLen * bodyDist);
          dayView = THREE.MathUtils.smoothstep(sunFromBodyDotCam, -0.35, 0.65);
        }
        glare = Math.max(glare, angularFill * 0.72 * dayView);
      }
    }

    const targetStarExp = THREE.MathUtils.clamp(1.0 - glare * 0.62, 0.34, 1.0);
    const targetSkyExp = THREE.MathUtils.clamp(1.0 - glare * 0.78, 0.18, 1.0);
    starExposureUniform.value = THREE.MathUtils.damp(starExposureUniform.value, targetStarExp, 3.2, delta);
    skyExposureUniform.value = THREE.MathUtils.damp(skyExposureUniform.value, targetSkyExp, 3.2, delta);
  });

  return (
    <group>
      {skyMaterial && (
        <mesh quaternion={skyQuaternion} material={skyMaterial}>
          <sphereGeometry args={[SKY_RADIUS, 64, 32]} />
        </mesh>
      )}

      {figuresVisible && (
        <lineSegments key={figures.length}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[figures, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color="#9bb8e8" transparent opacity={0.11} depthWrite={false} toneMapped={false} />
        </lineSegments>
      )}

      <StarLayer buffers={catalogStars} pixelRatioRef={pixelRatioUniform} exposureRef={starExposureUniform} />
    </group>
  );
}
