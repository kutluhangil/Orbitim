import {
  MoonPhase, SearchMoonPhase, SearchGlobalSolarEclipse, SearchLunarEclipse,
  SearchTransit, Illumination, Ecliptic, GeoVector, MakeTime, Body
} from 'astronomy-engine';
import { getBodyRecord, type BodyId } from './bodies';
import { getHeliocentric, moonDirection } from './positions';

/**
 * Upcoming sky events, all computed from astronomy-engine for the current
 * instant — the same ephemeris the scene runs on, so the list moves with the
 * clock. Eclipses, transits and lunar phases come straight from the library's
 * search functions; conjunctions are found by scanning for the moment two naked-
 * eye planets cross in ecliptic longitude.
 */

export interface SkyEvent {
  id: string;
  label: string;
  /** When it happens. */
  date: Date;
  /** A short qualifier — the eclipse type, the planets involved, and so on. */
  detail: string;
  /** The scientifically relevant body to frame when the event is visited. */
  focusBody: BodyId;
  /** Structured metadata so the UI can localize labels and qualifiers cleanly. */
  meta?: {
    eclipseKind?: string;
    transitBodyId?: BodyId;
    conjunctionPair?: readonly [BodyId, BodyId];
    separationDeg?: number;
  };
}

export interface MoonPhaseNow {
  /** Phase angle, 0 = new, 90 = first quarter, 180 = full, 270 = last quarter. */
  angle: number;
  /** Illuminated fraction of the disc, 0..1. */
  illum: number;
  /** Stable index 0..7 into the eight named lunar phases. */
  index: number;
  name: string;
  /** A moon-phase glyph for the current phase. */
  glyph: string;
  waxing: boolean;
}

const PHASES: readonly { name: string; glyph: string }[] = [
  { name: 'New Moon', glyph: '🌑' },
  { name: 'Waxing Crescent', glyph: '🌒' },
  { name: 'First Quarter', glyph: '🌓' },
  { name: 'Waxing Gibbous', glyph: '🌔' },
  { name: 'Full Moon', glyph: '🌕' },
  { name: 'Waning Gibbous', glyph: '🌖' },
  { name: 'Last Quarter', glyph: '🌗' },
  { name: 'Waning Crescent', glyph: '🌘' }
];

/** Current lunar phase and illumination. */
export function moonPhaseNow(date: Date): MoonPhaseNow {
  const angle = MoonPhase(date);
  const illum = Illumination(Body.Moon, MakeTime(date)).phase_fraction;
  // Eight 45°-wide bins centred on the named phases.
  const index = Math.floor(((angle + 22.5) % 360) / 45);
  return { angle, illum, index, name: PHASES[index].name, glyph: PHASES[index].glyph, waxing: angle < 180 };
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Geocentric ecliptic longitude of a body, degrees. */
function eclipticLongitude(body: Body, date: Date): number {
  return Ecliptic(GeoVector(body, MakeTime(date), true)).elon;
}

/** Smallest signed difference of two angles, degrees, in (−180, 180]. */
function wrap180(delta: number): number {
  let d = ((delta + 180) % 360) - 180;
  if (d <= -180) d += 360;
  return d;
}

const CONJUNCTION_BODIES: readonly { body: Body; id: BodyId; name: string }[] = [
  { body: Body.Mercury, id: 'mercury', name: 'Mercury' },
  { body: Body.Venus, id: 'venus', name: 'Venus' },
  { body: Body.Mars, id: 'mars', name: 'Mars' },
  { body: Body.Jupiter, id: 'jupiter', name: 'Jupiter' },
  { body: Body.Saturn, id: 'saturn', name: 'Saturn' }
];

/**
 * The next conjunction of two naked-eye planets: a daily scan for the day a pair
 * crosses in ecliptic longitude. Returns the first crossing found, so scanning
 * forward hands back the soonest one and stops early.
 */
function nextConjunction(start: Date): SkyEvent | null {
  const dayMs = 86400000;
  let previous = CONJUNCTION_BODIES.map((b) => eclipticLongitude(b.body, start));

  for (let day = 1; day <= 900; day++) {
    const date = new Date(start.getTime() + day * dayMs);
    const current = CONJUNCTION_BODIES.map((b) => eclipticLongitude(b.body, date));

    for (let i = 0; i < CONJUNCTION_BODIES.length; i++) {
      for (let j = i + 1; j < CONJUNCTION_BODIES.length; j++) {
        const before = wrap180(previous[i] - previous[j]);
        const after = wrap180(current[i] - current[j]);
        // A sign change across ±0, not a wrap past ±180, is a longitude crossing.
        // Refine the 24-hour bracket by bisection to sub-second accuracy.
        if (before !== 0 && Math.sign(before) !== Math.sign(after) && Math.abs(before) < 90) {
          let lo = date.getTime() - dayMs;
          let hi = date.getTime();
          let diffLo = before;
          for (let step = 0; step < 20; step++) {
            const mid = (lo + hi) * 0.5;
            const midDate = new Date(mid);
            const diffMid = wrap180(
              eclipticLongitude(CONJUNCTION_BODIES[i].body, midDate) -
                eclipticLongitude(CONJUNCTION_BODIES[j].body, midDate)
            );
            if (diffMid === 0) {
              lo = hi = mid;
              break;
            }
            if (Math.sign(diffMid) === Math.sign(diffLo)) {
              lo = mid;
              diffLo = diffMid;
            } else {
              hi = mid;
            }
          }
          const exactDate = new Date((lo + hi) * 0.5);
          const separation = angularSeparation(CONJUNCTION_BODIES[i].body, CONJUNCTION_BODIES[j].body, exactDate);
          return {
            id: 'conjunction',
            label: `${CONJUNCTION_BODIES[i].name} & ${CONJUNCTION_BODIES[j].name}`,
            date: exactDate,
            detail: `in conjunction, ${separation.toFixed(1)}° apart`,
            focusBody: CONJUNCTION_BODIES[i].id,
            meta: {
              conjunctionPair: [CONJUNCTION_BODIES[i].id, CONJUNCTION_BODIES[j].id],
              separationDeg: separation
            }
          };
        }
      }
    }
    previous = current;
  }
  return null;
}

/** Angle between two bodies as seen from Earth, degrees. */
function angularSeparation(a: Body, b: Body, date: Date): number {
  const time = MakeTime(date);
  const va = GeoVector(a, time, true);
  const vb = GeoVector(b, time, true);
  const dot = va.x * vb.x + va.y * vb.y + va.z * vb.z;
  const cos = dot / (Math.hypot(va.x, va.y, va.z) * Math.hypot(vb.x, vb.y, vb.z));
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

/**
 * Finds the soonest Galilean moon umbra shadow transit across Jupiter's sunlit
 * cloud deck by scanning Io, Europa and Ganymede in 20-minute steps and
 * refining the closest Sun–Jupiter line alignment by golden-section search.
 */
function nextGalileanShadowTransit(start: Date): SkyEvent | null {
  const jupiterRadiusKm = getBodyRecord('jupiter').radiusKm;
  const moons: ReadonlyArray<{ id: 'io' | 'europa' | 'ganymede'; name: string; orbitKm: number }> = [
    { id: 'io', name: 'Io', orbitKm: getBodyRecord('io').orbitRadiusKm! },
    { id: 'europa', name: 'Europa', orbitKm: getBodyRecord('europa').orbitRadiusKm! },
    { id: 'ganymede', name: 'Ganymede', orbitKm: getBodyRecord('ganymede').orbitRadiusKm! }
  ];

  // Impact parameter in Jupiter radii (Infinity when behind Jupiter on the night side).
  const impactParam = (moonId: 'io' | 'europa' | 'ganymede', orbitKm: number, tMs: number): number => {
    const t = new Date(tMs);
    const jup = getHeliocentric('jupiter', t);
    const jLen = Math.hypot(jup.x, jup.y, jup.z) || 1;
    // Unit vector from Jupiter toward the Sun in EQJ.
    const sx = -jup.x / jLen;
    const sy = -jup.y / jLen;
    const sz = -jup.z / jLen;
    const m = moonDirection(moonId, t);
    if (!m) return Infinity;
    const dot = m.x * sx + m.y * sy + m.z * sz;
    if (dot <= 0) return Infinity;
    const perpSin = Math.sqrt(Math.max(0, 1 - dot * dot));
    return (orbitKm * perpSin) / jupiterRadiusKm;
  };

  const stepMs = 20 * 60_000; // 20 min
  const startMs = start.getTime();
  // Io transits every 1.77 days; scanning 4 days guarantees at least two candidates.
  const steps = Math.ceil((4 * 86_400_000) / stepMs);
  let best: { moonId: 'io' | 'europa' | 'ganymede'; name: string; peakMs: number } | null = null;

  for (const moon of moons) {
    let prev = impactParam(moon.id, moon.orbitKm, startMs);
    let curr = impactParam(moon.id, moon.orbitKm, startMs + stepMs);
    for (let k = 2; k <= steps; k++) {
      const nextMs = startMs + k * stepMs;
      const next = impactParam(moon.id, moon.orbitKm, nextMs);
      if (curr < 0.94 && curr <= prev && curr <= next) {
        // Refine local minimum inside [nextMs - 2*stepMs, nextMs] to ~15 s.
        let lo = nextMs - 2 * stepMs;
        let hi = nextMs;
        for (let iter = 0; iter < 12; iter++) {
          const m1 = lo + (hi - lo) / 3;
          const m2 = hi - (hi - lo) / 3;
          if (impactParam(moon.id, moon.orbitKm, m1) < impactParam(moon.id, moon.orbitKm, m2)) {
            hi = m2;
          } else {
            lo = m1;
          }
        }
        const peakMs = (lo + hi) * 0.5;
        if (!best || peakMs < best.peakMs) {
          best = { moonId: moon.id, name: moon.name, peakMs };
        }
        break;
      }
      prev = curr;
      curr = next;
    }
  }

  if (!best) return null;
  return {
    id: 'galilean-shadow',
    label: `${best.name} shadow on Jupiter`,
    date: new Date(best.peakMs),
    detail: 'Galilean umbra transit',
    focusBody: 'jupiter',
    meta: {
      eclipseKind: 'shadow',
      transitBodyId: best.moonId
    }
  };
}

/** The soonest of each kind of event, sorted by date. */
export function upcomingEvents(date: Date): SkyEvent[] {
  const events: SkyEvent[] = [];

  const fullMoon = SearchMoonPhase(180, date, 40);
  if (fullMoon) events.push({ id: 'full', label: 'Full Moon', date: fullMoon.date, detail: 'the Moon fully lit', focusBody: 'moon' });
  const newMoon = SearchMoonPhase(0, date, 40);
  if (newMoon) events.push({ id: 'new', label: 'New Moon', date: newMoon.date, detail: 'the Moon between us and the Sun', focusBody: 'moon' });

  const solar = SearchGlobalSolarEclipse(date);
  events.push({
    id: 'solar',
    label: 'Solar eclipse',
    date: solar.peak.date,
    detail: `${capitalise(solar.kind)}, somewhere on Earth`,
    focusBody: 'earth',
    meta: { eclipseKind: solar.kind }
  });

  const lunar = SearchLunarEclipse(date);
  events.push({
    id: 'lunar',
    label: 'Lunar eclipse',
    date: lunar.peak.date,
    detail: `${capitalise(lunar.kind)}`,
    focusBody: 'moon',
    meta: { eclipseKind: lunar.kind }
  });

  const mercuryTransit = SearchTransit(Body.Mercury, date);
  const venusTransit = SearchTransit(Body.Venus, date);
  const transit = mercuryTransit.peak.date <= venusTransit.peak.date
    ? { info: mercuryTransit, name: 'Mercury', id: 'mercury' as BodyId }
    : { info: venusTransit, name: 'Venus', id: 'venus' as BodyId };
  events.push({
    id: 'transit',
    label: `Transit of ${transit.name}`,
    date: transit.info.peak.date,
    detail: 'across the face of the Sun',
    focusBody: 'sun',
    meta: { transitBodyId: transit.id }
  });

  const galileanShadow = nextGalileanShadowTransit(date);
  if (galileanShadow) events.push(galileanShadow);

  const conjunction = nextConjunction(date);
  if (conjunction) events.push(conjunction);

  return events.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** A concise physical explanation paired with the event-navigation action. */
export function eventNarrative(event: SkyEvent): string {
  switch (event.id) {
    case 'full': return 'Earth is between the Sun and Moon; the lunar near side faces sunlight.';
    case 'new': return 'The Moon is near the Sun’s direction, so its illuminated hemisphere faces away from Earth.';
    case 'solar': return 'At peak, the Moon’s shadow geometry aligns with Earth. Visibility remains location-dependent.';
    case 'lunar': return 'The Moon passes through Earth’s shadow; the precise appearance depends on the umbra crossing.';
    case 'galilean-shadow': return 'A Galilean moon passes between the Sun and Jupiter, casting a sharp dark umbra dot across the Jovian cloud bands.';
    case 'transit': return 'The planet crosses the Sun’s apparent disc. Safe solar filtration is required for any observation.';
    case 'conjunction': return 'The bodies share nearly the same ecliptic longitude as viewed from Earth; they remain far apart in space.';
    default: return event.detail;
  }
}
