package com.neoncoil.core

import kotlin.random.Random

object BotNames {
    val all = listOf(
        "Noodle", "Zigzag", "Wiggles", "Mamba", "Pixel", "Nova", "Rocket", "Bean", "Mango", "Taco",
        "Kiwi", "Blaze", "Comet", "Biscuit", "Pickle", "Ziggy", "Echo", "Turbo", "Viper", "Sprout",
        "Lemon", "Basil", "Pepper", "Ginger", "Nugget", "Pretzel", "Waffle", "Muffin", "Rascal", "Bandit",
        "Shadow", "Ghost", "Storm", "Thunder", "Spark", "Frosty", "Pebble", "Rusty", "Copper", "Indigo",
        "Jade", "Onyx", "Ruby", "Saffron", "Dumpling", "Ramen", "Tofu", "Mocha", "Peanut", "Chili",
        "Wasabi", "Fizz", "Bubbles", "Doodle", "Squiggle", "Twister", "Cyclone", "Meteor", "Orbit", "Quasar",
        "Nebula", "Rover", "Scout", "Drifter", "Glider", "Dash", "Zippy", "Captain Coil", "Lord Wiggle",
        "Mr. Slither", "Lady Fang", "Big Mike", "Rahim", "Karim", "Nadia", "Arif", "Tania", "Sabbir", "Mitu",
        "Raju", "Lima", "Shuvo", "Ritu", "Sumon", "Rafi", "slitherz", "coil_king", "wiggle99", "hissy_fit",
        "longboi", "snek", "danger_noodle", "nope_rope", "zoomer", "lil_coil", "the_hungry", "sir_loops",
    )
}

/** Hands out names that are not in use right now. */
class NamePool(private val rng: Random) {
    private val inUse = HashSet<String>()

    fun take(): String {
        val free = BotNames.all.filter { it !in inUse }
        val name = if (free.isEmpty()) BotNames.all.random(rng) + rng.nextInt(10, 99) else free.random(rng)
        inUse += name
        return name
    }

    fun release(name: String) {
        inUse -= name
    }
}
