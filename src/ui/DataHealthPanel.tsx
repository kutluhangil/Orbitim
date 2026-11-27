import { ArrowUpRight, CheckCircle2, CircleGauge, Database, Eye, X } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { SOURCE_REGISTRY, type EvidenceClass, type SourceRecord } from '../data/sourceRegistry';
import { useLanguage } from './i18n';

interface DataHealthPanelProps {
  onClose: () => void;
}

const EVIDENCE_STYLE: Record<EvidenceClass, { icon: typeof Eye; tone: string }> = {
  observed: { icon: Eye, tone: 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100' },
  calculated: { icon: CircleGauge, tone: 'border-sky-300/25 bg-sky-300/10 text-sky-100' },
  operational: { icon: Database, tone: 'border-amber-300/25 bg-amber-300/10 text-amber-100' },
  reference: { icon: CheckCircle2, tone: 'border-violet-300/25 bg-violet-300/10 text-violet-100' }
};

const COPY = {
  en: {
    title: 'Evidence map',
    eyebrow: 'Orbitim data health',
    body: 'Every visual and reading layer carries a different kind of evidence. This map makes the distinction visible instead of calling the entire scene live NASA imagery.',
    close: 'Return to simulation',
    source: 'Open source',
    update: 'Update model',
    scope: 'What it supports',
    limitation: 'Precision boundary',
    observed: 'Observed / archived',
    calculated: 'Calculated',
    operational: 'Operational tracking',
    reference: 'Reference constants',
    note: 'A source link opens the primary provider or the project attribution record. No personal location or private API key is included here.'
  },
  tr: {
    title: 'Kanıt haritası',
    eyebrow: 'Orbitim veri sağlığı',
    body: 'Her görsel ve okuma katmanı farklı türde kanıta dayanır. Bu harita, tüm sahneyi canlı NASA görüntüsü diye adlandırmak yerine ayrımı görünür kılar.',
    close: 'Simülasyona dön',
    source: 'Kaynağı aç',
    update: 'Güncelleme modeli',
    scope: 'Desteklediği alan',
    limitation: 'Hassasiyet sınırı',
    observed: 'Gözlem / arşiv',
    calculated: 'Hesaplanmış',
    operational: 'Operasyonel takip',
    reference: 'Referans sabitleri',
    note: 'Kaynak bağlantısı birincil sağlayıcıyı veya proje atıf kaydını açar. Kişisel konum ya da özel API anahtarı burada yer almaz.'
  }
} as const;

function SourceCard({ source, index, language }: { source: SourceRecord; index: number; language: 'en' | 'tr' }) {
  const copy = COPY[language];
  const style = EVIDENCE_STYLE[source.evidence];
  const Icon = style.icon;
  const label = copy[source.evidence];

  return (
    <article
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
      className="apple-glass-sub card-rise flex flex-col justify-between rounded-[1.45rem] p-5 transition-[border-color,background-color,transform] duration-250 hover:-translate-y-0.5 hover:border-white/22 hover:bg-white/[0.065]"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[8px] uppercase tracking-[0.14em] ${style.tone}`}>
              <Icon className="h-3 w-3 shrink-0" aria-hidden />
              {label}
            </div>
            <h3 className="mt-3 text-[14.5px] font-normal tracking-tight text-white">{source.title}</h3>
            <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-sky-100/72">{source.provider}</p>
          </div>
          <a
            href={source.sourceUrl}
            target={source.sourceUrl.startsWith('http') ? '_blank' : undefined}
            rel={source.sourceUrl.startsWith('http') ? 'noreferrer' : undefined}
            aria-label={`${copy.source}: ${source.provider}`}
            className="apple-glass-pill flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-white/60 transition-colors hover:border-sky-300/45 hover:text-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </a>
        </div>
        <dl className="mt-4 space-y-2.5 text-[11.5px] leading-relaxed">
          <div className="rounded-xl bg-white/[0.025] px-3 py-2">
            <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-white/45">{copy.update}</dt>
            <dd className="mt-0.5 text-white/80">{source.updateModel[language]}</dd>
          </div>
          <div className="rounded-xl bg-white/[0.025] px-3 py-2">
            <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-white/45">{copy.scope}</dt>
            <dd className="mt-0.5 text-white/80">{source.scope[language]}</dd>
          </div>
          {source.limitation && (
            <div className="rounded-xl bg-amber-300/[0.055] px-3 py-2">
              <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-amber-200/70">{copy.limitation}</dt>
              <dd className="mt-0.5 text-amber-50/88">{source.limitation[language]}</dd>
            </div>
          )}
        </dl>
      </div>
    </article>
  );
}

/** A readable evidence ledger beside the simulation, never a hidden marketing claim. */
export function DataHealthPanel({ onClose }: DataHealthPanelProps) {
  const language = useLanguage((state) => state.language);
  const copy = COPY[language];
  const closeRef = useRef<HTMLButtonElement>(null);
  const groups = useMemo(() => {
    const order: EvidenceClass[] = ['observed', 'calculated', 'operational', 'reference'];
    return order.map((kind) => ({ kind, items: SOURCE_REGISTRY.filter((source) => source.evidence === kind) }));
  }, []);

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

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      className="apple-scroll pointer-events-auto fixed inset-0 z-[70] overflow-y-auto bg-slate-950/55 px-3 py-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-2xl sm:px-6 sm:py-8"
    >
      <div
        className="cosmos-shimmer pointer-events-none fixed inset-0"
        aria-hidden
        style={{
          backgroundImage:
            'radial-gradient(ellipse 60% 45% at 16% 14%, rgba(52,211,153,0.12), transparent 65%), radial-gradient(ellipse 52% 44% at 84% 18%, rgba(56,189,248,0.14), transparent 62%), radial-gradient(ellipse 46% 36% at 50% 90%, rgba(167,139,250,0.1), transparent 60%)'
        }}
      />
      <div
        className="stardust-twinkle pointer-events-none fixed inset-0"
        aria-hidden
        style={{
          backgroundImage:
            'radial-gradient(1px 1px at 18% 20%, rgba(255,255,255,0.72), transparent), radial-gradient(1.5px 1.5px at 76% 14%, rgba(186,230,253,0.78), transparent), radial-gradient(1px 1px at 44% 64%, rgba(255,255,255,0.58), transparent), radial-gradient(1.5px 1.5px at 88% 78%, rgba(224,242,254,0.74), transparent), radial-gradient(1px 1px at 24% 82%, rgba(255,255,255,0.62), transparent)'
        }}
      />

      <div className="apple-glass glass-modal-in relative mx-auto max-w-6xl rounded-[2rem] border p-5 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-white/10 pb-6">
          <div className="max-w-2xl">
            <p className="font-mono text-[9px] uppercase tracking-[0.26em] text-sky-200/75">{copy.eyebrow}</p>
            <h2 className="mt-2 text-balance text-[clamp(1.7rem,4vw,3rem)] font-extralight tracking-[-0.035em] text-white">
              {copy.title}
            </h2>
            <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-white/65">{copy.body}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="apple-glass-pill flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[9.5px] uppercase tracking-[0.15em] text-white/80 transition-colors hover:border-sky-300/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            {copy.close}
          </button>
        </header>

        <div className="mt-5 flex flex-wrap gap-2">
          {groups.map(({ kind, items }) => {
            const style = EVIDENCE_STYLE[kind];
            const Icon = style.icon;
            return (
              <div
                key={kind}
                className="apple-glass-sub inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[10px] tracking-[0.06em] text-white/80"
              >
                <Icon className="h-3.5 w-3.5 text-sky-200/80" aria-hidden />
                <span>{copy[kind]}</span>
                <span className="font-mono text-[10px] text-white/45">{items.length}</span>
              </div>
            );
          })}
        </div>

        <div className="mt-7 space-y-8">
          {groups.map(({ kind, items }) => (
            <section key={kind} aria-label={copy[kind]}>
              <h3 className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/55">{copy[kind]}</h3>
              <div className="mt-3 grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {items.map((source, index) => (
                  <SourceCard key={source.id} source={source} index={index} language={language} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-7 border-t border-white/10 pt-4 text-[10.5px] leading-relaxed text-white/48">{copy.note}</p>
      </div>
    </section>
  );
}
