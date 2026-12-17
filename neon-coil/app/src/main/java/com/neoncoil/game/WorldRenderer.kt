package com.neoncoil.game

import android.content.Context
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import com.neoncoil.core.Skins
import com.neoncoil.core.Snake
import com.neoncoil.core.Tuning
import com.neoncoil.core.World
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/** Maps world units to screen pixels; [x],[y] is the world point at the centre of the screen. */
class Camera {
    var x = 0f
    var y = 0f
    var zoom = 1f
    var width = 1
    var height = 1

    fun sx(wx: Float) = (wx - x) * zoom + width * 0.5f
    fun sy(wy: Float) = (wy - y) * zoom + height * 0.5f
}

/** Little glowing sparks for deaths and kills. */
class Particles(private val cap: Int = 500) {
    private val x = FloatArray(cap)
    private val y = FloatArray(cap)
    private val vx = FloatArray(cap)
    private val vy = FloatArray(cap)
    private val life = FloatArray(cap)
    private val max = FloatArray(cap)
    private val size = FloatArray(cap)
    private val color = IntArray(cap)
    private var n = 0

    fun burst(px: Float, py: Float, colors: IntArray, count: Int, speed: Float, sz: Float, rnd: kotlin.random.Random) {
        repeat(count) {
            if (n >= cap) return
            val a = rnd.nextFloat() * 6.2832f
            val v = speed * (0.3f + rnd.nextFloat() * 0.7f)
            x[n] = px
            y[n] = py
            vx[n] = cos(a) * v
            vy[n] = sin(a) * v
            max[n] = 0.5f + rnd.nextFloat() * 0.6f
            life[n] = max[n]
            size[n] = sz * (0.6f + rnd.nextFloat() * 0.8f)
            color[n] = colors[rnd.nextInt(colors.size)]
            n++
        }
    }

    fun update(dt: Float) {
        var i = 0
        val damp = max(0f, 1f - dt * 3f)
        while (i < n) {
            life[i] -= dt
            if (life[i] <= 0f) {
                n--
                x[i] = x[n]; y[i] = y[n]; vx[i] = vx[n]; vy[i] = vy[n]
                life[i] = life[n]; max[i] = max[n]; size[i] = size[n]; color[i] = color[n]
                continue
            }
            x[i] += vx[i] * dt
            y[i] += vy[i] * dt
            vx[i] *= damp
            vy[i] *= damp
            i++
        }
    }

    fun draw(c: Canvas, cam: Camera, sprites: Sprites, paint: Paint, dst: RectF) {
        for (i in 0 until n) {
            val f = life[i] / max[i]
            val half = size[i] * cam.zoom * (0.5f + f * 0.5f)
            val sx = cam.sx(x[i])
            val sy = cam.sy(y[i])
            if (sx < -half || sy < -half || sx > cam.width + half || sy > cam.height + half) continue
            paint.alpha = (255 * f).toInt()
            dst.set(sx - half, sy - half, sx + half, sy + half)
            c.drawBitmap(sprites.glow(color[i]), null, dst, paint)
        }
        paint.alpha = 255
    }

    fun clear() {
        n = 0
    }
}

/** Draws the arena: floor, wall, food, snakes, sparks and name tags. */
class WorldRenderer(context: Context) {
    val sprites = Sprites()
    private val density = context.resources.displayMetrics.density

    private val floor = Paint(Paint.FILTER_BITMAP_FLAG).apply {
        shader = BitmapShader(Sprites.makeHexTile(), Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
    }
    private val floorMatrix = Matrix()
    private val outside = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = 0xE0120309.toInt()
    }
    private val wallGlow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = 0x40FF2D55
    }
    private val wallLine = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = 0xFFFF3D63.toInt()
    }
    private val bmp = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val eyeWhite = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt() }
    private val pupil = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF10131F.toInt() }
    private val names = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = 0xD9FFFFFF.toInt()
        textAlign = Paint.Align.CENTER
        textSize = 12f * density
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        setShadowLayer(3f * density, 0f, 1f * density, 0xCC000000.toInt())
    }
    private val vignette = Paint()
    private var vignetteW = 0
    private var vignetteH = 0

    private val dst = RectF()
    private val tmp = FloatArray(2)

    // Visible world rectangle for culling.
    private var vl = 0f
    private var vt = 0f
    private var vr = 0f
    private var vb = 0f

    fun draw(c: Canvas, w: World, cam: Camera, t: Float, front: Snake?, fx: Particles, showNames: Boolean) {
        val halfW = cam.width * 0.5f / cam.zoom
        val halfH = cam.height * 0.5f / cam.zoom
        vl = cam.x - halfW
        vr = cam.x + halfW
        vt = cam.y - halfH
        vb = cam.y + halfH

        drawFloor(c, w, cam)
        drawFood(c, w, cam, t)
        for (s in w.snakes) if (s !== front) drawSnake(c, s, cam, t)
        if (front != null && front.alive) drawSnake(c, front, cam, t)
        fx.draw(c, cam, sprites, bmp, dst)
        if (showNames) for (s in w.snakes) drawName(c, s, cam)
        drawVignette(c, cam)
    }

    private fun drawFloor(c: Canvas, w: World, cam: Camera) {
        floorMatrix.setScale(cam.zoom / Sprites.TILE_SCALE, cam.zoom / Sprites.TILE_SCALE)
        floorMatrix.postTranslate(cam.sx(0f), cam.sy(0f))
        floor.shader.setLocalMatrix(floorMatrix)
        c.drawRect(0f, 0f, cam.width.toFloat(), cam.height.toFloat(), floor)

        val cx = cam.sx(0f)
        val cy = cam.sy(0f)
        val r = w.arenaRadius * cam.zoom
        // Only bother with the wall when it is near the screen.
        val distToCenter = hypot(cam.x, cam.y)
        if (distToCenter + halfDiag(cam) < w.arenaRadius - 40f) return
        val diag = hypot(cam.width.toFloat(), cam.height.toFloat())
        outside.strokeWidth = diag * 2f
        c.drawCircle(cx, cy, r + diag, outside)
        wallGlow.strokeWidth = 34f * cam.zoom
        c.drawCircle(cx, cy, r, wallGlow)
        wallLine.strokeWidth = max(2f, 7f * cam.zoom)
        c.drawCircle(cx, cy, r, wallLine)
    }

    private fun halfDiag(cam: Camera) = hypot(cam.width.toFloat(), cam.height.toFloat()) * 0.5f / cam.zoom

    private fun drawFood(c: Canvas, w: World, cam: Camera, t: Float) {
        val f = w.food
        val margin = 30f
        for (i in 0 until f.count) {
            val x = f.x[i]
            val y = f.y[i]
            if (x < vl - margin || x > vr + margin || y < vt - margin || y > vb + margin) continue
            val grow = min(1f, f.age[i] / 0.35f)
            val pulse = 1f + 0.14f * sin(t * 3.4f + f.phase[i])
            val half = f.radiusOf(i) * 2.5f * grow * pulse * cam.zoom
            var alpha = 0.78f + 0.22f * sin(t * 2.1f + f.phase[i] * 1.7f)
            if (f.life[i] > 0f) alpha *= min(1f, (f.life[i] - f.age[i]) / 3f).coerceAtLeast(0f)
            bmp.alpha = (alpha * 255).toInt()
            val sx = cam.sx(x)
            val sy = cam.sy(y)
            dst.set(sx - half, sy - half, sx + half, sy + half)
            c.drawBitmap(sprites.glow(f.color[i]), null, dst, bmp)
        }
        bmp.alpha = 255
    }

    fun drawSnake(c: Canvas, s: Snake, cam: Camera, t: Float) {
        val len = s.bodyLength()
        // Whole snake off screen? (head further from the view than the body is long)
        val margin = s.radius * 2f
        if (s.x < vl - len - margin || s.x > vr + len + margin || s.y < vt - len - margin || s.y > vb + len + margin) return

        val skin = Skins.get(s.skin)
        val spacing = Tuning.segmentSpacing(s.radius)
        val n = (len / spacing).toInt()
        val baseAlpha = if (s.shield > 0f) (if ((t * 7f).toInt() % 2 == 0) 90 else 170) else 255

        if (s.boosting) {
            val glowAlpha = (110 + 60 * sin(t * 20f)).toInt()
            var i = n
            while (i >= 0) {
                val d = i * spacing
                s.pointAt(d, tmp)
                val r = s.radiusAt(d, len) * 1.9f
                if (visible(tmp[0], tmp[1], r)) {
                    bmp.alpha = glowAlpha * baseAlpha / 255
                    blit(c, sprites.glow(skin.colorAt(i)), tmp[0], tmp[1], r, cam)
                }
                i -= 2
            }
        }

        bmp.alpha = baseAlpha
        for (i in n downTo 1) {
            val d = i * spacing
            s.pointAt(d, tmp)
            val r = s.radiusAt(d, len)
            if (!visible(tmp[0], tmp[1], r)) continue
            blit(c, sprites.ball(skin.colorAt(i)), tmp[0], tmp[1], r, cam)
        }

        // Head and eyes.
        if (visible(s.x, s.y, s.radius * 1.2f)) {
            blit(c, sprites.ball(skin.colorAt(0)), s.x, s.y, s.radius * 1.06f, cam)
            val hx = cam.sx(s.x)
            val hy = cam.sy(s.y)
            val r = s.radius * cam.zoom
            val ca = cos(s.angle)
            val sa = sin(s.angle)
            val look = s.targetAngle
            val lx = cos(look) * r * 0.13f
            val ly = sin(look) * r * 0.13f
            eyeWhite.alpha = baseAlpha
            pupil.alpha = baseAlpha
            for (side in intArrayOf(-1, 1)) {
                val ex = hx + ca * r * 0.34f - sa * r * 0.44f * side
                val ey = hy + sa * r * 0.34f + ca * r * 0.44f * side
                c.drawCircle(ex, ey, r * 0.34f, eyeWhite)
                c.drawCircle(ex + lx, ey + ly, r * 0.19f, pupil)
            }
        }
        bmp.alpha = 255
    }

    private fun drawName(c: Canvas, s: Snake, cam: Camera) {
        if (!s.alive || !visible(s.x, s.y, s.radius)) return
        c.drawText(s.name, cam.sx(s.x), cam.sy(s.y) - s.radius * cam.zoom - 9f * density, names)
    }

    private fun drawVignette(c: Canvas, cam: Camera) {
        if (vignetteW != cam.width || vignetteH != cam.height) {
            vignetteW = cam.width
            vignetteH = cam.height
            val r = hypot(cam.width.toFloat(), cam.height.toFloat()) * 0.6f
            vignette.shader = RadialGradient(
                cam.width / 2f, cam.height / 2f, r,
                intArrayOf(0x00000000, 0x00000000, 0x8C000000.toInt()), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP,
            )
        }
        c.drawRect(0f, 0f, cam.width.toFloat(), cam.height.toFloat(), vignette)
    }

    private fun visible(x: Float, y: Float, r: Float) = x + r >= vl && x - r <= vr && y + r >= vt && y - r <= vb

    private fun blit(c: Canvas, b: android.graphics.Bitmap, x: Float, y: Float, r: Float, cam: Camera) {
        val sx = cam.sx(x)
        val sy = cam.sy(y)
        val rs = r * cam.zoom
        dst.set(sx - rs, sy - rs, sx + rs, sy + rs)
        c.drawBitmap(b, null, dst, bmp)
    }
}
