# Razorfall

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
- `js/gorge.js` draws the flight corridor: scanned cliffs, river, ice and road
- `js/props.js` standing rocks, stone viaducts and crash barriers
- `js/rivals.js` the two pilots you race
- `tools/routes/` finds the long flight lines (`long2.py`, then `export2.py`); `tools/scans/pilot.py` and `ledge.py` build the standing pilot and the launch ledge. They expect the working files described at the top of each script

Courses in `assets/courses.json` are a smoothed path plus the index ranges of the held corners.

When changing any JS or CSS, bump the `?v=` numbers in `index.html` so browsers do not mix old and new files.

`js/canyon.js` plans each course at load time: it keeps the first 640 m straight, splits the rest into sections (rock, ice, river, forest, road, standing rocks) from the course's `mix` list in `js/game.js`, and carves them into the elevation data. The `gorge` settings control width, wall height and bends.

Cliff sheets `assets/k*.webp` come from `tools/scans/get.py`, `bake.py` (Blender, scans to height and colour) and `tile.py` (seamless sheets). `sky.py` packs the photographed skies and `rocks.py` the standing rocks.

URL options: `?q=low|medium|high`, `?mood=morning|afternoon|noon|golden|alpenglow`.

Data: Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA. Contains modified Copernicus Sentinel data 2022, 2025. Rock, boulder, ground, snow, fir, cliff, stone and road scans and sky photographs: Poly Haven (CC0). three.js is MIT licensed (`vendor/LICENSE`).

## Picture quality, ground and plants

- `js/render.js` draws a slightly different sub-pixel picture each frame and blends them (temporal anti-aliasing), then shows the result at a higher resolution than it was drawn.
- `js/main.js` (`adapt`) finds the sharpest picture the device can hold. The size in use is shown under Graphics in the pause menu.
- `js/strew.js` places grass blades, plants and broken rock along the flight line on the GPU, and thins them on slow devices.
- `tools/scans/turf.py` makes the two close-up ground layers (`m0`, `m1`). `tools/scans/plants.py` makes the plant pictures. All scans are from Poly Haven (CC0).
- `tools/scans/cliffs.py` makes the two cliff sheets (`k0`, `k1`) from real limestone faces. The block shape of the walls comes from `blk()` in `js/shaders.js`. `stone_*` is the Poly Haven `rough_block_wall` scan.

### Spruces and rock grain
- `spruce.webp`, `spruce_n.webp`: branches grown from single scanned shoots of Poly Haven `fir_tree_01` (CC0) by `tools/scans/grow.py` (with `br.py`) and packed by `spruce_pack.py`; `bark.webp` is that model's bark.
- `js/spruce.js` builds the 3D trees from them. `fir.webp`, `fir_n.webp` are photographs of the same trees for the distance: `tools/scans/firs.js` (page `firs.html`), then `pack.py t`.
- `grain.webp`: close-up limestone from Poly Haven `marble_rock_01` (CC0), `tools/scans/grain.py`.

## Detailed gorges (`?hd`)

The three river gorges of the Jungfrau course (`a`, `b`, `d`): scanned cliffs (Poly Haven, CC0) as real geometry, light worked out beforehand in Blender Cycles. `js/hd.js` draws them one after another and fetches the next while you fly. Shared files are in `hd/`; each gorge has a folder with its pieces (`sec.json`), course (`path.bin`), room to fly in (`room.bin`), river light (`water.bin`), light in the air (`air.bin`) and one small picture per light: `sky.webp` (open sky) and `noon|set|rise.webp` (bounced light above, sunshine below).

Built by `tools/scans/hd_*.py`, with `SEC=a|b|d` naming the gorge: `hd_prep` (detail levels), `hd_layout` (where every piece goes), `hd_bake_times`, `hd_bake_times_water`, `hd_bake_air` (light), `hd_pack_sec`, `hd_pack_air`, `hd_tex`. `hd_film` renders the reference frame. The flying pilot comes from `tools/scans/flyer.py` (sculpt and cloth solver) and `flyer_pack.py`.

### Times of day

`TIMES` in `js/hd.js` lists them (`?hd&t=sunrise|noon|sunset|dusk|moon`, or the menu). Colours are mixed in when the hour is picked, so dusk reuses the sunset light and moonlight is midday graded to night. At midday `HD.eye` opens the exposure in deep shade.

### Light on the pilot and the bridges

`HD.probe` reads the light measured along the flight line (six sides, every 3 m, four heights). `HD.lightUp` gives it to each pilot, `Props.light` to the stone viaducts. The folds of the suit are simulated nylon seen from above (`flyer_cloth.py`, `flyer_cloth_tex.py` → `assets/cloth.webp`).

### The menu

Live flight in the current gorge (`gorgeCam` in `js/main.js`) behind a title, three choices and one Jump button. Each choice (`picker`) opens slanted full-screen photographs: where (`STAGES` in `js/hd.js`, or the courses without the detailed gorges), when (`TIMES`) and suit. The photographs in `assets/menu/` and `assets/load.webp` are pictures taken in the game. A flight through the gorges has no finish, so no medals are earned there and every suit is open.

### Dry canyons

Gorges `c e f g` have no river (`DRY` in `js/hd.js`). Their floor is a mesh whose height is `floorH`, the same sum as `floor` in `tools/scans/hd_layout.py`, with two scanned stone textures (`hd/g0*`, `hd/g1*`, made by `tools/scans/hd_ground.py`). Scanned boulders are strewn on it (`strewn`, `rocks`) and lit by the floor's light picture. Moss is turned to lichen (`uDry`) and each canyon has its own stone colour (`TINT`).

### Ice

Stretch `h` (`ICY` in `js/hd.js`) flies between walls of glacier ice. No scan of such a wall exists to use freely, so `tools/scans/hd_ice.py` sculpts two pieces (columns, fracture faces, yearly layers, melt scallops, cracks, snow on the ledges) with their own colour and normal pictures (`hd/i0*`, `hd/i1*`; the normal's blue says where snow lies). They are placed, lit and packed like the scanned cliffs. `iceLit` lets sunlight through and mirrors the sky at a slant. The floor is `floorH` again under two scanned snow surfaces (`hd/s0*`, `hd/s1*`, from `tools/scans/hd_snow.py`) with patches of bare ice; the boulders become blocks of ice. All of this loads only with the first ice stretch (`ground`).

## The whole mountain

`?hd&all` adds "Summit to valley" to the Where menu: one unbroken flight, each stretch handing over to the next on the open ground between them (`HD.relay` in `js/hd.js`). Where two canyons touch, a bank of cloud hides the change. It joins the menu for everyone once the ground between the canyons is finished.

The forest is built from scanned firs (Poly Haven fir_tree_01, CC0): `hd_fir_get.py` reads them, `hd_fir.py` thins them into light game trees, `hd_fir_far.js` and `hd_fir_far.py` make the pictures used far away, `hd_floor.py` makes the forest floor.
