import { create } from 'zustand';
import type { BodyId, BodyKind } from '../lib/ephemeris/bodies';

export type AppLanguage = 'en' | 'tr';

const LANGUAGE_STORAGE_KEY = 'orbitim.language';

function readPersistedLanguage(): AppLanguage {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return stored === 'tr' ? 'tr' : 'en';
  } catch (cause) {
    console.warn('Orbitim could not read the saved language preference.', cause);
    return 'en';
  }
}

function persistLanguage(language: AppLanguage): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch (cause) {
    console.warn('Orbitim could not save the language preference.', cause);
  }
}

interface LanguageState {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
}

/**
 * Language stays on this device so a reader does not have to choose it again;
 * shared simulation links deliberately omit that reader preference.
 */
export const useLanguage = create<LanguageState>((set) => ({
  language: readPersistedLanguage(),
  setLanguage: (language) => {
    persistLanguage(language);
    set({ language });
  }
}));

const EN = {
  language: 'Language',
  english: 'English',
  turkish: 'Türkçe',
  changeLanguage: 'Change language',
  hideOrbits: 'Hide orbit lines',
  showOrbits: 'Show orbit lines',
  hideConstellations: 'Hide constellations',
  showConstellations: 'Show constellations',
  switchLight: 'Switch to light theme',
  switchDark: 'Switch to dark theme',
  cockpit: 'Scene controls',
  openCockpit: 'Open scene controls',
  closeCockpit: 'Close scene controls',
  cockpitHint: 'Modes, sky layers, appearance, language and sharing.',
  orbits: 'Orbits',
  constellations: 'Sky lines',
  appearance: 'Theme',
  solarSystem: 'Solar System',
  visitSystem: 'Visit Solar System overview',
  visitBody: 'Visit {body}',
  visitMoon: 'Visit {moon}',
  moonsOf: '{body} moons',
  showMoons: 'Show moons of {body}',
  liveEphemeris: '{count} bodies · live ephemeris',
  experienceMode: 'Experience mode',
  explore: 'Explore',
  scientific: 'Scientific',
  now: 'Now',
  exploreDescription: 'Calm navigation view',
  scientificDescription: 'Calculated lighting and event evidence',
  nowDescription: 'Return the simulation clock to current UTC',
  pauseTime: 'Pause simulated time',
  resumeTime: 'Resume simulated time',
  pause: 'Pause',
  play: 'Play',
  real: 'Real',
  liveBodies: 'Live · {count} bodies',
  solarSystemObserved: 'Solar system, observed',
  landingTitleLineOne: 'Everything up there,',
  landingTitleLineTwo: 'where it is right now.',
  landingBody: 'Thirty worlds, their rings and moons, and eleven thousand tracked satellites — placed by orbital mechanics rather than by hand. Fly to any of them and read what we know today.',
  enterSystem: 'Enter the system',
  pressEnter: 'or press Enter',
  liveReadings: 'Live readings',
  universalTime: 'Universal time',
  earthOrbitalSpeed: 'Earth orbital speed',
  rangeToMars: 'Range to Mars',
  rangeToMoon: 'Range to the Moon',
  sunlightTransit: 'Sunlight in transit',
  minutesOld: 'minutes old',
  millionKm: 'million km',
  ephemeris: 'Ephemeris',
  positionsNotAnimations: 'Positions, not animations',
  ephemerisBody: 'Every body sits where VSOP87 says it is for the instant on the clock. Scrub to 2031 and the alignment is the one the sky will hold.',
  propagation: 'Propagation',
  satellitesLive: 'Satellites from live elements',
  propagationBody: 'CelesTrak orbital elements, SGP4 propagated in your browser. Seventeen satellite & debris groups, switched on and off as you like.',
  surfaces: 'Surfaces',
  surfaceTitle: 'Eight thousand pixels wide',
  surfaceBody: 'NASA-derived imagery streams in as you approach and is released as you leave. Clouds, city lights, ring shadows and all.',
  hide: 'Hide',
  details: 'Details',
  rightNow: 'Right now',
  distanceFromEarth: 'Distance from Earth',
  lightTravelTime: 'Light travel time',
  distanceFromSun: 'Distance from Sun',
  apparentMagnitude: 'Apparent magnitude',
  illuminated: 'Illuminated',
  illumination: 'Illumination',
  solarFlux: 'Solar flux',
  geometry: 'Geometry',
  computedAt: 'Computed at',
  scale: 'Scale',
  compressedDistances: 'Visual distances compressed',
  surfaceRelief: 'Surface relief',
  elevation: 'Elevation',
  coverage: 'Coverage',
  measurements: 'Measurements',
  reliefScale: 'Relief scale',
  physicalElevation: 'Physical elevation',
  factSheet: 'Fact sheet',
  equatorialRadius: 'Equatorial radius',
  mass: 'Mass',
  surfaceGravity: 'Surface gravity',
  meanTemperature: 'Mean temperature',
  axialTilt: 'Axial tilt',
  dayLength: 'Day length',
  orbitalPeriod: 'Orbital period',
  knownMoons: 'Known moons',
  atmosphere: 'Atmosphere',
  activeMissions: 'Active missions',
  exploration: 'Exploration',
  moonsInView: 'Moons in view',
  sourceFootnote: 'Positions from VSOP87 via astronomy-engine. Constants from the NASA Planetary Fact Sheet.',
  notDefined: 'not defined',
  earthFlux: 'Earth',
  star: 'Star',
  planet: 'Planet',
  dwarf: 'Dwarf planet',
  moon: 'Moon',
  calculatedEvents: 'Calculated events',
  eventHorizon: '45 d horizon · UTC',
  visitEvent: 'Visit {event} at {time}',
  skyRightNow: 'The sky right now',
  comingUp: 'Coming up',
  visitEventShort: 'Visit event',
  eventGeometryNote: 'Event geometry is calculated from the simulation ephemeris for the UTC instant on the clock.',
  jplTrajectories: 'JPL trajectories',
  refresh: 'Refresh',
  load: 'Load',
  loading: 'Loading…',
  localSky: 'Local sky',
  localCivilTime: 'Local civil time',
  topocentricHorizon: 'Topocentric ephemeris · horizon',
  observationLocation: 'Observation location',
  useDeviceLocation: 'Use device location',
  noBrightBody: 'No selected bright body is above the horizon.',
  nextIssPass: 'Next ISS pass',
  starlinkRises: 'Starlink rises',
  find: 'Find',
  scanning: 'Scanning…',
  satellites: 'Satellites',
  close: 'Close',
  rideIss: 'Ride the ISS',
  solarWeather: 'Solar weather',
  nasaReports: 'NASA DONKI · synced snapshot & live API',
  solarImpactLedger: 'Solar impact ledger',
  last14Days: 'last 14 days',
  energeticParticles: 'Energetic particles',
  interplanetaryShocks: 'Interplanetary shocks',
  highSpeedStreams: 'High-speed streams',
  radiationBelts: 'Radiation-belt events',
  magnetopauseCrossings: 'Magnetopause crossings',
  spaceWeatherNotices: 'Research notices',
  enlilSimulations: 'WSA–Enlil simulations',
  observedReport: 'Observed event',
  reportedNotice: 'Research notice',
  modelOutput: 'Model output',
  reportCount: '{count} reports',
  sourceUnavailable: 'Source unavailable',
  solarImpactScopeNote: 'WSA–Enlil is model output. DONKI notices are preliminary NASA research reports, not NOAA forecasts.',
  refreshSolarWeather: 'Refresh NASA solar weather',
  latestFlare: 'Latest flare',
  latestCme: 'Latest CME',
  geomagneticKp: 'Geomagnetic Kp',
  loadingNasaReports: 'Loading NASA reports…',
  updated: 'Updated',
  solarVisualsNote: 'Solar visuals respond to these observed reports.',
  openNasaEyes: 'Open NASA Eyes · DSN Now ↗',
  shareView: 'Share view',
  share: 'Share',
  quickSearch: 'Quick search',
  quickSearchPlaceholder: 'Jump to any planet, moon, comet, asteroid or spacecraft…',
  quickSearchEmpty: 'No matching object found.',
  quickSearchCount: '{count} tracked objects',
  jumpToDate: 'Jump to UTC date & time',
  applyDate: 'Apply',
  reverseTime: 'Reverse playback direction',
  forwardTime: 'Forward playback direction',
  listenEvent: 'Sonify',
  sonificationNote: 'Pitch = days until event ({hz} Hz); {pulses} pulses = event class.',
  dark: 'Dark',
  light: 'Light',
  dayLengthSidereal: 'Rotation (sidereal)',
  dayLengthSolar: 'Solar day',
  linkCopied: 'Link copied',
  inAddressBar: 'In address bar',
  earthObservation: 'Earth observation',
  solarObservation: 'Solar observation',
  openNaturalEvents: 'Open natural events',
  catalogued: 'Catalogued',
  refreshNaturalEvents: 'Refresh open natural events',
  loadingNaturalEvents: 'Loading EONET event catalogue…',
  naturalEventsUnavailable: 'NASA EONET event catalogue unavailable: {error}',
  naturalEventsScopeNote: 'Open-event catalogue. Latest listed geometry is not satellite imagery or a verified incident boundary.',
  openEventsShown: 'Showing {shown} newest of {total} returned open events',
  openNaturalEventSource: 'Open source for {event}',
  openEonetDocumentation: 'Open NASA EONET documentation ↗',
  sourceImage: 'Source image; not mapped onto this simulation.',
  unavailable: 'Unavailable',
  observed: 'Observed',
  assetUpdated: 'Asset updated',
  loadingNasaImage: 'Loading the NASA source image…',
  nasaUnavailable: 'NASA source unavailable: {error}'
  ,imminent: 'imminent'
  ,tomorrow: 'tomorrow'
  ,inDays: 'in {count} days'
  ,inMonths: 'in {count} months'
  ,inYears: 'in {count} years'
  ,lit: 'lit'
  ,waxing: 'waxing'
  ,waning: 'waning'
  ,vectorsFetched: '{count} heliocentric state vectors · JPL Horizons · fetched {time} UTC'
  ,requestingLiveVectors: 'Requesting exact heliocentric state vectors from JPL Horizons.'
  ,referenceTrajectory: 'A vector is used only at its stated instant; scrubbed times retain the clearly labelled reference trajectory.'
  ,nearEarthApproaches: 'Near-Earth approaches'
  ,approachesOnDemand: 'The next six NEO approaches within 0.05 AU, requested only when opened.'
  ,nearApproachUnavailable: 'Near-approach data unavailable: {error}'
  ,noMatchingApproaches: 'No matching approaches in the requested window.'
  ,timesTdb: 'times are TDB'
  ,eventSourceNote: 'Eclipses, transits and phases from astronomy-engine, for the instant on the clock.'
  ,noReport: 'No report'
  ,speedPending: 'Speed pending'
  ,readingPending: 'Reading pending'
  ,noFlareLast14Days: 'No flare report in the last 14 days'
  ,noCmeLast14Days: 'No CME report in the last 14 days'
  ,noStormLast14Days: 'No storm report in the last 14 days'
  ,nasaTelemetryUnavailable: 'NASA telemetry unavailable: {error}'
  ,dsnStatusNote: 'Live station status remains in NASA’s dedicated interface; Orbitim does not infer DSN links.'
  ,deviceLocation: 'Device location'
  ,locationUnsupported: 'This browser does not provide device location.'
  ,locationUnavailable: 'Location unavailable: {error}'
  ,stationElementsUnavailable: 'Station elements unavailable: {error}'
  ,starlinkSearchUnavailable: 'Starlink pass search unavailable: {error}'
  ,loadingStationElements: 'Loading current station elements…'
  ,issPass: 'Rise {rise} · peak {altitude} · set {set}'
  ,noIssPass: 'No ISS pass above the horizon in the next 24 hours.'
  ,tlePredictionNote: 'TLE prediction sampled at one-minute cadence; 10° minimum altitude; times are UTC.'
  ,starlinkOnDemand: 'Runs on demand in a worker; only rises above 10° are listed.'
  ,noStarlinkRises: 'No Starlink rises above 10° in the next 12 hours.'
  ,geometricRisesNote: 'These are geometric rises, not an optical-brightness forecast.'
  ,debrisClouds: 'Debris clouds'
  ,issMissing: 'ISS (NORAD {norad}) is not in the loaded stations element set.'
  ,stationsLoadFailed: 'Could not load the stations element set: {error}'
  ,altitude: 'Altitude'
  ,speed: 'Speed'
  ,latitude: 'Latitude'
  ,longitude: 'Longitude'
  ,orbit: 'Orbit'
  ,period: 'Period'
  ,inclination: 'Inclination'
  ,eccentricity: 'Eccentricity'
  ,apogee: 'Apogee'
  ,perigee: 'Perigee'
  ,elementSet: 'Element set'
  ,noradId: 'NORAD id'
  ,epoch: 'Epoch'
  ,ageAtSimTime: 'Age at sim time'
  ,release: 'Release'
  ,rideAlong: 'Ride along'
  ,illustrationRepresentative: 'Illustration · representative of class'
  ,satellitePropagationError: 'SGP4 returned error {error} for this element set at the instant on the clock — no position can be computed for it. The orbit below is what the element set itself states.'
  ,satelliteSourceNote: 'Position and velocity propagated with SGP4 from the CelesTrak element set above. Accuracy degrades with the age of that set.'
  ,days: 'days'
  ,spacecraftIllustration: 'Representative illustration of a {group} class spacecraft'
  ,inspectSpacecraft: 'Inspect 3D model of {craft}'
  ,missionDossier: 'mission dossier'
  ,launchDate: 'Launch date'
  ,missionPurpose: 'Mission purpose'
  ,missionMilestone: 'Mission milestone'
  ,missionSource: 'NASA mission source'
  ,openMissionSource: 'Open NASA mission source'
  ,closeMissionDossier: 'Close mission dossier'
  ,spacecraftPositionNote: 'The scene position follows JPL Horizons at the live instant; scrubbing time uses the documented reference path.'
  ,atlas: 'Atlas'
  ,openAtlas: 'Open Explore Atlas'
  ,dataHealth: 'Data health'
  ,openDataHealth: 'Open data health'
  ,journeys: 'Journeys'
  ,openJourneys: 'Open time journeys'
  ,renderQuality: 'Render quality'
  ,qualityAuto: 'Auto'
  ,quality4k: '4K'
  ,quality8k: '8K'
  ,capture4k: '4K PNG'
  ,capture8k: '8K PNG'
  ,capturingFrame: 'Rendering…'
  ,venusCloudDeck: 'Optical cloud deck (UV/Vis)'
  ,venusMagellanRadar: 'Magellan SAR 8K surface'
  ,toggleVenusLayer: 'Toggle cloud deck vs Magellan radar surface'
  ,sunVisibleWhite: 'Visible light · 5 772 K (true space)'
  ,sunEuv171: 'SDO AIA 171 Å (false-color EUV)'
  ,toggleSunSpectrum: 'Toggle true visible white light vs SDO EUV 171 Å false color'
  ,showcaseLabel: 'Live 3D Observatory'
  ,showcaseHint: 'Select a target to aim the live WebGL camera before entering.'
  ,showcaseOverview: 'Overview'
  ,heliocentricDistance: 'Heliocentric'
  ,lightLagLabel: 'Light transit'
  ,frameCoordinate: 'J2000 Ecliptic → EQJ'
  ,nasaApiKey: 'NASA API key (optional)'
  ,nasaApiKeyHint: 'Stored only in this browser for direct DONKI space weather; defaults to snapshot + DEMO_KEY.'
  ,saveKey: 'Save'
  ,clearKey: 'Reset'
  ,scaleMode: 'Scale mode'
  ,scaleNavigation: 'Navigation'
  ,scaleTrueLocal: 'Local 1:1'
  ,scaleTrueLocalBadge: '1:1 Local Scale · True planet–moon proportions'
  ,returnToNavigationScale: 'Switch to navigation scale'
  ,compareAndMeasure: 'Compare & Measure'
  ,scaleInstrumentEyebrow: 'Physical Scale & Ephemeris Ruler'
  ,sizeComparator: 'Size 1:1'
  ,distanceRuler: 'Distance Ruler'
  ,firstWorld: 'First world'
  ,secondWorld: 'Second world'
  ,swapSelection: 'Swap selection'
  ,trueEquatorialScale: 'True 1:1 equatorial ratio'
  ,volume: 'volume'
  ,loupeNote: 'Magnified inset: {smaller} is {ratio} smaller in radius than {larger}.'
  ,property: 'Property'
  ,radiusRatio: 'Radius ratio'
  ,originObject: 'From'
  ,destinationObject: 'To'
  ,deepSpaceCraft: 'Deep-space craft'
  ,instantaneousDistance: 'Instantaneous 3D distance'
  ,roundTripRadio: 'Round-trip'
  ,lunarDistances: 'Earth–Moon spans'
  ,straightLineBenchmarks: 'Straight-line travel-time reference'
  ,rulerBenchmarkNote: 'Computed from instantaneous J2000 3D Euclidean separation divided by constant speed; real spacecraft follow curved gravity trajectories.'
  ,cinemaMode: 'Cinema mode'
  ,hideHud: 'Hide HUD (H)'
  ,showHud: 'Show HUD (H)'
  ,compareSizeShort: 'Compare 1:1'
  ,measureDistanceShort: 'Measure'
  ,dsnNowTitle: 'Deep Space Network · Live'
  ,dsnLiveBadge: 'JPL DSN Live'
  ,dsnSnapshotBadge: 'DSN Snapshot'
  ,toggleDsnBeams: 'Toggle 3D DSN radio beams'
  ,refreshDsn: 'Refresh NASA DSN links'
  ,dsnActiveLinksShort: 'active'
  ,dsnNoActiveLinks: 'No active spacecraft RF links reported at this moment.'
  ,dsnUnavailable: 'NASA DSN Now feed unavailable: {error}'
  ,gibsEarthLayers: 'Daily Earth layers · GIBS'
  ,gibsScopeNote: 'Date-selectable daily satellite mosaic from NASA EOSDIS GIBS; shown beside the 3D globe.'
  ,gibsLayerSelect: 'NASA GIBS satellite layer'
  ,gibsPrevDay: 'Previous UTC day'
  ,gibsNextDay: 'Next UTC day'
  ,gibsObservationDate: 'Observation UTC date'
  ,gibsImageUnavailable: 'No NASA GIBS plate returned for this layer and date.'
  ,openNasaWorldview: 'Open in NASA Worldview'
  ,inspectDeepSky: 'Inspect deep-sky object {object}'
  ,deepSkyDossier: 'Deep-sky dossier'
  ,nedCatalogRecord: 'NASA/IPAC NED record'
  ,nedPreferredName: 'NED preferred name'
  ,nedTypeCode: 'Object class'
  ,redshiftLabel: 'Redshift (z)'
  ,galacticNoRedshift: 'Galactic (Milky Way)'
  ,referenceCode: 'Reference'
  ,catalogAliases: 'Cross-identifications'
  ,openNedRecord: 'Open NED record'
} as const;

type TranslationKey = keyof typeof EN;

const TR: Record<TranslationKey, string> = {
  language: 'Dil',
  english: 'English',
  turkish: 'Türkçe',
  changeLanguage: 'Dili değiştir',
  hideOrbits: 'Yörünge çizgilerini gizle',
  showOrbits: 'Yörünge çizgilerini göster',
  hideConstellations: 'Takımyıldızları gizle',
  showConstellations: 'Takımyıldızları göster',
  switchLight: 'Açık temaya geç',
  switchDark: 'Koyu temaya geç',
  cockpit: 'Sahne kontrolleri',
  openCockpit: 'Sahne kontrollerini aç',
  closeCockpit: 'Sahne kontrollerini kapat',
  cockpitHint: 'Modlar, gökyüzü katmanları, görünüm, dil ve paylaşım.',
  orbits: 'Yörüngeler',
  constellations: 'Gökyüzü',
  appearance: 'Tema',
  solarSystem: 'Güneş Sistemi',
  visitSystem: 'Güneş Sistemi genel görünümüne git',
  visitBody: '{body} görünümüne git',
  visitMoon: '{moon} görünümüne git',
  moonsOf: '{body} uyduları',
  showMoons: '{body} uydularını göster',
  liveEphemeris: '{count} gök cismi · canlı efemeris',
  experienceMode: 'Deneyim modu',
  explore: 'Keşfet',
  scientific: 'Bilimsel',
  now: 'Şimdi',
  exploreDescription: 'Sakin gezinme görünümü',
  scientificDescription: 'Hesaplanmış aydınlatma ve olay kanıtları',
  nowDescription: 'Simülasyon saatini güncel UTC zamanına döndür',
  pauseTime: 'Simülasyon zamanını duraklat',
  resumeTime: 'Simülasyon zamanını sürdür',
  pause: 'Duraklat',
  play: 'Oynat',
  real: 'Gerçek',
  liveBodies: 'Canlı · {count} gök cismi',
  solarSystemObserved: 'Gözlemlenen Güneş Sistemi',
  landingTitleLineOne: 'Yukarıdaki her şey,',
  landingTitleLineTwo: 'tam şu an olduğu yerde.',
  landingBody: 'Otuz dünya, halkaları ve doğal uyduları ile on bir bin izlenen yapay uydu — elle yerleştirmek yerine yörünge mekaniğiyle konumlandırıldı. Her birine uçun ve bugün bildiklerimizi okuyun.',
  enterSystem: 'Sisteme gir',
  pressEnter: 'veya Enter tuşuna bas',
  liveReadings: 'Canlı okumalar',
  universalTime: 'Evrensel zaman',
  earthOrbitalSpeed: 'Dünya yörünge hızı',
  rangeToMars: 'Mars uzaklığı',
  rangeToMoon: 'Ay uzaklığı',
  sunlightTransit: 'Güneş ışığı yolculuğu',
  minutesOld: 'dakika önce',
  millionKm: 'milyon km',
  ephemeris: 'Efemeris',
  positionsNotAnimations: 'Animasyon değil, konum',
  ephemerisBody: 'Her gök cismi, saatteki an için VSOP87’nin verdiği konuma yerleşir. 2031’e kaydırdığınızda hizalanma gökyüzünün alacağı hizalanmadır.',
  propagation: 'Yayılım',
  satellitesLive: 'Canlı elemanlardan uydular',
  propagationBody: 'CelesTrak yörünge elemanları tarayıcınızda SGP4 ile yayılır. On yedi uydu ve enkaz grubunu dilediğiniz gibi açıp kapatabilirsiniz.',
  surfaces: 'Yüzeyler',
  surfaceTitle: 'Sekiz bin piksel genişliğinde',
  surfaceBody: 'Yaklaştıkça NASA kökenli görüntüler yüklenir, uzaklaştıkça bırakılır. Bulutlar, şehir ışıkları ve halka gölgeleriyle birlikte.',
  hide: 'Gizle',
  details: 'Detaylar',
  rightNow: 'Şu an',
  distanceFromEarth: 'Dünya uzaklığı',
  lightTravelTime: 'Işık yolculuk süresi',
  distanceFromSun: 'Güneş uzaklığı',
  apparentMagnitude: 'Görünür kadir',
  illuminated: 'Aydınlık kısım',
  illumination: 'Aydınlatma',
  solarFlux: 'Güneş akısı',
  geometry: 'Geometri',
  computedAt: 'Hesaplama anı',
  scale: 'Ölçek',
  compressedDistances: 'Görsel uzaklıklar sıkıştırılmıştır',
  surfaceRelief: 'Yüzey rölyefi',
  elevation: 'Yükseklik',
  coverage: 'Kapsam',
  measurements: 'Ölçümler',
  reliefScale: 'Rölyef ölçeği',
  physicalElevation: 'Fiziksel yükseklik',
  factSheet: 'Bilgi föyü',
  equatorialRadius: 'Ekvator yarıçapı',
  mass: 'Kütle',
  surfaceGravity: 'Yüzey çekimi',
  meanTemperature: 'Ortalama sıcaklık',
  axialTilt: 'Eksen eğikliği',
  dayLength: 'Gün uzunluğu',
  orbitalPeriod: 'Yörünge dönemi',
  knownMoons: 'Bilinen uydular',
  atmosphere: 'Atmosfer',
  activeMissions: 'Aktif görevler',
  exploration: 'Keşif',
  moonsInView: 'Görünen uydular',
  sourceFootnote: 'Konumlar astronomy-engine üzerinden VSOP87’den; sabitler NASA Gezegen Bilgi Föyü’nden alınır.',
  notDefined: 'tanımlı değil',
  earthFlux: 'Dünya',
  star: 'Yıldız',
  planet: 'Gezegen',
  dwarf: 'Cüce gezegen',
  moon: 'Uydu',
  calculatedEvents: 'Hesaplanmış olaylar',
  eventHorizon: '45 gün ufku · UTC',
  visitEvent: '{event} olayını {time} anında ziyaret et',
  skyRightNow: 'Şu anki gökyüzü',
  comingUp: 'Yaklaşanlar',
  visitEventShort: 'Olayı ziyaret et',
  eventGeometryNote: 'Olay geometrisi, saatteki UTC anı için simülasyon efemerisinden hesaplanır.',
  jplTrajectories: 'JPL yörüngeleri',
  refresh: 'Yenile',
  load: 'Yükle',
  loading: 'Yükleniyor…',
  localSky: 'Yerel gökyüzü',
  localCivilTime: 'Yerel sivil saat',
  topocentricHorizon: 'Toposentrik efemeris · ufuk',
  observationLocation: 'Gözlem konumu',
  useDeviceLocation: 'Cihaz konumunu kullan',
  noBrightBody: 'Seçili parlak gök cismi ufkun üzerinde değil.',
  nextIssPass: 'Sonraki ISS geçişi',
  starlinkRises: 'Starlink doğuşları',
  find: 'Bul',
  scanning: 'Taranıyor…',
  satellites: 'Uydular',
  close: 'Kapat',
  rideIss: 'ISS ile uç',
  solarWeather: 'Uzay hava durumu',
  nasaReports: 'NASA DONKI · senkronize anlık görüntü ve canlı API',
  solarImpactLedger: 'Güneş etkisi günlüğü',
  last14Days: 'son 14 gün',
  energeticParticles: 'Enerjik parçacıklar',
  interplanetaryShocks: 'Gezegenlerarası şoklar',
  highSpeedStreams: 'Yüksek hızlı akışlar',
  radiationBelts: 'Radyasyon kuşağı olayları',
  magnetopauseCrossings: 'Manyetopoz geçişleri',
  spaceWeatherNotices: 'Araştırma bildirimleri',
  enlilSimulations: 'WSA–Enlil simülasyonları',
  observedReport: 'Gözlenmiş olay',
  reportedNotice: 'Araştırma bildirimi',
  modelOutput: 'Model çıktısı',
  reportCount: '{count} rapor',
  sourceUnavailable: 'Kaynak kullanılamıyor',
  solarImpactScopeNote: 'WSA–Enlil model çıktısıdır. DONKI bildirimleri NOAA tahmini değil, ön NASA araştırma raporlarıdır.',
  refreshSolarWeather: 'NASA uzay havasını yenile',
  latestFlare: 'Son parlama',
  latestCme: 'Son CME',
  geomagneticKp: 'Jeomanyetik Kp',
  loadingNasaReports: 'NASA raporları yükleniyor…',
  updated: 'Güncellendi',
  solarVisualsNote: 'Güneş görselleri bu gözlenmiş raporlara tepki verir.',
  openNasaEyes: 'NASA Eyes · DSN Now aç ↗',
  shareView: 'Görünümü paylaş',
  share: 'Paylaş',
  quickSearch: 'Hızlı arama',
  quickSearchPlaceholder: 'Gezegen, uydu, kuyrukluyıldız, asteroit veya uzay aracına atla…',
  quickSearchEmpty: 'Eşleşen cisim bulunamadı.',
  quickSearchCount: '{count} izlenen cisim',
  jumpToDate: 'UTC tarih ve saatine atla',
  applyDate: 'Uygula',
  reverseTime: 'Zamanı geriye sar',
  forwardTime: 'Zamanı ileri sar',
  listenEvent: 'Seslendir',
  sonificationNote: 'Perde = olaya kalan gün ({hz} Hz); {pulses} darbe = olay sınıfı.',
  dark: 'Koyu',
  light: 'Açık',
  dayLengthSidereal: 'Dönüş (yıldız günü)',
  dayLengthSolar: 'Güneş günü',
  linkCopied: 'Bağlantı kopyalandı',
  inAddressBar: 'Adres çubuğunda',
  earthObservation: 'Dünya gözlemi',
  solarObservation: 'Güneş gözlemi',
  openNaturalEvents: 'Açık doğal olaylar',
  catalogued: 'Katalog',
  refreshNaturalEvents: 'Açık doğal olayları yenile',
  loadingNaturalEvents: 'EONET olay kataloğu yükleniyor…',
  naturalEventsUnavailable: 'NASA EONET olay kataloğu kullanılamıyor: {error}',
  naturalEventsScopeNote: 'Açık olay kataloğu. Son listelenen geometri, uydu görüntüsü veya doğrulanmış olay sınırı değildir.',
  openEventsShown: 'Dönen {total} açık olayın en yeni {shown} kaydı gösteriliyor',
  openNaturalEventSource: '{event} için kaynağı aç',
  openEonetDocumentation: 'NASA EONET dokümantasyonunu aç ↗',
  sourceImage: 'Kaynak görüntü; bu simülasyonun yüzeyine haritalanmaz.',
  unavailable: 'Kullanılamıyor',
  observed: 'Gözlemlendi',
  assetUpdated: 'Varlık güncellendi',
  loadingNasaImage: 'NASA kaynak görüntüsü yükleniyor…',
  nasaUnavailable: 'NASA kaynağı kullanılamıyor: {error}'
  ,imminent: 'çok yakında'
  ,tomorrow: 'yarın'
  ,inDays: '{count} gün sonra'
  ,inMonths: '{count} ay sonra'
  ,inYears: '{count} yıl sonra'
  ,lit: 'aydınlık'
  ,waxing: 'büyüyen'
  ,waning: 'küçülen'
  ,vectorsFetched: '{count} günmerkezli durum vektörü · JPL Horizons · alınma {time} UTC'
  ,requestingLiveVectors: 'JPL Horizons’dan kesin günmerkezli durum vektörleri isteniyor.'
  ,referenceTrajectory: 'Bir vektör yalnızca belirtilen anda kullanılır; kaydırılan zamanlar açıkça etiketlenmiş başvuru yörüngesini korur.'
  ,nearEarthApproaches: 'Dünya’ya yakın geçişler'
  ,approachesOnDemand: '0,05 AU içindeki sonraki altı NEO geçişi yalnızca açıldığında istenir.'
  ,nearApproachUnavailable: 'Yakın geçiş verisi kullanılamıyor: {error}'
  ,noMatchingApproaches: 'İstenen zaman penceresinde eşleşen geçiş yok.'
  ,timesTdb: 'zamanlar TDB’dir'
  ,eventSourceNote: 'Tutulmalar, geçişler ve evreler, saatteki an için astronomy-engine ile hesaplanır.'
  ,noReport: 'Rapor yok'
  ,speedPending: 'Hız bekleniyor'
  ,readingPending: 'Okuma bekleniyor'
  ,noFlareLast14Days: 'Son 14 günde parlama raporu yok'
  ,noCmeLast14Days: 'Son 14 günde CME raporu yok'
  ,noStormLast14Days: 'Son 14 günde fırtına raporu yok'
  ,nasaTelemetryUnavailable: 'NASA telemetrisi kullanılamıyor: {error}'
  ,dsnStatusNote: 'Canlı istasyon durumu NASA’nın kendi arayüzünde kalır; Orbitim DSN bağlantısı çıkarımında bulunmaz.'
  ,deviceLocation: 'Cihaz konumu'
  ,locationUnsupported: 'Bu tarayıcı cihaz konumunu sağlamıyor.'
  ,locationUnavailable: 'Konum kullanılamıyor: {error}'
  ,stationElementsUnavailable: 'İstasyon elemanları kullanılamıyor: {error}'
  ,starlinkSearchUnavailable: 'Starlink geçiş araması kullanılamıyor: {error}'
  ,loadingStationElements: 'Güncel istasyon elemanları yükleniyor…'
  ,issPass: 'Doğuş {rise} · tepe {altitude} · batış {set}'
  ,noIssPass: 'Önümüzdeki 24 saatte ufkun üzerinde ISS geçişi yok.'
  ,tlePredictionNote: 'TLE tahmini bir dakikalık örneklerle yapılır; en düşük yükseklik 10°; zamanlar UTC’dir.'
  ,starlinkOnDemand: 'İstek üzerine bir worker’da çalışır; yalnızca 10° üzerindeki doğuşlar listelenir.'
  ,noStarlinkRises: 'Önümüzdeki 12 saatte 10° üzerinde Starlink doğuşu yok.'
  ,geometricRisesNote: 'Bunlar geometrik doğuşlardır; optik parlaklık tahmini değildir.'
  ,debrisClouds: 'Enkaz bulutları'
  ,issMissing: 'ISS (NORAD {norad}) yüklenen istasyon eleman kümesinde yok.'
  ,stationsLoadFailed: 'İstasyon eleman kümesi yüklenemedi: {error}'
  ,altitude: 'Yükseklik'
  ,speed: 'Hız'
  ,latitude: 'Enlem'
  ,longitude: 'Boylam'
  ,orbit: 'Yörünge'
  ,period: 'Dönem'
  ,inclination: 'Eğiklik'
  ,eccentricity: 'Dışmerkezlik'
  ,apogee: 'Apogee'
  ,perigee: 'Perigee'
  ,elementSet: 'Eleman kümesi'
  ,noradId: 'NORAD kimliği'
  ,epoch: 'Epok'
  ,ageAtSimTime: 'Simülasyon zamanındaki yaş'
  ,release: 'Bırak'
  ,rideAlong: 'Birlikte uç'
  ,illustrationRepresentative: 'İllüstrasyon · sınıfı temsil eder'
  ,satellitePropagationError: 'SGP4, saatteki an için bu eleman kümesinde {error} hatasını verdi — konum hesaplanamaz. Aşağıdaki yörünge, eleman kümesinin belirttiği yörüngedir.'
  ,satelliteSourceNote: 'Konum ve hız, yukarıdaki CelesTrak eleman kümesinden SGP4 ile yayılır. Doğruluk, kümenin yaşıyla azalır.'
  ,days: 'gün'
  ,spacecraftIllustration: '{group} sınıfı uzay aracını temsil eden illüstrasyon'
  ,inspectSpacecraft: '{craft} 3B modelini incele'
  ,missionDossier: 'görev dosyası'
  ,launchDate: 'Fırlatma tarihi'
  ,missionPurpose: 'Görev amacı'
  ,missionMilestone: 'Görev dönüm noktası'
  ,missionSource: 'NASA görev kaynağı'
  ,openMissionSource: 'NASA görev kaynağını aç'
  ,closeMissionDossier: 'Görev dosyasını kapat'
  ,spacecraftPositionNote: 'Sahnedeki konum canlı anda JPL Horizons verisini izler; zaman kaydırıldığında belgelenmiş referans rota kullanılır.'
  ,atlas: 'Atlas'
  ,openAtlas: 'Keşfet Atlasını aç'
  ,dataHealth: 'Veri sağlığı'
  ,openDataHealth: 'Veri sağlığını aç'
  ,journeys: 'Yolculuklar'
  ,openJourneys: 'Zaman yolculuklarını aç'
  ,renderQuality: 'Görüntü kalitesi'
  ,qualityAuto: 'Oto'
  ,quality4k: '4K'
  ,quality8k: '8K'
  ,capture4k: '4K PNG'
  ,capture8k: '8K PNG'
  ,capturingFrame: 'Çiziliyor…'
  ,venusCloudDeck: 'Optik bulut katmanı (UV/Vis)'
  ,venusMagellanRadar: 'Magellan SAR 8K yüzey'
  ,toggleVenusLayer: 'Bulut katmanı ile Magellan radar yüzeyini değiştir'
  ,sunVisibleWhite: 'Görünür ışık · 5 772 K (gerçek uzay)'
  ,sunEuv171: 'SDO AIA 171 Å (sahte renk EUV)'
  ,toggleSunSpectrum: 'Gerçek beyaz görünür ışık ile SDO EUV 171 Å sahte renk arasında geçiş yap'
  ,showcaseLabel: 'Canlı 3B Gözlemevi'
  ,showcaseHint: 'Sisteme girmeden önce canlı WebGL kamerasını yönlendirmek için bir hedef seçin.'
  ,showcaseOverview: 'Genel Bakış'
  ,heliocentricDistance: 'Güneş merkezli'
  ,lightLagLabel: 'Işık gecikmesi'
  ,frameCoordinate: 'J2000 Ekliptik → EQJ'
  ,nasaApiKey: 'NASA API anahtarı (isteğe bağlı)'
  ,nasaApiKeyHint: 'Doğrudan DONKI uzay havası sorguları için yalnızca tarayıcınızda saklanır; varsayılan anlık görüntü + DEMO_KEY.'
  ,saveKey: 'Kaydet'
  ,clearKey: 'Sıfırla'
  ,scaleMode: 'Ölçek modu'
  ,scaleNavigation: 'Navigasyon'
  ,scaleTrueLocal: 'Lokal 1:1'
  ,scaleTrueLocalBadge: 'Lokal 1:1 Ölçek · Gerçek gezegen–uydu oranları'
  ,returnToNavigationScale: 'Navigasyon ölçeğine dön'
  ,compareAndMeasure: 'Karşılaştır ve Ölç'
  ,scaleInstrumentEyebrow: 'Fiziksel Ölçek ve Efemeris Cetveli'
  ,sizeComparator: 'Boyut 1:1'
  ,distanceRuler: 'Mesafe Cetveli'
  ,firstWorld: 'Birinci gök cismi'
  ,secondWorld: 'İkinci gök cismi'
  ,swapSelection: 'Seçimleri değiştir'
  ,trueEquatorialScale: 'Gerçek 1:1 ekvator oranı'
  ,volume: 'hacim'
  ,loupeNote: 'Büyüteç önizleme: {smaller}, yarıçap olarak {larger} cisminden {ratio} daha küçük.'
  ,property: 'Özellik'
  ,radiusRatio: 'Yarıçap oranı'
  ,originObject: 'Başlangıç'
  ,destinationObject: 'Hedef'
  ,deepSpaceCraft: 'Derin uzay araçları'
  ,instantaneousDistance: 'Anlık 3B uzaklık'
  ,roundTripRadio: 'Gidiş-dönüş'
  ,lunarDistances: 'Dünya–Ay mesafesi'
  ,straightLineBenchmarks: 'Doğrusal yolculuk süresi referansı'
  ,rulerBenchmarkNote: 'Anlık J2000 3B Öklid mesafesinin sabit hıza bölünmesiyle hesaplanır; gerçek uzay araçları eğrisel kütleçekim yörüngeleri izler.'
  ,cinemaMode: 'Sinema modu'
  ,hideHud: 'HUD’ı gizle (H)'
  ,showHud: 'HUD’ı göster (H)'
  ,compareSizeShort: '1:1 Kıyasla'
  ,measureDistanceShort: 'Ölç'
  ,dsnNowTitle: 'Derin Uzay Ağı · DSN Canlı'
  ,dsnLiveBadge: 'JPL DSN Canlı'
  ,dsnSnapshotBadge: 'DSN Anlık Görüntü'
  ,toggleDsnBeams: '3B DSN radyo ışınlarını aç/kapat'
  ,refreshDsn: 'NASA DSN bağlantılarını yenile'
  ,dsnActiveLinksShort: 'aktif'
  ,dsnNoActiveLinks: 'Şu anda bildirilen aktif uzay aracı radyo bağlantısı yok.'
  ,dsnUnavailable: 'NASA DSN Now akışı kullanılamıyor: {error}'
  ,gibsEarthLayers: 'Günlük Dünya katmanları · GIBS'
  ,gibsScopeNote: 'NASA EOSDIS GIBS’ten tarih seçilebilir günlük uydu mozaiği; 3B kürenin yanında kanıt olarak gösterilir.'
  ,gibsLayerSelect: 'NASA GIBS uydu katmanı'
  ,gibsPrevDay: 'Önceki UTC günü'
  ,gibsNextDay: 'Sonraki UTC günü'
  ,gibsObservationDate: 'Gözlem UTC tarihi'
  ,gibsImageUnavailable: 'Bu katman ve tarih için NASA GIBS görüntüsü dönmedi.'
  ,openNasaWorldview: 'NASA Worldview’da aç'
  ,inspectDeepSky: '{object} derin uzay nesnesini incele'
  ,deepSkyDossier: 'Derin uzay dosyası'
  ,nedCatalogRecord: 'NASA/IPAC NED kaydı'
  ,nedPreferredName: 'NED tercih edilen ad'
  ,nedTypeCode: 'Nesne sınıfı'
  ,redshiftLabel: 'Kırmızıya kayma (z)'
  ,galacticNoRedshift: 'Galaktik (Samanyolu)'
  ,referenceCode: 'Referans'
  ,catalogAliases: 'Çapraz katalog adları'
  ,openNedRecord: 'NED kaydını aç'
};

const TRANSLATIONS: Record<AppLanguage, Record<TranslationKey, string>> = { en: EN, tr: TR };

const BODY_NAMES: Record<AppLanguage, Partial<Record<BodyId, string>>> = {
  en: {},
  tr: {
    sun: 'Güneş',
    mercury: 'Merkür',
    venus: 'Venüs',
    earth: 'Dünya',
    mars: 'Mars',
    jupiter: 'Jüpiter',
    saturn: 'Satürn',
    uranus: 'Uranüs',
    neptune: 'Neptün',
    ceres: 'Ceres',
    pluto: 'Plüton',
    moon: 'Ay',
    io: 'Io',
    europa: 'Europa',
    ganymede: 'Ganymede',
    callisto: 'Callisto',
    titan: 'Titan',
    phobos: 'Phobos',
    deimos: 'Deimos',
    triton: 'Triton',
    charon: 'Charon',
    mimas: 'Mimas',
    enceladus: 'Enceladus',
    tethys: 'Tethys',
    dione: 'Dione',
    rhea: 'Rhea',
    iapetus: 'Iapetus',
    titania: 'Titania',
    oberon: 'Oberon',
    miranda: 'Miranda'
  }
};

const BODY_KINDS: Record<BodyKind, TranslationKey> = {
  star: 'star',
  planet: 'planet',
  dwarf: 'dwarf',
  moon: 'moon'
};

function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}

export function translate(
  language: AppLanguage,
  key: TranslationKey,
  values: Record<string, string | number> = {}
): string {
  return interpolate(TRANSLATIONS[language][key], values);
}

export function localizedBodyName(language: AppLanguage, id: BodyId, fallback: string): string {
  return BODY_NAMES[language][id] ?? fallback;
}

export function localizedBodyKind(language: AppLanguage, kind: BodyKind): string {
  return translate(language, BODY_KINDS[kind]);
}

export function useTranslation() {
  const language = useLanguage((state) => state.language);
  return {
    language,
    t: (key: TranslationKey, values?: Record<string, string | number>) => translate(language, key, values)
  };
}
