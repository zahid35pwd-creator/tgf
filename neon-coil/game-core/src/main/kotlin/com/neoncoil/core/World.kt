package com.neoncoil.core

import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

sealed class GameEvent {
    /** [killer] is null when [victim] hit the arena wall. */
    class Death(val victim: Snake, val killer: Snake?) : GameEvent()
}

/**
 * The whole arena: snakes (bots and at most one player), food, and the rules. Pure Kotlin so it can be
 * simulated and tested without Android; the app only steers the player and draws.
 */
class World(
    seed: Long = System.nanoTime(),
    val arenaRadius: Float = Tuning.ARENA_RADIUS,
    val botCount: Int = Tuning.BOT_COUNT,
    private val foodTarget: Int = Tuning.FOOD_TARGET,
) {
    val rng = Random(seed)
    val snakes = ArrayList<Snake>()
    val food = FoodField(arenaRadius, Tuning.FOOD_MAX)
    val bodies = BodyGrid(arenaRadius)

    /** Deaths since the app last looked; it clears the list after reading. */
    val events = ArrayList<GameEvent>()

    var player: Snake? = null
        private set
    var time = 0f
        private set

    /** Living snakes, heaviest first; refreshed twice a second. */
    var leaderboard: List<Snake> = emptyList()
        private set

    /** Pellets the player has eaten so far (the app plays a sound when this goes up). */
    var playerBites = 0
        private set

    private var nextId = 1
    private val names = NamePool(rng)
    private val respawnAt = ArrayList<Float>()
    private var leaderboardIn = 0f
    private val tmp = FloatArray(2)
    private val deaths = ArrayList<Pair<Snake, Snake?>>()

    init {
        repeat(botCount) { spawnBot(initialBotMass()) }
        topUpFood(Int.MAX_VALUE)
        rebuildBodies()
        food.rebuildGrid()
        refreshLeaderboard()
    }

    // ---------------------------------------------------------------- stepping

    fun update(dt: Float) {
        if (dt <= 0f) return
        if (events.size > 256) events.clear()
        time += dt
        food.rebuildGrid()

        for (s in snakes) if (s.alive) s.brain?.update(s, this, dt)
        for (s in snakes) if (s.alive) move(s, dt)

        rebuildBodies()
        collide()

        for (s in snakes) if (s.alive) eat(s, dt)
        food.update(dt)
        topUpFood(40)

        snakes.removeAll { !it.alive }
        respawnBots()

        leaderboardIn -= dt
        if (leaderboardIn <= 0f) refreshLeaderboard()
    }

    private fun move(s: Snake, dt: Float) {
        s.age += dt
        if (s.shield > 0f) s.shield = max(0f, s.shield - dt)

        val turn = Tuning.turnRateFor(s.radius) * dt
        s.angle = wrapAngle(s.angle + angleDiff(s.angle, s.targetAngle).coerceIn(-turn, turn))
        s.boosting = s.wantBoost && s.mass > Tuning.BOOST_MIN_MASS
        s.advance((if (s.boosting) Tuning.BOOST_SPEED else Tuning.BASE_SPEED) * dt)

        if (s.boosting) {
            val lost = min(Tuning.BOOST_COST * dt, s.mass - Tuning.START_MASS)
            s.mass -= lost
            s.dropAcc += lost * Tuning.BOOST_DROP_SHARE
            if (s.dropAcc >= 1f) {
                s.pointAt(s.bodyLength(), tmp)
                val skin = Skins.get(s.skin)
                food.add(
                    tmp[0] + rng.range(-4f, 4f), tmp[1] + rng.range(-4f, 4f), s.dropAcc,
                    skin.colorAt(rng.nextInt(skin.colors.size * skin.stripe)), rng.range(35f, 50f), rng.nextFloat() * TAU,
                )
                s.dropAcc = 0f
            }
        }
        // Giant bots slowly shed weight so the top of the board stays reachable; the player never does.
        if (!s.isPlayer && s.mass > Tuning.BOT_SOFT_CAP) s.mass -= (s.mass - Tuning.BOT_SOFT_CAP) * 0.003f * dt
        s.radius += (Tuning.radiusFor(s.mass) - s.radius) * min(1f, dt * 3f)
        if (s.mass > s.peakMass) s.peakMass = s.mass
        s.trimTrail()
    }

    private fun rebuildBodies() {
        bodies.clear()
        for (s in snakes) {
            if (!s.alive || s.shield > 0f) continue
            bodies.add(s.x, s.y, s.radius, s, true)
            // Where this head is about to be, so bots steer clear of other snakes' faces.
            val ahead = s.radius * 1.2f + if (s.boosting) 60f else 26f
            bodies.add(s.x + cos(s.angle) * ahead, s.y + sin(s.angle) * ahead, s.radius, s, false, isGhost = true)
            val len = s.bodyLength()
            val spacing = max(Tuning.TRAIL_STEP, s.radius * 0.7f)
            var d = spacing
            while (d <= len) {
                s.pointAt(d, tmp)
                bodies.add(tmp[0], tmp[1], s.radiusAt(d, len), s, false)
                d += spacing
            }
        }
        bodies.build()
    }

    private fun collide() {
        deaths.clear()
        for (s in snakes) {
            if (!s.alive || s.shield > 0f) continue
            val lim = arenaRadius - s.radius * 0.5f
            if (s.x * s.x + s.y * s.y > lim * lim) {
                deaths += s to null
                continue
            }
            val hit = findHit(s)
            if (hit != null) deaths += s to hit
        }
        for ((victim, killer) in deaths) kill(victim, killer)
    }

    /** The snake whose body [s]'s head is touching, if any. Head against head: the lighter snake loses. */
    private fun findHit(s: Snake): Snake? {
        bodies.forEachNear(s.x, s.y, s.radius + bodies.maxR) { i ->
            if (bodies.ownerId[i] != s.id && !bodies.ghost[i]) {
                val dx = bodies.x[i] - s.x
                val dy = bodies.y[i] - s.y
                val rr = s.radius * 0.55f + bodies.r[i] * 0.85f
                if (dx * dx + dy * dy < rr * rr) {
                    val other = bodies.owner[i]!!
                    if (!bodies.head[i] || s.mass <= other.mass) return other
                }
            }
        }
        return null
    }

    private fun kill(s: Snake, killer: Snake?) {
        if (!s.alive) return
        s.alive = false
        s.killedBy = killer
        s.hitWall = killer == null
        s.boosting = false
        if (killer != null) killer.kills++
        dropRemains(s)
        events += GameEvent.Death(s, killer)
        if (!s.isPlayer) {
            names.release(s.name)
            respawnAt += time + rng.range(1.0f, 3.5f)
        }
    }

    /** Turns most of a dead snake's mass into big pellets along where its body was. */
    private fun dropRemains(s: Snake) {
        val len = s.bodyLength()
        val total = s.mass * Tuning.DEATH_DROP_SHARE
        val spacing = max(s.radius * 0.9f, len / 240f)
        val n = max(3, (len / spacing).toInt())
        val each = total / n
        val skin = Skins.get(s.skin)
        val segSpacing = Tuning.segmentSpacing(s.radius)
        var d = 0f
        repeat(n) {
            s.pointAt(d, tmp)
            val jx = rng.range(-1f, 1f) * s.radius * 0.7f
            val jy = rng.range(-1f, 1f) * s.radius * 0.7f
            var px = tmp[0] + jx
            var py = tmp[1] + jy
            val r = hypot(px, py)
            val wall = arenaRadius - 20f
            if (r > wall) {
                px *= wall / r
                py *= wall / r
            }
            food.add(px, py, each, skin.colorAt((d / segSpacing).toInt()), rng.range(55f, 80f), rng.nextFloat() * TAU, jx * 2f, jy * 2f)
            d = min(d + spacing, len)
        }
    }

    private fun eat(s: Snake, dt: Float) {
        val reach = s.radius + Tuning.MAGNET * (0.8f + s.radius / 45f)
        val mouth = s.radius * 0.95f
        val pull = min(1f, dt * 10f)
        food.forEachNear(s.x, s.y, reach) { i ->
            if (!food.eaten[i]) {
                val dx = s.x - food.x[i]
                val dy = s.y - food.y[i]
                val d2 = dx * dx + dy * dy
                if (d2 < reach * reach) {
                    val m = mouth + food.radiusOf(i) * 0.5f
                    if (d2 < m * m) {
                        food.eaten[i] = true
                        s.mass += food.value[i]
                        if (s.isPlayer) playerBites++
                    } else {
                        food.x[i] += dx * pull
                        food.y[i] += dy * pull
                        food.vx[i] = 0f
                        food.vy[i] = 0f
                    }
                }
            }
        }
    }

    private fun topUpFood(budget: Int) {
        var left = budget
        while (food.ambientCount < foodTarget && left > 0) {
            val a = rng.nextFloat() * TAU
            val r = (arenaRadius - 60f) * sqrt(rng.nextFloat())
            val cx = cos(a) * r
            val cy = sin(a) * r
            val clump = if (rng.nextFloat() < 0.25f) rng.nextInt(3, 7) else 1
            repeat(clump) {
                val roll = rng.nextFloat()
                val v = if (roll < 0.70f) 1f else if (roll < 0.92f) 2f else 3f
                val ox = if (clump > 1) rng.range(-40f, 40f) else 0f
                val oy = if (clump > 1) rng.range(-40f, 40f) else 0f
                food.add(cx + ox, cy + oy, v, Skins.foodColors[rng.nextInt(Skins.foodColors.size)], 0f, rng.nextFloat() * TAU)
            }
            left -= clump
        }
    }

    // ---------------------------------------------------------------- spawning

    private fun initialBotMass(): Float {
        val roll = rng.nextFloat()
        return when {
            roll < 0.45f -> rng.range(10f, 50f)
            roll < 0.80f -> rng.range(50f, 250f)
            roll < 0.95f -> rng.range(250f, 900f)
            else -> rng.range(900f, 2200f)
        }
    }

    private fun respawnMass(): Float {
        val roll = rng.nextFloat()
        return when {
            roll < 0.6f -> rng.range(10f, 40f)
            roll < 0.9f -> rng.range(40f, 180f)
            else -> rng.range(180f, 600f)
        }
    }

    private fun respawnBots() {
        var i = respawnAt.size - 1
        while (i >= 0) {
            if (respawnAt[i] <= time) {
                respawnAt.removeAt(i)
                spawnBot(respawnMass())
            }
            i--
        }
    }

    private fun spawnBot(mass: Float): Snake {
        val s = Snake(nextId++, names.take(), rng.nextInt(Skins.all.size), isPlayer = false)
        s.brain = BotBrain(rng)
        val p = findSpawnPoint(clearance = 260f, maxFromCenter = arenaRadius * 0.85f, awayFromPlayer = 750f)
        place(s, p.first, p.second, rng.nextFloat() * TAU, mass)
        s.shield = Tuning.SPAWN_SHIELD
        snakes += s
        return s
    }

    /** Drops the player in at a quiet spot. Any previous player snake is removed first. */
    fun spawnPlayer(name: String, skin: Int): Snake {
        removePlayer()
        val s = Snake(nextId++, name, skin, isPlayer = true)
        val p = findSpawnPoint(clearance = 380f, maxFromCenter = arenaRadius * 0.6f, awayFromPlayer = 0f)
        place(s, p.first, p.second, atan2(-p.second, -p.first) + rng.range(-1f, 1f), Tuning.START_MASS)
        s.shield = Tuning.SPAWN_SHIELD
        snakes += s
        player = s
        playerBites = 0
        refreshLeaderboard()
        return s
    }

    /** Puts a snake exactly where asked, with no spawn shield (for tests and scripted scenes). */
    internal fun addSnake(x: Float, y: Float, heading: Float, mass: Float, isPlayer: Boolean = false, withBrain: Boolean = false): Snake {
        val s = Snake(nextId++, if (isPlayer) "You" else names.take(), snakes.size, isPlayer)
        if (withBrain) s.brain = BotBrain(rng)
        place(s, x, y, heading, mass, straight = true)
        snakes += s
        if (isPlayer) player = s
        rebuildBodies()
        refreshLeaderboard()
        return s
    }

    /** Takes the player out of the arena without leaving food behind (quitting to the menu). */
    fun removePlayer() {
        val p = player ?: return
        p.alive = false
        snakes.remove(p)
        player = null
        refreshLeaderboard()
    }

    private fun findSpawnPoint(clearance: Float, maxFromCenter: Float, awayFromPlayer: Float): Pair<Float, Float> {
        var bx = 0f
        var by = 0f
        var bestScore = -1f
        for (attempt in 0 until 40) {
            val a = rng.nextFloat() * TAU
            val r = maxFromCenter * sqrt(rng.nextFloat())
            val px = cos(a) * r
            val py = sin(a) * r
            val pl = player
            if (awayFromPlayer > 0f && pl != null && pl.alive && hypot(px - pl.x, py - pl.y) < awayFromPlayer) continue
            val near = nearestBody(px, py, clearance)
            if (near >= clearance) return px to py
            if (near > bestScore) {
                bestScore = near
                bx = px
                by = py
            }
        }
        return bx to by
    }

    /** Distance from [px],[py] to the closest snake body (shielded ones too), capped at [limit]. */
    private fun nearestBody(px: Float, py: Float, limit: Float): Float {
        var best = limit
        for (s in snakes) {
            if (!s.alive) continue
            val len = s.bodyLength()
            // Skip snakes that cannot reach the point at all.
            if (hypot(s.x - px, s.y - py) - len - s.radius > best) continue
            val spacing = max(Tuning.TRAIL_STEP, s.radius)
            var d = 0f
            while (d <= len) {
                s.pointAt(d, tmp)
                val gap = hypot(tmp[0] - px, tmp[1] - py) - s.radius
                if (gap < best) best = gap
                d += spacing
            }
        }
        return best
    }

    /** Lays [s] out with its head at [hx],[hy] and a gently curving body behind it, kept inside the arena. */
    private fun place(s: Snake, hx: Float, hy: Float, heading: Float, mass: Float, straight: Boolean = false) {
        val len = Tuning.lengthFor(mass)
        val n = (len / Tuning.TRAIL_STEP).toInt() + 2
        val xs = FloatArray(n)
        val ys = FloatArray(n)
        var px = hx
        var py = hy
        var a = heading + PI_F
        val curl = if (straight) 0f else rng.range(-0.0015f, 0.0015f) * Tuning.TRAIL_STEP
        for (i in 0 until n) {
            xs[i] = px
            ys[i] = py
            val d = hypot(px, py)
            a = if (d > arenaRadius - 300f) {
                a + angleDiff(a, atan2(-py, -px)).coerceIn(-0.12f, 0.12f)
            } else {
                a + curl
            }
            px += cos(a) * Tuning.TRAIL_STEP
            py += sin(a) * Tuning.TRAIL_STEP
        }
        s.resetBody(hx, hy, heading, mass, xs, ys, n)
    }

    // ---------------------------------------------------------------- queries for bots and the app

    fun refreshLeaderboard() {
        leaderboardIn = 0.5f
        leaderboard = snakes.filter { it.alive }.sortedByDescending { it.mass }
    }

    fun rankOf(s: Snake): Int {
        val i = leaderboard.indexOf(s)
        return if (i < 0) leaderboard.size + 1 else i + 1
    }

    /**
     * How far [me] could travel (up to [maxDist]) from its head, starting along [angle] and turning [curvature]
     * radians per world unit, before reaching another body or the wall. [ignoreGhostOf] is a snake whose
     * "about to be here" point is not counted (the one being hunted).
     */
    fun clearance(me: Snake, angle: Float, maxDist: Float, curvature: Float = 0f, ignoreGhostOf: Int = -1): Float {
        val step = max(10f, me.radius * 0.8f)
        val wall = arenaRadius - me.radius * 1.5f
        val wall2 = wall * wall
        val probe = me.radius + 6f
        var a = angle
        var px = me.x
        var py = me.y
        var d = 0f
        while (d < maxDist) {
            a += curvature * step
            px += cos(a) * step
            py += sin(a) * step
            d += step
            if (px * px + py * py > wall2) return d
            if (bodyAt(px, py, probe, me.id, ignoreGhostOf)) return d
        }
        return maxDist
    }

    /** True if a circle of [r] at [px],[py] touches any body (or head-ahead point) that is not [ignoreId]'s. */
    fun bodyAt(px: Float, py: Float, r: Float, ignoreId: Int, ignoreGhostOf: Int = -1): Boolean {
        bodies.forEachNear(px, py, r + bodies.maxR) { i ->
            val owner = bodies.ownerId[i]
            if (owner != ignoreId && !(bodies.ghost[i] && owner == ignoreGhostOf)) {
                val dx = bodies.x[i] - px
                val dy = bodies.y[i] - py
                val rr = r + bodies.r[i]
                if (dx * dx + dy * dy < rr * rr) return true
            }
        }
        return false
    }

    /** Number of bots currently hunting [target]. */
    fun huntersOf(target: Snake): Int = snakes.count { it.alive && it.brain?.target === target }
}
