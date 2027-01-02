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
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.RenderProcessGoneDetail
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Button
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

/** Całe Twoje Wideo i Muzyka by Paker – okno wczytuje wersję z jkusa87-art.github.io/wideo/ (jedno źródło dla strony, Windows i Androida).
 *  Filmy odtwarza oficjalny odtwarzacz YouTube. Logowanie Google odbywa się w przeglądarce, a token wraca
 *  adresem paker-video://auth?…; dopasowanie do aktywnego logowania jest wymagane. */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var full: View? = null
    private var fullCb: WebChromeClient.CustomViewCallback? = null
    private var texts: Context? = null
    private var pendingAuth: Pair<String, Long>? = null
    private var attempt: SecurityPolicy.Attempt? = null
    private var pageGeneration = 0
    private var bridgeEnabled = false
    private val posts = java.util.concurrent.atomic.AtomicInteger(0)
    private var loaded = false
    private var webAvailable = false
    private val offlineUrl = "https://appassets.androidplatform.net/assets/offline.html"

    private companion object {
        const val BASE = SecurityPolicy.BASE
        private val AD_HOSTS = listOf(
            "doubleclick.net", "googleadservices.com", "googlesyndication.com", "adservice.google.com",
            "imasdk.googleapis.com", "2mdn.net", "moatads.com", "adnxs.com", "adsrvr.org", "criteo.com", "criteo.net",
        )
        private val AD_PATHS = listOf("/pagead/", "/api/stats/ads", "/ptracking", "/get_midroll_", "/youtubei/v1/player/ad_break")
        const val ASSETS = "appassets.androidplatform.net"

    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#0F0F0F")
        window.navigationBarColor = Color.parseColor("#0F0F0F")
        music = musicIcon(intent)

        root = FrameLayout(this)
        setContentView(root)
        try {
        web = WebView(this)
        webAvailable = true
        web.setBackgroundColor(Color.parseColor("#0F0F0F"))
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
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
        s.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (request.url.scheme == "https" && request.url.host == ASSETS && request.url.path?.startsWith("/assets/") == true) loader.shouldInterceptRequest(request.url)
                else if (!request.isForMainFrame && isAd(request.url)) WebResourceResponse("text/plain", "utf-8", java.io.ByteArrayInputStream(ByteArray(0)))
                else null

            // w oknie zostaje tylko strona programu; YouTube i reszta – w aplikacji YouTube lub przeglądarce
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url.toString()
                if (!request.isForMainFrame) return false
                if (SecurityPolicy.main(u) || u == offlineUrl) return false
                if (u == "paker-local://open") { if (view.url == offlineUrl) openLocal(); return true }
                if (request.hasGesture() && SecurityPolicy.https(u) != null) fromPlayer(u)
                return true
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                loaded = false; pageGeneration++; dim(false)
                if (!SecurityPolicy.main(url) && url != "https://$ASSETS/assets/offline.html") {
                    view.stopLoading(); view.loadUrl("https://$ASSETS/assets/offline.html")
                }
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (SecurityPolicy.main(url) && SecurityPolicy.main(view.url)) {
                    loaded = true
                    val p = pendingAuth; pendingAuth = null
                    if (p != null && System.currentTimeMillis() - p.second <= SecurityPolicy.TTL) deliver(p.first)
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                android.util.Log.w("PakerVideo", "WebView renderer stopped, crash=" + detail.didCrash())
                // brak pamięci (częste w radiu samochodowym i na telewizorze): okno wczytuje się od nowa, najpóźniej po powrocie do programu
                if (detail.didCrash() && visible) showStartupProblem() else { drop(); gone = true; if (visible) root.post { revive() } }
                return true
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame && SecurityPolicy.main(request.url.toString())) {
                    view.loadUrl("https://$ASSETS/assets/offline.html")
                }
            }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
                if (request.isForMainFrame && SecurityPolicy.main(request.url.toString())) view.loadUrl("https://$ASSETS/assets/offline.html")
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            // zanim film ruszy: czarno, a nie szary obrazek ze strzałką, który WebView wstawia w pusty odtwarzacz
            override fun getDefaultVideoPoster(): android.graphics.Bitmap = android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.BLACK) }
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

        // A broken/older WebView bridge must not prevent ordinary online playback.
        try { installBridge() } catch (e: RuntimeException) {
            android.util.Log.w("PakerVideo", "Secure bridge unavailable", e)
            try { WebViewCompat.removeWebMessageListener(web, "PakerNative") } catch (_: RuntimeException) {}
            bridgeEnabled = false
        }
        if (isTv()) Codecs.install(web)
        // Process recreation cannot prove a live sign-in attempt; start fresh.
        web.loadUrl(wanted(intent)?.let { "$BASE?v=$it" } ?: home())
        root.postDelayed({
            if (!isDestroyed && webAvailable && !loaded && web.url != offlineUrl) {
                web.stopLoading()
                web.loadUrl(offlineUrl)
            }
        }, 20000L)
        } catch (e: RuntimeException) {
            android.util.Log.e("PakerVideo", "WebView startup failed", e)
            showStartupProblem()
        }
        PakerWersja.check(this, "video")
    }

    /** System zamknął silnik strony: to okno trzeba zbudować od nowa. */
    private var gone = false
    private fun revive() { if (gone && !isFinishing && !isDestroyed) { gone = false; recreate() } }

    private fun drop() {
        webAvailable = false
        loaded = false
        bridgeEnabled = false
        watching = false
        attempt = null; pendingAuth = null; pageGeneration++
        root.removeAllViews(); full = null; fullCb = null
        if (::web.isInitialized) {
            try { web.destroy() } catch (_: RuntimeException) {}
        }
    }

    private fun showStartupProblem() {
        drop()
        val pl = Locale.getDefault().language == "pl"
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(32, 32, 32, 32)
        }
        val title = TextView(this).apply { text = getString(R.string.app_name); textSize = 24f }
        val message = TextView(this).apply {
            text = if (pl) "Nie można uruchomić komponentu Android System WebView. Spróbuj ponownie lub otwórz wersję online." else "Android System WebView could not start. Retry or open the online version."
            gravity = Gravity.CENTER
        }
        panel.addView(title)
        panel.addView(message)
        panel.addView(Button(this).apply { text = if (pl) "Spróbuj ponownie" else "Retry"; setOnClickListener { recreate() } })
        panel.addView(Button(this).apply { text = getString(R.string.local_title); setOnClickListener { openLocal() } })
        panel.addView(Button(this).apply { text = if (pl) "Otwórz online" else "Open online"; setOnClickListener { openExternal(BASE) } })
        root.addView(panel, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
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

    private fun deliver(q: String) {
        if (!loaded || !SecurityPolicy.main(web.url) || isDestroyed) return
        val js = "window.PakerVideoAuth && window.PakerVideoAuth(" + JSONObject.quote(q) + ")"
        web.evaluateJavascript(js, null)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == Intent.ACTION_MAIN && isTv()) {
            music = musicIcon(intent)
            if (webAvailable && SecurityPolicy.main(web.url) && (Uri.parse(web.url).getQueryParameter("muzyka") == "1") != music) web.loadUrl(home())
            return
        }
        wanted(intent)?.let { id ->
            if (!webAvailable) return
            // ten sam film nadal otwarty: gra dalej od miejsca zatrzymania; w innym razie strona otwiera go od nowa
            if (loaded && id == nowId && SecurityPolicy.main(web.url)) { web.onResume(); web.evaluateJavascript("!!document.querySelector('#player')&&(window.tvKey&&window.tvKey('play'),true)") { r -> if (r != "true" && webAvailable) web.loadUrl("$BASE?v=$id") } }
            else web.loadUrl("$BASE?v=$id")
            return
        }
        val q = SecurityPolicy.callback(intent.data, attempt) ?: return
        attempt = null
        if (loaded && SecurityPolicy.main(web.url)) deliver(q) else pendingAuth = Pair(q, System.currentTimeMillis())
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (webAvailable) web.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        when {
            webAvailable && full != null -> web.webChromeClient?.onHideCustomView()
            // telewizor: o tym, dokąd wrócić, decyduje strona (historia WebView potrafi pominąć ekrany i zamknąć program)
            webAvailable && isTv() && SecurityPolicy.main(web.url) -> web.evaluateJavascript("window.tvBack?window.tvBack():''") { r -> if (r == "false") finish() else if (r != "true") { if (web.canGoBack()) web.goBack() else finish() } }
            webAvailable && web.canGoBack() -> web.goBack()
            else -> @Suppress("DEPRECATION") super.onBackPressed()
        }
    }

    /** Obraz w obrazie: film gra dalej w małym oknie nad innymi aplikacjami. */
    private var watching = false
    private val keys by lazy { MediaKeys(this) { k -> pageKey(k) } }
    private val speech by lazy { Speech(this) { o ->
        if (webAvailable && SecurityPolicy.main(web.url)) web.evaluateJavascript("window.pakerSpeech&&window.pakerSpeech(" + o.toString().replace("\u2028", " ").replace("\u2029", " ") + ")", null)
    } }
    override fun onRequestPermissionsResult(code: Int, names: Array<out String>, granted: IntArray) {
        super.onRequestPermissionsResult(code, names, granted)
        if (code == Speech.PERMISSION) speech.permission(granted.firstOrNull() == android.content.pm.PackageManager.PERMISSION_GRANTED)
    }
    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(code, result, data)
        if (code == Speech.WINDOW) speech.result(result == RESULT_OK, data)
    }
    private fun pageKey(k: String) { if (webAvailable && SecurityPolicy.main(web.url)) web.evaluateJavascript("window.tvKey&&window.tvKey('$k')", null) }
    private var inPip = false
    private var visible = false
    private var nowId = ""
    /** Film wybrany w widżecie; „float” znaczy: po starcie schowaj się do małego okna nad ekranem głównym. */
    private var floating = false
    private fun wanted(i: Intent?): String? {
        val id = i?.getStringExtra("play")?.takeIf { Now.VIDEO_ID.matches(it) } ?: return null
        if (i.getBooleanExtra("back", false) && nowId.isNotEmpty()) return null
        floating = i.getBooleanExtra("float", false)
        return id
    }
    private fun floatNow() {
        floating = false
        enterPip()
        if (inPip) try { startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { /* brak ekranu głównego */ }
    }

    private fun enterPip() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || inPip) return
        try {
            val params = PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9)).build()
            inPip = true
            if (!enterPictureInPictureMode(params)) inPip = false
        } catch (e: Exception) { inPip = false }
    }

    /** Telewizor dostaje własny, prosty ekran. */
    private fun home() = if (isTv()) "$BASE?tv=1&v=2900" + (if (music) "&muzyka=1" else "") else BASE

    /** Druga ikona na telewizorze, „Cała Twoja Muzyka”: ten sam program, tylko zaczyna od muzyki (.MuzykaActivity w manifeście). */
    private var music = false
    private fun musicIcon(i: Intent?) = i?.component?.className?.endsWith(".MuzykaActivity") == true

    /** Przejście do innego ekranu tego programu to nie wyjście z niego: film nie ucieka wtedy do małego okna, tylko milknie. */
    private fun own(screen: Class<out Activity>) = Intent(this, screen).addFlags(Intent.FLAG_ACTIVITY_NO_USER_ACTION)

    /** Druga część programu (moduł muzyka): serwisy muzyczne, Audius i własne pliki. [what] to serwis albo „mine”. */
    private fun openMusic(what: String) {
        if (what.isNotEmpty() && !Regex("[a-z]{3,12}").matches(what)) return
        startActivity(own(io.github.jkusa87art.music.MainActivity::class.java).apply { if (what.isNotEmpty()) putExtra("open", what) })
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
            KeyEvent.KEYCODE_MEDIA_NEXT -> "next"
            KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "prev"
            else -> null
        }
        if (k != null && webAvailable) {
            if (event.action == KeyEvent.ACTION_DOWN && (event.repeatCount == 0 || k == "ff" || k == "rew")) { if (k == "next" || k == "prev") android.util.Log.i("PakerVideo", "Media key $k"); pageKey(k) }
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (webAvailable && watching && full == null) enterPip()
    }

    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        inPip = isInPictureInPictureMode
        if (webAvailable) web.evaluateJavascript("window.onPip&&window.onPip($isInPictureInPictureMode)", null)
    }

    override fun onStop() {
        super.onStop()
        visible = false; floating = false
        keys.off(); Now.detach(this, this)
        if (webAvailable) web.onPause() // zamknięcie okna obrazu w obrazie zatrzymuje film
    }

    override fun onPause() {
        super.onPause()
        if (webAvailable && !inPip) web.onPause()
    }

    override fun onStart() { super.onStart(); visible = true; if (gone) root.post { revive() } }

    override fun onResume() {
        super.onResume()
        if (webAvailable) web.onResume()
        SiteActivity.closed?.let { how -> SiteActivity.closed = null; if (webAvailable && (isTv() || how == "next" || how == "prev")) web.evaluateJavascript("window.siteBack&&siteBack('$how')", null) }
    }

    override fun onDestroy() {
        if (webAvailable && bridgeEnabled) WebViewCompat.removeWebMessageListener(web, "PakerNative")
        attempt = null; pendingAuth = null; pageGeneration++
        if (webAvailable) web.destroy()
        webAvailable = false
        keys.release(); speech.stop(); Now.detach(this, this)
        super.onDestroy()
    }

    /** Filmy z pamięci telefonu – bez internetu i bez logowania. */
    private fun openLocal() = startActivity(own(LocalActivity::class.java))

    private fun tr(id: Int): String = (texts ?: this).getString(id)

    private fun toast(msg: String) = runOnUiThread { Toast.makeText(this, msg, Toast.LENGTH_SHORT).show() }

    /** Kafelek na końcu filmu w odtwarzaczu YouTube to zwykły link: film otwiera się w programie, a na zewnątrz tylko to, czego program nie pokaże. */
    private fun fromPlayer(url: String) {
        if (!SecurityPolicy.site(url, "youtube") && SecurityPolicy.https(url)?.host != "youtu.be") { openExternal(url); return }
        web.evaluateJavascript("!!(window.ytLink&&window.ytLink(" + org.json.JSONObject.quote(url) + "))") { done ->
            android.util.Log.i("PakerVideo", "Player link in app: $done")
            if (done != "true" && !isDestroyed) openExternal(url)
        }
    }

    private fun openExternal(url: String) {
        val target = SecurityPolicy.https(url) ?: return
        runOnUiThread {
            if (target.host == "accounts.google.com" && target.path == "/o/oauth2/v2/auth") {
                val next = SecurityPolicy.start(url) ?: return@runOnUiThread
                attempt = next; pendingAuth = null
            }
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE))
            } catch (e: ActivityNotFoundException) {
                toast(tr(R.string.no_app))
            }
        }
    }

    /** Prosty filtr reklam: znane serwery reklamowe i adresy żądań reklamowych odtwarzacza YouTube. */
    private fun isAd(u: Uri): Boolean {
        if (u.scheme != "https" && u.scheme != "http") return false
        val host = u.host?.lowercase() ?: return false
        if (AD_HOSTS.any { host == it || host.endsWith(".$it") }) return true
        if (host == "youtube.com" || host.endsWith(".youtube.com") || host == "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com")) {
            val path = u.path ?: ""
            return AD_PATHS.any { path.contains(it) }
        }
        return false
    }

    private fun openInBrave(url: String) {
        if (!SecurityPolicy.main(url)) return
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

    /** Utwór w oficjalnej aplikacji YouTube Music (to ona decyduje, co gra przy zgaszonym ekranie); bez niej – Sklep Play. */
    private fun openYouTubeMusic(id: String) {
        if (!Now.VIDEO_ID.matches(id)) return
        runOnUiThread {
            val app = "com.google.android.apps.youtube.music"
            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://music.youtube.com/watch?v=$id")).setPackage(app)) }
            catch (e: ActivityNotFoundException) {
                try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$app"))) } catch (e2: ActivityNotFoundException) { openExternal("https://music.youtube.com/watch?v=$id") }
            }
        }
    }

    private fun dim(on: Boolean) {
        window.attributes = window.attributes.apply { screenBrightness = if (on) 0.01f else android.view.WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE }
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

    private fun installBridge() {
        // Older system WebViews fall back to the ordinary web version instead of exposing an unsafe legacy bridge.
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        val bridge = Bridge()
        val rules = setOf(SecurityPolicy.ORIGIN)
        WebViewCompat.addWebMessageListener(web, "PakerNative", rules) { _, message, origin, mainFrame, _ ->
            if (!mainFrame || origin.toString().trimEnd('/') != SecurityPolicy.ORIGIN || !SecurityPolicy.main(web.url)) return@addWebMessageListener
            val data = message.data ?: return@addWebMessageListener
            if (data.length > 32768) return@addWebMessageListener
            try {
                val o = JSONObject(data); val args = o.optJSONArray("args") ?: return@addWebMessageListener
                when (o.optString("method")) {
                    "openUrl" -> bridge.openUrl(args.getString(0))
                    "openInBrave" -> bridge.openInBrave(args.getString(0))
                    "enterPip" -> bridge.enterPip()
                    "setWatching" -> bridge.setWatching(args.getBoolean(0))
                    "setNow" -> bridge.setNow(args.getString(0), args.optString(1), args.optString(2))
                    "openYouTubeApp" -> bridge.openYouTubeApp(args.getString(0))
                    "openYouTubeMusic" -> bridge.openYouTubeMusic(args.getString(0))
                    "saver" -> bridge.saver(args.getBoolean(0))
                    "openCastSettings" -> bridge.openCastSettings()
                    "openSite" -> bridge.openSite(args.getString(0), args.getString(1))
                    "openYouTubePage" -> bridge.openYouTubePage(args.getString(0))
                    "setLang" -> bridge.setLang(args.getString(0))
                    "postForm" -> bridge.postForm(args.getString(0), args.getString(1), args.getString(2))
                    "copyText" -> bridge.copyText(args.getString(0))
                    "retry" -> bridge.retry()
                    "immersive" -> bridge.immersive(args.getBoolean(0))
                    "setTheme" -> bridge.setTheme(args.getBoolean(0))
                    "setConsent" -> bridge.setConsent(args.getString(0))
                    "openLocal" -> runOnUiThread { openLocal() }
                    "openMusicFiles" -> runOnUiThread { openMusic("mine") }
                    "openMusic" -> { val what = args.optString(0); runOnUiThread { openMusic(what) } }
                    "voice" -> { val go = args.getString(0) == "start"; val tag = args.optString(1); runOnUiThread { if (!isDestroyed) { if (go) speech.start(tag) else speech.stop() } } }
                    "share" -> bridge.share(args.getString(0), args.optString(1))
                }
            } catch (_: Exception) { /* invalid message */ }
        }
        bridgeEnabled = true
        // starsze WebView (częste na telewizorach) nie mają skryptu startowego: wtedy most składa sama strona z PakerNative
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
        val script = """
            (() => {
              if (window !== window.top || !['/wideo/','/wideo/index.html'].includes(location.pathname)) return;
              const call = (method, ...args) => window.PakerNative.postMessage(JSON.stringify({method,args}));
              const api = {isTv: () => ${isTv()}, tvPage: ${isTv()}, musicFiles: ${isTv()}};
              for (const m of ['openUrl','openInBrave','enterPip','setWatching','openYouTubeApp','openYouTubeMusic','saver','openCastSettings','openSite','openYouTubePage','setLang','postForm','copyText','retry','immersive','setTheme','setConsent','share','openLocal','setNow','voice','openMusicFiles','openMusic']) api[m] = (...args) => call(m,...args);
              Object.defineProperty(window,'PakerAndroid',{value:Object.freeze(api)});
            })();
        """.trimIndent()
        WebViewCompat.addDocumentStartJavaScript(web, script, rules)
    }

    /** Most JS → Android (window.PakerAndroid). */
    private inner class Bridge {
        fun openUrl(url: String) = openExternal(url)

        fun openInBrave(url: String) = this@MainActivity.openInBrave(url)

        fun isTv(): Boolean = this@MainActivity.isTv()

        fun enterPip() { runOnUiThread { this@MainActivity.enterPip() } }

        fun setWatching(on: Boolean) { watching = on; runOnUiThread { if (!isDestroyed) {
            keys.state(on)
            if (on && visible) Now.attach(this@MainActivity) { k -> pageKey(k) }
            Now.state(this@MainActivity, this@MainActivity, on)
            if (on && floating) root.postDelayed({ if (floating && visible && webAvailable) floatNow() }, 700)
        } } }

        /** [id] podaje strona od wersji yt38; bez niego widżet nie miałby czego wznowić. */
        fun setNow(title: String, channel: String, id: String) { runOnUiThread { if (!isDestroyed) {
            keys.now(title, channel)
            if (Now.VIDEO_ID.matches(id)) { nowId = id; if (visible && !this@MainActivity.isTv()) { Now.attach(this@MainActivity) { k -> pageKey(k) }; Now.show(this@MainActivity, this@MainActivity, Now.Item(Now.YOUTUBE, id, title, channel)) } }
        } } }

        fun openYouTubeApp(id: String) = this@MainActivity.openYouTubeApp(id)

        fun openYouTubeMusic(id: String) = this@MainActivity.openYouTubeMusic(id)

        /** Tryb oszczędny: najsłabsze podświetlenie tylko w tym oknie, bez pasków systemowych. Ekran podtrzymuje sam grający film. */
        fun saver(on: Boolean) { runOnUiThread { if (!isDestroyed && !this@MainActivity.isTv()) { dim(on); hideBars(on) } } }

        fun openCastSettings() = this@MainActivity.openCastSettings()

        fun openSite(url: String, id: String) {
            if (!SecurityPolicy.site(url, id)) return
            runOnUiThread { startActivity(own(SiteActivity::class.java).putExtra("url", url).putExtra("id", id)) }
        }

        /** Film, którego autor nie pozwala osadzać: zwykła strona YouTube w oknie programu. */
        fun openYouTubePage(id: String) {
            if (!Regex("[\\w-]{11}").matches(id)) return
            val url = if (isTv()) "https://www.youtube.com/watch?v=$id" else "https://m.youtube.com/watch?v=$id"
            // ustawienie „Napisy domyślnie włączone” z programu obowiązuje też na stronie YouTube
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                web.evaluateJavascript("(()=>{try{return (localStorage.getItem('paker-video-cc')==='true')+','+(parseInt(localStorage.getItem('paker-video-tvq'))||0)}catch(e){return 'false,0'}})()") { r ->
                    val set = (r ?: "").trim('"').split(',')
                    if (!isDestroyed) startActivity(own(SiteActivity::class.java).putExtra("url", url).putExtra("id", "youtube").putExtra("cc", set[0] == "true").putExtra("quality", set.getOrNull(1)?.toIntOrNull() ?: 0))
                }
            }
        }

        fun setLang(code: String) {
            if (!Regex("[a-z]{2}").matches(code)) return
            val cfg = Configuration(resources.configuration)
            cfg.setLocale(Locale.forLanguageTag(code))
            texts = createConfigurationContext(cfg)
            Local.prefs(this@MainActivity).edit().putString("lang", code).apply()
        }

        /** Żądanie POST (formularz) do Google – logowanie kodem na telewizorze; odpowiedź wraca do window.onNativePost. */
        fun postForm(id: String, url: String, body: String) {
            if (!SecurityPolicy.tokenEndpoint(url) || !Regex("[0-9a-f]{32}").matches(id) || body.length > 16384) return
            if (posts.incrementAndGet() > 4) { posts.decrementAndGet(); return }
            val gen = pageGeneration
            Thread {
                var code = 0
                var text = ""
                var connection: HttpURLConnection? = null
                try {
                    val c = URL(url).openConnection() as HttpURLConnection
                    connection = c
                    c.instanceFollowRedirects = false
                    c.requestMethod = "POST"
                    c.doOutput = true
                    c.connectTimeout = 15000
                    c.readTimeout = 15000
                    c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                    c.outputStream.use { it.write(body.toByteArray()) }
                    code = c.responseCode
                    val st = if (code in 200..299) c.inputStream else c.errorStream
                    text = st?.use { input ->
                        val out = java.io.ByteArrayOutputStream(); val buf = ByteArray(4096)
                        while (true) { val n = input.read(buf); if (n < 0) break; if (out.size() + n > 65536) throw java.io.IOException("response too large"); out.write(buf, 0, n) }
                        out.toString("UTF-8")
                    } ?: ""
                } catch (e: Exception) {
                    code = 0
                } finally { connection?.disconnect(); posts.decrementAndGet() }
                val js = "window.onNativePost&&window.onNativePost(" + org.json.JSONObject.quote(id) + "," + code + "," + org.json.JSONObject.quote(text) + ")"
                runOnUiThread { if (webAvailable && !isDestroyed && gen == pageGeneration && SecurityPolicy.main(web.url)) web.evaluateJavascript(js, null) }
            }.start()
        }

        fun copyText(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText(getString(R.string.app_name), text))
            }
        }

        /** Telefon bokiem w czasie filmu: bez pasków systemowych. Pełny ekran odtwarzacza steruje nimi sam. */
        /** Okna o plikach cookie w serwisach: reject, accept albo ask. */
        fun setConsent(mode: String) { if (mode in listOf("reject", "accept", "ask")) Local.prefs(this@MainActivity).edit().putString("consent", mode).apply() }

        fun immersive(on: Boolean) {
            runOnUiThread { if (webAvailable && full == null && !this@MainActivity.isTv()) hideBars(on) }
        }

        /** Paski systemowe w kolorze programu (jasny albo ciemny motyw). */
        @Suppress("DEPRECATION")
        fun setTheme(dark: Boolean) {
            Local.prefs(this@MainActivity).edit().putBoolean("dark", dark).apply()
            runOnUiThread {
                val color = Color.parseColor(if (dark) "#0F0F0F" else "#FFFFFF")
                if (Build.VERSION.SDK_INT >= 30) {
                    val mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                    window.insetsController?.setSystemBarsAppearance(if (dark) 0 else mask, mask)
                    window.statusBarColor = color
                    window.navigationBarColor = color
                } else if (dark) {
                    window.statusBarColor = color
                    window.navigationBarColor = color
                }
                if (webAvailable) web.setBackgroundColor(color)
            }
        }

        /** Systemowe „Udostępnij” – tylko link do filmu. */
        fun share(url: String, title: String) {
            if (!Regex("https://youtu\\.be/[A-Za-z0-9_-]{11}").matches(url)) return
            runOnUiThread {
                val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url).putExtra(Intent.EXTRA_SUBJECT, title.take(200))
                try { startActivity(Intent.createChooser(send, null)) } catch (e: Exception) { /* brak aplikacji */ }
            }
        }

        fun retry() {
            runOnUiThread { web.loadUrl(home()) }
        }
    }
}
