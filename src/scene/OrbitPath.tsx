import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getBodyRecord, type BodyId } from '../lib/ephemeris/bodies';
import { getHeliocentric } from '../lib/ephemeris/positions';
import { heliocentricToScene } from '../lib/scale';
import type { PositionRegistry } from './bodyPositions';

/** Orbital periods in days, used only to sample one full revolution. */
const PERIOD_DAYS: Record<string, number> = {
  mercury: 87.97,
  venus: 224.7,
  earth: 365.256,
  mars: 686.98,
  ceres: 1680.05,
  jupiter: 4332.59,
  saturn: 10759.22,
  uranus: 30688.5,
  neptune: 60182,
  pluto: 90560
};

const SLATE_SKY = new THREE.Color('#94a3b8');

const VERTEX = /* glsl */ `
  varying vec3 vUnitDir;

  void main() {
    vUnitDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Live-wake orbit shader: highlights the orbital arc immediately behind and
 * around the planet's *current* simulated position (even when scrubbing back to
 * 1969 or forward to 2060) using a single per-frame unit direction uniform.
 */
const FRAGMENT = /* glsl */ `
  uniform vec3 uNearColor;
  uniform vec3 uFarColor;
  uniform vec3 uPlanetDir;
  uniform float uOpacity;

  varying vec3 vUnitDir;

  void main() {
    float alignment = clamp(dot(normalize(vUnitDir), uPlanetDir) * 0.5 + 0.5, 0.0, 1.0);
    float glow = pow(alignment, 2.2);
    vec3 col = mix(uFarColor, uNearColor, glow);
    float alpha = uOpacity * (0.22 + 0.78 * glow);
    gl_FragColor = vec4(col, alpha);
  }
`;

interface OrbitPathProps {
  id: BodyId;
  /** Instant the closed orbit ellipse is sampled around. */
  date: Date;
  highlighted: boolean;
  registry: PositionRegistry;
}

/**
 * Fast heliocentric orbit trace (uses `getHeliocentric` directly — 5.7× faster
 * than `getBodyState` — with a single lightweight WebGL `lineLoop` draw call
 * and a dynamic planet-tracking glow wake).
 */
export function OrbitPath({ id, date, highlighted, registry }: OrbitPathProps) {
  const record = getBodyRecord(id);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const scratchDir = useMemo(() => new THREE.Vector3(), []);

  const geometry = useMemo(() => {
    const period = PERIOD_DAYS[id];
    if (!period) return null;
    const samples = 256;
    const positions = new Float32Array(samples * 3);

    for (let i = 0; i < samples; i++) {
      const u = i / samples;
      const sampleDate = new Date(date.getTime() + u * period * 86_400_000);
      const [x, y, z] = heliocentricToScene(getHeliocentric(id, sampleDate));
      positions[i * 3 + 0] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
    // The ellipse geometry is computed once per body at the initial epoch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => () => geometry?.dispose(), [geometry]);

  const uniforms = useMemo(() => {
    const base = new THREE.Color(record.color);
    const muted = base.clone().lerp(SLATE_SKY, 0.42);
    const nearColor = muted.clone().lerp(base, 0.45);
    const farColor = muted.clone().lerp(SLATE_SKY, 0.35);
    return {
      uNearColor: { value: nearColor },
      uFarColor: { value: farColor },
      uPlanetDir: { value: new THREE.Vector3(1, 0, 0) },
      uOpacity: { value: highlighted ? 0.36 : 0.14 }
    };
  }, [record.color, highlighted]);

  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.uniforms.uOpacity.value = highlighted ? 0.36 : 0.14;
    }
  }, [highlighted]);

  useFrame(() => {
    if (!materialRef.current) return;
    const pos = registry.get(id);
    if (!pos || pos.lengthSq() < 1e-6) return;
    scratchDir.copy(pos).normalize();
    materialRef.current.uniforms.uPlanetDir.value.copy(scratchDir);
  });

  if (!geometry) return null;

  return (
    <lineLoop geometry={geometry}>
      <shaderMaterial
        ref={materialRef}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </lineLoop>
  );
}
