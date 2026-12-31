import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSolarActivity } from './solarActivity';
import { useViewSettings } from './viewSettings';

const CORONA_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Physically inspired HDR solar K-corona & optical diffraction glare.
 *
 * In visible light, the solar K-corona arises from Thomson scattering of
 * photospheric white light off free electrons — a wavelength-independent
 * (achromatic) process that gives the true solar corona its pearly silver-white
 * veil and radial helmet streamers, never neon orange. In optional SDO EUV
 * 171 Å mode (`uEuvMix = 1`), the halo shifts to false-color EUV gold.
 */
const CORONA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;
  uniform float uFarFade;
  uniform float uEuvMix;
  uniform float uLimbRadius;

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

    vec2 dir = p / max(r, 1e-4);
    float dLimb = max(r - uLimbRadius, 0.0);

    // Seamless azimuthal K-corona helmet streamers + polar plumes.
    float t = uTime * 0.055;
    float s1 = vnoise(dir * 3.6 + vec2(t, -t * 0.55));
    float s2 = vnoise(dir * 9.0 + vec2(-t * 0.85, t * 0.7));
    float s3 = vnoise(dir * 18.0 + vec2(t * 0.4, t * 0.35));
    // Dipole helmet streamer bias near the solar equator at quiet activity,
    // becoming more isotropic at solar maximum.
    float equatorial = mix(0.68 + 0.38 * pow(abs(dir.x), 1.4), 1.0, uActivity);
    float streamers = (0.66 + 0.38 * s1 + 0.22 * s2 + 0.10 * s3) * equatorial;

    float edgeFade = smoothstep(1.0, 0.62, r);
    float pulse = 1.0 + sin(uTime * 0.28) * (0.015 + uActivity * 0.025);

    // Three radial regimes measured outward from the photosphere limb:
    // tight inner K-corona, structured streamer mid-corona, faint F-corona veil.
    float innerLimb = exp(-dLimb * 21.0) * 1.45;
    float midCorona = exp(-dLimb * 6.8) * 0.42 * streamers;
    float outerVeil = exp(-dLimb * 2.4) * 0.11 * mix(0.75, 1.15, streamers) * uFarFade;

    // Subtle 6-ray camera/aperture optical diffraction glare from afar; fades
    // away during close-up solar inspection so the true corona stays crisp.
    float ax = abs(dir.x);
    float ay = abs(dir.y);
    float diag1 = abs(dir.x * 0.5 + dir.y * 0.8660254);
    float diag2 = abs(dir.x * 0.5 - dir.y * 0.8660254);
    float ray1 = exp(-ay * 44.0);
    float ray2 = exp(-diag1 * 56.0) * 0.55;
    float ray3 = exp(-diag2 * 56.0) * 0.55;
    float starGlare = (ray1 + ray2 + ray3) * exp(-dLimb * 4.2) * 0.28 * uFarFade;

    float intensity = (innerLimb + midCorona + outerVeil + starGlare) * edgeFade * pulse * (1.0 + uActivity * 0.28);

    // True visible K-corona (achromatic pearly silver-white) & F-corona (neutral white).
    vec3 kCoronaCore = vec3(1.0, 0.995, 0.985);
    vec3 kCoronaMid = vec3(0.92, 0.96, 1.0);
    vec3 fCoronaOuter = vec3(0.84, 0.89, 0.97);
    vec3 visibleCol = mix(kCoronaMid, kCoronaCore, exp(-dLimb * 12.0));
    visibleCol = mix(fCoronaOuter, visibleCol, exp(-dLimb * 3.4));

    // Optional SDO AIA 171 Å false-color coronal palette.
    vec3 euvCore = vec3(1.0, 0.94, 0.74);
    vec3 euvMid = vec3(1.0, 0.64, 0.18);
    vec3 euvOuter = vec3(0.88, 0.36, 0.08);
    vec3 euvCol = mix(euvMid, euvCore, exp(-dLimb * 10.0));
    euvCol = mix(euvOuter, euvCol, exp(-dLimb * 3.0));

    vec3 col = mix(visibleCol, euvCol, uEuvMix);
    gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
  }
`;

const QUAD_SCALE = 12.0;

/** Live billboarded HDR solar K-corona with radial streamers and distance-aware glare. */
export function SunGlow({ radius }: { radius: number }) {
  const activity = useSolarActivity((state) => state.level);
  const sunSpectrum = useViewSettings((state) => state.sunSpectrum);
  const meshRef = useRef<THREE.Mesh>(null);
  const scratch = useMemo(() => new THREE.Vector3(), []);
  const response = useRef(0);
  const euvCurrent = useRef(sunSpectrum === 'euv171' ? 1 : 0);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORONA_VERTEX,
        fragmentShader: CORONA_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uActivity: { value: 0 },
          uFarFade: { value: 1 },
          uEuvMix: { value: 0 },
          uLimbRadius: { value: 2 / QUAD_SCALE }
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
    euvCurrent.current = THREE.MathUtils.damp(euvCurrent.current, sunSpectrum === 'euv171' ? 1 : 0, 4.5, delta);

    if (meshRef.current) {
      meshRef.current.quaternion.copy(camera.quaternion);
      const distance = camera.position.distanceTo(meshRef.current.getWorldPosition(scratch));
      const farField = THREE.MathUtils.smoothstep(distance / radius, 3.5, 16.0);
      material.uniforms.uFarFade.value = farField;
    }

    material.uniforms.uTime.value = t;
    material.uniforms.uActivity.value = response.current;
    material.uniforms.uEuvMix.value = euvCurrent.current;
  });

  const quadSize = radius * QUAD_SCALE;

  return (
    <mesh ref={meshRef} material={material} renderOrder={2}>
      <planeGeometry args={[quadSize, quadSize]} />
    </mesh>
  );
}
