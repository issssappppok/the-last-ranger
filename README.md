# The Last Ranger

A first-person survival game with a slow-burning mystery. You are the new ranger of a remote forest valley. The last one, Elias
Voss, vanished. You have one year.

![Morning sun in the forest, deer in the summer meadow, the river in spring, the lake at dusk, autumn fog, wolf tracks in the snow](docs/valley.jpg)

## Download

| | | |
|---|---|---|
| **Mac, Apple chip** (M1 and later) | [The-Last-Ranger-Mac-Apple-Chip.zip](https://github.com/issssappppok/the-last-ranger/releases/latest/download/The-Last-Ranger-Mac-Apple-Chip.zip) | macOS 13 or newer |
| **Mac, Intel chip** | [The-Last-Ranger-Mac-Intel.zip](https://github.com/issssappppok/the-last-ranger/releases/latest/download/The-Last-Ranger-Mac-Intel.zip) | macOS 13 or newer |
| **Windows** | [The-Last-Ranger-Windows.exe](https://github.com/issssappppok/the-last-ranger/releases/latest/download/The-Last-Ranger-Windows.exe) | Windows 10 or 11, 64-bit |
| **Any browser** | [the-last-ranger.html](https://github.com/issssappppok/the-last-ranger/releases/latest/download/the-last-ranger.html) | save the file, then open it in a browser window |

All of them are the same game. Which chip a Mac has stands in the Apple menu, *About This Mac*. None of them needs the internet while you play.

**The game has not been played on a real Mac yet.** On a rented one with macOS 15 the Intel app installed, macOS asked its question as
described below, and the window opened, but that machine has no graphics chip to draw with. Should the game not start on yours, the
browser file is the way to play.

### The first start

The app is not signed with a paid certificate from Apple or Microsoft, so your computer asks once whether you mean it.

**Mac**

1. Open the downloaded file, if Safari has not done so already, and move *The Last Ranger* into *Applications*. Open it from there.
2. macOS says that it could not verify the app. Press *Done*, not *Move to Trash*.
3. Open *System Settings*, *Privacy & Security*, scroll down to *Security* and press *Open Anyway* next to the app's name. macOS asks
   once more, and for your password or your finger. From then on it opens like any other app.

On macOS 14 and older a right-click on the app, *Open*, *Open* does the same.

**Windows**

1. Start the downloaded file. (If the browser hesitates to keep it, choose *Keep*.)
2. If a blue window says that Windows protected your PC, press *More info*, then *Run anyway*.
3. It installs for you alone, needs no administrator, starts by itself and leaves an icon on the desktop.

Some new Windows 11 computers have *Smart App Control* switched on, which blocks every unsigned app and offers no way around it.
There, the file for the browser is the way to play.

### In the app

- Full screen: *Settings*, *Picture*, *Full screen*. Or F11 or Alt+Enter on Windows, ⌃⌘F or the green button on a Mac.
- Your pages stay on your computer. A newer version finds them again, and removing the app does not remove them.
- To carry a year from the browser to the app or to another computer: *Pages*, *Write out*, and there *Bring in a page*.

## Play

A game day lasts 24 minutes. A month has five days, so the whole year is 60 days. Sleep and waiting move time faster. The first
load builds the valley and takes a little while. Headphones, if you have them.

Everything can be changed in *Settings*, *Controls*.

| | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Walk, look | W A S D or arrows, mouse | sticks | left thumb, right thumb |
| Do it | E or left button | A | tap the choice |
| Other choice | R or wheel | d-pad up, down | tap it |
| Run, crouch, jump | Shift, C, Space | L3, B, Y | push the left thumb far, or Run; Low; More › Jump |
| Aim, fire | right button, left button | LT, RT | Aim is there with a bow, rifle or field glasses in the hands; Loose or Fire while it is held |
| Change what I hold | Q | RB | Hand |
| Lantern, electric torch | F, T | LB, d-pad down | Lamp; More › Torch |
| Compass | B | d-pad up | More › North |
| Pack, make, map, field guide, notebook | Tab or I, K, M, G, N | X, –, d-pad right, d-pad left, Back | Pack and Map; the others are tabs there, and under More |
| Shout, sit and wait | V, Z | R3, – | More › Shout, More › Wait |
| Menu | Esc | Start | Menu |

Hold "Do it" next to a young fire to shield it from the wind and blow on it.

*Settings*, *Comfort* has text size, subtitles with the direction of a sound, head bob, camera shake, and lightning (bright, soft,
or only heard). Lightning never flashes more than three times in a second.

## The picture

No photograph and no finished model is in it: every tree, stone and drop of light is worked out by code.

| | |
|---|---|
| **Baseline** | one model of light for the whole valley: sun, moon, sky, fire and lamps, on wet and dry, rough and smooth |
| **Displacement mapping** | ground, bark and footprints have real depth, with cracks and hollows that hide and shade each other |
| **Fractal trees** | every bough carries smaller boughs; roots spread into the soil |
| **Alpha masking** | needles, leaves, single blades of grass, and the hair of the animals' coats |
| **Procedural textures** | soil, moss, stone, bark and wood, the stones on a river bed and the many-coloured carpet of a bog, all painted by the game when it starts |
| **Soft shadows** | sharp where a thing touches the ground, wide and soft under a crown twenty metres up |
| **Ambient occlusion** | corners, roots and the foot of a tuft are darker, because they see less of the sky |
| **Planar reflection** | lake and river mirror their banks; look down steeply, and you see through to the stones instead |
| **Flow map** | the river runs faster where it is deep, parts at a stone and closes again behind it |
| **Particle system** | rain, snow, smoke, sparks, falling leaves, and dust in the sunlight |
| **Volumetric lighting** | shafts of sun through crowns and fog, and the beam of a lamp |
| **Emissive bloom** | flames, embers, lamps and the sun glow; what is merely lit does not |

*Settings*, *Picture*, *Quality* goes from Low to Ultra. Low is meant for old laptops and leaves out the relief, the coats, the
mirrors, the shade in corners and the widening of shadows. When frames come late, the game lowers its resolution by itself.

## Spoilers

This page gives nothing away. **The source does**: `src/story/`, `src/ui/docart.ts` and the tests for quests and clues in
`tests/` hold the whole solution, because the game is built from them. Do not read them before your year is over.

## Build and test

```
npm install
npm run build      # dist/index.html, the whole game in one file
npm run check      # types
npm test           # headless: rules, whole simulated years, every quest path, clue and ending (its output gives things away)
npm run e2e        # plays the built file in a real browser
```

The last one also needs Playwright: `npm install --no-save playwright && npx playwright install chromium`.

The app is the same file in a window of its own (Electron):

```
cd desktop
npm install
npm start          # the app, without installing it
npm run mac        # on a Mac or on Linux: out/The-Last-Ranger-Mac-*.zip
npm run win        # on Windows: out/The-Last-Ranger-Windows.exe
npm test           # plays the app: start, full screen, save, close, open again
```

`.github/workflows/apps.yml` does all of this on GitHub's own Mac and Windows machines whenever something is pushed. When everything has
passed and the version number (in `package.json` and `desktop/package.json`) has not been out yet, it makes the release by itself, so
raise the number last.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how it is put together, without spoilers. Everything you see and hear is
made by code; the only library in the game is [three.js](https://threejs.org) (MIT licence).
