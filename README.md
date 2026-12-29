# The Shadow Field

Beasts made of darkness have come to the grassland. One old knight still carries the dragon sword, and one old dragon still answers his call.

A 3D action game that runs in the browser, made with [three.js](https://threejs.org).

**Play it: https://orman945.github.io/The-Shadow-Field/** (desktop, mouse and keyboard)

![The knight riding his dragon as it breathes fire](docs/screenshots/dragon-fire.jpg)
![The old knight with the burning sword](docs/screenshots/burning-blade.jpg)

## Controls

| Key | What it does |
| --- | --- |
| W A S D | Walk, hold Shift to run |
| Mouse | Look around, wheel to zoom |
| Left click | Swing, click again to chain three blows |
| Space | Dodge through an attack |
| E | Speak to the smith, call the dragon, climb on, get off |
| On his back | Space to rise, C to descend, hold left click for fire |
| Q | With full mana, become Wealdgrim for a minute; again to turn back |
| As Wealdgrim | Left click to strike, Space to leap and break the ground |
| In his ketchup | It burns and slows you; dodge the stream and walk around the puddles |
| M | View the whole land |
| Esc | Pause |

## Run it on your computer

You need [Node.js](https://nodejs.org).

```
npm install
npm start
```

Then open http://localhost:8000. Opening `index.html` by double click does not work, because browsers block the model files that way.

`npm run build` makes `dist/The Shadow Field.html`, a single file with everything inside that does open by double click.

## Picture

`js/picture.js` finishes every frame: soft shade in corners, sunbeams, glow, colour and film curve. The land in `js/world.js` draws only the grass, trees and rocks that the camera sees or that throw a shadow into view. The four quality levels are the table in `applyQuality` in `js/main.js`; on "Automatic" the game starts at the best one and steps down (`RUNGS`) when frames take longer than about 20 ms.

View distance (pause panel) is the table `VIEWS` in `js/world.js`: how far grass, detailed trees and shadow animals are drawn, in metres. Land, mountains, trees, rocks and buildings are drawn to the horizon at every level, and animals live and hunt at any distance, drawn or not.

`js/hidden.js` skips what stands behind the castle walls or inside the mountain. `js/lean.js` makes lighter copies of the models while the menu is open and draws them where the difference is smaller than a pixel, and for shadows; new models get this by themselves. Set `game.world.hidden.off = true` or `game.lean.on = false` in the browser console to compare.

## What is where

- `index.html`: the page, menus and styling
- `js/`: the game code. `main.js` starts everything; the other files are the world, knight, beasts, dragon, riding, fire, effects and sound.
- `assets/`: the 3D models the game loads, and `assets/sounds/` with every sound
- `tools/`: the build script, the Python (Blender) scripts that made the models, and the test scripts. Run them from the top folder. Some model scripts need Blender source files that are not in this repository.

## Third-party parts

- [three.js](https://github.com/mrdoob/three.js), MIT, see `licenses/three.js.txt`
- [meshoptimizer](https://github.com/zeux/meshoptimizer), which makes the lighter models, MIT, see `licenses/meshoptimizer.txt`
- [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js), MIT, with [Recast Navigation](https://github.com/recastnavigation/recastnavigation), zlib, see `licenses/recast.txt`
- Trees generated with [ez-tree](https://github.com/dgreenheck/ez-tree), MIT, see `licenses/ez-tree.txt`
- Bark textures from [Poly Haven](https://polyhaven.com/license) and [TextureCan](https://texturecan.com/terms), both CC0
- Wealdgrim's body starts from the [MakeHuman](http://www.makehumancommunity.org) base mesh, CC0, see `licenses/makehuman-base-mesh.txt`
- Sound effects made with [ElevenLabs](https://elevenlabs.io)
- The IM Fell English fonts load from Google Fonts

## The castle, gold and the armory

You start in a castle on an island. Shadows cannot follow you over the bridge. Out in the grassland they come in packs and leave gold; the smith by the gate repairs and upgrades the armor and upgrades the sword. Gold and upgrades are saved in the browser. `js/layout.js` holds every place and size, `js/castle.js` what you see there, and `js/realm.js` the gold, the prices and the saving. `node tools/walk.mjs` checks the walls, the dragon, the shop and the saving; `node tools/fight.mjs 4 1 .6 5` lets a test player fight the king (armor, sword, skill, number of fights).

The stone, wood and roof surfaces, the rocks, the stone dragons and the forged armor and sword come from the Python scripts in `tools/castle/`; `js/stone.js` lays the surfaces on the walls and `js/forged.js` dresses the knight. Shadows find their way around the lake and the mountain with `js/ways.js`; after moving a wall in `js/layout.js`, draw its map again with `node tools/castle/nav.mjs`.

## Bratwrath, the Smoked King

A flying sausage in a bun sits on his throne inside the smoking mountain and wakes when you walk in. Beaten, he stays away for three packs. In his hall he thrusts, sweeps and slams with a carving fork, dives from above, and spits ketchup: single lumps at whoever is far away or in the air, and a long stream when his belly swells. The puddles burn and slow. Hits break the bun off him piece by piece; then his wings tear, he falls, and he fights on burnt black.

His numbers are at the top of `js/king.js`; the ketchup is `js/sauce.js`. The model comes from the scripts in `tools/king/` alone: `build.py` shapes and paints him, `glb.py` writes `assets/king.glb`, and `scene.py` builds him in Blender with his skeleton. They need Python with bpy, numpy, scipy, pillow, numba, xatlas and scikit-image.

## Wealdgrim

With full mana (eight banished shadows) Q turns the knight into Wealdgrim, a moss giant, for sixty seconds. The numbers to play with are at the top of `js/giant.js`; `js/rubble.js` holds the flying pieces and the cracks in the ground. The model is made by `tools/wealdgrim_glb.py` from the Blender file.
