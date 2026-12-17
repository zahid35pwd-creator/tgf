package com.neoncoil.game

import android.app.Activity
import android.content.res.Configuration
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.InputFilter
import android.text.TextWatcher
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ScrollView
import android.widget.TextView
import com.neoncoil.core.Skin
import com.neoncoil.core.Skins
import java.text.NumberFormat

/** Hosts the game view and the screens laid over it: menu, pause and game over. */
class MainActivity : Activity(), GameView.Listener {
    private enum class Screen { MENU, PLAYING, PAUSED, OVER }

    private class Over(val result: RunResult, val newBest: Boolean, val unlocked: List<Skin>)

    private lateinit var prefs: Prefs
    private lateinit var sfx: Sfx
    private lateinit var game: GameView
    private lateinit var overlay: FrameLayout
    private var screen = Screen.MENU
    private var shownSkin = 0
    private var over: Over? = null
    private val numbers = NumberFormat.getIntegerInstance()

    /** For the screenshot test. */
    internal val gameView: GameView get() = game

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        sfx = Sfx(this).apply { enabled = prefs.sound }
        game = GameView(this).apply {
            listener = this@MainActivity
            sfx = this@MainActivity.sfx
            controls = prefs.controls
        }
        overlay = FrameLayout(this)
        val root = FrameLayout(this)
        root.addView(game, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        root.addView(overlay, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        setContentView(root)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        immersive()
        shownSkin = prefs.skin
        showMenu()
    }

    override fun onResume() {
        super.onResume()
        immersive()
        game.setActive(true)
    }

    override fun onPause() {
        if (screen == Screen.PLAYING) pauseGame()
        game.setActive(false)
        super.onPause()
    }

    override fun onDestroy() {
        sfx.release()
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) immersive()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Screens are laid out differently in portrait and landscape.
        when (screen) {
            Screen.MENU -> showMenu()
            Screen.PAUSED -> showPause()
            Screen.OVER -> showOver()
            Screen.PLAYING -> Unit
        }
    }

    @Deprecated("Still the simplest back handling for a single-activity game.")
    override fun onBackPressed() {
        when (screen) {
            Screen.PLAYING -> pauseGame()
            Screen.PAUSED -> resumeGame()
            Screen.OVER -> backToMenu()
            Screen.MENU -> {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
        }
    }

    private fun immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN or
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                    View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                )
        }
    }

    // ------------------------------------------------------------- flow

    private fun startRun() {
        hideKeyboard()
        if (!Skins.unlocked(prefs.skin, prefs.progress)) prefs.skin = 0
        shownSkin = prefs.skin
        sfx.play(Sfx.Sound.CLICK)
        screen = Screen.PLAYING
        overlay.removeAllViews()
        game.startRun(prefs.name.trim().ifEmpty { "You" }, prefs.skin)
    }

    private fun pauseGame() {
        if (screen != Screen.PLAYING) return
        game.pause()
        showPause()
    }

    private fun resumeGame() {
        sfx.play(Sfx.Sound.CLICK)
        screen = Screen.PLAYING
        overlay.removeAllViews()
        game.resume()
    }

    private fun quitRun() {
        // An abandoned run still counts toward records and unlocks.
        game.currentResult()?.let { prefs.record(it) }
        backToMenu()
    }

    private fun backToMenu() {
        sfx.play(Sfx.Sound.CLICK)
        game.toMenu()
        showMenu()
    }

    override fun onPauseRequested() = pauseGame()

    override fun onRunOver(result: RunResult) {
        val before = prefs.record(result)
        val unlocked = Skins.newlyUnlocked(before, prefs.progress)
        if (unlocked.isNotEmpty()) sfx.play(Sfx.Sound.UNLOCK)
        over = Over(result, result.peak > before.best, unlocked)
        showOver()
    }

    // ------------------------------------------------------------- screens

    private fun show(s: Screen, content: View, scrim: Int) {
        screen = s
        overlay.removeAllViews()
        val holder = FrameLayout(this)
        holder.addView(content, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
        val scroll = ScrollView(this).apply {
            isFillViewport = true
            isVerticalScrollBarEnabled = false
            addView(holder, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        }
        val frame = FrameLayout(this).apply {
            background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(scrim and 0x00FFFFFF or 0x8C000000.toInt(), scrim))
            isClickable = true // keep touches away from the game underneath
            val pad = dp(16f)
            setPadding(pad, pad, pad, pad)
            addView(scroll, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        }
        overlay.addView(frame, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    private fun showMenu() {
        val landscape = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        val p = prefs.progress

        val title = TitleView(this, "NEON COIL", if (landscape) 44f else 50f)
        title.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED)
        title.size(title.measuredWidth, title.measuredHeight)
        val tagline = label("Eat the glow. Grow long. Make them crash.", 14f, Palette.DIM)
        val stats = label(
            "Best ${numbers.format(p.best)}   ·   Kills ${numbers.format(p.totalKills)}   ·   Games ${numbers.format(p.games)}",
            13f, Palette.DIM,
        )

        val name = EditText(this).apply {
            setText(prefs.name)
            hint = "Your nickname"
            setHintTextColor(0x80FFFFFF.toInt())
            setTextColor(Palette.TEXT)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
            gravity = Gravity.CENTER
            isSingleLine = true
            filters = arrayOf(InputFilter.LengthFilter(16))
            imeOptions = EditorInfo.IME_ACTION_DONE or EditorInfo.IME_FLAG_NO_EXTRACT_UI or EditorInfo.IME_FLAG_NO_FULLSCREEN
            background = rounded(0xCC101833.toInt(), dp(26f).toFloat(), dp(1f), 0x55FFFFFF)
            setPadding(dp(16f), dp(10f), dp(16f), dp(10f))
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
                override fun afterTextChanged(s: Editable?) {
                    prefs.name = s?.toString().orEmpty()
                }
            })
            setOnEditorActionListener { v, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_DONE) {
                    hideKeyboard()
                    v.clearFocus()
                    true
                } else {
                    false
                }
            }
        }

        val preview = SkinPreviewView(this)
        val skinName = label("", 14f)
        fun refreshSkin() {
            val sk = Skins.get(shownSkin)
            val open = Skins.unlocked(shownSkin, prefs.progress)
            preview.skin = shownSkin
            preview.locked = !open
            skinName.text = if (open) sk.name else "${sk.name}  ·  ${sk.unlock.text}"
            skinName.setTextColor(if (open) Palette.TEXT else Palette.DIM)
            if (open) prefs.skin = shownSkin
        }
        val prev = arrow("‹") {
            shownSkin = (shownSkin - 1).mod(Skins.all.size)
            refreshSkin()
        }
        val next = arrow("›") {
            shownSkin = (shownSkin + 1).mod(Skins.all.size)
            refreshSkin()
        }
        val picker = row(prev, preview.size(dp(196f), dp(72f)), next)
        refreshSkin()

        val play = pill("PLAY", Palette.LIME, Palette.CYAN, 0xFF06200C.toInt(), 22f) { startRun() }
        val controls = chip(controlsText()) {
            prefs.controls = if (prefs.controls == Controls.JOYSTICK) Controls.POINTER else Controls.JOYSTICK
            game.controls = prefs.controls
            it.text = controlsText()
            sfx.play(Sfx.Sound.CLICK)
        }
        val sound = chip(soundText()) {
            prefs.sound = !prefs.sound
            sfx.enabled = prefs.sound
            it.text = soundText()
            sfx.play(Sfx.Sound.CLICK)
        }
        val toggles = row(controls, sound.margins(l = dp(10f)))

        val nameW = dp(260f)
        val content = if (landscape) {
            row(
                column(title, tagline, stats.margins(t = dp(14f))).margins(r = dp(36f)),
                column(
                    name.size(nameW, WRAP_CONTENT),
                    picker.margins(t = dp(8f)),
                    skinName,
                    play.size(dp(220f), WRAP_CONTENT).margins(t = dp(10f)),
                    toggles.margins(t = dp(12f)),
                ),
            )
        } else {
            column(
                title,
                tagline,
                name.size(nameW, WRAP_CONTENT).margins(t = dp(28f)),
                picker.margins(t = dp(14f)),
                skinName,
                play.size(dp(230f), WRAP_CONTENT).margins(t = dp(22f)),
                stats.margins(t = dp(18f)),
                toggles.margins(t = dp(14f)),
            )
        }
        show(Screen.MENU, content, 0xD9050812.toInt())
    }

    private fun showPause() {
        val content = column(
            label("PAUSED", 30f, Palette.TEXT, bold = true),
            label("Tip: cut across a snake's path and let it run into you.", 14f, Palette.DIM).margins(t = dp(8f)),
            pill("RESUME", Palette.LIME, Palette.CYAN, 0xFF06200C.toInt(), 20f) { resumeGame() }
                .size(dp(220f), WRAP_CONTENT).margins(t = dp(26f)),
            chip("Quit to menu") { quitRun() }.margins(t = dp(16f)),
        )
        show(Screen.PAUSED, content, Palette.SCRIM)
    }

    private fun showOver() {
        val o = over ?: return backToMenu()
        val r = o.result
        val headline = when {
            r.hitWall -> "You hit the wall"
            r.killer != null -> "Eaten by ${r.killer}"
            else -> "Run over"
        }
        val time = "%d:%02d".format(r.seconds / 60, r.seconds % 60)
        val card = column(
            label("GAME OVER", 12f, Palette.RED, bold = true).apply { letterSpacing = 0.25f },
            label(headline, 24f, Palette.TEXT, bold = true).margins(t = dp(4f)),
            label(numbers.format(r.peak), 56f, Palette.YELLOW, bold = true).margins(t = dp(10f)),
            label(if (o.newBest) "NEW BEST LENGTH!" else "LONGEST LENGTH", 12f, if (o.newBest) Palette.LIME else Palette.DIM, bold = true)
                .apply { letterSpacing = 0.15f },
            row(stat("Kills", r.kills.toString()), stat("Time", time), stat("Top rank", "#${r.bestRank}")).margins(t = dp(16f)),
        ).apply {
            background = rounded(Palette.PANEL, dp(24f).toFloat(), dp(1f), 0x33FFFFFF)
            setPadding(dp(28f), dp(20f), dp(28f), dp(22f))
        }
        val parts = mutableListOf<View>(card)
        if (o.unlocked.isNotEmpty()) {
            val names = o.unlocked.joinToString(", ") { it.name }
            parts += label("New skin unlocked: $names", 15f, Palette.LIME, bold = true).apply {
                background = rounded(0x338CF23C, dp(18f).toFloat())
                setPadding(dp(16f), dp(8f), dp(16f), dp(8f))
            }.margins(t = dp(14f))
        }
        parts += pill("PLAY AGAIN", Palette.LIME, Palette.CYAN, 0xFF06200C.toInt(), 20f) { startRun() }
            .size(dp(230f), WRAP_CONTENT).margins(t = dp(20f))
        parts += chip("Menu") { backToMenu() }.margins(t = dp(14f))
        show(Screen.OVER, column(*parts.toTypedArray()), Palette.SCRIM)
    }

    // ------------------------------------------------------------- small pieces

    private fun stat(name: String, value: String): View = column(
        label(value, 20f, Palette.TEXT, bold = true),
        label(name, 12f, Palette.DIM),
    ).apply { setPadding(dp(14f), 0, dp(14f), 0) }

    private fun arrow(text: String, onClick: () -> Unit): TextView = label(text, 38f, Palette.TEXT, bold = true).apply {
        background = rounded(0x22FFFFFF, dp(24f).toFloat())
        setPadding(0, 0, 0, dp(6f))
        isClickable = true
        setOnClickListener {
            sfx.play(Sfx.Sound.CLICK)
            onClick()
        }
        size(dp(48f), dp(48f))
    }

    private fun controlsText() = if (prefs.controls == Controls.JOYSTICK) "Controls: joystick" else "Controls: touch to aim"

    private fun soundText() = if (prefs.sound) "Sound: on" else "Sound: off"

    private fun hideKeyboard() {
        val imm = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
        imm.hideSoftInputFromWindow(window.decorView.windowToken, 0)
    }
}
