package com.neoncoil.game

import android.content.Context
import com.neoncoil.core.Progress

/** Saved settings and records. */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("neon_coil", Context.MODE_PRIVATE)

    var name: String
        get() = sp.getString("name", "") ?: ""
        set(v) = sp.edit().putString("name", v).apply()

    var skin: Int
        get() = sp.getInt("skin", 0)
        set(v) = sp.edit().putInt("skin", v).apply()

    var best: Int
        get() = sp.getInt("best", 0)
        set(v) = sp.edit().putInt("best", v).apply()

    var totalKills: Int
        get() = sp.getInt("kills", 0)
        set(v) = sp.edit().putInt("kills", v).apply()

    var games: Int
        get() = sp.getInt("games", 0)
        set(v) = sp.edit().putInt("games", v).apply()

    var sound: Boolean
        get() = sp.getBoolean("sound", true)
        set(v) = sp.edit().putBoolean("sound", v).apply()

    var controls: Controls
        get() = if (sp.getInt("controls", 0) == 1) Controls.POINTER else Controls.JOYSTICK
        set(v) = sp.edit().putInt("controls", if (v == Controls.POINTER) 1 else 0).apply()

    val progress: Progress get() = Progress(best, totalKills, games)

    /** Adds a finished run to the records; returns the progress from before it. */
    fun record(r: RunResult): Progress {
        val before = progress
        sp.edit()
            .putInt("best", maxOf(before.best, r.peak))
            .putInt("kills", before.totalKills + r.kills)
            .putInt("games", before.games + 1)
            .apply()
        return before
    }
}
