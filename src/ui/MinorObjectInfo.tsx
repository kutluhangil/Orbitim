import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Sparkles, X } from 'lucide-react';
import { COMETS, type Comet } from '../data/comets';
import { MINOR_BODIES, type MinorBody, type MinorBodyClass } from '../data/minorBodies';
import { orbitalPeriodDays, propagateElements, semiMajorAxisAU } from '../lib/ephemeris/cometOrbit';
import { auToKm, auToLightMinutes, getHeliocentric } from '../lib/ephemeris/positions';
import { useSimTime } from '../scene/useSimTime';
import { useViewSettings } from '../scene/viewSettings';
import type { SelectedMinorObject } from '../scene/minorObjectSelection';
import { lookupSmallBody, type SmallBodyLookup } from '../services/smallBody';
import { DataProvenanceBadge } from './DataProvenanceBadge';
import { useTranslation } from './i18n';

interface MinorObjectInfoProps {
  selected: SelectedMinorObject;
  onClose: () => void;
}

const CLASS_LABEL: Record<MinorBodyClass, { en: string; tr: string }> = {
  'dwarf-planet': { en: 'Dwarf planet', tr: 'Cüce gezegen' },
  asteroid: { en: 'Main-belt asteroid', tr: 'Ana kuşak asteroidi' },
  'near-earth': { en: 'Near-Earth asteroid', tr: 'Dünya’ya yakın asteroit' }
};

const COMET_NOTES_TR: Record<string, string> = {
  halley: 'Geri döndüğü kanıtlanan ilk kuyrukluyıldız; son günberi 1986’da, sonraki 2061’de.',
  encke: 'Bilinen en kısa yörüngeye sahip kuyrukluyıldız — her 3,3 yılda bir iç sistemi turlar.',
  churyumov: 'Rosetta yörüngesine girdi ve Philae 2014’te üzerine indi — bir kuyrukluyıldıza ilk iniş.',
  'hale-bopp': '1996–97’de rekor 18 ay çıplak gözle görüldü; iki bin yıldan fazla süre geri dönmeyecek.',
  neowise: 'Hale–Bopp’tan bu yana en parlak kuzey kuyrukluyıldızı; Temmuz 2020’de çıplak gözle izlendi.'
};

const MINOR_NOTES_TR: Record<string, string> = {
  vesta: 'En parlak asteroit, zaman zaman çıplak gözle seçilebilir; 2011’de Dawn tarafından ziyaret edildi.',
  pallas: '35°’lik dik yörünge eğikliği onu ana asteroit kuşağının düzleminden dışarı taşır.',
  hygiea: 'Dördüncü en büyük asteroit ve cüce gezegen adayı olabilecek kadar küresel.',
  juno: '1804’te keşfedilen ilk dört asteroitten biri.',
  eris: 'Plüton kadar kütleli ama çok daha uzak; keşfi Plüton’un gezegen tanımının değişmesine yol açtı.',
  makemake: 'Bilinen bir küçük uyduya sahip parlak Kuiper Kuşağı cüce gezegeni.',
  haumea: 'Dört saatlik dönüşüyle elipsoide uzamış, halkalı ilk Neptün-ötesi cisim.',
  apophis: '13 Nisan 2029’da jeosenkron uyduların halkasının içinden geçecek.',
  bennu: 'OSIRIS-REx 2023’te yüzeyinden aldığı örneği Dünya’ya geri getirdi.',
  eros: '2000–01’de NEAR Shoemaker tarafından yörüngesine girilen ve inilen ilk asteroit.',
  phaethon: 'İkizler (Geminid) göktaşı yağmurunun tozunu döker; Güneş’e Merkür’den daha fazla yaklaşır.',
  ryugu: 'Hayabusa2 yüzey altı örneği toplayıp 2020’de Dünya’ya ulaştırdı.',
  didymos: 'DART 2022’de uydusu Dimorphos’a çarparak gezegen savunmasının ilk testini gerçekleştirdi.'
};

export function MinorObjectInfo({ selected, onClose }: MinorObjectInfoProps) {
  const { language, t } = useTranslation();
  const light = useViewSettings((s) => s.theme === 'light');
  const [, setTick] = useState(0);
  const [sbdb, setSbdb] = useState<SmallBodyLookup | null>(null);

  const object: { kind: 'comet'; data: Comet } | { kind: 'minor'; data: MinorBody } | null = useMemo(() => {
    if (selected.kind === 'comet') {
      const found = COMETS.find((c) => c.id === selected.id);
      return found ? { kind: 'comet', data: found } : null;
    }
    const found = MINOR_BODIES.find((b) => b.id === selected.id);
    return found ? { kind: 'minor', data: found } : null;
  }, [selected]);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!object) return;
    const controller = new AbortController();
    setSbdb(null);
    const query = object.data.designation;
    void lookupSmallBody(query, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setSbdb(result);
      })
      .catch(() => {
        // Live orbital metrics remain available even if SBDB lookup fails.
      });
    return () => controller.abort();
  }, [object]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!object) return null;

  const date = useSimTime.getState().date;
  const el = object.data.elements;
  const helio = propagateElements(el, date);
  const earth = getHeliocentric('earth', date);
  const sunAU = Math.hypot(helio.x, helio.y, helio.z);
  const earthAU = Math.hypot(helio.x - earth.x, helio.y - earth.y, helio.z - earth.z);
  const lightMin = auToLightMinutes(earthAU);
  const semiMajor = semiMajorAxisAU(el);
  const aphelion = semiMajor * (1 + el.eccentricity);
  const periodYears = orbitalPeriodDays(el) / 365.25;

  const note =
    language === 'tr'
      ? object.kind === 'comet'
        ? (COMET_NOTES_TR[object.data.id] ?? object.data.note)
        : (MINOR_NOTES_TR[object.data.id] ?? object.data.note)
      : object.data.note;

  const kindLabel =
    object.kind === 'comet'
      ? language === 'tr'
        ? 'Kuyrukluyıldız'
        : 'Comet'
      : CLASS_LABEL[object.data.klass][language];

  const surface = light ? 'apple-glass-light text-slate-800' : 'apple-glass text-white';
  const muted = light ? 'text-slate-500' : 'text-white/45';
  const divider = light ? 'border-slate-200' : 'border-white/10';
  const record = sbdb?.kind === 'resolved' ? sbdb.record : null;

  return (
    <aside
      role="dialog"
      aria-label={object.data.name}
      className={`apple-scroll pointer-events-auto fixed inset-x-0 bottom-[var(--system-dock)] z-30 max-h-[54dvh] overflow-y-auto rounded-t-[26px] border-t px-4 pb-5 pt-4 md:inset-x-auto md:bottom-auto md:right-5 md:top-[5rem] md:max-h-[calc(100dvh-10.25rem)] md:w-[21.5rem] md:rounded-[26px] md:border md:p-5 ${surface}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className={`h-3.5 w-3.5 shrink-0 ${light ? 'text-sky-600' : 'text-sky-300'}`} aria-hidden />
            <span className={`truncate font-mono text-[9px] uppercase tracking-[0.2em] ${muted}`}>{kindLabel}</span>
          </div>
          <h2 className="mt-1 truncate text-2xl font-light tracking-tight">{object.data.name}</h2>
          <p className={`font-mono text-[10px] ${muted}`}>{object.data.designation}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
            light ? 'border-slate-300 text-slate-600 hover:text-slate-900' : 'border-white/12 text-white/60 hover:text-white'
          }`}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <DataProvenanceBadge kind="calculated">JPL SBDB</DataProvenanceBadge>
        {record?.neo && (
          <span className={`rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em] ${light ? 'border-amber-600/30 bg-amber-500/10 text-amber-800' : 'border-amber-300/30 bg-amber-300/10 text-amber-200'}`}>
            NEO
          </span>
        )}
        {record?.pha && (
          <span className={`rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em] ${light ? 'border-rose-600/30 bg-rose-500/10 text-rose-800' : 'border-rose-300/30 bg-rose-300/10 text-rose-200'}`}>
            PHA
          </span>
        )}
      </div>

      <p className={`mt-3 text-[12px] leading-relaxed ${light ? 'text-slate-600' : 'text-white/75'}`}>{note}</p>

      <dl className={`mt-4 space-y-1.5 border-t pt-3 text-[11px] ${divider}`}>
        <Row label={t('distanceFromSun')} value={`${sunAU.toFixed(3)} AU · ${(auToKm(sunAU) / 1e6).toFixed(1)} M km`} muted={muted} />
        <Row label={t('distanceFromEarth')} value={`${earthAU.toFixed(3)} AU`} muted={muted} />
        <Row label={t('lightTravelTime')} value={`${lightMin.toFixed(1)} ${language === 'tr' ? 'dk' : 'min'}`} muted={muted} />
        {object.kind === 'minor' && (
          <Row
            label={language === 'tr' ? 'Ortalama çap' : 'Mean diameter'}
            value={
              object.data.diameterKm >= 1
                ? `${object.data.diameterKm.toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} km`
                : `${Math.round(object.data.diameterKm * 1000)} m`
            }
            muted={muted}
          />
        )}
      </dl>

      <dl className={`mt-3 space-y-1.5 border-t pt-3 text-[11px] ${divider}`}>
        <Row
          label={language === 'tr' ? 'Yörünge dönemi' : 'Orbital period'}
          value={periodYears >= 100 ? `~${Math.round(periodYears).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} ${language === 'tr' ? 'yıl' : 'yr'}` : `${periodYears.toFixed(2)} ${language === 'tr' ? 'yıl' : 'yr'}`}
          muted={muted}
        />
        <Row label={language === 'tr' ? 'Günberi (q)' : 'Perihelion (q)'} value={`${el.perihelionAU.toFixed(3)} AU`} muted={muted} />
        <Row label={language === 'tr' ? 'Günöte (Q)' : 'Aphelion (Q)'} value={`${aphelion.toFixed(2)} AU`} muted={muted} />
        <Row label={t('eccentricity')} value={el.eccentricity.toFixed(4)} muted={muted} />
        <Row label={t('inclination')} value={`${el.inclinationDeg.toFixed(2)}°`} muted={muted} />
        {record?.orbitClass && (
          <Row label={language === 'tr' ? 'Yörünge sınıfı' : 'Orbit class'} value={record.orbitClass} muted={muted} />
        )}
        {record?.earthMoidAu !== null && record?.earthMoidAu !== undefined && (
          <Row label={language === 'tr' ? 'Dünya MOID' : 'Earth MOID'} value={`${record.earthMoidAu.toFixed(4)} AU`} muted={muted} />
        )}
        {record?.rotationHours !== null && record?.rotationHours !== undefined && (
          <Row
            label={language === 'tr' ? 'Dönüş süresi' : 'Rotation'}
            value={`${record.rotationHours.toFixed(2)} ${language === 'tr' ? 'sa' : 'h'}`}
            muted={muted}
          />
        )}
      </dl>

      {record && (
        <a
          href={`https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(record.designation)}`}
          target="_blank"
          rel="noreferrer"
          className={`mt-4 flex items-center justify-between rounded-xl border px-3 py-2 text-[10px] uppercase tracking-[0.14em] transition-colors ${
            light ? 'border-slate-300 text-sky-700 hover:bg-slate-100' : 'border-sky-300/25 bg-sky-300/[0.08] text-sky-100 hover:bg-sky-300/[0.15]'
          }`}
        >
          <span>{language === 'tr' ? 'JPL SBDB kaydını aç' : 'Open JPL SBDB record'}</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </a>
      )}
    </aside>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={`text-[10px] uppercase tracking-[0.12em] ${muted}`}>{label}</dt>
      <dd className="text-right font-mono tabular-nums">{value}</dd>
    </div>
  );
}
