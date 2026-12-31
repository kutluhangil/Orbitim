import { ArrowUpRight, Sparkles, Telescope, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DEEP_SKY_SKY_MARKERS } from '../data/deepSkySkyMarkers';
import { DEEP_SKY_TARGETS } from '../data/deepSky';
import { lookupDeepSkyObject, type DeepSkyLookup } from '../services/deepSky';
import { DataProvenanceBadge } from './DataProvenanceBadge';
import { useTranslation } from './i18n';

interface DeepSkyObjectModalProps {
  markerId: string;
  onClose: () => void;
}

function formatDeg(value: number | null, language: 'en' | 'tr'): string {
  if (value === null) return '—';
  return `${value.toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US', { maximumFractionDigits: 4 })}°`;
}

/**
 * Compact NASA/IPAC NED dossier opened when clicking a Messier or extragalactic
 * celestial reticle on the sky sphere (or jumping from Quick Search).
 */
export function DeepSkyObjectModal({ markerId, onClose }: DeepSkyObjectModalProps) {
  const marker = DEEP_SKY_SKY_MARKERS.find((m) => m.id === markerId);
  if (!marker) throw new Error(`Unknown deep-sky sky marker: ${markerId}`);

  const gallery = marker.galleryId ? DEEP_SKY_TARGETS.find((g) => g.id === marker.galleryId) : null;
  const { language, t } = useTranslation();
  const copy = marker[language];
  const closeRef = useRef<HTMLButtonElement>(null);
  const [ned, setNed] = useState<DeepSkyLookup | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void lookupDeepSkyObject(marker.nedQuery, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setNed(res);
      })
      .catch(() => {
        if (!controller.signal.aborted) setNed(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [marker.nedQuery]);

  const record = ned?.kind === 'resolved' ? ned.record : null;

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label={`${marker.code} · ${copy.name}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="pointer-events-auto fixed inset-0 z-[80] flex items-end bg-black/78 p-3 backdrop-blur-md sm:items-center sm:justify-center sm:p-6"
    >
      <article className="apple-glass apple-scroll max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-[26px] border p-5 text-white sm:p-6">
        <header className="flex items-start gap-4 border-b border-white/10 pb-4">
          <span
            className="mt-1.5 inline-block h-3 w-3 shrink-0 rotate-45 border-2"
            style={{ borderColor: marker.color }}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-indigo-200/75">
                {marker.code} · {t('deepSkyDossier')}
              </p>
              <DataProvenanceBadge kind="observed">NASA/IPAC NED</DataProvenanceBadge>
            </div>
            <h2 className="mt-1.5 text-[clamp(1.35rem,4.5vw,1.8rem)] font-light tracking-[-0.03em] text-white">
              {copy.name}
            </h2>
            <p className="mt-1 text-[12px] text-white/55">
              {copy.kind} · {copy.distance}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/12 text-white/65 transition-colors hover:border-sky-300/45 hover:text-sky-100"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </header>

        {gallery && (
          <figure className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-black/50">
            <img
              src={gallery.imageUrl}
              alt={gallery[language].imageAlt}
              className="aspect-[16/10] w-full object-cover"
            />
            <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-[10px] text-white/50">
              <span className="truncate">{gallery[language].instrument} · {gallery.imageCredit}</span>
              <a
                href={gallery.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-sky-200/80 hover:text-sky-100"
              >
                NASA ↗
              </a>
            </figcaption>
          </figure>
        )}

        <p className="mt-4 text-[13px] leading-relaxed text-white/75">{copy.note}</p>

        {/* NED astrometric & spectroscopic record */}
        <div className="apple-glass-sub mt-4 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-indigo-200/80">
              <Telescope className="h-3.5 w-3.5" aria-hidden />
              {t('nedCatalogRecord')}
            </h3>
            {loading && <span className="text-[10px] text-white/45">{t('loading')}</span>}
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-3 text-[12px]">
            <div>
              <dt className="text-[10px] uppercase tracking-[0.14em] text-white/42">{t('nedPreferredName')}</dt>
              <dd className="mt-0.5 font-mono text-white/90">{record?.name ?? marker.code}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.14em] text-white/42">{t('nedTypeCode')}</dt>
              <dd className="mt-0.5 font-mono text-white/90">{record?.objectTypeCode ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.14em] text-white/42">J2000 RA</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-white/90">
                {formatDeg(record?.rightAscensionDeg ?? marker.raDeg, language)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.14em] text-white/42">J2000 Dec</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-white/90">
                {formatDeg(record?.declinationDeg ?? marker.decDeg, language)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.14em] text-white/42">{t('redshiftLabel')}</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-white/90">
                {record && record.redshift !== null
                  ? record.redshift.toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US', { maximumFractionDigits: 6 })
                  : t('galacticNoRedshift')}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.14em] text-white/42">{t('referenceCode')}</dt>
              <dd className="mt-0.5 truncate font-mono text-[11px] text-white/75">
                {record?.redshiftReference ?? '—'}
              </dd>
            </div>
          </dl>

          {ned?.aliases && ned.aliases.length > 0 && (
            <div className="mt-3 border-t border-white/8 pt-3">
              <div className="flex items-center gap-1 text-[9.5px] uppercase tracking-[0.14em] text-white/40">
                <Sparkles className="h-3 w-3" aria-hidden />
                {t('catalogAliases')}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ned.aliases.slice(0, 5).map((alias) => (
                  <span
                    key={alias}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] text-white/70"
                  >
                    {alias}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <footer className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
          <a
            href={record?.detailUrl ?? `https://ned.ipac.caltech.edu/NED::API/OverviewOfObject?TARGET=${encodeURIComponent(marker.nedQuery)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-indigo-300/30 bg-indigo-300/10 px-3.5 text-[10px] uppercase tracking-[0.14em] text-indigo-100 transition-colors hover:border-indigo-200/60 hover:bg-indigo-300/20"
          >
            {t('openNedRecord')}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </a>
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/40">J2000 EQJ</span>
        </footer>
      </article>
    </section>
  );
}
