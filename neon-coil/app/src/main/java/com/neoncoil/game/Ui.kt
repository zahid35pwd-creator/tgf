package com.neoncoil.game

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import com.neoncoil.core.Skins
import kotlin.math.cos
import kotlin.math.sin

object Palette {
    const val LIME = 0xFF8CF23C.toInt()
    const val CYAN = 0xFF38D9FF.toInt()
    const val YELLOW = 0xFFFFE24D.toInt()
    const val RED = 0xFFFF3D63.toInt()
    const val TEXT = 0xFFFFFFFF.toInt()
    const val DIM = 0xB3C8D3F5.toInt()
    const val PANEL = 0xF20B1129.toInt()
    const val SCRIM = 0xCC050812.toInt()
}

fun Context.dp(v: Float): Int = (v * resources.displayMetrics.density + 0.5f).toInt()

fun Context.label(text: String, sp: Float, color: Int = Palette.TEXT, bold: Boolean = false): TextView =
    TextView(this).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
        setTextColor(color)
        typeface = if (bold) Typeface.create("sans-serif", Typeface.BOLD) else Typeface.create("sans-serif-medium", Typeface.NORMAL)
        gravity = Gravity.CENTER
    }

fun rounded(color: Int, radius: Float, stroke: Int = 0, strokeColor: Int = 0): GradientDrawable =
    GradientDrawable().apply {
        setColor(color)
        cornerRadius = radius
        if (stroke > 0) setStroke(stroke, strokeColor)
    }

/** A pill-shaped button with a gradient fill and a touch ripple. */
fun Context.pill(text: String, from: Int, to: Int, textColor: Int, sp: Float = 18f, onClick: () -> Unit): TextView =
    label(text, sp, textColor, bold = true).apply {
        letterSpacing = 0.08f
        val shape = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(from, to)).apply {
            cornerRadius = dp(40f).toFloat()
        }
        background = RippleDrawable(ColorStateList.valueOf(0x55FFFFFF), shape, ColorDrawable(0xFFFFFFFF.toInt()))
        setPadding(dp(28f), dp(12f), dp(28f), dp(12f))
        isClickable = true
        isFocusable = true
        setOnClickListener { onClick() }
    }

/** A small outlined chip button. */
fun Context.chip(text: String, onClick: (TextView) -> Unit): TextView =
    label(text, 13f, Palette.TEXT).apply {
        val shape = rounded(0x33101833, dp(20f).toFloat(), dp(1f), 0x55FFFFFF)
        background = RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), shape, ColorDrawable(0xFFFFFFFF.toInt()))
        setPadding(dp(14f), dp(8f), dp(14f), dp(8f))
        isClickable = true
        setOnClickListener { onClick(this) }
    }

fun Context.column(vararg children: View, gravity: Int = Gravity.CENTER_HORIZONTAL): LinearLayout =
    LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        this.gravity = gravity
        children.forEach { addView(it) }
    }

fun Context.row(vararg children: View): LinearLayout = LinearLayout(this).apply {
    orientation = LinearLayout.HORIZONTAL
    gravity = Gravity.CENTER_VERTICAL
    children.forEach { addView(it) }
}

fun View.margins(l: Int = 0, t: Int = 0, r: Int = 0, b: Int = 0): View {
    val lp = (layoutParams as? LinearLayout.LayoutParams)
        ?: LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT)
    lp.setMargins(l, t, r, b)
    layoutParams = lp
    return this
}

fun View.size(w: Int, h: Int): View {
    val lp = (layoutParams as? LinearLayout.LayoutParams) ?: LinearLayout.LayoutParams(w, h)
    lp.width = w
    lp.height = h
    layoutParams = lp
    return this
}

/** The game's name in a glowing lime-to-cyan gradient. */
class TitleView(context: Context, private val text: String, private val sizeSp: Float) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("sans-serif-black", Typeface.BOLD)
        textAlign = Paint.Align.CENTER
        textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, sizeSp, context.resources.displayMetrics)
        letterSpacing = 0.06f
    }
    private val glow = Paint(paint).apply {
        color = 0x998CF23C.toInt()
        setShadowLayer(paint.textSize * 0.35f, 0f, 0f, 0xCC38D9FF.toInt())
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val w = (paint.measureText(text) + paint.textSize).toInt()
        val h = (paint.textSize * 1.45f).toInt()
        setMeasuredDimension(resolveSize(w, widthMeasureSpec), resolveSize(h, heightMeasureSpec))
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val half = paint.measureText(text) / 2
        paint.shader = LinearGradient(w / 2f - half, 0f, w / 2f + half, 0f, Palette.LIME, Palette.CYAN, Shader.TileMode.CLAMP)
    }

    override fun onDraw(canvas: Canvas) {
        val y = height / 2f - (paint.descent() + paint.ascent()) / 2
        canvas.drawText(text, width / 2f, y, glow)
        canvas.drawText(text, width / 2f, y, paint)
    }
}

/** A live, wiggling preview of a skin for the menu's skin picker. */
class SkinPreviewView(context: Context) : View(context) {
    var skin = 0
        set(v) {
            field = v
            invalidate()
        }
    var locked = false
        set(v) {
            field = v
            invalidate()
        }

    private val balls = HashMap<Int, android.graphics.Bitmap>()
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val eye = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt() }
    private val pupil = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF10131F.toInt() }
    private val lockPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = 0xFFFFFFFF.toInt()
        textAlign = Paint.Align.CENTER
        textSize = context.resources.displayMetrics.density * 26f
    }
    private val dst = android.graphics.RectF()
    private var t = 0f
    private var last = 0L

    override fun onDraw(canvas: Canvas) {
        val now = System.nanoTime()
        if (last != 0L) t += ((now - last) / 1e9f).coerceAtMost(0.05f)
        last = now
        val s = Skins.get(skin)
        val r = height * 0.2f
        val n = 22
        val step = (width - r * 4) / n
        paint.alpha = if (locked) 90 else 255
        for (i in n downTo 0) {
            val x = width - r * 2 - i * step
            val y = height / 2f + sin(t * 4f - i * 0.45f) * height * 0.18f
            val b = balls.getOrPut(s.colorAt(i)) { Sprites.makeBall(s.colorAt(i), 64) }
            val rr = if (i > n * 0.75f) r * (1f - (i - n * 0.75f) / (n * 0.25f) * 0.45f) else r
            dst.set(x - rr, y - rr, x + rr, y + rr)
            canvas.drawBitmap(b, null, dst, paint)
            if (i == 0) {
                val dy = cos(t * 4f) * height * 0.18f * 0.45f
                val ang = kotlin.math.atan2(dy, step)
                for (side in intArrayOf(-1, 1)) {
                    val ex = x + cos(ang) * r * 0.34f - sin(ang) * r * 0.44f * side
                    val ey = y + sin(ang) * r * 0.34f + cos(ang) * r * 0.44f * side
                    eye.alpha = paint.alpha
                    pupil.alpha = paint.alpha
                    canvas.drawCircle(ex, ey, r * 0.34f, eye)
                    canvas.drawCircle(ex + r * 0.12f, ey, r * 0.19f, pupil)
                }
            }
        }
        if (locked) canvas.drawText("\uD83D\uDD12", width / 2f, height / 2f + lockPaint.textSize * 0.35f, lockPaint)
        if (isShown) postInvalidateOnAnimation()
    }

    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        last = 0L
    }
}
