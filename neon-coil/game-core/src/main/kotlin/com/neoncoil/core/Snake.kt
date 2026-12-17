package com.neoncoil.core

import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * One snake. The head moves freely; the body is the path the head has travelled, recorded as points
 * [Tuning.TRAIL_STEP] apart, so the body follows exactly where the head went.
 */
class Snake(
    val id: Int,
    var name: String,
    var skin: Int,
    val isPlayer: Boolean,
) {
    /** Head position; the arena is centred on 0,0. */
    var x = 0f
        internal set
    var y = 0f
        internal set
    var angle = 0f
        internal set

    /** Where the snake wants to go; it turns toward this at its own turn rate. */
    var targetAngle = 0f
    var wantBoost = false
    var boosting = false
        internal set

    var mass = Tuning.START_MASS
        internal set
    var radius = Tuning.radiusFor(mass)
        internal set
    var alive = true
        internal set

    /** Seconds of spawn protection left. */
    var shield = 0f
        internal set
    var kills = 0
        internal set
    var age = 0f
        internal set
    var peakMass = mass
        internal set
    var killedBy: Snake? = null
        internal set
    var hitWall = false
        internal set

    internal var brain: BotBrain? = null
    internal var dropAcc = 0f

    val length: Float get() = Tuning.lengthFor(mass)
    val score: Int get() = mass.toInt()

    // Path of the head as a ring buffer; index 0 of the logical order is the newest point.
    private var tx = FloatArray(128)
    private var ty = FloatArray(128)
    private var newest = -1

    var trailCount = 0
        private set

    /** Path distance from the newest recorded point to the head. */
    var sinceLast = 0f
        private set

    private fun idx(j: Int): Int {
        val k = newest - j
        return if (k < 0) k + tx.size else k
    }

    /** Puts the snake at [hx],[hy] with a ready-made body: [xs]/[ys] run from the head (index 0) back to the tail. */
    internal fun resetBody(hx: Float, hy: Float, heading: Float, m: Float, xs: FloatArray, ys: FloatArray, n: Int) {
        x = hx
        y = hy
        angle = heading
        targetAngle = heading
        mass = m
        radius = Tuning.radiusFor(m)
        peakMass = m
        newest = -1
        trailCount = 0
        sinceLast = 0f
        if (tx.size < n + 4) {
            var cap = tx.size
            while (cap < n + 4) cap *= 2
            tx = FloatArray(cap)
            ty = FloatArray(cap)
        }
        for (i in n - 1 downTo 0) push(xs[i], ys[i])
    }

    private fun push(px: Float, py: Float) {
        if (trailCount == tx.size) grow()
        newest = (newest + 1) % tx.size
        tx[newest] = px
        ty[newest] = py
        trailCount++
    }

    private fun grow() {
        val cap = tx.size * 2
        val nx = FloatArray(cap)
        val ny = FloatArray(cap)
        for (j in 0 until trailCount) {
            val s = idx(j)
            nx[trailCount - 1 - j] = tx[s]
            ny[trailCount - 1 - j] = ty[s]
        }
        tx = nx
        ty = ny
        newest = trailCount - 1
    }

    /** Moves the head [dist] forward along [angle], recording path points on the way. */
    internal fun advance(dist: Float) {
        val dx = cos(angle)
        val dy = sin(angle)
        var remaining = dist
        while (remaining > 0f) {
            val toNext = Tuning.TRAIL_STEP - sinceLast
            if (remaining >= toNext) {
                x += dx * toNext
                y += dy * toNext
                remaining -= toNext
                push(x, y)
                sinceLast = 0f
            } else {
                x += dx * remaining
                y += dy * remaining
                sinceLast += remaining
                remaining = 0f
            }
        }
    }

    /** Forgets path points the current length no longer needs. */
    internal fun trimTrail() {
        val needed = ((length - sinceLast) / Tuning.TRAIL_STEP).toInt() + 2
        if (trailCount > needed) trailCount = max(needed, 1)
    }

    /** Length of body actually laid out (a snake that just grew fills in as it moves). */
    fun bodyLength(): Float {
        if (trailCount == 0) return 0f
        return min(length, sinceLast + (trailCount - 1) * Tuning.TRAIL_STEP)
    }

    /** Writes the point [s] world units behind the head, measured along the body, into [out]. */
    fun pointAt(s: Float, out: FloatArray) {
        if (trailCount == 0) {
            out[0] = x
            out[1] = y
            return
        }
        if (s <= sinceLast) {
            val t = if (sinceLast > 1e-3f) s / sinceLast else 0f
            out[0] = x + (tx[newest] - x) * t
            out[1] = y + (ty[newest] - y) * t
            return
        }
        val u = (s - sinceLast) / Tuning.TRAIL_STEP
        val j = u.toInt()
        if (j >= trailCount - 1) {
            val k = idx(trailCount - 1)
            out[0] = tx[k]
            out[1] = ty[k]
            return
        }
        val t = u - j
        val a = idx(j)
        val b = idx(j + 1)
        out[0] = tx[a] + (tx[b] - tx[a]) * t
        out[1] = ty[a] + (ty[b] - ty[a]) * t
    }

    /** Body radius at distance [d] behind the head: full width, narrowing over the last quarter. */
    fun radiusAt(d: Float, bodyLen: Float): Float {
        if (bodyLen <= 0f) return radius
        val f = d / bodyLen
        return if (f <= 0.75f) radius else radius * (1f - (f - 0.75f) * 1.8f)
    }
}
