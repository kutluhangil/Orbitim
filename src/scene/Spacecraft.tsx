import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { isSpacecraftActive, SPACECRAFT, spacecraftOrbit, spacecraftPosition, type Spacecraft as Craft } from '../data/spacecraft';
import { getBodyRecord } from '../lib/ephemeris/bodies';
import { getHeliocentric } from '../lib/ephemeris/positions';
import { heliocentricToScene, moonOrbitToScene } from '../lib/scale';
import { sceneRadiusOf } from './bodyPositions';
import { useFlight } from '../flight/useFlight';
import { useSimTime } from './useSimTime';
import { useViewSettings } from './viewSettings';
import { useSpacecraftState } from './spacecraftState';
import { DeepSpaceCraftModel } from './SpacecraftModels';
import { useSpacecraftSelection, writeSpacecraftPosition } from './spacecraftSelection';
import { useTranslation } from '../ui/i18n';

/** Fixed screen offsets keep the overview labels from sitting on one another. */
const LABEL_OFFSETS: Record<string, readonly [number, number]> = {
  voyager1: [-34, -18],
  voyager2: [32, 18],
  newhorizons: [-38, 16],
  parker: [36, -20],
  jwst: [0, -42],
  bepicolombo: [-38, -22],
  europaclipper: [42, -16],
  juice: [-42, 18],
  psyche: [36, 22],
  mmx: [0, 32]
};

/**
 * Live deep-space craft — the Voyagers, New Horizons, Parker and JWST — placed
 * from real trajectory data (see data/spacecraft.ts). Every craft carries a
 * model: their vehicle geometry is deliberately display-scaled because
 * kilometre-scale craft cannot be physically visible alongside AU-scale
 * orbits. Each label carries its live distance from the Sun, updated directly
 * on the DOM node so the readout never forces a React re-render. Inspection
 * models remain the only spacecraft geometry in close views, without a
 * decorative marker competing with the vehicle itself.
 */

export function Spacecraft() {
  const refresh = useSpacecraftState((state) => state.refresh);

  useEffect(() => {
    void refresh(useSimTime.getState().date).catch((cause) => {
      console.error('JPL Horizons live-state refresh failed.', cause);
    });
  }, [refresh]);

  return (
    <group>
      {SPACECRAFT.map((craft) => (
        <CraftMarker key={craft.id} craft={craft} />
      ))}
    </group>
  );
}

function CraftMarker({ craft }: { craft: Craft }) {
  const group = useRef<THREE.Group>(null);
  const distance = useRef<HTMLSpanElement>(null);
  const orbitsVisible = useViewSettings((s) => s.orbitsVisible);
  const light = useViewSettings((s) => s.theme === 'light');
  const hudHidden = useViewSettings((s) => s.hudHidden);
  const phase = useFlight((s) => s.phase);
  const returnToOverview = useFlight((s) => s.returnToOverview);
  const live = useSpacecraftState((state) => state.states[craft.id]);
  const selectedId = useSpacecraftSelection((state) => state.selectedId);
  const select = useSpacecraftSelection((state) => state.select);
  const { t } = useTranslation();
  const [labelOffsetX, labelOffsetY] = LABEL_OFFSETS[craft.id] ?? [0, -18];
  const [hovered, setHovered] = useState(false);
  const [launched, setLaunched] = useState(() => isSpacecraftActive(craft, useSimTime.getState().date));
  const launchedRef = useRef(launched);
  const moonClearance = useMemo(() => {
    const earth = getBodyRecord('earth');
    const moon = getBodyRecord('moon');
    const moonOrbit = moonOrbitToScene(moon.orbitRadiusKm!, sceneRadiusOf('earth'), earth.radiusKm);
    return moonOrbit + sceneRadiusOf('moon') + 1.4;
  }, []);

  const interactive = selectedId !== craft.id;

  useEffect(() => {
    if (!interactive) setHovered(false);
  }, [interactive]);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  const inspect = () => {
    select(craft.id);
    returnToOverview();
  };

  const onCraftClick = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 4) return;
    event.stopPropagation();
    inspect();
  };

  const onCraftOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    setHovered(true);
  };

  const onCraftOut = () => {
    setHovered(false);
  };

  const orbitPoints = useMemo(() => {
    const sample = spacecraftOrbit(craft);
    if (!sample) return null;
    return sample.map((v) => {
      const [x, y, z] = heliocentricToScene(v);
      return new THREE.Vector3(x, y, z);
    });
  }, [craft]);

  const labelContent = (
    <>
      <span
        className="whitespace-nowrap text-[8px] uppercase tracking-[0.13em]"
        style={{ color: light ? '#475569' : craft.color }}
      >
        {craft.name}
      </span>
      <span ref={distance} className="text-[7px] tabular-nums text-white/45" />
    </>
  );

  useFrame(() => {
    const date = useSimTime.getState().date;
    const active = isSpacecraftActive(craft, date);
    if (active !== launchedRef.current) {
      launchedRef.current = active;
      setLaunched(active);
    }
    if (!group.current) return;
    group.current.visible = active;
    if (!active) return;

    const position = spacecraftPosition(craft, date, live);
    let [x, y, z] = heliocentricToScene(position);

    // Earth and the Moon are rendered at exaggerated scene radii, which would
    // otherwise swallow the real Sun-Earth L2 offset (~0.35 compressed units)
    // or place JWST inside the Moon's orbit. Clear Lagrange craft outward along
    // the exact anti-sunward Sun-Earth L2 bearing beyond the Moon's orbit.
    if (craft.model.kind === 'lagrange') {
      const [ex, ey, ez] = heliocentricToScene(getHeliocentric('earth', date));
      const dx = x - ex;
      const dy = y - ey;
      const dz = z - ez;
      const sep = Math.hypot(dx, dy, dz);
      const minSep = moonClearance;
      if (sep < minSep) {
        const dirLen = sep > 1e-5 ? sep : Math.hypot(ex, ey, ez) || 1;
        const ux = (sep > 1e-5 ? dx : ex) / dirLen;
        const uy = (sep > 1e-5 ? dy : ey) / dirLen;
        const uz = (sep > 1e-5 ? dz : ez) / dirLen;
        x = ex + ux * minSep;
        y = ey + uy * minSep;
        z = ez + uz * minSep;
      }
    } else if (craft.model.kind === 'orbiter') {
      const host = craft.model.host;
      const [hx, hy, hz] = heliocentricToScene(getHeliocentric(host, date));
      const dx = x - hx;
      const dy = y - hy;
      const dz = z - hz;
      const sep = Math.hypot(dx, dy, dz);
      const minSep = sceneRadiusOf(host) + 1.15;
      if (sep < minSep) {
        const dirLen = sep > 1e-5 ? sep : Math.hypot(hx, hy, hz) || 1;
        const ux = (sep > 1e-5 ? dx : hx) / dirLen;
        const uy = (sep > 1e-5 ? dy : hy) / dirLen;
        const uz = (sep > 1e-5 ? dz : hz) / dirLen;
        x = hx + ux * minSep;
        y = hy + uy * minSep;
        z = hz + uz * minSep;
      }
    }

    group.current.position.set(x, y, z);
    writeSpacecraftPosition(craft.id, group.current.position);
    if (distance.current) {
      const au = Math.hypot(position.x, position.y, position.z);
      distance.current.textContent = `${au.toFixed(au < 10 ? 2 : 1)} AU`;
    }
  });

  return (
    <group>
      {launched && orbitPoints && orbitsVisible && (
        <Line points={orbitPoints} color={craft.color} transparent opacity={0.2} lineWidth={0.8} depthWrite={false} />
      )}

      <group
        ref={group}
        visible={launched}
        onClick={launched && interactive ? onCraftClick : undefined}
        onPointerOver={launched && interactive ? onCraftOver : undefined}
        onPointerOut={launched && interactive ? onCraftOut : undefined}
      >
        {launched && interactive && (
          <mesh>
            <sphereGeometry args={[0.52, 16, 12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}

        <Suspense fallback={<DeepSpaceCraftModel id={craft.id} displayRadius={craft.id === 'jwst' ? 0.36 : 0.42} detailed={false} color={craft.color} />}>
          <DeepSpaceCraftModel
            id={craft.id}
            displayRadius={craft.id === 'jwst' ? 0.36 : 0.42}
            detailed={selectedId === craft.id}
            color={craft.color}
          />
        </Suspense>

        {launched && !hudHidden && hovered && interactive && (
          <Html position={[0, 0.56, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div
              className={`pointer-events-none flex -translate-y-2.5 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] ${
                light ? 'apple-glass-light text-slate-800' : 'apple-glass-pill text-white/95'
              }`}
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: craft.color }}
                aria-hidden
              />
              <span>{craft.name}</span>
            </div>
          </Html>
        )}

        {launched && !hudHidden && phase === 'overview' && selectedId !== craft.id && (
          <Html position={[0, 1.1, 0]} center zIndexRange={[10, 0]}>
            <button
              type="button"
              onClick={inspect}
              aria-label={t('inspectSpacecraft', { craft: craft.name })}
              style={{ transform: `translate(${labelOffsetX}px, ${labelOffsetY}px)` }}
              className="flex cursor-pointer flex-col items-center rounded-md px-1.5 py-1 leading-tight transition-colors hover:bg-black/35 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-200/70"
            >
              {labelContent}
            </button>
          </Html>
        )}

      </group>
    </group>
  );
}
