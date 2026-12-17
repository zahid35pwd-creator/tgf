// Standalone build for the game rules so they can be tested on any JVM without the Android SDK.
// The Android app compiles these same sources directly (see app/build.gradle.kts).
pluginManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
}

dependencyResolutionManagement {
    repositories {
        mavenCentral()
    }
}

rootProject.name = "game-core"
