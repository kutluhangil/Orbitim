import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { BodyRecord } from '../lib/ephemeris/bodies';
import { J2000_MS } from '../lib/ephemeris/rotation';
import { useSimTime } from './useSimTime';

interface RingsProps {
  record: BodyRecord;
  radius: number;
  map: THREE.Texture | null;
  /** World position of the parent body, used to find the sun direction. */
  worldPosition: THREE.Vector3;
}

const VERTEX = /* glsl */ `
  varying vec3 vLocalPosition;
  varying vec3 vViewPosition;
  varying vec3 vViewNormal;

  void main() {
    vLocalPosition = position;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = viewPosition.xyz;
    // The ring geometry lies in its own XY plane, so its face normal is +Z
    // whatever the planet's tilt has done to the frame it sits in.
    vViewNormal = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
    gl_Position = projectionMatrix * viewPosition;
  }
`;

/**
 * Physically based planetary ring shader for all four giant planets:
 * - Saturn (kind 0): 8K Cassini radial strip (C/B/Cassini/A/Encke) plus inner D
 *   ring (1.11–1.24 R_S) and narrow shepherd-braided F ring (2.326 R_S).
 * - Uranus (kind 1): 13 narrow, low-albedo observed rings (Zeta..Mu).
 * - Jupiter (kind 2): tenuous dusty Halo, Main (1.72–1.81 R_J), and Gossamer
 *   rings that catch forward-scattered sunlight.
 * - Neptune (kind 3): dark dusty Galle, Le Verrier, Lassell, Arago and clumped
 *   Adams ring arcs (Liberté, Égalité, Fraternité).
 *
 * Uses true oblate-spheroid ray intersection for the planet's shadow across the
 * ring plane (important for Saturn's ~10% polar flattening).
 */
const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform bool uHasMap;
  uniform vec3 uColor;
  uniform float uInner;
  uniform float uOuter;
  uniform float uPlanetRadius;
  uniform float uPolarRatio;
  uniform vec3 uSunDirection;
  uniform float uSimDays;
  uniform int uRingKind; // 0=saturn, 1=uranus, 2=jupiter, 3=neptune

  varying vec3 vLocalPosition;
  varying vec3 vViewPosition;
  varying vec3 vViewNormal;

  float hash(float x) {
    return fract(sin(x * 127.1) * 43758.5453123);
  }

  float narrowBand(float radiusRatio, float centre, float halfWidth) {
    return 1.0 - smoothstep(halfWidth * 0.45, halfWidth, abs(radiusRatio - centre));
  }

  void main() {
    float r = length(vLocalPosition.xy);
    float radiusRatio = max(r / uPlanetRadius, 1.0);
    float azimuth = atan(vLocalPosition.y, vLocalPosition.x);
    vec3 color = uColor;
    float opacity = 0.0;

    if (uRingKind == 1) {
      // Uranus: 13 narrow dark rings (Zeta through Mu).
      float zeta = narrowBand(radiusRatio, 1.49, 0.055) * 0.003;
      float six = narrowBand(radiusRatio, 1.637, 0.004) * 0.11;
      float five = narrowBand(radiusRatio, 1.652, 0.003) * 0.075;
      float four = narrowBand(radiusRatio, 1.666, 0.003) * 0.08;
      float alphaRing = narrowBand(radiusRatio, 1.750, 0.006) * 0.12;
      float beta = narrowBand(radiusRatio, 1.787, 0.007) * 0.11;
      float eta = narrowBand(radiusRatio, 1.846, 0.004) * 0.055;
      float gamma = narrowBand(radiusRatio, 1.863, 0.004) * 0.10;
      float delta = narrowBand(radiusRatio, 1.889, 0.005) * 0.095;
      float lambda = narrowBand(radiusRatio, 1.957, 0.003) * 0.045;
      float epsilon = narrowBand(radiusRatio, 2.001, 0.011) * 0.20;
      float nu = narrowBand(radiusRatio, 2.63, 0.065) * 0.0015;
      float muRing = narrowBand(radiusRatio, 3.82, 0.09) * 0.0012;

      opacity =
        zeta + six + five + four + alphaRing + beta + eta + gamma + delta +
        lambda + epsilon + nu + muRing;
      vec3 darkGrey = vec3(0.13, 0.15, 0.16);
      vec3 dustyRed = vec3(0.20, 0.10, 0.08);
      vec3 dustyBlue = vec3(0.10, 0.17, 0.23);
      float innerOpacity = max(opacity - nu - muRing, 0.0);
      color = darkGrey;
      color = mix(color, dustyRed, clamp(nu / max(opacity, 0.0001), 0.0, 1.0));
      color = mix(color, dustyBlue, clamp(muRing / max(opacity, 0.0001), 0.0, 1.0));
      color += vec3(0.05) * clamp(innerOpacity * 2.0, 0.0, 1.0);
    } else if (uRingKind == 2) {
      // Jupiter: gossamer/dusty Halo (1.40–1.71), Main (1.72–1.81) & Amalthea Gossamer (1.81–2.26 R_J).
      float halo = narrowBand(radiusRatio, 1.56, 0.15) * 0.012;
      float mainRing = narrowBand(radiusRatio, 1.765, 0.048) * 0.045;
      float mainEdge = narrowBand(radiusRatio, 1.805, 0.008) * 0.025;
      float gossamer = narrowBand(radiusRatio, 2.04, 0.22) * 0.008;
      opacity = halo + mainRing + mainEdge + gossamer;
      color = vec3(0.62, 0.52, 0.44);
    } else if (uRingKind == 3) {
      // Neptune: dark dusty rings + Adams ring arcs (Liberté, Égalité, Fraternité).
      float galle = narrowBand(radiusRatio, 1.69, 0.045) * 0.008;
      float leVerrier = narrowBand(radiusRatio, 2.15, 0.006) * 0.042;
      float lassell = narrowBand(radiusRatio, 2.24, 0.065) * 0.006;
      float arago = narrowBand(radiusRatio, 2.31, 0.005) * 0.022;
      float adamsBase = narrowBand(radiusRatio, 2.54, 0.006) * 0.036;
      // Clumpy azimuthal arcs along the Adams ring, rotating at Keplerian period (~0.62 d).
      float arcPhase = azimuth - uSimDays * 10.1;
      float arcs = smoothstep(0.55, 0.96, cos(arcPhase) * 0.5 + 0.5) * 0.055;
      float adams = adamsBase + narrowBand(radiusRatio, 2.54, 0.005) * arcs;
      opacity = galle + leVerrier + lassell + arago + adams;
      color = vec3(0.26, 0.29, 0.34);
    } else {
      // Saturn: main texture covers 1.24..2.27 R_S (C, B, Cassini, A, Encke);
      // inner D ring (1.11..1.24) and narrow outer F ring (2.326) extend procedurally.
      float mainT = (radiusRatio - 1.24) / (2.27 - 1.24);
      if (mainT >= 0.0 && mainT <= 1.0) {
        vec4 sampled = uHasMap ? texture2D(uMap, vec2(mainT, 0.5)) : vec4(uColor, 0.55);
        color = uHasMap ? sampled.rgb : uColor;
        opacity = uHasMap ? sampled.a : 0.45;

        float resolved = 1.0 - smoothstep(0.0, 1.0, fwidth(r) * 420.0);
        float ringlets = mix(1.0, hash(floor(r * 900.0)) * 0.35 + 0.65, resolved);
        float orbitDays = 0.24 * pow(radiusRatio, 1.5);
        float orbitPhase = uSimDays * 6.28318530718 / orbitDays;
        float densityWave = 0.965 + 0.035 * sin(azimuth * 7.0 + orbitPhase + r * 18.0);
        float wave = mix(1.0, densityWave, resolved);
        opacity *= ringlets * wave;
      } else if (radiusRatio < 1.24) {
        // Faint inner D ring with subtle 3-ringlet structure (D68, D72, D73).
        float dSheet = smoothstep(1.11, 1.16, radiusRatio) * (1.0 - smoothstep(1.22, 1.24, radiusRatio)) * 0.035;
        float d72 = narrowBand(radiusRatio, 1.19, 0.008) * 0.03;
        opacity = dSheet + d72;
        color = vec3(0.72, 0.68, 0.62);
      } else {
        // Narrow braided F ring outside the A ring (~2.326 R_S).
        float fWobble = 0.0022 * sin(azimuth * 3.0 - uSimDays * 10.1);
        opacity = narrowBand(radiusRatio, 2.326 + fWobble, 0.0055) * 0.28;
        color = vec3(0.86, 0.83, 0.78);
      }
    }

    float signedMu = dot(normalize(vViewNormal), normalize(-vViewPosition));
    float mu = clamp(abs(signedMu), 0.07, 1.0);
    float alpha = 1.0 - pow(clamp(1.0 - opacity, 0.0, 1.0), 1.0 / mu);

    // Oblate-spheroid planet shadow test: stretch local Z (polar axis) by 1/polarRatio
    // so the spheroid maps to a unit sphere of radius uPlanetRadius.
    vec3 point = vec3(vLocalPosition.xy, 0.0);
    vec3 sunOblate = vec3(uSunDirection.x, uSunDirection.y, uSunDirection.z / max(uPolarRatio, 0.5));
    float sunOblateLen = length(sunOblate);
    vec3 sunOblateDir = sunOblate / max(sunOblateLen, 1e-6);
    float along = -dot(point, sunOblateDir);
    float shadow = 1.0;
    if (along > 0.0) {
      float miss = length(point + sunOblateDir * along);
      shadow = smoothstep(uPlanetRadius * 0.985, uPlanetRadius * 1.025, miss);
    }

    float sunElevation = uSunDirection.z;
    float lit = mix(0.82, 1.42, clamp(abs(sunElevation), 0.0, 1.0));

    if (signedMu * sunElevation < 0.0) {
      if (uRingKind == 1 || uRingKind == 3) {
        color *= 0.45;
        alpha *= 0.85;
      } else if (uRingKind == 2) {
        // Micron-sized Jovian ring dust strongly forward-scatters sunlight!
        color *= 1.85;
        alpha = clamp(alpha * 1.5, 0.0, 0.45);
      } else {
        float transmitted = pow(clamp(1.0 - opacity, 0.0, 1.0), 0.6);
        color = mix(color * 0.3, color * 1.45 + vec3(0.14, 0.14, 0.13), transmitted);
        alpha = mix(alpha, alpha * 0.8 + 0.16 * transmitted, 0.72);
      }
    } else {
      float opposition = pow(clamp(signedMu * sunElevation, 0.0, 1.0), 6.0);
      color *= lit * (1.0 + 0.32 * opposition);
    }

    // In true space, Saturn's shadow cuts the rings sharply black (~0.02 residual scatter).
    color *= mix(0.025, 1.0, shadow);
    color *= vec3(1.0, 0.995, 0.99);

    alpha = clamp(alpha, 0.0, 1.0);
    if (alpha <= 0.003) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

function ringKindFor(id: BodyRecord['id']): number {
  if (id === 'uranus') return 1;
  if (id === 'jupiter') return 2;
  if (id === 'neptune') return 3;
  return 0;
}

/**
 * Planetary ring plane for Saturn, Uranus, Jupiter and Neptune.
 */
export function Rings({ record, radius, map, worldPosition }: RingsProps) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const inner = radius * record.rings!.innerRadii;
  const outer = radius * record.rings!.outerRadii;
  const polarRatio = record.polarRadiusKm ? record.polarRadiusKm / record.radiusKm : 1;

  const geometry = useMemo(() => new THREE.RingGeometry(inner, outer, 512, 1), [inner, outer]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const scratch = useMemo(() => new THREE.Vector3(), []);
  const rotation = useMemo(() => new THREE.Quaternion(), []);

  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uHasMap: { value: map !== null },
      uColor: { value: new THREE.Color(record.color) },
      uInner: { value: inner },
      uOuter: { value: outer },
      uPlanetRadius: { value: radius },
      uPolarRatio: { value: polarRatio },
      uSunDirection: { value: new THREE.Vector3(1, 0, 0) },
      uSimDays: { value: 0 },
      uRingKind: { value: ringKindFor(record.id) }
    }),
    [map, record.color, record.id, inner, outer, radius, polarRatio]
  );

  const mesh = useRef<THREE.Mesh>(null);

  useFrame(() => {
    if (!material.current || !mesh.current) return;
    material.current.uniforms.uSimDays.value =
      (useSimTime.getState().date.getTime() - J2000_MS) / 86_400_000;
    mesh.current.getWorldQuaternion(rotation).invert();
    scratch.copy(worldPosition).negate().normalize().applyQuaternion(rotation);
    material.current.uniforms.uSunDirection.value.copy(scratch);
  });

  return (
    <mesh ref={mesh} geometry={geometry} rotation={[-Math.PI / 2, 0, 0]}>
      <shaderMaterial
        ref={material}
        key={map?.uuid ?? 'flat'}
        uniforms={uniforms}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        side={THREE.DoubleSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
