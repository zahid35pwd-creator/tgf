package com.neoncoil.game

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import com.neoncoil.core.GameEvent
import com.neoncoil.core.Skins
import com.neoncoil.core.Snake
import com.neoncoil.core.World
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin

/** How a run ended, for the game-over screen and the saved records. */
data class RunResult(
    val score: Int,
    val peak: Int,
    val kills: Int,
    val seconds: Int,
    val bestRank: Int,
    val killer: String?,
    val hitWall: Boolean,
)

enum class Controls { JOYSTICK, POINTER }

/**
 * The game screen: runs the world once per display frame, follows the player with the camera, turns
 * touches into steering and boosting, and draws the arena with the HUD on top.
 */
class GameView(context: Context) : View(context) {
    interface Listener {
        fun onPauseRequested()
        fun onRunOver(result: RunResult)
    }

    enum class Mode { ATTRACT, PLAYING, PAUSED, DEAD }

    var listener: Listener? = null
    var sfx: Sfx? = null
    var controls = Controls.JOYSTICK

    var world = World()
        private set
    var mode = Mode.ATTRACT
        private set

    internal val density = resources.displayMetrics.density
    internal val cam = Camera()
    private val renderer = WorldRenderer(context)
    private val hud = Hud(this)
    private val fx = Particles()
    private val rnd = kotlin.random.Random(System.nanoTime())

    /** Tests switch this off and step the world themselves. */
    var autoLoop = true
    private var active = false
    private var lastNanos = 0L
    private var clock = 0f

    // Touch state, in screen pixels.
    internal var joyId = -1
        private set
    internal var joyBaseX = 0f
        private set
    internal var joyBaseY = 0f
        private set
    internal var joyX = 0f
        private set
    internal var joyY = 0f
        private set
    private var aimId = -1
    private var aimX = 0f
    private var aimY = 0f
    private var boostId = -1
    private var steer = 0f

    // Display cutout / system bar insets, in pixels.
    internal var safeL = 0
        private set
    internal var safeT = 0
        private set
    internal var safeR = 0
        private set
    internal var safeB = 0
        private set

    // This run.
    private var bestRank = 0
    private var deadFor = 0f
    private var result: RunResult? = null
    private var lastBites = 0
    private var biteCooldown = 0f
    private var wasBoosting = false
    private var watched: Snake? = null
    private var watchFor = 0f

    init {
        isFocusable = true
        isHapticFeedbackEnabled = true
    }

    // ------------------------------------------------------------- control from the activity

    fun startRun(name: String, skin: Int) {
        val p = world.spawnPlayer(name, skin)
        mode = Mode.PLAYING
        bestRank = world.rankOf(p)
        lastBites = 0
        wasBoosting = false
        result = null
        steer = p.angle
        resetInput()
        fx.clear()
        hud.clear()
        hud.hint = 6f
        cam.x = p.x
        cam.y = p.y
        kick()
    }

    /** Back to the menu: the player leaves the arena and the camera tours the bots again. */
    fun toMenu() {
        world.removePlayer()
        mode = Mode.ATTRACT
        resetInput()
        hud.clear()
        kick()
    }

    fun pause() {
        if (mode != Mode.PLAYING) return
        mode = Mode.PAUSED
        resetInput()
        invalidate()
    }

    fun resume() {
        if (mode != Mode.PAUSED) return
        mode = Mode.PLAYING
        kick()
    }

    /** Called from the activity's onResume / onPause. */
    fun setActive(on: Boolean) {
        active = on
        if (on) kick()
    }

    /** Stats of the run in progress (for quitting from the pause screen). */
    fun currentResult(): RunResult? {
        val p = world.player ?: return null
        return RunResult(p.score, p.peakMass.toInt(), p.kills, p.age.toInt(), bestRank, null, false)
    }

    private fun kick() {
        lastNanos = 0L
        postInvalidateOnAnimation()
    }

    // ------------------------------------------------------------- frame loop

    override fun onDraw(canvas: Canvas) {
        if (autoLoop && active) {
            val now = System.nanoTime()
            val dt = if (lastNanos == 0L) 1f / 60f else ((now - lastNanos) / 1e9f).coerceIn(0f, 0.05f)
            lastNanos = now
            tick(dt)
        }
        render(canvas)
        if (autoLoop && active && mode != Mode.PAUSED) postInvalidateOnAnimation()
    }

    /** Advances everything by [dt] seconds. */
    fun tick(dt: Float) {
        if (mode == Mode.PAUSED) return
        clock += dt
        applyInput()
        val steps = ceil(dt / (1f / 60f)).toInt().coerceIn(1, 4)
        repeat(steps) { world.update(dt / steps) }
        handleEvents()
        sounds(dt)
        fx.update(dt)
        hud.update(dt)
        updateCamera(dt)

        val p = world.player
        if (mode == Mode.PLAYING && p != null && p.alive) bestRank = min(bestRank, world.rankOf(p))
        if (mode == Mode.DEAD) {
            deadFor += dt
            val r = result
            if (deadFor > 1.4f && r != null) {
                result = null
                listener?.onRunOver(r)
            }
        }
    }

    private fun applyInput() {
        val p = world.player ?: return
        if (mode != Mode.PLAYING || !p.alive) return
        if (aimId != -1) {
            val dx = aimX - cam.sx(p.x)
            val dy = aimY - cam.sy(p.y)
            if (hypot(dx, dy) > 12f * density) steer = atan2(dy, dx)
        }
        if (joyId != -1 || aimId != -1) p.targetAngle = steer
        p.wantBoost = boostId != -1
    }

    private fun handleEvents() {
        val p = world.player
        for (e in world.events) {
            if (e !is GameEvent.Death) continue
            val v = e.victim
            val near = onScreen(v.x, v.y, v.radius * 4f)
            if (near) fx.burst(v.x, v.y, Skins.get(v.skin).colors, (14 + v.radius).toInt(), 140f + v.radius * 4f, v.radius * 1.6f, rnd)
            when {
                v === p -> playerDied(v, e.killer)
                p != null && e.killer === p -> {
                    hud.toast("You took down ${v.name}!", 0xFF8CF23C.toInt())
                    sfx?.play(Sfx.Sound.KILL)
                    performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                }
                near -> sfx?.play(Sfx.Sound.POP, 0.45f)
            }
        }
        world.events.clear()
    }

    private fun playerDied(p: Snake, killer: Snake?) {
        mode = Mode.DEAD
        deadFor = 0f
        resetInput()
        sfx?.play(Sfx.Sound.DIE)
        performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        result = RunResult(p.score, p.peakMass.toInt(), p.kills, p.age.toInt(), bestRank, killer?.name, p.hitWall)
    }

    private fun sounds(dt: Float) {
        val p = world.player ?: return
        biteCooldown -= dt
        val bites = world.playerBites
        if (bites > lastBites && biteCooldown <= 0f) {
            sfx?.play(Sfx.Sound.EAT, 0.3f, 0.9f + rnd.nextFloat() * 0.35f)
            biteCooldown = 0.07f
        }
        lastBites = bites
        if (p.boosting && !wasBoosting) sfx?.play(Sfx.Sound.BOOST, 0.5f)
        wasBoosting = p.boosting
    }

    private fun updateCamera(dt: Float) {
        if (width == 0 || height == 0) return
        var tx = cam.x
        var ty = cam.y
        val span: Float
        val follow: Float
        val p = world.player
        if (mode == Mode.ATTRACT || p == null) {
            watchFor -= dt
            val w = watched
            if (w == null || !w.alive || watchFor <= 0f) {
                watched = world.leaderboard.filter { !it.isPlayer }.take(8).randomOrNull(rnd)
                watchFor = 25f
            }
            watched?.let {
                tx = it.x
                ty = it.y
            }
            span = 1050f
            follow = 1.2f
        } else {
            if (p.alive) {
                // Look a little ahead of the head.
                tx = p.x + cos(p.angle) * 40f
                ty = p.y + sin(p.angle) * 40f
            }
            span = 560f + (p.radius - 12f) * 24f
            follow = 7f
        }
        val k = min(1f, dt * follow)
        cam.x += (tx - cam.x) * k
        cam.y += (ty - cam.y) * k
        val minDim = min(width, height).toFloat()
        val screenScale = (minDim / density / 400f).coerceIn(1f, 1.7f)
        val target = minDim / (span * screenScale)
        cam.zoom += (target - cam.zoom) * min(1f, dt * 2.5f)
    }

    private fun onScreen(x: Float, y: Float, margin: Float): Boolean {
        val hw = width * 0.5f / cam.zoom + margin
        val hh = height * 0.5f / cam.zoom + margin
        return x > cam.x - hw && x < cam.x + hw && y > cam.y - hh && y < cam.y + hh
    }

    // ------------------------------------------------------------- drawing

    fun render(c: Canvas) {
        if (width == 0 || height == 0) return
        cam.width = width
        cam.height = height
        val p = world.player
        renderer.draw(c, world, cam, clock, p, fx, showNames = true)
        when (mode) {
            Mode.PLAYING, Mode.PAUSED -> if (p != null && p.alive) hud.draw(c, world, p)
            Mode.DEAD -> hud.drawToastsOnly(c)
            Mode.ATTRACT -> Unit
        }
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        cam.width = w
        cam.height = h
        if (oldw == 0) {
            val minDim = min(w, h).toFloat()
            cam.zoom = minDim / (1050f * (minDim / density / 400f).coerceIn(1f, 1.7f))
        }
    }

    override fun onApplyWindowInsets(insets: WindowInsets): WindowInsets {
        if (Build.VERSION.SDK_INT >= 30) {
            val i = insets.getInsets(WindowInsets.Type.displayCutout() or WindowInsets.Type.systemBars())
            setSafe(i.left, i.top, i.right, i.bottom)
        } else if (Build.VERSION.SDK_INT >= 28) {
            val cut = insets.displayCutout
            @Suppress("DEPRECATION")
            setSafe(
                maxOf(cut?.safeInsetLeft ?: 0, insets.systemWindowInsetLeft),
                maxOf(cut?.safeInsetTop ?: 0, insets.systemWindowInsetTop),
                maxOf(cut?.safeInsetRight ?: 0, insets.systemWindowInsetRight),
                maxOf(cut?.safeInsetBottom ?: 0, insets.systemWindowInsetBottom),
            )
        }
        return insets
    }

    private fun setSafe(l: Int, t: Int, r: Int, b: Int) {
        safeL = l
        safeT = t
        safeR = r
        safeB = b
    }

    // ------------------------------------------------------------- touch

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (mode != Mode.PLAYING) return false
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val i = e.actionIndex
                down(e.getPointerId(i), e.getX(i), e.getY(i))
            }
            MotionEvent.ACTION_MOVE -> for (i in 0 until e.pointerCount) move(e.getPointerId(i), e.getX(i), e.getY(i))
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> up(e.getPointerId(e.actionIndex))
            MotionEvent.ACTION_CANCEL -> resetInput()
        }
        return true
    }

    private fun down(id: Int, x: Float, y: Float) {
        if (hud.hitPause(x, y)) {
            listener?.onPauseRequested()
            return
        }
        if (hud.hitBoost(x, y)) {
            boostId = id
            return
        }
        hud.hint = min(hud.hint, 1f)
        when (controls) {
            Controls.JOYSTICK -> if (joyId == -1) {
                joyId = id
                joyBaseX = x
                joyBaseY = y
                joyX = x
                joyY = y
            } else {
                boostId = id
            }
            Controls.POINTER -> if (aimId == -1) {
                aimId = id
                aimX = x
                aimY = y
            } else {
                boostId = id
            }
        }
    }

    private fun move(id: Int, x: Float, y: Float) {
        if (id == joyId) {
            joyX = x
            joyY = y
            val dx = x - joyBaseX
            val dy = y - joyBaseY
            val dist = hypot(dx, dy)
            val maxR = JOY_RADIUS * density
            if (dist > maxR) {
                // The base trails the finger so steering never runs out of room.
                joyBaseX = x - dx / dist * maxR
                joyBaseY = y - dy / dist * maxR
            }
            if (dist > 6f * density) steer = atan2(dy, dx)
        } else if (id == aimId) {
            aimX = x
            aimY = y
        }
    }

    private fun up(id: Int) {
        if (id == joyId) joyId = -1
        if (id == aimId) aimId = -1
        if (id == boostId) boostId = -1
    }

    private fun resetInput() {
        joyId = -1
        aimId = -1
        boostId = -1
        world.player?.wantBoost = false
    }

    companion object {
        const val JOY_RADIUS = 56f
    }
}
