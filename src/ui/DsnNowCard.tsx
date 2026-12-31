import { ArrowUpRight, Radio, RefreshCw, Waves } from 'lucide-react';
import { useEffect } from 'react';
import { formatTravelDuration, measurePairSeparation } from '../lib/ephemeris/measure';
import { formatDataRate, type DsnActiveLink } from '../services/dsnNow';
import { useDsnState } from '../scene/dsnState';
import { useFlight } from '../flight/useFlight';
import { useSimTime } from '../scene/useSimTime';
import { useSpacecraftSelection } from '../scene/spacecraftSelection';
import { useSpacecraftState } from '../scene/spacecraftState';
import { useMinorObjectSelection } from '../scene/minorObjectSelection';
import { useSatelliteSelection } from '../scene/satelliteSelection';
import { useViewSettings } from '../scene/viewSettings';
import { DataProvenanceBadge } from './DataProvenanceBadge';
import { useTranslation } from './i18n';

const DSN_REFRESH_MS = 60_000;

function computeOneWayLightSec(
  link: DsnActiveLink,
  date: Date,
  liveSpacecraft: ReturnType<typeof useSpacecraftState.getState>['states']
): number | null {
  if (link.rtltSeconds !== null && link.rtltSeconds > 0) {
    return link.rtltSeconds / 2;
  }
  if (link.orbitimSpacecraftId) {
    return measurePairSeparation(
      { kind: 'body', id: 'earth' },
      { kind: 'spacecraft', id: link.orbitimSpacecraftId },
      date,
      liveSpacecraft
    ).lightOneWaySec;
  }
  if (link.orbitimBodyId && link.orbitimBodyId !== 'earth') {
    return measurePairSeparation(
      { kind: 'body', id: 'earth' },
      { kind: 'body', id: link.orbitimBodyId },
      date,
      liveSpacecraft
    ).lightOneWaySec;
  }
  return null;
}

/**
 * Live NASA/JPL Deep Space Network antenna & spacecraft link monitor inside
 * the `Now` mode panel. Shows active Goldstone, Madrid and Canberra links,
 * frequency bands, data rates, one-way light-time lag, and lets visitors jump
 * directly to tracked spacecraft or toggle 3D radio-beam visualisation.
 */
export function DsnNowCard() {
  const light = useViewSettings((s) => s.theme === 'light');
  const snapshot = useDsnState((s) => s.snapshot);
  const status = useDsnState((s) => s.status);
  const error = useDsnState((s) => s.error);
  const beamsVisible = useDsnState((s) => s.beamsVisible);
  const toggleBeams = useDsnState((s) => s.toggleBeams);
  const refresh = useDsnState((s) => s.refresh);
  const liveSpacecraft = useSpacecraftState((s) => s.states);
  const { language, t } = useTranslation();

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const interval = window.setInterval(() => void refresh(), DSN_REFRESH_MS);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [refresh]);

  const muted = light ? 'text-slate-500' : 'text-white/45';
  const simDate = useSimTime.getState().date;

  const inspectLink = (link: DsnActiveLink) => {
    useSatelliteSelection.getState().clear();
    useMinorObjectSelection.getState().clear();
    if (link.orbitimSpacecraftId) {
      useSpacecraftSelection.getState().select(link.orbitimSpacecraftId);
      useFlight.getState().returnToOverview();
      return;
    }
    if (link.orbitimBodyId) {
      useSpacecraftSelection.getState().clear();
      useFlight.getState().flyTo(link.orbitimBodyId);
    }
  };

  return (
    <section
      aria-label={t('dsnNowTitle')}
      className={`mt-5 border-t pt-4 ${light ? 'border-slate-200' : 'border-white/10'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className={`flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] ${light ? 'text-sky-700' : 'text-sky-200'}`}>
            <Radio className="h-3 w-3" aria-hidden />
            {t('dsnNowTitle')}
          </h3>
          <div className="mt-1 flex items-center gap-1.5">
            <DataProvenanceBadge kind={error ? 'unavailable' : 'observed'}>
              {snapshot?.live ? t('dsnLiveBadge') : t('dsnSnapshotBadge')}
            </DataProvenanceBadge>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleBeams}
            aria-pressed={beamsVisible}
            aria-label={t('toggleDsnBeams')}
            title={t('toggleDsnBeams')}
            className={`flex h-7 items-center gap-1 rounded-full border px-2 text-[9px] uppercase tracking-[0.12em] transition-colors ${
              beamsVisible
                ? light
                  ? 'border-sky-400/60 bg-sky-100 text-sky-800'
                  : 'border-sky-300/40 bg-sky-300/15 text-sky-100'
                : light
                  ? 'border-slate-300 text-slate-500'
                  : 'border-white/12 text-white/45'
            }`}
          >
            <Waves className="h-3 w-3" aria-hidden />
            <span>3D</span>
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={status === 'loading'}
            aria-label={t('refreshDsn')}
            title={t('refreshDsn')}
            className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors disabled:cursor-wait ${
              light
                ? 'border-slate-300 text-slate-500 hover:border-sky-400 hover:text-sky-700'
                : 'border-white/10 text-white/50 hover:border-sky-300/50 hover:text-sky-100'
            }`}
          >
            <RefreshCw className={`h-3 w-3 ${status === 'loading' ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {snapshot && (
        <>
          {/* Three global complexes */}
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {snapshot.stations.map((station) => {
              const activeCount = snapshot.activeLinks.filter((l) => l.complexId === station.id).length;
              return (
                <div
                  key={station.id}
                  className={`rounded-xl border px-2 py-1.5 text-center ${
                    light ? 'border-slate-200 bg-slate-50/75' : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="truncate text-[9.5px] font-medium">{station.friendlyName}</div>
                  <div className={`mt-0.5 font-mono text-[9px] tabular-nums ${activeCount > 0 ? (light ? 'text-emerald-700' : 'text-emerald-300') : muted}`}>
                    {activeCount} {t('dsnActiveLinksShort')}
                  </div>
                </div>
              );
            })}
          </div>

          {snapshot.activeLinks.length === 0 ? (
            <p className={`mt-3 text-[10.5px] ${muted}`}>{t('dsnNoActiveLinks')}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {snapshot.activeLinks.slice(0, 7).map((link) => {
                const owlt = computeOneWayLightSec(link, simDate, liveSpacecraft);
                const clickable = Boolean(link.orbitimSpacecraftId || link.orbitimBodyId);
                const duplex = link.hasUplink && link.hasDownlink;
                return (
                  <li
                    key={link.id}
                    className={`rounded-xl border px-2.5 py-2 ${
                      light ? 'border-slate-200 bg-white/70' : 'border-white/8 bg-white/[0.025]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            duplex ? 'bg-emerald-400' : 'bg-sky-400'
                          }`}
                          aria-hidden
                        />
                        {clickable ? (
                          <button
                            type="button"
                            onClick={() => inspectLink(link)}
                            className={`truncate text-left text-[11px] font-medium transition-colors ${
                              light ? 'text-sky-700 hover:text-sky-900' : 'text-sky-100 hover:text-white'
                            }`}
                          >
                            {link.displayName}
                          </button>
                        ) : (
                          <span className="truncate text-[11px] font-medium">{link.displayName}</span>
                        )}
                      </div>
                      <span className={`shrink-0 font-mono text-[9px] uppercase ${muted}`}>
                        {link.dishName} · {link.bands.join('/') || 'RF'}
                      </span>
                    </div>

                    <div className={`mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[9.5px] tabular-nums ${muted}`}>
                      <span>
                        {link.complexName} · {duplex ? '↑↓' : link.hasDownlink ? '↓' : '↑'}{' '}
                        {formatDataRate(link.maxDownlinkRateBps)}
                      </span>
                      {owlt !== null && (
                        <span className={light ? 'text-sky-700' : 'text-sky-200/80'}>
                          c · {formatTravelDuration(owlt, language)}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {error && !snapshot && (
        <p className={`mt-3 text-[10.5px] leading-relaxed ${light ? 'text-red-600' : 'text-red-300/90'}`}>
          {t('dsnUnavailable', { error })}
        </p>
      )}

      <a
        href="https://eyes.nasa.gov/apps/dsn-now/"
        target="_blank"
        rel="noreferrer"
        className={`mt-3 inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.16em] transition-colors ${
          light ? 'text-sky-700 hover:text-sky-900' : 'text-sky-200/75 hover:text-sky-100'
        }`}
      >
        {t('openNasaEyes')}
        <ArrowUpRight className="h-3 w-3" aria-hidden />
      </a>
    </section>
  );
}
