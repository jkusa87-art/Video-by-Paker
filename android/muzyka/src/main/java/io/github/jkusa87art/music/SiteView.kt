package io.github.jkusa87art.music

import android.app.Activity
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject

/** Strona serwisu wewnątrz okna programu, pod paskiem z serwisami. Osobna przeglądarka bez mostu do programu i jego danych. */
@Suppress("DEPRECATION")
class SiteView(private val act: Activity, private val root: FrameLayout, private val main: View, private val report: (JSONObject) -> Unit, private val external: (String) -> Unit) {
    companion object {
        /** Serwisy, które działają w oknie programu bez konta; pozostałe mają własne aplikacje. */
        val SITES = linkedMapOf("ytmusic" to ("https://music.youtube.com/" to listOf("youtube.com")), "soundcloud" to ("https://soundcloud.com/" to listOf("soundcloud.com")), "bandcamp" to ("https://bandcamp.com/" to listOf("bandcamp.com")))
        private val CONSENT = setOf("consent.google.com")
        fun allowed(u: Uri, id: String): Boolean { val h = u.host?.lowercase() ?: return false; return u.scheme == "https" && u.userInfo == null && (u.port == -1 || u.port == 443) && (h in CONSENT || SITES[id]!!.second.any { h == it || h.endsWith(".$it") }) }
    }

    private class Page(val id: String, val web: WebView) { var failed = false; var loading = true }
    private val pages = HashMap<String, Page>()
    private var cur: Page? = null
    private var box: IntArray? = null
    private var full: View? = null
    private var fullEnd: WebChromeClient.CustomViewCallback? = null

    /** Telewizor bez dotyku: gdy widać stronę serwisu, pilot steruje kulką jak w Przeglądarce by Paker, także po przyciskach programu wokół strony. */
    private val tv = PakerCursor.tv(act)
    private var cursor: PakerCursor? = null
    private var last: Page? = null
    private fun shown() = cur?.web?.takeIf { it.visibility == View.VISIBLE }
    private fun ball() {
        if (!tv) return; val on = shown() != null; if (!on && cursor == null) return
        val c = cursor ?: PakerCursor(act, roll = { px -> shown()?.let { PakerCursor.roll(it, px) } }).also { cursor = it; it.show() }
        if (on && !shown()!!.hasFocus() && (c.rest || full == null && last !== cur)) shown()!!.requestFocus()
        last = cur.takeIf { on }; c.rest = !on
    }

    /** Serwis, którego stronę zamknął system (brak pamięci): „Spróbuj ponownie” otwiera go od nowa. */
    private var lost: String? = null
    fun open(id: String) { lost = null; cur = pages.getOrPut(id) { create(id) }; layout(); tell() }

    private fun create(id: String): Page {
        val w = WebView(act); val p = Page(id, w)
        w.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; mediaPlaybackRequiresUserGesture = false; allowFileAccess = false; allowContentAccess = false; mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW; setSupportMultipleWindows(false) }
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true)
        val block = AdFilter.on(act); val early = block && id == "ytmusic" && AdFilter.attach(w)
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): android.webkit.WebResourceResponse? = if (block && !r.isForMainFrame) AdFilter.answer(r.url) else null
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (!r.isForMainFrame) return r.url.scheme != "https"
                if (allowed(r.url, id)) return false
                // Google nie wpuszcza na konto z okien wewnątrz programów, więc mówimy, gdzie się zalogować
                if (r.url.host?.startsWith("accounts.google.") == true) report(JSONObject().put("id", id).put("login", true))
                else if (r.hasGesture() && r.url.scheme == "https") external(r.url.toString())
                return true
            }
            override fun onPageStarted(v: WebView, url: String, icon: android.graphics.Bitmap?) { p.loading = true; p.failed = false; if (block && !early && id == "ytmusic") v.evaluateJavascript(AdFilter.script(act), null); layout(); tell() }
            override fun onPageFinished(v: WebView, url: String) { p.loading = false; layout(); tell(); if (!tv) pilot(v) }
            override fun doUpdateVisitedHistory(v: WebView, url: String, reload: Boolean) = tell()
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { if (r.isForMainFrame) { android.util.Log.w("PakerMusic", "Site error " + e.errorCode); p.failed = true; layout(); tell() } }
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { val seen = cur === p; remove(p); if (seen) { lost = id; report(JSONObject().put("id", id).put("failed", true)) }; return true }
        }
        w.webChromeClient = object : WebChromeClient() {
            // bez domyślnego szarego obrazka ze strzałką w pustym filmie
            override fun getDefaultVideoPoster(): android.graphics.Bitmap = android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888)
            override fun onShowCustomView(v: View, cb: CustomViewCallback) {
                if (full != null) { cb.onCustomViewHidden(); return }
                full = v; fullEnd = cb; root.addView(v, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                act.window.addFlags(android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN)
                cursor?.let { it.film = true; v.requestFocus() }
            }
            override fun onHideCustomView() { leaveFull() }
        }
        w.visibility = View.GONE
        root.addView(w, FrameLayout.LayoutParams(1, 1))
        w.loadUrl(SITES[id]!!.first)
        return p
    }

    /** Pilot: strzałki chodzą po przyciskach strony serwisu, a z jej brzegu wracają do programu. */
    private fun pilot(v: WebView) { try { v.evaluateJavascript("window.PakerPilotSite=1;" + act.assets.open("paker-pilot.js").use { it.readBytes().toString(Charsets.UTF_8) }, null) } catch (_: Exception) { /* bez pilota */ } }
    /** Zaznaczenie przechodzi na stronę serwisu; false = nie widać żadnej. */
    fun focus(): Boolean { val w = cur?.web ?: return false; if (w.visibility != View.VISIBLE) return false; w.requestFocus(); w.evaluateJavascript("window.PakerPilot&&!PakerPilot.active()&&PakerPilot.move('ArrowDown')", null); return true }
    fun key(e: android.view.KeyEvent, leave: (String) -> Unit): Boolean {
        if (tv) return shown()?.let { cursor?.page(e, it) } == true
        val w = cur?.web ?: return false; if (e.action != android.view.KeyEvent.ACTION_DOWN || full != null || !w.hasFocus()) return false
        val k = when (e.keyCode) { android.view.KeyEvent.KEYCODE_DPAD_UP -> "ArrowUp"; android.view.KeyEvent.KEYCODE_DPAD_DOWN -> "ArrowDown"; android.view.KeyEvent.KEYCODE_DPAD_LEFT -> "ArrowLeft"; android.view.KeyEvent.KEYCODE_DPAD_RIGHT -> "ArrowRight"; else -> return false }
        w.evaluateJavascript("window.PakerPilot?PakerPilot.move('$k'):null") { r -> if (r == "false") leave(k) else if (r != "true") w.dispatchKeyEvent(e) }
        return true
    }

    fun leaveFull(): Boolean {
        val v = full ?: return false
        full = null; root.removeView(v); fullEnd?.onCustomViewHidden(); fullEnd = null
        act.window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN)
        cursor?.film = false
        return true
    }

    /** Miejsce na stronę serwisu w pikselach ekranu; zerowe = schowana (inna zakładka albo otwarte okno). */
    fun place(x: Int, y: Int, w: Int, h: Int) { box = if (w > 60 && h > 60) intArrayOf(x, y, w, h) else null; layout() }

    private fun layout() {
        for (p in pages.values) {
            val b = box.takeIf { p === cur && !p.failed }
            if (b == null) { p.web.visibility = View.GONE; continue }
            p.web.layoutParams = FrameLayout.LayoutParams(b[2], b[3]).apply { leftMargin = b[0] + main.left; topMargin = b[1] + main.top }
            p.web.visibility = View.VISIBLE
        }
        ball()
    }

    private fun tell() { val p = cur ?: return; report(JSONObject().put("id", p.id).put("back", p.web.canGoBack()).put("loading", p.loading).put("failed", p.failed)) }

    fun nav(a: String) {
        val p = cur ?: run { if (a == "reload") lost?.let { open(it) }; return }
        when (a) {
            "back" -> if (p.web.canGoBack()) p.web.goBack()
            "reload" -> if (p.failed) p.web.loadUrl(SITES[p.id]!!.first) else p.web.reload()
            "browser" -> external(p.web.url?.takeIf { allowed(Uri.parse(it), p.id) } ?: SITES[p.id]!!.first)
        }
    }

    private fun remove(p: Page) { if (cur === p) leaveFull(); pages.remove(p.id); if (cur === p) cur = null; ball(); root.removeView(p.web); p.web.destroy() }

    /** Ciasteczka są wspólne dla okien serwisów, więc usuwamy tylko te z adresów tego serwisu. */
    fun clear(id: String) {
        pages[id]?.let { remove(it) }
        val s = SITES[id] ?: return; val cm = CookieManager.getInstance()
        for (host in s.second + Uri.parse(s.first).host!!) for (c in (cm.getCookie("https://$host/") ?: "").split(';')) {
            val n = c.substringBefore('=').trim(); if (n.isEmpty()) continue
            for (d in listOf("", "; Domain=.$host")) cm.setCookie("https://$host/", "$n=; Max-Age=0; Path=/; Secure$d")
        }
        cm.flush(); WebStorage.getInstance().deleteOrigin(s.first.trimEnd('/'))
    }

    /** Po zmianie blokady reklam strony otwierają się od nowa. */
    fun restart() { val id = cur?.id; pages.values.toList().forEach { remove(it) }; if (id != null) open(id) }

    /** Poza ekranem YouTube Music milknie, bo zasady YouTube nie pozwalają grać w tle; pozostałe strony grają dalej. */
    fun pause(on: Boolean) { pages["ytmusic"]?.web?.let { if (on) it.onPause() else it.onResume() } }

    fun destroy() { leaveFull(); pages.values.toList().forEach { remove(it) } }
}
