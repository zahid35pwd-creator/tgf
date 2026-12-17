package com.neoncoil.core

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.sqrt

/**
 * All food pellets, stored as parallel arrays (no object per pellet), with a uniform grid rebuilt every
 * step for neighbourhood queries. Removal is swap-with-last, done in [update] after everything has eaten.
 */
class FoodField(val arenaRadius: Float, val capacity: Int) {
    val x = FloatArray(capacity)
    val y = FloatArray(capacity)
    val vx = FloatArray(capacity)
    val vy = FloatArray(capacity)
    val value = FloatArray(capacity)
    val color = IntArray(capacity)
    val phase = FloatArray(capacity)
    val age = FloatArray(capacity)

    /** Seconds the pellet lasts; 0 for the arena's own food, which stays until eaten. */
    val life = FloatArray(capacity)
    val eaten = BooleanArray(capacity)

    var count = 0
        private set

    /** Pellets with no life limit (the arena's own food). */
    var ambientCount = 0
        private set

    val cellSize = 64f

    @PublishedApi internal val gridN = ceil(2 * arenaRadius / cellSize).toInt() + 2
    @PublishedApi internal val cellStart = IntArray(gridN * gridN + 1)
    @PublishedApi internal val order = IntArray(capacity)
    private val cursor = IntArray(gridN * gridN)

    fun radiusOf(i: Int): Float = 3.2f + sqrt(value[i]) * 2.6f

    fun add(px: Float, py: Float, v: Float, c: Int, lifetime: Float, seed: Float, svx: Float = 0f, svy: Float = 0f): Boolean {
        if (count >= capacity) return false
        val i = count++
        x[i] = px
        y[i] = py
        vx[i] = svx
        vy[i] = svy
        value[i] = v
        color[i] = c
        phase[i] = seed
        age[i] = 0f
        life[i] = lifetime
        eaten[i] = false
        if (lifetime == 0f) ambientCount++
        return true
    }

    @PublishedApi internal fun cellCoord(v: Float): Int {
        val c = ((v + arenaRadius) / cellSize).toInt() + 1
        return c.coerceIn(0, gridN - 1)
    }

    fun rebuildGrid() {
        val cells = gridN * gridN
        cellStart.fill(0)
        for (i in 0 until count) cellStart[cellCoord(y[i]) * gridN + cellCoord(x[i]) + 1]++
        for (c in 1..cells) cellStart[c] += cellStart[c - 1]
        System.arraycopy(cellStart, 0, cursor, 0, cells)
        for (i in 0 until count) {
            val c = cellCoord(y[i]) * gridN + cellCoord(x[i])
            order[cursor[c]++] = i
        }
    }

    /** Calls [action] with every pellet index in grid cells touching the square around [cx],[cy] (check the distance yourself). */
    inline fun forEachNear(cx: Float, cy: Float, r: Float, action: (Int) -> Unit) {
        val x0 = cellCoord(cx - r)
        val x1 = cellCoord(cx + r)
        val y0 = cellCoord(cy - r)
        val y1 = cellCoord(cy + r)
        for (gy in y0..y1) {
            val row = gy * gridN
            for (gx in x0..x1) {
                val c = row + gx
                for (k in cellStart[c] until cellStart[c + 1]) action(order[k])
            }
        }
    }

    /** Drifts thrown pellets, ages them, and drops eaten or expired ones. */
    fun update(dt: Float) {
        val damp = max(0f, 1f - dt * 2.5f)
        val wall = arenaRadius - 12f
        for (i in 0 until count) {
            age[i] += dt
            if (vx[i] != 0f || vy[i] != 0f) {
                x[i] += vx[i] * dt
                y[i] += vy[i] * dt
                vx[i] *= damp
                vy[i] *= damp
                if (abs(vx[i]) + abs(vy[i]) < 1f) {
                    vx[i] = 0f
                    vy[i] = 0f
                }
                val d2 = x[i] * x[i] + y[i] * y[i]
                if (d2 > wall * wall) {
                    val k = wall / sqrt(d2)
                    x[i] *= k
                    y[i] *= k
                }
            }
            if (life[i] > 0f && age[i] > life[i]) eaten[i] = true
        }
        compact()
    }

    private fun compact() {
        var i = 0
        while (i < count) {
            if (eaten[i]) {
                if (life[i] == 0f) ambientCount--
                val last = count - 1
                if (i != last) {
                    x[i] = x[last]; y[i] = y[last]
                    vx[i] = vx[last]; vy[i] = vy[last]
                    value[i] = value[last]; color[i] = color[last]
                    phase[i] = phase[last]; age[i] = age[last]
                    life[i] = life[last]; eaten[i] = eaten[last]
                }
                count--
            } else {
                i++
            }
        }
    }

    fun clear() {
        count = 0
        ambientCount = 0
    }
}
