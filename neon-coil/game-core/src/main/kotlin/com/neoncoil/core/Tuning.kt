package com.neoncoil.core

import kotlin.math.PI
import kotlin.math.ln
import kotlin.math.pow
import kotlin.random.Random

/** Every number that shapes how the game plays, in one place. World units are about one pixel at 1x zoom. */
object Tuning {
    const val ARENA_RADIUS = 3200f
    const val BOT_COUNT = 24

    /** Free-floating food kept in the arena; dropped food (deaths, boosting) comes on top of this. */
    const val FOOD_TARGET = 2300
    const val FOOD_MAX = 7000

    const val START_MASS = 10f
    const val BASE_SPEED = 165f
    const val BOOST_SPEED = 370f
    /** A snake has to be at least this heavy to boost. */
    const val BOOST_MIN_MASS = 14f
    /** Mass burned per second of boosting. */
    const val BOOST_COST = 8f
    /** Share of boosted-away mass that lands behind the snake as food. */
    const val BOOST_DROP_SHARE = 0.7f
    /** Share of a dead snake's mass that turns into food along its body. */
    const val DEATH_DROP_SHARE = 0.75f

    /** Bots heavier than this slowly lose the excess. */
    const val BOT_SOFT_CAP = 1500f

    /** Distance between the recorded points of a snake's path. */
    const val TRAIL_STEP = 4f
    /** Seconds a fresh snake is see-through: it cannot hit or be hit. */
    const val SPAWN_SHIELD = 2.5f
    /** How far past its own radius a snake's mouth pulls food in. */
    const val MAGNET = 40f

    fun lengthFor(mass: Float): Float = 36f + 14f * mass.pow(0.75f)

    fun radiusFor(mass: Float): Float = 9f + 7f * ln(1f + mass / 18f)

    /** Max turn speed in radians per second: thin snakes turn sharply, fat ones swing wide. */
    fun turnRateFor(radius: Float): Float = 4.8f / (1f + (radius - 12f).coerceAtLeast(0f) / 26f)

    /** Spacing of the drawn body circles; skins count their stripes in these. */
    fun segmentSpacing(radius: Float): Float = (radius * 0.42f).coerceAtLeast(2.5f)
}

const val PI_F = PI.toFloat()
const val TAU = (2 * PI).toFloat()

/** Shortest signed turn from [from] to [to], in -PI..PI. */
fun angleDiff(from: Float, to: Float): Float {
    var d = (to - from) % TAU
    if (d > PI_F) d -= TAU
    if (d < -PI_F) d += TAU
    return d
}

fun wrapAngle(a: Float): Float {
    var r = a % TAU
    if (r > PI_F) r -= TAU
    if (r < -PI_F) r += TAU
    return r
}

fun Random.range(lo: Float, hi: Float): Float = lo + nextFloat() * (hi - lo)
