package com.neoncoil.game

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin
import kotlin.random.Random

/** Sound effects, synthesised on first launch into small WAV files (no audio assets to ship). */
class Sfx(context: Context) {
    enum class Sound { EAT, POP, KILL, DIE, BOOST, CLICK, UNLOCK }

    var enabled = true

    private val pool: SoundPool = SoundPool.Builder()
        .setMaxStreams(6)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build(),
        )
        .build()
    private val ids = IntArray(Sound.entries.size)

    init {
        val dir = File(context.cacheDir, "sfx").apply { mkdirs() }
        for (s in Sound.entries) {
            val f = File(dir, "${s.name.lowercase()}_v1.wav")
            if (!f.exists()) runCatching { f.writeBytes(wav(synth(s))) }
            ids[s.ordinal] = pool.load(f.path, 1)
        }
    }

    fun play(s: Sound, volume: Float = 1f, rate: Float = 1f) {
        if (!enabled) return
        pool.play(ids[s.ordinal], volume, volume, 1, 0, rate.coerceIn(0.5f, 2f))
    }

    fun release() = pool.release()

    private companion object {
        const val RATE = 22050

        fun synth(s: Sound): ShortArray = when (s) {
            Sound.EAT -> sweep(0.07f, 620f, 1150f, 0.55f, decay = 9f)
            Sound.POP -> noiseBurst(0.12f, 0.5f, 900f)
            Sound.KILL -> notes(floatArrayOf(660f, 880f, 1320f), 0.075f, 0.6f)
            Sound.DIE -> fall(0.75f)
            Sound.BOOST -> whoosh(0.28f)
            Sound.CLICK -> sweep(0.03f, 1800f, 1600f, 0.4f, decay = 14f)
            Sound.UNLOCK -> notes(floatArrayOf(1047f, 1319f, 1568f, 2093f), 0.09f, 0.55f)
        }

        fun samples(sec: Float) = ShortArray((sec * RATE).toInt())

        fun clip(v: Float): Short = (v.coerceIn(-1f, 1f) * 32767).toInt().toShort()

        /** A pitch glide with a fast attack and exponential fade. */
        fun sweep(sec: Float, f0: Float, f1: Float, vol: Float, decay: Float): ShortArray {
            val out = samples(sec)
            var phase = 0.0
            for (i in out.indices) {
                val p = i / out.size.toFloat()
                val f = f0 + (f1 - f0) * p
                phase += 2 * PI * f / RATE
                val env = minOf(1f, p * 25f) * exp(-decay * p * sec * 10f / 1f).toFloat()
                out[i] = clip((sin(phase) + 0.25 * sin(2 * phase)).toFloat() * env * vol)
            }
            return out
        }

        fun notes(freqs: FloatArray, each: Float, vol: Float): ShortArray {
            val per = (each * RATE).toInt()
            val out = ShortArray(per * freqs.size + RATE / 10)
            for ((n, f) in freqs.withIndex()) {
                var phase = 0.0
                val len = per + RATE / 10
                for (i in 0 until len) {
                    val k = n * per + i
                    if (k >= out.size) break
                    phase += 2 * PI * f / RATE
                    val t = i / RATE.toFloat()
                    val env = minOf(1f, t * 400f) * exp(-t * 14f)
                    // Triangle-ish: sine plus a little third harmonic.
                    val v = (sin(phase) - 0.11 * sin(3 * phase)).toFloat() * env * vol * 0.8f
                    out[k] = clip(out[k] / 32767f + v)
                }
            }
            return out
        }

        fun fall(sec: Float): ShortArray {
            val out = samples(sec)
            val rnd = Random(3)
            var phase = 0.0
            var lp = 0f
            for (i in out.indices) {
                val p = i / out.size.toFloat()
                val f = 420f * (1f - p) + 60f * p
                phase += 2 * PI * f / RATE
                val square = if (sin(phase) > 0) 0.35f else -0.35f
                lp += (rnd.nextFloat() * 2f - 1f - lp) * 0.08f
                val env = minOf(1f, p * 60f) * (1f - p) * (1f - p)
                out[i] = clip((square + sin(phase).toFloat() * 0.4f + lp * 0.6f) * env * 0.55f)
            }
            return out
        }

        fun noiseBurst(sec: Float, vol: Float, low: Float): ShortArray {
            val out = samples(sec)
            val rnd = Random(5)
            var lp = 0f
            var phase = 0.0
            for (i in out.indices) {
                val p = i / out.size.toFloat()
                lp += (rnd.nextFloat() * 2f - 1f - lp) * 0.25f
                phase += 2 * PI * (low * (1f - p * 0.7f)) / RATE
                val env = exp(-p * 6f)
                out[i] = clip((lp * 0.8f + sin(phase).toFloat() * 0.5f) * env * vol)
            }
            return out
        }

        fun whoosh(sec: Float): ShortArray {
            val out = samples(sec)
            val rnd = Random(9)
            var lp = 0f
            for (i in out.indices) {
                val p = i / out.size.toFloat()
                val cut = 0.03f + 0.25f * sin(PI * p).toFloat()
                lp += (rnd.nextFloat() * 2f - 1f - lp) * cut
                val env = sin(PI * p).toFloat()
                out[i] = clip(lp * env * 0.9f)
            }
            return out
        }

        fun wav(pcm: ShortArray): ByteArray {
            val data = pcm.size * 2
            val b = ByteBuffer.allocate(44 + data).order(ByteOrder.LITTLE_ENDIAN)
            b.put("RIFF".toByteArray()).putInt(36 + data).put("WAVE".toByteArray())
            b.put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(1)
                .putInt(RATE).putInt(RATE * 2).putShort(2).putShort(16)
            b.put("data".toByteArray()).putInt(data)
            for (s in pcm) b.putShort(s)
            return b.array()
        }
    }
}
