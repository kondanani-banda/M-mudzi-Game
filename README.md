# M'mudzi — Malawi Village to Town Simulator

*M'mudzi* (Chichewa, "in the village") is a browser colony-builder: grow a rural Malawian
village into a self-sustaining boma. Built with Three.js; all models, textures, icons and
sound are generated in code.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # simulation tests, including automated playthroughs
npm run build    # static site in dist/
npm run standalone   # one self-contained mmudzi-standalone.html, no server needed
```

## Play

- **Simple by default:** five headline numbers, a plain-language **Next:** hint, at most two
  alerts and a nine-button bottom tray. Tap **More** or switch to **Full** in Settings (⚙)
  whenever you want the research tree, materials chain, occupations and worker assignment.
  The `?` button opens a one-screen beginner's guide.
- **Pace:** *Relaxed* (default) softens droughts, floods, pests and grain use, with extra maize
  to start; *Classic* keeps the original challenge. Choose on the start screen.
- **Starts:** a recommended *Start a Village* (plus *Trading Centre*), with *Drought Years*,
  *River Floodplain* and *The Great Boma Campaign* tucked under "More scenarios". One-tap
  **Continue** resumes your latest save.
- **Calendar:** one month is 20 seconds at normal speed. Plant Nov–Dec, survive the
  January–March lean season, harvest in April, sell tobacco April–September. The seasonal bar
  and "months of grain left" indicator show your runway.
- **Adaptive graphics:** the game measures its own frame rate and scales resolution, shadows,
  scenery and crowd size to keep weak devices smooth; tap the FPS badge to pin a quality level.
- **Tiers:** finish the milestones at the top of the screen to go Village → Trading Centre → Boma,
  then keep playing in sandbox mode with a final score and achievements.
- **Controls (desktop):** drag to pan, right-drag to orbit, scroll to zoom, `Q`/`E` rotate,
  `Space` pause, `1`–`3` speed, `Esc` cancel, `Home` reset view, `Shift`-click to keep placing.
  Hotkeys: `T` research tree, `M` materials chain, `C` civic campaigns, `G` goals, `X` road removal.
  Drag to paint feeder roads or erase them; `Ctrl+Z` undoes.
- **Controls (touch):** one finger pans, two fingers pinch-zoom or twist-rotate, two-finger tap
  cancels. Tap once to preview a building's footprint, drag to slide it, tap again (or **Build
  here**) to confirm. The placement bar offers **Keep placing** and **Cancel**; roads and bridges
  can be painted with a one-finger drag. Map/Soil/Forest/**Cover** overlay buttons stay visible,
  and the minimap, Goals, Council and erase-road controls have thumb-sized hit targets.
- **Village building depth (Age-of-Empires inspired):**
  - *Spatial service coverage:* wells, boreholes, latrines, clinics, schools, police and stalls
    serve only nearby compounds. Toggle the **Cover** minimap overlay or select a service
    building to see its radius; red pins mark homes outside water range.
  - *Per-building worker assignment:* select any building or field to add/remove workers
    (up to 150% output) or return to automatic sharing; over-assigning creates a labour shortage.
  - *Research tree:* era-gated studies with prerequisites and mutually exclusive branches
    (Building, Tillage, Power, Health), with real bonuses to storage, yields, bricks, prices,
    health and education.
  - *Materials chain & construction gangs:* poles/thatch from woodland → kiln bricks →
    cement works → iron sheet workshop. Buildings consume their materials up front (cancelled
    sites refund them), and idle hands speed up construction sites.
  - *Occupations & civic counterplay:* households work as teachers, nurses, traders, artisans,
    millers, fishers, herders and police, each providing a modest bonus. Time-limited council
    campaigns (cleanup, literacy, market inspection, grain relief) counter outbreaks, hunger
    and price shocks, with cooldowns. Alert pins on the map and minimap show what needs attention.
  - *Wonder landmark:* the unique **Boma Heritage Tower** (tier 3) grants a Heritage Victory
    if it stands for 12 months.
- **Management:** per-field soil, crop rotation and fallow (dimba dry-season harvests); living
  livestock herds (breeding, milk, manure, fodder, destocking); named village households,
  livelihoods and migration; feeder roads and bridges; in-place building upgrades; village
  council levies, extension officers, grain bank and crop insurance; bulk orders;
  monthly rate indicators; village ledger with population, grain, money, land, livestock and
  market-price charts plus yearly reviews.
- **Saves:** 3 autosaving browser slots, export/import JSON, and automatic migration of old saves.

## Layout

| Path | Contents |
| --- | --- |
| `src/sim/` | Pure JavaScript simulation: calendar, crops, economy, policies, events, progression |
| `src/render/` | Terrain, procedural models, weather, lighting, sound, villagers and traffic |
| `src/ui/` | HUD, panels, charts, minimap overlays |
| `test/` | `node --test` suites |

## Scope against the design spec

**In:** two seasons and monthly crop cycle, 9 crops, lean season and grain storage losses
(shared capacity across all produce), diesel/electric maize mill, ganyu labour, VSLA loans,
FISP vouchers, transport ladder, brick kilns and deforestation, three progression tiers,
dynamic rain and river level, villagers with daily routines and weekly market days,
per-field soil/rotation/fallow and spatial soil/forest minimap overlays, seasonal outlook,
council policies, achievements and score, player-built roads and bridges, livestock herd
dynamics, named households and migration.

**Simplified:** health, water and forest cover are district-wide values (forest heatmaps are
derived from cover plus local woodlots and kilns); households are a representative sample
whose total membership matches the aggregate population rather than a full household economy.
