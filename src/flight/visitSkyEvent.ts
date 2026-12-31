import type { SkyEvent } from '../lib/ephemeris/events';
import { useSimTime } from '../scene/useSimTime';
import { useSatelliteSelection } from '../scene/satelliteSelection';
import { useSpacecraftSelection } from '../scene/spacecraftSelection';
import { useMinorObjectSelection } from '../scene/minorObjectSelection';
import { useFlight } from './useFlight';

/**
 * Eclipse & Transit Director: freezes the simulation clock on the exact peak
 * instant and flies the camera into a geometrically aligned vantage point
 * (sunward hemisphere for solar / Galilean shadow transits, Earthward view for
 * lunar umbra crossings, and planet–Sun silhouette line for planetary transits).
 */
export function visitSkyEvent(event: SkyEvent): void {
  const time = useSimTime.getState();
  time.setDate(event.date);
  time.setPlaying(false);

  useSatelliteSelection.getState().clear();
  useSpacecraftSelection.getState().clear();
  useMinorObjectSelection.getState().clear();

  const flight = useFlight.getState();
  if (event.id === 'solar') {
    flight.flyToDirected('earth', { kind: 'solar-eclipse' });
    return;
  }
  if (event.id === 'lunar') {
    flight.flyToDirected('moon', { kind: 'lunar-eclipse' });
    return;
  }
  if (event.id === 'galilean-shadow') {
    flight.flyToDirected('jupiter', { kind: 'solar-eclipse' });
    return;
  }
  if (event.id === 'transit' && event.meta?.transitBodyId) {
    flight.flyToDirected('sun', { kind: 'transit', transitBodyId: event.meta.transitBodyId });
    return;
  }
  flight.flyTo(event.focusBody);
}
