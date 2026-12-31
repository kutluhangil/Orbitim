<div align="center">

<img src="docs/media/hero.svg" alt="Orbitim — Jupiter with Io, Europa and Ganymede circling at their 1:2:4 resonance, a clock scrubber and a shareable moment" width="100%">

<p>
  <a href="https://orbitim.kutluhangil.dev/"><img alt="Live demo" src="https://img.shields.io/badge/live%20demo-open%20the%20sky-3ef0ff?style=for-the-badge&labelColor=03121a"></a>
  <img alt="React Three Fiber" src="https://img.shields.io/badge/React%20Three%20Fiber-three.js-ff9f43?style=for-the-badge&labelColor=03121a">
  <img alt="astronomy-engine" src="https://img.shields.io/badge/ephemeris-VSOP87-8a7dff?style=for-the-badge&labelColor=03121a">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-3ef0ff?style=for-the-badge&labelColor=03121a">
</p>

<p><em>The Solar System where it actually is, right now: thirty bodies, seventeen satellite groups and five comets, in a browser tab.<br>
Real ephemeris, live orbital elements and NASA 8K imagery, with nothing simulated and no account.</em></p>

<a href="https://orbitim.kutluhangil.dev/"><img src="public/screenshots/globe_preview.png" alt="Earth with live satellite constellations around it" width="100%"></a>

</div>

<img src="docs/media/divider.svg" width="100%" alt="">

## The sky, on the clock

Orbitim renders thirty bodies: the Sun, eight planets, Ceres and Pluto, and nineteen natural satellites. Fly to any of them, scrub the clock a decade forward, and the geometry on screen is the geometry the sky will hold. Share the moment and the link carries the exact instant, rate and satellite groups.

The rest of the system is filled in too: five comets on their real orbits with tails that only unfurl near the Sun, the named dwarf planets and largest asteroids, and the main belt with its Kirkwood gaps. Around Earth, up to seventeen groups of tracked objects are propagated from real elements at frame rate, including the four great debris clouds (Iridium 33, Cosmos 2251, Fengyun 1C, Cosmos 1408).

> **Nothing on screen is simulated telemetry.** Observed imagery carries an evidence badge that keeps it apart from the rendered scene, and where a value is undefined for a body, the panel says so.

<img src="docs/media/divider.svg" width="100%" alt="">

## Features

| | |
|---|---|
| **Halftone Nebula landing** | Interactive WebGL2 pixel-art nebula title screen (`halftone-nebula`) with pointer lens light, click ripples and one-click entry into the 3D Solar System. |
| **Real positions** | VSOP87 and the lunar theory via `astronomy-engine`; 14 outer moons from 2026-epoch JPL Horizons Laplace elements; IAU prime-meridian spin & tidal locking. |
| **Live satellites** | CelesTrak element sets, SGP4-propagated off the main thread in a dedicated web worker with transferable buffers, 17 switchable groups with live counts and data-age readouts. |
| **Deep-space probes & DSN Now** | 10 deep-space missions — Voyager 1/2, New Horizons, Parker Solar Probe, James Webb (L2), BepiColombo, Europa Clipper, JUICE, Psyche and MMX — with JPL Horizons vectors, live NASA/JPL Deep Space Network antenna links & 3D light-speed radio beams. |
| **Comets and minor planets** | Clickable Halley, Encke, 67P, Hale–Bopp and NEOWISE plus dwarf planets and named asteroids with full-precision JPL SBDB dossiers, and a zero-CPU GPU-instanced main belt with Kirkwood gaps. |
| **Scale 1:1, Comparator & Ruler** | Switch between compressed navigation and true 1:1 local planet–moon scale, compare any two of 30 worlds at exact equatorial ratio, or measure instantaneous 3D distance & travel time between any two worlds or spacecraft. |
| **Eclipse Director & Cinema mode** | One-click aligned camera flights for solar eclipses, lunar eclipses, planetary transits and Galilean moon shadow transits; press `H` for distraction-free Cinema Mode or `⌘K` to search 68+ bodies, probes, comets, asteroids and Messier objects. |
| **Shareable moments** | Share copies a link to the exact instant, rate and constellations on screen. |
| **Three modes** | *Explore*, *Scientific* (room to read the terminator and the numbers) and *Now* (time-stamped observation layers): the same scene with more or less proof around it. |
| **Apple Liquid Glass HUD** | Translucent frosted-glass top controls, side inspector drawer, body rail and time bar designed to stay clear of the 3D sky. |
| **Laplace resonance** | At Jupiter, coloured lines tie Io, Europa and Ganymede to the planet so the 1:2:4 lock is visible as it turns. |
| **Your sky** | A topocentric readout of what is above your horizon and the next satellite pass. It never asks for your location until you choose to share it; presets stay local. |
| **Starlink rises** | An all-constellation scan for the next Starlink rises, run in a short-lived worker so WebGL never stutters. |
| **Time journeys** | Jump to measured moments in the record and see the sky as it was. |
| **Sonification** | A short, user-triggered sound for an upcoming sky event: pitch maps the days until it, pulses map its class, both explained on screen. |
| **Close-up models** | NASA 3D Resources models for selected moons and deep-space craft, loaded only when you visit or inspect them. |
| **White G2V Sun & physical space** | True 5 772 K white G2V solar photosphere with Neckel & Labs spectral limb darkening, Thomson K-corona and AgX tone mapping (plus SDO EUV 171 Å toggle), paired with 19,054 real Hipparcos stars, 88 IAU constellations, clickable Messier sky markers, Lommel-Seeliger regolith, planetshine, aurora and 4-planet rings. |
| **Live Earth & Space Weather** | Date-selectable NASA EOSDIS GIBS daily Earth layers (VIIRS True Color, Active Fires, MODIS Aerosols, Cloud Temp, GHRSST Sea Temp, Earth at Night), DSCOVR EPIC, EONET and NASA DONKI space weather. |
| **4K / 8K KTX2 rendering** | Basis Universal KTX2 GPU textures, 94% meshopt-compressed GLBs, selectable `Auto` / `4K` / `8K` quality tiers and lossless 4K/8K PNG export. |
| **Mobile cockpit** | On phones the scene tools fold into a single accessible cockpit: mode, orbits, sky lines, theme, language and sharing. |
| **TR / EN** | Events, space weather, local sky and satellite files in both languages, with dates and numbers in the chosen locale. |

<img src="public/screenshots/starlink_satellite.png" alt="A Starlink satellite close up" width="100%">

<img src="docs/media/divider.svg" width="100%" alt="">

## Beyond the scene: the atlas

Below the 3D view sits an atlas of real archives served seamlessly on GitHub Pages: CORS-open feeds (`images.nasa.gov`, EONET, Earthdata CMR, EPIC) are queried directly in the browser, while JPL/IPAC/PDS archives are synced at build time and daily by GitHub Actions into `public/data/*.json`:

| Panel | Source |
|---|---|
| Confirmed exoplanets | NASA Exoplanet Archive (IPAC) |
| TESS planet candidates | NASA Exoplanet Archive TOI table |
| A nearby-universe field guide | NED, the NASA/IPAC Extragalactic Database |
| NASA media library | images.nasa.gov |
| Find NASA datasets | Earthdata CMR collection search |
| Planetary data targets | NASA PDS search API |
| Earth from L1 & daily Earth | DSCOVR EPIC natural-colour images & NASA EOSDIS GIBS (VIIRS / MODIS / GHRSST) |
| Earth events | NASA EONET |
| The Sun today | SDO HMI Continuum & AIA 171 / 304 Å observations |
| Deep Space Network | NASA/JPL Deep Space Network Now live antenna telemetry |
| Close approaches and small bodies | JPL CNEOS and SBDB |
| Spacecraft trajectories | JPL Horizons |

<img src="docs/media/divider.svg" width="100%" alt="">

## How it fits together

```mermaid
flowchart LR
  AE[astronomy-engine<br/>VSOP87 · lunar theory] --> SC[Scene · R3F]
  CT[CelesTrak elements] --> W[Browser SGP4 + pass worker] --> SC
  CORS[EPIC · EONET · Images · CMR] --> UI[Panels and atlas]
  SNAP[GitHub Actions snapshot sync<br/>Horizons · CNEOS · SBDB · PDS · IPAC · DONKI] --> UI
  ST[zustand<br/>flight state · groups · mode] --> SC
  ST --> UI
  SC --> PP[postprocessing · bloom · SMAA]
  SC --> URL[Share link]
```

| Layer | Stack |
|---|---|
| Rendering | three.js · React Three Fiber · drei · postprocessing · GLSL |
| UI and state | React 19 · Tailwind CSS 4 · zustand · lucide |
| Astronomy | astronomy-engine · satellite.js (SGP4/SDP4) |
| Build | Vite · oxlint · Playwright |

<img src="docs/media/divider.svg" width="100%" alt="">

## Türkçe özet

**Orbitim**, Güneş Sistemi'ni saatteki anın gerçek geometrisiyle gösteren gerçek zamanlı bir 3B gözlemevi. Etkileşimli WebGL2 **Halftone Nebula** açılış ekranından sonra 30 gök cismi VSOP87/Horizons efemerisiyle, 17 yapay uydu grubu ayrı SGP4 Web Worker'ında, asteroit kuşağı GPU shader'ında çizilir; Voyager 1/2, New Horizons, Parker, JWST, BepiColombo, Europa Clipper, JUICE, Psyche ve MMX araçları canlı **NASA/JPL DSN Now** radyo bağlantılarıyla takip edilir. AgX ton haritalamalı gerçek beyaz 5 772 K G2V Güneş (ve SDO EUV 171 Å geçişi), 19.054 Hipparcos yıldızı, 88 IAU takımyıldızı, tıklanabilir Messier derin uzay işaretçileri, KTX2 GPU dokuları, Lokal 1:1 ölçek/karşılaştırıcı/mesafe cetveli, Tutulma Yönetmeni, Sinema Modu (`H`) ve tarih seçilebilir NASA GIBS Dünya katmanları tek pakette sunulur. Hesap yok, tarayıcıda açık anahtar yok.

<img src="docs/media/divider.svg" width="100%" alt="">

## Development

```sh
npm install
npm run dev            # http://localhost:5173
npm run sync:snapshots # refresh public/data/*.json from NASA/JPL/IPAC
npm run build          # tsc -b && vite build
npm run lint           # oxlint
npm run test:unit      # astronomy & scale math tests
npm run test:e2e       # Playwright regression suite
```

The core scene needs no environment variables and builds as a 100% static GitHub Pages bundle via `.github/workflows/deploy.yml` (set optional `NASA_API_KEY` in GitHub repository secrets if desired for DONKI refresh, or supply a personal key in the Space Weather card).

The live site runs on a home server (`macmini-server`) behind Cloudflare Tunnel at [orbitim.kutluhangil.dev](https://orbitim.kutluhangil.dev). `scripts/deploy-server.sh` installs `deploy/build.sh` on the server, which downloads `main` from GitHub, refreshes the snapshots and builds into `/srv/data/apps/orbitim/releases` on the 1 TB disk; nginx (`deploy/compose.yaml`) serves the `current` release, and a cron job rebuilds every morning at 09:15 TSİ. The GitHub Pages workflow keeps a mirror build. Push to `main` before deploying: the server builds what is on GitHub.

```
src/components/ui/ WebGL2 Halftone Nebula landing component
src/scene/         bodies, orbits, satellites, probes, comets, belt, Laplace lines, HDR sun & starfield
src/ui/            Liquid Glass panels, clock, modes, observer, atlas catalogues, share
src/lib/           ephemeris (positions, events, illumination, passes), textures, URL state, sonification
src/flight/        camera flight and level of detail
src/workers/       SGP4 propagation off the main thread
scripts/           static NASA/JPL/IPAC snapshot builder for GitHub Pages
```

<div align="center">
<br>
<a href="https://github.com/kutluhangil"><img src="docs/media/signature.svg" width="100%" alt="Built by kutluhangil"></a>
<sub>MIT licensed · ephemeris by astronomy-engine · elements by CelesTrak · imagery by NASA, JPL and USGS.</sub>
</div>
