import { assetUrl } from '../lib/assets';

export type EvidenceClass = 'observed' | 'calculated' | 'operational' | 'reference';

export interface SourceCopy {
  en: string;
  tr: string;
}

export interface SourceRecord {
  id: string;
  evidence: EvidenceClass;
  title: string;
  provider: string;
  sourceUrl: string;
  updateModel: SourceCopy;
  scope: SourceCopy;
  limitation?: SourceCopy;
}

/**
 * The application-level evidence map. It deliberately distinguishes the
 * rendered simulation, archived observations and operational tracking data so
 * a visitor never has to infer that every item is a live NASA observation.
 */
export const SOURCE_REGISTRY: readonly SourceRecord[] = [
  {
    id: 'planetary-ephemeris',
    evidence: 'calculated',
    title: 'Planetary ephemeris',
    provider: 'astronomy-engine · VSOP87',
    sourceUrl: 'https://github.com/cosinekitty/astronomy',
    updateModel: { en: 'Recomputed for the simulation instant', tr: 'Simülasyon anı için yeniden hesaplanır' },
    scope: {
      en: 'Heliocentric solar-system positions and illumination geometry.',
      tr: 'Güneş-merkezli Güneş Sistemi konumları ve aydınlatma geometrisi.'
    }
  },
  {
    id: 'moon-ephemeris',
    evidence: 'calculated',
    title: 'Moon ephemerides',
    provider: 'JPL Horizons · published orbital elements',
    sourceUrl: 'https://ssd.jpl.nasa.gov/horizons/',
    updateModel: { en: 'Calculated at the simulation instant', tr: 'Simülasyon anında hesaplanır' },
    scope: {
      en: 'Instantaneous bearings for supported moons, with source-anchored orbital phases.',
      tr: 'Desteklenen uydular için anlık doğrultular ve kaynağa bağlı yörünge evreleri.'
    },
    limitation: {
      en: 'Some secondary moons use mean elements; their short-period perturbations are not presented as precision navigation.',
      tr: 'Bazı ikincil uydular ortalama elemanlarla hesaplanır; kısa dönemli pertürbasyonlar hassas navigasyon gibi sunulmaz.'
    }
  },
  {
    id: 'surface-assets',
    evidence: 'observed',
    title: 'Rendered surfaces and moon models',
    provider: 'NASA / USGS / JPL · Solar System Scope CC BY 4.0',
    sourceUrl: assetUrl('/textures/ATTRIBUTION.md'),
    updateModel: { en: 'Versioned project assets', tr: 'Sürümlü proje varlıkları' },
    scope: {
      en: 'Published global mosaics and official NASA 3D Resources models where coverage permits.',
      tr: 'Kapsamın izin verdiği yerde yayımlanmış küresel mozaikler ve resmî NASA 3D Resources modelleri.'
    },
    limitation: {
      en: 'Solar System Scope maps are NASA-derived, licensed third-party assets; they are not labelled as direct NASA imagery.',
      tr: 'Solar System Scope haritaları NASA türevlidir ve üçüncü taraf lisanslı varlıklardır; doğrudan NASA görüntüsü diye etiketlenmez.'
    }
  },
  {
    id: 'planetary-facts',
    evidence: 'reference',
    title: 'Planetary constants',
    provider: 'NASA Planetary Fact Sheet',
    sourceUrl: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/',
    updateModel: { en: 'Checked when the project data is revised', tr: 'Proje verisi yenilenirken kontrol edilir' },
    scope: {
      en: 'Radii, masses, gravity, rotation and atmosphere facts in object dossiers.',
      tr: 'Nesne dosyalarındaki yarıçap, kütle, yerçekimi, dönüş ve atmosfer bilgileri.'
    }
  },
  {
    id: 'nasa-observations',
    evidence: 'observed',
    title: 'Earth, solar and space-weather observations',
    provider: 'NASA EPIC · GIBS · SDO · DONKI',
    sourceUrl: 'https://api.nasa.gov/',
    updateModel: { en: 'Live browser fetch with daily synced snapshot fallback', tr: 'Canlı tarayıcı isteği ve günlük senkronize anlık görüntü yedeği' },
    scope: {
      en: 'Observed EPIC full-disc Earth, date-selectable GIBS daily Earth layers (VIIRS/MODIS/GHRSST), SDO HMI/AIA solar channels and DONKI solar reports.',
      tr: 'Gözlemlenmiş EPIC tam disk Dünya, tarih seçilebilir GIBS günlük Dünya katmanları (VIIRS/MODIS/GHRSST), SDO HMI/AIA Güneş kanalları ve DONKI raporları.'
    }
  },
  {
    id: 'dsn-now',
    evidence: 'operational',
    title: 'Deep Space Network live radio links',
    provider: 'NASA/JPL Deep Space Network Now',
    sourceUrl: 'https://eyes.nasa.gov/apps/dsn-now/',
    updateModel: { en: 'Live browser XML feed with synced snapshot fallback', tr: 'Canlı tarayıcı XML akışı ve senkronize anlık görüntü yedeği' },
    scope: {
      en: 'Active Goldstone, Madrid and Canberra dish assignments, frequency bands, data rates and light-time links to deep-space missions.',
      tr: 'Goldstone, Madrid ve Canberra anten atamaları, frekans bantları, veri hızları ve derin uzay görevleriyle ışık hızı radyo bağlantıları.'
    },
    limitation: {
      en: 'Only links explicitly marked active in the JPL DSN feed are drawn; radio wave packets illustrate one-way light direction rather than live phase telemetry.',
      tr: 'Yalnızca JPL DSN akışında aktif bildirilen bağlantılar çizilir; radyo dalgası paketleri canlı faz telemetrisi değil, tek yönlü ışık doğrultusunu gösterir.'
    }
  },
  {
    id: 'jpl-services',
    evidence: 'operational',
    title: 'Mission vectors and close approaches',
    provider: 'JPL Horizons · CNEOS',
    sourceUrl: 'https://ssd.jpl.nasa.gov/api.html',
    updateModel: { en: 'Daily GitHub Actions synced static snapshots', tr: 'GitHub Actions ile günlük senkronize statik anlık görüntüler' },
    scope: {
      en: 'Spacecraft state vectors and selected near-Earth-object close-approach records.',
      tr: 'Uzay aracı durum vektörleri ve seçili Dünya’ya yakın cisim geçiş kayıtları.'
    }
  },
  {
    id: 'archive-catalogues',
    evidence: 'observed',
    title: 'Exoplanet and deep-sky catalogues',
    provider: 'NASA Exoplanet Archive · NASA/IPAC NED',
    sourceUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/API_resources.html',
    updateModel: { en: 'Daily synced static snapshots, fetched on demand', tr: 'Günlük senkronize statik anlık görüntüler, istek üzerine alınır' },
    scope: {
      en: 'Confirmed exoplanet records and bounded named extragalactic-object resolution.',
      tr: 'Doğrulanmış ötegezegen kayıtları ve sınırlı adlı ekstragalaktik nesne çözümleme.'
    },
    limitation: {
      en: 'The Atlas is not an all-sky download or a claim to render every galaxy.',
      tr: 'Atlas, tam gökyüzü indirmesi ya da her galaksiyi renderlama iddiası değildir.'
    }
  },
  {
    id: 'tle-tracking',
    evidence: 'operational',
    title: 'Operational satellite tracking',
    provider: 'CelesTrak TLE · SGP4',
    sourceUrl: 'https://celestrak.org/',
    updateModel: { en: 'Element age and fetch age shown beside predictions', tr: 'Eleman yaşı ve indirme yaşı tahminlerin yanında gösterilir' },
    scope: {
      en: 'ISS, Starlink and selected constellation propagation in the browser.',
      tr: 'Tarayıcı içinde ISS, Starlink ve seçili takımyıldızlarının yayılımı.'
    },
    limitation: {
      en: 'This is operational orbital data, not a NASA data service; accuracy degrades as the TLE epoch ages.',
      tr: 'Bu, NASA veri servisi değil operasyonel yörünge verisidir; TLE epoğu yaşlandıkça doğruluk azalır.'
    }
  }
];
