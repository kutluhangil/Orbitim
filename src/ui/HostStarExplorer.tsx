import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Search, Sparkles, Sun } from 'lucide-react';
import { loadExoplanetCatalogue, type ExoplanetRecord } from '../services/exoplanets';
import { useLanguage } from './i18n';

interface HostStarExplorerProps {
  mode: 'stars' | 'habitable';
}

type SpectralClass = 'all' | 'M' | 'K' | 'G' | 'F' | 'A/B';

interface HostSystem {
  hostName: string;
  distanceLy: number | null;
  starTempK: number | null;
  spectral: Exclude<SpectralClass, 'all'> | null;
  planets: ExoplanetRecord[];
}

const PC_TO_LY = 3.26156;

function spectralClassFor(tempK: number | null): Exclude<SpectralClass, 'all'> | null {
  if (tempK === null) return null;
  if (tempK < 3700) return 'M';
  if (tempK < 5200) return 'K';
  if (tempK < 6000) return 'G';
  if (tempK < 7500) return 'F';
  return 'A/B';
}

function starTint(tempK: number | null): string {
  if (tempK === null) return '#cbd5e1';
  if (tempK < 3700) return '#ff9c6e';
  if (tempK < 5200) return '#ffd194';
  if (tempK < 6000) return '#fff1c9';
  if (tempK < 7500) return '#f8fafc';
  return '#a5c8ff';
}

/**
 * First-pass Kopparapu-inspired equilibrium temperature filter for temperate
 * worlds: archive equilibrium temperature between 180 K and 310 K (Earth is
 * 255 K before greenhouse warming). Explicitly labelled as a derived screen,
 * never proof of oceans or habitability.
 */
function isTemperateCandidate(record: ExoplanetRecord): boolean {
  if (record.equilibriumTemperatureK === null) return false;
  return record.equilibriumTemperatureK >= 180 && record.equilibriumTemperatureK <= 310;
}

export function HostStarExplorer({ mode }: HostStarExplorerProps) {
  const language = useLanguage((state) => state.language);
  const [records, setRecords] = useState<ExoplanetRecord[]>([]);
  const [source, setSource] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [spectral, setSpectral] = useState<SpectralClass>('all');
  const [expandedHost, setExpandedHost] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void loadExoplanetCatalogue(controller.signal)
      .then((snap) => {
        if (controller.signal.aborted) return;
        setRecords(snap.records);
        setSource(snap.source);
        setLoading(false);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const systems = useMemo<HostSystem[]>(() => {
    const byHost = new Map<string, ExoplanetRecord[]>();
    for (const r of records) {
      const list = byHost.get(r.hostName) ?? [];
      list.push(r);
      byHost.set(r.hostName, list);
    }
    const built: HostSystem[] = [];
    for (const [hostName, planets] of byHost) {
      const distPc = planets.find((p) => p.distanceParsecs !== null)?.distanceParsecs ?? null;
      const starTempK = planets.find((p) => p.starTemperatureK !== null)?.starTemperatureK ?? null;
      planets.sort((a, b) => (a.semiMajorAxisAu ?? a.orbitDays ?? 9e9) - (b.semiMajorAxisAu ?? b.orbitDays ?? 9e9));
      built.push({
        hostName,
        distanceLy: distPc !== null ? distPc * PC_TO_LY : null,
        starTempK,
        spectral: spectralClassFor(starTempK),
        planets
      });
    }
    return built.sort((a, b) => (a.distanceLy ?? 9e9) - (b.distanceLy ?? 9e9));
  }, [records]);

  const filteredSystems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return systems
      .filter((sys) => {
        if (spectral !== 'all' && sys.spectral !== spectral) return false;
        if (!needle) return true;
        return (
          sys.hostName.toLowerCase().includes(needle) ||
          sys.planets.some((p) => p.name.toLowerCase().includes(needle))
        );
      })
      .slice(0, 24);
  }, [query, spectral, systems]);

  const temperateWorlds = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records
      .filter((r) => isTemperateCandidate(r))
      .filter((r) => {
        if (spectral !== 'all' && spectralClassFor(r.starTemperatureK) !== spectral) return false;
        if (!needle) return true;
        return r.name.toLowerCase().includes(needle) || r.hostName.toLowerCase().includes(needle);
      })
      .sort((a, b) => (a.distanceParsecs ?? 9e9) - (b.distanceParsecs ?? 9e9))
      .slice(0, 30);
  }, [query, records, spectral]);

  if (loading) {
    return (
      <div className="apple-glass-sub mt-8 rounded-[1.45rem] p-6 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-slate-300/75">
        {language === 'tr' ? 'NASA Exoplanet Archive sistemi gruplanıyor…' : 'Grouping NASA Exoplanet Archive host systems…'}
      </div>
    );
  }

  if (error) {
    return (
      <div className="apple-glass-sub mt-8 rounded-[1.45rem] p-6 text-[12px] text-rose-300">
        {error}
      </div>
    );
  }

  return (
    <section className="apple-glass-sub mt-8 rounded-[1.5rem] border border-white/10 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-sky-200/80">
            {mode === 'stars'
              ? language === 'tr'
                ? 'Yıldız merkezli sistemler · en yakından uzağa'
                : 'Star-first systems · nearest first'
              : language === 'tr'
                ? 'Türetilmiş ılıman kuşak filtresi (180–310 K denge sıcaklığı)'
                : 'Derived temperate-band screen (180–310 K equilibrium temperature)'}
          </p>
          <h3 className="mt-1 text-xl font-light text-white">
            {mode === 'stars'
              ? language === 'tr'
                ? `${systems.length.toLocaleString('tr-TR')} ev sahibi yıldız`
                : `${systems.length.toLocaleString('en-US')} host stars`
              : language === 'tr'
                ? 'Ilıman denge sıcaklığındaki doğrulanmış dünyalar'
                : 'Confirmed worlds in the temperate equilibrium band'}
          </h3>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400">{source}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              language === 'tr' ? 'Yıldız veya gezegen ara (örn. Proxima, TRAPPIST-1)…' : 'Filter star or planet (e.g. Proxima, TRAPPIST-1)…'
            }
            className="w-full rounded-full border border-white/12 bg-black/30 py-2 pl-9 pr-3 text-[12px] text-white placeholder:text-white/40 focus:border-sky-300/50 focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={language === 'tr' ? 'Tayf sınıfı' : 'Spectral class'}>
          {(['all', 'M', 'K', 'G', 'F', 'A/B'] as const).map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => setSpectral(cls)}
              aria-pressed={spectral === cls}
              className={`rounded-full border px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.12em] transition-colors ${
                spectral === cls
                  ? 'border-sky-300/50 bg-sky-300/20 text-white'
                  : 'border-white/10 bg-white/[0.03] text-white/55 hover:text-white'
              }`}
            >
              {cls === 'all' ? (language === 'tr' ? 'Tümü' : 'All') : cls}
            </button>
          ))}
        </div>
      </div>

      {mode === 'stars' ? (
        <ul className="mt-4 divide-y divide-white/8">
          {filteredSystems.map((sys) => {
            const expanded = expandedHost === sys.hostName;
            return (
              <li key={sys.hostName} className="py-3">
                <button
                  type="button"
                  onClick={() => setExpandedHost(expanded ? null : sys.hostName)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/40"
                      style={{ boxShadow: `0 0 12px ${starTint(sys.starTempK)}55` }}
                    >
                      <Sun className="h-3.5 w-3.5" style={{ color: starTint(sys.starTempK) }} aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium text-white">{sys.hostName}</span>
                      <span className="block font-mono text-[10px] text-slate-400">
                        {sys.spectral ? `${language === 'tr' ? 'Tayf' : 'Type'} ${sys.spectral}` : '—'}
                        {sys.starTempK ? ` · ${Math.round(sys.starTempK)} K` : ''}
                        {' · '}
                        {sys.planets.length}{' '}
                        {language === 'tr' ? 'gezegen' : sys.planets.length === 1 ? 'planet' : 'planets'}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-sky-200/90">
                    <span>
                      {sys.distanceLy !== null
                        ? `${sys.distanceLy.toFixed(sys.distanceLy < 20 ? 2 : 1)} ${language === 'tr' ? 'iy' : 'ly'}`
                        : '—'}
                    </span>
                    {expanded ? <ChevronUp className="h-3.5 w-3.5 text-white/50" /> : <ChevronDown className="h-3.5 w-3.5 text-white/50" />}
                  </span>
                </button>

                {expanded && (
                  <div className="mt-3 grid gap-2 pl-10 sm:grid-cols-2">
                    {sys.planets.map((planet) => (
                      <div key={planet.name} className="rounded-xl border border-white/10 bg-black/25 p-3 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-white">{planet.name}</span>
                          {isTemperateCandidate(planet) && (
                            <span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-1.5 py-0.5 font-mono text-[8px] uppercase text-emerald-200">
                              {language === 'tr' ? 'Ilıman' : 'Temperate'}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 space-y-0.5 font-mono text-[10px] text-slate-300/80">
                          <div>
                            {planet.semiMajorAxisAu !== null ? `${planet.semiMajorAxisAu.toFixed(3)} AU` : 'AU —'}
                            {' · '}
                            {planet.orbitDays !== null ? `${planet.orbitDays.toFixed(1)} d` : 'P —'}
                          </div>
                          <div>
                            {planet.radiusEarth !== null ? `${planet.radiusEarth.toFixed(2)} R⊕` : 'R —'}
                            {' · '}
                            {planet.equilibriumTemperatureK !== null ? `${Math.round(planet.equilibriumTemperatureK)} K` : 'T —'}
                          </div>
                          {planet.discoveryMethod && <div className="text-slate-400">{planet.discoveryMethod}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-emerald-100/90">
            <Sparkles className="mr-1.5 inline h-3.5 w-3.5 align-text-bottom text-emerald-300" aria-hidden />
            {language === 'tr'
              ? 'Dünya’nın sera gazı öncesi denge sıcaklığı 255 K’dir. Aşağıdaki barlar, arşivdeki denge sıcaklığını (180–310 K) referans alır; atmosfer veya sıvı su kanıtı değildir.'
              : 'Earth’s airless equilibrium temperature is 255 K. Bars below map archived equilibrium temperature across the 180–310 K temperate band — a first-pass physical screen, never evidence of oceans or life.'}
          </div>

          <ul className="space-y-2.5">
            {temperateWorlds.map((world) => {
              const temp = world.equilibriumTemperatureK ?? 255;
              const pct = Math.min(100, Math.max(0, ((temp - 180) / (310 - 180)) * 100));
              const distLy = world.distanceParsecs !== null ? world.distanceParsecs * PC_TO_LY : null;
              return (
                <li key={world.name} className="rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[13px] font-medium text-white">{world.name}</span>
                      <span className="ml-2 font-mono text-[10px] text-slate-400">
                        {world.hostName}
                        {world.starTemperatureK ? ` · ${Math.round(world.starTemperatureK)} K` : ''}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] tabular-nums text-sky-200">
                      {distLy !== null ? `${distLy.toFixed(1)} ${language === 'tr' ? 'iy' : 'ly'}` : '—'}
                      {world.radiusEarth !== null ? ` · ${world.radiusEarth.toFixed(2)} R⊕` : ''}
                      {` · ${Math.round(temp)} K`}
                    </span>
                  </div>
                  <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-gradient-to-r from-sky-400/35 via-emerald-400/45 to-amber-400/45">
                    {/* Earth 255 K reference tick at ~57.7% */}
                    <span
                      className="absolute inset-y-0 w-px bg-white/70"
                      style={{ left: `${((255 - 180) / 130) * 100}%` }}
                      title={language === 'tr' ? 'Dünya (255 K)' : 'Earth (255 K)'}
                    />
                    <span
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-emerald-300 shadow"
                      style={{ left: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
