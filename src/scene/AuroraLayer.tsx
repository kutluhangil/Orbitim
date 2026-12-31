import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useSolarActivity } from './solarActivity';

interface AuroraLayerProps {
  radius: number;
  polarRatio: number;
  worldPosition: THREE.Vector3;
}

const VERTEX = /* glsl */ `
  varying vec3 vLocalDir;
  varying vec3 vWorldNormal;

  void main() {
    vLocalDir = normalize(position);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Physically inspired polar auroral ovals (~66°–75° geomagnetic latitude) on
 * Earth's night hemisphere. Intensity responds smoothly to NASA DONKI space
 * weather activity: calm, faint green oxygen (557.7 nm) ribbons at quiet times,
 * expanding and adding crimson-violet (630.0 nm / N2+) upper curtains during
 * geomagnetic storms.
 */
const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;
  uniform vec3 uSunDirection;

  varying vec3 vLocalDir;
  varying vec3 vWorldNormal;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(11.3, 5.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Only visible on the night side and deep twilight where sunlight does not drown it out.
    float sunDot = dot(normalize(vWorldNormal), uSunDirection);
    float nightMask = smoothstep(0.08, -0.22, sunDot);
    if (nightMask <= 0.005) discard;

    // Offset slightly toward Earth's geomagnetic north pole (~80.7°N, 72.7°W).
    vec3 geomagPole = normalize(vec3(-0.048, 0.987, -0.153));
    float magLat = asin(clamp(abs(dot(normalize(vLocalDir), geomagPole)), 0.0, 1.0));
    float deg = magLat * 57.2957795;

    // Oval expands equatorward during higher geomagnetic Kp activity.
    float ovalCenter = mix(69.5, 63.5, uActivity);
    float ovalWidth = mix(3.4, 6.2, uActivity);

    float lon = atan(vLocalDir.z, vLocalDir.x);
    float wave = fbm(vec2(lon * 3.8 + uTime * 0.09, deg * 0.18 - uTime * 0.04));
    float curtain = fbm(vec2(lon * 11.5 - uTime * 0.16, wave * 4.0 + uTime * 0.08));
    float warpedDeg = deg + (wave - 0.5) * 4.8;

    float band = exp(-pow((warpedDeg - ovalCenter) / ovalWidth, 2.0));
    float rays = smoothstep(0.32, 0.84, curtain) * (0.55 + 0.45 * sin(lon * 24.0 + wave * 9.0 + uTime * 0.6));
    float strength = band * rays * nightMask * mix(0.24, 0.85, uActivity);
    if (strength <= 0.004) discard;

    // 557.7 nm atomic oxygen green lower border transitioning to 630 nm red/violet upper curtain.
    vec3 oxygenGreen = vec3(0.18, 0.96, 0.46);
    vec3 nitrogenViolet = vec3(0.54, 0.22, 0.88);
    float upperMix = smoothstep(ovalCenter - 1.5, ovalCenter + ovalWidth * 1.1, warpedDeg);
    vec3 col = mix(oxygenGreen, nitrogenViolet, upperMix * (0.35 + 0.45 * uActivity));

    gl_FragColor = vec4(col * strength * 1.25, clamp(strength, 0.0, 0.85));
  }
`;

/** Subtle animated polar aurora shell driven by DONKI solar/geomagnetic activity. */
export function AuroraLayer({ radius, polarRatio, worldPosition }: AuroraLayerProps) {
  const activity = useSolarActivity((state) => state.level);
  const material = useRef<THREE.ShaderMaterial>(null);
  const sunDir = useMemo(() => new THREE.Vector3(), []);
  const smoothedActivity = useRef(0);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uActivity: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(1, 0, 0) }
    }),
    []
  );

  // Ionosphere auroral curtain sits ~110 km above Earth's surface (~1.7% R_E).
  const shellRadius = radius * 1.016;
  const shellPolarRatio = (radius * polarRatio + radius * 0.016) / shellRadius;

  useEffect(() => {
    const mat = material.current;
    return () => mat?.dispose();
  }, []);

  useFrame(({ clock }, delta) => {
    if (!material.current) return;
    smoothedActivity.current = THREE.MathUtils.damp(smoothedActivity.current, activity, 1.8, delta);
    sunDir.copy(worldPosition).negate().normalize();
    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uActivity.value = smoothedActivity.current;
    material.current.uniforms.uSunDirection.value.copy(sunDir);
  });

  return (
    <mesh scale={[1, shellPolarRatio, 1]} renderOrder={3}>
      <sphereGeometry args={[shellRadius, 72, 36]} />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}
