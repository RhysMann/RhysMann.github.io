# Nordwand

Browser wingsuit proximity-flying game set in the real Jungfrau region. Static files, no build step.

Run locally from the repository root: `python3 -m http.server`, then open `/wingsuit/`.

- `js/world.js` data decoding, terrain height and tree placement shared by CPU collision and GPU
- `js/shaders.js` all GLSL (atmosphere, terrain, forest, clouds, post)
- `js/render.js` renderer, lighting moods, quality tiers
- `js/game.js` flight model, scoring, courses, medals, autopilot
- `js/main.js` menus, input, cameras, HUD, effects
- `tools/` Python scripts that bake `assets/`. Run inside `tools/`: `fetch.py`, then `bake_h.py`, `bake_i.py`, `bake_t.py`, `path.py`
- `tools/scans/` downloads Poly Haven scans, photographs the fir models into impostor sheets and packs the materials

- `js/intro.js` the cliff edge: scanned ledge, standing pilots, film cameras, the leap, rockfall
- `js/rivals.js` the two pilots you race
- `tools/routes/` finds the long flight lines (`long2.py`, then `export2.py`); `tools/scans/pilot.py` and `ledge.py` build the standing pilot and the launch ledge. They expect the working files described at the top of each script

Courses in `assets/courses.json` are a smoothed path plus the index ranges of the held corners.

When changing any JS or CSS, bump the `?v=` numbers in `index.html` so browsers do not mix old and new files.

`js/canyon.js` carves the slot canyons into the elevation data at load time; each course's `gorge` settings in `js/game.js` control width, wall height and bends.

URL options: `?q=low|medium|high`, `?mood=morning|afternoon|noon|golden|alpenglow`.

Data: Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA. Contains modified Copernicus Sentinel data 2022, 2025. Rock, boulder, ground, snow and fir scans: Poly Haven (CC0). three.js is MIT licensed (`vendor/LICENSE`).
