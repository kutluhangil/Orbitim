import { useEffect, useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { eventNarrative, moonPhaseNow, upcomingEvents, type SkyEvent } from '../lib/ephemeris/events';
import { sonifySkyEvent, type SonificationResult } from '../lib/audio/sonification';
import { useFlight } from '../flight/useFlight';
import { visitSkyEvent } from '../flight/visitSkyEvent';
import { SPACECRAFT } from '../data/spacecraft';
import { useSimTime } from '../scene/useSimTime';
import { useViewSettings } from '../scene/viewSettings';
import { fetchNearApproaches, type NearApproach } from '../services/nearApproaches';
import { useSpacecraftState } from '../scene/spacecraftState';
import { DataProvenanceBadge } from './DataProvenanceBadge';
import { localizedBodyName, type AppLanguage, useTranslation } from './i18n';

const MOON_PHASES_TR = [
  'Yeni Ay',
  'Hilal (Büyüyen)',
  'İlk Dördün',
  'Şişkin Ay (Büyüyen)',
  'Dolunay',
  'Şişkin Ay (Küçülen)',
  'Son Dördün',
  'Hilal (Küçülen)'
] as const;

const ECLIPSE_KIND_TR: Record<string, string> = {
  total: 'Tam',
  partial: 'Parçalı',
  annular: 'Halkalı',
  penumbral: 'Yarı gölgeli'
};

function localizedEventCopy(event: SkyEvent, language: AppLanguage): { label: string; detail: string; narrative: string } {
  if (language !== 'tr') {
    return { label: event.label, detail: event.detail, narrative: eventNarrative(event) };
  }
  switch (event.id) {
    case 'full':
      return {
        label: 'Dolunay',
        detail: 'Ay tamamen aydınlık',
        narrative: 'Dünya, Güneş ile Ay arasındadır; Ay’ın görünen yüzü doğrudan güneş ışığı alır.'
      };
    case 'new':
      return {
        label: 'Yeni Ay',
        detail: 'Ay, Güneş ile Dünya arasında',
        narrative: 'Ay Güneş doğrultusuna yakındır; aydınlanan yarımküresi Dünya’nın tersine bakar.'
      };
    case 'solar': {
      const kind = ECLIPSE_KIND_TR[(event.meta?.eclipseKind ?? '').toLowerCase()] ?? event.meta?.eclipseKind ?? '';
      return {
        label: 'Güneş tutulması',
        detail: `${kind ? `${kind}, ` : ''}Dünya üzerinde bir kuşakta`,
        narrative: 'Zirve anında Ay’ın gölge geometrisi Dünya ile hizalanır. Görünürlük konuma bağlıdır.'
      };
    }
    case 'lunar': {
      const kind = ECLIPSE_KIND_TR[(event.meta?.eclipseKind ?? '').toLowerCase()] ?? event.detail;
      return {
        label: 'Ay tutulması',
        detail: kind,
        narrative: 'Ay, Dünya’nın gölgesinden geçer; görünüm tam gölge (umbra) geçişine bağlıdır.'
      };
    }
    case 'galilean-shadow': {
      const moonName = event.meta?.transitBodyId
        ? localizedBodyName('tr', event.meta.transitBodyId, event.meta.transitBodyId)
        : 'Galilean uydu';
      return {
        label: `Jüpiter üzerinde ${moonName} gölgesi`,
        detail: 'Galilean tam gölge geçişi',
        narrative: 'Uydu, Güneş ile Jüpiter arasından geçerek Jüpiter bulut kuşakları üzerinde keskin bir tam gölge noktası oluşturur.'
      };
    }
    case 'transit': {
      const bodyName = event.meta?.transitBodyId
        ? localizedBodyName('tr', event.meta.transitBodyId, event.meta.transitBodyId)
        : 'Gezegen';
      return {
        label: `${bodyName} geçişi`,
        detail: 'Güneş diskinin önünden',
        narrative: 'Gezegen Güneş’in görünür diskinden geçer. Her gözlem için güvenli güneş filtresi gerekir.'
      };
    }
    case 'conjunction': {
      const pair = event.meta?.conjunctionPair;
      const label = pair
        ? `${localizedBodyName('tr', pair[0], pair[0])} ve ${localizedBodyName('tr', pair[1], pair[1])}`
        : event.label;
      const sep = event.meta?.separationDeg !== undefined ? `${event.meta.separationDeg.toFixed(1)}°` : '';
      return {
        label,
        detail: sep ? `kavuşumda, ${sep} ayrıklık` : 'kavuşumda',
        narrative: 'İki gezegen Dünya’dan bakıldığında neredeyse aynı ekliptik boylamda görünür; uzayda hâlâ çok uzaktırlar.'
      };
    }
    default:
      return { label: event.label, detail: event.detail, narrative: eventNarrative(event) };
  }
}

function formatWhen(
  date: Date,
  now: Date,
  language: AppLanguage,
  t: ReturnType<typeof useTranslation>['t']
): { rel: string; abs: string } {
  const days = Math.round((date.getTime() - now.getTime()) / 86400000);
  let rel: string;
  if (days <= 0) rel = t('imminent');
  else if (days === 1) rel = t('tomorrow');
  else if (days < 45) rel = t('inDays', { count: days });
  else if (days < 730) rel = t('inMonths', { count: Math.max(1, Math.round(days / 30.44)) });
  else rel = t('inYears', { count: (days / 365.25).toFixed(1) });
  const abs = date.toLocaleDateString(language === 'tr' ? 'tr-TR' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
  return { rel, abs };
}

export function EventsPanel() {
  const target = useFlight((s) => s.target);
  const light = useViewSettings((s) => s.theme === 'light');
  const [, setTick] = useState(0);
  const [approachState, setApproachState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [approaches, setApproaches] = useState<NearApproach[]>([]);
  const [approachSource, setApproachSource] = useState<string | null>(null);
  const [approachError, setApproachError] = useState<string | null>(null);
  const [sonifyingId, setSonifyingId] = useState<string | null>(null);
  const [sonificationInfo, setSonificationInfo] = useState<SonificationResult | null>(null);
  const horizonsStatus = useSpacecraftState((state) => state.status);
  const horizonsCount = useSpacecraftState((state) => Object.keys(state.states).length);
  const horizonsUpdatedAt = useSpacecraftState((state) => state.updatedAt);
  const horizonsError = useSpacecraftState((state) => state.error);
  const refreshHorizons = useSpacecraftState((state) => state.refresh);
  const { language, t } = useTranslation();

  useEffect(() => {
    if (target !== null) return;
    const timer = window.setInterval(() => setTick((tick) => tick + 1), 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  const now = useSimTime.getState().date;
  const moon = moonPhaseNow(now);
  const hourBucket = Math.floor(now.getTime() / 3600000);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const events = useMemo(() => upcomingEvents(now), [hourBucket]);

  if (target !== null) return null;

  const surface = light ? 'apple-glass-light text-slate-700' : 'apple-glass text-white';
  const muted = light ? 'text-slate-500' : 'text-white/45';

  const loadApproaches = async () => {
    setApproachState('loading');
    setApproachError(null);
    try {
      const result = await fetchNearApproaches();
      setApproaches(result.approaches);
      setApproachSource(`${result.source}${result.version ? ` · v${result.version}` : ''}`);
      setApproachState('ready');
    } catch (cause) {
      setApproachState('error');
      setApproachError(t('nearApproachUnavailable', { error: cause instanceof Error ? cause.message : String(cause) }));
    }
  };

  const refreshLiveVectors = () => {
    void refreshHorizons(useSimTime.getState().date).catch((cause) => {
      console.error('JPL Horizons manual refresh failed.', cause);
    });
  };

  const visitEvent = (event: SkyEvent) => {
    visitSkyEvent(event);
  };

  const listenEvent = async (event: SkyEvent) => {
    if (sonifyingId) return;
    setSonifyingId(event.id);
    try {
      const result = await sonifySkyEvent(event, useSimTime.getState().date);
      setSonificationInfo(result);
    } catch (cause) {
      console.warn('Event sonification unavailable.', cause);
    } finally {
      setSonifyingId(null);
    }
  };

  const moonName = language === 'tr' ? (MOON_PHASES_TR[moon.index] ?? moon.name) : moon.name;

  return (
    <aside
      className={`apple-scroll pointer-events-auto fixed inset-x-0 bottom-[var(--system-dock)] z-10 hidden max-h-[46dvh] overflow-y-auto rounded-t-[26px] border-t px-4 pb-5 pt-4 [@media(min-height:560px)]:block md:inset-x-auto md:bottom-auto md:right-5 md:top-[5rem] md:max-h-[calc(100dvh-10.25rem)] md:w-[20.5rem] md:translate-y-0 md:rounded-[26px] md:border md:p-5 ${surface}`}
    >
      <header className="flex items-start justify-between gap-3">
        <h2 className={`text-[10px] uppercase tracking-[0.28em] ${light ? 'text-sky-600/80' : 'text-sky-300/70'}`}>
          {t('skyRightNow')}
        </h2>
        <DataProvenanceBadge kind="calculated">{language === 'tr' ? 'Efemeris' : 'Ephemeris'}</DataProvenanceBadge>
      </header>

      <div className="mt-4 flex items-center gap-3">
        <span className="text-3xl leading-none" aria-hidden>{moon.glyph}</span>
        <div>
          <div className="text-[15px] font-light tracking-tight">{moonName}</div>
          <div className={`text-[11px] ${muted}`}>
            {(moon.illum * 100).toFixed(0)}% {t('lit')} · {moon.waxing ? t('waxing') : t('waning')}
          </div>
        </div>
      </div>

      <h3 className={`mb-1 mt-6 text-[10px] uppercase tracking-[0.22em] ${light ? 'text-slate-400' : 'text-white/30'}`}>
        {t('comingUp')}
      </h3>
      <ul className="space-y-3">
        {events.map((event) => {
          const when = formatWhen(event.date, now, language, t);
          const copy = localizedEventCopy(event, language);
          return (
            <li key={event.id} className="flex items-baseline justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] tracking-tight">{copy.label}</div>
                <div className={`truncate text-[11px] leading-snug ${muted}`}>{copy.detail}</div>
                <p className={`mt-1 text-[10px] leading-snug ${muted}`}>{copy.narrative}</p>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => visitEvent(event)}
                    className={`text-[9px] uppercase tracking-[0.16em] ${light ? 'text-sky-700 hover:text-sky-900' : 'text-sky-200/80 hover:text-white'}`}
                  >
                    {t('visitEventShort')}
                  </button>
                  <button
                    type="button"
                    disabled={sonifyingId !== null}
                    onClick={() => void listenEvent(event)}
                    aria-label={`${t('listenEvent')}: ${copy.label}`}
                    className={`inline-flex items-center gap-1 text-[9px] uppercase tracking-[0.14em] disabled:opacity-45 ${
                      light ? 'text-slate-500 hover:text-sky-700' : 'text-white/50 hover:text-sky-200'
                    }`}
                  >
                    <Volume2 className="h-3 w-3" aria-hidden />
                    {t('listenEvent')}
                  </button>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className={`text-[11px] tabular-nums ${light ? 'text-sky-600' : 'text-sky-200/80'}`}>{when.rel}</div>
                <div className={`text-[10px] tabular-nums ${muted}`}>{when.abs}</div>
              </div>
            </li>
          );
        })}
      </ul>
      {sonificationInfo && (
        <p className={`mt-2.5 text-[10px] leading-relaxed ${light ? 'text-sky-700' : 'text-sky-200/75'}`}>
          {t('sonificationNote', { hz: Math.round(sonificationInfo.pitchHz), pulses: sonificationInfo.pulses })}
        </p>
      )}
      <p className={`mt-3 text-[10px] leading-relaxed ${muted}`}>{t('eventGeometryNote')}</p>

      <div className={`mt-6 border-t pt-4 ${light ? 'border-slate-200' : 'border-white/8'}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className={`text-[10px] uppercase tracking-[0.22em] ${light ? 'text-slate-400' : 'text-white/30'}`}>{t('jplTrajectories')}</h3>
            <div className="mt-1"><DataProvenanceBadge kind="calculated">Horizons</DataProvenanceBadge></div>
          </div>
          <button type="button" onClick={refreshLiveVectors} disabled={horizonsStatus === 'loading'} className={`rounded-md border px-2 py-1 text-[9px] uppercase tracking-[0.16em] disabled:cursor-wait ${light ? 'border-slate-300 text-sky-700' : 'border-sky-300/25 text-sky-200/80'}`}>
            {horizonsStatus === 'loading' ? t('loading') : t('refresh')}
          </button>
        </div>
        {horizonsStatus === 'ready' && horizonsUpdatedAt && <p className={`mt-2 text-[10px] leading-relaxed ${muted}`}>{t('vectorsFetched', { count: horizonsCount || SPACECRAFT.length, time: horizonsUpdatedAt.toLocaleTimeString(language === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) })}</p>}
        {horizonsStatus === 'idle' && <p className={`mt-2 text-[10px] leading-relaxed ${muted}`}>{t('requestingLiveVectors')}</p>}
        {horizonsError && <p className={`mt-2 text-[10px] leading-relaxed ${light ? 'text-red-600' : 'text-red-300/90'}`}>{horizonsError}</p>}
        <p className={`mt-1 text-[10px] leading-relaxed ${muted}`}>{t('referenceTrajectory')}</p>
      </div>

      <div className={`mt-5 border-t pt-4 ${light ? 'border-slate-200' : 'border-white/8'}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className={`text-[10px] uppercase tracking-[0.22em] ${light ? 'text-slate-400' : 'text-white/30'}`}>{t('nearEarthApproaches')}</h3>
            <div className="mt-1"><DataProvenanceBadge kind="calculated">CNEOS</DataProvenanceBadge></div>
          </div>
          <button type="button" onClick={() => void loadApproaches()} disabled={approachState === 'loading'} className={`rounded-md border px-2 py-1 text-[9px] uppercase tracking-[0.16em] disabled:cursor-wait ${light ? 'border-slate-300 text-sky-700' : 'border-sky-300/25 text-sky-200/80'}`}>
            {approachState === 'loading' ? t('loading') : approachState === 'ready' ? t('refresh') : t('load')}
          </button>
        </div>
        {approachState === 'idle' && <p className={`mt-2 text-[10px] leading-relaxed ${muted}`}>{t('approachesOnDemand')}</p>}
        {approachError && <p className={`mt-2 text-[10px] leading-relaxed ${light ? 'text-red-600' : 'text-red-300/90'}`}>{approachError}</p>}
        {approachState === 'ready' && (
          <>
            <ul className="mt-2 space-y-1.5">
              {approaches.map((approach) => (
                <li key={`${approach.name}-${approach.at}`} className="flex items-baseline justify-between gap-2 text-[10px]">
                  <span className={`min-w-0 truncate ${light ? 'text-slate-700' : 'text-white/70'}`}>{approach.name}</span>
                  <span className={`shrink-0 tabular-nums ${light ? 'text-sky-700' : 'text-sky-100/85'}`}>{approach.distanceAu.toFixed(3)} AU · {approach.velocityKmS.toFixed(1)} km/s</span>
                </li>
              ))}
            </ul>
            {approaches.length === 0 && <p className={`mt-2 text-[10px] ${muted}`}>{t('noMatchingApproaches')}</p>}
            {approachSource && <p className={`mt-2 text-[10px] leading-relaxed ${muted}`}>{approachSource} · {t('timesTdb')}.</p>}
          </>
        )}
      </div>

      <p className={`mt-6 text-[10px] leading-relaxed ${light ? 'text-slate-400' : 'text-white/25'}`}>
        {t('eventSourceNote')}
      </p>
    </aside>
  );
}
