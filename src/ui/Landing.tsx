import { useCallback, useEffect, useRef, useState } from 'react';
import HalftoneNebula from '@/components/ui/halftone-nebula';
import { useLanguage } from './i18n';

interface LandingProps {
  onEnter: () => void;
}

// The planet sits on the upper-right, clear of the display headline.
const SKY = { planetX: 0.74, planetY: 0.2 };

export function Landing({ onEnter }: LandingProps) {
  const language = useLanguage((state) => state.language);
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const timer = useRef<number | null>(null);

  const leave = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    timer.current = window.setTimeout(onEnter, 600);
  }, [onEnter]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter') leave();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [leave]);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const tr = language === 'tr';

  return (
    <div
      className={`pointer-events-auto fixed inset-0 z-30 w-full transition-opacity duration-700 ${
        leaving ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <HalftoneNebula params={SKY} height="100dvh">
        <div className="flex h-full flex-col justify-between p-6 sm:p-10">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.32em] text-[#f6e2e8]/60">
            <span>{tr ? 'orbitim / güneş sistemi gözlemevi' : 'orbitim / solar system observatory'}</span>
            <span className="hidden sm:inline">vsop87 · sgp4 · j2000.0</span>
          </div>

          <div className="max-w-xl">
            <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.34em] text-[#ff1f5a]">
              {tr ? '✦ canlı efemeris · gözlem hazır' : '✦ live ephemeris · telemetry ready'}
            </p>
            <h1 className="text-5xl font-semibold leading-[0.95] tracking-tight text-[#f6e2e8] sm:text-7xl">
              {tr ? (
                <>
                  Her gök cismi,
                  <br />
                  tam yerinde.
                </>
              ) : (
                <>
                  Every world,
                  <br />
                  where it is now.
                </>
              )}
            </h1>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-[#f6e2e8]/60">
              {tr
                ? 'Otuz dünya, uydular ve on bir bin uydu yörünge mekaniğiyle. Gazı aydınlatmak için kaydır — yıldız asmak için tıkla.'
                : 'Thirty worlds, moons and eleven thousand tracked satellites placed by orbital mechanics. Move to light the gas — click to hang a star.'}
            </p>
            <button
              type="button"
              onClick={leave}
              aria-label={tr ? 'Sisteme gir' : 'Enter the system'}
              className="pointer-events-auto mt-8 cursor-pointer border border-[#ff1f5a] bg-[#ff1f5a]/10 px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.28em] text-[#f6e2e8] transition-colors hover:bg-[#ff1f5a] hover:text-[#050309]"
            >
              {tr ? 'Sisteme gir →' : 'Enter the system →'}
            </button>
          </div>
        </div>
      </HalftoneNebula>
    </div>
  );
}
