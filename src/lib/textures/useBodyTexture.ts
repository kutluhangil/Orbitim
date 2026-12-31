import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { getTextureSet } from './registry';
import { loadKtx2Texture } from './ktx2';
import { graphicsTier } from '../device';
import type { BodyId } from '../ephemeris/bodies';
import type { BodyTextureSet, Lod } from './registry';
import { useViewSettings } from '../../scene/viewSettings';

const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();
const pending = new Map<string, Promise<THREE.Texture>>();
/** URLs requested for release while still in flight; disposed immediately on arrival. */
const releasedWhilePending = new Set<string>();

function load(url: string, colorSpace: THREE.ColorSpace): Promise<THREE.Texture> {
  releasedWhilePending.delete(url);
  const cached = cache.get(url);
  if (cached) return Promise.resolve(cached);
  const inFlight = pending.get(url);
  if (inFlight) return inFlight;

  const isKtx2 = url.endsWith('.ktx2');
  const request = isKtx2
    ? loadKtx2Texture(url, colorSpace)
        .then((texture) => {
          pending.delete(url);
          if (releasedWhilePending.delete(url)) {
            texture.dispose();
            throw new Error(`Texture released before arrival: ${url}`);
          }
          cache.set(url, texture);
          return texture;
        })
        .catch((err) => {
          pending.delete(url);
          releasedWhilePending.delete(url);
          throw err;
        })
    : new Promise<THREE.Texture>((resolve, reject) => {
        loader.load(
          url,
          (texture) => {
            pending.delete(url);
            if (releasedWhilePending.delete(url)) {
              texture.dispose();
              reject(new Error(`Texture released before arrival: ${url}`));
              return;
            }
            texture.colorSpace = colorSpace;
            texture.anisotropy = 16;
            texture.minFilter = THREE.LinearMipmapLinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.generateMipmaps = true;
            cache.set(url, texture);
            resolve(texture);
          },
          undefined,
          () => {
            pending.delete(url);
            releasedWhilePending.delete(url);
            reject(new Error(`Texture failed to load: ${url}`));
          }
        );
      });
  pending.set(url, request);
  return request;
}

function release(url: string | undefined): void {
  if (!url) return;
  if (pending.has(url)) releasedWhilePending.add(url);
  const texture = cache.get(url);
  if (!texture) return;
  texture.dispose();
  cache.delete(url);
}

function releaseNearTextures(set: BodyTextureSet): void {
  // The far level stays cached: it is what the body falls back to, and it is
  // small enough that keeping every one costs little.
  if (set.map.near !== set.map.far) release(set.map.near);
  release(set.emissiveMap);
  if (typeof set.normalMap === 'string') {
    release(set.normalMap);
  } else if (set.normalMap && set.normalMap.near !== set.normalMap.far) {
    release(set.normalMap.near);
  }
  release(set.roughnessMap);
  release(set.heightMap);
  release(set.cloudMap);
}

export interface BodyTextures {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  emissiveMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
  heightMap: THREE.Texture | null;
  cloudMap: THREE.Texture | null;
  ringMap: THREE.Texture | null;
  /** Highest level of detail currently resident. */
  resolvedLod: Lod | null;
}

const EMPTY: BodyTextures = {
  map: null,
  normalMap: null,
  emissiveMap: null,
  roughnessMap: null,
  heightMap: null,
  cloudMap: null,
  ringMap: null,
  resolvedLod: null
};

/**
 * Loads a body's textures at the requested level of detail. The far level is
 * resolved first so a body is never blank, then the near level replaces it once
 * it arrives. Loads for an unmounted body resolve into nothing.
 */
export function useBodyTexture(id: BodyId, requestedLod: Lod): BodyTextures {
  const [textures, setTextures] = useState<BodyTextures>(EMPTY);
  const renderQuality = useViewSettings((s) => s.renderQuality);
  const venusRadar = useViewSettings((s) => s.venusRadar);
  const highQuality = graphicsTier === 'high' || renderQuality !== 'auto';
  // A phone cannot hold the 8K set automatically, and night-lights/cloud shells
  // stay on 8K; explicit 4K/8K user selection unlocks full near-resolution maps.
  const lod: Lod = highQuality ? requestedLod : 'far';

  useEffect(() => {
    const set = getTextureSet(id);
    if (!set) {
      setTextures(EMPTY);
      return;
    }
    let cancelled = false;
    let nearResolved = false;
    const useRadarSurface = id === 'venus' && venusRadar && !!set.surfaceMap;

    const normalUrlFor = (level: Lod): string | null => {
      if (!set.normalMap) return null;
      if (typeof set.normalMap === 'string') return level === 'near' ? set.normalMap : null;
      return set.normalMap[level];
    };

    const apply = (level: Lod) => {
      const albedoUrl = useRadarSurface ? set.surfaceMap! : set.map[level];
      const normalUrl = normalUrlFor(level);
      return Promise.all([
        load(albedoUrl, THREE.SRGBColorSpace),
        // Normal maps store tangent-space XYZ vectors, so they must stay linear.
        normalUrl ? load(normalUrl, THREE.NoColorSpace) : Promise.resolve(null),
        set.emissiveMap && level === 'near' && highQuality
          ? load(set.emissiveMap, THREE.SRGBColorSpace)
          : Promise.resolve(null),
        // The cloud plate is a density field used by alpha, displacement and
        // shadow samplers, not an albedo image. sRGB decoding would square away
        // the thin systems and make most of the shell appear transparent.
        set.cloudMap && level === 'near' ? load(set.cloudMap, THREE.NoColorSpace) : Promise.resolve(null),
        set.ringMap ? load(set.ringMap, THREE.SRGBColorSpace) : Promise.resolve(null),
        // A roughness mask is data, not colour, so it loads in linear space. Held
        // to the near level like the cloud shell — the glint is only legible from
        // close, and phones stay on the far maps.
        set.roughnessMap && level === 'near'
          ? load(set.roughnessMap, THREE.NoColorSpace)
          : Promise.resolve(null),
        // Elevation is a measured scalar field, never a colour channel. It is
        // close-view data only: at system scale physical relief is sub-pixel.
        set.heightMap && level === 'near' ? load(set.heightMap, THREE.NoColorSpace) : Promise.resolve(null)
      ]).then(([map, normalMap, emissiveMap, cloudMap, ringMap, roughnessMap, heightMap]) => {
        if (cancelled) return;
        if (level === 'near') nearResolved = true;
        setTextures((prev) => {
          // A local cache or a fast connection can resolve the 8K request
          // before the 2K preview. Never let the late preview downgrade a body
          // that has already reached its near level in this visit.
          if (level === 'far' && nearResolved && !useRadarSurface) return prev;
          return {
            map,
            normalMap,
            emissiveMap,
            roughnessMap,
            heightMap,
            cloudMap,
            ringMap,
            resolvedLod: level
          };
        });
      });
    };

    const report = (error: unknown) => {
      if (!cancelled) console.error(error);
    };

    // Start the near request immediately. Waiting for the preview first left a
    // full-screen Moon or Mercury showing its 2K map while an 8K request sat
    // behind it in the network queue.
    void apply('far').catch(report);
    if (lod === 'near') void apply('near').catch(report);

    return () => {
      cancelled = true;
      // Release this body's near-level maps as the camera leaves it. Without
      // this every visited body keeps its 8K set resident and the driver
      // eventually refuses to bind new textures, leaving bodies untextured.
      if (lod === 'near') releaseNearTextures(set);
      if (useRadarSurface && set.surfaceMap) release(set.surfaceMap);
    };
  }, [highQuality, id, lod, venusRadar]);

  return textures;
}
