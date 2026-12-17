# Rascal Ridge

A 2D physics driving game in the hill-climb genre. A goggled raccoon drives over endless
procedurally generated hills: balance gas and brake so you don't flip, grab fuel cans before
the tank runs dry, collect coins, and spend them on upgrades, new vehicles and new stages.

Open `index.html` in any modern browser — no build step, no dependencies.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Gas (in the air: tilt back) | `→` / `D` | right pedal |
| Brake / reverse (in the air: tilt forward) | `←` / `A` | left pedal |
| Pause | `Esc` / `P` | pause button |

The run ends when the raccoon's head touches the ground, or when you run out of fuel and roll to a stop.

## What's in it

- **Physics**: a small purpose-built rigid-body solver (`js/physics.js`) — wheel joints with
  suspension springs, drive motors and travel limits, friction contacts against the terrain,
  solved with sequential impulses at 240 Hz.
- **5 stages**: Greenvale (farm hills), Sunscorch Dunes (sharp crests, soft sand),
  Frostbite Pass (glare ice), Lunar Flats (low gravity, craters), Ember Ridge (steep volcanic ridges).
  Terrain gets harder the further you drive.
- **5 vehicles**: Mule (pickup), Dart (dirt bike), Clodhopper (tractor), Sandpiper (dune buggy),
  Goliath (monster truck) — each with its own mass, grip, power, suspension and air control.
- **Upgrades**: engine, tyres, suspension and fuel tank, 8 levels each, per vehicle.
- **Bonuses**: air time, flips and distance milestones pay extra coins.
- All art is drawn in code on a canvas and all sound is synthesised with Web Audio.
- Progress is saved in the browser's `localStorage`.

## Files

```
index.html        page shell: HUD, garage, dialogs
css/style.css     UI styling
js/util.js        math, noise, colour helpers
js/physics.js     bodies, wheel joints, terrain contacts
js/data.js        stages, vehicles, upgrades, economy (tune the game here)
js/terrain.js     endless terrain, coins, fuel cans, scenery placement
js/sim.js         vehicle controls and game rules (no DOM)
js/art.js         drawing of vehicles, the raccoon, pickups and scenery
js/audio.js       synthesised sound effects and engine note
js/game.js        renderer, camera, particles, input, main loop
js/ui.js          garage, upgrades, results, save data, boot
tools/sim-test.js headless bot that drives every vehicle on every stage
```

`node tools/sim-test.js [stage|all] [vehicle|all] [seconds] [upgradeLevel]` runs the
simulation without a browser and prints distance, coins, crashes and physics health for balancing.
