# M'mudzi — Malawi Village to Town Simulator

*M'mudzi* (Chichewa, "in the village") is a browser colony-builder: grow a rural Malawian
village into a self-sustaining boma. Built with Three.js; all models, textures and icons
are generated in code.

## Install on Android

Download `Mmudzi-x.y.z.apk` from the [Releases page](https://github.com/kondanani-banda/M-mudzi-Game/releases)
on the phone and open it. Android asks you to allow installs from your browser; the app is not
from the Play Store. It needs Android 7 or newer and is played sideways.

**Signing.** An update only installs over an older copy if both were signed with the same key.
Without a key of your own, each build is signed with a throwaway one, so you must uninstall
first and the saved village is lost. To fix this once, create a key on your computer:

```bash
keytool -genkeypair -v -keystore mmudzi.jks -alias mmudzi -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 mmudzi.jks   # Windows PowerShell: [Convert]::ToBase64String([IO.File]::ReadAllBytes("mmudzi.jks"))
```

Then add three repository secrets (*Settings → Secrets and variables → Actions*):
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` (`mmudzi`).
Keep the key file safe and never commit it.

## Play on any device

**Save code (works now, no account).** Menu → *Sign in · move my village* → *Copy my save code*.
Send it to yourself and paste it on the other device.

**Sign in and sync (one-time setup by the game's owner).**

1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor**, paste all of [`supabase/schema.sql`](supabase/schema.sql) and run it.
3. Under **Authentication → Sign In / Providers → Email**, switch off *Confirm email*.
4. Copy the **Project URL** and the **anon / publishable** key into `src/cloud/config.js`, then
   publish a new release. Never use the `service_role` or `secret` key.

Players then create an account with an email and password. The village uploads each time the game
saves, and if two devices have different progress the player chooses which to keep.
Limits: there is no password reset screen, emails are not verified, and free Supabase projects
pause after about a week without use.

## Offline and multiplayer

The game, lessons and saves work with no internet. Under **Other Villages**:

- **Online:** one player taps *Invite a friend* and shares the 6-letter code. Both can then
  visit, greet and trade goods for kwacha. A free public meeting server (PeerJS) introduces the
  devices, which then talk directly; some mobile networks block this, so try Wi-Fi if it fails.
- **Offline:** copy your village code, send it by any app, and your friend can walk around it.

Trades are between friends and are not protected against a modified copy of the game.

## Learning about Malawi

**Problems & Solutions**, **Government** and **Lessons** cover real economic challenges, how a
project moves from village committee to district council, and the national budget. Facts were
checked in December 2026 and are listed with sources in `src/sim/civics.js`; game effects are
simplified and are not forecasts.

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
| `src/sim/` | Pure JavaScript simulation: calendar, crops, economy, national problems, lessons |
| `src/net/` | Multiplayer connection, trading and village codes |
| `android/` | Android app (Capacitor) |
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
