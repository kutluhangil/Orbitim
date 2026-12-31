import { ArrowUpRight, ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { useState } from 'react';
import {
  buildGibsSnapshotUrl,
  buildWorldviewUrl,
  clampGibsDate,
  defaultGibsDate,
  GIBS_LAYERS,
  GIBS_MIN_DATE,
  getGibsLayer,
  maxGibsDate,
  shiftGibsDate,
  type GibsLayerId
} from '../services/gibs';
import { DataProvenanceBadge } from './DataProvenanceBadge';
import { useTranslation } from './i18n';

/**
 * Date-selectable daily NASA EOSDIS GIBS global Earth imagery card (VIIRS True
 * Color, Active Fires, MODIS Aerosols, Cloud Top Temperature, GHRSST Sea
 * Surface Temperature, VIIRS Earth at Night). Displayed alongside DSCOVR EPIC
 * and EONET inside Earth's `Now` dossier as external satellite evidence.
 */
export function GibsEarthCard() {
  const { language, t } = useTranslation();
  const [layerId, setLayerId] = useState<GibsLayerId>('trueColor');
  const [date, setDate] = useState<string>(() => defaultGibsDate());
  const [imgState, setImgState] = useState<'loading' | 'ready' | 'error'>('loading');

  const spec = getGibsLayer(layerId);
  const maxDate = maxGibsDate();
  const imageUrl = buildGibsSnapshotUrl(layerId, date, 1024, 512);
  const worldviewUrl = buildWorldviewUrl(layerId, date);

  const selectLayer = (next: GibsLayerId) => {
    if (next === layerId) return;
    setImgState('loading');
    setLayerId(next);
  };

  const selectDate = (next: string) => {
    const clamped = clampGibsDate(next);
    if (clamped === date) return;
    setImgState('loading');
    setDate(clamped);
  };

  return (
    <section
      aria-label={t('gibsEarthLayers')}
      className="mb-5 border-b border-sky-300/10 pb-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.22em] text-sky-200/75">
            <Layers className="h-3 w-3" aria-hidden />
            {t('gibsEarthLayers')}
          </h3>
          <p className="mt-1 text-[10px] leading-relaxed text-white/40">{t('gibsScopeNote')}</p>
        </div>
        <DataProvenanceBadge kind={imgState === 'error' ? 'unavailable' : 'observed'}>
          {imgState === 'error' ? t('unavailable') : 'NASA GIBS'}
        </DataProvenanceBadge>
      </div>

      {/* Layer pills */}
      <div role="group" aria-label={t('gibsLayerSelect')} className="mt-3 flex flex-wrap gap-1.5">
        {GIBS_LAYERS.map((layer) => {
          const active = layer.id === layerId;
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => selectLayer(layer.id)}
              aria-pressed={active}
              className={`rounded-full border px-2.5 py-0.5 text-[9.5px] font-medium tracking-wide transition-colors ${
                active
                  ? 'border-sky-300/45 bg-sky-300/18 text-sky-50'
                  : 'border-white/10 bg-white/[0.04] text-white/55 hover:border-white/25 hover:text-white/90'
              }`}
            >
              {layer.label[language]}
            </button>
          );
        })}
      </div>

      {/* Date stepper + picker */}
      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => selectDate(shiftGibsDate(date, -1))}
          disabled={date <= GIBS_MIN_DATE}
          aria-label={t('gibsPrevDay')}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-white/70 transition-colors hover:border-sky-300/40 hover:text-white disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
        </button>

        <input
          type="date"
          value={date}
          min={GIBS_MIN_DATE}
          max={maxDate}
          onChange={(e) => selectDate(e.target.value)}
          aria-label={t('gibsObservationDate')}
          className="h-7 flex-1 rounded-lg border border-white/12 bg-black/45 px-2 font-mono text-[10.5px] text-white/90 outline-none focus:border-sky-300/50"
        />

        <button
          type="button"
          onClick={() => selectDate(shiftGibsDate(date, 1))}
          disabled={date >= maxDate}
          aria-label={t('gibsNextDay')}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-white/70 transition-colors hover:border-sky-300/40 hover:text-white disabled:opacity-35"
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      {/* Global 2:1 satellite mosaic */}
      <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-black/35">
        <div className="relative aspect-[2/1] w-full bg-slate-950/80">
          {imgState === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center text-[10.5px] text-white/45">
              {t('loadingNasaImage')}
            </div>
          )}
          {imgState === 'error' ? (
            <div className="flex h-full items-center justify-center px-3 text-center text-[11px] text-rose-200/85">
              {t('gibsImageUnavailable')}
            </div>
          ) : (
            <a
              href={worldviewUrl}
              target="_blank"
              rel="noreferrer"
              className="block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
            >
              <img
                key={`${layerId}:${date}`}
                src={imageUrl}
                alt={`NASA GIBS ${spec.label[language]} · ${date} UTC`}
                onLoad={() => setImgState('ready')}
                onError={() => setImgState('error')}
                className={`h-full w-full object-cover transition-opacity duration-300 ${
                  imgState === 'ready' ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </a>
          )}
        </div>

        <div className="space-y-1 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-white/80">
            <span>{spec.instrument}</span>
            <span className="font-mono text-[10px] tabular-nums text-sky-200/75">{date} UTC</span>
          </div>
          <p className="text-[10px] leading-relaxed text-white/45">{spec.description[language]}</p>
          <a
            href={worldviewUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 pt-0.5 text-[9.5px] uppercase tracking-[0.14em] text-sky-200/80 transition-colors hover:text-sky-100"
          >
            {t('openNasaWorldview')}
            <ArrowUpRight className="h-3 w-3" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}
