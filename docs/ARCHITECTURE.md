# Architecture

Spoiler-free. The plan of the story is kept out of this repository, because it gives everything away; what the game needs of it is in
`src/story/`, and that is not for reading before you have finished the game.

One rule above all: **the game is headless, the view is a reader.** `src/game.ts` (class `Game`) and everything
under `core/ world/ sim/ story/` run in Node with no DOM and no three.js. The browser adds `render/ audio/ ui/`, which
read the `Game` and send it intents. Tests drive the same `Game` through the same intents as the player.

## Conventions
- Metres. x = east, y = up, z = south (north is -z). World is [-1024, 1024] on both axes. Lake datum is y = 0.
- `yaw` 0 looks north (-z), positive turns left (three.js). Compass heading in degrees = -yaw.
- `game.time` = hours since Apr 1 00:00, 1987. 5 days a month, 60 days a year, day 60 = the last day.
- Movement runs in real seconds. Everything slow (needs, fire, plants) runs in game hours. `game.hps` = hours per real second.
- Randomness: `Rng` streams seeded from the world seed and a name; never `Math.random` in the sim.
- Events: `game.emit(type, data)`; view, audio, quests and ledger listen.

## Modules
| dir | what |
|-----|------|
| core/ | math, rng, noise, calendar, lz compression |
| world/ | layout (authored map), terrain (1 m heightfield), biome maps, trees, structures (colliders), caves (SDF), nav (A*) |
| sim/ | weather, body, items, fire, wildfire, flora, fauna, tracks, base, player, raven |
| story/ | docs (texts), clues, board, npcs, dialogue, quests, endings |
| render/ | shared GLSL, sky, terrain (CDLOD), vegetation (instanced LOD + impostors), water, props, creatures, particles, post |
| audio/ | synth engine (rendered in a worker), ambience, creatures, voices, music |
| ui/ | HUD, panels, map, board, documents (stroke handwriting), menus, settings |

## Rendering
- three.js for GL plumbing only. All materials are ShaderMaterials that share one lighting function (`render/glsl.ts`):
  key light (sun or moon) with 2 shadow cascades, hemisphere ambient with canopy occlusion, 4 point lights with analytic
  tree-trunk shadows, 1 torch spot, wetness, snow, lightning.
- HDR target with depth -> quarter/half-res ray-marched fog (height fog, noise, shadowed shafts, light glow) -> composite ->
  TAA (camera reprojection) -> bloom -> tone map, grade, body-state effects.
- Terrain: quadtree patches, vertex morphing, heights from a float texture. No popping by construction.
- Relief: near the eye the line of sight is followed down into ground, bark and footprints (`terrainMesh.ts`, `vegetation.ts`,
  `Decals` in `fx.ts`), and from there the sun's ray back up, so that cracks and hollows hide and shade each other. `uPom`, the
  number of steps, is also the switch for everything Low goes without: relief, finer patches, coats, the finest part of
  the clouds. The logic of tracks does not know any of it: how readable a track is, `sim/tracks.ts` alone decides.
- Shadows: `shWide` asks the shadow map at five rising heights how far above the thing is that casts the shadow, and widens the soft
  edge with it. The close-up map only gets trees, stones and logs whose shadow can fall into it (`castNear`).
- Shade in corners: half size, from the depth picture alone. It samples the middle of a dot; on the border between two dots rounding
  decides which one is meant, and that shows as a thin line across the whole picture.
- Coats (`skin.ts`): up to 19 thin layers over the body; single hairs are what is left when the rest of a layer is cut away. No hair is
  thinner than a dot of the picture, or it would flicker.
- Water: one mirror picture a frame at most, for the lake or for the stretch of river just ahead. The river's flow map is worked out
  from the bed and the stones in it when the valley is built.
- The bed under the water uses the height kept in the last channel of the ground layers: high stones hide the gaps behind them, each
  has a side to the sun, and sand and mud are levels that fill up from below, so that only the larger stones look out. The net of
  light on the bed belongs to the sun alone; shade and cloud leave it out.
- The bog is mixed in the ground shader: peat moss on low swells, bare wet peat between them. The simulation still sees the same bog.
- Open meadows get more grass than the setting says on Low and Medium (`genCell`), because there is nothing else to look at there.
- Trees: one instanced draw per species and LOD, refilled as the camera moves; cross-dissolve between LODs; far trees are
  impostors rendered from the near models at load and again when the season changes them.
- Never multiply time by a speed that can change (wind, river flow): the picture tears after a few hours. Motion is
  accumulated instead (`uDrift` for fog and ripples, a phase for the river, offsets for rain, snow and leaves).
- Rain and snow are drawn after TAA into their own target, so they stay sharp and leave no trails.
- Photographs found in the game are staged with the real models and rendered once, then printed as old film.
- Hands and held things are drawn in front of everything with their own depth range; `render/hands.ts` has one hand for
  things that point forward (knife, torch) and one for upright grips (bow, string).
- Wind is one gust field used by leaves, grass, smoke, rain, scent and audio.
- Lightning is a flare and a weaker one behind it (`strokeAt`), and a stroke right behind another one is only heard: never more
  than three flares in a second, because flicker can harm people. At night the flash is scaled by the exposure, so the sky never
  goes white. The settings can make it soft or leave only the thunder.
- Dynamic resolution steps the internal target between 50% and 100%.
- Direct3D has a taste of its own, and the Windows test wants a console without a single warning: no shadow lookups in a loop (write
  them out), no `texture()` in a loop that can break (`textureLod` instead), and one way out of a function.
- What a shader leaves undefined, a real card decides differently from the software drawing of the tests. So: never `pow` of
  something that rounding can push below zero (`clamp(1.-dot(N,V),0.,1.)`), never normalize a direction that can be zero, never
  `smoothstep` with two equal edges, and read textures under a condition only when all four dots of a group take the same way
  (`near4` in `terrainMesh.ts`). Behind all that, `post.ts` drops any invalid number before it can enter the picture history,
  where it would spread. The picture tours of `npm run e2e` search the raw pictures for such numbers.
- The world is built in stages with a pause between them, so the page answers while it loads. Every shader the game will ever
  need is compiled there too (`Renderer.warm`), so the first rain, fire or animal does not stop the picture.

## Simulation
- Fixed step: 0.1 s real for player and near animals, coarser far away; time-skips run the same code with bigger steps.
- Weather is a pre-rolled year of segments from the seed with a few authored anchors; pressure leads the weather so signs are real.
- The body has a clock of its own (`body.clock`, hours since the start). The age of an injury is `body.age(i)`; never compare it
  with `game.time`.
- Wear and burning are maps with one byte a cell. Small amounts are carried over (`biome.carry`), or a trail would never wear in.
  What changes there is listed in `biome.redo`, and only those plants are drawn anew.
- Where the ranger calls a place dry (`DRY`), dry tinder never goes out by bad luck. Chance may cost a match, not the evening.
- While time is skipped nobody sees or hears anything: strokes in that time leave no flash and no thunder (`Game.stroke`).
- Tracks store total rain and snow at the moment of printing, so ageing is O(1).
- Death ledger: every harmful state change is logged with its cause, and the death screen reads it back.

## Story
- Data driven: `docs.ts`, `clues.ts` (every clue lists the conclusions it supports), `dialogue.ts`, `quests.ts`.
- The board stores beliefs; consequences fire when beliefs are acted on. Nothing in the UI ever says "correct".

## Saves
- One autosave and three slots. A save is the state of `Game` packed with LZ; the world itself is rebuilt from the seed.
- Every save is written twice, to localStorage and to IndexedDB. The settings are kept the same way, once one of them has been changed. At start the newer copy mends the older one, because some
  browsers lose the last seconds of localStorage. If neither may be used, saves live in memory and the menu says so.
- When claude.ai puts a newer version of the page in place of the one somebody is playing in, the old page autosaves as it
  goes and the new one opens that save, paused.
- Export gives text to copy or a file; import takes either. A checksum refuses damaged text without touching what is there.

## Words and hands
- Whatever is written over the picture stands on a dark backing: at least 4.5 to 1 against sunlit snow, the brightest thing there is.
- On a touch screen, and in any window that is small for the size of its words, nothing has a fixed place, because nobody knows how
  much of the glass the browser keeps for itself. `UI.fit()` gives widths, measures and places the words between the buttons whenever something changes, worked out for a right thumb and
  mirrored for a left one. Where it is too tight the hint waits first, then the older notes, all notes, and the thoughts; never a
  subtitle or a choice. A thing with more than five choices shows them in pages. What is seldom needed waits behind "More", so that
  everything a key can do is there without the settings.
- Held upright, the lens opens until some width is left (`tall` in `view.ts`), and the hands come closer together (`near` in `hands.ts`).
- A conversation sends the words of the wood to the top of the picture. The browser checks measure the contrast and look for anything
  that lies on top of something else, in 28 set-ups of phones and tablets and 19 of computer windows.
- The words can grow to 170 %, as far as the screen has room for the meters (`most` in `ui.ts`). Windows are measured in letters, not in
  pixels (`shape()`), so that large words count as a small window.
- Mouse movement arrives bundled by frames, so the limit that catches false jumps grows with the time since the last frame.
  A wheel gives one step for each notch however small its number, a trackpad one for every hundred pixels.

## Build and test
- `npm run build` makes `dist/index.html`, one file with nothing outside it.
- `npm test` runs the headless suites, four at a time (`node scripts/test.mjs year_ranger wild` for some of them,
  `-t "words"` for one test). `tests/bot.ts` plays whole years through the same intents as a player; `tests/driver.ts` walks
  the quests and endings. `tests/sound.test.ts` looks at every synthesized sound (silent, clipped, clicking, missing), since
  nobody listens in a test. Results go to `docs/test-results.json`.
- `npm run e2e` plays the built file in a real browser: a first day at the desk, every page, the storm at dusk, touch, low phones,
  whatever is written over the picture, gamepad, what the body feels like, every setting moved through the menu and what it changes,
  every button that no other part presses, the sound as it leaves the mixer, a death and an ending on screen, ten seasons and
  weathers, and speed. Results go to `docs/e2e-results.json`.
- `node scripts/build.mjs --dev` adds `window.tools()`, used by the picture scripts to stand anywhere at any hour.

## The app for Mac and Windows
`desktop/` puts the finished `dist/index.html` into a window of its own (Electron). It is the same file as in a browser; the game asks
`desk()` (`src/ui/desk.ts`) whether it runs in the app, and only then shows *Quit* and *Full screen*.
- `main.cjs` serves the page from an address of its own (`ranger://valley/`), so the saves stay in place when the app is moved or
  replaced. The page has no Node, no permissions beyond holding the mouse, full screen and the clipboard, and every request to the
  internet is refused. Before the window closes the page is asked to keep itself, as a browser does by leaving it.
- On Windows there is no menu, because a menu brings keys like Ctrl+W, and Ctrl may well be the key for crouching. The Mac needs one
  for copying and pasting.
- `icon/icon.mjs` draws the icon. `test.mjs` plays the finished app and can also measure frames and photograph ten weathers and
  seasons; `.github/workflows/apps.yml` runs it on real Mac and Windows machines against the very files that people download.
