import { useEffect, useState } from 'react';
import { Ruler, Scale } from 'lucide-react';
import { getBodyRecord, getMoonsOf, type BodyId } from '../lib/ephemeris/bodies';
import { getSolarIllumination } from '../lib/ephemeris/illumination';
import { auToKm, auToLightMinutes, getBodyState } from '../lib/ephemeris/positions';
import { getBodyFacts } from '../data/bodyFacts';
import { getExploration } from '../data/missions';
import { useFlight } from '../flight/useFlight';
import { useSimTime } from '../scene/useSimTime';
import { useViewSettings } from '../scene/viewSettings';
import { useSiteSelection } from '../scene/siteSelection';
import { useIsCompact } from './useMediaQuery';
import { BodyDisc } from './BodyDisc';
import { ObservationCard } from './ObservationCard';
import { GibsEarthCard } from './GibsEarthCard';
import { EarthEventsCard } from './EarthEventsCard';
import { Row } from './Row';
import { localizedBodyKind, localizedBodyName, useTranslation } from './i18n';

function formatKm(km: number, language: 'en' | 'tr'): string {
  return `${Math.round(km).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} km`;
}

function formatLightTravelTime(minutes: number, language: 'en' | 'tr'): string {
  if (minutes < 1) return `${(minutes * 60).toFixed(1)} ${language === 'tr' ? 'sn' : 's'}`;
  return `${minutes.toFixed(1)} ${language === 'tr' ? 'dk' : 'min'}`;
}

function formatSolarFlux(flux: number | null, notDefined: string, earth: string): string {
  if (flux === null) return notDefined;
  if (flux >= 0.1) return `${flux.toFixed(2)}× ${earth}`;
  return `${(flux * 100).toFixed(1)}% ${earth}`;
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="apple-glass-sub rounded-2xl px-3 py-2.5">
      <div className="text-[10px] tracking-wide text-white/48">{label}</div>
      <div className="mt-1 truncate text-[13px] font-medium tabular-nums text-white/92">{value}</div>
    </div>
  );
}

/**
 * Apple Liquid Glass body dossier. Presents live ephemeris readings in compact
 * telemetry tiles above the physical fact sheet, exploration milestones, and moons.
 */
interface InfoPanelProps {
  onOpenCompare?: (tab: 'compare' | 'ruler', bodyId: BodyId) => void;
}

export function InfoPanel({ onOpenCompare }: InfoPanelProps) {
  const target = useFlight((s) => s.target);
  const phase = useFlight((s) => s.phase);
  const flyTo = useFlight((s) => s.flyTo);
  const compact = useIsCompact();
  const selectedSiteId = useSiteSelection((s) => s.selected);
  const selectSite = useSiteSelection((s) => s.select);
  const scientific = useViewSettings((s) => s.mode === 'scientific');
  const nowMode = useViewSettings((s) => s.mode === 'now');
  const venusRadar = useViewSettings((s) => s.venusRadar);
  const toggleVenusRadar = useViewSettings((s) => s.toggleVenusRadar);
  const sunSpectrum = useViewSettings((s) => s.sunSpectrum);
  const toggleSunSpectrum = useViewSettings((s) => s.toggleSunSpectrum);
  const scaleMode = useViewSettings((s) => s.scaleMode);
  const [open, setOpen] = useState(!compact);
  const [, setTick] = useState(0);
  const { language, t } = useTranslation();

  const visible = Boolean(target) && phase === 'orbiting';

  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, [visible]);

  useEffect(() => setOpen(!compact), [target, compact]);

  if (!target || phase !== 'orbiting') return null;

  const record = getBodyRecord(target);
  const facts = getBodyFacts(target, language);
  const date = useSimTime.getState().date;
  const state = getBodyState(target, date);
  const illumination = getSolarIllumination(target, date);
  const moons = getMoonsOf(target);
  const exploration = getExploration(target);
  const name = localizedBodyName(language, target, record.name);
  const kind = localizedBodyKind(language, record.kind);

  return (
    <aside className="apple-glass apple-scroll pointer-events-auto fixed inset-x-0 bottom-[var(--system-dock)] z-20 rounded-t-[26px] border-t md:inset-x-auto md:bottom-auto md:right-5 md:top-[5rem] md:max-h-[calc(100dvh-7.5rem)] md:w-[21.5rem] md:overflow-y-auto md:rounded-[26px] md:border">
      {/* Mobile sheet handle */}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="relative flex w-full items-center gap-3 px-4 pb-2.5 pt-3.5 text-left md:hidden"
      >
        <span className="absolute left-1/2 top-1.5 h-1 w-9 -translate-x-1/2 rounded-full bg-white/25" aria-hidden />
        <BodyDisc id={target} className="h-9 w-9" />
        <span className="flex-1">
          <span className="block text-[10px] font-medium uppercase tracking-[0.2em] text-sky-200/75">{kind}</span>
          <span className="block text-lg font-medium tracking-tight text-white">{name}</span>
        </span>
        <span className="text-[11px] text-white/55">{open ? t('hide') : t('details')}</span>
      </button>

      <div
        className={`apple-scroll overscroll-contain px-4 pb-5 md:block md:max-h-none md:overflow-visible md:p-5 ${
          open ? 'max-h-[44dvh] overflow-y-auto [@media(max-height:480px)]:max-h-[52dvh]' : 'hidden'
        }`}
      >
        <header className="mb-4 hidden md:block">
          <div className="flex items-center gap-3.5">
            <BodyDisc id={target} className="h-12 w-12" />
            <div className="min-w-0">
              <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-sky-200/75">{kind}</span>
              <h2 className="mt-0.5 text-2xl font-medium tracking-tight text-white">{name}</h2>
            </div>
          </div>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-white/60">{facts.tagline}</p>
        </header>

        <p className="mb-4 text-[12.5px] leading-relaxed text-white/60 md:hidden">{facts.tagline}</p>

        {onOpenCompare && (
          <div className="mb-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenCompare('compare', target)}
              className="apple-glass-sub flex items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white"
            >
              <Scale className="h-3.5 w-3.5 text-sky-200/80" aria-hidden />
              {t('compareSizeShort')}
            </button>
            <button
              type="button"
              onClick={() => onOpenCompare('ruler', target)}
              className="apple-glass-sub flex items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white"
            >
              <Ruler className="h-3.5 w-3.5 text-sky-200/80" aria-hidden />
              {t('measureDistanceShort')}
            </button>
          </div>
        )}

        {target === 'sun' && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] px-3 py-2.5">
            <span className="text-[11px] text-white/90">
              {sunSpectrum === 'visible' ? t('sunVisibleWhite') : t('sunEuv171')}
            </span>
            <button
              type="button"
              onClick={toggleSunSpectrum}
              aria-pressed={sunSpectrum === 'euv171'}
              aria-label={t('toggleSunSpectrum')}
              className="shrink-0 rounded-full border border-white/25 bg-white/12 px-3 py-1 text-[10px] font-medium tracking-wide text-white transition-colors hover:bg-white/22"
            >
              {sunSpectrum === 'visible' ? 'EUV 171 Å' : '5 772 K'}
            </button>
          </div>
        )}

        {target === 'venus' && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.08] px-3 py-2.5">
            <span className="text-[11px] text-amber-50/90">
              {venusRadar ? t('venusMagellanRadar') : t('venusCloudDeck')}
            </span>
            <button
              type="button"
              onClick={toggleVenusRadar}
              aria-pressed={venusRadar}
              aria-label={t('toggleVenusLayer')}
              className="shrink-0 rounded-full border border-amber-200/35 bg-amber-200/15 px-3 py-1 text-[10px] font-medium tracking-wide text-amber-50 transition-colors hover:bg-amber-200/25"
            >
              {venusRadar ? (language === 'tr' ? 'UV Bulutlar' : 'UV Clouds') : '8K SAR'}
            </button>
          </div>
        )}

        <section className="mb-4">
          <h3 className="mb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-white/40">{t('rightNow')}</h3>
          <div className="grid grid-cols-2 gap-2">
            {target !== 'earth' && (
              <>
                <MetricTile label={t('distanceFromEarth')} value={formatKm(auToKm(state.distanceFromEarthAU), language)} />
                <MetricTile label={t('lightTravelTime')} value={formatLightTravelTime(auToLightMinutes(state.distanceFromEarthAU), language)} />
              </>
            )}
            <MetricTile label={t('distanceFromSun')} value={formatKm(auToKm(state.distanceFromSunAU), language)} />
            <MetricTile
              label={t('apparentMagnitude')}
              value={state.magnitude === null ? t('notDefined') : state.magnitude.toFixed(2)}
            />
            <MetricTile
              label={t('illuminated')}
              value={state.phaseFraction === null ? t('notDefined') : `${(state.phaseFraction * 100).toFixed(1)} %`}
            />
          </div>
        </section>

        {scientific && target !== 'sun' && (
          <section className="apple-glass-sub mb-4 rounded-2xl p-3.5">
            <h3 className="mb-1 text-[10px] font-medium uppercase tracking-[0.2em] text-sky-200/75">{t('illumination')}</h3>
            <dl>
              <Row label={t('solarFlux')} value={formatSolarFlux(illumination.irradianceAtEarths, t('notDefined'), t('earthFlux'))} />
              <Row label={t('geometry')} value={language === 'tr' ? 'HESAPLANMIŞ · J2000' : 'CALCULATED · J2000'} />
              <Row label={t('computedAt')} value={date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'} />
              <Row label={t('scale')} value={scaleMode === 'true-local' ? t('scaleTrueLocal') : t('compressedDistances')} />
            </dl>
          </section>
        )}

        {scientific && target === 'mars' && (
          <section className="apple-glass-sub mb-4 rounded-2xl p-3.5">
            <h3 className="mb-1 text-[10px] font-medium uppercase tracking-[0.2em] text-sky-200/75">{t('surfaceRelief')}</h3>
            <dl>
              <Row label={t('elevation')} value="MOLA · PDS" />
              <Row label={t('coverage')} value={language === 'tr' ? 'Küresel · 16 px/derece' : 'Global · 16 px/degree'} />
              <Row label={t('measurements')} value="MGS · 1999–2001" />
              <Row label={t('reliefScale')} value={t('physicalElevation')} />
            </dl>
          </section>
        )}

        {nowMode && (target === 'earth' || target === 'sun') && <ObservationCard target={target} />}
        {nowMode && target === 'earth' && <GibsEarthCard />}
        {nowMode && target === 'earth' && <EarthEventsCard />}

        <section className="apple-glass-sub mb-4 rounded-2xl px-3.5 py-2.5">
          <h3 className="mb-1 pt-1 text-[10px] font-medium uppercase tracking-[0.2em] text-white/40">{t('factSheet')}</h3>
          <dl>
            <Row label={t('equatorialRadius')} value={formatKm(record.radiusKm, language)} />
            <Row label={t('mass')} value={facts.massKg} />
            <Row label={t('surfaceGravity')} value={facts.gravity} />
            <Row label={t('meanTemperature')} value={facts.meanTemp} />
            <Row label={t('axialTilt')} value={`${record.axialTiltDeg}°`} />
            <Row label={t('dayLength')} value={facts.dayLength} />
            {facts.yearLength && <Row label={t('orbitalPeriod')} value={facts.yearLength} />}
            {facts.moons !== null && <Row label={t('knownMoons')} value={String(facts.moons)} />}
            <Row label={t('atmosphere')} value={facts.atmosphere} />
          </dl>
        </section>

        <section className="mb-4">
          <h3 className="mb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-white/40">{t('activeMissions')}</h3>
          <ul className="flex flex-wrap gap-1.5">
            {facts.activeMissions.map((mission) => (
              <li
                key={mission}
                className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/75"
              >
                {mission}
              </li>
            ))}
          </ul>
        </section>

        {exploration && (
          <section className="mb-4">
            <h3 className="mb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-white/40">{t('exploration')}</h3>

            {exploration.sites.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-1.5">
                {exploration.sites.map((site) => (
                  <li key={site.id}>
                    <button
                      type="button"
                      onClick={() => selectSite(site)}
                      aria-pressed={selectedSiteId === site.id}
                      className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                        selectedSiteId === site.id
                          ? 'border-white/35 bg-white/[0.16] text-white'
                          : 'border-white/10 bg-white/[0.04] text-white/65 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {site.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <ol className="space-y-2.5">
              {exploration.milestones.map((milestone) => (
                <li key={`${milestone.year}-${milestone.name}`} className="flex gap-3">
                  <span className="w-8 shrink-0 pt-px font-mono text-[11px] tabular-nums text-white/40">
                    {milestone.year}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium text-white/85">
                      {milestone.name}
                      <span className="font-normal text-white/40"> · {milestone.agency}</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-white/55">
                      {language === 'tr' && milestone.summaryTr ? milestone.summaryTr : milestone.summary}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {moons.length > 0 && (
          <section>
            <h3 className="mb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-white/40">{t('moonsInView')}</h3>
            <ul className="flex flex-wrap gap-1.5">
              {moons.map((moon) => (
                <li key={moon.id}>
                  <button
                    type="button"
                    onClick={() => flyTo(moon.id)}
                    className="flex h-9 items-center rounded-full border border-white/12 bg-white/[0.06] px-3 text-[11px] font-medium text-white/85 transition-colors hover:bg-white/[0.16] hover:text-white md:h-auto md:px-2.5 md:py-1"
                  >
                    {localizedBodyName(language, moon.id, moon.name)}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-5 text-[10px] leading-relaxed text-white/35">
          {t('sourceFootnote')}
        </p>
      </div>
    </aside>
  );
}
