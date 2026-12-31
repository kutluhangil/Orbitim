import { useEffect, useRef, useState } from 'react';
import { Eye, Scale } from 'lucide-react';
import type { BodyId } from './lib/ephemeris/bodies';
import { SceneRoot } from './scene/SceneRoot';
import { BodyRail } from './ui/BodyRail';
import { InfoPanel } from './ui/InfoPanel';
import { EventsPanel } from './ui/EventsPanel';
import { SpaceWeatherPanel } from './ui/SpaceWeatherPanel';
import { ObserverPanel } from './ui/ObserverPanel';
import { LaplacePanel } from './ui/LaplacePanel';
import { TimeControls } from './ui/TimeControls';
import { Landing } from './ui/Landing';
import { ViewControls } from './ui/ViewControls';
import { ExperienceModeControl } from './ui/ExperienceModeControl';
import { MobileCockpitControl } from './ui/MobileCockpitControl';
import { EventTimeline } from './ui/EventTimeline';
import { ExploreAtlas } from './ui/ExploreAtlas';
import { DataHealthPanel } from './ui/DataHealthPanel';
import { TimeJourneys } from './ui/TimeJourneys';
import { useFlight } from './flight/useFlight';
import { SatellitePanel } from './ui/SatellitePanel';
import { SatelliteInfo } from './ui/SatelliteInfo';
import { SpacecraftInfo } from './ui/SpacecraftInfo';
import { MinorObjectInfo } from './ui/MinorObjectInfo';
import { QuickSearch } from './ui/QuickSearch';
import { CompareAndMeasureModal, type CompareModalTab } from './ui/CompareAndMeasureModal';
import { DeepSkyObjectModal } from './ui/DeepSkyObjectModal';
import { useTranslation } from './ui/i18n';
import { useSatelliteSelection } from './scene/satelliteSelection';
import { useSpacecraftSelection } from './scene/spacecraftSelection';
import { useMinorObjectSelection } from './scene/minorObjectSelection';
import { useDeepSkySelection } from './scene/deepSkySelection';
import { useSimTime } from './scene/useSimTime';
import { useViewSettings } from './scene/viewSettings';
import { SATELLITE_GROUPS, useSatelliteGroups } from './scene/satelliteGroups';
import { readShareState, replaceShareState } from './lib/urlState';

const DEFAULT_GROUPS = SATELLITE_GROUPS.filter((g) => g.defaultOn).map((g) => g.id);

/** Current enabled set, or null when it is exactly the default. */
function nonDefaultGroups(enabled: string[]): string[] | null {
  const isDefault =
    enabled.length === DEFAULT_GROUPS.length && enabled.every((id) => DEFAULT_GROUPS.includes(id));
  return isDefault ? null : enabled;
}

function App() {
  const [entered, setEntered] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [dataHealthOpen, setDataHealthOpen] = useState(false);
  const [journeysOpen, setJourneysOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [compareState, setCompareState] = useState<{ open: boolean; tab: CompareModalTab; bodyA: BodyId }>({
    open: false,
    tab: 'compare',
    bodyA: 'earth'
  });
  const atlasTrigger = useRef<HTMLElement | null>(null);
  const dataHealthTrigger = useRef<HTMLElement | null>(null);
  const journeysTrigger = useRef<HTMLElement | null>(null);
  const searchTrigger = useRef<HTMLElement | null>(null);
  const compareTrigger = useRef<HTMLElement | null>(null);
  const returnToOverview = useFlight((s) => s.returnToOverview);
  const satellite = useSatelliteSelection((s) => s.selected);
  const spacecraftId = useSpacecraftSelection((s) => s.selectedId);
  const minorObject = useMinorObjectSelection((s) => s.selected);
  const deepSkyId = useDeepSkySelection((s) => s.selectedId);
  const mode = useViewSettings((s) => s.mode);
  const scaleMode = useViewSettings((s) => s.scaleMode);
  const setScaleMode = useViewSettings((s) => s.setScaleMode);
  const hudHidden = useViewSettings((s) => s.hudHidden);
  const toggleHudHidden = useViewSettings((s) => s.toggleHudHidden);
  const { t } = useTranslation();

  // A shared link is a specific moment. Restoring it once on load applies the
  // instant, rate, selected body, mode and constellations it carries, so the
  // link opens on the sky the sharer meant. The ref guard keeps it to a single
  // pass under StrictMode's double-invoked effects.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;

    const shared = readShareState();
    if (!shared.present) return;

    const time = useSimTime.getState();
    if (shared.date) time.setDate(shared.date);
    if (shared.multiplier !== undefined) time.setMultiplier(shared.multiplier);
    if (shared.playing !== undefined && shared.playing !== time.playing) time.togglePlaying();
    if (shared.groups) useSatelliteGroups.setState({ enabled: shared.groups });
    if (shared.mode) useViewSettings.getState().setMode(shared.mode);
    if (shared.body) useFlight.getState().flyTo(shared.body);

    setEntered(true);
  }, []);

  // Keep the address bar roughly in step with the view. The instant is written
  // on the events that change it — changing rate, pausing, toggling a
  // constellation — not every frame, which would bury the history.
  useEffect(() => {
    if (!entered) return;
    const write = () => {
      const time = useSimTime.getState();
      replaceShareState({
        date: time.date,
        multiplier: time.multiplier,
        playing: time.playing,
        groups: nonDefaultGroups(useSatelliteGroups.getState().enabled),
        body: useFlight.getState().target,
        mode: useViewSettings.getState().mode
      });
    };
    write();
    const unsubscribe = [
      useSimTime.subscribe((s, p) => (s.playing !== p.playing || s.multiplier !== p.multiplier) && write()),
      useSatelliteGroups.subscribe((s, p) => s.enabled !== p.enabled && write()),
      useFlight.subscribe((s, p) => s.target !== p.target && write()),
      useViewSettings.subscribe((s, p) => s.mode !== p.mode && write())
    ];
    return () => unsubscribe.forEach((off) => off());
  }, [entered]);

  // Global ⌘K / Ctrl+K opens Quick Search; pressing H toggles Cinema HUD-hide mode.
  useEffect(() => {
    if (!entered) return;
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
        return;
      }
      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'h' &&
        !atlasOpen &&
        !dataHealthOpen &&
        !journeysOpen &&
        !searchOpen &&
        !compareState.open &&
        !spacecraftId &&
        !deepSkyId
      ) {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        event.preventDefault();
        useViewSettings.getState().toggleHudHidden();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [atlasOpen, compareState.open, dataHealthOpen, deepSkyId, entered, journeysOpen, searchOpen, spacecraftId]);

  // Escape is the way back out of a body, so a visitor who has flown somewhere
  // is never dependent on finding the rail again. It unwinds one step at a time:
  // a selected satellite is let go of before the planet is.
  useEffect(() => {
    if (!entered) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || atlasOpen || dataHealthOpen || journeysOpen || searchOpen || compareState.open || spacecraftId || deepSkyId || minorObject) return;
      if (useViewSettings.getState().hudHidden) {
        useViewSettings.getState().setHudHidden(false);
        return;
      }

      const selection = useSatelliteSelection.getState();
      if (selection.selected) {
        const wasFollowing = selection.following;
        selection.clear();
        if (wasFollowing) useFlight.getState().refocus();
        return;
      }
      returnToOverview();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [atlasOpen, compareState.open, dataHealthOpen, deepSkyId, entered, journeysOpen, minorObject, returnToOverview, searchOpen, spacecraftId]);

  const openAtlas = () => {
    atlasTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAtlasOpen(true);
  };

  const closeAtlas = () => {
    setAtlasOpen(false);
    window.requestAnimationFrame(() => atlasTrigger.current?.focus());
  };

  const openDataHealth = () => {
    dataHealthTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDataHealthOpen(true);
  };

  const closeDataHealth = () => {
    setDataHealthOpen(false);
    window.requestAnimationFrame(() => dataHealthTrigger.current?.focus());
  };

  const openJourneys = () => {
    journeysTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setJourneysOpen(true);
  };

  const closeJourneys = () => {
    setJourneysOpen(false);
    window.requestAnimationFrame(() => journeysTrigger.current?.focus());
  };

  const openSearch = () => {
    searchTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSearchOpen(true);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    window.requestAnimationFrame(() => searchTrigger.current?.focus());
  };

  const openCompare = (tab: CompareModalTab = 'compare', bodyId?: BodyId) => {
    compareTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const defaultBody = bodyId ?? useFlight.getState().target ?? 'earth';
    setCompareState({ open: true, tab, bodyA: defaultBody });
  };

  const closeCompare = () => {
    setCompareState((prev) => ({ ...prev, open: false }));
    window.requestAnimationFrame(() => compareTrigger.current?.focus());
  };

  const closeSpacecraft = () => {
    useSpacecraftSelection.getState().clear();
    if (!useFlight.getState().target) returnToOverview();
  };

  const closeMinorObject = () => {
    useMinorObjectSelection.getState().clear();
    if (!useFlight.getState().target) returnToOverview();
  };

  const closeDeepSky = () => {
    useDeepSkySelection.getState().clear();
  };

  const modalActive = atlasOpen || dataHealthOpen || journeysOpen || searchOpen || compareState.open || Boolean(spacecraftId) || Boolean(deepSkyId);

  return (
    /* Dynamic viewport units: on a phone `100vh` is the tallest the browser
       chrome ever gets, which leaves the scene cropped under the address bar. */
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-black text-white antialiased">
      <div id="simulation-shell" className="contents" aria-hidden={modalActive || undefined} inert={modalActive || undefined}>
      <SceneRoot active={entered} />

      {entered ? (
        hudHidden ? (
          <div className="pointer-events-none fixed inset-0 z-30">
            <button
              type="button"
              onClick={toggleHudHidden}
              aria-label={t('showHud')}
              className="apple-glass-pill pointer-events-auto fixed bottom-5 right-5 flex h-9 items-center gap-2 rounded-full border px-3.5 text-[11px] font-medium tracking-wide text-white/65 opacity-55 transition-opacity hover:text-white hover:opacity-100"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden />
              <span>{t('showHud')}</span>
            </button>
          </div>
        ) : (
          <div className="pointer-events-none fixed inset-0 z-20 hud-in">
            <BodyRail />
            {scaleMode === 'true-local' && (
              <button
                type="button"
                onClick={() => setScaleMode('navigation')}
                title={t('returnToNavigationScale')}
                className="apple-glass-pill pointer-events-auto fixed left-1/2 top-16 z-30 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-sky-300/35 px-3.5 py-1.5 text-[10px] font-medium tracking-wide text-sky-100 transition-colors hover:bg-white/15 md:top-[7.4rem] xl:top-[4.35rem]"
              >
                <Scale className="h-3 w-3 text-sky-300" aria-hidden />
                <span>{t('scaleTrueLocalBadge')}</span>
              </button>
            )}
            {/* One dossier at a time, in one place: a satellite or minor object is
                read instead of the world it is orbiting, not alongside it. */}
            {satellite ? (
              <SatelliteInfo />
            ) : minorObject ? (
              <MinorObjectInfo selected={minorObject} onClose={closeMinorObject} />
            ) : (
              <InfoPanel onOpenCompare={(tab, bodyId) => openCompare(tab, bodyId)} />
            )}
            {mode === 'scientific' && !minorObject && <EventsPanel />}
            {mode === 'scientific' && <EventTimeline />}
            {mode === 'now' && !minorObject && <SpaceWeatherPanel />}
            <ObserverPanel />
            <LaplacePanel />
            <SatellitePanel />
            <ExperienceModeControl />
            <ViewControls
              onOpenAtlas={openAtlas}
              onOpenDataHealth={openDataHealth}
              onOpenJourneys={openJourneys}
              onOpenSearch={openSearch}
              onOpenCompare={() => openCompare('compare')}
            />
            <MobileCockpitControl
              onOpenAtlas={openAtlas}
              onOpenDataHealth={openDataHealth}
              onOpenJourneys={openJourneys}
              onOpenSearch={openSearch}
              onOpenCompare={() => openCompare('compare')}
            />
            <TimeControls />
          </div>
        )
      ) : (
        <Landing onEnter={() => setEntered(true)} />
      )}
      </div>
      {atlasOpen && <ExploreAtlas onClose={closeAtlas} />}
      {dataHealthOpen && <DataHealthPanel onClose={closeDataHealth} />}
      {journeysOpen && <TimeJourneys onClose={closeJourneys} />}
      {searchOpen && <QuickSearch onClose={closeSearch} />}
      {compareState.open && (
        <CompareAndMeasureModal
          initialTab={compareState.tab}
          initialBodyA={compareState.bodyA}
          onClose={closeCompare}
        />
      )}
      {spacecraftId && <SpacecraftInfo craftId={spacecraftId} onClose={closeSpacecraft} />}
      {deepSkyId && <DeepSkyObjectModal markerId={deepSkyId} onClose={closeDeepSky} />}
    </div>
  );
}

export default App;
