import type { AppLanguage } from '../ui/i18n';

export interface DeepSkySkyMarker {
  id: string;
  /** Short sky-chart code placed beside the celestial reticle (e.g. M31, M42). */
  code: string;
  /** Query key matching `public/data/deep-sky.json` / NASA IPAC NED. */
  nedQuery: string;
  /** Optional id into `DEEP_SKY_TARGETS` when a credited Hubble/Webb photo is bundled. */
  galleryId?: string;
  /** Right Ascension in J2000 decimal degrees (0..360). */
  raDeg: number;
  /** Declination in J2000 decimal degrees (-90..+90). */
  decDeg: number;
  /** Visual accent colour by object class. */
  color: string;
  en: { name: string; kind: string; distance: string; note: string };
  tr: { name: string; kind: string; distance: string; note: string };
}

/**
 * Iconic Messier and extragalactic landmarks anchored at their real J2000
 * equatorial coordinates (RA, Dec) on the celestial sphere — the exact same
 * frame as our 19,054 Hipparcos stars and 88 IAU constellation figures.
 */
export const DEEP_SKY_SKY_MARKERS: readonly DeepSkySkyMarker[] = [
  {
    id: 'm31',
    code: 'M31',
    nedQuery: 'M31',
    galleryId: 'm31',
    raDeg: 10.68479,
    decDeg: 41.26907,
    color: '#c4b5fd',
    en: {
      name: 'Andromeda Galaxy',
      kind: 'Spiral galaxy',
      distance: '2.54 million ly',
      note: 'Nearest major spiral galaxy to the Milky Way; visible to the naked eye under dark skies.'
    },
    tr: {
      name: 'Andromeda Galaksisi',
      kind: 'Sarmal galaksi',
      distance: '2,54 milyon ışık yılı',
      note: 'Samanyolu’na en yakın büyük sarmal galaksi; karanlık gökyüzünde çıplak gözle seçilebilir.'
    }
  },
  {
    id: 'm42',
    code: 'M42',
    nedQuery: 'M42',
    raDeg: 83.81866,
    decDeg: -5.38968,
    color: '#f9a8d4',
    en: {
      name: 'Orion Nebula',
      kind: 'Diffuse H II nebula',
      distance: '1,344 ly',
      note: 'Closest massive star-forming region to Earth, illuminating the sword of Orion.'
    },
    tr: {
      name: 'Orion Bulutsusu',
      kind: 'Salma (H II) bulutsusu',
      distance: '1.344 ışık yılı',
      note: 'Dünya’ya en yakın büyük kütleli yıldız oluşum bölgesi; Avcı’nın kılıcında parlar.'
    }
  },
  {
    id: 'm45',
    code: 'M45',
    nedQuery: 'M45',
    raDeg: 56.75,
    decDeg: 24.1167,
    color: '#93c5fd',
    en: {
      name: 'Pleiades',
      kind: 'Open star cluster',
      distance: '444 ly',
      note: 'Young hot B-type stars in Taurus wrapped in delicate interstellar reflection dust.'
    },
    tr: {
      name: 'Ülker (Pleiades)',
      kind: 'Açık yıldız kümesi',
      distance: '444 ışık yılı',
      note: 'Boğa takımyıldızında yansıma tozlarıyla sarılı genç ve sıcak B-tipi yıldızlar.'
    }
  },
  {
    id: 'm1',
    code: 'M1',
    nedQuery: 'M1',
    raDeg: 83.63308,
    decDeg: 22.0145,
    color: '#fca5a5',
    en: {
      name: 'Crab Nebula',
      kind: 'Supernova remnant',
      distance: '6,500 ly',
      note: 'Expanding remnant of the 1054 CE supernova powered by a rapidly spinning central pulsar.'
    },
    tr: {
      name: 'Yengeç Bulutsusu',
      kind: 'Süpernova kalıntısı',
      distance: '6.500 ışık yılı',
      note: 'MS 1054 süpernovasından kalan ve merkezdeki hızlı atarca ile beslenen genişleyen kalıntı.'
    }
  },
  {
    id: 'm13',
    code: 'M13',
    nedQuery: 'M13',
    raDeg: 250.42348,
    decDeg: 36.46132,
    color: '#fde68a',
    en: {
      name: 'Hercules Globular Cluster',
      kind: 'Globular cluster',
      distance: '22,200 ly',
      note: 'Ancient sphere of hundreds of thousands of tightly bound halo stars in Hercules.'
    },
    tr: {
      name: 'Herkül Küresel Kümesi',
      kind: 'Küresel yıldız kümesi',
      distance: '22.200 ışık yılı',
      note: 'Herkül takımyıldızında yüz binlerce yaşlı yıldızı barındıran sıkı küresel küme.'
    }
  },
  {
    id: 'm87',
    code: 'M87',
    nedQuery: 'M87',
    raDeg: 187.70593,
    decDeg: 12.39112,
    color: '#fcd34d',
    en: {
      name: 'Virgo A · M87',
      kind: 'Supergiant elliptical galaxy',
      distance: '53.5 million ly',
      note: 'Dominant Virgo Cluster galaxy hosting the 6.5-billion-solar-mass black hole imaged by EHT.'
    },
    tr: {
      name: 'Başak A · M87',
      kind: 'Süperdev eliptik galaksi',
      distance: '53,5 milyon ışık yılı',
      note: 'EHT’nin görüntülediği 6,5 milyar Güneş kütleli kara deliğe ev sahipliği yapan Başak Kümesi devi.'
    }
  },
  {
    id: 'm51',
    code: 'M51',
    nedQuery: 'M51',
    galleryId: 'm51',
    raDeg: 202.48417,
    decDeg: 47.23056,
    color: '#c4b5fd',
    en: {
      name: 'Whirlpool Galaxy',
      kind: 'Interacting spiral galaxy',
      distance: '31 million ly',
      note: 'Classic grand-design spiral interacting gravitationally with companion galaxy NGC 5195.'
    },
    tr: {
      name: 'Girdap Galaksisi',
      kind: 'Etkileşen sarmal galaksi',
      distance: '31 milyon ışık yılı',
      note: 'Eşlikçi galaksi NGC 5195 ile kütleçekimsel etkileşim içindeki klasik sarmal yapı.'
    }
  },
  {
    id: 'm104',
    code: 'M104',
    nedQuery: 'M104',
    galleryId: 'm104',
    raDeg: 189.99763,
    decDeg: -11.62309,
    color: '#ddd6fe',
    en: {
      name: 'Sombrero Galaxy',
      kind: 'Edge-on spiral galaxy',
      distance: '28 million ly',
      note: 'Luminous central bulge bisected by a dark equatorial dust ring in Virgo.'
    },
    tr: {
      name: 'Sombrero Galaksisi',
      kind: 'Kenardan sarmal galaksi',
      distance: '28 milyon ışık yılı',
      note: 'Başak sınırında koyu bir ekvatoral toz halkasıyla bölünen parlak merkez şişkinliği.'
    }
  },
  {
    id: 'm33',
    code: 'M33',
    nedQuery: 'M33',
    raDeg: 23.4621,
    decDeg: 30.65994,
    color: '#c4b5fd',
    en: {
      name: 'Triangulum Galaxy',
      kind: 'Spiral galaxy',
      distance: '2.73 million ly',
      note: 'Third-largest member of the Local Group after Andromeda and the Milky Way.'
    },
    tr: {
      name: 'Üçgen Galaksisi',
      kind: 'Sarmal galaksi',
      distance: '2,73 milyon ışık yılı',
      note: 'Andromeda ve Samanyolu’ndan sonra Yerel Grup’un üçüncü büyük üyesi.'
    }
  },
  {
    id: '3c273',
    code: '3C 273',
    nedQuery: '3C 273',
    raDeg: 187.27792,
    decDeg: 2.05239,
    color: '#67e8f9',
    en: {
      name: 'Quasar 3C 273',
      kind: 'Luminous quasar (z = 0.158)',
      distance: '2.4 billion ly',
      note: 'First quasar ever identified and the optically brightest in Earth’s sky.'
    },
    tr: {
      name: 'Kuasar 3C 273',
      kind: 'Parlak kuasar (z = 0,158)',
      distance: '2,4 milyar ışık yılı',
      note: 'Keşfedilen ilk kuasar ve Dünya gökyüzündeki optik olarak en parlak aktif çekirdek.'
    }
  }
];

export function deepSkyMarkerCopy(marker: DeepSkySkyMarker, language: AppLanguage) {
  return marker[language];
}
