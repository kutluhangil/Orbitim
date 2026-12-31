import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { J2000_MS } from '../lib/ephemeris/rotation';
import { auToScene } from '../lib/scale';
import { graphicsTier } from '../lib/device';
import { useSimTime } from './useSimTime';

/**
 * 100% GPU-propagated main asteroid belt between Mars and Jupiter.
 *
 * Each asteroid's orbital parameters are uploaded once as instanced vertex
 * attributes (`aOrbitA`, `aOrbitB`). Every frame only updates a single scalar
 * uniform (`uSimDays`), eliminating the former per-frame 8,000-element CPU trig
 * loop and 512 KB/frame instance-matrix PCIe upload while scaling smoothly to
 * 14,000 bodies on desktop.
 */
const COUNT = graphicsTier === 'low' ? 3200 : 14000;

const INNER_AU = 2.05;
const OUTER_AU = 3.4;

/** Kirkwood mean-motion resonance gaps swept clear by Jupiter. */
const KIRKWOOD_GAPS: { au: number; width: number }[] = [
  { au: 2.065, width: 0.02 }, // 4:1
  { au: 2.502, width: 0.04 }, // 3:1
  { au: 2.825, width: 0.03 }, // 5:2
  { au: 2.958, width: 0.02 }, // 7:3
  { au: 3.279, width: 0.045 } // 2:1
];

const YEAR_DAYS = 365.256898326;
const OBLIQUITY = (23.439291 * Math.PI) / 180;
const COS_OBLIQUITY = Math.cos(OBLIQUITY);
const SIN_OBLIQUITY = Math.sin(OBLIQUITY);
const MIN_PIXEL_RADIUS = 0.6;
const SCRATCH_SIZE = new THREE.Vector2();

function hash(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function density(au: number): number {
  const centred = (au - 2.68) / 0.62;
  let value = Math.exp(-centred * centred);
  for (const gap of KIRKWOOD_GAPS) {
    const offset = (au - gap.au) / gap.width;
    value *= 1 - 0.94 * Math.exp(-offset * offset);
  }
  return value;
}

interface BeltAttributes {
  /** vec4(radiusScene, rateRadPerDay, phaseRad, sinTilt) */
  orbitA: Float32Array;
  /** vec2(nodeRad, sizeScene) */
  orbitB: Float32Array;
}

function createBeltAttributes(): BeltAttributes {
  const orbitA = new Float32Array(COUNT * 4);
  const orbitB = new Float32Array(COUNT * 2);

  let placed = 0;
  for (let attempt = 0; placed < COUNT; attempt++) {
    const au = INNER_AU + hash(attempt, 1) * (OUTER_AU - INNER_AU);
    if (hash(attempt, 2) > density(au)) continue;

    orbitA[placed * 4 + 0] = auToScene(au);
    orbitA[placed * 4 + 1] = (2 * Math.PI) / (YEAR_DAYS * Math.pow(au, 1.5));
    orbitA[placed * 4 + 2] = hash(placed, 3) * Math.PI * 2;
    orbitA[placed * 4 + 3] = Math.sin(Math.pow(hash(placed, 4), 2) * 0.35);

    orbitB[placed * 2 + 0] = hash(placed, 5) * Math.PI * 2;
    orbitB[placed * 2 + 1] = 0.012 + Math.pow(hash(placed, 6), 7) * 0.55;
    placed++;
  }

  return { orbitA, orbitB };
}

const VERTEX_DECLARATIONS = /* glsl */ `
  attribute vec4 aOrbitA;
  attribute vec2 aOrbitB;
  uniform float uSimDays;
  uniform float uPixelScale;
  uniform float uCosObliq;
  uniform float uSinObliq;
`;

const PROJECT_VERTEX = /* glsl */ `
  float orbAngle = aOrbitA.z + aOrbitA.y * uSimDays;
  float orbR = aOrbitA.x;
  float xEc = orbR * cos( orbAngle );
  float yEc = orbR * sin( orbAngle );
  float zEc = orbR * aOrbitA.w * sin( orbAngle - aOrbitB.x );
  float yEqj = yEc * uCosObliq - zEc * uSinObliq;
  float zEqj = yEc * uSinObliq + zEc * uCosObliq;
  vec3 orbWorldCenter = vec3( xEc, zEqj, -yEqj );

  vec4 orbitimCentreView = viewMatrix * modelMatrix * vec4( orbWorldCenter, 1.0 );
  vec3 rotatedLocal = ( instanceMatrix * vec4( transformed, 0.0 ) ).xyz;
  vec4 orbitimPointView = viewMatrix * modelMatrix * vec4( orbWorldCenter + rotatedLocal, 1.0 );
  vec3 orbitimOffset = orbitimPointView.xyz - orbitimCentreView.xyz;

  float orbitimRadius = length( orbitimOffset );
  float orbitimFloor = -orbitimCentreView.z * uPixelScale;
  if ( orbitimRadius > 0.0 && orbitimRadius < orbitimFloor ) {
    orbitimOffset *= orbitimFloor / orbitimRadius;
  }

  vec4 mvPosition = vec4( orbitimCentreView.xyz + orbitimOffset, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
`;

export function AsteroidBelt() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const attrs = useMemo(createBeltAttributes, []);

  const geometry = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    geo.setAttribute('aOrbitA', new THREE.InstancedBufferAttribute(attrs.orbitA, 4));
    geo.setAttribute('aOrbitB', new THREE.InstancedBufferAttribute(attrs.orbitB, 2));
    return geo;
  }, [attrs]);

  const uniforms = useMemo(
    () => ({
      uSimDays: { value: 0 },
      uPixelScale: { value: 0 },
      uCosObliq: { value: COS_OBLIQUITY },
      uSinObliq: { value: SIN_OBLIQUITY }
    }),
    []
  );

  const material = useMemo(() => {
    const created = new THREE.MeshStandardMaterial({
      color: '#8e867c',
      roughness: 1,
      metalness: 0,
      flatShading: true
    });
    created.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${VERTEX_DECLARATIONS}\nvoid main() {`)
        .replace('#include <project_vertex>', PROJECT_VERTEX);
    };
    created.customProgramCacheKey = () => 'orbitim-asteroid-gpu-v2';
    return created;
  }, [uniforms]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  // Write static per-asteroid shape rotation & irregular scale once into the upper 3x3.
  useLayoutEffect(() => {
    if (!mesh.current) return;
    const basis = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const scale = new THREE.Vector3();
    const origin = new THREE.Vector3();

    for (let i = 0; i < COUNT; i++) {
      euler.set(hash(i, 7) * Math.PI * 2, hash(i, 8) * Math.PI * 2, hash(i, 9) * Math.PI * 2);
      rotation.setFromEuler(euler);
      const size = attrs.orbitB[i * 2 + 1];
      scale.set(size, size * (0.55 + hash(i, 10) * 0.55), size * (0.55 + hash(i, 11) * 0.55));
      basis.compose(origin, rotation, scale);
      mesh.current.setMatrixAt(i, basis);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  }, [attrs]);

  // Single scalar uniform update per frame — zero CPU loop, zero GPU buffer re-upload.
  useFrame(({ camera, gl }) => {
    const perspective = camera as THREE.PerspectiveCamera;
    const height = gl.getDrawingBufferSize(SCRATCH_SIZE).y;
    uniforms.uPixelScale.value = ((2 * Math.tan((perspective.fov * Math.PI) / 360)) / height) * MIN_PIXEL_RADIUS;
    uniforms.uSimDays.value = (useSimTime.getState().date.getTime() - J2000_MS) / 86_400_000;
  });

  return <instancedMesh ref={mesh} args={[geometry, material, COUNT]} frustumCulled={false} />;
}
