package com.neoncoil.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlin.test.assertTrue

class WorldRulesTest {
    private val dt = 1f / 60f

    private fun emptyWorld() = World(seed = 2, botCount = 0, foodTarget = 0)

    private fun World.run(seconds: Float, until: () -> Boolean = { false }) {
        var t = 0f
        while (t < seconds && !until()) {
            update(dt)
            t += dt
        }
    }

    @Test
    fun runningIntoABodyKillsYouAndCreditsTheOwner() {
        val w = emptyWorld()
        val a = w.addSnake(0f, 0f, heading = 0f, mass = 40f)
        // b's body lies across a's path at x = 100, its head well above.
        val b = w.addSnake(100f, 150f, heading = PI_F / 2, mass = 80f)
        w.run(3f) { !a.alive }
        assertFalse(a.alive)
        assertTrue(b.alive)
        assertSame(b, a.killedBy)
        assertEquals(1, b.kills)
        val death = w.events.filterIsInstance<GameEvent.Death>().single()
        assertSame(a, death.victim)
    }

    @Test
    fun deadSnakesTurnIntoFood() {
        val w = emptyWorld()
        val a = w.addSnake(0f, 0f, 0f, 200f)
        w.addSnake(160f, 300f, PI_F / 2, 300f)
        w.run(3f) { !a.alive }
        assertFalse(a.alive)
        var total = 0f
        for (i in 0 until w.food.count) total += w.food.value[i]
        assertTrue(total > 200f * Tuning.DEATH_DROP_SHARE * 0.9f, "dropped $total")
    }

    @Test
    fun headOnTheLighterSnakeLoses() {
        val w = emptyWorld()
        val small = w.addSnake(-150f, 0f, 0f, 30f)
        val big = w.addSnake(150f, 0f, PI_F, 90f)
        w.run(3f) { !small.alive || !big.alive }
        assertFalse(small.alive)
        assertTrue(big.alive)
    }

    @Test
    fun theWallKills() {
        val w = emptyWorld()
        val s = w.addSnake(w.arenaRadius - 200f, 0f, 0f, 20f)
        w.run(3f) { !s.alive }
        assertFalse(s.alive)
        assertTrue(s.hitWall)
        assertNull(s.killedBy)
    }

    @Test
    fun eatingFoodMakesYouHeavier() {
        val w = emptyWorld()
        val s = w.addSnake(0f, 0f, 0f, 10f)
        repeat(10) { w.food.add(60f + it * 20f, 0f, 2f, 0, 0f, 0f) }
        w.run(2f)
        assertEquals(30f, s.mass, 0.01f)
        assertEquals(0, w.food.count)
    }

    @Test
    fun foodIsPulledIntoTheMouth() {
        val w = emptyWorld()
        val s = w.addSnake(0f, 0f, 0f, 10f)
        // Off to the side of the path, but inside the magnet's reach.
        w.food.add(40f, 30f, 1f, 0, 0f, 0f)
        w.run(1f)
        assertEquals(11f, s.mass, 0.01f)
    }

    @Test
    fun boostingBurnsMassAndLeavesATrailOfFood() {
        val w = emptyWorld()
        val s = w.addSnake(0f, 0f, 0f, 30f)
        s.wantBoost = true
        w.run(1f)
        assertTrue(s.boosting)
        assertEquals(30f - Tuning.BOOST_COST, s.mass, 0.3f)
        assertTrue(w.food.count >= 4, "dropped ${w.food.count}")
        // Down near the minimum it stops.
        w.run(3f)
        assertFalse(s.boosting)
        assertTrue(s.mass <= Tuning.BOOST_MIN_MASS + 0.2f && s.mass > Tuning.BOOST_MIN_MASS - 0.5f)
    }

    @Test
    fun boostIsFasterThanCruising() {
        val w = emptyWorld()
        val slow = w.addSnake(0f, -500f, 0f, 40f)
        val fast = w.addSnake(0f, 500f, 0f, 40f)
        fast.wantBoost = true
        w.run(0.5f)
        assertTrue(fast.x > slow.x * 2f, "fast ${fast.x} slow ${slow.x}")
    }

    @Test
    fun spawnShieldLetsYouPassThrough() {
        val w = emptyWorld()
        val a = w.addSnake(0f, 0f, 0f, 40f)
        w.addSnake(100f, 150f, PI_F / 2, 80f)
        a.shield = 5f
        w.run(2f)
        assertTrue(a.alive)
    }

    @Test
    fun turningIsLimitedByThickness() {
        val w = emptyWorld()
        val thin = w.addSnake(0f, -800f, 0f, 10f)
        val fat = w.addSnake(0f, 800f, 0f, 2000f)
        thin.targetAngle = PI_F / 2
        fat.targetAngle = PI_F / 2
        w.run(0.2f)
        assertTrue(thin.angle > fat.angle * 1.5f, "thin ${thin.angle} fat ${fat.angle}")
    }

    @Test
    fun deadBotsAreReplaced() {
        val w = World(seed = 3, botCount = 10, foodTarget = 300)
        val first = w.snakes.first()
        first.alive = false // as if killed outside the rules
        w.snakes.remove(first)
        val victim = w.snakes.first()
        // Steer the victim into the wall and let the respawn timer run.
        victim.brain = null
        victim.shield = 0f
        victim.x = w.arenaRadius + 10f
        victim.y = 0f
        w.run(6f)
        assertFalse(victim.alive)
        assertTrue(w.snakes.size >= 9, "bots: ${w.snakes.size}")
    }

    @Test
    fun skinsUnlockFromProgress() {
        val before = Progress(best = 250, totalKills = 9, games = 2)
        val after = Progress(best = 1200, totalKills = 10, games = 3)
        val names = Skins.newlyUnlocked(before, after).map { it.name }
        assertEquals(listOf("Mint", "Candy", "Tiger", "Rainbow"), names)
        assertTrue(Skins.unlocked(0, Progress()))
        assertFalse(Skins.all.last().unlock.isMet(Progress()))
    }
}
