import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useSolarActivity } from './solarActivity';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vPositionView;

  void main() {
    vUv = uv;
    vNormalView = normalize(normalMatrix * normal);
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vPositionView = viewPosition.xyz;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

/**
 * Live photosphere shader: boils with two convection scales, glowing faculae
 * active regions, incandescent white-gold granulation peaks, and a radiant
 * chromospheric limb that feeds clean HDR energy into post-process bloom.
 */
const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform vec3 uHot;
  uniform vec3 uCool;
  uniform float uActivity;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vPositionView;

  float hash(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), u.x),
        mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), u.x),
        u.y
      ),
      mix(
        mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), u.x),
        mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), u.x),
        u.y
      ),
      u.z
    );
  }

  float fbm(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p *= 2.02;
      amplitude *= 0.5;
    }
    return value;
  }

  vec3 spherePoint(vec2 uv) {
    float longitude = uv.x * 6.28318530718;
    float latitude = (uv.y - 0.5) * 3.14159265359;
    float cosLatitude = cos(latitude);
    return vec3(
      cosLatitude * cos(longitude),
      sin(latitude),
      cosLatitude * sin(longitude)
    );
  }

  void main() {
    float convectionRate = mix(1.05, 1.45, uActivity);
    vec3 surfacePoint = spherePoint(vUv);
    vec2 warp = vec2(
      fbm(surfacePoint * 3.4 + vec3(uTime * 0.028, uTime * 0.019, -uTime * 0.012) * convectionRate),
      fbm(surfacePoint * 3.4 + vec3(4.7 - uTime * 0.022, 1.3 + uTime * 0.015, 2.4) * convectionRate)
    );
    vec2 uv = vec2(
      fract(vUv.x + (warp.x - 0.5) * 0.032),
      clamp(vUv.y + (warp.y - 0.5) * 0.036, 0.001, 0.999)
    );

    vec3 base = texture2D(uMap, uv).rgb;
    float edgeDistance = min(uv.x, 1.0 - uv.x);
    float edgeBlend = 1.0 - smoothstep(0.0, 0.035, edgeDistance);
    vec3 oppositeEdge = texture2D(uMap, vec2(1.0 - uv.x, uv.y)).rgb;
    base = mix(base, (base + oppositeEdge) * 0.5, edgeBlend);

    // Fine solar granulation + broader boiling supergranules.
    float cells = fbm(
      surfacePoint * 54.0 +
      vec3(uTime * 0.45, -uTime * 0.3, uTime * 0.22) * convectionRate
    );
    float superCells = fbm(
      surfacePoint * 16.0 +
      vec3(-uTime * 0.12, uTime * 0.09, uTime * 0.07) * convectionRate
    );
    float flare = pow(
      fbm(
        surfacePoint * 11.0 -
        vec3(uTime * 0.08, uTime * 0.055, -uTime * 0.04) * convectionRate
      ),
      2.6
    );

    float brightness = dot(base, vec3(0.299, 0.587, 0.114));
    float geometryEdgeDistance = min(vUv.x, 1.0 - vUv.x);
    float geometryEdgeBlend = 1.0 - smoothstep(0.0, 0.055, geometryEdgeDistance);
    brightness = mix(brightness, 0.48 + cells * 0.3, geometryEdgeBlend);
    float poleCompression = smoothstep(0.78, 0.98, abs(vUv.y * 2.0 - 1.0));
    brightness = mix(brightness, 0.48 + cells * 0.3, poleCompression * 0.82);

    float heat = clamp(brightness * 1.45 + cells * 0.45 + superCells * 0.22 - 0.62, 0.0, 1.0);
    vec3 color = mix(uCool, uHot, heat);

    // Incandescent white-gold peaks on hot convection ridges & active faculae.
    color += vec3(1.0, 0.94, 0.78) * pow(max(heat - 0.42, 0.0), 1.35) * 1.55;
    color *= 1.0 + cells * 0.36;
    color += vec3(1.0, 0.84, 0.48) * flare * mix(0.45, 0.88, uActivity);

    // Realistic limb darkening paired with a fiery chromospheric rim.
    vec3 normal = normalize(vNormalView);
    vec3 viewDirection = normalize(-vPositionView);
    float mu = clamp(dot(normal, viewDirection), 0.0, 1.0);
    color *= mix(0.56, 1.18, pow(mu, 0.45));
    color += vec3(1.0, 0.74, 0.34) * pow(1.0 - mu, 4.2) * mix(0.95, 1.35, uActivity);

    // High-dynamic-range solar emission so Bloom radiates natural stellar brilliance.
    color *= mix(2.35, 3.05, uActivity);

    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * Animated photosphere material.
 */
export function SunSurface({ map }: { map: THREE.Texture | null }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const activity = useSolarActivity((state) => state.level);

  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uTime: { value: 0 },
      uHot: { value: new THREE.Color('#ffe89e') },
      uCool: { value: new THREE.Color('#cc3b0a') },
      uActivity: { value: 0 }
    }),
    [map]
  );

  useEffect(() => {
    if (!map) return;
    map.wrapS = THREE.RepeatWrapping;
    map.needsUpdate = true;
  }, [map]);

  useFrame(({ clock }) => {
    if (!material.current) return;
    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uActivity.value = activity;
  });

  return <shaderMaterial ref={material} vertexShader={VERTEX} fragmentShader={FRAGMENT} uniforms={uniforms} toneMapped={false} />;
}
