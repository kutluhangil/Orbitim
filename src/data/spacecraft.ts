import { getHeliocentric, type EquatorialVec } from '../lib/ephemeris/positions';
import { elementsAtEpoch, propagateElements, orbitSample, type OrbitalElements } from '../lib/ephemeris/cometOrbit';

/**
 * Active deep-space craft, placed live from real trajectory data — the same
 * clock that moves the planets moves them.
 *
 * Three motion models, each chosen to be honest for the "now" the app opens on:
 *
 * - `coast`: a real JPL Horizons state vector plus straight-line drift. The
 *   Voyagers and New Horizons are ballistic and so far from the Sun that its
 *   pull is negligible, so a constant-velocity coast from a recent epoch tracks
 *   them to well under a scene pixel across any span a visitor scrubs.
 * - `orbit`: a heliocentric ellipse from real osculating elements. Parker's
 *   orbit is reshaped by Venus flybys, so this is its post-final-flyby orbit —
 *   correct for the present, and the trace it will keep repeating.
 * - `lagrange`: JWST holds station at the Sun–Earth L2 point, 1.5 million km
 *   beyond the Earth along the Sun–Earth line. It rides the real Earth position,
 *   so it is always where it should be; the small halo orbit is below scene
 *   scale and left out.
 *
 * Every position is in the J2000 mean-equator (EQJ) frame, matching the planets.
 */

const AU_KM = 149597870.7;
/** Epoch of the coast state vectors: 2024-Jan-01 12:00 TDB (JD 2460311.0). */
const COAST_EPOCH_MS = Date.UTC(2024, 0, 1, 12, 0, 0);

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface LocalizedText {
  en: string;
  tr: string;
}

interface MissionDossier {
  /** UTC launch instant, kept as data so the displayed date can follow the UI language. */
  launchDate: string;
  purpose: LocalizedText;
  milestone: LocalizedText;
  sourceUrl: string;
}

type SpacecraftModel =
  /** EQJ heliocentric state vector (km, km/s) drifted at constant velocity. */
  | { kind: 'coast'; posKm: Vec3; velKmS: Vec3 }
  /** Heliocentric ellipse from osculating elements. */
  | { kind: 'orbit'; elements: OrbitalElements }
  /** Fixed distance beyond Earth along the Sun–Earth line (a Lagrange point). */
  | { kind: 'lagrange'; offsetAU: number }
  /** Planetary orbiter tracking its host world when scrubbing outside the live Horizons window. */
  | { kind: 'orbiter'; host: 'mercury'; offsetAU: number };

export interface Spacecraft {
  id: string;
  name: string;
  agency: string;
  /** Launch year. */
  launched: number;
  note: string;
  /** NASA-source-backed facts shown in the inspection dossier. */
  dossier: MissionDossier;
  /** UI accent colour. */
  color: string;
  model: SpacecraftModel;
}

/** A single heliocentric state vector returned by JPL Horizons for an exact epoch. */
export interface SpacecraftLiveState {
  epochMs: number;
  position: EquatorialVec;
  /** Heliocentric EQJ velocity in AU/day, used for short-horizon propagation around epoch. */
  velocity?: EquatorialVec;
  source: string;
}

export const SPACECRAFT: readonly Spacecraft[] = [
  {
    id: 'voyager1', name: 'Voyager 1', agency: 'NASA', launched: 1977, color: '#f0cf6a',
    note: 'The farthest human-made object; crossed into interstellar space in 2012.',
    dossier: {
      launchDate: '1977-09-05T12:56:00Z',
      purpose: {
        en: 'Survey Jupiter, Saturn and their moons, then extend observation beyond the outer planets.',
        tr: 'Jüpiter, Satürn ve uydularını incelemek; ardından gözlemleri dış gezegenlerin ötesine taşımak.'
      },
      milestone: {
        en: 'Became the most distant human-made object and began the Voyager Interstellar Mission in 1990.',
        tr: 'İnsan yapımı en uzak nesne oldu ve 1990’da Voyager Yıldızlararası Görevi başladı.'
      },
      sourceUrl: 'https://science.nasa.gov/mission/voyager/mission-overview/'
    },
    model: {
      kind: 'coast',
      posKm: { x: -4.631799230306935e9, y: -2.324857027363158e10, z: 5.13234065157972e9 },
      velKmS: { x: -2.07159840493828, y: -16.40150864039787, z: 3.616524180084292 }
    }
  },
  {
    id: 'voyager2', name: 'Voyager 2', agency: 'NASA', launched: 1977, color: '#d6ae52',
    note: 'The only craft to visit all four giant planets; interstellar since 2018.',
    dossier: {
      launchDate: '1977-08-20T14:29:44Z',
      purpose: {
        en: 'Survey the outer planets and their moons, using the rare giant-planet alignment.',
        tr: 'Nadir dev gezegen hizalanmasından yararlanarak dış gezegenleri ve uydularını incelemek.'
      },
      milestone: {
        en: 'Remains the only spacecraft to have visited Uranus and Neptune.',
        tr: 'Uranüs ve Neptün’ü ziyaret etmiş tek uzay aracı olarak kalıyor.'
      },
      sourceUrl: 'https://science.nasa.gov/mission/voyager/mission-overview/'
    },
    model: {
      kind: 'coast',
      posKm: { x: 5.602831338260554e9, y: -8.784856820372715e9, z: -1.736487168105077e10 },
      velKmS: { x: 4.212946105205712, y: -4.064231212147768, z: -14.1144323725803 }
    }
  },
  {
    id: 'newhorizons', name: 'New Horizons', agency: 'NASA', launched: 2006, color: '#8fb8e0',
    note: 'Flew past Pluto in 2015 and Arrokoth in 2019; now deep in the Kuiper Belt.',
    dossier: {
      launchDate: '2006-01-19T19:00:00Z',
      purpose: {
        en: 'Study Pluto, its moons and other objects in the Kuiper Belt.',
        tr: 'Plüton’u, uydularını ve Kuiper Kuşağı’ndaki diğer cisimleri incelemek.'
      },
      milestone: {
        en: 'Made the first close exploration of Pluto in 2015 and Arrokoth in 2019.',
        tr: '2015’te Plüton’un, 2019’da ise Arrokoth’un ilk yakın incelemesini gerçekleştirdi.'
      },
      sourceUrl: 'https://science.nasa.gov/mission/new-horizons/'
    },
    model: {
      kind: 'coast',
      posKm: { x: 2.656826580884252e9, y: -7.669092004818518e9, z: -2.998142360366777e9 },
      velKmS: { x: 5.352098535881597, y: -11.75899429076954, z: -4.557443480319527 }
    }
  },
  {
    id: 'parker', name: 'Parker Solar Probe', agency: 'NASA', launched: 2018, color: '#ff8a5c',
    note: 'Dives through the Sun’s corona — the fastest object ever built.',
    dossier: {
      launchDate: '2018-08-12T07:31:00Z',
      purpose: {
        en: 'Sample the solar corona and investigate the solar wind, magnetic fields and energetic particles.',
        tr: 'Güneş koronası örneklemek; güneş rüzgârını, manyetik alanları ve enerjik parçacıkları incelemek.'
      },
      milestone: {
        en: 'Became the first spacecraft to fly through the Sun’s corona in 2021.',
        tr: '2021’de Güneş’in koronasından geçen ilk uzay aracı oldu.'
      },
      sourceUrl: 'https://science.nasa.gov/mission/parker-solar-probe/'
    },
    model: {
      kind: 'orbit',
      elements: elementsAtEpoch({
        semiMajorAU: 0.388495, eccentricity: 0.881928, inclinationDeg: 3.3954,
        ascendingNodeDeg: 76.6492, argPerihelionDeg: 68.4561, meanAnomalyDeg: 285.1824,
        epochMs: Date.UTC(2025, 5, 1, 0, 0, 0)
      })
    }
  },
  {
    id: 'jwst', name: 'James Webb', agency: 'NASA · ESA · CSA', launched: 2021, color: '#ffd27a',
    note: 'Infrared observatory holding station at the Sun–Earth L2 point.',
    dossier: {
      launchDate: '2021-12-25T12:20:00Z',
      purpose: {
        en: 'Observe the universe in infrared, from the first galaxies to exoplanets and our own solar system.',
        tr: 'İlk galaksilerden ötegezegenlere ve kendi Güneş Sistemimize kadar evreni kızılötesinde gözlemek.'
      },
      milestone: {
        en: 'Operates from a halo orbit around the Sun–Earth L2 point, about 1.5 million kilometres beyond Earth.',
        tr: 'Dünya’nın yaklaşık 1,5 milyon kilometre ötesindeki Güneş–Dünya L2 noktası çevresinde halo yörüngesinde çalışır.'
      },
      sourceUrl: 'https://science.nasa.gov/mission/webb/'
    },
    model: { kind: 'lagrange', offsetAU: 0.01003 }
  },
  {
    id: 'bepicolombo', name: 'BepiColombo', agency: 'ESA · JAXA', launched: 2018, color: '#c4b5fd',
    note: 'Dual-orbiter mission operating at Mercury after its November 2026 orbit insertion.',
    dossier: {
      launchDate: '2018-10-20T01:45:28Z',
      purpose: {
        en: 'Map Mercury’s surface, interior structure, exosphere and magnetosphere with two dedicated orbiters (MPO & Mio).',
        tr: 'İki ayrı yörünge aracıyla (MPO ve Mio) Merkür’ün yüzeyini, iç yapısını, ekzosferini ve manyetosferini haritalamak.'
      },
      milestone: {
        en: 'Completed nine planetary flybys and entered Mercury orbit on 21 November 2026.',
        tr: 'Dokuz gezegen yakın geçişini tamamlayıp 21 Kasım 2026’da Merkür yörüngesine yerleşti.'
      },
      sourceUrl: 'https://www.esa.int/Science_Exploration/Space_Science/BepiColombo'
    },
    model: { kind: 'orbiter', host: 'mercury', offsetAU: 0.002 }
  },
  {
    id: 'europaclipper', name: 'Europa Clipper', agency: 'NASA', launched: 2024, color: '#7dd3fc',
    note: 'En route to Jupiter to perform nearly 50 close flybys of the ocean moon Europa.',
    dossier: {
      launchDate: '2024-10-14T16:06:00Z',
      purpose: {
        en: 'Investigate whether Jupiter’s icy moon Europa hosts conditions capable of supporting life beneath its frozen crust.',
        tr: 'Jüpiter’in buzlu uydusu Europa’nın donmuş kabuğu altındaki okyanusta yaşamı destekleyebilecek koşullar olup olmadığını araştırmak.'
      },
      milestone: {
        en: 'Completed its Mars (2025) and Earth (Dec 2026) gravity assists on the trajectory to Jupiter arrival in 2030.',
        tr: '2030 Jüpiter varışı yolunda Mars (2025) ve Dünya (Aralık 2026) kütleçekim sapanlarını tamamladı.'
      },
      sourceUrl: 'https://europa.nasa.gov/'
    },
    model: {
      kind: 'orbit',
      elements: elementsAtEpoch({
        semiMajorAU: 3.235574, eccentricity: 0.710206, inclinationDeg: 2.9498,
        ascendingNodeDeg: 71.3537, argPerihelionDeg: 331.8498, meanAnomalyDeg: 8.1113,
        epochMs: Date.UTC(2026, 11, 31, 6, 24, 0)
      })
    }
  },
  {
    id: 'juice', name: 'JUICE', agency: 'ESA', launched: 2023, color: '#93c5fd',
    note: 'ESA’s Jupiter Icy Moons Explorer bound for Ganymede, Callisto and Europa.',
    dossier: {
      launchDate: '2023-04-14T12:14:29Z',
      purpose: {
        en: 'Characterise Jupiter’s ocean-bearing moons Ganymede, Callisto and Europa and enter orbit around Ganymede.',
        tr: 'Jüpiter’in okyanus barındıran uyduları Ganymede, Callisto ve Europa’yı incelemek ve Ganymede yörüngesine yerleşmek.'
      },
      milestone: {
        en: 'Performed the first-ever lunar-Earth double gravity assist (2024), Venus flyby (2025) and Earth flyby (Sep 2026).',
        tr: 'Tarihteki ilk Ay–Dünya çift kütleçekim sapanını (2024), Venüs geçişini (2025) ve Dünya geçişini (Eylül 2026) tamamladı.'
      },
      sourceUrl: 'https://www.esa.int/Science_Exploration/Space_Science/Juice'
    },
    model: {
      kind: 'orbit',
      elements: elementsAtEpoch({
        semiMajorAU: 1.630558, eccentricity: 0.478908, inclinationDeg: 0.0044,
        ascendingNodeDeg: 177.6851, argPerihelionDeg: 245.2547, meanAnomalyDeg: 24.2858,
        epochMs: Date.UTC(2026, 11, 31, 6, 24, 0)
      })
    }
  },
  {
    id: 'psyche', name: 'Psyche', agency: 'NASA', launched: 2023, color: '#f9a8d4',
    note: 'Solar-electric mission cruising toward the metal-rich main-belt asteroid 16 Psyche.',
    dossier: {
      launchDate: '2023-10-13T14:19:43Z',
      purpose: {
        en: 'Explore 16 Psyche — a unique metal-rich asteroid thought to preserve the exposed core material of an early planetesimal.',
        tr: 'Erken bir gezegenimsinin açığa çıkmış metalik çekirdek malzemesini barındırdığı düşünülen 16 Psyche asteroitini keşfetmek.'
      },
      milestone: {
        en: 'Completed its Mars gravity assist in May 2026 and is cruising toward 16 Psyche orbit arrival in 2029.',
        tr: 'Mayıs 2026 Mars kütleçekim sapanını tamamladı ve 2029’daki 16 Psyche yörünge varışına doğru ilerliyor.'
      },
      sourceUrl: 'https://science.nasa.gov/mission/psyche/'
    },
    model: {
      kind: 'orbit',
      elements: elementsAtEpoch({
        semiMajorAU: 2.165657, eccentricity: 0.332835, inclinationDeg: 2.7580,
        ascendingNodeDeg: 157.1420, argPerihelionDeg: 231.8681, meanAnomalyDeg: 62.0503,
        epochMs: Date.UTC(2026, 11, 31, 6, 24, 0)
      })
    }
  },
  {
    id: 'mmx', name: 'MMX', agency: 'JAXA', launched: 2026, color: '#fca5a5',
    note: 'Martian Moons eXploration sample-return spacecraft en route to Mars and Phobos.',
    dossier: {
      launchDate: '2026-10-19T19:41:03Z',
      purpose: {
        en: 'Investigate Phobos and Deimos, deploy the IDEFIX rover onto Phobos and return a surface sample to Earth.',
        tr: 'Phobos ve Deimos’u incelemek, IDEFIX gezginini Phobos’a indirmek ve Dünya’ya yüzey örneği getirmek.'
      },
      milestone: {
        en: 'Launched atop an H3 rocket from Tanegashima in October 2026; Mars orbit insertion scheduled for August 2027.',
        tr: 'Ekim 2026’da Tanegashima’dan H3 roketiyle fırlatıldı; Mars yörünge girişi Ağustos 2027’de planlanıyor.'
      },
      sourceUrl: 'https://www.mmx.jaxa.jp/en/'
    },
    model: {
      kind: 'orbit',
      elements: elementsAtEpoch({
        semiMajorAU: 1.269266, eccentricity: 0.220000, inclinationDeg: 0.5472,
        ascendingNodeDeg: 25.5355, argPerihelionDeg: 15.1359, meanAnomalyDeg: 40.8341,
        epochMs: Date.UTC(2026, 11, 31, 6, 24, 0)
      })
    }
  }
];

/** True once the simulation clock has reached the spacecraft's UTC launch instant. */
export function isSpacecraftActive(craft: Spacecraft, date: Date): boolean {
  return date.getTime() >= Date.parse(craft.dossier.launchDate);
}

/** Live heliocentric position (EQJ, AU) of a craft at an instant. */
export function spacecraftPosition(craft: Spacecraft, date: Date, live?: SpacecraftLiveState): EquatorialVec {
  const m = craft.model;
  if (live) {
    const dtMs = date.getTime() - live.epochMs;
    const absDtMs = Math.abs(dtMs);
    if (absDtMs <= 60_000) return live.position;
    // Propagate ballistically from the daily Horizons snapshot within a bounded
    // window where straight-line velocity drift stays far below a scene pixel
    // (±7 days for deep-space coasting craft; ±6 hours for tight inner orbits).
    const maxWindowMs =
      m.kind === 'coast'
        ? 7 * 86_400_000
        : m.kind === 'lagrange'
          ? 2 * 86_400_000
          : m.kind === 'orbiter'
            ? 3 * 3_600_000
            : 12 * 3_600_000;
    if (live.velocity && absDtMs <= maxWindowMs) {
      const dtDays = dtMs / 86_400_000;
      return {
        x: live.position.x + live.velocity.x * dtDays,
        y: live.position.y + live.velocity.y * dtDays,
        z: live.position.z + live.velocity.z * dtDays
      };
    }
  }
  if (m.kind === 'coast') {
    const days = (date.getTime() - COAST_EPOCH_MS) / 86400000;
    const kmToAuPerDay = 86400 / AU_KM;
    return {
      x: m.posKm.x / AU_KM + m.velKmS.x * kmToAuPerDay * days,
      y: m.posKm.y / AU_KM + m.velKmS.y * kmToAuPerDay * days,
      z: m.posKm.z / AU_KM + m.velKmS.z * kmToAuPerDay * days
    };
  }
  if (m.kind === 'orbit') return propagateElements(m.elements, date);
  if (m.kind === 'orbiter') {
    const host = getHeliocentric(m.host, date);
    const r = Math.hypot(host.x, host.y, host.z) || 1;
    const scale = (r + m.offsetAU) / r;
    return { x: host.x * scale, y: host.y * scale, z: host.z * scale };
  }

  // Lagrange L2: same direction as Earth from the Sun, a fixed distance beyond.
  const earth = getHeliocentric('earth', date);
  const r = Math.hypot(earth.x, earth.y, earth.z);
  const scale = (r + m.offsetAU) / r;
  return { x: earth.x * scale, y: earth.y * scale, z: earth.z * scale };
}

/** The closed heliocentric ellipse for an orbiting craft, or null for the rest. */
export function spacecraftOrbit(craft: Spacecraft): EquatorialVec[] | null {
  return craft.model.kind === 'orbit' ? orbitSample(craft.model.elements, 360) : null;
}
