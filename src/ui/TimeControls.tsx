import { useEffect, useRef, useState } from 'react';
import { Calendar, Rewind, FastForward } from 'lucide-react';
import { useSimTime } from '../scene/useSimTime';
import { useViewSettings } from '../scene/viewSettings';
import { type AppLanguage, useTranslation } from './i18n';

/**
 * Simulated seconds per real second. The low end is where rotation reads
 * correctly; the high end is where orbital motion does.
 */
const SPEEDS = [
  { key: 'real', en: 'real', tr: 'gerçek', value: 1 },
  { key: '1m', en: '1 min/s', tr: '1 dk/s', value: 60 },
  { key: '5m', en: '5 min/s', tr: '5 dk/s', value: 300 },
  { key: '1h', en: '1 h/s', tr: '1 sa/s', value: 3600 },
  { key: '1d', en: '1 d/s', tr: '1 g/s', value: 86400 },
  { key: '1mo', en: '1 mo/s', tr: '1 ay/s', value: 2592000 }
] as const;

const DATE_PRESETS = [
  { labelEn: 'Apollo 11 (1969)', labelTr: 'Apollo 11 (1969)', iso: '1969-07-20T20:17:00Z' },
  { labelEn: 'J2000 Epoch', labelTr: 'J2000 Epoğu', iso: '2000-01-01T12:00:00Z' },
  { labelEn: 'Apophis (2029)', labelTr: 'Apophis (2029)', iso: '2029-04-13T21:46:00Z' },
  { labelEn: 'Halley (2061)', labelTr: 'Halley (2061)', iso: '2061-07-28T12:00:00Z' }
] as const;

function toUtcInputValue(date: Date): string {
  return date.toISOString().slice(0, 16);
}

/**
 * Simulated clock. Supports forward and reverse speeds, plus a UTC date-time
 * picker popover so a visitor can jump cleanly to any historical or future instant.
 */
export function TimeControls() {
  const playing = useSimTime((s) => s.playing);
  const multiplier = useSimTime((s) => s.multiplier);
  const togglePlaying = useSimTime((s) => s.togglePlaying);
  const setMultiplier = useSimTime((s) => s.setMultiplier);
  const setPlaying = useSimTime((s) => s.setPlaying);
  const setDate = useSimTime((s) => s.setDate);
  const resetToNow = useSimTime((s) => s.resetToNow);
  const mode = useViewSettings((s) => s.mode);
  const setMode = useViewSettings((s) => s.setMode);
  const [stamp, setStamp] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dateInput, setDateInput] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);
  const { language, t } = useTranslation();

  const reversed = multiplier < 0;

  useEffect(() => {
    const render = () => setStamp(useSimTime.getState().date.toISOString().replace('T', ' ').slice(0, 19));
    render();
    const timer = window.setInterval(render, 200);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (event: PointerEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setPickerOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen]);

  const openPicker = () => {
    setDateInput(toUtcInputValue(useSimTime.getState().date));
    setPickerOpen((open) => !open);
  };

  const applyDate = (iso: string) => {
    const parsed = new Date(iso.endsWith('Z') ? iso : `${iso}:00Z`);
    if (Number.isNaN(parsed.getTime())) return;
    setDate(parsed);
    if (mode === 'now') setMode('scientific');
    setPickerOpen(false);
  };

  const toggleDirection = () => {
    setMultiplier(-multiplier);
    if (mode === 'now') setMode('scientific');
  };

  return (
    <div
      ref={pickerRef}
      className="apple-glass-pill pointer-events-auto fixed inset-x-0 bottom-0 z-30 border-t px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-2 md:inset-x-auto md:bottom-4 md:left-1/2 md:w-auto md:max-w-[calc(100vw-3rem)] md:-translate-x-1/2 md:rounded-full md:border md:px-5 md:py-2"
    >
      {pickerOpen && (
        <div
          role="dialog"
          aria-label={t('jumpToDate')}
          className="apple-glass absolute bottom-[calc(100%+0.65rem)] left-1/2 w-[min(22rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-3xl border p-4 text-white shadow-2xl"
        >
          <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-sky-200/80">{t('jumpToDate')}</p>
          <form
            className="mt-2.5 flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              applyDate(dateInput);
            }}
          >
            <input
              type="datetime-local"
              value={dateInput}
              onChange={(event) => setDateInput(event.target.value)}
              aria-label={t('jumpToDate')}
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-[11px] text-white [color-scheme:dark] focus:border-sky-300/50 focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl border border-sky-300/35 bg-sky-300/20 px-3 py-2 text-[10px] font-medium uppercase tracking-[0.14em] text-white hover:bg-sky-300/30"
            >
              {t('applyDate')}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.iso}
                type="button"
                onClick={() => applyDate(preset.iso)}
                className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[10px] text-white/75 transition-colors hover:border-sky-300/40 hover:text-white"
              >
                {language === 'tr' ? preset.labelTr : preset.labelEn}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2.5 md:justify-start md:gap-3.5">
        <button
          type="button"
          onClick={() => {
            togglePlaying();
            if (mode === 'now') setMode('scientific');
          }}
          aria-label={playing ? t('pauseTime') : t('resumeTime')}
          className="-ml-1 flex h-11 min-w-11 items-center justify-center rounded-full px-3 text-[11px] font-medium uppercase tracking-[0.16em] text-white/80 transition-colors hover:text-white md:ml-0 md:h-auto md:min-w-0 md:px-0 md:text-white/75"
        >
          {playing ? t('pause') : t('play')}
        </button>

        <button
          type="button"
          onClick={openPicker}
          aria-expanded={pickerOpen}
          aria-label={t('jumpToDate')}
          title={t('jumpToDate')}
          className="flex flex-1 items-center justify-center gap-1.5 truncate rounded-full px-2 py-1 font-mono text-[12px] tabular-nums tracking-wide text-white/85 transition-colors hover:bg-white/[0.09] hover:text-white md:flex-none md:justify-start"
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 text-sky-300/75" aria-hidden />
          <span className="truncate">{stamp} UTC</span>
        </button>

        <div className="hidden shrink-0 items-center gap-1 overflow-x-auto [@media(max-height:480px)]:flex md:flex">
          <button
            type="button"
            onClick={toggleDirection}
            aria-pressed={reversed}
            aria-label={reversed ? t('forwardTime') : t('reverseTime')}
            title={reversed ? t('forwardTime') : t('reverseTime')}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
              reversed
                ? 'bg-amber-300/20 text-amber-200'
                : 'text-white/50 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {reversed ? <Rewind className="h-3.5 w-3.5" aria-hidden /> : <FastForward className="h-3.5 w-3.5" aria-hidden />}
          </button>
          <Speeds
            multiplier={multiplier}
            setMultiplier={setMultiplier}
            onChangeMode={() => mode === 'now' && setMode('scientific')}
            language={language}
            realLabel={t('real')}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setMultiplier(1);
            setPlaying(true);
            resetToNow();
            setMode('now');
            setPickerOpen(false);
          }}
          className="flex h-11 items-center rounded-full px-3 text-[10px] font-medium uppercase tracking-[0.16em] text-white/60 transition-colors hover:text-white md:h-auto md:px-0 md:text-white/55"
        >
          {t('now')}
        </button>
      </div>

      <div className="mt-1 flex items-center gap-1 overflow-x-auto pb-0.5 [@media(max-height:480px)]:hidden md:hidden [scrollbar-width:none]">
        <button
          type="button"
          onClick={toggleDirection}
          aria-pressed={reversed}
          aria-label={reversed ? t('forwardTime') : t('reverseTime')}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
            reversed ? 'bg-amber-300/20 text-amber-200' : 'text-white/55 hover:text-white'
          }`}
        >
          {reversed ? <Rewind className="h-3.5 w-3.5" aria-hidden /> : <FastForward className="h-3.5 w-3.5" aria-hidden />}
        </button>
        <Speeds
          multiplier={multiplier}
          setMultiplier={setMultiplier}
          onChangeMode={() => mode === 'now' && setMode('scientific')}
          language={language}
          realLabel={t('real')}
        />
      </div>
    </div>
  );
}

interface SpeedsProps {
  multiplier: number;
  setMultiplier: (value: number) => void;
  onChangeMode: () => void;
  language: AppLanguage;
  realLabel: string;
}

function Speeds({ multiplier, setMultiplier, onChangeMode, language, realLabel }: SpeedsProps) {
  const sign = multiplier < 0 ? -1 : 1;
  const absMultiplier = Math.abs(multiplier);
  return (
    <>
      {SPEEDS.map((speed) => {
        const active = absMultiplier === speed.value;
        const baseLabel = speed.key === 'real' ? realLabel : language === 'tr' ? speed.tr : speed.en;
        const displayLabel = sign < 0 ? `-${baseLabel}` : baseLabel;
        return (
          <button
            key={speed.key}
            type="button"
            onClick={() => {
              const next = sign * speed.value;
              setMultiplier(next);
              if (next !== 1) onChangeMode();
            }}
            aria-pressed={active}
            className={`shrink-0 rounded-full px-3 py-2 text-[10px] font-medium uppercase tracking-[0.14em] transition-all md:px-2.5 md:py-1 ${
              active
                ? sign < 0
                  ? 'bg-amber-300/22 text-amber-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                  : 'bg-white/[0.18] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                : 'text-white/50 hover:text-white/90'
            }`}
          >
            {displayLabel}
          </button>
        );
      })}
    </>
  );
}
