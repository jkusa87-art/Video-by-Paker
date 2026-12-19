package io.github.jkusa87art.video

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.app.PictureInPictureParams
import android.app.UiModeManager
import android.view.KeyEvent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Rational
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

/** Wideo by Paker – okno wczytuje wersję z jkusa87-art.github.io/wideo/ (jedno źródło dla strony, Windows i Androida).
 *  Filmy odtwarza oficjalny odtwarzacz YouTube. Logowanie Google odbywa się w przeglądarce, a token wraca
 *  adresem paker-video://auth?… (tylko do tej aplikacji). */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var full: View? = null
    private var fullCb: WebChromeClient.CustomViewCallback? = null
    private var texts: Context? = null
    private var pendingAuth: String? = null
    private var loaded = false

    private companion object {
        const val BASE = "https://jkusa87-art.github.io/wideo/"
        private val AD_HOSTS = listOf(
            "doubleclick.net", "googleadservices.com", "googlesyndication.com", "adservice.google.com",
            "imasdk.googleapis.com", "2mdn.net", "moatads.com", "adnxs.com", "adsrvr.org",
        )
        private val AD_PATHS = listOf("/pagead/", "/api/stats/ads", "/ptracking", "/get_midroll_", "/youtubei/v1/player/ad_break")
        const val ASSETS = "appassets.androidplatform.net"
        val OK_EXT = Regex("^(https?|mailto):", RegexOption.IGNORE_CASE)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#0F1420")
        window.navigationBarColor = Color.parseColor("#0F1420")

        root = FrameLayout(this)
        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#0F1420"))
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(root)

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.setSupportMultipleWindows(false)

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (request.url.host == ASSETS) loader.shouldInterceptRequest(request.url)
                else if (isAd(request.url)) WebResourceResponse("text/plain", "utf-8", java.io.ByteArrayInputStream(ByteArray(0)))
                else null

            // w oknie zostaje tylko strona programu; YouTube i reszta – w aplikacji YouTube lub przeglądarce
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url.toString()
                if (u.startsWith(BASE) || request.url.host == ASSETS) return false
                if (!request.isForMainFrame) return false
                openExternal(u)
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (url.startsWith(BASE)) {
                    loaded = true
                    pendingAuth?.let { deliver(it) }
                    pendingAuth = null
                }
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame && request.url.toString().startsWith(BASE)) {
                    view.loadUrl("https://$ASSETS/assets/offline.html")
                }
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            // pełny ekran odtwarzacza
            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                if (full != null) { callback.onCustomViewHidden(); return }
                full = view
                fullCb = callback
                root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                web.visibility = View.GONE
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                hideBars(true)
            }

            override fun onHideCustomView() {
                full?.let { root.removeView(it) }
                full = null
                web.visibility = View.VISIBLE
                fullCb?.onCustomViewHidden()
                fullCb = null
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                hideBars(false)
            }
        }

        web.addJavascriptInterface(Bridge(), "PakerAndroid")
        pendingAuth = authFrom(intent)
        if (savedInstanceState == null) web.loadUrl(BASE) else web.restoreState(savedInstanceState)
    }

    @Suppress("DEPRECATION")
    private fun hideBars(hide: Boolean) {
        if (Build.VERSION.SDK_INT >= 30) {
            val c = window.insetsController ?: return
            if (hide) {
                c.hide(WindowInsets.Type.systemBars())
                c.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            } else c.show(WindowInsets.Type.systemBars())
        } else {
            window.decorView.systemUiVisibility = if (hide)
                (View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY)
            else View.SYSTEM_UI_FLAG_VISIBLE
        }
    }

    private fun authFrom(i: Intent?): String? {
        val d = i?.data ?: return null
        if (d.scheme != "paker-video" || d.host != "auth") return null
        return d.encodedQuery
    }

    private fun deliver(q: String) {
        val js = "window.PakerVideoAuth && window.PakerVideoAuth(" + org.json.JSONObject.quote(q) + ")"
        web.evaluateJavascript(js, null)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val q = authFrom(intent) ?: return
        if (loaded) deliver(q) else pendingAuth = q
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        when {
            full != null -> web.webChromeClient?.onHideCustomView()
            web.canGoBack() -> web.goBack()
            else -> @Suppress("DEPRECATION") super.onBackPressed()
        }
    }

    /** Obraz w obrazie: film gra dalej w małym oknie nad innymi aplikacjami. */
    private var watching = false
    private var inPip = false

    private fun enterPip() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || inPip) return
        try {
            val params = PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9)).build()
            inPip = true
            enterPictureInPictureMode(params)
        } catch (e: Exception) { inPip = false }
    }

    private fun isTv(): Boolean =
        (getSystemService(Context.UI_MODE_SERVICE) as UiModeManager).currentModeType == Configuration.UI_MODE_TYPE_TELEVISION ||
            packageManager.hasSystemFeature("android.software.leanback")

    /** Klawisze multimedialne pilota → odtwarzacz w stronie. */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val k = when (event.keyCode) {
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "playpause"
            KeyEvent.KEYCODE_MEDIA_PLAY -> "play"
            KeyEvent.KEYCODE_MEDIA_PAUSE -> "pause"
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> "ff"
            KeyEvent.KEYCODE_MEDIA_REWIND -> "rew"
            else -> null
        }
        if (k != null) {
            if (event.action == KeyEvent.ACTION_DOWN) web.evaluateJavascript("window.tvKey&&window.tvKey('$k')", null)
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (watching && full == null) enterPip()
    }

    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        inPip = isInPictureInPictureMode
        web.evaluateJavascript("window.onPip&&window.onPip($isInPictureInPictureMode)", null)
    }

    override fun onStop() {
        super.onStop()
        web.onPause() // zamknięcie okna obrazu w obrazie zatrzymuje film
    }

    override fun onPause() {
        super.onPause()
        if (!inPip) web.onPause()
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onDestroy() {
        web.removeJavascriptInterface("PakerAndroid")
        web.destroy()
        super.onDestroy()
    }

    private fun tr(id: Int): String = (texts ?: this).getString(id)

    private fun toast(msg: String) = runOnUiThread { Toast.makeText(this, msg, Toast.LENGTH_SHORT).show() }

    private fun openExternal(url: String) {
        if (!OK_EXT.containsMatchIn(url)) return
        runOnUiThread {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE))
            } catch (e: ActivityNotFoundException) {
                toast(tr(R.string.no_app))
            }
        }
    }

    /** Prosty filtr reklam: znane serwery reklamowe i adresy żądań reklamowych odtwarzacza YouTube. */
    private fun isAd(u: Uri): Boolean {
        val host = u.host?.lowercase() ?: return false
        if (AD_HOSTS.any { host == it || host.endsWith(".$it") }) return true
        if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
            val path = u.path ?: ""
            return AD_PATHS.any { path.contains(it) }
        }
        return false
    }

    private fun openInBrave(url: String) {
        if (!url.startsWith(BASE)) return
        runOnUiThread {
            val view = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)
            try {
                startActivity(Intent(view).setPackage("com.brave.browser"))
            } catch (e: ActivityNotFoundException) {
                openExternal(url)
            }
        }
    }

    /** Film w oficjalnej aplikacji YouTube – tam jest przycisk Cast (Chromecast). */
    private fun openYouTubeApp(id: String) {
        if (!Regex("^[\\w-]{11}$").matches(id)) return
        runOnUiThread {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("vnd.youtube:$id")).setPackage("com.google.android.youtube"))
            } catch (e: ActivityNotFoundException) {
                openExternal("https://www.youtube.com/watch?v=$id")
            }
        }
    }

    /** Systemowe „Prześlij ekran” (odbicie ekranu na telewizor z Chromecastem). */
    private fun openCastSettings() {
        runOnUiThread {
            try {
                startActivity(Intent(android.provider.Settings.ACTION_CAST_SETTINGS))
            } catch (e: Exception) {
                try { startActivity(Intent(android.provider.Settings.ACTION_SETTINGS)) } catch (e2: Exception) { /* brak */ }
            }
        }
    }

    /** Most JS → Android (window.PakerAndroid). */
    inner class Bridge {
        @JavascriptInterface
        fun openUrl(url: String) = openExternal(url)

        @JavascriptInterface
        fun openInBrave(url: String) = this@MainActivity.openInBrave(url)

        @JavascriptInterface
        fun isTv(): Boolean = this@MainActivity.isTv()

        @JavascriptInterface
        fun enterPip() { runOnUiThread { this@MainActivity.enterPip() } }

        @JavascriptInterface
        fun setWatching(on: Boolean) { watching = on }

        @JavascriptInterface
        fun openYouTubeApp(id: String) = this@MainActivity.openYouTubeApp(id)

        @JavascriptInterface
        fun openCastSettings() = this@MainActivity.openCastSettings()

        @JavascriptInterface
        fun openSite(url: String, id: String) {
            if (!SiteActivity.allowed(url)) return
            runOnUiThread { startActivity(Intent(this@MainActivity, SiteActivity::class.java).putExtra("url", url)) }
        }

        @JavascriptInterface
        fun setLang(code: String) {
            val cfg = Configuration(resources.configuration)
            cfg.setLocale(Locale.forLanguageTag(code))
            texts = createConfigurationContext(cfg)
        }

        /** Żądanie POST (formularz) do Google – logowanie kodem na telewizorze; odpowiedź wraca do window.onNativePost. */
        @JavascriptInterface
        fun postForm(id: String, url: String, body: String) {
            if (!url.startsWith("https://oauth2.googleapis.com/")) return
            Thread {
                var code = 0
                var text = ""
                try {
                    val c = URL(url).openConnection() as HttpURLConnection
                    c.requestMethod = "POST"
                    c.doOutput = true
                    c.connectTimeout = 15000
                    c.readTimeout = 15000
                    c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                    c.outputStream.use { it.write(body.toByteArray()) }
                    code = c.responseCode
                    val st = if (code in 200..299) c.inputStream else c.errorStream
                    text = st?.bufferedReader()?.use { it.readText() } ?: ""
                } catch (e: Exception) {
                    code = 0
                }
                val js = "window.onNativePost&&window.onNativePost(" + org.json.JSONObject.quote(id) + "," + code + "," + org.json.JSONObject.quote(text) + ")"
                runOnUiThread { web.evaluateJavascript(js, null) }
            }.start()
        }

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Wideo by Paker", text))
            }
        }

        @JavascriptInterface
        fun retry() {
            runOnUiThread { web.loadUrl(BASE) }
        }
    }
}
