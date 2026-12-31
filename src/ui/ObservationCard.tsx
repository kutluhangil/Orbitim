import { useCallback, useEffect, useState } from 'react';
import {
  fetchEarthObservation,
  fetchSolarObservation,
  type EarthObservation,
  type SolarObservation,
  type SolarObservationChannel
} from '../services/observations';
import { DataProvenanceBadge } from './DataProvenanceBadge';
import { useTranslation } from './i18n';

type ObservationTarget = 'earth' | 'sun';
type Observation = EarthObservation | SolarObservation;

function formatUtc(date: Date): string {
  return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

function isEarth(observation: Observation): observation is EarthObservation {
  return 'observedAt' in observation;
}

/**
 * A source image is evidence beside the WebGL model, never a texture silently
 * projected over it. EPIC carries a capture time; SDO channels expose their
 * publisher update time and distinguish visible-light HMI continuum from
 * false-color AIA extreme-UV wavelengths.
 */
export function ObservationCard({ target }: { target: ObservationTarget }) {
  const [observation, setObservation] = useState<Observation | null>(null);
  const [channelId, setChannelId] = useState<SolarObservationChannel['id']>('hmi');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { language, t } = useTranslation();

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const next = target === 'earth'
        ? await fetchEarthObservation(signal)
        : await fetchSolarObservation(signal);
      if (!signal?.aborted) setObservation(next);
    } catch (cause) {
      if (signal?.aborted) return;
      setObservation(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [target]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const title = target === 'earth' ? t('earthObservation') : t('solarObservation');
  const activeChannel =
    observation && !isEarth(observation)
      ? (observation.channels.find((c) => c.id === channelId) ?? observation.channels[0])
      : null;

  return (
    <section className="mb-5 border-y border-sky-300/10 py-4" aria-busy={loading}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[10px] uppercase tracking-[0.22em] text-sky-200/70">{title}</h3>
          <p className="mt-1 text-[10px] leading-relaxed text-white/40">{t('sourceImage')}</p>
        </div>
        <DataProvenanceBadge kind={error ? 'unavailable' : 'observed'}>{error ? t('unavailable') : t('observed')}</DataProvenanceBadge>
      </div>

      {observation && !isEarth(observation) && observation.channels.length > 1 && (
        <div role="group" aria-label={language === 'tr' ? 'SDO dalga boyu' : 'SDO wavelength'} className="mt-3 flex flex-wrap gap-1.5">
          {observation.channels.map((ch) => {
            const active = activeChannel?.id === ch.id;
            const shortLabel =
              ch.id === 'hmi'
                ? (language === 'tr' ? 'HMI Beyaz' : 'HMI White')
                : ch.id === 'aia171'
                  ? 'AIA 171 Å'
                  : 'AIA 304 Å';
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannelId(ch.id)}
                aria-pressed={active}
                className={`rounded-full border px-2.5 py-0.5 text-[9.5px] font-medium tracking-wide transition-colors ${
                  active
                    ? 'border-white/35 bg-white/16 text-white'
                    : 'border-white/10 bg-white/[0.04] text-white/55 hover:border-white/25 hover:text-white/85'
                }`}
              >
                {shortLabel}
              </button>
            );
          })}
        </div>
      )}

      {error ? (
        <p className="mt-3 text-[11px] leading-relaxed text-rose-200/90">{t('nasaUnavailable', { error })}</p>
      ) : observation ? (
        <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-black/25">
          <a href={observation.sourceUrl} target="_blank" rel="noreferrer" className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300">
            <img
              src={isEarth(observation) ? observation.imageUrl : (activeChannel?.imageUrl ?? observation.imageUrl)}
              alt={
                isEarth(observation)
                  ? (language === 'tr' ? 'NASA EPIC tam disk Dünya gözlemi' : 'NASA EPIC full-disc Earth observation')
                  : (language === 'tr'
                      ? `NASA SDO ${activeChannel?.label ?? 'AIA 171'} Güneş gözlemi`
                      : `NASA SDO ${activeChannel?.label ?? 'AIA 171'} solar observation`)
              }
              className="aspect-square w-full object-cover"
            />
          </a>
          <div className="space-y-1.5 px-3 py-3">
            <p className="text-[11px] text-white/80">
              {isEarth(observation) ? observation.source : `NASA SDO · ${activeChannel?.label ?? 'AIA 171 Å'}`}
            </p>
            {isEarth(observation) ? (
              <p className="text-[10px] tabular-nums text-white/45">{t('observed')} {formatUtc(observation.observedAt)}</p>
            ) : (
              <>
                <p className="text-[10px] tabular-nums text-white/45">
                  {t('assetUpdated')} {formatUtc(activeChannel?.publishedAt ?? observation.publishedAt)}
                </p>
                <p className="text-[10px] leading-relaxed text-white/35">
                  {language === 'tr'
                    ? 'NASA SDO bu en son görüntü dosyasının yayın zaman damgasını verir; pozlama anı olarak sunulmaz.'
                    : observation.timestampNote}
                </p>
              </>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-white/45">{t('loadingNasaImage')}</p>
      )}
    </section>
  );
}
