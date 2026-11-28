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
 * Surface shading that the stock materials cannot express: eclipse shadows cast
 * by one body onto another, city lights that only burn on the night side, and
 * the zonal jets of the gas giants.
 *
 * All of it is injected into `meshStandardMaterial` and `meshBasicMaterial`
 * rather than replacing them, so the bodies keep three's own lighting, tone
 * mapping and texture handling.
 *
 * Eclipse discs are evaluated in physical AU coordinates. The separate scene
 * layer may compress distance and exaggerate radii for navigation, but neither
 * transformation is permitted to change an umbra's angular geometry.
 */

/** The most occluders any one body has: Jupiter, with the four Galilean moons. */
const MAX_OCCLUDERS = MAX_SOLAR_OCCLUDERS;

/**
 * Equatorial jet speed relative to the body's bulk rotation, expressed as the
 * fraction of a full turn the jet gains per simulated hour. The gas giants have
 * no solid surface to rotate with, so their cloud bands genuinely slide past
 * one another; the drift is small at real time and obvious at a day a second.
 */
const ZONAL_DRIFT: Partial<Record<BodyId, number>> = {
  jupiter: 0.0008,
  saturn: 0.0032,
  neptune: 0.0042
};

/**
 * Luminance-derived screen-space micro-relief strength for rocky and icy
 * worlds, so craters, scarps and tectonic ridges catch low-angle terminator
 * sunlight cleanly in 4K/8K close-ups without inventing unseen topography.
 * Disabled automatically whenever a genuine elevation normalMap is bound.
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

/**
 * World position and world normal, carried by hand because three only emits
 * them for materials that use an environment map or a shadow map, and neither
 * is in play here. Multiplying by uInvShapeScaleSq before mat3(modelMatrix)
 * equals the exact inverse-transpose (R * S^-1) for oblate/irregular meshes
 * without needing a matrix inverse in the vertex shader.
 */
const VERTEX_ASSIGN = /* glsl */ `
  vOrbitimWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
  vOrbitimNormal = mat3( modelMatrix ) * ( normal * uInvShapeScaleSq );
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
  ${VARYINGS}

  // All eclipse values live in physical J2000/AU coordinates. The visible
  // scene is deliberately compressed and must never alter their angular ratios.
  uniform vec3 uBodyHeliocentric;
  uniform float uBodyRadiusAU;
  // xyz: heliocentric occluder centre in AU, w: measured radius in AU.
  uniform vec4 uOccluders[ ${MAX_OCCLUDERS} ];
  uniform int uOccluderCount;
  uniform float uSunRadiusAU;
  uniform float uUmbraFloor;

  vec3 orbitimEqjNormal() {
    vec3 sceneNormal = normalize( vOrbitimNormal );
    // Orbitim scene axes are EQJ x, z, -y. This restores the physical frame.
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

  /**
   * Fraction of the Sun still visible from this fragment, 0 in full umbra.
   *
   * The Sun is not a point, so an eclipse is a question of how much of its disc
   * an occluder covers. Both are reduced to angular radii as seen from the
   * fragment and the discs are overlapped: a smooth ramp from first to last
   * contact, capped at the area ratio. That cap is what gives an annular
   * eclipse — a moon too small or too distant to cover the disc never takes the
   * ground fully dark, however exactly it lines up.
  */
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
      // The occluder is behind this fragment, so it shadows the far side.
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

/**
 * Sampling the albedo map with a latitude-dependent longitude offset, in place
 * of three's straight lookup.
 */
const DRIFT_MAP_FRAGMENT = /* glsl */ `
  #ifdef USE_MAP
    // The jet is fastest at the equator and dies away at the poles.
    float latitude = vMapUv.y * 2.0 - 1.0;
    float zonal = ( 1.0 - latitude * latitude ) * uZonalRate * uDriftHours;
    vec4 sampledDiffuseColor = texture2D( map, vec2( fract( vMapUv.x + zonal ), vMapUv.y ) );
    diffuseColor *= sampledDiffuseColor;
  #endif
`;

/**
 * Light still reaching a fully eclipsed surface. Not zero: an umbra is lit by
 * the ring of atmosphere around the occluder and by the rest of the sky, and a
 * black disc on a planet reads as a hole rather than a shadow.
 */
const CINEMATIC_UMBRA_FLOOR = 0.06;
const SCIENTIFIC_UMBRA_FLOOR = 0.018;

/**
 * How far the surface is hazed toward its own atmosphere colour at the limb,
 * where the line of sight grazes the most air. Aerial perspective: the ground
 * near the horizon is seen through kilometres of lit atmosphere and washes out
 * into it. Confined to the daylit side, since it is scattered sunlight.
 */
const AERIAL_STRENGTH = 0.55;

/** How dark a fragment gets under the thickest cloud directly up-sun of it. */
const CLOUD_SHADOW_STRENGTH = 0.6;

/**
 * Earth cloud-shell height as fractions of the equatorial radius.
 *
 * The base shell sits at roughly 9.5 km and dense cloud tops can displace to
 * about 20 km. That keeps the layer physically separate without turning it into
 * a second atmosphere several hundred kilometres above the surface.
 */
export const EARTH_CLOUD_BASE_ALTITUDE_RATIO = 0.0015;
export const EARTH_CLOUD_RELIEF_RATIO = 0.00165;

/** How dark the ring shadow falls across the planet under the densest bands. */
const RING_SHADOW_STRENGTH = 0.8;

/**
 * Bound to the cloud-shadow sampler before the cloud map has loaded — a single
 * black texel reads as no cloud, so the surface stays unshadowed rather than
 * sampling a stale or undefined texture.
 */
const NO_CLOUD = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
NO_CLOUD.needsUpdate = true;

export interface MaterialPatch {
  onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms) => void;
  customProgramCacheKey: () => string;
}

/**
 * Runs several patches over one material. Each is written to leave the chunks
 * the others hook into intact, so they compose by being applied in order.
 */
export function mergePatches(patches: MaterialPatch[]): MaterialPatch {
  return {
    onBeforeCompile: (shader) => {
      for (const patch of patches) patch.onBeforeCompile(shader);
    },
    customProgramCacheKey: () => patches.map((patch) => patch.customProgramCacheKey()).join('+')
  };
}

export interface BodyShading {
  /** Patch for the body's own surface material. */
  surface: MaterialPatch;
  /** Patch for the separate cloud shell, where a body has one. */
  clouds: MaterialPatch;
}

/**
 * Builds the material patches for one body and keeps their uniforms current.
 * Owns its own frame callback, so a caller only has to hand the patches to the
 * materials.
 *
 * A body with an atmosphere hazes its own surface toward the given colour at the
 * limb (aerial perspective); bodies without one pass `null` and keep a hard
 * edge.
 */
export interface RingShadow {
  /** Unit normal of the ring plane in world space (the planet's spin axis). */
  normal: THREE.Vector3;
  /** Inner and outer ring radii, scene units. */
  inner: number;
  outer: number;
  /** Radial opacity strip, sampled the way the ring itself is. */
  map: THREE.Texture | null;
}

export function useBodyShading(
  id: BodyId,
  registry: PositionRegistry,
  atmosphereColor?: string | null,
  cloudShadowMap?: THREE.Texture | null,
  ringShadow?: RingShadow | null,
  hasNormalMap?: boolean,
  shapeScale?: readonly [number, number, number]
): BodyShading {
  const casters = useMemo(() => solarOccludersFor(id), [id]);
  const drifts = ZONAL_DRIFT[id] !== undefined;
  const hasAerial = !!atmosphereColor;
  const scientificContrast = useViewSettings((state) => state.mode === 'scientific');
  // Compiled in for any body the registry gives a cloud shell, whether or not
  // its map has loaded yet — the sampler binds the black fallback until it does,
  // so the program never has to recompile when the texture arrives.
  const hasCloudShadow = !!getTextureSet(id)?.cloudMap;
  const hasRingShadow = !!getBodyRecord(id).rings;
  const reliefStrength = SOLID_RELIEF_STRENGTH[id] ?? 0;
  const hasRelief = reliefStrength > 0 && !!getTextureSet(id);

  const uniforms = useMemo(
    () => ({
      uInvShapeScaleSq: { value: new THREE.Vector3(1, 1, 1) },
      uBodyHeliocentric: { value: new THREE.Vector3() },
      uBodyRadiusAU: { value: getBodyRecord(id).radiusKm / AU_KM },
      uOccluders: { value: Array.from({ length: MAX_OCCLUDERS }, () => new THREE.Vector4()) },
      uOccluderCount: { value: casters.length },
      uSunRadiusAU: { value: SUN_RADIUS_KM / AU_KM },
      uUmbraFloor: { value: CINEMATIC_UMBRA_FLOOR },
      uDriftHours: { value: 0 },
      uZonalRate: { value: ZONAL_DRIFT[id] ?? 0 },
      uReliefStrength: { value: reliefStrength },
      uReliefRoughnessMask: { value: id === 'earth' ? 1.0 : 0.0 },
      uAerialColor: { value: new THREE.Color(atmosphereColor ?? '#000000') },
      uCloudShadow: { value: NO_CLOUD as THREE.Texture },
      uCloudDriftTurns: { value: 0 },
      // Cloud shell altitude in scene units: the horizontal throw of a shadow is
      // this times the tangent of the sun's zenith angle.
      uCloudReach: {
        value:
          sceneRadiusOf(id) *
          (EARTH_CLOUD_BASE_ALTITUDE_RATIO + EARTH_CLOUD_RELIEF_RATIO * 0.6)
      },
      // Ring geometry is written in each render below, so these are only
      // placeholders — the memo does not depend on the ring inputs.
      uRingCenter: { value: new THREE.Vector3() },
      uRingNormal: { value: new THREE.Vector3(0, 1, 0) },
      uRingInner: { value: 0 },
      uRingOuter: { value: 0 },
      uRingMap: { value: NO_CLOUD as THREE.Texture },
      uHasRingMap: { value: false }
    }),
    [id, casters, atmosphereColor, reliefStrength]
  );

  // Exact inverse-transpose scale factors for oblate/irregular bodies.
  if (shapeScale) {
    uniforms.uInvShapeScaleSq.value.set(
      1 / (shapeScale[0] * shapeScale[0]),
      1 / (shapeScale[1] * shapeScale[1]),
      1 / (shapeScale[2] * shapeScale[2])
    );
  } else {
    uniforms.uInvShapeScaleSq.value.set(1, 1, 1);
  }
  // The cloud map is shared with the shell and only resident at the near level,
  // so the sampler follows it in and out rather than being fixed at compile.
  uniforms.uCloudShadow.value = cloudShadowMap ?? NO_CLOUD;
  // Genuine elevation normal maps (Moon LOLA, Earth) replace albedo-derived
  // micro-relief cleanly without recompiling the surface shader.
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
    // The ring plane passes through the planet's centre, which the shadow trace
    // measures the crossing radius from. Sync normal live as the spin axis updates.
    if (hasRingShadow) {
      uniforms.uRingCenter.value.copy(registry.get(id)!);
      if (ringShadow) uniforms.uRingNormal.value.copy(ringShadow.normal);
    }
  });

  return useMemo(() => {
    const patchVertex = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${VARYINGS}\n${VERTEX_UNIFORMS}\nvoid main() {`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_ASSIGN}`);
    };

    // Aerial perspective: a grazing line of sight near the limb crosses far more
    // lit air than one looking straight down, so the ground there fades into the
    // atmosphere's own colour. `cameraPosition` is a built-in three uniform.
    const AERIAL_DECLARATIONS = /* glsl */ `uniform vec3 uAerialColor;`;
    const AERIAL_FRAGMENT = /* glsl */ `
      vec3 orbitimView = normalize( cameraPosition - vOrbitimWorld );
      float orbitimRim = 1.0 - abs( dot( orbitimView, normalize( vOrbitimNormal ) ) );
      float orbitimLit = smoothstep( -0.05, 0.35, orbitimDaylight() );
      diffuseColor.rgb = mix(
        diffuseColor.rgb,
        uAerialColor,
        clamp( pow( orbitimRim, 3.2 ) * orbitimLit * ${AERIAL_STRENGTH.toFixed(2)}, 0.0, 1.0 )
      );
    `;

    // Cloud shadows. The cloud shell floats above the surface, so the cloud that
    // shadows a point is the one up-sun of it — sampled by stepping the map's UV
    // toward the Sun. The step is built without a tangent basis on the mesh: the
    // screen-space derivatives of the world position and the map UV give the
    // world-to-UV mapping at this pixel, and the sun-ward world tangent is
    // resolved through it. The throw lengthens as the Sun sinks, which is why the
    // shadows only read near the terminator, as they do from orbit.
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
            // altitude * tan(zenith): the horizontal distance the shadow is cast.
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

    // Ring shadow on the planet. The band a ring casts across the globe is the
    // set of surface points whose line to the Sun crosses the ring plane between
    // the inner and outer edge. The ray from this fragment towards the Sun is
    // intersected with that plane and the crossing radius sampled against the
    // ring's own opacity strip — the same strip the ring is drawn from, so the
    // shadow carries the Cassini division and the fading edges rather than a
    // hard disc.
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
              // A missing opacity strip must not turn the entire geometric
              // ring span into one broad, fictitious shadow. Uranus's named
              // rings are rendered procedurally on the plane and are too narrow
              // for this coarse surface-shadow pass.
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
    // Scale-invariant screen-space bump mapping (Mikkelsen / Three.js
    // perturbNormalArb): normalizing the view-space derivatives prevents
    // albedo noise and JPEG edges from blowing up at orbital distances.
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
                hasRingShadow ? RING_DECLARATIONS : ''
              }\n${hasRelief ? RELIEF_DECLARATIONS : ''}\nvoid main() {`
            )
            .replace('#include <map_fragment>', drifts ? DRIFT_MAP_FRAGMENT : '#include <map_fragment>')
            // Eclipse shadows scale the albedo rather than the light itself:
            // the Sun is the one light in the scene and the ambient term is a
            // twentieth of it, so the difference is below the noise floor and
            // this hooks into stock three without rewriting its light loop.
            // The ring shadow bands the planet, cloud shadows fall on the raw
            // ground, then the aerial haze washes the shadowed albedo toward the
            // sky colour rather than the raw one.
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
            // City lights belong to the night side. Left unmasked they burn
            // through the daylit hemisphere, which is the single most common
            // giveaway of a textured Earth.
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
               totalEmissiveRadiance *= smoothstep( 0.12, -0.22, orbitimDaylight() );`
            );
        },
        /* three caches compiled programs by material parameters alone, so a
           patched and an unpatched material with otherwise identical settings
           would share one program. The key keeps the variants apart. */
        customProgramCacheKey: () =>
          `orbitim-surface${drifts ? '-drift' : ''}${hasAerial ? '-aerial' : ''}${
            hasCloudShadow ? '-cloudshadow' : ''
          }${hasRingShadow ? '-ringshadow' : ''}${hasRelief ? '-relief' : ''}`
      },

      clouds: {
        onBeforeCompile: (shader) => {
          patchVertex(shader);
          shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', `${FRAGMENT_DECLARATIONS}\nvoid main() {`)
            // The cloud shell is added on top of the surface, so without a sun
            // term it lights the night side as brightly as noon. Clouds are lit
            // by the Sun like everything else, and go out at the terminator.
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
               float orbitimDay = smoothstep( -0.14, 0.30, orbitimDaylight() );
               diffuseColor.rgb *= orbitimDay * mix( uUmbraFloor, 1.0, orbitimSunlight() );`
            );
        },
        customProgramCacheKey: () => 'orbitim-clouds'
      }
    };
  }, [uniforms, drifts, hasAerial, hasCloudShadow, hasRingShadow, hasRelief]);
}
