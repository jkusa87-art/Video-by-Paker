package io.github.jkusa87art.music

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/** Blokada reklam w oknach serwisów (jak na komputerze i w programie „Całe Twoje Wideo”): adresy sieci reklamowych nie są
 *  wczytywane, a na YouTube Music lista reklam znika z odpowiedzi serwisu. Można ją wyłączyć w ustawieniach. */
object AdFilter {
    private val HOSTS = hashSetOf(
        "doubleclick.net", "googleadservices.com", "googlesyndication.com", "adservice.google.com", "adservice.google.pl", "imasdk.googleapis.com", "2mdn.net", "googletagservices.com", "google-analytics.com", "googletagmanager.com",
        "moatads.com", "adnxs.com", "adnxs-simple.com", "adsrvr.org", "criteo.com", "criteo.net", "amazon-adsystem.com", "rubiconproject.com", "pubmatic.com", "openx.net", "casalemedia.com", "indexww.com", "smartadserver.com", "adform.net",
        "taboola.com", "outbrain.com", "teads.tv", "sharethrough.com", "33across.com", "3lift.com", "bidswitch.net", "gumgum.com", "sovrn.com", "lijit.com", "yieldmo.com", "media.net", "adsafeprotected.com", "doubleverify.com", "innovid.com",
        "spotxchange.com", "spotx.tv", "springserve.com", "tremorhub.com", "adswizz.com", "tritondigital.com", "triton.com", "scorecardresearch.com", "quantserve.com", "quantcount.com", "hotjar.com", "gemius.pl", "adocean.pl", "onnetwork.tv", "htlbid.com", "confiant-integrations.net", "id5-sync.com", "rlcdn.com", "bluekai.com", "krxd.net", "demdex.net", "everesttech.net",
    )
    private val YT = listOf("/pagead/", "/api/stats/ads", "/ptracking", "/get_midroll_", "/youtubei/v1/player/ad_break")
    private fun prefs(c: Context) = c.getSharedPreferences("paker", Context.MODE_PRIVATE)
    fun on(c: Context) = prefs(c).getBoolean("adblock", true)
    fun set(c: Context, v: Boolean) { prefs(c).edit().putBoolean("adblock", v).apply() }

    fun isAd(host: String?, path: String?): Boolean {
        var h = host?.lowercase() ?: return false
        if ((h == "youtube.com" || h.endsWith(".youtube.com")) && path != null && YT.any { path.contains(it) }) return true
        while (true) { if (h in HOSTS) return true; val i = h.indexOf('.'); if (i < 0) return false; h = h.substring(i + 1) }
    }
    fun answer(u: Uri): WebResourceResponse? = if (isAd(u.host, u.path)) WebResourceResponse("text/plain", "utf-8", java.io.ByteArrayInputStream(ByteArray(0))) else null

    fun script(c: Context): String = c.resources.openRawResource(R.raw.bez_reklam).bufferedReader().use { it.readText() }
    /** Skrypt przed kodem strony. Zwraca false na starym WebView; wtedy trzeba go uruchomić przy starcie strony. */
    fun attach(w: WebView): Boolean {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return false
        WebViewCompat.addDocumentStartJavaScript(w, script(w.context), setOf("https://music.youtube.com", "https://*.youtube.com"))
        return true
    }
}
