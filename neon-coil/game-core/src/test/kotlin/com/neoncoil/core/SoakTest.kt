package com.neoncoil.core

import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.test.Test
import kotlin.test.assertTrue

/**
 * Runs whole arenas for minutes of game time: nothing may crash or pile up, bots must both survive
 * a while and die sometimes, and a step must be cheap enough for a phone.
 */
class SoakTest {
    private val dt = 1f / 60f

    @Test
    fun tenMinutesOfBots() {
        for (seed in 1L..3L) {
            val w = World(seed = seed)
            val born = HashMap<Snake, Float>()
            val lifetimes = ArrayList<Float>()
            var kills = 0
            var walls = 0
            var maxMass = 0f
            var maxFood = 0
            var maxPoints = 0
            val steps = 10 * 60 * 60
            val t0 = System.nanoTime()
            repeat(steps) {
                w.update(dt)
                for (s in w.snakes) born.putIfAbsent(s, w.time)
                for (e in w.events) if (e is GameEvent.Death) {
                    lifetimes += w.time - (born[e.victim] ?: 0f)
                    if (e.killer == null) walls++ else kills++
                }
                w.events.clear()
                for (s in w.snakes) if (s.mass > maxMass) maxMass = s.mass
                if (w.food.count > maxFood) maxFood = w.food.count
                if (w.bodies.count > maxPoints) maxPoints = w.bodies.count
                assertTrue(w.snakes.size <= w.botCount)
            }
            val msPerStep = (System.nanoTime() - t0) / 1e6 / steps
            lifetimes.sort()
            val median = if (lifetimes.isEmpty()) 600f else lifetimes[lifetimes.size / 2]
            println(
                "seed $seed: deaths ${lifetimes.size} (kills $kills, wall $walls), median life ${"%.0f".format(median)} s, " +
                    "max mass ${maxMass.toInt()}, max food $maxFood, max body points $maxPoints, " +
                    "${"%.3f".format(msPerStep)} ms/step, bots now ${w.snakes.size}",
            )
            assertTrue(lifetimes.size in 5..600, "deaths ${lifetimes.size}")
            assertTrue(median > 15f, "bots die too fast: median $median s")
            assertTrue(maxFood <= Tuning.FOOD_MAX)
            assertTrue(w.snakes.size >= w.botCount - 6)
            assertTrue(msPerStep < 2.0, "too slow: $msPerStep ms")
        }
    }

    /** A plain "player" that only wanders and dodges the wall: the bots should be able to catch it sometimes, not always at once. */
    @Test
    fun aCarelessPlayerSurvivesAWhile() {
        val w = World(seed = 11)
        val lives = ArrayList<Float>()
        var p = w.spawnPlayer("Tester", 0)
        var t = 0f
        var turnIn = 0f
        var walls = 0
        var hunted = 0
        while (t < 600f) {
            turnIn -= dt
            if (turnIn <= 0f) {
                turnIn = w.rng.range(0.5f, 2f)
                p.targetAngle = p.angle + w.rng.range(-1.5f, 1.5f)
            }
            if (hypot(p.x, p.y) > w.arenaRadius - 400f) p.targetAngle = atan2(-p.y, -p.x)
            w.update(dt)
            w.events.clear()
            t += dt
            if (!p.alive) {
                if (p.killedBy == null) walls++ else if (p.killedBy?.brain?.target === p) hunted++
                lives += p.age
                p = w.spawnPlayer("Tester", 0)
            }
        }
        lives.sort()
        println("careless player: ${lives.size} deaths in 10 min ($walls at the wall, $hunted by its hunter), lives ${lives.map { it.toInt() }}")
        assertTrue(lives.size >= 1, "bots never catch anyone")
        assertTrue(lives.size < 60, "the arena is a meat grinder: ${lives.size} deaths")
    }
}
