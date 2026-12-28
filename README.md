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
| E | Call the dragon, climb on, get off |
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

## What is where

- `index.html`: the page, menus and styling
- `js/`: the game code. `main.js` starts everything; the other files are the world, knight, beasts, dragon, riding, fire, effects and sound.
- `assets/`: the 3D models the game loads, and `assets/sounds/` with every sound
- `tools/`: the build script, the Python (Blender) scripts that made the models, and the test scripts. Run them from the top folder. Some model scripts need Blender source files that are not in this repository.

## Third-party parts

- [three.js](https://github.com/mrdoob/three.js), MIT, see `licenses/three.js.txt`
- Trees generated with [ez-tree](https://github.com/dgreenheck/ez-tree), MIT, see `licenses/ez-tree.txt`
- Bark textures from [Poly Haven](https://polyhaven.com/license) and [TextureCan](https://texturecan.com/terms), both CC0
- Wealdgrim's body starts from the [MakeHuman](http://www.makehumancommunity.org) base mesh, CC0, see `licenses/makehuman-base-mesh.txt`
- Sound effects made with [ElevenLabs](https://elevenlabs.io)
- The IM Fell English fonts load from Google Fonts

## Bratwrath, the Smoked King

After the third pack a flying sausage in a bun comes down from the sky, and again after every sixth pack from there on. He thrusts, sweeps and slams with a carving fork, dives from above, and spits ketchup: single lumps at whoever is far away or in the air, and a long stream when his belly swells. The puddles burn and slow. Hits break the bun off him piece by piece; then his wings tear, he falls, and he fights on burnt black. Open the page with `?boss` to start with him.

His numbers are at the top of `js/king.js`; the ketchup is `js/sauce.js`. The model comes from the scripts in `tools/king/` alone: `build.py` shapes and paints him, `glb.py` writes `assets/king.glb`, and `scene.py` builds him in Blender with his skeleton. They need Python with bpy, numpy, scipy, pillow, numba, xatlas and scikit-image.

## Wealdgrim

With full mana (eight banished shadows) Q turns the knight into Wealdgrim, a moss giant, for sixty seconds. The numbers to play with are at the top of `js/giant.js`; `js/rubble.js` holds the flying pieces and the cracks in the ground. The model is made by `tools/wealdgrim_glb.py` from the Blender file.
