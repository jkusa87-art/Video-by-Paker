package io.github.jkusa87art.video

import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.os.Build
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/** YouTube chętnie wysyła film w AV1 albo VP9. Telewizor bez układu, który je dekoduje, liczy obraz procesorem i film się zacina.
 *  Mówimy więc odtwarzaczowi, które formaty ten sprzęt naprawdę obsługuje; bez nich YouTube wybiera H.264. */
internal object Codecs {
    private val ORIGINS = setOf("https://*.youtube.com", "https://*.youtube-nocookie.com")

    private fun hardware(i: MediaCodecInfo): Boolean {
        if (Build.VERSION.SDK_INT >= 29) return i.isHardwareAccelerated
        val n = i.name.lowercase()
        return !(n.startsWith("omx.google.") || n.startsWith("c2.android.") || n.startsWith("omx.ffmpeg.") || n.contains(".sw.") || n.contains("software"))
    }

    /** Formaty bez dekodera sprzętowego. Gdy nawet H.264 nie ma takiego dekodera (np. emulator), niczego nie zmieniamy. */
    private fun slow(): List<String> = try {
        val fast = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.filter { !it.isEncoder && hardware(it) }
            .flatMap { it.supportedTypes.toList() }.map { it.lowercase() }.toSet()
        if ("video/avc" !in fast) emptyList()
        else listOfNotNull("av01|av1".takeIf { "video/av01" !in fast }, "vp0?9".takeIf { "video/x-vnd.on2.vp9" !in fast })
    } catch (_: Exception) { emptyList() }

    fun install(web: WebView) {
        val slow = slow()
        if (slow.isEmpty()) return
        try {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
            WebViewCompat.addDocumentStartJavaScript(web, """
                (() => {
                  const slow = /${slow.joinToString("|")}/i;
                  if (window.MediaSource) { const ok = MediaSource.isTypeSupported.bind(MediaSource); MediaSource.isTypeSupported = (t) => !slow.test(String(t)) && ok(t); }
                  const can = HTMLMediaElement.prototype.canPlayType; HTMLMediaElement.prototype.canPlayType = function (t) { return slow.test(String(t)) ? '' : can.call(this, t); };
                  const mc = navigator.mediaCapabilities;
                  if (mc && mc.decodingInfo) { const info = mc.decodingInfo.bind(mc); mc.decodingInfo = (c) => c && c.video && slow.test(String(c.video.contentType)) ? Promise.resolve({ supported: false, smooth: false, powerEfficient: false }) : info(c); }
                })();
            """.trimIndent(), ORIGINS)
        } catch (_: RuntimeException) { /* starsze WebView: film zostaje bez zmian */ }
    }
}
