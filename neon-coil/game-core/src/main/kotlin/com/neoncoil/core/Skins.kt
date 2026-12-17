package com.neoncoil.core

/** What the player has done so far; skins unlock from it. */
data class Progress(val best: Int = 0, val totalKills: Int = 0, val games: Int = 0)

sealed class Unlock {
    abstract fun isMet(p: Progress): Boolean
    abstract val text: String

    object Free : Unlock() {
        override fun isMet(p: Progress) = true
        override val text = ""
    }

    class Best(val length: Int) : Unlock() {
        override fun isMet(p: Progress) = p.best >= length
        override val text get() = "Reach length $length"
    }

    class Kills(val count: Int) : Unlock() {
        override fun isMet(p: Progress) = p.totalKills >= count
        override val text get() = "Take down $count snakes"
    }

    class Games(val count: Int) : Unlock() {
        override fun isMet(p: Progress) = p.games >= count
        override val text get() = "Play $count games"
    }
}

class Skin(val name: String, val colors: IntArray, val stripe: Int = 3, val unlock: Unlock = Unlock.Free) {
    /** Colour of body circle [segment], counted from the head. */
    fun colorAt(segment: Int): Int = colors[(segment / stripe) % colors.size]
}

private fun rgb(hex: Int): Int = (0xFF000000.toInt()) or hex

object Skins {
    val all: List<Skin> = listOf(
        Skin("Lime", intArrayOf(rgb(0x8CF23C), rgb(0x56C91E))),
        Skin("Ember", intArrayOf(rgb(0xFF8A33), rgb(0xFF4E3A))),
        Skin("Lagoon", intArrayOf(rgb(0x38D9FF), rgb(0x2E86F2))),
        Skin("Grape", intArrayOf(rgb(0xBC6BFF), rgb(0x8640F0))),
        Skin("Bubblegum", intArrayOf(rgb(0xFF70B8), rgb(0xFFC2E0))),
        Skin("Sunny", intArrayOf(rgb(0xFFE24D), rgb(0xFFAE27))),
        Skin("Mint", intArrayOf(rgb(0x7DFFCB), rgb(0x7DFFCB), rgb(0x6B4A36)), stripe = 2, unlock = Unlock.Games(3)),
        Skin("Candy", intArrayOf(rgb(0xFF3B50), rgb(0xFFFFFF)), stripe = 2, unlock = Unlock.Best(300)),
        Skin("Tiger", intArrayOf(rgb(0xFF9B1F), rgb(0xFF9B1F), rgb(0x2A2A2A)), stripe = 2, unlock = Unlock.Kills(10)),
        Skin(
            "Rainbow",
            intArrayOf(rgb(0xFF4D4D), rgb(0xFFA23D), rgb(0xFFF04D), rgb(0x63F25A), rgb(0x3DA9FF), rgb(0xA45CFF)),
            stripe = 2, unlock = Unlock.Best(1000),
        ),
        Skin("Frost", intArrayOf(rgb(0xF2FBFF), rgb(0x94DCFF), rgb(0xC4ECFF)), stripe = 2, unlock = Unlock.Best(2000)),
        Skin("Toxic", intArrayOf(rgb(0xC0FF1A), rgb(0xC0FF1A), rgb(0x1E1E1E)), stripe = 2, unlock = Unlock.Kills(50)),
        Skin(
            "Galaxy",
            intArrayOf(rgb(0x3A1C78), rgb(0x7597DE), rgb(0xD16BA5), rgb(0x3A1C78)),
            stripe = 2, unlock = Unlock.Best(5000),
        ),
        Skin("Gold", intArrayOf(rgb(0xFFD84D), rgb(0xE6A526), rgb(0xFFF1A8)), stripe = 2, unlock = Unlock.Kills(150)),
    )

    fun get(index: Int): Skin = all[index.mod(all.size)]

    fun unlocked(index: Int, p: Progress): Boolean = get(index).unlock.isMet(p)

    /** Skins that [before] did not open but [after] does. */
    fun newlyUnlocked(before: Progress, after: Progress): List<Skin> =
        all.filter { !it.unlock.isMet(before) && it.unlock.isMet(after) }

    val foodColors: IntArray = intArrayOf(
        rgb(0xFF4D6D), rgb(0xFFB627), rgb(0xFFF35C), rgb(0x7CF03A), rgb(0x33D6FF),
        rgb(0x6C7BFF), rgb(0xB45CFF), rgb(0xFF6FB5), rgb(0x4DFFD2),
    )
}
