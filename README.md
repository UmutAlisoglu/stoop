# Stoop

**You are a peregrine falcon over Manhattan at sunset.** Climb, pick a street, fold your wings, and pull out above the taxis. Runs in the browser.

![A peregrine falcon sitting on a roof ledge between office towers, low sun at the end of the street](docs/images/perch.jpg)

*A real frame from the game.*

> **In development.** Flying, the city, its light, the traffic, the birds, sound and menus work. Dive runs, the pigeon hunt, photo mode and good speed on laptops without a graphics card are still being built.

The city, the falcon, the light and the sound are all made by code. There are no 3D models, photos or recordings in this repository.

## Controls

| | Mouse and keyboard | Gamepad |
|---|---|---|
| Steer | Mouse or arrow keys | Left stick |
| Fold your wings and dive | Space or left button | RT |
| Brake and turn tightly | S or right button | LT |
| Flap and climb | W | A |
| Roll aside | A / D | LB / RB |
| Look back | C | Y |
| Pause | Escape | Menu |
| Full screen | F | |

Brake just above a roof, a ledge or a water tower to land on it.

## Run it

You need [Node.js](https://nodejs.org) 24 or newer, Chrome or Edge, and a dedicated graphics card for now.

```sh
npm ci
npm start
```

The whole city is loaded before take-off, so nothing has to be fetched or built in flight. The first start takes about 15 seconds, because the graphics programs are prepared once; later ones take about half of that. `npm start -- "?film"` shows the 16 second film the project began with.

The picture adjusts its sharpness to your graphics card by itself. Settings has fixed levels as well.

## Where things live

- `src/engine/` renders: light, reflections, haze, motion blur, exposure.
- `src/city/` builds the city block by block. `src/street/` fills it with roads, traffic, people and shops.
- `src/life/` holds the falcon and the pigeons. `src/game/` holds flight, camera, collision and input.
- `tools/` holds the tests: flight, play-through, picture comparison and speed.

More in [ARCHITECTURE.md](ARCHITECTURE.md). The plan and what is still missing are in [GAME_PLAN.md](GAME_PLAN.md).

Built with [three.js](https://threejs.org) (MIT).
