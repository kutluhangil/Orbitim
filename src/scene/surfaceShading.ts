import { useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getBodyRecord, type BodyId } from '../lib/ephemeris/bodies';
import {
  AU_KM,
  getSolarIllumination,
  MAX_SOLAR_OCCLUDERS,
  SUN_RADIUS_KM,
  solarOccludersFor
} from '../lib/ephemeris/illumination';
import { EARTH_CLOUD_DRIFT_DAYS, J2000_MS } from '../lib/ephemeris/rotation';
import { getTextureSet } from '../lib/textures/registry';
import { sceneRadiusOf, type PositionRegistry } from './bodyPositions';
import { useSimTime } from './useSimTime';
import { useViewSettings } from './viewSettings';

/**
 * Physical surface shading injected into Three's `MeshStandardMaterial`:
 * - Exact physical-AU angular-disc eclipses (umbra + penumbra + annular cap).
 * - Lommel-Seeliger + opposition-surge regolith photometry on airless worlds.
 * - Secondary planetshine (Earthshine, Jupitershine, Saturnshine) on moons and
 *   warm ringshine onto Saturn's night hemisphere.
 * - Twilight Rayleigh sunset reddening across atmospheric terminators (surface + clouds).
 * - Night-masked Earth city lights, cloud shadows, ring shadows and gas-giant zonal jets.
 */

const MAX_OCCLUDERS = MAX_SOLAR_OCCLUDERS;

const ZONAL_DRIFT: Partial<Record<BodyId, number>> = {
  jupiter: 0.0008,
  saturn: 0.0032,
  neptune: 0.0042
};

/**
 * Lommel-Seeliger regolith photometry blend (0 = standard Lambert/PBR,
 * 1 = porous airless regolith with limb brightness & opposition surge).
 */
const REGOLITH_FACTOR: Partial<Record<BodyId, number>> = {
  mercury: 0.92,
  moon: 0.95,
  ceres: 0.92,
  pluto: 0.65,
  charon: 0.85,
  io: 0.55,
  europa: 0.45,
  ganymede: 0.72,
  callisto: 0.92,
  phobos: 0.95,
  deimos: 0.95,
  triton: 0.55,
  mimas: 0.85,
  enceladus: 0.35,
  tethys: 0.78,
  dione: 0.8,
  rhea: 0.85,
  iapetus: 0.88,
  titania: 0.82,
  oberon: 0.88,
  miranda: 0.82
};

/** Subtle parent planetshine albedo and base intensity on orbiting moons. */
const PLANETSHINE_BASE: Partial<Record<BodyId, { color: string; intensity: number }>> = {
  earth: { color: '#69a6e8', intensity: 0.048 },
  mars: { color: '#c8734d', intensity: 0.032 },
  jupiter: { color: '#d8b48c', intensity: 0.056 },
  saturn: { color: '#e4d2a6', intensity: 0.044 },
  uranus: { color: '#9ad8e0', intensity: 0.034 },
  neptune: { color: '#6992e8', intensity: 0.032 },
  pluto: { color: '#c4ab92', intensity: 0.024 }
};

/**
 * Luminance-derived screen-space micro-relief strength for rocky and icy
 * worlds, disabled automatically whenever a genuine elevation normalMap is bound.
 */
const SOLID_RELIEF_STRENGTH: Partial<Record<BodyId, number>> = {
  mercury: 0.32,
  moon: 0.3,
  mars: 0.26,
  earth: 0.16,
  ceres: 0.34,
  pluto: 0.28,
  charon: 0.3,
  io: 0.2,
  europa: 0.28,
  ganymede: 0.26,
  callisto: 0.32,
  enceladus: 0.28,
  rhea: 0.3,
  iapetus: 0.26
};

const VARYINGS = /* glsl */ `
  varying vec3 vOrbitimWorld;
  varying vec3 vOrbitimNormal;
`;

const VERTEX_UNIFORMS = /* glsl */ `
  uniform vec3 uInvShapeScaleSq;
`;

const VERTEX_ASSIGN = /* glsl */ `
  vOrbitimWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
  vOrbitimNormal = mat3( modelMatrix ) * ( normal * uInvShapeScaleSq );
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
  ${VARYINGS}

  uniform vec3 uBodyHeliocentric;
  uniform float uBodyRadiusAU;
  uniform vec4 uOccluders[ ${MAX_OCCLUDERS} ];
  uniform int uOccluderCount;
  uniform float uSunRadiusAU;
  uniform float uUmbraFloor;
  uniform float uRegolithFactor;
  uniform vec3 uPlanetshineDir;
  uniform vec3 uPlanetshineColor;
  uniform float uRingshine;

  vec3 orbitimEqjNormal() {
    vec3 sceneNormal = normalize( vOrbitimNormal );
    return vec3( sceneNormal.x, -sceneNormal.z, sceneNormal.y );
  }

  vec3 orbitimSurfaceAU() {
    return uBodyHeliocentric + orbitimEqjNormal() * uBodyRadiusAU;
  }

  vec3 orbitimSunDirectionEQJ() {
    vec3 point = orbitimSurfaceAU();
    float distance = length( point );
    return distance > 0.0 ? -point / distance : vec3( 0.0, 0.0, 0.0 );
  }

  vec3 orbitimSunDirectionScene() {
    vec3 direction = orbitimSunDirectionEQJ();
    return normalize( vec3( direction.x, direction.z, -direction.y ) );
  }

  /** Cosine of the local sun angle: 1 at the subsolar point, -1 at midnight. */
  float orbitimDaylight() {
    return dot( orbitimEqjNormal(), orbitimSunDirectionEQJ() );
  }

  /** Fraction of the Sun still visible from this fragment, 0 in full umbra. */
  float orbitimSunlight() {
    vec3 surfacePoint = orbitimSurfaceAU();
    float sunDistance = length( surfacePoint );
    if ( sunDistance <= 0.0 ) return 1.0;

    vec3 toSun = -surfacePoint / sunDistance;
    float sunAngle = asin( clamp( uSunRadiusAU / sunDistance, 0.0, 1.0 ) );
    if ( sunAngle <= 0.0 ) return 1.0;

    float light = 1.0;

    for ( int i = 0; i < ${MAX_OCCLUDERS}; i++ ) {
      if ( i >= uOccluderCount ) break;

      vec3 toOccluder = uOccluders[ i ].xyz - surfacePoint;
      float occluderDistance = length( toOccluder );
      if ( occluderDistance <= 0.0 ) continue;

      vec3 occluderDirection = toOccluder / occluderDistance;
      float alignment = dot( occluderDirection, toSun );
      if ( alignment <= 0.0 ) continue;

      float occluderAngle = asin( clamp( uOccluders[ i ].w / occluderDistance, 0.0, 1.0 ) );
      if ( occluderAngle <= 0.0 ) continue;

      float separation = acos( clamp( alignment, -1.0, 1.0 ) );
      float contact = 1.0 - smoothstep(
        abs( sunAngle - occluderAngle ),
        sunAngle + occluderAngle,
        separation
      );
      float deepest = min( 1.0, ( occluderAngle * occluderAngle ) / ( sunAngle * sunAngle ) );
      light *= 1.0 - contact * deepest;
    }

    return light;
  }
`;

const DRIFT_DECLARATIONS = /* glsl */ `
  uniform float uDriftHours;
  uniform float uZonalRate;
`;

const DRIFT_MAP_FRAGMENT = /* glsl */ `
  #ifdef USE_MAP
    float latitude = vMapUv.y * 2.0 - 1.0;
    float zonal = ( 1.0 - latitude * latitude ) * uZonalRate * uDriftHours;
    vec4 sampledDiffuseColor = texture2D( map, vec2( fract( vMapUv.x + zonal ), vMapUv.y ) );
    diffuseColor *= sampledDiffuseColor;
  #endif
`;

/**
 * Physical regolith photometry + secondary planetshine/ringshine bounce,
 * injected right after Three's direct/indirect lighting accumulation.
 */
const PHOTOMETRY_END_FRAGMENT = /* glsl */ `
  {
    vec3 surfN = normalize( vOrbitimNormal );
    vec3 sunDir = orbitimSunDirectionScene();
    vec3 viewDir = normalize( cameraPosition - vOrbitimWorld );

    if ( uRegolithFactor > 0.001 ) {
      float dotNL = max( dot( surfN, sunDir ), 0.0 );
      float dotNV = max( dot( surfN, viewDir ), 0.0 );
      // Lommel-Seeliger ratio over Lambertian diffuse keeps lunar/mercurian limbs
      // bright and crisp rather than falling off like a smooth matte plastic ball.
      float lsRatio = clamp( 2.0 / ( dotNL + dotNV + 0.24 ), 0.84, 2.02 );
      float cosPhase = max( dot( sunDir, viewDir ), 0.0 );
      float opposition = 1.0 + 0.16 * pow( cosPhase, 10.0 );
      reflectedLight.directDiffuse *= mix( 1.0, lsRatio * opposition, uRegolithFactor );
      // Suppress glossy GGX highlights on powdery porous regolith.
      reflectedLight.directSpecular *= ( 1.0 - uRegolithFactor * 0.88 );
    }

    // Secondary reflected light from a host planet (Earthshine / Jupitershine / Saturnshine).
    float pDot = max( dot( surfN, uPlanetshineDir ), 0.0 );
    if ( pDot > 0.0 ) {
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uPlanetshineColor * pDot;
    }

    // Warm ring-reflected scatter onto Saturn's night hemisphere.
    if ( uRingshine > 0.001 ) {
      float nightHem = smoothstep( 0.05, -0.35, dot( surfN, sunDir ) );
      float ringElev = abs( dot( surfN, uRingNormal ) );
      float midLat = smoothstep( 0.04, 0.28, ringElev ) * ( 1.0 - smoothstep( 0.72, 0.98, ringElev ) );
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.95, 0.90, 0.80 ) * ( uRingshine * nightHem * midLat );
    }
  }
`;

const CINEMATIC_UMBRA_FLOOR = 0.045;
const SCIENTIFIC_UMBRA_FLOOR = 0.012;
const AERIAL_STRENGTH = 0.52;
const CLOUD_SHADOW_STRENGTH = 0.62;

export const EARTH_CLOUD_BASE_ALTITUDE_RATIO = 0.0015;
export const EARTH_CLOUD_RELIEF_RATIO = 0.00165;

const RING_SHADOW_STRENGTH = 0.82;

const NO_CLOUD = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
NO_CLOUD.needsUpdate = true;

export interface MaterialPatch {
  onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms) => void;
  customProgramCacheKey: () => string;
}

export function mergePatches(patches: MaterialPatch[]): MaterialPatch {
  return {
    onBeforeCompile: (shader) => {
      for (const patch of patches) patch.onBeforeCompile(shader);
    },
    customProgramCacheKey: () => patches.map((patch) => patch.customProgramCacheKey()).join('+')
  };
}

export interface BodyShading {
  surface: MaterialPatch;
  clouds: MaterialPatch;
}

export interface RingShadow {
  normal: THREE.Vector3;
  inner: number;
  outer: number;
  map: THREE.Texture | null;
}

export function useBodyShading(
  id: BodyId,
  registry: PositionRegistry,
  atmosphereColor?: string | null,
  sunsetColor?: string | null,
  cloudShadowMap?: THREE.Texture | null,
  ringShadow?: RingShadow | null,
  hasNormalMap?: boolean,
  shapeScale?: readonly [number, number, number]
): BodyShading {
  const record = getBodyRecord(id);
  const casters = useMemo(() => solarOccludersFor(id), [id]);
  const drifts = ZONAL_DRIFT[id] !== undefined;
  const hasAerial = !!atmosphereColor;
  const hasTwilight = !!sunsetColor;
  const scientificContrast = useViewSettings((state) => state.mode === 'scientific');
  const hasCloudShadow = !!getTextureSet(id)?.cloudMap;
  const hasRingShadow = !!record.rings;
  const reliefStrength = SOLID_RELIEF_STRENGTH[id] ?? 0;
  const hasRelief = reliefStrength > 0 && !!getTextureSet(id);
  const regolithFactor = REGOLITH_FACTOR[id] ?? 0;
  const parentShineBase = record.parent ? PLANETSHINE_BASE[record.parent] : undefined;
  const parentShineColor = useMemo(
    () => (parentShineBase ? new THREE.Color(parentShineBase.color) : null),
    [parentShineBase]
  );
  const scratchParentDir = useMemo(() => new THREE.Vector3(), []);
  const scratchSunFromParent = useMemo(() => new THREE.Vector3(), []);

  const uniforms = useMemo(
    () => ({
      uInvShapeScaleSq: { value: new THREE.Vector3(1, 1, 1) },
      uBodyHeliocentric: { value: new THREE.Vector3() },
      uBodyRadiusAU: { value: record.radiusKm / AU_KM },
      uOccluders: { value: Array.from({ length: MAX_OCCLUDERS }, () => new THREE.Vector4()) },
      uOccluderCount: { value: casters.length },
      uSunRadiusAU: { value: SUN_RADIUS_KM / AU_KM },
      uUmbraFloor: { value: CINEMATIC_UMBRA_FLOOR },
      uRegolithFactor: { value: regolithFactor },
      uPlanetshineDir: { value: new THREE.Vector3(0, 1, 0) },
      uPlanetshineColor: { value: new THREE.Color(0, 0, 0) },
      uRingshine: { value: id === 'saturn' ? 0.024 : 0 },
      uDriftHours: { value: 0 },
      uZonalRate: { value: ZONAL_DRIFT[id] ?? 0 },
      uReliefStrength: { value: reliefStrength },
      uReliefRoughnessMask: { value: id === 'earth' ? 1.0 : 0.0 },
      uAerialColor: { value: new THREE.Color(atmosphereColor ?? '#000000') },
      uSunsetColor: { value: new THREE.Color(sunsetColor ?? '#ff7b3b') },
      uCloudShadow: { value: NO_CLOUD as THREE.Texture },
      uCloudDriftTurns: { value: 0 },
      uCloudReach: {
        value:
          sceneRadiusOf(id) *
          (EARTH_CLOUD_BASE_ALTITUDE_RATIO + EARTH_CLOUD_RELIEF_RATIO * 0.6)
      },
      uRingCenter: { value: new THREE.Vector3() },
      uRingNormal: { value: new THREE.Vector3(0, 1, 0) },
      uRingInner: { value: 0 },
      uRingOuter: { value: 0 },
      uRingMap: { value: NO_CLOUD as THREE.Texture },
      uHasRingMap: { value: false }
    }),
    [id, record.radiusKm, casters, atmosphereColor, sunsetColor, reliefStrength, regolithFactor]
  );

  if (shapeScale) {
    uniforms.uInvShapeScaleSq.value.set(
      1 / (shapeScale[0] * shapeScale[0]),
      1 / (shapeScale[1] * shapeScale[1]),
      1 / (shapeScale[2] * shapeScale[2])
    );
  } else {
    uniforms.uInvShapeScaleSq.value.set(1, 1, 1);
  }
  uniforms.uCloudShadow.value = cloudShadowMap ?? NO_CLOUD;
  uniforms.uReliefStrength.value = hasNormalMap ? 0 : reliefStrength;
  if (ringShadow) {
    uniforms.uRingNormal.value.copy(ringShadow.normal);
    uniforms.uRingInner.value = ringShadow.inner;
    uniforms.uRingOuter.value = ringShadow.outer;
    uniforms.uRingMap.value = ringShadow.map ?? NO_CLOUD;
    uniforms.uHasRingMap.value = !!ringShadow.map;
  }

  useFrame(() => {
    const date = useSimTime.getState().date;
    const illumination = getSolarIllumination(id, date);
    uniforms.uBodyHeliocentric.value.set(
      illumination.body.x,
      illumination.body.y,
      illumination.body.z
    );
    for (let i = 0; i < illumination.occluders.length; i++) {
      const occluder = illumination.occluders[i];
      uniforms.uOccluders.value[i].set(
        occluder.heliocentric.x,
        occluder.heliocentric.y,
        occluder.heliocentric.z,
        occluder.radiusAU
      );
    }
    uniforms.uOccluderCount.value = illumination.occluders.length;
    uniforms.uUmbraFloor.value = scientificContrast ? SCIENTIFIC_UMBRA_FLOOR : CINEMATIC_UMBRA_FLOOR;
    uniforms.uDriftHours.value = (date.getTime() - J2000_MS) / 3600000;
    if (hasCloudShadow) {
      const elapsedDays = (date.getTime() - J2000_MS) / 86_400_000;
      uniforms.uCloudDriftTurns.value = (elapsedDays / EARTH_CLOUD_DRIFT_DAYS) % 1;
    }
    if (hasRingShadow) {
      const bodyPos = registry.get(id)!;
      uniforms.uRingCenter.value.copy(bodyPos);
      if (ringShadow) uniforms.uRingNormal.value.copy(ringShadow.normal);
      if (id === 'saturn') {
        // Ringshine peaks when sunlight hits the rings at high solar elevation.
        const sunElev = Math.abs(
          (-bodyPos.x * uniforms.uRingNormal.value.x -
            bodyPos.y * uniforms.uRingNormal.value.y -
            bodyPos.z * uniforms.uRingNormal.value.z) /
            Math.max(bodyPos.length(), 1e-4)
        );
        uniforms.uRingshine.value = (scientificContrast ? 0.015 : 0.026) * (0.35 + 0.65 * sunElev);
      }
    }

    // Physical phase-dependent planetshine onto moons (brightest when host is "full" as seen from the moon).
    if (record.parent && parentShineBase && parentShineColor) {
      const selfPos = registry.get(id);
      const parentPos = registry.get(record.parent);
      if (selfPos && parentPos) {
        scratchParentDir.subVectors(parentPos, selfPos).normalize();
        uniforms.uPlanetshineDir.value.copy(scratchParentDir);
        scratchSunFromParent.copy(parentPos).negate().normalize();
        // Phase of host as seen from moon: +1 when moon is between Sun and host ("Full Earth" from Moon).
        const hostPhase = Math.max(0, 0.5 - 0.5 * scratchSunFromParent.dot(scratchParentDir));
        const gain = parentShineBase.intensity * (scientificContrast ? 0.6 : 1.0) * (0.15 + 0.85 * hostPhase);
        uniforms.uPlanetshineColor.value.copy(parentShineColor).multiplyScalar(gain);
      }
    }
  });

  return useMemo(() => {
    const patchVertex = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${VARYINGS}\n${VERTEX_UNIFORMS}\nvoid main() {`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_ASSIGN}`);
    };

    const AERIAL_DECLARATIONS = /* glsl */ `
      uniform vec3 uAerialColor;
      uniform vec3 uSunsetColor;
    `;
    const AERIAL_FRAGMENT = /* glsl */ `
      vec3 orbitimView = normalize( cameraPosition - vOrbitimWorld );
      float orbitimRim = 1.0 - abs( dot( orbitimView, normalize( vOrbitimNormal ) ) );
      float orbitimDayVal = orbitimDaylight();
      float orbitimLit = smoothstep( -0.05, 0.35, orbitimDayVal );
      float orbitimTwilight = exp( -pow( ( orbitimDayVal - 0.02 ) / 0.14, 2.0 ) );
      vec3 orbitimHazeHue = mix( uAerialColor, uSunsetColor, orbitimTwilight * 0.52 );
      diffuseColor.rgb = mix(
        diffuseColor.rgb,
        orbitimHazeHue,
        clamp( pow( orbitimRim, 3.0 ) * ( orbitimLit + orbitimTwilight * 0.25 ) * ${AERIAL_STRENGTH.toFixed(2)}, 0.0, 1.0 )
      );
      ${hasTwilight ? `diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * mix( vec3( 1.0 ), uSunsetColor * 1.15, 0.45 ), orbitimTwilight * 0.42 );` : ''}
    `;

    const CLOUD_DECLARATIONS = /* glsl */ `
      uniform sampler2D uCloudShadow;
      uniform float uCloudReach;
      uniform float uCloudDriftTurns;
    `;
    const CLOUD_FRAGMENT = /* glsl */ `
      #ifdef USE_MAP
      {
        vec3 cloudN = normalize( vOrbitimNormal );
        vec3 cloudSun = orbitimSunDirectionScene();
        float cloudElev = dot( cloudSun, cloudN );
        if ( cloudElev > 0.02 ) {
          vec3 cloudTangent = normalize( cloudSun - cloudElev * cloudN );
          vec3 dpx = dFdx( vOrbitimWorld );
          vec3 dpy = dFdy( vOrbitimWorld );
          vec2 duvx = dFdx( vMapUv );
          vec2 duvy = dFdy( vMapUv );
          float a11 = dot( dpx, dpx );
          float a12 = dot( dpx, dpy );
          float a22 = dot( dpy, dpy );
          float det = a11 * a22 - a12 * a12;
          if ( abs( det ) > 1e-12 ) {
            float bx = dot( dpx, cloudTangent );
            float by = dot( dpy, cloudTangent );
            float ca = ( a22 * bx - a12 * by ) / det;
            float cb = ( a11 * by - a12 * bx ) / det;
            vec2 cloudStep = ca * duvx + cb * duvy;
            float throwDist = uCloudReach * sqrt( 1.0 - cloudElev * cloudElev ) / max( cloudElev, 0.15 );
            vec2 cloudUv = vMapUv + cloudStep * throwDist;
            vec2 shiftedCloudUv = vec2( fract( cloudUv.x - uCloudDriftTurns ), clamp( cloudUv.y, 0.0, 1.0 ) );
            float cloud = texture2D( uCloudShadow, shiftedCloudUv ).r;
            float cloudDay = smoothstep( 0.02, 0.32, cloudElev );
            diffuseColor.rgb *= 1.0 - cloud * ${CLOUD_SHADOW_STRENGTH.toFixed(2)} * cloudDay;
          }
        }
      }
      #endif
    `;

    const RING_DECLARATIONS = /* glsl */ `
      uniform vec3 uRingCenter;
      uniform vec3 uRingNormal;
      uniform float uRingInner;
      uniform float uRingOuter;
      uniform sampler2D uRingMap;
      uniform bool uHasRingMap;
    `;
    const RING_FRAGMENT = /* glsl */ `
      {
        vec3 ringSun = orbitimSunDirectionScene();
        float ringDenom = dot( ringSun, uRingNormal );
        if ( abs( ringDenom ) > 1e-4 ) {
          float ringT = dot( uRingCenter - vOrbitimWorld, uRingNormal ) / ringDenom;
          if ( ringT > 0.0 ) {
            float ringR = length( vOrbitimWorld + ringSun * ringT - uRingCenter );
            if ( ringR > uRingInner && ringR < uRingOuter ) {
              float ringStrip = ( ringR - uRingInner ) / ( uRingOuter - uRingInner );
              float ringAlpha = uHasRingMap ? texture2D( uRingMap, vec2( ringStrip, 0.5 ) ).a : 0.0;
              diffuseColor.rgb *= 1.0 - ringAlpha * ${RING_SHADOW_STRENGTH.toFixed(2)};
            }
          }
        }
      }
    `;

    const RELIEF_DECLARATIONS = /* glsl */ `
      uniform float uReliefStrength;
      uniform float uReliefRoughnessMask;
    `;
    const RELIEF_NORMAL_FRAGMENT = /* glsl */ `
      if ( uReliefStrength > 0.0 ) {
        vec3 dpx = dFdx( - vViewPosition );
        vec3 dpy = dFdy( - vViewPosition );
        float lenX = length( dpx );
        float lenY = length( dpy );
        if ( lenX > 1e-10 && lenY > 1e-10 ) {
          vec3 vSigmaX = dpx / lenX;
          vec3 vSigmaY = dpy / lenY;
          vec3 R1 = cross( vSigmaY, normal );
          vec3 R2 = cross( normal, vSigmaX );
          float fFaceDir = gl_FrontFacing ? 1.0 : -1.0;
          float fDet = dot( vSigmaX, R1 ) * fFaceDir;
          if ( abs( fDet ) > 1e-6 ) {
            float orbitimLum = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
            float mask = uReliefRoughnessMask > 0.5 ? smoothstep( 0.45, 0.85, roughnessFactor ) : 1.0;
            float hScale = uReliefStrength * mask;
            float dHx = clamp( dFdx( orbitimLum ) * hScale, -0.35, 0.35 );
            float dHy = clamp( dFdy( orbitimLum ) * hScale, -0.35, 0.35 );
            vec3 vGrad = sign( fDet ) * ( dHx * R1 + dHy * R2 );
            normal = normalize( abs( fDet ) * normal - vGrad );
          }
        }
      }
    `;

    return {
      surface: {
        onBeforeCompile: (shader) => {
          patchVertex(shader);
          shader.fragmentShader = shader.fragmentShader
            .replace(
              'void main() {',
              `${FRAGMENT_DECLARATIONS}\n${drifts ? DRIFT_DECLARATIONS : ''}\n${
                hasAerial ? AERIAL_DECLARATIONS : ''
              }\n${hasCloudShadow ? CLOUD_DECLARATIONS : ''}\n${
                hasRingShadow ? RING_DECLARATIONS : 'uniform vec3 uRingNormal;'
              }\n${hasRelief ? RELIEF_DECLARATIONS : ''}\nvoid main() {`
            )
            .replace('#include <map_fragment>', drifts ? DRIFT_MAP_FRAGMENT : '#include <map_fragment>')
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
               diffuseColor.rgb *= mix( uUmbraFloor, 1.0, orbitimSunlight() );
               ${hasRingShadow ? RING_FRAGMENT : ''}
               ${hasCloudShadow ? CLOUD_FRAGMENT : ''}
               ${hasAerial ? AERIAL_FRAGMENT : ''}`
            )
            .replace(
              '#include <normal_fragment_maps>',
              `#include <normal_fragment_maps>
               ${hasRelief ? RELIEF_NORMAL_FRAGMENT : ''}`
            )
            .replace(
              '#include <lights_fragment_end>',
              `#include <lights_fragment_end>
               ${PHOTOMETRY_END_FRAGMENT}`
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
               totalEmissiveRadiance *= smoothstep( 0.10, -0.22, orbitimDaylight() );`
            );
        },
        customProgramCacheKey: () =>
          `orbitim-surface-v2${drifts ? '-drift' : ''}${hasAerial ? '-aerial' : ''}${
            hasTwilight ? '-twilight' : ''
          }${hasCloudShadow ? '-cloudshadow' : ''}${hasRingShadow ? '-ringshadow' : ''}${
            hasRelief ? '-relief' : ''
          }`
      },

      clouds: {
        onBeforeCompile: (shader) => {
          patchVertex(shader);
          shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', `${FRAGMENT_DECLARATIONS}\nuniform vec3 uSunsetColor;\nvoid main() {`)
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
               float orbitimDayVal = orbitimDaylight();
               float orbitimDay = smoothstep( -0.14, 0.28, orbitimDayVal );
               float cloudTwilight = exp( -pow( ( orbitimDayVal - 0.01 ) / 0.13, 2.0 ) );
               vec3 cloudHue = mix( vec3( 1.0 ), uSunsetColor * 1.12, cloudTwilight * 0.45 );
               diffuseColor.rgb *= cloudHue * orbitimDay * mix( uUmbraFloor, 1.0, orbitimSunlight() );`
            );
        },
        customProgramCacheKey: () => 'orbitim-clouds-v2'
      }
    };
  }, [uniforms, drifts, hasAerial, hasTwilight, hasCloudShadow, hasRingShadow, hasRelief]);
}
