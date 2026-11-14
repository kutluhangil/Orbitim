import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSolarActivity } from './solarActivity';

const CORONA_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Continuous HDR analytic corona & radial plasma streamers. Replaces banded 8-bit
 * canvas rings with smooth floating-point exponential falloff and gentle living
 * streamer motion synced to solar activity.
 */
const CORONA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;
  uniform float uFarFade;

  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r >= 1.0) discard;

    // Seamless circular noise along the corona azimuth.
    vec2 dir = p / max(r, 1e-4);
    float t = uTime * 0.12;
    float s1 = vnoise(dir * 3.8 + vec2(t, -t * 0.6));
    float s2 = vnoise(dir * 8.5 + vec2(-t * 1.4, t * 0.9));
    float rays = 0.72 + 0.42 * s1 + 0.28 * s2;

    // Smooth boundary taper prevents any visible quad edge or outer halo ring.
    float edgeFade = smoothstep(1.0, 0.62, r);
    float pulse = 1.0 + sin(uTime * 0.35) * (0.04 + uActivity * 0.05);

    // Three seamless radial energy regimes: fiery inner limb, warm middle, soft outer veil.
    float innerLimb = exp(-r * 8.2) * 1.65;
    float midCorona = exp(-r * 3.5) * 0.62 * mix(0.85, 1.25, rays);
    float outerVeil = exp(-r * 1.75) * 0.14 * rays * uFarFade;

    float intensity = (innerLimb + midCorona + outerVeil) * edgeFade * pulse * (1.0 + uActivity * 0.35);

    vec3 hotCore = vec3(1.0, 0.94, 0.76);
    vec3 goldCorona = vec3(1.0, 0.62, 0.2);
    vec3 amberOuter = vec3(0.95, 0.38, 0.1);

    vec3 col = mix(goldCorona, hotCore, exp(-r * 6.5));
    col = mix(amberOuter, col, exp(-r * 2.4));

    gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
  }
`;

/** Live billboarded HDR solar corona with radial plasma streamers. */
export function SunGlow({ radius }: { radius: number }) {
  const activity = useSolarActivity((state) => state.level);
  const meshRef = useRef<THREE.Mesh>(null);
  const scratch = useMemo(() => new THREE.Vector3(), []);
  const response = useRef(0);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORONA_VERTEX,
        fragmentShader: CORONA_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uActivity: { value: 0 },
          uFarFade: { value: 1 }
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      }),
    []
  );

  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock, camera }, delta) => {
    const t = clock.elapsedTime;
    response.current = THREE.MathUtils.damp(response.current, activity, 1.4, delta);

    if (meshRef.current) {
      meshRef.current.quaternion.copy(camera.quaternion);
      const distance = camera.position.distanceTo(meshRef.current.getWorldPosition(scratch));
      const farField = THREE.MathUtils.smoothstep(distance / radius, 2.2, 8.0);
      material.uniforms.uFarFade.value = 0.45 + farField * 0.55;
    }

    material.uniforms.uTime.value = t;
    material.uniforms.uActivity.value = response.current;
  });

  const quadSize = radius * 9.5;

  return (
    <mesh ref={meshRef} material={material} renderOrder={2}>
      <planeGeometry args={[quadSize, quadSize]} />
    </mesh>
  );
}
