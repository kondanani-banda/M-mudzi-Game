# M'mudzi — Malawi Village to Town Simulator

*M'mudzi* (Chichewa, "in the village") is a browser colony-builder: grow a rural Malawian
village into a self-sustaining boma. Built with Three.js; all models, textures and icons
are generated in code.

## Install on Windows

Download `Mmudzi-Setup-x.y.z.exe` from the [Releases page](https://github.com/kondanani-banda/M-mudzi-Game/releases)
and run it. The installer is not code-signed, so Windows SmartScreen may warn you:
choose **More info → Run anyway**. `F11` toggles full screen. If the game is slow, open the
gear menu and choose **Graphics: Low**; the menu also shows frames per second and your graphics chip. Uninstall from *Installed apps*.

To publish a new version, raise `version` in `package.json` and publish a GitHub release
tagged `v<version>`; the *Windows installer* workflow builds, test-installs and attaches it.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run desktop  # run as a desktop app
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
