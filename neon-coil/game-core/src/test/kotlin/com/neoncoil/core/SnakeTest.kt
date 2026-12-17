package com.neoncoil.core

import kotlin.math.abs
import kotlin.math.hypot
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class SnakeTest {
    private val p = FloatArray(2)

    private fun emptyWorld() = World(seed = 1, botCount = 0, foodTarget = 0)

    @Test
    fun bodyFollowsTheHeadsPath() {
        val w = emptyWorld()
        val s = w.addSnake(0f, 0f, heading = 0f, mass = 40f)
        s.pointAt(0f, p)
        assertEquals(0f, p[0], 1e-3f)
        assertEquals(0f, p[1], 1e-3f)
        // Laid out straight behind the head (heading east, so the body is to the west).
        s.pointAt(60f, p)
        assertEquals(-60f, p[0], 0.5f)
        assertEquals(0f, p[1], 0.5f)

        // Go east 100, then turn to face +y and go 50 more.
        s.advance(100f)
        s.angle = PI_F / 2
        s.advance(50f)
        s.trimTrail()
        assertEquals(100f, s.x, 0.01f)
        assertEquals(50f, s.y, 0.01f)
        // 30 back is on the vertical leg, 80 back is on the horizontal leg.
        s.pointAt(30f, p)
        assertEquals(100f, p[0], 0.5f)
        assertEquals(20f, p[1], 0.5f)
        s.pointAt(80f, p)
        assertEquals(70f, p[0], 0.5f)
        assertEquals(0f, p[1], 0.5f)
        assertEquals(s.length, s.bodyLength(), 0.01f)
    }

    @Test
    fun growingFillsInAsTheSnakeMoves() {
        val w = emptyWorld()
        val s = w.addSnake(0f, 0f, 0f, 10f)
        val before = s.bodyLength()
        s.mass = 200f
        assertEquals(before, s.bodyLength(), Tuning.TRAIL_STEP, "no path behind the old tail yet")
        repeat(400) {
            s.advance(4f)
            s.trimTrail()
        }
        assertEquals(Tuning.lengthFor(200f), s.bodyLength(), 0.01f)
    }

    @Test
    fun sizeCurvesGrowSmoothly() {
        var lastL = 0f
        var lastR = 0f
        var lastTurn = 99f
        for (m in listOf(10f, 30f, 100f, 300f, 1000f, 3000f, 10000f)) {
            val l = Tuning.lengthFor(m)
            val r = Tuning.radiusFor(m)
            val t = Tuning.turnRateFor(r)
            assertTrue(l > lastL && r > lastR && t <= lastTurn, "m=$m")
            lastL = l; lastR = r; lastTurn = t
        }
        assertTrue(Tuning.radiusFor(10000f) < 60f, "fat snakes stay sane")
    }

    @Test
    fun angleHelpers() {
        assertEquals(0.2f, angleDiff(3.0f, 3.2f), 1e-4f)
        assertEquals(0.4f, angleDiff(PI_F - 0.2f, -PI_F + 0.2f), 1e-4f)
        assertEquals(-0.4f, angleDiff(-PI_F + 0.2f, PI_F - 0.2f), 1e-4f)
        assertTrue(abs(wrapAngle(7f) - (7f - TAU)) < 1e-4f)
    }

    @Test
    fun ringBufferKeepsOrderWhenItGrows() {
        val w = emptyWorld()
        val s = w.addSnake(0f, 0f, 0f, 10f)
        s.mass = 3000f // needs far more points than the starting buffer holds
        repeat(3000) {
            s.advance(3.3f)
            s.trimTrail()
        }
        // A straight path: every point at distance d is exactly d behind the head.
        for (d in listOf(0f, 17f, 400f, 1234f, s.bodyLength() - 1f)) {
            s.pointAt(d, p)
            assertEquals(s.x - d, p[0], 0.2f, "d=$d")
            assertEquals(0f, p[1], 0.2f)
        }
        assertTrue(hypot(s.x, s.y) > 9000f)
    }
}
