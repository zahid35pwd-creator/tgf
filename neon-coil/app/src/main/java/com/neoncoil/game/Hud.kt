package com.neoncoil.game

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import com.neoncoil.core.Skins
import com.neoncoil.core.Snake
import com.neoncoil.core.Tuning
import com.neoncoil.core.World
import java.text.NumberFormat
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin

/** Everything drawn on top of the arena while playing: score, minimap, leaderboard, controls, messages. */
class Hud(private val v: GameView) {
    private val d = v.density
    private val numbers = NumberFormat.getIntegerInstance()

    private class Toast(val text: String, val color: Int, var ttl: Float)

    private val toasts = ArrayList<Toast>()

    /** Seconds left to show the how-to-play hint. */
    var hint = 0f

    private val bold = Typeface.create("sans-serif", Typeface.BOLD)
    private val medium = Typeface.create("sans-serif-medium", Typeface.NORMAL)

    private val panel = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x8C0A1024.toInt() }
    private val panelEdge = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = 0x33FFFFFF
        style = Paint.Style.STROKE
        strokeWidth = 1f * d
    }
    private val white = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt() }
    private val big = text(26f, 0xFFFFFFFF.toInt(), bold)
    private val small = text(12f, 0xCCD5DEFF.toInt(), medium)
    private val title = text(11f, 0xB38CF23C.toInt(), bold).apply { letterSpacing = 0.12f }
    private val row = text(12.5f, 0xE6FFFFFF.toInt(), medium)
    private val rowRight = text(12.5f, 0xE6FFFFFF.toInt(), bold).apply { textAlign = Paint.Align.RIGHT }
    private val hintText = text(14f, 0xFFFFFFFF.toInt(), medium).apply {
        textAlign = Paint.Align.CENTER
        setShadowLayer(4f * d, 0f, 1f * d, 0xCC000000.toInt())
    }
    private val toastText = text(15f, 0xFFFFFFFF.toInt(), bold).apply { textAlign = Paint.Align.CENTER }
    private val mapRing = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1.5f * d
        color = 0x99FF3D63.toInt()
    }
    private val dot = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 2.5f * d
    }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val bolt = Path()
    private val rect = RectF()

    private fun text(sp: Float, color: Int, face: Typeface) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = sp * d
        this.color = color
        typeface = face
    }

    fun toast(text: String, color: Int) {
        toasts.add(0, Toast(text, color, 2.6f))
        if (toasts.size > 3) toasts.removeAt(toasts.size - 1)
    }

    fun clear() {
        toasts.clear()
        hint = 0f
    }

    fun update(dt: Float) {
        hint -= dt
        val it = toasts.iterator()
        while (it.hasNext()) {
            val t = it.next()
            t.ttl -= dt
            if (t.ttl <= 0f) it.remove()
        }
    }

    // ------------------------------------------------------------- layout (shared with touch handling)

    private val pad get() = 12f * d
    private val pauseX get() = v.safeL + pad + 20f * d
    private val pauseY get() = v.safeT + pad + 20f * d
    private val boostX get() = v.width - v.safeR - pad - 46f * d
    private val boostY get() = v.height - v.safeB - pad - 54f * d

    fun hitPause(x: Float, y: Float) = hypot(x - pauseX, y - pauseY) < 30f * d

    fun hitBoost(x: Float, y: Float) = hypot(x - boostX, y - boostY) < 54f * d

    // ------------------------------------------------------------- drawing

    fun draw(c: Canvas, w: World, p: Snake) {
        drawScore(c, w, p)
        drawMinimap(c, w, p)
        drawLeaderboard(c, w, p)
        drawBoost(c, p)
        drawJoystick(c)
        drawHint(c)
        drawToasts(c)
    }

    fun drawToastsOnly(c: Canvas) = drawToasts(c)

    private fun drawScore(c: Canvas, w: World, p: Snake) {
        c.drawCircle(pauseX, pauseY, 20f * d, panel)
        c.drawCircle(pauseX, pauseY, 20f * d, panelEdge)
        rect.set(pauseX - 6.5f * d, pauseY - 7f * d, pauseX - 2.5f * d, pauseY + 7f * d)
        c.drawRoundRect(rect, 1.5f * d, 1.5f * d, white)
        rect.offset(9f * d, 0f)
        c.drawRoundRect(rect, 1.5f * d, 1.5f * d, white)

        val x = pauseX + 30f * d
        c.drawText(numbers.format(p.score), x, v.safeT + pad + 22f * d, big)
        val kills = if (p.kills == 1) "1 kill" else "${p.kills} kills"
        c.drawText("Rank ${w.rankOf(p)} of ${w.leaderboard.size}  ·  $kills", x, v.safeT + pad + 40f * d, small)
    }

    private fun drawMinimap(c: Canvas, w: World, p: Snake) {
        val r = 44f * d
        val cx = v.safeL + pad + r
        val cy = v.safeT + pad + 56f * d + r
        c.drawCircle(cx, cy, r, panel)
        c.drawCircle(cx, cy, r, mapRing)
        val k = r / w.arenaRadius
        var shown = 0
        for (s in w.leaderboard) {
            if (s.isPlayer) continue
            dot.color = Skins.get(s.skin).colors[0]
            dot.alpha = 220
            c.drawCircle(cx + s.x * k, cy + s.y * k, 2.6f * d, dot)
            if (++shown == 5) break
        }
        val px = cx + p.x * k
        val py = cy + p.y * k
        c.drawCircle(px, py, 3.6f * d, white)
        white.strokeWidth = 1.6f * d
        c.drawLine(px, py, px + cos(p.angle) * 8f * d, py + sin(p.angle) * 8f * d, white)
    }

    private fun drawLeaderboard(c: Canvas, w: World, p: Snake) {
        val board = w.leaderboard
        val rows = min(if (v.height > v.width) 10 else 6, board.size)
        val rank = board.indexOf(p)
        val extra = rank >= rows
        val lineH = 17f * d
        val bw = 176f * d
        val right = v.width - v.safeR - pad
        val left = right - bw
        val top = v.safeT + pad
        val h = 28f * d + (rows + if (extra) 1 else 0) * lineH + 4f * d
        rect.set(left, top, right, top + h)
        c.drawRoundRect(rect, 12f * d, 12f * d, panel)
        c.drawText("LEADERBOARD", left + 12f * d, top + 18f * d, title)
        var y = top + 28f * d + lineH - 5f * d
        for (i in 0 until rows) {
            drawRow(c, i + 1, board[i], board[i] === p, left, right, y)
            y += lineH
        }
        if (extra) drawRow(c, rank + 1, p, true, left, right, y)
    }

    private fun drawRow(c: Canvas, rank: Int, s: Snake, me: Boolean, left: Float, right: Float, y: Float) {
        val color = if (me) 0xFFFFE24D.toInt() else 0xE6FFFFFF.toInt()
        row.color = color
        rowRight.color = color
        rowRight.textAlign = Paint.Align.RIGHT
        c.drawText("$rank", left + 30f * d, y, rowRight)
        dot.color = Skins.get(s.skin).colors[0]
        c.drawCircle(left + 39f * d, y - 4f * d, 3.5f * d, dot)
        c.drawText(fit(s.name, row, 82f * d), left + 48f * d, y, row)
        c.drawText(numbers.format(s.score), right - 12f * d, y, rowRight)
    }

    private fun fit(s: String, paint: Paint, maxW: Float): String {
        if (paint.measureText(s) <= maxW) return s
        val n = paint.breakText(s, true, maxW - paint.measureText("…"), null)
        return s.substring(0, n) + "…"
    }

    private fun drawBoost(c: Canvas, p: Snake) {
        val can = p.mass > Tuning.BOOST_MIN_MASS
        val on = p.boosting
        val r = 40f * d
        fill.color = if (on) 0x99FFC531.toInt() else 0x660A1024
        c.drawCircle(boostX, boostY, r, fill)
        ring.color = if (on) 0xFFFFE24D.toInt() else 0xB3FFE24D.toInt()
        ring.alpha = if (can) ring.alpha else 70
        c.drawCircle(boostX, boostY, r, ring)
        // Lightning bolt, drawn in a 24-unit box.
        val k = 1.25f * d
        val ox = boostX - 12f * k
        val oy = boostY - 12f * k
        bolt.reset()
        bolt.moveTo(ox + 14f * k, oy + 1.5f * k)
        bolt.lineTo(ox + 4f * k, oy + 13.5f * k)
        bolt.lineTo(ox + 11f * k, oy + 13.5f * k)
        bolt.lineTo(ox + 9.5f * k, oy + 22.5f * k)
        bolt.lineTo(ox + 20f * k, oy + 9.5f * k)
        bolt.lineTo(ox + 13f * k, oy + 9.5f * k)
        bolt.close()
        fill.color = if (can) 0xFFFFE24D.toInt() else 0x66FFE24D
        c.drawPath(bolt, fill)
    }

    private fun drawJoystick(c: Canvas) {
        if (v.joyId == -1) return
        val r = GameView.JOY_RADIUS * d
        fill.color = 0x1FFFFFFF
        c.drawCircle(v.joyBaseX, v.joyBaseY, r, fill)
        ring.color = 0x40FFFFFF
        c.drawCircle(v.joyBaseX, v.joyBaseY, r, ring)
        var kx = v.joyX - v.joyBaseX
        var ky = v.joyY - v.joyBaseY
        val len = hypot(kx, ky)
        if (len > r) {
            kx = kx / len * r
            ky = ky / len * r
        }
        fill.color = 0x73FFFFFF
        c.drawCircle(v.joyBaseX + kx, v.joyBaseY + ky, 22f * d, fill)
    }

    private fun drawHint(c: Canvas) {
        if (hint <= 0f) return
        val a = min(1f, hint)
        hintText.alpha = (255 * a).toInt()
        val first = if (v.controls == Controls.JOYSTICK) "Drag anywhere to steer" else "Touch where you want to go"
        val y = v.height - v.safeB - 120f * d
        c.drawText("$first  ·  hold ⚡ to boost", v.width / 2f, y, hintText)
        c.drawText("Make other snakes crash into your body", v.width / 2f, y + 22f * d, hintText)
    }

    private fun drawToasts(c: Canvas) {
        var y = v.safeT + pad + 74f * d
        if (v.width > v.height) y = v.safeT + pad + 18f * d
        for (t in toasts) {
            val a = min(1f, t.ttl * 2f)
            val w = toastText.measureText(t.text) + 28f * d
            rect.set(v.width / 2f - w / 2, y, v.width / 2f + w / 2, y + 32f * d)
            panel.alpha = (140 * a).toInt()
            c.drawRoundRect(rect, 16f * d, 16f * d, panel)
            panel.alpha = 140
            toastText.color = t.color
            toastText.alpha = (255 * a).toInt()
            c.drawText(t.text, v.width / 2f, y + 21.5f * d, toastText)
            y += 38f * d
        }
    }
}
