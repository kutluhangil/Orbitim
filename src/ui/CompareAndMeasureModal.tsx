import { ArrowLeftRight, Compass, Ruler, Scale, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_BODIES, getBodyRecord, type BodyId } from '../lib/ephemeris/bodies';
import {
  compareBodySizes,
  formatTravelDuration,
  measurePairSeparation,
  type MeasureTarget,
  type TravelBenchmark
} from '../lib/ephemeris/measure';
import { getBodyFacts } from '../data/bodyFacts';
import { SPACECRAFT } from '../data/spacecraft';
import { useFlight } from '../flight/useFlight';
import { useSimTime } from '../scene/useSimTime';
import { useSpacecraftState } from '../scene/spacecraftState';
import { useSpacecraftSelection } from '../scene/spacecraftSelection';
import { useMinorObjectSelection } from '../scene/minorObjectSelection';
import { useSatelliteSelection } from '../scene/satelliteSelection';
import { BodyDisc } from './BodyDisc';
import { localizedBodyKind, localizedBodyName, useTranslation, type AppLanguage } from './i18n';

export type CompareModalTab = 'compare' | 'ruler';

interface CompareAndMeasureModalProps {
  initialTab?: CompareModalTab;
  initialBodyA?: BodyId;
  onClose: () => void;
}

const SIZE_PRESETS: ReadonlyArray<{ a: BodyId; b: BodyId }> = [
  { a: 'sun', b: 'earth' },
  { a: 'jupiter', b: 'earth' },
  { a: 'earth', b: 'moon' },
  { a: 'earth', b: 'mars' },
  { a: 'titan', b: 'mercury' },
  { a: 'saturn', b: 'uranus' }
];

const RULER_PRESETS: ReadonlyArray<{ a: MeasureTarget; b: MeasureTarget; labelEn: string; labelTr: string }> = [
  { a: { kind: 'body', id: 'earth' }, b: { kind: 'body', id: 'mars' }, labelEn: 'Earth ↔ Mars', labelTr: 'Dünya ↔ Mars' },
  { a: { kind: 'body', id: 'earth' }, b: { kind: 'body', id: 'moon' }, labelEn: 'Earth ↔ Moon', labelTr: 'Dünya ↔ Ay' },
  { a: { kind: 'body', id: 'earth' }, b: { kind: 'spacecraft', id: 'voyager1' }, labelEn: 'Earth ↔ Voyager 1', labelTr: 'Dünya ↔ Voyager 1' },
  { a: { kind: 'body', id: 'sun' }, b: { kind: 'spacecraft', id: 'parker' }, labelEn: 'Sun ↔ Parker', labelTr: 'Güneş ↔ Parker' },
  { a: { kind: 'body', id: 'earth' }, b: { kind: 'spacecraft', id: 'jwst' }, labelEn: 'Earth ↔ JWST', labelTr: 'Dünya ↔ JWST' },
  { a: { kind: 'body', id: 'jupiter' }, b: { kind: 'body', id: 'saturn' }, labelEn: 'Jupiter ↔ Saturn', labelTr: 'Jüpiter ↔ Satürn' }
];

function encodeMeasureTarget(target: MeasureTarget): string {
  return `${target.kind}:${target.id}`;
}

function decodeMeasureTarget(value: string): MeasureTarget {
  const [kind, id] = value.split(':');
  if (kind === 'spacecraft') return { kind: 'spacecraft', id };
  return { kind: 'body', id: id as BodyId };
}

function formatRatio(value: number, language: AppLanguage): string {
  const locale = language === 'tr' ? 'tr-TR' : 'en-US';
  if (value >= 1000) return `${Math.round(value).toLocaleString(locale)}×`;
  if (value >= 10) return `${value.toLocaleString(locale, { maximumFractionDigits: 1 })}×`;
  return `${value.toLocaleString(locale, { maximumFractionDigits: 2 })}×`;
}

function formatKmCompact(km: number, language: AppLanguage): string {
  const locale = language === 'tr' ? 'tr-TR' : 'en-US';
  if (km >= 1e9) return `${(km / 1e9).toLocaleString(locale, { maximumFractionDigits: 3 })} ${language === 'tr' ? 'milyar km' : 'billion km'}`;
  if (km >= 1e6) return `${(km / 1e6).toLocaleString(locale, { maximumFractionDigits: 2 })} ${language === 'tr' ? 'milyon km' : 'million km'}`;
  return `${Math.round(km).toLocaleString(locale)} km`;
}

function benchmarkCopy(id: TravelBenchmark['id'], language: AppLanguage): { label: string; speed: string } {
  const tr = language === 'tr';
  switch (id) {
    case 'light':
      return { label: tr ? 'Işık / Radyo sinyali (c)' : 'Light / Radio signal (c)', speed: '299 792 km/s' };
    case 'parker':
      return { label: tr ? 'Parker Solar Probe (enberi zirvesi)' : 'Parker Solar Probe (perihelion peak)', speed: '191.7 km/s' };
    case 'voyager1':
      return { label: tr ? 'Voyager 1 (yıldızlararası seyir)' : 'Voyager 1 (interstellar cruise)', speed: '16.99 km/s' };
    case 'apollo':
      return { label: tr ? 'Apollo Ay geçiş hızı' : 'Apollo translunar speed', speed: '10.8 km/s' };
    case 'airliner':
      return { label: tr ? 'Yolcu uçağı' : 'Commercial airliner', speed: '900 km/h' };
  }
}

function measureTargetName(target: MeasureTarget, language: AppLanguage): string {
  if (target.kind === 'body') {
    const record = getBodyRecord(target.id);
    return localizedBodyName(language, target.id, record.name);
  }
  return SPACECRAFT.find((c) => c.id === target.id)?.name ?? target.id;
}

/**
 * Unified Apple Liquid Glass scientific instrument for true 1:1 physical size
 * comparisons across all 30 worlds and live instantaneous 3D distance / travel
 * time measurement between any pair of worlds or deep-space craft.
 */
export function CompareAndMeasureModal({
  initialTab = 'compare',
  initialBodyA = 'earth',
  onClose
}: CompareAndMeasureModalProps) {
  const { language, t } = useTranslation();
  const [tab, setTab] = useState<CompareModalTab>(initialTab);
  const [bodyA, setBodyA] = useState<BodyId>(initialBodyA);
  const [bodyB, setBodyB] = useState<BodyId>(initialBodyA === 'jupiter' ? 'earth' : initialBodyA === 'earth' ? 'jupiter' : 'earth');
  const [fromTarget, setFromTarget] = useState<MeasureTarget>({ kind: 'body', id: initialBodyA });
  const [toTarget, setToTarget] = useState<MeasureTarget>(
    initialBodyA === 'earth' ? { kind: 'body', id: 'mars' } : { kind: 'body', id: 'earth' }
  );
  const [, setTick] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const liveSpacecraft = useSpacecraftState((state) => state.states);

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
    if (tab !== 'ruler') return;
    const timer = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, [tab]);

  const recordA = getBodyRecord(bodyA);
  const recordB = getBodyRecord(bodyB);
  const factsA = getBodyFacts(bodyA, language);
  const factsB = getBodyFacts(bodyB, language);
  const comparison = useMemo(() => compareBodySizes(bodyA, bodyB), [bodyA, bodyB]);

  const maxRadius = Math.max(recordA.radiusKm, recordB.radiusKm);
  const minRadius = Math.min(recordA.radiusKm, recordB.radiusKm);
  const ratioMaxOverMin = maxRadius / minRadius;
  const maxPx = 196;
  const diameterA = Math.max(2.5, Math.round((recordA.radiusKm / maxRadius) * maxPx * 10) / 10);
  const diameterB = Math.max(2.5, Math.round((recordB.radiusKm / maxRadius) * maxPx * 10) / 10);
  const showLoupe = ratioMaxOverMin > 16;
  const smallerId: BodyId = recordA.radiusKm <= recordB.radiusKm ? bodyA : bodyB;

  const simDate = useSimTime.getState().date;
  const measurement = measurePairSeparation(fromTarget, toTarget, simDate, liveSpacecraft);

  const flyToBody = (id: BodyId) => {
    useSatelliteSelection.getState().clear();
    useSpacecraftSelection.getState().clear();
    useMinorObjectSelection.getState().clear();
    useFlight.getState().flyTo(id);
    onClose();
  };

  const nameA = localizedBodyName(language, bodyA, recordA.name);
  const nameB = localizedBodyName(language, bodyB, recordB.name);
  const largerName = recordA.radiusKm >= recordB.radiusKm ? nameA : nameB;
  const smallerName = recordA.radiusKm >= recordB.radiusKm ? nameB : nameA;

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label={t('compareAndMeasure')}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="apple-scroll pointer-events-auto fixed inset-0 z-[75] overflow-y-auto bg-slate-950/65 px-3 py-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-2xl sm:px-6 sm:py-8"
    >
      <div className="apple-glass glass-modal-in relative mx-auto max-w-4xl rounded-[2rem] border p-5 text-white sm:p-7">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.24em] text-sky-200/75">{t('scaleInstrumentEyebrow')}</p>
            <h2 className="mt-1.5 text-2xl font-light tracking-[-0.03em] text-white sm:text-3xl">{t('compareAndMeasure')}</h2>
          </div>

          <div className="flex items-center gap-2.5">
            <div role="tablist" aria-label={t('compareAndMeasure')} className="apple-glass-sub flex rounded-full p-1">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'compare'}
                onClick={() => setTab('compare')}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-medium tracking-wide transition-colors ${
                  tab === 'compare' ? 'bg-white/[0.18] text-white' : 'text-white/55 hover:text-white/90'
                }`}
              >
                <Scale className="h-3.5 w-3.5" aria-hidden />
                {t('sizeComparator')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'ruler'}
                onClick={() => setTab('ruler')}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-medium tracking-wide transition-colors ${
                  tab === 'ruler' ? 'bg-white/[0.18] text-white' : 'text-white/55 hover:text-white/90'
                }`}
              >
                <Ruler className="h-3.5 w-3.5" aria-hidden />
                {t('distanceRuler')}
              </button>
            </div>

            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label={t('close')}
              className="apple-glass-pill flex h-9 w-9 items-center justify-center rounded-full border text-white/70 transition-colors hover:border-sky-300/45 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </header>

        {tab === 'compare' ? (
          <div className="mt-5 space-y-5">
            {/* Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {SIZE_PRESETS.map((preset) => {
                const active = bodyA === preset.a && bodyB === preset.b;
                return (
                  <button
                    key={`${preset.a}-${preset.b}`}
                    type="button"
                    onClick={() => {
                      setBodyA(preset.a);
                      setBodyB(preset.b);
                    }}
                    className={`rounded-full border px-3 py-1 text-[10.5px] transition-colors ${
                      active
                        ? 'border-sky-300/45 bg-sky-300/18 text-sky-100'
                        : 'border-white/10 bg-white/[0.04] text-white/65 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {localizedBodyName(language, preset.a, getBodyRecord(preset.a).name)} ↔{' '}
                    {localizedBodyName(language, preset.b, getBodyRecord(preset.b).name)}
                  </button>
                );
              })}
            </div>

            {/* Selectors */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2.5">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.18em] text-white/45">{t('firstWorld')}</span>
                <select
                  value={bodyA}
                  onChange={(e) => setBodyA(e.target.value as BodyId)}
                  aria-label={t('firstWorld')}
                  className="h-10 w-full rounded-xl border border-white/15 bg-black/55 px-3 text-[13px] text-white outline-none focus:border-sky-300/55"
                >
                  {ALL_BODIES.map((b) => (
                    <option key={b.id} value={b.id} className="bg-slate-950 text-white">
                      {localizedBodyName(language, b.id, b.name)} ({Math.round(b.radiusKm).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} km)
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => {
                  setBodyA(bodyB);
                  setBodyB(bodyA);
                }}
                aria-label={t('swapSelection')}
                title={t('swapSelection')}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-white/70 transition-colors hover:border-sky-300/45 hover:text-white"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden />
              </button>

              <label className="block">
                <span className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.18em] text-white/45">{t('secondWorld')}</span>
                <select
                  value={bodyB}
                  onChange={(e) => setBodyB(e.target.value as BodyId)}
                  aria-label={t('secondWorld')}
                  className="h-10 w-full rounded-xl border border-white/15 bg-black/55 px-3 text-[13px] text-white outline-none focus:border-sky-300/55"
                >
                  {ALL_BODIES.map((b) => (
                    <option key={b.id} value={b.id} className="bg-slate-950 text-white">
                      {localizedBodyName(language, b.id, b.name)} ({Math.round(b.radiusKm).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} km)
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* True 1:1 visual scale stage */}
            <div className="relative overflow-hidden rounded-[1.5rem] border border-white/10 bg-black/75 px-4 py-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/55">
                <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.16em] text-sky-200/80">
                  <Sparkles className="h-3 w-3" aria-hidden />
                  {t('trueEquatorialScale')}
                </span>
                <span className="tabular-nums text-white/75">
                  {bodyA === bodyB
                    ? '1 : 1'
                    : `${largerName} = ${formatRatio(ratioMaxOverMin, language)} ${smallerName} · ${formatRatio(Math.pow(ratioMaxOverMin, 3), language)} ${t('volume')}`}
                </span>
              </div>

              <div className="flex min-h-[224px] items-center justify-center gap-8 sm:gap-14">
                <div className="flex flex-col items-center gap-3">
                  <div className="flex h-[204px] items-center justify-center">
                    <div style={{ width: `${diameterA}px`, height: `${diameterA}px` }} className="flex items-center justify-center">
                      <BodyDisc id={bodyA} rotating className="h-full w-full" />
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-[13px] font-medium text-white">{nameA}</div>
                    <div className="font-mono text-[10px] tabular-nums text-white/50">
                      R = {Math.round(recordA.radiusKm).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} km
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-center gap-3">
                  <div className="flex h-[204px] items-center justify-center">
                    <div style={{ width: `${diameterB}px`, height: `${diameterB}px` }} className="flex items-center justify-center">
                      <BodyDisc id={bodyB} rotating className="h-full w-full" />
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-[13px] font-medium text-white">{nameB}</div>
                    <div className="font-mono text-[10px] tabular-nums text-white/50">
                      R = {Math.round(recordB.radiusKm).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} km
                    </div>
                  </div>
                </div>
              </div>

              {showLoupe && (
                <div className="mt-4 flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-[11px] text-white/75">
                  <BodyDisc id={smallerId} rotating className="h-8 w-8" />
                  <span>
                    {t('loupeNote', {
                      smaller: smallerName,
                      ratio: formatRatio(ratioMaxOverMin, language),
                      larger: largerName
                    })}
                  </span>
                </div>
              )}
            </div>

            {/* Comparative physical table */}
            <div className="apple-glass-sub overflow-hidden rounded-2xl">
              <div className="grid grid-cols-[1fr_1fr_1fr] border-b border-white/10 px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.16em] text-white/45">
                <span>{t('property')}</span>
                <span className="text-sky-200">{nameA}</span>
                <span className="text-amber-200">{nameB}</span>
              </div>
              <dl className="divide-y divide-white/[0.06] text-[12px]">
                {[
                  [t('equatorialRadius'), `${Math.round(recordA.radiusKm).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} km`, `${Math.round(recordB.radiusKm).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} km`],
                  [t('radiusRatio'), '1.00×', formatRatio(1 / comparison.radiusRatio, language)],
                  [t('mass'), factsA.massKg, factsB.massKg],
                  [t('surfaceGravity'), factsA.gravity, factsB.gravity],
                  [t('meanTemperature'), factsA.meanTemp, factsB.meanTemp],
                  [t('axialTilt'), `${recordA.axialTiltDeg}°`, `${recordB.axialTiltDeg}°`],
                  [t('dayLength'), factsA.dayLength, factsB.dayLength],
                  [t('orbitalPeriod'), factsA.yearLength ?? '—', factsB.yearLength ?? '—'],
                  [t('knownMoons'), factsA.moons === null ? '—' : String(factsA.moons), factsB.moons === null ? '—' : String(factsB.moons)]
                ].map(([label, valA, valB]) => (
                  <div key={label} className="grid grid-cols-[1fr_1fr_1fr] gap-2 px-4 py-2">
                    <dt className="text-white/50">{label}</dt>
                    <dd className="tabular-nums text-white/90">{valA}</dd>
                    <dd className="tabular-nums text-white/90">{valB}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => flyToBody(bodyA)}
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/30 bg-sky-300/12 px-4 py-2 text-[11px] font-medium text-sky-100 transition-colors hover:bg-sky-300/22"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden />
                {t('visitBody', { body: nameA })}
              </button>
              <button
                type="button"
                onClick={() => flyToBody(bodyB)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-[11px] font-medium text-white/90 transition-colors hover:bg-white/[0.14]"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden />
                {t('visitBody', { body: nameB })}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Ruler presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {RULER_PRESETS.map((preset) => {
                const active =
                  encodeMeasureTarget(fromTarget) === encodeMeasureTarget(preset.a) &&
                  encodeMeasureTarget(toTarget) === encodeMeasureTarget(preset.b);
                return (
                  <button
                    key={preset.labelEn}
                    type="button"
                    onClick={() => {
                      setFromTarget(preset.a);
                      setToTarget(preset.b);
                    }}
                    className={`rounded-full border px-3 py-1 text-[10.5px] transition-colors ${
                      active
                        ? 'border-sky-300/45 bg-sky-300/18 text-sky-100'
                        : 'border-white/10 bg-white/[0.04] text-white/65 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {language === 'tr' ? preset.labelTr : preset.labelEn}
                  </button>
                );
              })}
            </div>

            {/* Origin & Destination selectors */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2.5">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.18em] text-white/45">{t('originObject')}</span>
                <select
                  value={encodeMeasureTarget(fromTarget)}
                  onChange={(e) => setFromTarget(decodeMeasureTarget(e.target.value))}
                  aria-label={t('originObject')}
                  className="h-10 w-full rounded-xl border border-white/15 bg-black/55 px-3 text-[13px] text-white outline-none focus:border-sky-300/55"
                >
                  <optgroup label={t('solarSystem')} className="bg-slate-950 text-white">
                    {ALL_BODIES.map((b) => (
                      <option key={`body:${b.id}`} value={`body:${b.id}`} className="bg-slate-950 text-white">
                        {localizedBodyName(language, b.id, b.name)} · {localizedBodyKind(language, b.kind)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t('deepSpaceCraft')} className="bg-slate-950 text-white">
                    {SPACECRAFT.map((c) => (
                      <option key={`spacecraft:${c.id}`} value={`spacecraft:${c.id}`} className="bg-slate-950 text-white">
                        {c.name} ({c.agency})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>

              <button
                type="button"
                onClick={() => {
                  setFromTarget(toTarget);
                  setToTarget(fromTarget);
                }}
                aria-label={t('swapSelection')}
                title={t('swapSelection')}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-white/70 transition-colors hover:border-sky-300/45 hover:text-white"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden />
              </button>

              <label className="block">
                <span className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.18em] text-white/45">{t('destinationObject')}</span>
                <select
                  value={encodeMeasureTarget(toTarget)}
                  onChange={(e) => setToTarget(decodeMeasureTarget(e.target.value))}
                  aria-label={t('destinationObject')}
                  className="h-10 w-full rounded-xl border border-white/15 bg-black/55 px-3 text-[13px] text-white outline-none focus:border-sky-300/55"
                >
                  <optgroup label={t('solarSystem')} className="bg-slate-950 text-white">
                    {ALL_BODIES.map((b) => (
                      <option key={`body:${b.id}`} value={`body:${b.id}`} className="bg-slate-950 text-white">
                        {localizedBodyName(language, b.id, b.name)} · {localizedBodyKind(language, b.kind)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t('deepSpaceCraft')} className="bg-slate-950 text-white">
                    {SPACECRAFT.map((c) => (
                      <option key={`spacecraft:${c.id}`} value={`spacecraft:${c.id}`} className="bg-slate-950 text-white">
                        {c.name} ({c.agency})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
            </div>

            {/* Instantaneous live readout */}
            <div className="rounded-[1.5rem] border border-white/10 bg-black/65 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-[13px] text-white/80">
                  {measureTargetName(fromTarget, language)} <span className="text-sky-300/75">↔</span>{' '}
                  {measureTargetName(toTarget, language)}
                </div>
                <div className="font-mono text-[10px] tabular-nums text-white/45">
                  {simDate.toISOString().replace('T', ' ').slice(0, 19)} UTC
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="apple-glass-sub rounded-2xl p-3.5">
                  <div className="text-[10px] uppercase tracking-[0.16em] text-white/45">{t('instantaneousDistance')}</div>
                  <div className="mt-1.5 text-lg font-medium tabular-nums text-white">
                    {formatKmCompact(measurement.distanceKm, language)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10.5px] tabular-nums text-sky-200/80">
                    {measurement.distanceAu.toFixed(measurement.distanceAu < 1 ? 4 : 3)} AU
                  </div>
                </div>

                <div className="apple-glass-sub rounded-2xl p-3.5">
                  <div className="text-[10px] uppercase tracking-[0.16em] text-white/45">{t('lightTravelTime')}</div>
                  <div className="mt-1.5 text-lg font-medium tabular-nums text-white">
                    {formatTravelDuration(measurement.lightOneWaySec, language)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10.5px] tabular-nums text-white/50">
                    {t('roundTripRadio')}: {formatTravelDuration(measurement.lightRoundTripSec, language)}
                  </div>
                </div>

                <div className="apple-glass-sub rounded-2xl p-3.5">
                  <div className="text-[10px] uppercase tracking-[0.16em] text-white/45">{t('lunarDistances')}</div>
                  <div className="mt-1.5 text-lg font-medium tabular-nums text-white">
                    {measurement.lunarDistances >= 100
                      ? Math.round(measurement.lunarDistances).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')
                      : measurement.lunarDistances.toFixed(2)}{' '}
                    LD
                  </div>
                  <div className="mt-0.5 font-mono text-[10.5px] text-white/50">1 LD = 384 400 km</div>
                </div>
              </div>
            </div>

            {/* Travel-time benchmarks */}
            <div className="apple-glass-sub rounded-2xl p-4">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">{t('straightLineBenchmarks')}</h3>
              <ul className="mt-3 divide-y divide-white/[0.06]">
                {measurement.benchmarks.map((item) => {
                  const copy = benchmarkCopy(item.id, language);
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]">
                      <div>
                        <span className="text-white/88">{copy.label}</span>
                        <span className="ml-2 font-mono text-[10.5px] text-white/45">{copy.speed}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[12.5px] font-medium tabular-nums text-sky-200">
                        {formatTravelDuration(item.seconds, language)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-[10.5px] leading-relaxed text-white/45">{t('rulerBenchmarkNote')}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
