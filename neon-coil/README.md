# Neon Coil (Android)

An arena snake game in the style of the ".io" snake games: steer a glowing snake around a big round
arena, eat orbs to grow, and make other snakes crash into your body. When a snake crashes, it bursts
into food. Offline, with 24 computer snakes. No ads, no permissions, no network.

## How to play

- **Steer**: drag anywhere for a floating joystick. Or switch the menu's *Controls* to *touch to aim*,
  where the snake heads toward your finger.
- **Boost**: hold the ⚡ button, or put a second finger anywhere. Boosting burns length and leaves a
  trail of food.
- **Die** if your head touches another snake's body or the red wall. In a head-on crash the smaller
  snake loses. Your own body is safe.
- Thin snakes turn sharply. Big ones swing wide but are harder to get around.
- New snakes are see-through for 2.5 s after they spawn.

Your best length, total kills and games played are saved. They unlock 8 more skins (14 in all).

## Download

Every push builds the app on GitHub Actions. On your phone, open the repository's **Releases** page,
choose **Neon Coil (latest build)**, then download `Neon-Coil.apk` and open it. Android will ask you
to allow installing from your browser or file manager.

## Code

| Path | What |
| --- | --- |
| `game-core/` | The rules in plain Kotlin: snake bodies (`Snake`), food (`FoodField`), collisions (`World`, `BodyGrid`), the computer snakes' AI (`BotBrain`), skins. It has its own JVM tests (`./gradlew -p game-core test`), including 10-minute arena soak runs. |
| `app/` | The Android app: `GameView` (frame loop, camera, touch), `WorldRenderer` / `Hud` (drawing), `MainActivity` (menu, pause, game over), `Sfx` (sounds made in code on first launch). |
| `app/src/test/.../ScreenshotTest.kt` | Renders real frames on the JVM with Robolectric into `app/build/shots/` (`./gradlew :app:testDebugUnitTest`). |

Build locally: `./gradlew :app:assembleRelease` (needs the Android SDK, platform 35). The APK is signed
with the shared key in `app/signing.p12`, so each build installs over the last. Use your own private
key before publishing to Google Play.
