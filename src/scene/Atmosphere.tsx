import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { AtmosphereProfile } from './atmospheres';

/**
 * Shell extent in scale heights. Past this the density is below a hundredth of
 * its surface value and the geometry would only cost fill rate.
 */
const SHELL_EXTENT = 5;

const VERTEX = /* glsl */ `
  varying vec3 vPositionView;
  varying vec3 vPolarAxisView;

  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vPositionView = viewPosition.xyz;
    vPolarAxisView = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
    gl_Position = projectionMatrix * viewPosition;
  }
`;

/**
 * Physically inspired atmospheric limb scattering:
 * - Exponential scale-height density integration around the oblate spheroid.
 * - Rayleigh daytime limb colour transitioning into warm optical-path sunset
 *   scattering across the terminator (and Mars's famous blue dust sunset!).
 * - Forward Mie aureole when backlit near solar eclipse / crescent geometry.
 * - Delicate 557.7 nm upper-atmosphere night airglow rim on Earth.
 */
const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uMieColor;
  uniform vec3 uSunsetColor;
  uniform vec3 uAirglowColor;
  uniform float uHasAirglow;
  uniform float uStrength;
  uniform float uPlanetRadius;
  uniform float uPolarRatio;
  uniform float uScaleHeight;
  uniform vec3 uCenterView;
  uniform vec3 uSunDirectionView;

  varying vec3 vPositionView;
  varying vec3 vPolarAxisView;

  void main() {
    vec3 ray = normalize(vPositionView);
    float along = dot(uCenterView, ray);
    vec3 closest = ray * along;
    vec3 radial = closest - uCenterView;
    vec3 radialDirection = normalize(radial);
    float polar = dot(radialDirection, normalize(vPolarAxisView));
    float polarWeight = polar * polar;
    float surfaceRadius = uPlanetRadius / sqrt(
      max(1.0 - polarWeight + polarWeight / (uPolarRatio * uPolarRatio), 1e-6)
    );
    float altitude = max(length(radial) - surfaceRadius, 0.0);
    float density = exp(-altitude / uScaleHeight);

    vec3 limbNormal = normalize(closest - uCenterView);
    float sunDot = dot(limbNormal, uSunDirectionView);
    float daylight = smoothstep(-0.28, 0.34, sunDot);

    // Long optical-path Rayleigh extinction along the twilight terminator.
    float twilight = exp(-pow((sunDot - 0.01) / 0.16, 2.0));
    // Forward Mie scattering concentrates sunlight around the limb when backlit.
    float forwardScatter = pow(max(dot(ray, uSunDirectionView), 0.0), 6.0);

    vec3 scatterColor = mix(uColor, uSunsetColor, twilight * 0.65);
    scatterColor = mix(scatterColor, uMieColor, forwardScatter * 0.58);

    float litAlpha = density * uStrength * (daylight + twilight * 0.24 + forwardScatter * 0.52);

    // Faint thin green oxygen airglow ribbon (~95 km) along Earth's dark limb.
    float nightMask = smoothstep(-0.08, -0.32, sunDot);
    float airglowBand = exp(-pow((altitude / uScaleHeight - 1.35) / 0.55, 2.0));
    float airglowAlpha = uHasAirglow * airglowBand * nightMask * 0.095;

    vec3 finalRgb = scatterColor * litAlpha + uAirglowColor * airglowAlpha;
    float alpha = clamp(litAlpha + airglowAlpha, 0.0, 1.0);
    if (alpha <= 0.002) discard;
    gl_FragColor = vec4(finalRgb / max(alpha, 1e-4), alpha);
  }
`;

interface AtmosphereProps {
  profile: AtmosphereProfile;
  radius: number;
  /** Polar radius divided by equatorial radius. */
  polarRatio?: number;
  /** World position of the body, used to derive the sun direction. */
  worldPosition: THREE.Vector3;
}

export function Atmosphere({ profile, radius, polarRatio = 1, worldPosition }: AtmosphereProps) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const sunDirection = useMemo(() => new THREE.Vector3(), []);
  const center = useMemo(() => new THREE.Vector3(), []);
  const scaleHeight = radius * profile.scaleHeight;
  const shellRadius = radius + scaleHeight * SHELL_EXTENT;
  const shellPolarRatio = (radius * polarRatio + scaleHeight * SHELL_EXTENT) / shellRadius;

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(profile.color) },
      uMieColor: { value: new THREE.Color(profile.mieColor) },
      uSunsetColor: { value: new THREE.Color(profile.sunsetColor) },
      uAirglowColor: { value: new THREE.Color(profile.airglowColor ?? '#000000') },
      uHasAirglow: { value: profile.airglowColor ? 1 : 0 },
      uStrength: { value: profile.strength },
      uPlanetRadius: { value: radius },
      uPolarRatio: { value: polarRatio },
      uScaleHeight: { value: scaleHeight },
      uCenterView: { value: new THREE.Vector3() },
      uSunDirectionView: { value: new THREE.Vector3(0, 0, 1) }
    }),
    [profile, radius, polarRatio, scaleHeight]
  );

  useFrame(({ camera }) => {
    if (!material.current) return;
    sunDirection.copy(worldPosition).negate().normalize().transformDirection(camera.matrixWorldInverse);
    material.current.uniforms.uSunDirectionView.value.copy(sunDirection);
    center.copy(worldPosition).applyMatrix4(camera.matrixWorldInverse);
    material.current.uniforms.uCenterView.value.copy(center);
  });

  return (
    <mesh scale={[1, shellPolarRatio, 1]}>
      <sphereGeometry args={[shellRadius, 64, 32]} />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.BackSide}
      />
    </mesh>
  );
}
