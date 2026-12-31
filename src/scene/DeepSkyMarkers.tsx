import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { DEEP_SKY_SKY_MARKERS } from '../data/deepSkySkyMarkers';
import { useFlight } from '../flight/useFlight';
import { useViewSettings } from './viewSettings';
import { useDeepSkySelection } from './deepSkySelection';
import { useTranslation } from '../ui/i18n';

const MARKER_RADIUS = 36000;
const DEG = Math.PI / 180;

function markerWorldPosition(raDeg: number, decDeg: number): THREE.Vector3 {
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  const cosDec = Math.cos(dec);
  return new THREE.Vector3(
    cosDec * Math.cos(ra) * MARKER_RADIUS,
    Math.sin(dec) * MARKER_RADIUS,
    -cosDec * Math.sin(ra) * MARKER_RADIUS
  );
}

/**
 * Clickable deep-sky celestial reticles (M31, M42, M45, M87, M51, M104, M1,
 * M13, M33, 3C 273) projected from their exact J2000 (RA, Dec) coordinates on
 * the celestial sphere. Clicking any reticle opens its NASA/IPAC NED dossier.
 */
export function DeepSkyMarkers() {
  const { camera, size } = useThree();
  const select = useDeepSkySelection((s) => s.select);
  const { language, t } = useTranslation();
  const nodes = useRef(new Map<string, HTMLButtonElement | null>());
  const projected = useMemo(() => new THREE.Vector3(), []);

  const worldPositions = useMemo(
    () =>
      DEEP_SKY_SKY_MARKERS.map((marker) => ({
        marker,
        position: markerWorldPosition(marker.raDeg, marker.decDeg)
      })),
    []
  );

  useFrame(() => {
    const flight = useFlight.getState();
    const { figuresVisible, hudHidden, theme } = useViewSettings.getState();
    const show = figuresVisible && !hudHidden && theme === 'dark' && flight.phase === 'overview' && flight.target === null;

    for (const { marker, position } of worldPositions) {
      const node = nodes.current.get(marker.id);
      if (!node) continue;
      if (!show) {
        node.style.opacity = '0';
        node.style.pointerEvents = 'none';
        continue;
      }

      projected.copy(position).project(camera);
      const behind = projected.z > 1 || projected.z < -1;
      const x = (projected.x * 0.5 + 0.5) * size.width;
      const y = (-projected.y * 0.5 + 0.5) * size.height;
      const margin = 48;
      const inBounds = !behind && x > margin && x < size.width - margin && y > margin && y < size.height - margin;

      if (!inBounds) {
        node.style.opacity = '0';
        node.style.pointerEvents = 'none';
        continue;
      }

      node.style.opacity = '1';
      node.style.pointerEvents = 'auto';
      node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    }
  });

  return (
    <Html
      fullscreen
      zIndexRange={[8, 0]}
      calculatePosition={() => [0, 0]}
      style={{ pointerEvents: 'none' }}
    >
      <div className="pointer-events-none absolute inset-0" style={{ transform: 'translate(50%, 50%)' }}>
        {DEEP_SKY_SKY_MARKERS.map((marker) => {
          const copy = marker[language];
          return (
            <button
              key={marker.id}
              ref={(node) => {
                nodes.current.set(marker.id, node);
              }}
              type="button"
              onClick={() => select(marker.id)}
              aria-label={t('inspectDeepSky', { object: `${marker.code} · ${copy.name}` })}
              title={`${marker.code} · ${copy.name} (${copy.distance})`}
              style={{ opacity: 0 }}
              className="group absolute left-0 top-0 flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.14em] text-indigo-200/45 transition-[opacity,color,background-color] duration-200 hover:bg-black/55 hover:text-indigo-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-300/70"
            >
              <span
                className="inline-block h-2 w-2 rotate-45 border transition-transform group-hover:scale-125"
                style={{ borderColor: marker.color }}
                aria-hidden
              />
              <span>{marker.code}</span>
            </button>
          );
        })}
      </div>
    </Html>
  );
}
