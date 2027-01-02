package io.github.jkusa87art.video

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView

/** Okno serwisu (Twitch, Vimeo, Disney+…) z własnym logowaniem. Cały ruch zostaje w tym oknie, bez mostu do programu.
 *  Na górze jest stały pasek z powrotem, bo na wielu ekranach (np. w samochodzie) nie ma systemowego „wstecz”. */
class SiteActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var bar: View? = null
    private var custom: View? = null
    /** Film z YouTube na telewizorze: sam obraz na całym ekranie, sterowany pilotem (assets/youtube-tv.js). */
    private var film = false
    private var cover: View? = null
    private val opened = System.currentTimeMillis()
    private fun uncover() { cover?.let { root.removeView(it) }; cover = null }
    private val tick = object : Runnable { override fun run() {
        if (isFinishing || isDestroyed) return
        web.evaluateJavascript("window.pakerFilm?pakerFilm('tick'):''") { r ->
            if (isFinishing || isDestroyed) return@evaluateJavascript
            if (r == "\"ended\"") { closed = "ended"; finish() } else if (r == "\"on\"") uncover() else if (cover != null && System.currentTimeMillis() - opened > 20000) {
                // film nie ruszył (np. YouTube prosi o zalogowanie): zostaje zwykła strona sterowana pilotem
                film = false; if (tv) cursor.show(); uncover(); web.removeCallbacks(this); web.setBackgroundColor(Color.WHITE); web.reload(); web.requestFocus(); showBar()
            }
        }
        if (!film) return
        web.postDelayed(this, 1000)
    } }
    /** Film z YouTube otwarty w tym oknie: następny i poprzedni wracają do programu, który włącza kolejny film. */
    private var keys: MediaKeys? = null
    private fun mediaKey(k: String) {
        if (k == "next" || k == "prev") { closed = k; finish(); return }
        if (!::web.isInitialized) return
        if (film) web.evaluateJavascript("window.pakerFilm&&pakerFilm('ok')", null)
        else web.evaluateJavascript("(()=>{const v=document.querySelector('video');if(v)v." + (if (k == "pause") "pause" else "play") + "()})()", null)
    }
    private fun filmScript(view: WebView) { try { view.evaluateJavascript("window.pakerCc=" + intent.getBooleanExtra("cc", false) + ";window.pakerQ=" + intent.getIntExtra("quality", 0) + ";" + assets.open("youtube-tv.js").use { it.readBytes().toString(Charsets.UTF_8) }, null) } catch (_: Exception) { /* zwykła strona */ } }

    companion object {
        /** Jak skończył się film z YouTube na telewizorze: „ended” albo „back”. */
        var closed: String? = null
        private val NAMES = mapOf("twitch" to "Twitch", "vimeo" to "Vimeo", "dailymotion" to "Dailymotion", "peertube" to "PeerTube", "archive" to "Archive.org", "tvp" to "TVP VOD",
            "cda" to "CDA", "player" to "Player.pl", "netflix" to "Netflix", "hbomax" to "HBO Max", "disney" to "Disney+", "prime" to "Prime Video", "youtube" to "YouTube")
        /** Oficjalne aplikacje: gdy są zainstalowane, na pasku jest skrót do nich. */
        private val APPS = mapOf("netflix" to "com.netflix.mediaclient", "disney" to "com.disney.disneyplus", "hbomax" to "com.wbd.stream", "prime" to "com.amazon.avod.thirdpartyclient",
            "twitch" to "tv.twitch.android.app", "vimeo" to "com.vimeo.android.videoapp", "dailymotion" to "com.dailymotion.dailymotion")
        private const val ORANGE = 0xFFFF7A1A.toInt()
    }

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Local.localized(base))

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun button(label: String, main: Boolean, action: () -> Unit) = TextView(this).apply {
        text = label; textSize = 15f; gravity = Gravity.CENTER; setTextColor(if (main) 0xFF1B1206.toInt() else Color.WHITE); setTypeface(typeface, android.graphics.Typeface.BOLD)
        val shape = GradientDrawable().apply { cornerRadius = dp(20).toFloat(); setColor(if (main) ORANGE else 0x29FFFFFF) }
        val focus = GradientDrawable().apply { cornerRadius = dp(20).toFloat(); setColor(if (main) ORANGE else 0x29FFFFFF); setStroke(dp(2), Color.WHITE) }
        background = android.graphics.drawable.StateListDrawable().apply { addState(intArrayOf(android.R.attr.state_focused), focus); addState(intArrayOf(), shape) }
        setPadding(dp(16), 0, dp(16), 0); minHeight = dp(40); maxLines = 1; isClickable = true; isFocusable = true; setOnClickListener { action() }
    }
    @Suppress("DEPRECATION")
    private fun back() = onBackPressed()
    private fun app(id: String): Intent? = APPS[id]?.let { packageManager.getLaunchIntentForPackage(it) }
    private fun launch(i: Intent) { try { startActivity(i) } catch (_: Exception) { android.widget.Toast.makeText(this, R.string.no_app, android.widget.Toast.LENGTH_LONG).show() } }

    /** Przyciski nad stroną: znikają po chwili, a dotknięcie ekranu (albo klawisz pilota) pokazuje je znowu, także na pełnym ekranie. */
    private fun topBar(id: String): View = LinearLayout(this).apply {
        gravity = Gravity.CENTER_VERTICAL; setPadding(dp(6), dp(6), dp(6), dp(6))
        background = GradientDrawable().apply { cornerRadius = dp(27).toFloat(); setColor(0xD9101318.toInt()) }
        val row = { LinearLayout.LayoutParams(-2, dp(42)) }
        addView(button("←  " + getString(R.string.local_back), true) { back() }, row().apply { rightMargin = dp(8) })
        app(id)?.let { i -> addView(button(getString(R.string.site_app), false) { launch(i) }, row().apply { rightMargin = dp(8) }) }
        addView(button("✕  " + getString(R.string.site_close), false) { finish() }, row())
    }
    /** Telewizor bez dotyku: po stronie chodzi się kulką jak w Przeglądarce by Paker. Tablet i radio w samochodzie mają dotyk, więc tam kulki nie ma. */
    private val tv by lazy { PakerCursor.tv(this) }
    private val cursor by lazy { PakerCursor(this) }
    /** Kulka działa na stronach serwisów; film z YouTube ma własne sterowanie, a Netflix pokazuje tylko przyciski. */
    private val ball get() = tv && !film && ::web.isInitialized
    private var stay = false
    private val hide = Runnable { bar?.let { v -> if (v.hasFocus()) showBar() else if (!stay) v.animate().alpha(0f).setDuration(250).withEndAction { v.visibility = View.GONE }.start() } }
    private fun showBar() {
        val v = bar ?: return
        v.removeCallbacks(hide); v.animate().cancel(); v.alpha = 1f; v.visibility = View.VISIBLE; v.bringToFront()
        if (!stay) v.postDelayed(hide, 4000)
    }
    override fun dispatchTouchEvent(e: android.view.MotionEvent): Boolean { if (!ball && e.actionMasked == android.view.MotionEvent.ACTION_DOWN) showBar(); return super.dispatchTouchEvent(e) }
    /** Pilot: strzałki chodzą po przyciskach strony, a z jej górnego brzegu przechodzą na pasek z powrotem. */
    private fun pilot(view: WebView) { try { view.evaluateJavascript("window.PakerPilotSite=1;" + assets.open("paker-pilot.js").use { it.readBytes().toString(Charsets.UTF_8) }, null) } catch (_: Exception) { /* bez pilota */ } }
    override fun dispatchKeyEvent(e: android.view.KeyEvent): Boolean {
        val down = e.action == android.view.KeyEvent.ACTION_DOWN
        if (keys != null) { val k = MediaKeys.of(e.keyCode); if (k == "next" || k == "prev") { if (down && e.repeatCount == 0) mediaKey(k); return true } }
        if (film && ::web.isInitialized) when (e.keyCode) {
            android.view.KeyEvent.KEYCODE_DPAD_CENTER, android.view.KeyEvent.KEYCODE_ENTER, android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, android.view.KeyEvent.KEYCODE_MEDIA_PLAY, android.view.KeyEvent.KEYCODE_MEDIA_PAUSE -> { if (down && e.repeatCount == 0) web.evaluateJavascript("window.pakerFilm&&pakerFilm('ok')", null); return true }
            android.view.KeyEvent.KEYCODE_DPAD_LEFT, android.view.KeyEvent.KEYCODE_MEDIA_REWIND -> { if (down) web.evaluateJavascript("window.pakerFilm&&pakerFilm('left')", null); return true }
            android.view.KeyEvent.KEYCODE_DPAD_RIGHT, android.view.KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> { if (down) web.evaluateJavascript("window.pakerFilm&&pakerFilm('right')", null); return true }
            android.view.KeyEvent.KEYCODE_DPAD_UP, android.view.KeyEvent.KEYCODE_DPAD_DOWN -> { if (down) web.evaluateJavascript("window.pakerFilm&&pakerFilm('show')", null); return true }
        }
        if (ball) {
            // Menu pokazuje przyciski „Wróć” i „Zamknij” (poza tym nie zasłaniają strony), przytrzymane Wstecz zamyka serwis
            if (e.keyCode == android.view.KeyEvent.KEYCODE_MENU) { if (down) showBar(); return true }
            if (e.keyCode == android.view.KeyEvent.KEYCODE_BACK && down && e.isLongPress) { finish(); return true }
            if (cursor.page(e, web)) return true
            return super.dispatchKeyEvent(e)
        }
        if (down && !film && e.keyCode != android.view.KeyEvent.KEYCODE_BACK) showBar()
        if (down && custom == null && ::web.isInitialized) {
            if (e.keyCode == android.view.KeyEvent.KEYCODE_MENU) { (bar as? ViewGroup)?.getChildAt(0)?.requestFocus(); return true }
            if (e.keyCode == android.view.KeyEvent.KEYCODE_DPAD_DOWN && bar?.hasFocus() == true) { web.requestFocus(); return true }
            if (e.keyCode == android.view.KeyEvent.KEYCODE_DPAD_UP && web.hasFocus()) {
                web.evaluateJavascript("window.PakerPilot?PakerPilot.move('ArrowUp'):null") { r -> if (r == "false") (bar as? ViewGroup)?.getChildAt(0)?.requestFocus() else if (r != "true") web.dispatchKeyEvent(e) }
                return true
            }
        }
        return super.dispatchKeyEvent(e)
    }

    /** Okna o plikach cookie: domyślnie odrzucane są zbędne; „Akceptuj wszystkie” działa tylko po wybraniu w ustawieniach. */
    private fun consent(view: WebView, id: String) {
        val mode = Local.prefs(this).getString("consent", "reject")
        if (mode != "reject" && mode != "accept" || !SecurityPolicy.site(view.url ?: "", id)) return
        try { view.evaluateJavascript(assets.open("consent.js").use { it.readBytes().toString(Charsets.UTF_8) }.replace("__MODE__", mode), null) } catch (_: Exception) { /* bez pomocy przy zgodach */ }
    }

    /** Netflix nie wyświetla się w oknach innych programów, więc zamiast jego błędu jest wyjaśnienie i wejście do oficjalnej aplikacji. */
    private fun onlyApp(id: String): View = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding(dp(24), dp(8), dp(24), dp(16))
        val name = NAMES[id] ?: ""; val i = app(id)
        addView(TextView(this@SiteActivity).apply { text = getString(R.string.site_only_app, name); textSize = 22f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; setTypeface(typeface, android.graphics.Typeface.BOLD) })
        addView(TextView(this@SiteActivity).apply { text = getString(if (i != null) R.string.site_only_open else R.string.site_only_get, name); textSize = 16f; setTextColor(0xFFC9CFDB.toInt()); gravity = Gravity.CENTER; setPadding(0, dp(10), 0, dp(18)) }, LinearLayout.LayoutParams(minOf(dp(560), resources.displayMetrics.widthPixels - dp(48)), -2))
        addView(button(if (i != null) getString(R.string.site_open, name) else getString(R.string.site_get), true) {
            launch(app(id) ?: Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + APPS[id])))
        }, LinearLayout.LayoutParams(-2, dp(46)))
    }
    private var customCb: WebChromeClient.CustomViewCallback? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val url = intent.getStringExtra("url") ?: ""
        val id = intent.getStringExtra("id") ?: ""
        if (!SecurityPolicy.site(url, id)) { finish(); return }
        root = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#0f1420")) }
        val top = topBar(id); bar = top
        setContentView(root)
        window.statusBarColor = Color.parseColor("#0F0F0F")
        val at = FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.START).apply { setMargins(dp(10), dp(8), dp(10), 0) }
        if (id == "netflix") { stay = true; root.addView(onlyApp(id), FrameLayout.LayoutParams(-1, -1)); root.addView(top, at); return }
        web = WebView(this)
        root.addView(web, FrameLayout.LayoutParams(-1, -1))
        root.addView(top, at); film = id == "youtube" && Regex("[?&]v=[\\w-]{11}").containsMatchIn(url) && packageManager.hasSystemFeature("android.software.leanback")
        if (film) { closed = "back"; web.setBackgroundColor(Color.BLACK); cover = FrameLayout(this).apply { setBackgroundColor(Color.BLACK); addView(android.widget.ProgressBar(this@SiteActivity), FrameLayout.LayoutParams(dp(48), dp(48), Gravity.CENTER)) }; root.addView(cover, FrameLayout.LayoutParams(-1, -1)); top.visibility = View.GONE; window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); web.postDelayed(tick, 1500) } else { showBar(); if (tv) cursor.show() }
        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)
        web.webViewClient = object : WebViewClient() {
            // bez tego brak pamięci na silnik strony zamykał cały program, razem z muzyką w tle
            override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                android.util.Log.w("PakerVideo", "Site renderer stopped, crash=" + detail.didCrash())
                view.removeCallbacks(tick); root.removeView(view); film = false
                if (detail.didCrash()) finish() else { gone = true; if (visible) root.post { revive() } }
                return true
            }
            override fun onPageFinished(view: WebView, url: String) { consent(view, id); if (film) filmScript(view) else if (!tv) pilot(view) }
            // Tylko HTTPS danego dostawcy zostaje w oknie; inne domeny otwierane przez użytkownika trafiają do przeglądarki.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (!request.isForMainFrame) return u.scheme != "https"
                if (SecurityPolicy.site(u.toString(), id)) return false
                if (request.hasGesture() && SecurityPolicy.https(u.toString()) != null) {
                    try { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, u).addCategory(android.content.Intent.CATEGORY_BROWSABLE)) } catch (_: Exception) {}
                }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            // zanim film ruszy: czarno, a nie szary obrazek ze strzałką, który WebView wstawia w pusty odtwarzacz
            override fun getDefaultVideoPoster(): android.graphics.Bitmap = android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.BLACK) }
            // filmy z zabezpieczeniem (Disney+, HBO Max…): zgoda tylko na odtwarzanie, i tylko dla stron tego serwisu
            override fun onPermissionRequest(request: PermissionRequest) {
                val ok = SecurityPolicy.site(request.origin.toString(), id) && request.resources.contains(PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID)
                if (ok) request.grant(arrayOf(PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID)) else request.deny()
            }
            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                if (custom != null) { callback.onCustomViewHidden(); return }
                custom = view; customCb = callback
                root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                web.visibility = View.GONE; if (ball) { cursor.film = true; view.requestFocus() } else showBar()
                window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            }
            override fun onHideCustomView() {
                custom?.let { root.removeView(it) }
                custom = null
                customCb?.onCustomViewHidden(); customCb = null
                web.visibility = View.VISIBLE; if (ball) { cursor.film = false; web.requestFocus() } else showBar()
                window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
            }
        }
        if (id == "youtube") keys = MediaKeys(this) { mediaKey(it) }
        if (film) Codecs.install(web)
        web.loadUrl(url)
        if (ball) { showBar(); web.requestFocus(); cursor.show() }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        when {
            film || closed == "back" && custom == null -> finish()
            custom != null -> (web.webChromeClient as WebChromeClient).onHideCustomView()
            ::web.isInitialized && web.canGoBack() -> web.goBack()
            else -> @Suppress("DEPRECATION") super.onBackPressed()
        }
    }

    private var gone = false
    private var visible = false
    private fun revive() { if (gone && !isFinishing && !isDestroyed) { gone = false; recreate() } }

    /** YouTube poza ekranem milknie (zasady YouTube nie pozwalają grać w tle); pozostałe serwisy bez zmian. */
    override fun onStart() { super.onStart(); visible = true; if (gone) { root.post { revive() }; return }; if (keys != null) web.onResume(); keys?.state(true) }
    override fun onStop() { visible = false; if (keys != null && !gone) web.onPause(); keys?.off(); super.onStop() }

    override fun onDestroy() {
        keys?.release(); keys = null
        CookieManager.getInstance().flush()
        bar?.removeCallbacks(hide)
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }
}
