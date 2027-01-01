package io.github.jkusa87art.music

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.sin
import kotlin.math.sqrt

class SoundFxTest {
    private val r = 44100
    /** Sekunda tonu i sekunda ciszy, stereo, podawane kawałkami jak w odtwarzaczu. */
    private fun run(amp: Double, set: (SoundFx) -> Unit): Pair<ShortArray, ShortArray> {
        val fx = SoundFx(); set(fx); fx.configure(AudioProcessor.AudioFormat(r, 2, C.ENCODING_PCM_16BIT)); fx.flush()
        val x = ShortArray(r * 4) { i -> if (i / 2 < r) (amp * 32767 * sin(2 * PI * 440 * (i / 2) / r)).toInt().toShort() else 0 }
        val y = ShortArray(x.size); var n = 0; var at = 0
        while (at < x.size) {
            val k = minOf(2048, x.size - at); val b = ByteBuffer.allocateDirect(k * 2).order(ByteOrder.nativeOrder()); for (i in 0 until k) b.putShort(x[at + i]); b.flip(); at += k
            fx.queueInput(b); assertTrue(!b.hasRemaining()); val o = fx.output; while (o.hasRemaining()) y[n++] = o.getShort()
        }
        assertTrue(n == x.size); return x to y
    }
    private fun rms(a: ShortArray, from: Double, to: Double): Double { val s = (from * r).toInt() * 2; val e = (to * r).toInt() * 2; var q = 0.0; for (i in s until e) q += a[i].toDouble() * a[i]; return sqrt(q / (e - s)) }
    private fun gain(p: Pair<ShortArray, ShortArray>) = 20 * log10(rms(p.second, 0.6, 0.95) / rms(p.first, 0.6, 0.95))
    private fun peak(a: ShortArray) = a.maxOf { abs(it.toInt()) }

    @Test fun wylaczoneNicNieZmienia() { val (x, y) = run(0.9) {}; assertArrayEquals(x, y) }
    @Test fun trybNocny() {
        val quiet = run(0.02) { it.night = true }; val loud = run(0.95) { it.night = true }
        assertTrue("ciche ${gain(quiet)}", gain(quiet) > 6); assertTrue("głośne ${gain(loud)}", gain(loud) < -4); assertTrue(peak(loud.second) < 32767)
    }
    @Test fun poglosWybrzmiewaICichnie() {
        val p = run(0.5) { it.hall = 0.6f }; val a = rms(p.second, 1.05, 1.25); val b = rms(p.second, 1.75, 1.95)
        assertTrue("ogon $a", a > 100); assertTrue("cichnie $a -> $b", b < a / 3); assertTrue(peak(p.second) < 32767)
        val m = run(0.95) { it.hall = 1f }; assertTrue(peak(m.second) < 32767); assertTrue("głośność ${gain(m)}", gain(m) > -14)
    }
}
