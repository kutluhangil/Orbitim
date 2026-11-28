import { Crosshair, LocateFixed } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { horizonObjects, nextSatellitePass } from '../lib/ephemeris/observerSky';
import { useFlight } from '../flight/useFlight';
import { ISS_NORAD_ID, useSatelliteGroups } from '../scene/satelliteGroups';
import { OBSERVER_PRESETS, type ObserverLocation, useObserverSettings } from '../scene/observerSettings';
import { useSimTime } from '../scene/useSimTime';
import { useViewSettings } from '../scene/viewSettings';
import { tleHealthLabel } from '../lib/dataHealth';
import { findNextStarlinkRises, type StarlinkRise } from '../lib/ephemeris/starlinkPasses';
import { useIsCompact } from './useMediaQuery';
import { localizedBodyName, type AppLanguage, translate, useTranslation } from './i18n';
import type { BodyId } from '../lib/ephemeris/bodies';

const HORIZON_NAME_TO_ID: Record<string, BodyId> = {
  Sun: 'sun',
  Moon: 'moon',
  Mercury: 'mercury',
  Venus: 'venus',
  Mars: 'mars',
  Jupiter: 'jupiter',
  Saturn: 'saturn'
};

function formatAngle(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(0)}°`;
}

function formatUtcTime(date: Date, language: AppLanguage): string {
  return new Intl.DateTimeFormat(language === 'tr' ? 'tr-TR' : 'en-GB', {
    hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short'
  }).format(date);
}

function formatCivilTime(date: Date, language: AppLanguage, timeZone: string): string {
  return new Intl.DateTimeFormat(language === 'tr' ? 'tr-TR' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone
  }).format(date);
}

function deviceTimeZone(): string {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!timeZone) throw new Error('Browser did not return an IANA time zone for the selected device location.');
  return timeZone;
}

function customLocation(position: GeolocationPosition): ObserverLocation {
  return {
    label: 'Device location',
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    elevationM: position.coords.altitude ?? 0,
    timeZone: deviceTimeZone()
  };
}

/**
 * A compact topocentric observatory readout. It never asks for device location
 * until the visitor explicitly chooses it; presets remain entirely local.
 */
export function ObserverPanel() {
  const target = useFlight((state) => state.target);
  const light = useViewSettings((state) => state.theme === 'light');
  const location = useObserverSettings((state) => state.location);
  const setLocation = useObserverSettings((state) => state.setLocation);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [stationError, setStationError] = useState<string | null>(null);
  const [starlinkState, setStarlinkState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [starlinkRises, setStarlinkRises] = useState<StarlinkRise[]>([]);
  const [starlinkError, setStarlinkError] = useState<string | null>(null);
  const [observerTime, setObserverTime] = useState(() => {
    const date = useSimTime.getState().date;
    return new Date(Math.floor(date.getTime() / 60_000) * 60_000);
  });
  const load = useSatelliteGroups((state) => state.load);
  const stations = useSatelliteGroups((state) => state.sets.stations);
  const stationsHealth = useSatelliteGroups((state) => state.health.stations);
  const starlink = useSatelliteGroups((state) => state.sets.starlink);
  const starlinkHealth = useSatelliteGroups((state) => state.health.starlink);
  const compact = useIsCompact();
  const [open, setOpen] = useState(false);
  const { language, t } = useTranslation();

  useEffect(() => {
    void load('stations').catch((cause) => {
      setStationError(translate(language, 'stationElementsUnavailable', { error: cause instanceof Error ? cause.message : String(cause) }));
    });
  }, [language, load]);

  useEffect(() => {
    return useSimTime.subscribe((state, previous) => {
      const currentMinute = Math.floor(state.date.getTime() / 60_000);
      const previousMinute = Math.floor(previous.date.getTime() / 60_000);
      if (currentMinute !== previousMinute) setObserverTime(new Date(currentMinute * 60_000));
    });
  }, []);

  const horizon = useMemo(() => horizonObjects(location, observerTime), [location, observerTime]);
  const visible = horizon.filter((object) => object.visible).sort((a, b) => b.altitude - a.altitude);
  const iss = stations?.find((item) => Number(item.satrec.satnum) === ISS_NORAD_ID);
  const pass = useMemo(
    () => (iss ? nextSatellitePass(iss, location, observerTime) : null),
    [iss, location, observerTime]
  );

  if (target !== null) return null;

  const surface = light
    ? 'apple-glass-light text-slate-700'
    : 'apple-glass text-white';
  const muted = light ? 'text-slate-500' : 'text-white/45';

  const useDeviceLocation = () => {
    if (!navigator.geolocation) {
      setLocationError(t('locationUnsupported'));
      return;
    }
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        try {
          setLocation(customLocation(position));
        } catch (cause) {
          setLocationError(t('locationUnavailable', { error: cause instanceof Error ? cause.message : String(cause) }));
        }
      },
      (error) => setLocationError(t('locationUnavailable', { error: error.message })),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 }
    );
  };

  const searchStarlink = async () => {
    setStarlinkState('loading');
    setStarlinkError(null);
    try {
      const sets = useSatelliteGroups.getState();
      const items = sets.sets.starlink ?? await sets.load('starlink');
      const rises = await findNextStarlinkRises(items, location, observerTime);
      setStarlinkRises(rises);
      setStarlinkState('ready');
    } catch (cause) {
      setStarlinkState('error');
      setStarlinkError(t('starlinkSearchUnavailable', { error: cause instanceof Error ? cause.message : String(cause) }));
    }
  };

  const panelContent = (
    <>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className={`text-[10px] uppercase tracking-[0.28em] ${light ? 'text-sky-600/80' : 'text-sky-300/70'}`}>
            {t('localSky')}
          </h2>
          <p className={`mt-1 text-[10px] ${muted}`}>{t('topocentricHorizon')}</p>
        </div>
        <Crosshair className={`mt-0.5 h-4 w-4 ${light ? 'text-sky-600' : 'text-sky-200/80'}`} aria-hidden />
      </header>

      <div className="mt-4 flex gap-2">
        <select
          value={OBSERVER_PRESETS.some((preset) => preset.label === location.label) ? location.label : ''}
          onChange={(event) => {
            const preset = OBSERVER_PRESETS.find((item) => item.label === event.target.value);
            if (preset) setLocation(preset);
          }}
          aria-label={t('observationLocation')}
          className={`min-w-0 flex-1 rounded-lg border bg-transparent px-2.5 py-2 text-[11px] outline-none ${light ? 'border-slate-300 text-slate-700' : 'border-white/10 text-white/80'}`}
        >
          {location.label === 'Device location' && <option value="">{t('deviceLocation')}</option>}
          {OBSERVER_PRESETS.map((preset) => <option key={preset.label} value={preset.label}>{preset.label}</option>)}
        </select>
        <button
          type="button"
          onClick={useDeviceLocation}
          aria-label={t('useDeviceLocation')}
          title={t('useDeviceLocation')}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${light ? 'border-slate-300 text-slate-500 hover:text-sky-700' : 'border-white/10 text-white/50 hover:text-sky-100'}`}
        >
          <LocateFixed className="h-3.5 w-3.5" />
        </button>
      </div>
      {locationError && <p className={`mt-2 text-[10px] leading-relaxed ${light ? 'text-red-600' : 'text-red-300/90'}`}>{locationError}</p>}

      <div className={`mt-3 rounded-lg border px-3 py-2 ${light ? 'border-slate-200 bg-slate-50/70' : 'border-white/8 bg-white/[0.025]'}`}>
        <div className={`text-[9px] uppercase tracking-[0.18em] ${muted}`}>{t('localCivilTime')}</div>
        <time dateTime={observerTime.toISOString()} className={`mt-1 block text-[11px] tabular-nums ${light ? 'text-sky-700' : 'text-sky-200/90'}`}>
          {formatCivilTime(observerTime, language, location.timeZone)}
        </time>
        <p className={`mt-1 font-mono text-[9px] ${muted}`}>{location.timeZone} · {t('universalTime')} {formatUtcTime(observerTime, language)}</p>
      </div>

      <ul className="mt-4 space-y-2.5">
        {visible.length > 0 ? visible.slice(0, 4).map((object) => {
          const bodyId = HORIZON_NAME_TO_ID[object.name];
          const displayName = bodyId ? localizedBodyName(language, bodyId, object.name) : object.name;
          return (
            <li key={object.name} className="flex items-baseline justify-between gap-3">
              <span className="text-[12px] tracking-tight">{displayName}</span>
              <span className={`text-[10px] tabular-nums ${light ? 'text-sky-700' : 'text-sky-100/85'}`}>
                {formatAngle(object.altitude)} {language === 'tr' ? 'yük' : 'alt'} · {Math.round(object.azimuth)}° {language === 'tr' ? 'azm' : 'az'}
              </span>
            </li>
          );
        }) : <li className={`text-[11px] ${muted}`}>{t('noBrightBody')}</li>}
      </ul>

      <div className={`mt-5 border-t pt-4 ${light ? 'border-slate-200' : 'border-white/8'}`}>
        <div className={`text-[10px] uppercase tracking-[0.2em] ${muted}`}>{t('nextIssPass')}</div>
        {stationError ? (
          <p className={`mt-1 text-[11px] leading-relaxed ${light ? 'text-red-600' : 'text-red-300/90'}`}>{stationError}</p>
        ) : !stations ? (
          <p className={`mt-1 text-[11px] ${muted}`}>{t('loadingStationElements')}</p>
        ) : pass ? (
          <p className="mt-1 text-[11px] leading-relaxed">
            {t('issPass', {
              rise: formatUtcTime(pass.rise, language),
              altitude: formatAngle(pass.peakAltitude),
              set: formatUtcTime(pass.set, language)
            })}
          </p>
        ) : (
          <p className={`mt-1 text-[11px] ${muted}`}>{t('noIssPass')}</p>
        )}
        <p className={`mt-2 text-[10px] leading-relaxed ${muted}`}>{t('tlePredictionNote')}</p>
        {stationsHealth && <p className={`mt-1 text-[10px] leading-relaxed ${muted}`}>{tleHealthLabel(stationsHealth)}</p>}
      </div>

      <div className={`mt-4 border-t pt-4 ${light ? 'border-slate-200' : 'border-white/8'}`}>
        <div className="flex items-center justify-between gap-2">
          <span className={`text-[10px] uppercase tracking-[0.2em] ${muted}`}>{t('starlinkRises')}</span>
          <button
            type="button"
            onClick={() => void searchStarlink()}
            disabled={starlinkState === 'loading'}
            className={`rounded-md border px-2 py-1 text-[9px] uppercase tracking-[0.16em] transition-colors disabled:cursor-wait ${light ? 'border-slate-300 text-sky-700' : 'border-sky-300/25 text-sky-200/80'}`}
          >
            {starlinkState === 'loading' ? t('scanning') : starlink ? t('refresh') : t('find')}
          </button>
        </div>
        {starlinkState === 'idle' && <p className={`mt-2 text-[10px] leading-relaxed ${muted}`}>{t('starlinkOnDemand')}</p>}
        {starlinkError && <p className={`mt-2 text-[10px] leading-relaxed ${light ? 'text-red-600' : 'text-red-300/90'}`}>{starlinkError}</p>}
        {starlinkState === 'ready' && (
          <>
            {starlinkRises.length > 0 ? (
              <ul className="mt-2 space-y-1.5">
                {starlinkRises.map((rise) => (
                  <li key={`${rise.noradId}-${rise.rise.getTime()}`} className="flex items-baseline justify-between gap-2 text-[10px]">
                    <span className={`truncate ${light ? 'text-slate-700' : 'text-white/70'}`}>{rise.name}</span>
                    <span className={`shrink-0 tabular-nums ${light ? 'text-sky-700' : 'text-sky-100/85'}`}>{formatUtcTime(rise.rise, language)} · {formatAngle(rise.altitudeAtSample)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className={`mt-2 text-[10px] leading-relaxed ${muted}`}>{t('noStarlinkRises')}</p>}
            <p className={`mt-2 text-[10px] leading-relaxed ${muted}`}>{t('geometricRisesNote')}</p>
            {starlinkHealth && <p className={`mt-1 text-[10px] leading-relaxed ${muted}`}>{tleHealthLabel(starlinkHealth)}</p>}
          </>
        )}
      </div>
    </>
  );

  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="observer-sheet"
          className={`pointer-events-auto fixed left-3 top-[calc(env(safe-area-inset-top)+3.75rem)] z-30 flex h-10 items-center gap-2 rounded-full border px-3.5 text-[10px] uppercase tracking-[0.2em] backdrop-blur-xl ${light ? 'border-slate-300 bg-white/80 text-slate-600' : 'border-white/10 bg-black/70 text-white/70'}`}
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden />
          {t('localSky')}
          <span className={`h-1.5 w-1.5 rounded-full ${visible.length > 0 ? 'bg-sky-300' : 'bg-white/25'}`} aria-hidden />
        </button>

        {open && (
          <section
            id="observer-sheet"
            aria-label={t('localSky')}
            className={`pointer-events-auto fixed inset-x-0 bottom-[var(--system-dock)] z-40 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t p-5 backdrop-blur-xl ${surface}`}
          >
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className={`text-[10px] uppercase tracking-[0.2em] ${light ? 'text-sky-700' : 'text-sky-200/80'}`}
              >
                {t('close')}
              </button>
            </div>
            {panelContent}
          </section>
        )}
      </>
    );
  }

  return (
    <aside
      aria-label={t('localSky')}
      className={`apple-scroll pointer-events-auto fixed left-5 top-5 z-10 hidden w-60 rounded-[24px] border p-4 md:block ${surface}`}
    >
      {panelContent}
    </aside>
  );
}
