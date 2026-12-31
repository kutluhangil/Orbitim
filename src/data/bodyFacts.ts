import type { BodyId } from '../lib/ephemeris/bodies';

/**
 * Static fact sheet. Every value is from the NASA Planetary Fact Sheet
 * (https://nssdc.gsfc.nasa.gov/planetary/factsheet/), NASA Science moon pages
 * (https://science.nasa.gov/solar-system/moons/), or JPL Solar System Dynamics
 * (https://ssd.jpl.nasa.gov/sats/). Live values — distance, phase, magnitude —
 * are never stored here; they are computed from the ephemeris at render time.
 */
export interface BodyFacts {
  tagline: string;
  massKg: string;
  gravity: string;
  meanTemp: string;
  dayLength: string;
  yearLength: string | null;
  moons: number | null;
  atmosphere: string;
  /** Missions currently operating at or around the body. */
  activeMissions: string[];
}

export const BODY_FACTS: Record<BodyId, BodyFacts> = {
  sun: {
    tagline: 'The G-type main-sequence star holding the system together.',
    massKg: '1.989 × 10^30 kg',
    gravity: '274 m/s²',
    meanTemp: '5 500 °C surface, 15 000 000 °C core',
    dayLength: '25.4 days at the equator',
    yearLength: null,
    moons: null,
    atmosphere: 'Hydrogen 73%, helium 25%',
    activeMissions: ['Parker Solar Probe', 'Solar Orbiter', 'SOHO', 'Aditya-L1', 'STEREO-A']
  },
  mercury: {
    tagline: 'Smallest planet, and the fastest — one year every 88 days.',
    massKg: '3.301 × 10^23 kg',
    gravity: '3.7 m/s²',
    meanTemp: '167 °C mean, −180 °C to 430 °C',
    dayLength: '4 222.6 h (solar) · 1 407.6 h sidereal',
    yearLength: '88.0 days',
    moons: 0,
    atmosphere: 'Trace exosphere: oxygen, sodium, hydrogen',
    activeMissions: ['BepiColombo (in Mercury orbit since November 2026)']
  },
  venus: {
    tagline: 'Runaway greenhouse, hot enough to melt lead, spinning backwards.',
    massKg: '4.867 × 10^24 kg',
    gravity: '8.9 m/s²',
    meanTemp: '464 °C',
    dayLength: '2 802 h (solar) · 5 832.5 h sidereal, retrograde',
    yearLength: '224.7 days',
    moons: 0,
    atmosphere: 'Carbon dioxide 96%, nitrogen 3.5%, sulphuric acid cloud',
    activeMissions: ['None. Akatsuki operations ended in September 2025']
  },
  earth: {
    tagline: 'The only place where life is known to exist.',
    massKg: '5.972 × 10^24 kg',
    gravity: '9.8 m/s²',
    meanTemp: '15 °C',
    dayLength: '23.93 hours (sidereal)',
    yearLength: '365.26 days',
    moons: 1,
    atmosphere: 'Nitrogen 78%, oxygen 21%',
    activeMissions: ['International Space Station', 'Tiangong', 'Starlink', 'Landsat 9']
  },
  mars: {
    tagline: 'Cold desert world, the most visited planet after our own.',
    massKg: '6.417 × 10^23 kg',
    gravity: '3.7 m/s²',
    meanTemp: '−65 °C',
    dayLength: '24.62 hours',
    yearLength: '687 days',
    moons: 2,
    atmosphere: 'Carbon dioxide 95%, nitrogen 2.8%',
    activeMissions: ['Perseverance', 'Curiosity', 'Mars Reconnaissance Orbiter']
  },
  jupiter: {
    tagline: 'A gas giant with more mass than every other planet combined.',
    massKg: '1.898 × 10^27 kg',
    gravity: '23.1 m/s²',
    meanTemp: '−110 °C',
    dayLength: '9.93 hours',
    yearLength: '11.86 years',
    moons: 115,
    atmosphere: 'Hydrogen 90%, helium 10%',
    activeMissions: ['Juno', 'JUICE (cruise)', 'Europa Clipper (cruise)']
  },
  saturn: {
    tagline: 'Rings of water ice spanning 280 000 km, barely 10 m thick.',
    massKg: '5.683 × 10^26 kg',
    gravity: '9.0 m/s²',
    meanTemp: '−140 °C',
    dayLength: '10.66 hours',
    yearLength: '29.45 years',
    moons: 293,
    atmosphere: 'Hydrogen 96%, helium 3%',
    activeMissions: ['None in orbit since Cassini ended in 2017']
  },
  uranus: {
    tagline: 'An ice giant tipped on its side, orbiting the Sun rolling.',
    massKg: '8.681 × 10^25 kg',
    gravity: '8.7 m/s²',
    meanTemp: '−195 °C',
    dayLength: '17.24 hours, retrograde',
    yearLength: '84.01 years',
    moons: 29,
    atmosphere: 'Hydrogen 83%, helium 15%, methane 2%',
    activeMissions: ['None. Visited once, by Voyager 2 in 1986']
  },
  neptune: {
    tagline: 'Fastest winds in the solar system, over 2 000 km/h.',
    massKg: '1.024 × 10^26 kg',
    gravity: '11.0 m/s²',
    meanTemp: '−200 °C',
    dayLength: '16.11 hours',
    yearLength: '164.8 years',
    moons: 16,
    atmosphere: 'Hydrogen 80%, helium 19%, methane 1.5%',
    activeMissions: ['None. Visited once, by Voyager 2 in 1989']
  },
  moon: {
    tagline: 'Earth’s only natural satellite, tidally locked to us.',
    massKg: '7.346 × 10^22 kg',
    gravity: '1.6 m/s²',
    meanTemp: '−20 °C mean, −173 °C to 127 °C',
    dayLength: '708.7 h (solar) · 655.7 h sidereal',
    yearLength: '27.32 days around Earth',
    moons: null,
    atmosphere: 'Effectively none',
    activeMissions: ['Lunar Reconnaissance Orbiter', 'Danuri', 'Chandrayaan-2 Orbiter', 'Queqiao-2']
  },
  io: {
    tagline: 'The most volcanically active body known, over 400 volcanoes.',
    massKg: '8.932 × 10^22 kg',
    gravity: '1.8 m/s²',
    meanTemp: '−143 °C',
    dayLength: '42.5 hours, tidally locked',
    yearLength: '1.77 days around Jupiter',
    moons: null,
    atmosphere: 'Thin sulphur dioxide',
    activeMissions: ['Juno flybys']
  },
  europa: {
    tagline: 'A salt-water ocean under ice, twice the water of all Earth’s seas.',
    massKg: '4.800 × 10^22 kg',
    gravity: '1.3 m/s²',
    meanTemp: '−170 °C',
    dayLength: '85.2 hours, tidally locked',
    yearLength: '3.55 days around Jupiter',
    moons: null,
    atmosphere: 'Tenuous oxygen',
    activeMissions: ['Europa Clipper (arrival 2030)']
  },
  ganymede: {
    tagline: 'Largest moon in the solar system, and the only one with a magnetic field.',
    massKg: '1.482 × 10^23 kg',
    gravity: '1.4 m/s²',
    meanTemp: '−163 °C',
    dayLength: '171.7 hours, tidally locked',
    yearLength: '7.15 days around Jupiter',
    moons: null,
    atmosphere: 'Thin oxygen',
    activeMissions: ['JUICE (orbit insertion 2034)']
  },
  callisto: {
    tagline: 'The most heavily cratered surface in the solar system.',
    massKg: '1.076 × 10^23 kg',
    gravity: '1.2 m/s²',
    meanTemp: '−139 °C',
    dayLength: '400.5 hours, tidally locked',
    yearLength: '16.69 days around Jupiter',
    moons: null,
    atmosphere: 'Thin carbon dioxide',
    activeMissions: ['JUICE flybys']
  },
  titan: {
    tagline: 'Thick nitrogen atmosphere, lakes and rivers of liquid methane.',
    massKg: '1.345 × 10^23 kg',
    gravity: '1.4 m/s²',
    meanTemp: '−179 °C',
    dayLength: '382.7 hours, tidally locked',
    yearLength: '15.95 days around Saturn',
    moons: null,
    atmosphere: 'Nitrogen 95%, methane 5%',
    activeMissions: ['Dragonfly (launch 2028)']
  },
  phobos: {
    tagline: 'Spiralling inward; it will strike Mars or shatter within 50 million years.',
    massKg: '1.066 × 10^16 kg',
    gravity: '0.0057 m/s²',
    meanTemp: '−40 °C',
    dayLength: '7.65 hours, tidally locked',
    yearLength: '0.32 days around Mars',
    moons: null,
    atmosphere: 'None',
    activeMissions: ['MMX (cruise, arrival 2027)']
  },
  deimos: {
    tagline: 'Smaller of the two Martian moons, barely 12 km across.',
    massKg: '1.476 × 10^15 kg',
    gravity: '0.003 m/s²',
    meanTemp: '−40 °C',
    dayLength: '30.3 hours, tidally locked',
    yearLength: '1.26 days around Mars',
    moons: null,
    atmosphere: 'None',
    activeMissions: ['None']
  },
  triton: {
    tagline: 'Orbits backwards — a captured Kuiper Belt object with nitrogen geysers.',
    massKg: '2.139 × 10^22 kg',
    gravity: '0.8 m/s²',
    meanTemp: '−235 °C',
    dayLength: '141 hours, tidally locked',
    yearLength: '5.88 days around Neptune, retrograde',
    moons: null,
    atmosphere: 'Thin nitrogen',
    activeMissions: ['None. Visited once, by Voyager 2 in 1989']
  },
  ceres: {
    tagline: 'The largest asteroid and the only dwarf planet inside Neptune.',
    massKg: '9.38 × 10^20 kg',
    gravity: '0.28 m/s²',
    meanTemp: '−105 °C',
    dayLength: '9.07 hours',
    yearLength: '4.6 years',
    moons: 0,
    atmosphere: 'Trace water vapour',
    activeMissions: ['None. Orbited by Dawn 2015–2018']
  },
  pluto: {
    tagline: 'The largest Kuiper Belt world; New Horizons flew past in 2015.',
    massKg: '1.303 × 10^22 kg',
    gravity: '0.62 m/s²',
    meanTemp: '−229 °C',
    dayLength: '153.3 hours, retrograde',
    yearLength: '248.0 years',
    moons: 5,
    atmosphere: 'Thin nitrogen with methane and carbon monoxide',
    activeMissions: ['None. Visited once, by New Horizons in 2015']
  },
  charon: {
    tagline: 'Half Pluto’s size — the two orbit a point in the space between them.',
    massKg: '1.586 × 10^21 kg',
    gravity: '0.29 m/s²',
    meanTemp: '−220 °C',
    dayLength: '6.39 days, tidally locked',
    yearLength: '6.39 days around Pluto',
    moons: null,
    atmosphere: 'None',
    activeMissions: ['None. Visited once, by New Horizons in 2015']
  },
  mimas: {
    tagline: 'The “Death Star” moon — one crater, Herschel, a third of its width.',
    massKg: '3.75 × 10^19 kg',
    gravity: '0.064 m/s²',
    meanTemp: '−200 °C',
    dayLength: '22.6 hours, tidally locked',
    yearLength: '0.94 days around Saturn',
    moons: null,
    atmosphere: 'None',
    activeMissions: ['None. Studied by Cassini 2004–2017']
  },
  enceladus: {
    tagline: 'Hides a global ocean under ice; geysers erupt from its south pole.',
    massKg: '1.08 × 10^20 kg',
    gravity: '0.113 m/s²',
    meanTemp: '−201 °C',
    dayLength: '32.9 hours, tidally locked',
    yearLength: '1.37 days around Saturn',
    moons: null,
    atmosphere: 'Tenuous water vapour from the plumes',
    activeMissions: ['None. Studied by Cassini 2004–2017']
  },
  tethys: {
    tagline: 'An ice-rich Saturnian moon dominated by the Odysseus impact basin and Ithaca Chasma.',
    massKg: '6.176 × 10^20 kg',
    gravity: '0.146 m/s²',
    meanTemp: '−187 °C',
    dayLength: '45.3 hours, tidally locked',
    yearLength: '1.888 days around Saturn',
    moons: null,
    atmosphere: 'None',
    activeMissions: ['None. Studied by Cassini 2004–2017']
  },
  dione: {
    tagline: 'An icy Saturnian moon marked by bright wispy terrain and tectonic fractures.',
    massKg: '1.096 × 10^21 kg',
    gravity: '0.232 m/s²',
    meanTemp: '−186 °C',
    dayLength: '65.7 hours, tidally locked',
    yearLength: '2.737 days around Saturn',
    moons: null,
    atmosphere: 'Trace oxygen',
    activeMissions: ['None. Studied by Cassini 2004–2017']
  },
  rhea: {
    tagline: 'Saturn’s second-largest moon, an ancient cratered ball of ice.',
    massKg: '2.31 × 10^21 kg',
    gravity: '0.264 m/s²',
    meanTemp: '−174 °C',
    dayLength: '4.52 days, tidally locked',
    yearLength: '4.52 days around Saturn',
    moons: null,
    atmosphere: 'Trace oxygen and carbon dioxide',
    activeMissions: ['None. Studied by Cassini 2004–2017']
  },
  iapetus: {
    tagline: 'Two-faced — one hemisphere pitch black, the other bright ice.',
    massKg: '1.81 × 10^21 kg',
    gravity: '0.223 m/s²',
    meanTemp: '−143 °C',
    dayLength: '79.3 days, tidally locked',
    yearLength: '79.3 days around Saturn',
    moons: null,
    atmosphere: 'None',
    activeMissions: ['None. Studied by Cassini 2004–2017']
  },
  titania: {
    tagline: 'The largest moon of Uranus, cut by great canyons of ice.',
    massKg: '3.40 × 10^21 kg',
    gravity: '0.365 m/s²',
    meanTemp: '−203 °C',
    dayLength: '8.71 days, tidally locked',
    yearLength: '8.71 days around Uranus',
    moons: null,
    atmosphere: 'Possible trace carbon dioxide',
    activeMissions: ['None. Seen once, by Voyager 2 in 1986']
  },
  oberon: {
    tagline: 'The outermost large moon of Uranus, dark and heavily cratered.',
    massKg: '3.08 × 10^21 kg',
    gravity: '0.354 m/s²',
    meanTemp: '−203 °C',
    dayLength: '13.46 days, tidally locked',
    yearLength: '13.46 days around Uranus',
    moons: null,
    atmosphere: 'None',
    activeMissions: ['None. Seen once, by Voyager 2 in 1986']
  },
  miranda: {
    tagline: 'A patchwork of cliffs and terraces — the strangest surface known.',
    massKg: '6.6 × 10^19 kg',
    gravity: '0.079 m/s²',
    meanTemp: '−187 °C',
    dayLength: '1.41 days, tidally locked',
    yearLength: '1.41 days around Uranus',
    moons: null,
    atmosphere: 'None',
    activeMissions: ['None. Seen once, by Voyager 2 in 1986']
  }
};

type LocalizedFactsOverride = Partial<
  Pick<BodyFacts, 'tagline' | 'meanTemp' | 'dayLength' | 'yearLength' | 'atmosphere' | 'activeMissions'>
>;

const BODY_FACTS_TR: Record<BodyId, LocalizedFactsOverride> = {
  sun: {
    tagline: 'Sistemi bir arada tutan G tipi anakol yıldızı.',
    meanTemp: '5 500 °C yüzey, 15 000 000 °C çekirdek',
    dayLength: 'Ekvatorda 25,4 gün',
    atmosphere: 'Hidrojen %73, helyum %25'
  },
  mercury: {
    tagline: 'En küçük ve en hızlı gezegen — her 88 günde bir yıl.',
    meanTemp: '167 °C ort., −180 °C ile 430 °C arası',
    dayLength: '4 222,6 sa (güneş günü) · 1 407,6 sa yıldız günü',
    yearLength: '88,0 gün',
    atmosphere: 'İz ekzosfer: oksijen, sodyum, hidrojen',
    activeMissions: ['BepiColombo (Kasım 2026’dan beri Merkür yörüngesinde)']
  },
  venus: {
    tagline: 'Kontrolsüz sera etkisi, kurşunu eritecek sıcaklık ve ters yönde dönüş.',
    dayLength: '2 802 sa (güneş günü) · 5 832,5 sa yıldız günü, ters',
    yearLength: '224,7 gün',
    atmosphere: 'Karbondioksit %96, azot %3,5, sülfürik asit bulutları',
    activeMissions: ['Yok. Akatsuki görevleri Eylül 2025’te sona erdi']
  },
  earth: {
    tagline: 'Yaşamın var olduğu bilinen tek yer.',
    dayLength: '23,93 saat (yıldız günü)',
    yearLength: '365,26 gün',
    atmosphere: 'Azot %78, oksijen %21',
    activeMissions: ['Uluslararası Uzay İstasyonu', 'Tiangong', 'Starlink', 'Landsat 9']
  },
  mars: {
    tagline: 'Soğuk çöl dünyası; kendi gezegenimizden sonra en çok ziyaret edilen yer.',
    dayLength: '24,62 saat',
    yearLength: '687 gün',
    atmosphere: 'Karbondioksit %95, azot %2,8'
  },
  jupiter: {
    tagline: 'Diğer tüm gezegenlerin toplamından daha kütleli gaz devi.',
    dayLength: '9,93 saat',
    yearLength: '11,86 yıl',
    atmosphere: 'Hidrojen %90, helyum %10',
    activeMissions: ['Juno', 'JUICE (yolculukta)', 'Europa Clipper (yolculukta)']
  },
  saturn: {
    tagline: '280 000 km genişliğinde, yalnızca ~10 m kalınlığında su buzu halkaları.',
    dayLength: '10,66 saat',
    yearLength: '29,45 yıl',
    atmosphere: 'Hidrojen %96, helyum %3',
    activeMissions: ['2017’de Cassini’nin sonundan beri yörüngede görev yok']
  },
  uranus: {
    tagline: 'Yan yatmış bir buz devi; Güneş’in çevresinde yuvarlanarak döner.',
    dayLength: '17,24 saat, ters',
    yearLength: '84,01 yıl',
    atmosphere: 'Hidrojen %83, helyum %15, metan %2',
    activeMissions: ['Yok. Yalnızca 1986’da Voyager 2 tarafından ziyaret edildi']
  },
  neptune: {
    tagline: 'Güneş Sistemi’nin en hızlı rüzgârları, saatte 2 000 km’nin üzerinde.',
    dayLength: '16,11 saat',
    yearLength: '164,8 yıl',
    atmosphere: 'Hidrojen %80, helyum %19, metan %1,5',
    activeMissions: ['Yok. Yalnızca 1989’da Voyager 2 tarafından ziyaret edildi']
  },
  moon: {
    tagline: 'Dünya’nın tek doğal uydusu; gelgit kilitli.',
    meanTemp: '−20 °C ort., −173 °C ile 127 °C arası',
    dayLength: '708,7 sa (güneş günü) · 655,7 sa yıldız günü',
    yearLength: 'Dünya çevresinde 27,32 gün',
    atmosphere: 'Neredeyse yok'
  },
  io: {
    tagline: 'Bilinen en volkanik gök cismi, 400’den fazla yanardağ.',
    dayLength: '42,5 saat, gelgit kilitli',
    yearLength: 'Jüpiter çevresinde 1,77 gün',
    atmosphere: 'İnce kükürt dioksit',
    activeMissions: ['Juno yakın geçişleri']
  },
  europa: {
    tagline: 'Buz kabuğunun altında Dünya okyanuslarının iki katı tuzlu su.',
    dayLength: '85,2 saat, gelgit kilitli',
    yearLength: 'Jüpiter çevresinde 3,55 gün',
    atmosphere: 'Çok ince oksijen',
    activeMissions: ['Europa Clipper (varış 2030)']
  },
  ganymede: {
    tagline: 'Güneş Sistemi’nin en büyük uydusu ve manyetik alana sahip tek uydu.',
    dayLength: '171,7 saat, gelgit kilitli',
    yearLength: 'Jüpiter çevresinde 7,15 gün',
    atmosphere: 'İnce oksijen',
    activeMissions: ['JUICE (yörünge girişi 2034)']
  },
  callisto: {
    tagline: 'Güneş Sistemi’nin en yoğun kraterli yüzeyi.',
    dayLength: '400,5 saat, gelgit kilitli',
    yearLength: 'Jüpiter çevresinde 16,69 gün',
    atmosphere: 'İnce karbondioksit',
    activeMissions: ['JUICE yakın geçişleri']
  },
  titan: {
    tagline: 'Kalın azot atmosferi, sıvı metan gölleri ve nehirleri.',
    dayLength: '382,7 saat, gelgit kilitli',
    yearLength: 'Satürn çevresinde 15,95 gün',
    atmosphere: 'Azot %95, metan %5',
    activeMissions: ['Dragonfly (fırlatma 2028)']
  },
  phobos: {
    tagline: 'İçe doğru sarmal çiziyor; 50 milyon yıl içinde Mars’a çarpacak ya da parçalanacak.',
    dayLength: '7,65 saat, gelgit kilitli',
    yearLength: 'Mars çevresinde 0,32 gün',
    atmosphere: 'Yok',
    activeMissions: ['MMX (yolculukta, varış 2027)']
  },
  deimos: {
    tagline: 'İki Mars uydusunun küçüğü, yalnızca ~12 km çapında.',
    dayLength: '30,3 saat, gelgit kilitli',
    yearLength: 'Mars çevresinde 1,26 gün',
    atmosphere: 'Yok',
    activeMissions: ['Yok']
  },
  triton: {
    tagline: 'Ters yörüngede döner — azot gayzerli, yakalanmış bir Kuiper Kuşağı cismi.',
    dayLength: '141 saat, gelgit kilitli',
    yearLength: 'Neptün çevresinde 5,88 gün, ters',
    atmosphere: 'İnce azot',
    activeMissions: ['Yok. Yalnızca 1989’da Voyager 2 tarafından ziyaret edildi']
  },
  ceres: {
    tagline: 'En büyük asteroit ve Neptün yörüngesinin içindeki tek cüce gezegen.',
    dayLength: '9,07 saat',
    yearLength: '4,6 yıl',
    atmosphere: 'İz su buharı',
    activeMissions: ['Yok. 2015–2018 arasında Dawn yörüngesinde kaldı']
  },
  pluto: {
    tagline: 'Bilinen en büyük Kuiper Kuşağı dünyası; 2015’te New Horizons ziyaret etti.',
    dayLength: '153,3 saat, ters',
    yearLength: '248,0 yıl',
    atmosphere: 'Metan ve karbonmonoksit içeren ince azot',
    activeMissions: ['Yok. Yalnızca 2015’te New Horizons yakın geçiş yaptı']
  },
  charon: {
    tagline: 'Plüton’un yarısı büyüklüğünde — ikisi aralarındaki bir kütle merkezi çevresinde döner.',
    dayLength: '6,39 gün, gelgit kilitli',
    yearLength: 'Plüton çevresinde 6,39 gün',
    atmosphere: 'Yok',
    activeMissions: ['Yok. Yalnızca 2015’te New Horizons yakın geçiş yaptı']
  },
  mimas: {
    tagline: '“Ölüm Yıldızı” uydusu — çapının üçte biri genişliğinde Herschel krateri.',
    dayLength: '22,6 saat, gelgit kilitli',
    yearLength: 'Satürn çevresinde 0,94 gün',
    atmosphere: 'Yok',
    activeMissions: ['Yok. 2004–2017 arasında Cassini tarafından incelendi']
  },
  enceladus: {
    tagline: 'Buzun altında küresel bir okyanus saklar; güney kutbundan gayzerler fışkırır.',
    dayLength: '32,9 saat, gelgit kilitli',
    yearLength: 'Satürn çevresinde 1,37 gün',
    atmosphere: 'Gayzerlerden kaynaklı ince su buharı',
    activeMissions: ['Yok. 2004–2017 arasında Cassini tarafından incelendi']
  },
  tethys: {
    tagline: 'Odysseus çarpma havzası ve Ithaca Chasma ile öne çıkan buzca zengin Satürn uydusu.',
    dayLength: '45,3 saat, gelgit kilitli',
    yearLength: 'Satürn çevresinde 1,888 gün',
    atmosphere: 'Yok',
    activeMissions: ['Yok. 2004–2017 arasında Cassini tarafından incelendi']
  },
  dione: {
    tagline: 'Parlak buz yarıkları ve tektonik çatlaklarla kaplı Satürn uydusu.',
    dayLength: '65,7 saat, gelgit kilitli',
    yearLength: 'Satürn çevresinde 2,737 gün',
    atmosphere: 'İz oksijen',
    activeMissions: ['Yok. 2004–2017 arasında Cassini tarafından incelendi']
  },
  rhea: {
    tagline: 'Satürn’ün ikinci en büyük uydusu; yaşlı, kraterli bir buz küresi.',
    dayLength: '4,52 gün, gelgit kilitli',
    yearLength: 'Satürn çevresinde 4,52 gün',
    atmosphere: 'İz oksijen ve karbondioksit',
    activeMissions: ['Yok. 2004–2017 arasında Cassini tarafından incelendi']
  },
  iapetus: {
    tagline: 'İki yüzlü — bir yarımküresi kömür karası, diğeri parlak buz.',
    dayLength: '79,3 gün, gelgit kilitli',
    yearLength: 'Satürn çevresinde 79,3 gün',
    atmosphere: 'Yok',
    activeMissions: ['Yok. 2004–2017 arasında Cassini tarafından incelendi']
  },
  titania: {
    tagline: 'Uranüs’ün en büyük uydusu; dev buz kanyonlarıyla bölünmüş.',
    dayLength: '8,71 gün, gelgit kilitli',
    yearLength: 'Uranüs çevresinde 8,71 gün',
    atmosphere: 'Olası iz karbondioksit',
    activeMissions: ['Yok. Yalnızca 1986’da Voyager 2 görüntüledi']
  },
  oberon: {
    tagline: 'Uranüs’ün en dış büyük uydusu; karanlık ve yoğun kraterli.',
    dayLength: '13,46 gün, gelgit kilitli',
    yearLength: 'Uranüs çevresinde 13,46 gün',
    atmosphere: 'Yok',
    activeMissions: ['Yok. Yalnızca 1986’da Voyager 2 görüntüledi']
  },
  miranda: {
    tagline: 'Uçurumlar ve teraslardan oluşan yama bohçası — bilinen en tuhaf yüzey.',
    dayLength: '1,41 gün, gelgit kilitli',
    yearLength: 'Uranüs çevresinde 1,41 gün',
    atmosphere: 'Yok',
    activeMissions: ['Yok. Yalnızca 1986’da Voyager 2 görüntüledi']
  }
};

export function getBodyFacts(id: BodyId, language: 'en' | 'tr'): BodyFacts {
  const base = BODY_FACTS[id];
  if (language !== 'tr') return base;
  return { ...base, ...BODY_FACTS_TR[id] };
}
