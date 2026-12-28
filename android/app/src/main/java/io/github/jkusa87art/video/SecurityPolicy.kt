package io.github.jkusa87art.video

import android.net.Uri
import java.net.URI
import java.util.Locale

internal object SecurityPolicy {
    const val BASE = "https://pakersoft.com/wideo/"
    const val ORIGIN = "https://pakersoft.com"
    const val AUTH_REDIRECT = "https://jkusa87-art.github.io/wideo/auth.html"
    const val TTL = 10 * 60 * 1000L
    data class Attempt(val state: String, val at: Long)
    val sites = mapOf("twitch" to "twitch.tv", "vimeo" to "vimeo.com", "dailymotion" to "dailymotion.com",
        "peertube" to "sepiasearch.org", "archive" to "archive.org", "tvp" to "tvp.pl", "cda" to "cda.pl",
        "player" to "player.pl", "netflix" to "netflix.com", "hbomax" to "hbomax.com", "disney" to "disneyplus.com", "prime" to "primevideo.com", "youtube" to "youtube.com",
        "ytmusic" to "youtube.com", "spotify" to "spotify.com", "tidal" to "tidal.com", "deezer" to "deezer.com", "soundcloud" to "soundcloud.com", "apple" to "apple.com",
        "amazon" to "amazon.com", "bandcamp" to "bandcamp.com")
    fun https(value: String): URI? {
        if (value.length > 16384 || value.any { it.isWhitespace() || it.isISOControl() || it == '\\' }) return null
        return try { val u = URI(value); if (u.scheme == "https" && !u.host.isNullOrEmpty() && u.userInfo == null && (u.port == -1 || u.port == 443)) u else null } catch (_: Exception) { null }
    }
    fun main(value: String?): Boolean {
        val u = https(value ?: "") ?: return false
        return u.host == "pakersoft.com" && u.rawPath in listOf("/wideo/", "/wideo/index.html")
    }
    fun site(value: String, id: String): Boolean {
        val u = https(value) ?: return false
        val h = u.host.lowercase(Locale.ROOT)
        val root = sites[id] ?: return false
        return h == root || h.endsWith(".$root")
    }
    fun start(value: String, now: Long = System.currentTimeMillis()): Attempt? {
        val u = https(value) ?: return null
        if (u.host != "accounts.google.com" || u.rawPath != "/o/oauth2/v2/auth") return null
        val p = Uri.parse(value)
        if (listOf("state", "redirect_uri", "response_type", "scope", "client_id").any { p.getQueryParameters(it).size != 1 }) return null
        val state = p.getQueryParameter("state") ?: return null
        if (!Regex("android\\.[0-9a-f]{64}").matches(state) || p.getQueryParameter("redirect_uri") != AUTH_REDIRECT ||
            p.getQueryParameter("response_type") != "token" || p.getQueryParameter("scope") != "https://www.googleapis.com/auth/youtube.readonly" ||
            p.getQueryParameter("client_id").isNullOrEmpty()) return null
        return Attempt(state, now)
    }
    fun callback(value: Uri?, attempt: Attempt?, now: Long = System.currentTimeMillis()): String? {
        if (value == null || attempt == null || now < attempt.at || now - attempt.at > TTL || value.toString().length > 16384) return null
        if (value.scheme != "paker-video" || value.host != "auth" || value.userInfo != null || value.port != -1 || value.fragment != null || !value.path.isNullOrEmpty() && value.path != "/") return null
        if (listOf("state", "access_token", "expires_in").any { value.getQueryParameters(it).size != 1 } || value.getQueryParameter("error") != null || value.getQueryParameter("state") != attempt.state) return null
        val token = value.getQueryParameter("access_token") ?: return null
        val seconds = value.getQueryParameter("expires_in")?.toIntOrNull() ?: return null
        if (seconds !in 1..86400 || token.isEmpty() || token.length > 8192 || token.any { it.isWhitespace() || it.isISOControl() }) return null
        return Uri.Builder().appendQueryParameter("access_token", token).appendQueryParameter("state", attempt.state)
            .appendQueryParameter("expires_in", seconds.coerceAtMost(3600).toString()).build().encodedQuery
    }
    fun tokenEndpoint(value: String) = value == "https://oauth2.googleapis.com/token" || value == "https://oauth2.googleapis.com/device/code"
}
