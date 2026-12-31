import { Activity, Camera, Compass, EyeOff, Languages, Moon, Orbit, PanelTopClose, Route, Scale, Search, SlidersHorizontal, Sun, Waypoints } from 'lucide-react';
import { type KeyboardEvent, useState } from 'react';
import { type ExperienceMode, type RenderQuality, useViewSettings } from '../scene/viewSettings';
import { useCaptureFrame } from '../scene/captureFrame';
import { useSimTime } from '../scene/useSimTime';
import { ShareLink } from './ShareLink';
import { useLanguage, useTranslation } from './i18n';

/**
 * Mobile has one point of entry for scene controls so browser-safe-area chrome
 * cannot collide with the experience selector, share action or language switch.
 */
interface MobileCockpitControlProps {
  onOpenAtlas: () => void;
  onOpenDataHealth: () => void;
  onOpenJourneys: () => void;
  onOpenSearch: () => void;
  onOpenCompare: () => void;
}

export function MobileCockpitControl({ onOpenAtlas, onOpenDataHealth, onOpenJourneys, onOpenSearch, onOpenCompare }: MobileCockpitControlProps) {
  const [open, setOpen] = useState(false);
  const mode = useViewSettings((state) => state.mode);
  const setMode = useViewSettings((state) => state.setMode);
  const orbitsVisible = useViewSettings((state) => state.orbitsVisible);
  const toggleOrbits = useViewSettings((state) => state.toggleOrbits);
  const figuresVisible = useViewSettings((state) => state.figuresVisible);
  const toggleFigures = useViewSettings((state) => state.toggleFigures);
  const scaleMode = useViewSettings((state) => state.scaleMode);
  const toggleScaleMode = useViewSettings((state) => state.toggleScaleMode);
  const toggleHudHidden = useViewSettings((state) => state.toggleHudHidden);
  const theme = useViewSettings((state) => state.theme);
  const toggleTheme = useViewSettings((state) => state.toggleTheme);
  const renderQuality = useViewSettings((state) => state.renderQuality);
  const setRenderQuality = useViewSettings((state) => state.setRenderQuality);
  const captureBusy = useCaptureFrame((state) => state.busy);
  const requestCapture = useCaptureFrame((state) => state.requestCapture);
  const language = useLanguage((state) => state.language);
  const setLanguage = useLanguage((state) => state.setLanguage);
  const { t } = useTranslation();

  const selectMode = (next: ExperienceMode) => {
    setMode(next);
    if (next === 'now') {
      const time = useSimTime.getState();
      time.setMultiplier(1);
      time.setPlaying(true);
      time.resetToNow();
    }
  };

  const closeOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') setOpen(false);
  };

  const actionClass =
    'flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/[0.035] text-white/55 transition-colors hover:border-sky-300/35 hover:text-sky-100';

  return (
    <div className="pointer-events-none fixed right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-40 md:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? t('closeCockpit') : t('openCockpit')}
        aria-expanded={open}
        aria-controls="mobile-cockpit"
        className="apple-glass-pill pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border text-white/90 transition-colors hover:text-white"
      >
        {open ? <PanelTopClose className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
      </button>

      {open && (
        <div
          id="mobile-cockpit"
          role="group"
          aria-label={t('cockpit')}
          onKeyDown={closeOnEscape}
          className="apple-glass pointer-events-auto absolute right-0 top-14 w-[min(22rem,calc(100vw-1.5rem))] rounded-[24px] border p-3"
        >
          <div role="radiogroup" aria-label={t('experienceMode')} className="grid grid-cols-3 gap-1.5">
            {(['explore', 'scientific', 'now'] as const).map((id) => {
              const selected = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => selectMode(id)}
                  className={`min-h-11 rounded-xl px-1 text-[9px] uppercase tracking-[0.12em] transition-colors ${
                    selected
                      ? 'bg-sky-300/18 text-sky-100'
                      : 'border border-white/10 bg-white/[0.035] text-white/52 hover:text-white/85'
                  }`}
                >
                  {t(id)}
                </button>
              );
            })}
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={toggleOrbits}
              aria-pressed={orbitsVisible}
              aria-label={orbitsVisible ? t('hideOrbits') : t('showOrbits')}
              className={`${actionClass} ${orbitsVisible ? 'border-sky-300/35 text-sky-100' : ''}`}
            >
              <Orbit className="h-4 w-4" />
              <span className="text-[8px] uppercase tracking-[0.12em]">{t('orbits')}</span>
            </button>
            <button
              type="button"
              onClick={toggleFigures}
              aria-pressed={figuresVisible}
              aria-label={figuresVisible ? t('hideConstellations') : t('showConstellations')}
              className={`${actionClass} ${figuresVisible ? 'border-sky-300/35 text-sky-100' : ''}`}
            >
              <Waypoints className="h-4 w-4" />
              <span className="text-[8px] uppercase tracking-[0.12em]">{t('constellations')}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('switchLight') : t('switchDark')}
              className={actionClass}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span className="text-[8px] uppercase tracking-[0.12em]">{t('appearance')}</span>
            </button>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={toggleScaleMode}
              aria-pressed={scaleMode === 'true-local'}
              aria-label={t('scaleMode')}
              className={`${actionClass} ${scaleMode === 'true-local' ? 'border-sky-300/35 text-sky-100' : ''}`}
            >
              <Scale className="h-4 w-4" />
              <span className="text-[8px] uppercase tracking-[0.12em]">
                {scaleMode === 'true-local' ? t('scaleTrueLocal') : t('scaleNavigation')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                toggleHudHidden();
              }}
              aria-label={t('hideHud')}
              className={actionClass}
            >
              <EyeOff className="h-4 w-4" />
              <span className="text-[8px] uppercase tracking-[0.12em]">{t('cinemaMode')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenCompare();
            }}
            aria-label={t('compareAndMeasure')}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] text-[9px] uppercase tracking-[0.16em] text-white/75 transition-colors hover:border-sky-300/40 hover:text-sky-100"
          >
            <Scale className="h-4 w-4" aria-hidden />
            {t('compareAndMeasure')}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenSearch();
            }}
            aria-label={t('quickSearch')}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] text-[9px] uppercase tracking-[0.16em] text-white/75 transition-colors hover:border-sky-300/40 hover:text-sky-100"
          >
            <Search className="h-4 w-4" aria-hidden />
            {t('quickSearch')}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenAtlas();
            }}
            aria-label={t('openAtlas')}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-sky-300/25 bg-sky-300/[0.08] text-[9px] uppercase tracking-[0.16em] text-sky-100 transition-colors hover:border-sky-300/50 hover:bg-sky-300/[0.14]"
          >
            <Compass className="h-4 w-4" aria-hidden />
            {t('atlas')}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenJourneys();
            }}
            aria-label={t('openJourneys')}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] text-[9px] uppercase tracking-[0.16em] text-white/62 transition-colors hover:border-sky-300/40 hover:text-sky-100"
          >
            <Route className="h-4 w-4" aria-hidden />
            {t('journeys')}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenDataHealth();
            }}
            aria-label={t('openDataHealth')}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] text-[9px] uppercase tracking-[0.16em] text-white/62 transition-colors hover:border-sky-300/40 hover:text-sky-100"
          >
            <Activity className="h-4 w-4" aria-hidden />
            {t('dataHealth')}
          </button>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
            <div
              role="group"
              aria-label={t('changeLanguage')}
              className="flex h-10 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.035] p-1"
            >
              <Languages className="ml-1 h-3.5 w-3.5 text-white/40" />
              {(['en', 'tr'] as const).map((option) => {
                const active = language === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setLanguage(option)}
                    aria-pressed={active}
                    className={`h-8 rounded-lg px-2.5 text-[9px] uppercase tracking-[0.14em] transition-colors ${
                      active ? 'bg-sky-300/16 text-sky-100' : 'text-white/42 hover:text-white/80'
                    }`}
                  >
                    {option === 'en' ? 'EN' : 'TR'}
                  </button>
                );
              })}
            </div>
            <ShareLink />
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
            <div role="group" aria-label={t('renderQuality')} className="grid flex-1 grid-cols-3 gap-1">
              {([
                ['auto', 'qualityAuto'],
                ['4k', 'quality4k'],
                ['8k', 'quality8k']
              ] as const satisfies ReadonlyArray<readonly [RenderQuality, 'qualityAuto' | 'quality4k' | 'quality8k']>).map(([quality, labelKey]) => {
                const active = renderQuality === quality;
                return (
                  <button
                    key={quality}
                    type="button"
                    onClick={() => setRenderQuality(quality)}
                    aria-pressed={active}
                    className={`min-h-9 rounded-lg text-[9px] uppercase tracking-[0.12em] transition-colors ${
                      active
                        ? 'bg-sky-300/18 text-sky-100'
                        : 'border border-white/10 bg-white/[0.035] text-white/50 hover:text-white/85'
                    }`}
                  >
                    {t(labelKey)}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={captureBusy}
              onClick={() => requestCapture(renderQuality === '4k' ? '4k' : '8k')}
              className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.035] px-2.5 text-[9px] uppercase tracking-[0.12em] text-white/75 transition-colors hover:border-sky-300/40 hover:text-sky-100 disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden />
              <span>{captureBusy ? t('capturingFrame') : renderQuality === '4k' ? t('capture4k') : t('capture8k')}</span>
            </button>
          </div>

          <p className="mt-2 px-1 text-[10px] leading-4 text-white/38">{t('cockpitHint')}</p>
        </div>
      )}
    </div>
  );
}
