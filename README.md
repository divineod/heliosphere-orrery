# Heliosphere Orrery

An interactive 3D model of the solar system that runs in the browser, built to make orbital mechanics visible. It starts from the Sun, Earth and Moon and reaches out to the edge of the heliosphere.

## What it does

- **Real gravity.** The Sun, eight planets, Pluto and the Moon pull on each other (Newtonian 11-body model, 4th-order symplectic integrator). Start states come from NASA JPL's DE421 ephemeris. Over one simulated year the Moon stays within about 15 km of JPL's positions.
- **Tidal locking, phases, libration and eclipses.** Guided demonstrations show why we only see one side of the Moon, with a star-fixed close-up that makes the Moon's spin visible. Eclipse times match published predictions to within a minute.
- **Mission planner.** Pick a launch site and it solves a real Earth–Moon transfer in the full gravity field: liftoff time, burns and Δv. Then you can fly it.
- **The wider solar system.** 207 moons of other planets, 11,000+ asteroids, Trojans, Kuiper-belt objects and comets, the heliosphere, and the Voyager, Pioneer and New Horizons probes.
- **Earth in detail.** NASA Blue Marble imagery with city lights at night, clouds and terrain shading; 30,000+ tracked objects in Earth orbit; countries, cities, airports and routes, volcanoes, earthquakes and plate boundaries. Click anywhere for local details and a link to the same spot in Google Earth.
- **Ask bar.** Type questions such as "how far is the moon", "next lunar eclipse", "find ISS" or "go to Nairobi".

## Running it

It is a static site: `index.html` plus the `earth/` folder. It needs an internet connection for three.js and the fonts, which load from CDNs.

Serve the folder over HTTP rather than opening the file directly, because browsers block the textures on `file://`:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

To publish it, turn on GitHub Pages for this repository (Settings → Pages → deploy from the main branch, root folder).

## Project layout

| Path | What it is |
|---|---|
| `index.html` | The built app. Generated; edit `src/` instead. |
| `earth/` | Imagery for Earth, the Moon and planets, and `geo.js` (map and place data). |
| `src/template.html`, `src/style.css` | Page structure and styling. |
| `src/core.js` | Physics: N-body integrator, time scales, orientation, orbital elements, eclipses, transfer planner. |
| `src/app.js` | Rendering (three.js r128), interface, guide, ask bar, solar-system and Earth layers. |
| `src/data.js` | Yearly JPL DE421 state vectors, 1900–2100. Generated. |
| `src/catalog.js` | Moons, small bodies and satellites, packed. Generated. |
| `scripts/` | Build and data-preparation scripts. |
| `tests/` | Accuracy and planner tests for the physics core. |

After editing anything in `src/`, rebuild:

```sh
python3 scripts/build.py
```

## Tests

```sh
pip install jplephem de421 numpy        # needed to generate tests/truth.json
python3 scripts/prep_catalogs.py        # also writes tests/truth.json (needs raw/ data, see below)
node tests/accuracy.test.js             # compares the integrator with DE421, finds eclipses
node tests/planner.test.js              # stress-tests the Earth–Moon transfer planner
```

## Rebuilding the data

The generated files are committed, so this is only needed to refresh them. Put the downloads in a `raw/` folder (ignored by git), then run `python3 scripts/prep_catalogs.py` and `python3 scripts/prep_geo.py` from the repository root.

- `kt_tle.json`: satellite catalogue from the KeepTrack project (`thkruz/keeptrack.space`, `public/tle/tle.json`)
- `ks_ast.dat`, `ks_com.dat`: asteroids and comets from KStars (`KDE/kstars`, `kstars/data/`)
- `cel_solarsys.ssc`, `cel_mm.ssc`, `cel_dwarfplanets.ssc` and planet textures `cel_*.jpg`: Celestia (`CelestiaProject/CelestiaContent`)
- `bmng.jpg`, `shadedrelief.jpg`: from the matplotlib `basemap-data` package
- Natural Earth GeoJSON (`nvkelso/natural-earth-vector`), plate boundaries (`fraxen/tectonicplates`), earthquakes and volcanoes (`plotly/datasets`), airports and routes (`jpatokal/openflights`), night lights (`vasturiano/three-globe`), clouds/relief map (`mrdoob/three.js` examples)

## Data sources and credits

- Planet and Moon ephemeris: NASA JPL DE421
- Moon orbits and planet, Moon and moon textures: Celestia project, derived from NASA and USGS data
- Asteroids and comets: JPL Small-Body Database, via KStars
- Satellites: public orbital data from CelesTrak and Space-Track, via KeepTrack
- Earth imagery: NASA Blue Marble and Black Marble; terrain map, borders, cities, rivers: Natural Earth
- Airports and routes: OpenFlights (Open Database License)
- Earthquakes: USGS; volcanoes: NOAA; plate boundaries: Bird (2003)

Each dataset keeps its own license. Check them before redistributing the data or using it commercially.

## Known limits

- Satellite positions come from a March 2026 snapshot. The Earth tab can load a fresh TLE file from celestrak.org.
- Moons of other planets follow fixed average orbits; small bodies follow Kepler orbits around the Sun.
- Imagery is about 4–7 km per pixel. The probe positions and the heliosphere's shape are approximations.

## License

The code in this repository is released under the [MIT License](LICENSE). The third-party data and imagery listed under "Data sources and credits" are not covered by it and keep their own licenses.
