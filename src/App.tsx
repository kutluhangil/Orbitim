import { useEffect, useRef, useState } from 'react';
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
import { useSatelliteSelection } from './scene/satelliteSelection';
import { useSpacecraftSelection } from './scene/spacecraftSelection';
import { useMinorObjectSelection } from './scene/minorObjectSelection';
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
  const atlasTrigger = useRef<HTMLElement | null>(null);
  const dataHealthTrigger = useRef<HTMLElement | null>(null);
  const journeysTrigger = useRef<HTMLElement | null>(null);
  const searchTrigger = useRef<HTMLElement | null>(null);
  const returnToOverview = useFlight((s) => s.returnToOverview);
  const satellite = useSatelliteSelection((s) => s.selected);
  const spacecraftId = useSpacecraftSelection((s) => s.selectedId);
  const minorObject = useMinorObjectSelection((s) => s.selected);
  const mode = useViewSettings((s) => s.mode);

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

  // Global ⌘K / Ctrl+K opens Quick Search from anywhere inside the live scene.
  useEffect(() => {
    if (!entered) return;
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [entered]);

  // Escape is the way back out of a body, so a visitor who has flown somewhere
  // is never dependent on finding the rail again. It unwinds one step at a time:
  // a selected satellite is let go of before the planet is.
  useEffect(() => {
    if (!entered) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || atlasOpen || dataHealthOpen || journeysOpen || searchOpen || spacecraftId || minorObject) return;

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
  }, [atlasOpen, dataHealthOpen, entered, journeysOpen, minorObject, returnToOverview, searchOpen, spacecraftId]);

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

  const closeSpacecraft = () => {
    useSpacecraftSelection.getState().clear();
    if (!useFlight.getState().target) returnToOverview();
  };

  const closeMinorObject = () => {
    useMinorObjectSelection.getState().clear();
    if (!useFlight.getState().target) returnToOverview();
  };

  const modalActive = atlasOpen || dataHealthOpen || journeysOpen || searchOpen || Boolean(spacecraftId);

  return (
    /* Dynamic viewport units: on a phone `100vh` is the tallest the browser
       chrome ever gets, which leaves the scene cropped under the address bar. */
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-black text-white antialiased">
      <div id="simulation-shell" className="contents" aria-hidden={modalActive || undefined} inert={modalActive || undefined}>
      <SceneRoot active={entered} />

      {entered ? (
        <div className="pointer-events-none fixed inset-0 z-20 hud-in">
          <BodyRail />
          {/* One dossier at a time, in one place: a satellite or minor object is
              read instead of the world it is orbiting, not alongside it. */}
          {satellite ? <SatelliteInfo /> : minorObject ? <MinorObjectInfo selected={minorObject} onClose={closeMinorObject} /> : <InfoPanel />}
          {mode === 'scientific' && !minorObject && <EventsPanel />}
          {mode === 'scientific' && <EventTimeline />}
          {mode === 'now' && !minorObject && <SpaceWeatherPanel />}
          <ObserverPanel />
          <LaplacePanel />
          <SatellitePanel />
          <ExperienceModeControl />
          <ViewControls onOpenAtlas={openAtlas} onOpenDataHealth={openDataHealth} onOpenJourneys={openJourneys} onOpenSearch={openSearch} />
          <MobileCockpitControl onOpenAtlas={openAtlas} onOpenDataHealth={openDataHealth} onOpenJourneys={openJourneys} onOpenSearch={openSearch} />
          <TimeControls />
        </div>
      ) : (
        <Landing onEnter={() => setEntered(true)} />
      )}
      </div>
      {atlasOpen && <ExploreAtlas onClose={closeAtlas} />}
      {dataHealthOpen && <DataHealthPanel onClose={closeDataHealth} />}
      {journeysOpen && <TimeJourneys onClose={closeJourneys} />}
      {searchOpen && <QuickSearch onClose={closeSearch} />}
      {spacecraftId && <SpacecraftInfo craftId={spacecraftId} onClose={closeSpacecraft} />}
    </div>
  );
}

export default App;
