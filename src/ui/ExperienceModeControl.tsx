import { useViewSettings, type ExperienceMode } from '../scene/viewSettings';
import { useSimTime } from '../scene/useSimTime';
import { useTranslation } from './i18n';

/**
 * Centered Apple Liquid Glass segmented switcher for observation depth.
 */
export function ExperienceModeControl() {
  const mode = useViewSettings((state) => state.mode);
  const setMode = useViewSettings((state) => state.setMode);
  const { t } = useTranslation();
  const modes: readonly { id: ExperienceMode; label: string; description: string }[] = [
    { id: 'explore', label: t('explore'), description: t('exploreDescription') },
    { id: 'scientific', label: t('scientific'), description: t('scientificDescription') },
    { id: 'now', label: t('now'), description: t('nowDescription') }
  ];

  const select = (next: ExperienceMode) => {
    setMode(next);
    if (next === 'now') {
      const time = useSimTime.getState();
      time.setMultiplier(1);
      time.setPlaying(true);
      time.resetToNow();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={t('experienceMode')}
      className="apple-glass-pill pointer-events-auto fixed left-1/2 top-[4.4rem] z-30 hidden -translate-x-1/2 rounded-full border p-1 md:flex xl:top-5"
    >
      {modes.map((item) => {
        const selected = mode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={selected}
            title={item.description}
            onClick={() => select(item.id)}
            className={`min-h-8 rounded-full px-4 text-[11px] font-medium tracking-wide transition-all ${
              selected
                ? 'bg-white/[0.18] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                : 'text-white/55 hover:text-white/90'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
