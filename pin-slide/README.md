# Slide Table

A tabletop sliding game for Android, with two games:

- **Shuffleboard**: 4 pucks each per round, thrown in turn. Zones are worth 1, 2 and 3, and a puck
  hanging over the far edge is worth 4. Only the side with the furthest puck scores. Knock the other
  side's pucks off the table. First to 15 (or 21) wins.
- **Pin Bowl**: slide a heavy puck into 10 pins; ten frames scored like bowling.

Features: 7 computer opponents (Rookie Rex to Master Mo, all open) plus pass-and-play for two people;
drag-back or flick throwing with adjustable sensitivity; instant replay; fast-forward (tap and hold
while pucks slide); closeup of the far end; one do-over per game; motion streaks; six puck designs
unlocked by playing; saved record.

The game is HTML5 canvas in `app/src/main/assets/` (`core.js` physics/drawing/input, `shuffle.js`
and `bowl.js` rules and computer play, `ui.js` menus). `MainActivity.kt` shows it full screen in a WebView.
Open `game.html` in a browser to play it on a computer.

## Get the APK
Every push that touches `pin-slide/` runs the **Pin Slide APK** workflow and publishes
`Pin-Slide.apk` on the `pin-slide-latest` release.
