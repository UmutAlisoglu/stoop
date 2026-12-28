# Stoop

**You are a peregrine falcon over Manhattan at sunset.** Climb, pick a street, fold your wings, and pull out above the taxis. Runs in the browser.

![A falcon perched on a water tower between office towers, low sun at the end of the street](docs/images/perch.jpg)

*A real frame from the game.*

> **In development.** Flying, the city, the traffic and the birds work. Light in the side streets, speed on ordinary laptops, menus and game modes are still being built.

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

Brake just above a roof, a ledge or a water tower to land on it.

## Run it

You need [Node.js](https://nodejs.org) 24 or newer, Chrome or Edge, and a dedicated graphics card for now.

```sh
npm ci
npm start -- "?game"
```

The first start prepares the graphics programs and can take half a minute. After that it takes a few seconds. Without `?game` you get the 16 second film the project began with.

## Where things live

- `src/engine/` renders: light, reflections, haze, motion blur, exposure.
- `src/city/` builds the city block by block. `src/street/` fills it with roads, traffic, people and shops.
- `src/life/` holds the falcon and the pigeons. `src/game/` holds flight, camera, collision and input.
- `tools/` holds the tests: flight, play-through, picture comparison and speed.

More in [ARCHITECTURE.md](ARCHITECTURE.md). The plan and what is still missing are in [GAME_PLAN.md](GAME_PLAN.md).

Built with [three.js](https://threejs.org) (MIT).
