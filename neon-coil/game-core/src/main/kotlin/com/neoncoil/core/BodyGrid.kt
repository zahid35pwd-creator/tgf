package com.neoncoil.core

import kotlin.math.ceil

/**
 * Sample points along every solid snake body (rebuilt each step), bucketed in a uniform grid so a head
 * only checks the bodies near it.
 */
class BodyGrid(val arenaRadius: Float) {
    val cellSize = 48f

    @PublishedApi internal val gridN = ceil(2 * (arenaRadius + 200f) / cellSize).toInt() + 2
    private val half = arenaRadius + 200f

    var x = FloatArray(2048); private set
    var y = FloatArray(2048); private set
    var r = FloatArray(2048); private set
    var ownerId = IntArray(2048); private set
    var owner = arrayOfNulls<Snake>(2048); private set
    var head = BooleanArray(2048); private set

    /** A point just ahead of a moving head: only bots looking for danger see it, it never kills. */
    var ghost = BooleanArray(2048); private set

    var count = 0
        private set

    /** Largest radius among the points, so callers know how far to look. */
    var maxR = 0f
        private set

    @PublishedApi internal val cellStart = IntArray(gridN * gridN + 1)
    @PublishedApi internal var order = IntArray(2048)
    private val cursor = IntArray(gridN * gridN)

    fun clear() {
        java.util.Arrays.fill(owner, 0, count, null)
        count = 0
        maxR = 0f
    }

    fun add(px: Float, py: Float, pr: Float, s: Snake, isHead: Boolean, isGhost: Boolean = false) {
        if (count == x.size) grow()
        val i = count++
        x[i] = px
        y[i] = py
        r[i] = pr
        ownerId[i] = s.id
        owner[i] = s
        head[i] = isHead
        ghost[i] = isGhost
        if (pr > maxR) maxR = pr
    }

    private fun grow() {
        val n = x.size * 2
        x = x.copyOf(n)
        y = y.copyOf(n)
        r = r.copyOf(n)
        ownerId = ownerId.copyOf(n)
        owner = owner.copyOf(n)
        head = head.copyOf(n)
        ghost = ghost.copyOf(n)
        order = IntArray(n)
    }

    @PublishedApi internal fun cellCoord(v: Float): Int {
        val c = ((v + half) / cellSize).toInt()
        return c.coerceIn(0, gridN - 1)
    }

    fun build() {
        if (order.size < x.size) order = IntArray(x.size)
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

    inline fun forEachNear(cx: Float, cy: Float, reach: Float, action: (Int) -> Unit) {
        val x0 = cellCoord(cx - reach)
        val x1 = cellCoord(cx + reach)
        val y0 = cellCoord(cy - reach)
        val y1 = cellCoord(cy + reach)
        for (gy in y0..y1) {
            val row = gy * gridN
            for (gx in x0..x1) {
                val c = row + gx
                for (k in cellStart[c] until cellStart[c + 1]) action(order[k])
            }
        }
    }
}
