# Stoop

**You are a peregrine falcon over Manhattan at sunset.** Climb, pick a street, fold your wings, and pull out above the taxis. Runs in the browser.

![A peregrine falcon sitting on a roof ledge between office towers, low sun at the end of the street](docs/images/perch.jpg)

*A real frame from the game.*

> **In development.** The game is complete enough to play from start to finish. Good speed on laptops without a graphics card is still missing.

## What you can do

- **Fly.** No timer, the whole city.
- **Dive runs.** Eight lines through the city, marked by rings of light. Points for speed, for passing close to walls and for pulling out late. Bronze, silver, gold, and your best run flies along as a ghost.
- **Pigeon hunt.** Three minutes until the light goes. Flocks scatter when they see you; catches in a row are worth more.
- **Photo mode.** Freeze any moment, walk around it with the camera, choose focus, blur and shape, and save the picture in up to 4K.

![A dive run: rings of light mark the way down between two towers, the ghost of the best run flies ahead](docs/images/run.jpg)

![A diving falcon in front of glass towers, taken with the photo mode](docs/images/photo.jpg)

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
| Photo mode | P | View |
| Again / next run | R / N | X / B |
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
- `src/life/` holds the falcon and the pigeons. `src/game/` holds flight, camera, collision, input and the modes, `src/ui/` what you see on the glass.
- `tools/` holds the tests: flight, play-through, picture comparison and speed.

More in [ARCHITECTURE.md](ARCHITECTURE.md). The plan and what is still missing are in [GAME_PLAN.md](GAME_PLAN.md).

Built with [three.js](https://threejs.org) (MIT).
