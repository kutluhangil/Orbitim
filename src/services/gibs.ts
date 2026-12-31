import type { AppLanguage } from '../ui/i18n';

export type GibsLayerId = 'trueColor' | 'fires' | 'aerosol' | 'cloudTemp' | 'sst' | 'night';

export interface GibsLayerSpec {
  id: GibsLayerId;
  /** Comma-separated NASA GIBS EPSG:4326 layer identifiers passed to Worldview Snapshots. */
  layers: string;
  instrument: string;
  label: Record<AppLanguage, string>;
  description: Record<AppLanguage, string>;
}

/**
 * Curated daily NASA EOSDIS GIBS layers verified live against the Worldview
 * Snapshot API (`wvs.earthdata.nasa.gov`, CORS `*`, EPSG:4326 global plate).
 */
export const GIBS_LAYERS: readonly GibsLayerSpec[] = [
  {
    id: 'trueColor',
    layers: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor',
    instrument: 'NOAA-20 · VIIRS',
    label: { en: 'True Color', tr: 'Gerçek Renk' },
    description: {
      en: 'Daily corrected-reflectance cloud cover, land and ocean mosaic.',
      tr: 'Günlük düzeltilmiş yansıma bulut örtüsü, kara ve okyanus mozaiği.'
    }
  },
  {
    id: 'fires',
    layers: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor,VIIRS_NOAA20_Thermal_Anomalies_375m_All',
    instrument: 'NOAA-20 · VIIRS 375 m',
    label: { en: 'Active Fires', tr: 'Yangın / Termal' },
    description: {
      en: '375 m thermal anomalies and active fire detections overlaid on true color.',
      tr: 'Gerçek renk üzerinde 375 m termal anomaliler ve aktif yangın tespitleri.'
    }
  },
  {
    id: 'aerosol',
    layers: 'MODIS_Combined_Value_Added_AOD,Coastlines_15m',
    instrument: 'Aqua / Terra · MODIS',
    label: { en: 'Aerosols', tr: 'Aerosol / Toz' },
    description: {
      en: 'Aerosol optical depth highlighting dust storms, smoke plumes and haze.',
      tr: 'Toz fırtınaları, duman bulutları ve pus tabakalarını gösteren aerosol derinliği.'
    }
  },
  {
    id: 'cloudTemp',
    layers: 'MODIS_Aqua_Cloud_Top_Temp_Day,Coastlines_15m',
    instrument: 'Aqua · MODIS IR',
    label: { en: 'Cloud Temp', tr: 'Bulut Sıcaklığı' },
    description: {
      en: 'Daytime infrared cloud-top temperature showing storm heights and frontal bands.',
      tr: 'Fırtına yüksekliğini ve cephe kuşaklarını gösteren kızılötesi bulut tepe sıcaklığı.'
    }
  },
  {
    id: 'sst',
    layers: 'GHRSST_L4_MUR_Sea_Surface_Temperature,Coastlines_15m',
    instrument: 'GHRSST · MUR L4',
    label: { en: 'Sea Temp', tr: 'Deniz Sıcaklığı' },
    description: {
      en: 'Multi-scale ultra-high-resolution global sea surface temperature analysis.',
      tr: 'Çok ölçekli yüksek çözünürlüklü küresel deniz yüzeyi sıcaklığı analizi.'
    }
  },
  {
    id: 'night',
    layers: 'VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance',
    instrument: 'NOAA-20 · VIIRS DNB',
    label: { en: 'Earth at Night', tr: 'Gece Dünya' },
    description: {
      en: 'Daily Day/Night Band radiance capturing city lights, fires and moonlight.',
      tr: 'Şehir ışıkları, yangınlar ve ay ışığı yansımalarını yakalayan gece radyansı.'
    }
  }
];

export const GIBS_MIN_DATE = '2020-01-01';

/** Default UTC date with complete global satellite swath coverage (2 days behind UTC today). */
export function defaultGibsDate(now = new Date()): string {
  const twoDaysAgo = new Date(now.getTime() - 2 * 86_400_000);
  return twoDaysAgo.toISOString().slice(0, 10);
}

/** Latest selectable UTC date (1 day behind UTC today). */
export function maxGibsDate(now = new Date()): string {
  const yesterday = new Date(now.getTime() - 86_400_000);
  return yesterday.toISOString().slice(0, 10);
}

export function clampGibsDate(isoDate: string, now = new Date()): string {
  const max = maxGibsDate(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return defaultGibsDate(now);
  if (isoDate < GIBS_MIN_DATE) return GIBS_MIN_DATE;
  if (isoDate > max) return max;
  return isoDate;
}

export function shiftGibsDate(isoDate: string, deltaDays: number, now = new Date()): string {
  const base = new Date(`${clampGibsDate(isoDate, now)}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return clampGibsDate(base.toISOString().slice(0, 10), now);
}

export function getGibsLayer(id: GibsLayerId): GibsLayerSpec {
  return GIBS_LAYERS.find((layer) => layer.id === id) ?? GIBS_LAYERS[0];
}

export function buildGibsSnapshotUrl(layerId: GibsLayerId, isoDate: string, width = 1024, height = 512): string {
  const spec = getGibsLayer(layerId);
  const date = clampGibsDate(isoDate);
  const url = new URL('https://wvs.earthdata.nasa.gov/api/v1/snapshot');
  url.searchParams.set('REQUEST', 'GetSnapshot');
  url.searchParams.set('TIME', date);
  url.searchParams.set('BBOX', '-90,-180,90,180');
  url.searchParams.set('CRS', 'EPSG:4326');
  url.searchParams.set('LAYERS', spec.layers);
  url.searchParams.set('FORMAT', 'image/jpeg');
  url.searchParams.set('WIDTH', String(width));
  url.searchParams.set('HEIGHT', String(height));
  return url.toString();
}

export function buildWorldviewUrl(layerId: GibsLayerId, isoDate: string): string {
  const spec = getGibsLayer(layerId);
  const date = clampGibsDate(isoDate);
  return `https://worldview.earthdata.nasa.gov/?v=-180,-90,180,90&t=${encodeURIComponent(date)}-T12%3A00%3A00Z&l=${encodeURIComponent(spec.layers)}`;
}
