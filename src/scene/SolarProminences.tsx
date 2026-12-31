import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useSolarActivity } from './solarActivity';
import { useViewSettings } from './viewSettings';

const SOURCE_LOCATION = /^([NS])(\d+(?:\.\d+)?)([EW])(\d+(?:\.\d+)?)$/i;

function sourceNormal(sourceLocation: string | null): THREE.Vector3 {
  const match = sourceLocation ? SOURCE_LOCATION.exec(sourceLocation.replaceAll(' ', '')) : null;
  if (!match) return new THREE.Vector3(0.16, 0.32, 0.93).normalize();

  const latitude = Number(match[2]) * (Math.PI / 180) * (match[1].toUpperCase() === 'S' ? -1 : 1);
  const longitude = Number(match[4]) * (Math.PI / 180) * (match[3].toUpperCase() === 'W' ? -1 : 1);
  const cosLatitude = Math.cos(latitude);
  return new THREE.Vector3(
    cosLatitude * Math.sin(longitude),
    Math.sin(latitude),
    cosLatitude * Math.cos(longitude)
  );
}

interface Prominence {
  geometry: THREE.TubeGeometry;
  phase: number;
}

/**
 * Magnetic loops rising from NASA DONKI's latest reported flare region.
 * In visible white light they appear as faint, delicate H-alpha pearly-rose
 * chromospheric filaments only near the solar limb; in SDO EUV 171 Å mode
 * they glow in classic golden false-color.
 */
export function SolarProminences({ radius }: { radius: number }) {
  const activity = useSolarActivity((state) => state.level);
  const sourceLocation = useSolarActivity((state) => state.sourceLocation);
  const sunSpectrum = useViewSettings((state) => state.sunSpectrum);
  const materials = useRef<THREE.MeshBasicMaterial[]>([]);

  const prominences = useMemo<Prominence[]>(() => {
    const normal = sourceNormal(sourceLocation);
    const tangent = new THREE.Vector3(0, 1, 0).cross(normal);
    if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0).cross(normal);
    tangent.normalize();
    const bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize();

    return [0, 1, 2].map((index) => {
      const angle = (index - 1) * 0.52;
      const direction = tangent.clone().multiplyScalar(Math.cos(angle)).addScaledVector(bitangent, Math.sin(angle)).normalize();
      const span = radius * (0.075 + index * 0.018);
      const height = radius * (0.075 + index * 0.022);
      const surface = normal.clone().multiplyScalar(radius * 1.003);
      const curve = new THREE.CatmullRomCurve3([
        surface.clone().addScaledVector(direction, -span),
        surface.clone().addScaledVector(normal, height),
        surface.clone().addScaledVector(direction, span)
      ]);
      return {
        geometry: new THREE.TubeGeometry(curve, 28, radius * (0.002 + index * 0.00045), 6, false),
        phase: index * 1.73
      };
    });
  }, [radius, sourceLocation]);

  useEffect(() => {
    return () => {
      for (const p of prominences) p.geometry.dispose();
    };
  }, [prominences]);

  useFrame(({ clock, camera }) => {
    const intensity = THREE.MathUtils.smoothstep(activity, 0.035, 0.85);
    const isEuv = sunSpectrum === 'euv171';
    // In true visible light, delicate chromospheric loops are overwhelmed by the
    // photosphere from afar and only read cleanly on close solar inspection.
    const distRatio = camera.position.length() / Math.max(radius, 1);
    const closeFade = isEuv ? 1 : 1 - THREE.MathUtils.smoothstep(distRatio, 5.5, 14.0);

    for (let index = 0; index < materials.current.length; index++) {
      const material = materials.current[index];
      if (!material) continue;
      const flicker = 0.86 + Math.sin(clock.elapsedTime * (2.1 + index * 0.37) + prominences[index].phase) * 0.14;
      const baseOpacity = isEuv ? 0.26 + intensity * 0.72 : 0.14 + intensity * 0.42;
      material.opacity = baseOpacity * flicker * closeFade;
    }
  });

  const isEuv = sunSpectrum === 'euv171';

  return (
    <group>
      {prominences.map((prominence, index) => (
        <mesh key={`${sourceLocation ?? 'quiet'}-${index}`} geometry={prominence.geometry} renderOrder={4}>
          <meshBasicMaterial
            ref={(material) => {
              if (material) materials.current[index] = material;
            }}
            color={
              isEuv
                ? (index === 1 ? '#fff2b4' : '#ff8c28')
                : (index === 1 ? '#ffffff' : '#ffdfe8')
            }
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
