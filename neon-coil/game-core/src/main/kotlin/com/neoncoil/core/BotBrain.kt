package com.neoncoil.core

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/**
 * A computer snake's mind. Several times a second it looks ahead for bodies and the wall; when the way is
 * clear it hunts (cuts in front of another snake's head), goes for the best food nearby, or wanders.
 * Skill sets how fast it reacts and how often it fails to notice danger, so bots are beatable.
 */
class BotBrain(private val rng: Random) {
    val skill = rng.nextFloat()
    val aggression = rng.nextFloat()

    internal var target: Snake? = null
        private set

    /** What the last decision was (for tests): 0 dodge, 1 wall, 2 hunt, 3 food, 4 wander. */
    internal var mode = 4
        private set

    private var thinkIn = rng.nextFloat() * 0.2f
    private var huntFor = 0f
    private var huntCooldown = rng.range(2f, 7f)
    private var wander = rng.nextFloat() * TAU
    private var rushFor = 0f

    fun update(me: Snake, w: World, dt: Float) {
        huntCooldown -= dt
        huntFor -= dt
        rushFor -= dt
        thinkIn -= dt
        if (thinkIn > 0f) return
        thinkIn = 0.07f + (1f - skill) * 0.13f + rng.nextFloat() * 0.04f
        think(me, w)
    }

    private fun think(me: Snake, w: World) {
        me.wantBoost = false
        val look = 70f + me.radius * 3.5f + if (me.boosting) 120f else 45f

        // 1. Something in the way? Try curving paths (as the snake really turns) and take the most open one.
        val careless = rng.nextFloat() < (1f - skill) * 0.03f
        if (!careless) {
            val speed = if (me.boosting) Tuning.BOOST_SPEED else Tuning.BASE_SPEED
            val maxCurve = Tuning.turnRateFor(me.radius) / speed
            val ignore = target?.id ?: -1
            val straight = w.clearance(me, me.angle, look, 0f, ignore)
            val gentle = min(
                w.clearance(me, me.angle, look * 0.6f, maxCurve * 0.3f, ignore),
                w.clearance(me, me.angle, look * 0.6f, -maxCurve * 0.3f, ignore),
            )
            if (straight < look * 0.8f || gentle < look * 0.35f) {
                var bestF = 0f
                var bestScore = -1e9f
                for (f in DODGE_TURNS) {
                    val score = w.clearance(me, me.angle, look * 1.8f, maxCurve * f, ignore) - abs(f) * 10f
                    if (score > bestScore) {
                        bestScore = score
                        bestF = f
                    }
                }
                me.targetAngle = wrapAngle(me.angle + bestF * 1.6f)
                target = null
                mode = 0
                return
            }
        }

        // 2. Drifting toward the wall: head back in.
        val fromCenter = hypot(me.x, me.y)
        if (fromCenter > w.arenaRadius - 250f - me.radius * 4f) {
            me.targetAngle = atan2(-me.y, -me.x) + rng.range(-0.5f, 0.5f)
            target = null
            mode = 1
            return
        }

        // 3. Hunting: get in front of someone's head so they run into us.
        if (hunt(me, w)) {
            mode = 2
            return
        }

        // 4. Food.
        if (seekFood(me, w)) {
            mode = 3
            return
        }

        // 5. Nothing to do: meander.
        mode = 4
        wander += rng.range(-0.6f, 0.6f)
        me.targetAngle = wander
    }

    private fun hunt(me: Snake, w: World): Boolean {
        val t0 = target
        if (t0 == null && huntCooldown <= 0f) {
            huntCooldown = rng.range(3f, 9f)
            if (me.mass >= 30f && rng.nextFloat() < aggression * 0.8f) pickTarget(me, w)
        }
        val t = target ?: return false
        val dist = hypot(t.x - me.x, t.y - me.y)
        if (!t.alive || t.shield > 0f || huntFor <= 0f || dist > 650f) {
            target = null
            return false
        }
        val lead = 50f + t.radius * 3f + dist * 0.35f
        val ax = t.x + cos(t.angle) * lead
        val ay = t.y + sin(t.angle) * lead
        me.targetAngle = atan2(ay - me.y, ax - me.x)
        val off = abs(angleDiff(me.angle, me.targetAngle))
        if (off < 0.35f && dist < 380f && me.mass > 24f && rng.nextFloat() < 0.35f + aggression * 0.5f &&
            w.clearance(me, me.angle, 180f, 0f, t.id) >= 180f
        ) {
            me.wantBoost = true
        }
        return true
    }

    private fun pickTarget(me: Snake, w: World) {
        var best: Snake? = null
        var bestD = 480f
        for (s in w.snakes) {
            if (s === me || !s.alive || s.shield > 0f) continue
            var d = hypot(s.x - me.x, s.y - me.y)
            // Leave a new player alone for a bit, and never let more than one bot (two once they are big) chase them.
            if (s.isPlayer) {
                if (s.age < 15f || w.huntersOf(s) >= (if (s.mass < 150f) 1 else 2)) continue
                if (s.mass > 150f) d *= 0.8f
            }
            if (d < bestD) {
                bestD = d
                best = s
            }
        }
        if (best != null) {
            target = best
            huntFor = rng.range(2.5f, 6f)
        }
    }

    private fun seekFood(me: Snake, w: World): Boolean {
        val range = 260f + me.radius * 5f
        var bestI = -1
        var bestScore = 0f
        var bestD = 0f
        val f = w.food
        f.forEachNear(me.x, me.y, range) { i ->
            if (!f.eaten[i]) {
                val dx = f.x[i] - me.x
                val dy = f.y[i] - me.y
                val d = hypot(dx, dy)
                if (d < range) {
                    val off = abs(angleDiff(me.angle, atan2(dy, dx)))
                    val score = f.value[i] / (d + 30f + off * 70f)
                    if (score > bestScore) {
                        bestScore = score
                        bestI = i
                        bestD = d
                    }
                }
            }
        }
        if (bestI < 0) return false
        me.targetAngle = atan2(f.y[bestI] - me.y, f.x[bestI] - me.x)
        // Dash for a big pile (usually what is left of a snake) when bold enough.
        if (f.value[bestI] >= 3f && bestD > 120f && me.mass > 30f && aggression > 0.55f) {
            if (rushFor <= 0f && rng.nextFloat() < 0.25f) rushFor = rng.range(0.4f, 1.0f)
        }
        if (rushFor > 0f && w.clearance(me, me.angle, 200f) >= 200f) me.wantBoost = true
        return true
    }

    private companion object {
        /** Turn strengths tried when dodging: share of the max turn rate, negative is right. */
        val DODGE_TURNS = floatArrayOf(0f, 0.35f, -0.35f, 0.7f, -0.7f, 1f, -1f)
    }
}
