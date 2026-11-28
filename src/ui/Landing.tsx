import { useCallback, useEffect, useRef, useState } from 'react';
import HalftoneNebula from '@/components/ui/halftone-nebula';
import { useLanguage } from './i18n';

interface LandingProps {
  onEnter: () => void;
}

// The planet sits on the upper-right, clear of the display headline.
const SKY = { planetX: 0.74, planetY: 0.2 };
const TRANSITION_MS = 680;

export function Landing({ onEnter }: LandingProps) {
  const language = useLanguage((state) => state.language);
  const setLanguage = useLanguage((state) => state.setLanguage);
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const timer = useRef<number | null>(null);

  const leave = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    timer.current = window.setTimeout(onEnter, TRANSITION_MS);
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
      className={`pointer-events-auto fixed inset-0 z-30 w-full overflow-hidden transition-opacity duration-[680ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        leaving ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        className={`h-full w-full transition-[transform,filter] duration-[680ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          leaving ? 'scale-[1.06] blur-[6px]' : 'scale-100 blur-0'
        }`}
      >
        <HalftoneNebula params={SKY} height="100dvh">
          <div className="flex h-full flex-col justify-between p-6 sm:p-10">
            <div className="flex items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.32em] text-[#f6e2e8]/60">
              <span>{tr ? 'orbitim / güneş sistemi gözlemevi' : 'orbitim / solar system observatory'}</span>
              <div className="flex items-center gap-4">
                <span className="hidden sm:inline">vsop87 · sgp4 · j2000.0</span>
                <div
                  role="group"
                  aria-label={tr ? 'Dili değiştir' : 'Change language'}
                  className="pointer-events-auto flex rounded-full border border-[#f6e2e8]/18 bg-black/35 p-0.5 backdrop-blur-md"
                >
                  {(['en', 'tr'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setLanguage(option)}
                      aria-pressed={language === option}
                      className={`rounded-full px-2.5 py-1 text-[9.5px] tracking-[0.18em] transition-colors ${
                        language === option
                          ? 'bg-[#ff1f5a]/85 text-white'
                          : 'text-[#f6e2e8]/60 hover:text-white'
                      }`}
                    >
                      {option.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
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
                  ? 'Otuz dünya, doğal uydular ve on bir bin yapay uydu yörünge mekaniğiyle. Gazı aydınlatmak için kaydır — yıldız asmak için tıkla.'
                  : 'Thirty worlds, moons and eleven thousand tracked satellites placed by orbital mechanics. Move to light the gas — click to hang a star.'}
              </p>
              <button
                type="button"
                onClick={leave}
                aria-label={tr ? 'Sisteme gir' : 'Enter the system'}
                className="pointer-events-auto mt-8 cursor-pointer rounded-full border border-[#ff1f5a]/80 bg-[#ff1f5a]/14 px-6 py-3 font-mono text-[11px] uppercase tracking-[0.28em] text-[#f6e2e8] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_0_32px_-8px_rgba(255,31,90,0.5)] backdrop-blur-md transition-all duration-200 hover:bg-[#ff1f5a] hover:text-[#050309] hover:shadow-[0_0_38px_-4px_rgba(255,31,90,0.75)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff1f5a]"
              >
                {tr ? 'Sisteme gir →' : 'Enter the system →'}
              </button>
            </div>
          </div>
        </HalftoneNebula>
      </div>

      {leaving && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden" aria-hidden>
          <div
            className="warp-flash h-[62vmax] w-[62vmax] rounded-full border border-sky-200/35"
            style={{
              background:
                'radial-gradient(circle, rgba(255,31,90,0.26) 0%, rgba(125,211,252,0.16) 36%, rgba(125,211,252,0.04) 62%, transparent 74%)'
            }}
          />
        </div>
      )}
    </div>
  );
}
