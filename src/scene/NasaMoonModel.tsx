import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { assetUrl } from '../lib/assets';
import type { MaterialPatch } from './surfaceShading';

interface NasaMoonModelProps {
  url: string;
  radius: number;
  /** Physical eclipse & surface shading patch so GLB moons shadow like spheres. */
  shading?: MaterialPatch;
}

/**
 * Draws a NASA 3D Resources moon at the scene's physical radius. The source
 * files use their own authoring units, so the model is centred and normalised
 * from its measured bounds rather than being assigned a hand-tuned scale.
 */
export function NasaMoonModel({ url, radius, shading }: NasaMoonModelProps) {
  const { scene } = useGLTF(assetUrl(url), false, true);

  const { model, clonedMaterials } = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);

    const sphere = new THREE.Box3().setFromObject(clone).getBoundingSphere(new THREE.Sphere());
    if (sphere.radius <= 0) throw new Error(`NASA moon model has no measurable bounds: ${url}`);

    const scale = radius / sphere.radius;
    clone.scale.setScalar(scale);
    clone.position.copy(sphere.center).multiplyScalar(-scale);

    const created: THREE.Material[] = [];
    clone.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (!shading) return;

      const patchMaterial = (mat: THREE.Material): THREE.Material => {
        if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;
        const copy = mat.clone();
        copy.roughness = Math.max(copy.roughness, 0.94);
        copy.metalness = 0;
        copy.onBeforeCompile = shading.onBeforeCompile;
        copy.customProgramCacheKey = () => `nasa-glb-${shading.customProgramCacheKey()}`;
        copy.needsUpdate = true;
        created.push(copy);
        return copy;
      };

      object.material = Array.isArray(object.material)
        ? object.material.map(patchMaterial)
        : patchMaterial(object.material);
    });
    return { model: clone, clonedMaterials: created };
  }, [radius, scene, shading, url]);

  useEffect(() => {
    return () => {
      for (const mat of clonedMaterials) mat.dispose();
    };
  }, [clonedMaterials]);

  return <primitive object={model} />;
}
