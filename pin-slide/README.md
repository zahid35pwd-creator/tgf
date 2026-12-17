# Pin Slide

A tabletop shuffle-bowling game for Android. Slide a puck down a wooden table to knock over 10 pins,
scored with standard bowling rules over 10 frames.

- **Opponents:** Rookie Rex (easy), Pro Paula (medium), Champ Charlie (hard), or a friend (pass-and-play).
- **Controls:** drag the puck sideways in the launch zone to position it; drag back from the puck and
  release to throw (further back = harder; the arrow shows aim and power).
- Scorecard, sounds, vibration and saved stats (games, wins, best score, strikes).

The game is `app/src/main/assets/game.html` (HTML5 canvas, plays in any browser too);
`MainActivity.kt` shows it full screen in a WebView.

## Get the APK
Every push that touches `pin-slide/` runs the **Pin Slide APK** workflow and publishes
`Pin-Slide.apk` on the `pin-slide-latest` release.
