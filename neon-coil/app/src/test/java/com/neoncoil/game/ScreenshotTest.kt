package com.neoncoil.game

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import com.neoncoil.core.BotBrain
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Renders real frames of the game on the JVM (Robolectric's native graphics) and saves them as PNGs in
 * build/shots, so the look can be checked without a phone. Run: ./gradlew :app:testDebugUnitTest
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-port-xxhdpi")
class ScreenshotTest {
    private val out = File("build/shots").apply { mkdirs() }
    private val dt = 1f / 60f

    private fun save(v: View, name: String) {
        val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
        v.draw(Canvas(b))
        File(out, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun gameView(w: Int, h: Int): GameView {
        val v = GameView(RuntimeEnvironment.getApplication()).apply { autoLoop = false }
        v.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
        v.layout(0, 0, w, h)
        return v
    }

    /** Lets a bot brain drive the player for [seconds], so the scene is a natural mid-game moment. */
    private fun play(v: GameView, seconds: Float) {
        v.startRun("You", 0)
        var p = v.world.player!!
        p.brain = BotBrain(v.world.rng)
        var t = 0f
        while (t < seconds) {
            v.tick(dt)
            t += dt
            if (v.mode == GameView.Mode.DEAD) {
                v.startRun("You", 0)
                p = v.world.player!!
                p.brain = BotBrain(v.world.rng)
            }
        }
        p.brain = null
    }

    private fun touch(v: View, action: Int, x: Float, y: Float) {
        val now = SystemClock.uptimeMillis()
        val e = MotionEvent.obtain(now, now, action, x, y, 0)
        v.dispatchTouchEvent(e)
        e.recycle()
    }

    @Test
    fun gameplayPortrait() {
        val v = gameView(1233, 2673)
        play(v, 45f)
        // A thumb on the joystick.
        touch(v, MotionEvent.ACTION_DOWN, 330f, 2150f)
        touch(v, MotionEvent.ACTION_MOVE, 420f, 2080f)
        repeat(20) { v.tick(dt) }
        save(v, "gameplay")
        assertTrue(v.world.player!!.alive)

        val p = v.world.player!!
        p.mass = maxOf(p.mass, 60f)
        p.wantBoost = true
        touch(v, MotionEvent.ACTION_UP, 420f, 2080f)
        repeat(30) {
            p.wantBoost = true
            v.tick(dt)
        }
        save(v, "boost")
    }

    @Test
    @Config(qualifiers = "w891dp-h411dp-land-xxhdpi")
    fun gameplayLandscape() {
        val v = gameView(2673, 1233)
        play(v, 70f)
        save(v, "gameplay-land")
    }

    @Test
    fun menuAndGameOver() {
        val activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        val game = activity.gameView
        game.autoLoop = false
        repeat(240) { game.tick(dt) }
        shadowOf(Looper.getMainLooper()).idle()
        val root = activity.window.decorView
        save(root, "menu")

        activity.onRunOver(RunResult(score = 812, peak = 1043, kills = 4, seconds = 187, bestRank = 3, killer = "Viper", hitWall = false))
        shadowOf(Looper.getMainLooper()).idle()
        save(root, "gameover")
    }

    @Test
    @Config(qualifiers = "w891dp-h411dp-land-xxhdpi")
    fun menuLandscape() {
        val activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        activity.gameView.autoLoop = false
        repeat(120) { activity.gameView.tick(dt) }
        shadowOf(Looper.getMainLooper()).idle()
        save(activity.window.decorView, "menu-land")
    }
}
