import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { assetUrl } from '../assets';

/**
 * Shared singleton KTX2Loader (Basis Universal GPU-compressed texture decoder).
 *
 * Three.js warns and wastes worker threads if multiple KTX2Loader instances are
 * active; creating one loader and calling `initKtx2Loader(gl)` once in
 * `SceneRoot.onCreated` keeps worker pool usage minimal and serves the local
 * Basis WASM transcoder from `public/basis/` with zero CDN dependency.
 */
let loader: KTX2Loader | null = null;
let readyResolve: ((instance: KTX2Loader) => void) | null = null;
const readyPromise = new Promise<KTX2Loader>((resolve) => {
  readyResolve = resolve;
});

export function initKtx2Loader(renderer: THREE.WebGLRenderer): KTX2Loader {
  if (!loader) {
    loader = new KTX2Loader();
    loader.setTranscoderPath(assetUrl('/basis/'));
    loader.setWorkerLimit(4);
    loader.detectSupport(renderer);
    readyResolve?.(loader);
  }
  return loader;
}

export async function loadKtx2Texture(
  url: string,
  colorSpace: THREE.ColorSpace
): Promise<THREE.CompressedTexture> {
  const instance = loader ?? (await readyPromise);
  const texture = await instance.loadAsync(url);
  texture.colorSpace = colorSpace;
  texture.anisotropy = 16;
  texture.needsUpdate = true;
  return texture;
}
