import { useEffect, useRef, useState } from 'react';
import { Activity, Camera, Compass, EyeOff, Moon, Orbit, Route, Scale, Search, SlidersHorizontal, Sun, Waypoints } from 'lucide-react';
import { useViewSettings } from '../scene/viewSettings';
import { useCaptureFrame } from '../scene/captureFrame';
import { ShareLink } from './ShareLink';
import { useLanguage, useTranslation } from './i18n';

interface ViewControlsProps {
  onOpenAtlas: () => void;
  onOpenDataHealth: () => void;
  onOpenJourneys: () => void;
  onOpenSearch: () => void;
  onOpenCompare: () => void;
}

/**
 * Calm Apple Liquid Glass toolbar: primary navigation & share in one pill,
 * render quality & frame capture in a compact second pill, and secondary scene
 * toggles tucked neatly into an on-demand glass popover.
 */
export function ViewControls({ onOpenAtlas, onOpenDataHealth, onOpenJourneys, onOpenSearch, onOpenCompare }: ViewControlsProps) {
  const orbitsVisible = useViewSettings((s) => s.orbitsVisible);
  const toggleOrbits = useViewSettings((s) => s.toggleOrbits);
  const figuresVisible = useViewSettings((s) => s.figuresVisible);
  const toggleFigures = useViewSettings((s) => s.toggleFigures);
  const scaleMode = useViewSettings((s) => s.scaleMode);
  const toggleScaleMode = useViewSettings((s) => s.toggleScaleMode);
  const toggleHudHidden = useViewSettings((s) => s.toggleHudHidden);
  const theme = useViewSettings((s) => s.theme);
  const toggleTheme = useViewSettings((s) => s.toggleTheme);
  const renderQuality = useViewSettings((s) => s.renderQuality);
  const setRenderQuality = useViewSettings((s) => s.setRenderQuality);
  const captureBusy = useCaptureFrame((s) => s.busy);
  const requestCapture = useCaptureFrame((s) => s.requestCapture);
  const language = useLanguage((s) => s.language);
  const setLanguage = useLanguage((s) => s.setLanguage);
  const { t } = useTranslation();

  const [optionsOpen, setOptionsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!optionsOpen) return;
    const onDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOptionsOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOptionsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [optionsOpen]);

  return (
    <div ref={menuRef} className="pointer-events-none fixed right-5 top-5 z-30 hidden items-center gap-2.5 md:flex">
      {/* Primary navigation pill */}
      <div className="apple-glass-pill pointer-events-auto flex h-10 items-center gap-0.5 rounded-full border p-1">
        <button
          type="button"
          onClick={onOpenAtlas}
          aria-label={t('openAtlas')}
          title={t('openAtlas')}
          className="flex h-8 items-center gap-1.5 rounded-full bg-white/[0.12] px-3.5 text-[11px] font-medium tracking-wide text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-colors hover:bg-white/[0.2]"
        >
          <Compass className="h-3.5 w-3.5" aria-hidden />
          <span>{t('atlas')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenJourneys}
          aria-label={t('openJourneys')}
          title={t('openJourneys')}
          className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium tracking-wide text-white/75 transition-colors hover:bg-white/[0.09] hover:text-white 2xl:px-3"
        >
          <Route className="h-3.5 w-3.5" aria-hidden />
          <span className="hidden 2xl:inline">{t('journeys')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenCompare}
          aria-label={t('compareAndMeasure')}
          title={t('compareAndMeasure')}
          className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium tracking-wide text-white/75 transition-colors hover:bg-white/[0.09] hover:text-white"
        >
          <Scale className="h-3.5 w-3.5" aria-hidden />
          <span className="hidden 2xl:inline">{t('sizeComparator')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label={t('quickSearch')}
          title={`${t('quickSearch')} (⌘K)`}
          className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium tracking-wide text-white/75 transition-colors hover:bg-white/[0.09] hover:text-white"
        >
          <Search className="h-3.5 w-3.5" aria-hidden />
          <kbd className="hidden rounded border border-white/15 bg-white/[0.06] px-1 py-0.5 font-mono text-[9px] text-white/55 2xl:inline">⌘K</kbd>
        </button>

        <span className="mx-0.5 h-3.5 w-px bg-white/12" aria-hidden />

        <ShareLink embedded />
      </div>

      {/* Render quality + frame capture + view options popover trigger */}
      <div className="apple-glass-pill pointer-events-auto flex h-10 items-center gap-1 rounded-full border p-1">
        <div role="group" aria-label={t('renderQuality')} className="flex items-center">
          {([
            ['auto', 'qualityAuto'],
            ['4k', 'quality4k'],
            ['8k', 'quality8k']
          ] as const).map(([quality, labelKey]) => {
            const active = renderQuality === quality;
            return (
              <button
                key={quality}
                type="button"
                onClick={() => setRenderQuality(quality)}
                aria-pressed={active}
                title={t('renderQuality')}
                className={`h-8 rounded-full px-2.5 text-[10px] font-medium uppercase tracking-wider transition-all ${
                  active
                    ? 'bg-white/[0.18] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                    : 'text-white/50 hover:text-white/90'
                }`}
              >
                {t(labelKey)}
              </button>
            );
          })}
        </div>

        <span className="h-3.5 w-px bg-white/12" aria-hidden />

        <button
          type="button"
          disabled={captureBusy}
          onClick={() => requestCapture(renderQuality === '4k' ? '4k' : '8k')}
          title={renderQuality === '4k' ? t('capture4k') : t('capture8k')}
          aria-label={renderQuality === '4k' ? t('capture4k') : t('capture8k')}
          className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[10px] font-medium uppercase tracking-wider text-white/75 transition-colors hover:bg-white/[0.09] hover:text-white disabled:opacity-45"
        >
          <Camera className="h-3.5 w-3.5" aria-hidden />
          <span>{captureBusy ? '…' : renderQuality === '4k' ? '4K' : '8K'}</span>
        </button>

        <button
          type="button"
          onClick={() => setOptionsOpen((open) => !open)}
          aria-expanded={optionsOpen}
          aria-label={t('cockpit')}
          title={t('cockpit')}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
            optionsOpen ? 'bg-white/[0.18] text-white' : 'text-white/65 hover:bg-white/[0.09] hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      {/* Liquid Glass options popover */}
      {optionsOpen && (
        <div
          role="dialog"
          aria-label={t('cockpit')}
          className="apple-glass pointer-events-auto absolute right-0 top-12 w-60 rounded-3xl border p-2.5 text-white"
        >
          <div className="space-y-1">
            <button
              type="button"
              onClick={toggleOrbits}
              aria-pressed={orbitsVisible}
              aria-label={orbitsVisible ? t('hideOrbits') : t('showOrbits')}
              className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-[12px] text-white/80 transition-colors hover:bg-white/[0.08]"
            >
              <span className="flex items-center gap-2.5">
                <Orbit className="h-4 w-4 text-white/60" aria-hidden />
                {t('orbits')}
              </span>
              <span className={`h-2 w-2 rounded-full ${orbitsVisible ? 'bg-sky-300' : 'bg-white/20'}`} />
            </button>

            <button
              type="button"
              onClick={toggleFigures}
              aria-pressed={figuresVisible}
              aria-label={figuresVisible ? t('hideConstellations') : t('showConstellations')}
              className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-[12px] text-white/80 transition-colors hover:bg-white/[0.08]"
            >
              <span className="flex items-center gap-2.5">
                <Waypoints className="h-4 w-4 text-white/60" aria-hidden />
                {t('constellations')}
              </span>
              <span className={`h-2 w-2 rounded-full ${figuresVisible ? 'bg-sky-300' : 'bg-white/20'}`} />
            </button>

            <button
              type="button"
              onClick={toggleScaleMode}
              aria-pressed={scaleMode === 'true-local'}
              aria-label={t('scaleMode')}
              className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-[12px] text-white/80 transition-colors hover:bg-white/[0.08]"
            >
              <span className="flex items-center gap-2.5">
                <Scale className="h-4 w-4 text-white/60" aria-hidden />
                {t('scaleMode')}
              </span>
              <span className={`text-[10.5px] ${scaleMode === 'true-local' ? 'text-sky-300' : 'text-white/45'}`}>
                {scaleMode === 'true-local' ? t('scaleTrueLocal') : t('scaleNavigation')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOptionsOpen(false);
                toggleHudHidden();
              }}
              aria-label={t('hideHud')}
              className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-[12px] text-white/80 transition-colors hover:bg-white/[0.08]"
            >
              <span className="flex items-center gap-2.5">
                <EyeOff className="h-4 w-4 text-white/60" aria-hidden />
                {t('cinemaMode')}
              </span>
              <kbd className="rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-white/50">H</kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('switchLight') : t('switchDark')}
              className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-[12px] text-white/80 transition-colors hover:bg-white/[0.08]"
            >
              <span className="flex items-center gap-2.5">
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-white/60" aria-hidden />
                ) : (
                  <Moon className="h-4 w-4 text-white/60" aria-hidden />
                )}
                {t('appearance')}
              </span>
              <span className="text-[11px] text-white/45">{theme === 'dark' ? t('dark') : t('light')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOptionsOpen(false);
                onOpenDataHealth();
              }}
              aria-label={t('openDataHealth')}
              className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-[12px] text-white/80 transition-colors hover:bg-white/[0.08]"
            >
              <span className="flex items-center gap-2.5">
                <Activity className="h-4 w-4 text-white/60" aria-hidden />
                {t('dataHealth')}
              </span>
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-white/10 px-2 pt-2.5">
            <span className="text-[11px] text-white/45">{t('language')}</span>
            <div role="group" aria-label={t('changeLanguage')} className="flex rounded-full bg-white/[0.06] p-0.5">
              {(['en', 'tr'] as const).map((option) => {
                const active = language === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setLanguage(option)}
                    aria-pressed={active}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider transition-colors ${
                      active ? 'bg-white/[0.18] text-white' : 'text-white/45 hover:text-white/85'
                    }`}
                  >
                    {option === 'en' ? 'EN' : 'TR'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
