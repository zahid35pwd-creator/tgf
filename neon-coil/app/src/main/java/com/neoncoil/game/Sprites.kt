package com.neoncoil.game

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/** Pre-drawn bitmaps (shaded body balls, food glows, the floor tile) so a frame is mostly bitmap blits. */
class Sprites {
    private val balls = HashMap<Int, Bitmap>()
    private val glows = HashMap<Int, Bitmap>()

    fun ball(color: Int): Bitmap = balls.getOrPut(color) { makeBall(color) }

    fun glow(color: Int): Bitmap = glows.getOrPut(color) { makeGlow(color) }

    companion object {
        const val BALL = 96
        const val GLOW = 64

        /** Floor tile pixels per world unit. */
        const val TILE_SCALE = 2f

        fun makeBall(color: Int, size: Int = BALL): Bitmap {
            val b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val c = Canvas(b)
            val r = size / 2f
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.color = shade(color, 0.42f)
            c.drawCircle(r, r, r, p)
            p.shader = RadialGradient(
                r * 0.74f, r * 0.64f, r * 1.12f,
                intArrayOf(tint(color, 0.5f), color, shade(color, 0.68f)),
                floatArrayOf(0f, 0.48f, 1f), Shader.TileMode.CLAMP,
            )
            c.drawCircle(r, r, r * 0.87f, p)
            p.shader = RadialGradient(r * 0.68f, r * 0.54f, r * 0.4f, 0x8CFFFFFF.toInt(), 0x00FFFFFF, Shader.TileMode.CLAMP)
            c.drawCircle(r * 0.68f, r * 0.54f, r * 0.4f, p)
            return b
        }

        fun makeGlow(color: Int, size: Int = GLOW): Bitmap {
            val b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val c = Canvas(b)
            val r = size / 2f
            val rgb = color and 0x00FFFFFF
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.shader = RadialGradient(
                r, r, r,
                intArrayOf(tint(color, 0.75f), tint(color, 0.15f), (0x99 shl 24) or rgb, (0x2E shl 24) or rgb, rgb),
                floatArrayOf(0f, 0.14f, 0.28f, 0.55f, 1f), Shader.TileMode.CLAMP,
            )
            c.drawCircle(r, r, r, p)
            return b
        }

        /** A seamless floor of pointy-top hexagons, [TILE_SCALE] pixels per world unit. */
        fun makeHexTile(side: Float = 56f): Bitmap {
            val s = side * TILE_SCALE
            val w = (sqrt(3f) * s).roundToInt()
            val h = (3f * s).roundToInt()
            val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val c = Canvas(b)
            c.drawColor(0xFF070B18.toInt())
            val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF0C1226.toInt() }
            val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = 0xFF151E3D.toInt()
                style = Paint.Style.STROKE
                strokeWidth = 2.5f
            }
            val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x1A8CA6FF }
            val path = Path()
            for (row in -1..2) {
                for (col in -1..2) {
                    val cx = col * w + if (row % 2 != 0) w / 2f else 0f
                    val cy = row * 1.5f * s
                    path.reset()
                    for (k in 0 until 6) {
                        val a = Math.toRadians((60.0 * k - 90.0)).toFloat()
                        val px = cx + cos(a) * s * 0.93f
                        val py = cy + sin(a) * s * 0.93f
                        if (k == 0) path.moveTo(px, py) else path.lineTo(px, py)
                    }
                    path.close()
                    c.drawPath(path, fill)
                    c.drawPath(path, edge)
                    c.drawCircle(cx, cy, 3f, dot)
                }
            }
            return b
        }

        fun shade(c: Int, k: Float): Int =
            Color.argb(Color.alpha(c), (Color.red(c) * k).toInt(), (Color.green(c) * k).toInt(), (Color.blue(c) * k).toInt())

        fun tint(c: Int, k: Float): Int = Color.argb(
            Color.alpha(c),
            (Color.red(c) + (255 - Color.red(c)) * k).toInt(),
            (Color.green(c) + (255 - Color.green(c)) * k).toInt(),
            (Color.blue(c) + (255 - Color.blue(c)) * k).toInt(),
        )
    }
}
