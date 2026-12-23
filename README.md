# M'mudzi — Malawi Village to Town Simulator

*M'mudzi* (Chichewa, "in the village") is a browser colony-builder: grow a rural Malawian
village into a self-sustaining boma. Built with Three.js; all models, textures and icons
are generated in code.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # simulation tests, including automated playthroughs
npm run build    # static site in dist/
npm run standalone   # one self-contained mmudzi-standalone.html, no server needed
```

## Play

- **Two starts:** *New Village* (year 1, 240 people) or *Trading Centre* (year 4, 1,420 people).
- **Calendar:** one month is 20 seconds at normal speed. Plant Nov–Dec, survive the
  January–March lean season, harvest in April, sell tobacco April–September.
- **Tiers:** finish the milestones at the top of the screen to go Village → Trading Centre → Boma.
- **Controls:** drag to pan, right-drag to orbit, scroll to zoom, `Q`/`E` rotate,
  `Space` pause, `1`–`3` speed, `Esc` cancel, `Home` reset view, `Shift`-click to keep placing.
- The game autosaves every month in your browser.

## Layout

| Path | Contents |
| --- | --- |
| `src/sim/` | Pure JavaScript simulation: calendar, crops, economy, events, progression |
| `src/render/` | Terrain, procedural models, weather, villagers and traffic |
| `src/ui/` | HUD, panels, minimap |
| `test/` | `node --test` suites |

## Scope against the design spec

**In:** two seasons and monthly crop cycle, 9 crops, lean season and grain storage losses,
diesel/electric maize mill, ganyu labour, VSLA loans, FISP vouchers, transport ladder,
brick kilns and deforestation, three progression tiers, dynamic rain and river level,
villagers with daily routines, soil/forest minimap overlays.

**Simplified:** livestock are a single kraal; roads are fixed (only paving is an upgrade);
health, soil and forest cover are district-wide values (the minimap overlays are not per-tile heatmaps); population is aggregate, with a sample of villagers shown.

**Not yet:** free-form road building, per-household simulation, sound, a choice of district.
