import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useSolarActivity } from './solarActivity';
import { useViewSettings } from './viewSettings';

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
 * Physically based G2V solar photosphere (T_eff = 5772 K):
 *
 * - Visible mode (`uEuvMix = 0`): true space appearance — blinding pure white
 *   photosphere with per-channel Neckel & Labs (1994) spectral limb darkening
 *   (blue drops faster than red toward the cooler upper photosphere at the
 *   limb), realistic subtle white-light convection granulation, active-latitude
 *   sunspots (umbra/penumbra), and limb-brightened white faculae.
 * - SDO EUV 171 Å mode (`uEuvMix = 1`): optional false-color extreme-UV
 *   coronal visualization so visitors can contrast true space white light
 *   against NASA's golden AIA 171 Å observations.
 *
 * HDR luminance is scaled smoothly with camera distance so far views blaze
 * cleanly into AgX highlight roll-off while close-up solar inspection behaves
 * like an observatory neutral-density filter revealing photospheric structure.
 */
const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform bool uHasMap;
  uniform float uTime;
  uniform float uActivity;
  uniform float uEuvMix;
  uniform float uFarFactor;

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
    float convectionRate = mix(1.0, 1.38, uActivity);
    vec3 surfacePoint = spherePoint(vUv);

    // Subtle convective plasma advection without visible equirectangular seams.
    vec2 warp = vec2(
      fbm(surfacePoint * 3.2 + vec3(uTime * 0.02, uTime * 0.014, -uTime * 0.01) * convectionRate),
      fbm(surfacePoint * 3.2 + vec3(4.7 - uTime * 0.016, 1.3 + uTime * 0.012, 2.4) * convectionRate)
    );
    vec2 uv = vec2(
      fract(vUv.x + (warp.x - 0.5) * 0.024),
      clamp(vUv.y + (warp.y - 0.5) * 0.028, 0.001, 0.999)
    );

    float mapLum = 0.56;
    if (uHasMap) {
      vec3 base = texture2D(uMap, uv).rgb;
      float edgeDistance = min(uv.x, 1.0 - uv.x);
      float edgeBlend = 1.0 - smoothstep(0.0, 0.04, edgeDistance);
      vec3 oppositeEdge = texture2D(uMap, vec2(1.0 - uv.x, uv.y)).rgb;
      base = mix(base, (base + oppositeEdge) * 0.5, edgeBlend);
      // Extract structural luminance only — discard any false-color orange tint baked in the JPEG.
      mapLum = dot(base, vec3(0.299, 0.587, 0.114));
    }

    // Two physical convection scales: photospheric granulation + supergranules.
    float cells = fbm(
      surfacePoint * 62.0 +
      vec3(uTime * 0.36, -uTime * 0.24, uTime * 0.18) * convectionRate
    );
    float microCells = noise(
      surfacePoint * 145.0 -
      vec3(uTime * 0.52, uTime * 0.31, -uTime * 0.27) * convectionRate
    );
    float superCells = fbm(
      surfacePoint * 16.0 +
      vec3(-uTime * 0.09, uTime * 0.07, uTime * 0.05) * convectionRate
    );

    // Mask equirectangular UV seam and pole pinching smoothly.
    float geometryEdge = 1.0 - smoothstep(0.0, 0.055, min(vUv.x, 1.0 - vUv.x));
    float polePinch = smoothstep(0.76, 0.98, abs(vUv.y * 2.0 - 1.0));
    float structure = mix(mapLum, 0.52 + cells * 0.26, max(geometryEdge, polePinch * 0.85));

    // Viewing angle cosine mu = cos(theta) for physical solar limb darkening.
    vec3 normal = normalize(vNormalView);
    vec3 viewDirection = normalize(-vPositionView);
    float mu = clamp(dot(normal, viewDirection), 0.0, 1.0);
    float om = 1.0 - mu;

    // -------------------------------------------------------------------------
    // 1) TRUE VISIBLE WHITE-LIGHT PHOTOSPHERE (5772 K G2V blackbody in space)
    // -------------------------------------------------------------------------
    // Neckel & Labs (1994) per-channel quadratic limb darkening:
    // I_lambda(mu) / I_lambda(1) = 1 - u*(1-mu) - v*(1-mu)^2
    // Shorter (blue) wavelengths fall off faster toward the cooler limb, yielding
    // pure dazzling white at disk center and a delicate, natural ivory taper at
    // the edge — never an orange lava rim.
    vec3 limbDark = vec3(1.0)
      - vec3(0.44, 0.51, 0.62) * om
      - vec3(0.20, 0.23, 0.24) * (om * om);

    // 5772 K G2V linear sRGB photosphere white point (virtually pure white under AgX).
    vec3 g2vWhite = vec3(1.0, 0.978, 0.952);

    // Realistic white-light convective granulation contrast (~10-16% RMS).
    float granule = mix(0.88, 1.12, clamp(cells * 0.62 + microCells * 0.22 + (structure - 0.5) * 0.45, 0.0, 1.0));
    float superGranule = 0.96 + 0.08 * superCells;

    // Active-region sunspots confined to solar royal latitudes (±7°..±36°).
    float absLat = abs(surfacePoint.y);
    float royalBelt = smoothstep(0.06, 0.16, absLat) * (1.0 - smoothstep(0.46, 0.64, absLat));
    float spotField = fbm(surfacePoint * 9.5 + vec3(1.7, -0.9, 3.2) + vec3(uTime * 0.008, 0.0, 0.0));
    float spotThreshold = mix(0.75, 0.68, uActivity);
    float penumbra = smoothstep(spotThreshold, spotThreshold + 0.06, spotField) * royalBelt;
    float umbra = smoothstep(spotThreshold + 0.045, spotThreshold + 0.095, spotField) * royalBelt;

    // Bright white magnetic faculae around active regions, most visible near the limb.
    float faculaRing = smoothstep(spotThreshold - 0.07, spotThreshold + 0.01, spotField) * (1.0 - penumbra) * royalBelt;
    float faculaLift = faculaRing * (0.28 + 0.95 * pow(om, 1.4)) * (0.45 + 0.55 * uActivity);

    // Spot shading: umbra ~3800 K (dim warm-grey), penumbra ~5000 K.
    vec3 spotTint = mix(vec3(1.0), vec3(0.74, 0.66, 0.57), penumbra * 0.72);
    spotTint = mix(spotTint, vec3(0.26, 0.20, 0.16), umbra * 0.85);

    vec3 visiblePhotosphere = g2vWhite * granule * superGranule * spotTint;
    visiblePhotosphere += vec3(1.0, 0.99, 0.97) * faculaLift * 0.35;
    visiblePhotosphere *= limbDark;

    // Distance-adapted HDR energy: close-up behaves like a solar neutral-density
    // filter (clear granulation, sunspots, spectral limb darkening); far view
    // blazes as an intense pure-white star feeding clean silver-white bloom.
    float visibleHdr = mix(1.95, 4.65, uFarFactor) * mix(1.0, 1.15, uActivity);
    vec3 visibleColor = visiblePhotosphere * visibleHdr;

    // -------------------------------------------------------------------------
    // 2) OPTIONAL SDO AIA 171 Å FALSE-COLOR EUV OBSERVATION VIEW
    // -------------------------------------------------------------------------
    float flare = pow(
      fbm(surfacePoint * 11.0 - vec3(uTime * 0.08, uTime * 0.055, -uTime * 0.04) * convectionRate),
      2.5
    );
    float euvHeat = clamp(structure * 1.35 + cells * 0.42 + superCells * 0.22 - 0.55, 0.0, 1.0);
    vec3 euvCool = vec3(0.36, 0.11, 0.02);
    vec3 euvWarm = vec3(0.98, 0.64, 0.14);
    vec3 euvHot = vec3(1.0, 0.95, 0.76);
    vec3 euvColor = mix(euvCool, euvWarm, smoothstep(0.0, 0.72, euvHeat));
    euvColor = mix(euvColor, euvHot, smoothstep(0.62, 1.0, euvHeat));
    euvColor += vec3(1.0, 0.85, 0.45) * flare * mix(0.45, 0.95, uActivity);
    // In extreme UV (optically thin corona), the limb actually brightens!
    euvColor *= mix(0.75, 1.12, pow(mu, 0.35));
    euvColor += vec3(1.0, 0.72, 0.24) * pow(om, 3.6) * mix(0.85, 1.35, uActivity);
    euvColor *= mix(1.95, 2.75, uActivity);

    vec3 finalColor = mix(visibleColor, euvColor, uEuvMix);
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

/**
 * Animated physical solar photosphere material (true 5772 K white light by
 * default, with an optional SDO AIA 171 Å false-color EUV switch).
 */
export function SunSurface({ map, radius }: { map: THREE.Texture | null; radius: number }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const activity = useSolarActivity((state) => state.level);
  const sunSpectrum = useViewSettings((state) => state.sunSpectrum);
  const euvCurrent = useRef(sunSpectrum === 'euv171' ? 1 : 0);

  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uHasMap: { value: map !== null },
      uTime: { value: 0 },
      uActivity: { value: 0 },
      uEuvMix: { value: 0 },
      uFarFactor: { value: 1 }
    }),
    [map]
  );

  useEffect(() => {
    if (!map) return;
    map.wrapS = THREE.RepeatWrapping;
    map.needsUpdate = true;
  }, [map]);

  useFrame(({ clock, camera }, delta) => {
    if (!material.current) return;
    const targetEuv = sunSpectrum === 'euv171' ? 1 : 0;
    euvCurrent.current = THREE.MathUtils.damp(euvCurrent.current, targetEuv, 4.5, delta);

    const distRatio = camera.position.length() / Math.max(radius, 1);
    const farFactor = THREE.MathUtils.smoothstep(distRatio, 3.2, 16.0);

    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uActivity.value = activity;
    material.current.uniforms.uEuvMix.value = euvCurrent.current;
    material.current.uniforms.uFarFactor.value = farFactor;
  });

  return <shaderMaterial ref={material} vertexShader={VERTEX} fragmentShader={FRAGMENT} uniforms={uniforms} toneMapped={false} />;
}
