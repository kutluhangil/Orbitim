import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { ALL_BODIES, type BodyId } from '../lib/ephemeris/bodies';
import { COMETS } from '../data/comets';
import { MINOR_BODIES } from '../data/minorBodies';
import { SPACECRAFT } from '../data/spacecraft';
import { DEEP_SKY_SKY_MARKERS } from '../data/deepSkySkyMarkers';
import { useFlight } from '../flight/useFlight';
import { useSpacecraftSelection } from '../scene/spacecraftSelection';
import { useMinorObjectSelection } from '../scene/minorObjectSelection';
import { useSatelliteSelection } from '../scene/satelliteSelection';
import { useDeepSkySelection } from '../scene/deepSkySelection';
import { localizedBodyKind, localizedBodyName, useTranslation } from './i18n';

interface QuickSearchProps {
  onClose: () => void;
}

type SearchItem =
  | { kind: 'body'; id: BodyId; title: string; subtitle: string; color: string; search: string }
  | { kind: 'spacecraft'; id: string; title: string; subtitle: string; color: string; search: string }
  | { kind: 'comet'; id: string; title: string; subtitle: string; color: string; search: string }
  | { kind: 'minor'; id: string; title: string; subtitle: string; color: string; search: string }
  | { kind: 'deepsky'; id: string; title: string; subtitle: string; color: string; search: string };

export function QuickSearch({ onClose }: QuickSearchProps) {
  const { language, t } = useTranslation();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo<SearchItem[]>(() => {
    const bodies: SearchItem[] = ALL_BODIES.map((body) => {
      const localName = localizedBodyName(language, body.id, body.name);
      const kindLabel = localizedBodyKind(language, body.kind);
      const parentName = body.parent
        ? localizedBodyName(language, body.parent, body.parent)
        : null;
      return {
        kind: 'body',
        id: body.id,
        title: localName,
        subtitle: parentName ? `${kindLabel} · ${parentName}` : kindLabel,
        color: body.color,
        search: `${body.id} ${body.name} ${localName} ${parentName ?? ''} ${kindLabel}`.toLowerCase()
      };
    });

    const craft: SearchItem[] = SPACECRAFT.map((c) => ({
      kind: 'spacecraft',
      id: c.id,
      title: c.name,
      subtitle: `${language === 'tr' ? 'Uzay aracı' : 'Spacecraft'} · ${c.agency}`,
      color: c.color,
      search: `${c.id} ${c.name} ${c.agency} spacecraft uzay aracı`.toLowerCase()
    }));

    const comets: SearchItem[] = COMETS.map((c) => ({
      kind: 'comet',
      id: c.id,
      title: c.name,
      subtitle: `${language === 'tr' ? 'Kuyrukluyıldız' : 'Comet'} · ${c.designation}`,
      color: '#9bd5f5',
      search: `${c.id} ${c.name} ${c.designation} comet kuyrukluyıldız`.toLowerCase()
    }));

    const minors: SearchItem[] = MINOR_BODIES.map((m) => ({
      kind: 'minor',
      id: m.id,
      title: m.name,
      subtitle: m.designation,
      color: m.klass === 'dwarf-planet' ? '#d8b4fe' : m.klass === 'near-earth' ? '#fb7a4a' : '#c9b18c',
      search: `${m.id} ${m.name} ${m.designation} ${m.klass} asteroid asteroit`.toLowerCase()
    }));

    const deepSky: SearchItem[] = DEEP_SKY_SKY_MARKERS.map((d) => {
      const copy = d[language];
      return {
        kind: 'deepsky',
        id: d.id,
        title: `${d.code} · ${copy.name}`,
        subtitle: `${copy.kind} · ${copy.distance}`,
        color: d.color,
        search: `${d.id} ${d.code} ${d.en.name} ${d.tr.name} ${copy.kind} messier galaxy nebula derin uzay`.toLowerCase()
      };
    });

    return [...bodies, ...craft, ...comets, ...minors, ...deepSky];
  }, [language]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items.slice(0, 14);
    return items.filter((item) => item.search.includes(needle)).slice(0, 20);
  }, [items, query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const selectItem = useCallback((item: SearchItem) => {
    useSatelliteSelection.getState().clear();
    if (item.kind === 'body') {
      useSpacecraftSelection.getState().clear();
      useMinorObjectSelection.getState().clear();
      useDeepSkySelection.getState().clear();
      useFlight.getState().flyTo(item.id);
    } else if (item.kind === 'spacecraft') {
      useMinorObjectSelection.getState().clear();
      useDeepSkySelection.getState().clear();
      useSpacecraftSelection.getState().select(item.id);
      useFlight.getState().returnToOverview();
    } else if (item.kind === 'deepsky') {
      useSpacecraftSelection.getState().clear();
      useMinorObjectSelection.getState().clear();
      useDeepSkySelection.getState().select(item.id);
    } else {
      useSpacecraftSelection.getState().clear();
      useDeepSkySelection.getState().clear();
      useMinorObjectSelection.getState().select(item.kind, item.id);
      useFlight.getState().returnToOverview();
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((i) => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length));
      } else if (event.key === 'Enter' && filtered[activeIndex]) {
        event.preventDefault();
        selectItem(filtered[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, filtered, onClose, selectItem]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('quickSearch')}
      onClick={onClose}
      className="pointer-events-auto fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-md"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="apple-glass w-full max-w-lg overflow-hidden rounded-[24px] border text-white shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-sky-300/80" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('quickSearchPlaceholder')}
            aria-label={t('quickSearch')}
            className="w-full bg-transparent text-[14px] text-white placeholder:text-white/40 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>

        <ul role="listbox" className="apple-scroll max-h-[52vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-[12px] text-white/45">
              {t('quickSearchEmpty')}
            </li>
          ) : (
            filtered.map((item, index) => {
              const active = index === activeIndex;
              return (
                <li key={`${item.kind}:${item.id}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectItem(item)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      active ? 'bg-sky-300/18 text-white' : 'text-white/80 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium">{item.title}</span>
                        <span className="block truncate text-[10px] text-white/45">{item.subtitle}</span>
                      </span>
                    </span>
                    {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-sky-200/80" aria-hidden />}
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <footer className="flex items-center justify-between border-t border-white/10 px-4 py-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/40">
          <span>{t('quickSearchCount', { count: items.length })}</span>
          <span>↑↓ · Enter · Esc</span>
        </footer>
      </div>
    </div>
  );
}
