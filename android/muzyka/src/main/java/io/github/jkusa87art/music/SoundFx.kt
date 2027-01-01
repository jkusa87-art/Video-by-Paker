package io.github.jkusa87art.music

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import java.nio.ByteBuffer
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.pow

/** Pogłos i tryb nocny liczone w programie, więc działają tak samo na każdym telefonie. Wyłączone nie zmieniają ani jednej próbki. */
class SoundFx : BaseAudioProcessor() {
    @Volatile var hall = 0f
    @Volatile var night = false

    /** Opóźnienie ze sprzężeniem i tłumieniem wysokich tonów: jedno odbicie od ścian sali. */
    private class Echo(n: Int, val back: Float) {
        private val b = FloatArray(n); private var i = 0; private var low = 0f
        fun next(x: Float): Float { val y = b[i]; low += (y - low) * 0.62f; b[i] = x + low * back; if (++i == b.size) i = 0; return y }
        fun clear() { b.fill(0f); low = 0f }
    }
    /** Rozprasza odbicia, żeby nie było słychać pojedynczych ech. */
    private class Spread(n: Int) {
        private val b = FloatArray(n); private var i = 0
        fun next(x: Float): Float { val y = b[i]; val v = x + y * 0.5f; b[i] = v; if (++i == b.size) i = 0; return y - v * 0.5f }
        fun clear() = b.fill(0f)
    }
    private var echoes = emptyArray<Array<Echo>>()
    private var spreads = emptyArray<Array<Spread>>()
    private var wet = 0f; private var dusk = 0f; private var env = 0f
    private var attack = 0f; private var release = 0f; private var glide = 0f

    override fun onConfigure(f: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        if (f.encoding != C.ENCODING_PCM_16BIT) throw AudioProcessor.UnhandledAudioFormatException(f)
        return f
    }

    override fun onFlush() {
        val r = inputAudioFormat.sampleRate; val ch = inputAudioFormat.channelCount; if (r <= 0) return
        fun n(ms: Double, c: Int) = max(1, ((ms + c * 0.53) * r / 1000).toInt())
        echoes = Array(ch) { c -> arrayOf(31.3 to 0.83f, 37.9 to 0.81f, 41.7 to 0.79f, 46.1 to 0.77f, 53.3 to 0.75f).map { Echo(n(it.first, c), it.second) }.toTypedArray() }
        spreads = Array(ch) { c -> arrayOf(5.3, 1.9, 8.7).map { Spread(n(it, c)) }.toTypedArray() }
        fun k(ms: Double) = 1f - exp(-1000.0 / (ms * r)).toFloat()
        attack = k(8.0); release = k(220.0); glide = k(25.0); env = 0f; wet = hall; dusk = if (night) 1f else 0f
    }

    override fun queueInput(input: ByteBuffer) {
        val size = input.remaining(); if (size == 0) return
        val out = replaceOutputBuffer(size); val ch = inputAudioFormat.channelCount; val h = hall; val nt = if (night) 1f else 0f
        if (h == 0f && nt == 0f && wet < 0.001f && dusk < 0.001f) { if (wet != 0f) { echoes.forEach { a -> a.forEach { it.clear() } }; spreads.forEach { a -> a.forEach { it.clear() } } }; wet = 0f; dusk = 0f; out.put(input); out.flip(); return }
        val x = FloatArray(ch)
        while (input.remaining() >= 2 * ch) {
            var top = 0f; for (c in 0 until ch) { x[c] = input.getShort() / 32768f; top = max(top, abs(x[c])) }
            wet += (h - wet) * glide; dusk += (nt - dusk) * glide
            env += (top - env) * if (top > env) attack else release
            val g = 1f + (gain(env) - 1f) * dusk
            for (c in 0 until ch) {
                val d = x[c] * g; var e = 0f
                if (wet > 0.0005f) { for (s in echoes[c]) e += s.next(d * 0.2f); for (s in spreads[c]) e = s.next(e) }
                out.putShort((soft(d * (1f - wet * 0.45f) + e * wet * 0.9f) * 32767f).toInt().toShort())
            }
        }
        input.position(input.limit()); out.flip()
    }

    /** Powyżej progu głośność rośnie cztery razy wolniej, a całość jest podniesiona. */
    private fun gain(e: Float): Float {
        val over = 20f * log10(max(e, 1e-5f)) + 26f
        return 10f.pow(((if (over > 0) -over * 0.75f else 0f) + 11f) / 20f)
    }
    /** Łagodne ograniczenie szczytów zamiast trzasku. */
    private fun soft(v: Float): Float { val a = abs(v); if (a <= 0.8f) return v; val y = 0.8f + 0.2f * (1f - exp(-(a - 0.8f) / 0.2f)); return if (v < 0) -y else y }
}
