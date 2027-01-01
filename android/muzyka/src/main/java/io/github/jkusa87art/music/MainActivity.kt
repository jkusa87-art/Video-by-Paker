package io.github.jkusa87art.music

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.webkit.WebViewAssetLoader
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/** Cała Twoja Muzyka by Paker – ten sam interfejs co na komputerze (folder shared/), zapisany w programie. Gra MusicService. */
class MainActivity : Activity() {
    private companion object { const val HOST = "appassets.androidplatform.net"; const val PAGE = "https://$HOST/assets/muzyka/index.html"; const val OLD = "io.github.jkusa87art.music"; const val PERM = 1; const val PICK = 2; const val SAVE = 3 }

    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var site: SiteView? = null
    private val ui = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private var link: ListenableFuture<MediaController>? = null
    private var player: MediaController? = null
    private val waiting = ArrayList<(MediaController) -> Unit>()
    private var chooser: ValueCallback<Array<Uri>>? = null
    private var saving: String? = null
    private var asked = 0L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        volumeControlStream = android.media.AudioManager.STREAM_MUSIC
        root = FrameLayout(this)
        web = WebView(this)
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(PakerEdge.wrap(this, root))
        bars()
        val assets = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; allowFileAccess = false; allowContentAccess = false; setSupportMultipleWindows(false) }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, r: WebResourceRequest): WebResourceResponse? {
                val u = r.url; if (u.scheme != "https" || u.host != HOST) return null
                val p = u.path ?: ""
                val body = when {
                    p.startsWith("/assets/muzyka/cover/") -> Library.cover(this@MainActivity, p.substringAfterLast('/'))
                    p.startsWith("/assets/muzyka/track/") -> try { Library.uri(p.substringAfterLast('/'))?.let { contentResolver.openInputStream(it) } } catch (_: Exception) { null }
                    else -> return assets.shouldInterceptRequest(u)
                } ?: return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), java.io.ByteArrayInputStream(ByteArray(0)))
                return WebResourceResponse(if (p.contains("/cover/")) "image/jpeg" else "application/octet-stream", null, 200, "OK", mapOf("Cache-Control" to "max-age=3600"), body)
            }
            // system zamknął silnik strony (np. brak pamięci): otwórz okno od nowa, muzyka gra dalej w usłudze
            override fun onRenderProcessGone(view: WebView, d: android.webkit.RenderProcessGoneDetail): Boolean { android.util.Log.w("PakerMusic", "Renderer gone, crash=" + d.didCrash()); ui.post { if (!isDestroyed) recreate() }; return true }
            override fun shouldOverrideUrlLoading(view: WebView, r: WebResourceRequest): Boolean {
                if (r.url.toString().substringBefore('#') == PAGE) return false
                if (!r.isForMainFrame && r.url.scheme == "https" && r.url.host == "pakersoft.com") return false // instrukcja w ramce
                if (r.isForMainFrame && r.hasGesture()) open(r.url.toString())
                return true // w oknie zostaje tylko program
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            // bez domyślnego szarego obrazka ze strzałką w pustym filmie
            override fun getDefaultVideoPoster(): android.graphics.Bitmap = android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888)
            override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                chooser?.onReceiveValue(null); chooser = cb
                @Suppress("DEPRECATION")
                return try { startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK); true }
                catch (_: Exception) { chooser = null; false }
            }
        }
        web.addJavascriptInterface(Bridge(), "PakerNative") // w tym oknie działa tylko strona zapisana w programie
        web.loadUrl(PAGE + (wanted(intent)?.let { "#$it" } ?: ""))
        site = SiteView(this, root, web, { emit("svc", it.toString()) }) { open(it) }
    }

    /** Pilot telewizora: z brzegu strony serwisu strzałka wraca na przyciski programu. */
    override fun dispatchKeyEvent(e: android.view.KeyEvent): Boolean {
        if (site?.key(e) { k -> web.requestFocus(); web.evaluateJavascript("window.PakerPilot&&PakerPilot.move('$k')", null) } == true) return true
        return super.dispatchKeyEvent(e)
    }

    @Suppress("DEPRECATION")
    private fun bars() {
        val dark = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        val c = Color.parseColor(if (dark) "#141B2A" else "#FFFFFF")
        web.setBackgroundColor(Color.parseColor(if (dark) "#0B101B" else "#F6F7FA"))
        if (dark || Build.VERSION.SDK_INT >= 26) { window.statusBarColor = c; window.navigationBarColor = c }
        if (Build.VERSION.SDK_INT >= 26) window.decorView.systemUiVisibility = if (dark) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
    }
    override fun onConfigurationChanged(c: Configuration) { super.onConfigurationChanged(c); bars() }

    // ---- połączenie z odtwarzaczem
    override fun onStart() {
        super.onStart()
        site?.pause(false)
        val f = MediaController.Builder(this, SessionToken(this, ComponentName(this, MusicService::class.java))).buildAsync(); link = f
        f.addListener({
            val c = try { f.get() } catch (e: Exception) { if (link === f) android.util.Log.e("PakerMusic", "Player connection failed", e); return@addListener }
            if (link !== f) return@addListener
            player = c
            c.addListener(object : Player.Listener {
                override fun onEvents(p: Player, e: Player.Events) { state(e.contains(Player.EVENT_TIMELINE_CHANGED)) }
                override fun onPlayerError(e: PlaybackException) { emit("perr", "null") }
            })
            waiting.toList().also { waiting.clear() }.forEach { it(c) }
            state(true)
        }, mainExecutor())
        if (Library.songs.isNotEmpty() || Library.allowed(this)) load()
    }
    private fun mainExecutor() = java.util.concurrent.Executor { ui.post(it) }
    override fun onStop() { super.onStop(); site?.pause(true); link?.let { MediaController.releaseFuture(it) }; link = null; player = null }
    override fun onDestroy() { io.shutdown(); site?.destroy(); if (::web.isInitialized) web.destroy(); super.onDestroy() }
    override fun onNewIntent(intent: android.content.Intent) { super.onNewIntent(intent); setIntent(intent); wanted(intent)?.let { emit("open", JSONObject.quote(it)) } }

    /** Serwis wskazany przy filmach („YouTube Music” w menu serwisów) albo własne pliki („mine”). */
    private fun wanted(i: Intent?): String? = i?.getStringExtra("open")?.takeIf { Regex("[a-z]{3,12}").matches(it) }
    /** Powrót do filmów; muzyka z urządzenia i z Audius gra dalej. */
    private fun video() { try { startActivity(Intent().setClassName(packageName, "io.github.jkusa87art.video.MainActivity").putExtra("section", "video")) } catch (_: Exception) { moveTaskToBack(true) } }
    private fun with(f: (MediaController) -> Unit) { ui.post { player?.let(f) ?: waiting.add(f) } }

    private fun emit(name: String, json: String) = ui.post { if (!isDestroyed) web.evaluateJavascript("window.pakerNative&&window.pakerNative(${JSONObject.quote(name)},$json)", null) }
    private fun ids(p: Player) = (0 until p.mediaItemCount).map { p.getMediaItemAt(it).mediaId }
    private fun state(list: Boolean) {
        val p = player ?: return
        val o = JSONObject().put("i", if (p.mediaItemCount == 0) -1 else p.currentMediaItemIndex).put("playing", p.playWhenReady && p.playbackState != Player.STATE_ENDED && p.playbackState != Player.STATE_IDLE)
            .put("pos", p.currentPosition).put("dur", if (p.duration == C.TIME_UNSET) 0 else p.duration)
        format(p)?.let { o.put("fmt", it) }
        if (list) o.put("ids", JSONArray(ids(p)))
        emit("state", o.toString())
    }

    /** Format grającego utworu do pokazania przy tytule. */
    private fun format(p: Player): JSONObject? {
        val g = p.currentTracks.groups.firstOrNull { it.type == C.TRACK_TYPE_AUDIO && it.isSelected } ?: return null
        val f = (0 until g.length).firstOrNull { g.isTrackSelected(it) }?.let { g.getTrackFormat(it) } ?: return null
        val name = when (f.sampleMimeType) { "audio/flac" -> "FLAC"; "audio/alac" -> "ALAC"; "audio/raw" -> "WAV"; "audio/mpeg" -> "MP3"; "audio/mp4a-latm" -> "AAC"; "audio/opus" -> "Opus"; "audio/vorbis" -> "Ogg Vorbis"; else -> return null }
        val whole = name == "FLAC" || name == "ALAC" || name == "WAV"
        val bits = if (!whole) 0 else when (f.pcmEncoding) { C.ENCODING_PCM_8BIT -> 8; C.ENCODING_PCM_16BIT -> 16; C.ENCODING_PCM_24BIT -> 24; C.ENCODING_PCM_32BIT, C.ENCODING_PCM_FLOAT -> 32; else -> 0 }
        return JSONObject().put("codec", name).put("lossless", whole).put("bits", bits).put("rate", maxOf(0, f.sampleRate)).put("kbps", if (whole || f.bitrate <= 0) 0 else f.bitrate / 1000)
    }

    private fun load() { io.execute { val j = Library.read(applicationContext).toString(); emit("lib", j) } }

    private fun open(url: String) {
        val u = Uri.parse(url); if (u.scheme != "https") return
        try { startActivity(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (_: Exception) { Toast.makeText(this, u.host, Toast.LENGTH_SHORT).show() }
    }

    /** Polecenia z interfejsu. Wywoływane poza głównym wątkiem. */
    private inner class Bridge {
        /** „Aktualizuj” przy nowej wersji: Menedżer aplikacji Paker instaluje sam; bez niego program otwiera plik z wydania. */
        @JavascriptInterface fun openManager(): Boolean {
            val p = "io.github.jkusa87art.pakermenedzer"; val i = packageManager.getLaunchIntentForPackage(p) ?: packageManager.getLeanbackLaunchIntentForPackage(p) ?: return false
            runOnUiThread { try { startActivity(i) } catch (e: android.content.ActivityNotFoundException) { } }; return true
        }
        /** Tylko pliki i strona Paker: w tym oknie działa wyłącznie strona zapisana w programie. */
        @JavascriptInterface fun openUrl(url: String) {
            if (!url.startsWith("https://github.com/jkusa87-art/") && !url.startsWith("https://pakersoft.com/")) return
            runOnUiThread { try { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))) } catch (e: android.content.ActivityNotFoundException) { } }
        }
        /** Jeden program z filmami: powrót oraz wspólny język i wygląd. */
        @JavascriptInterface fun video() { ui.post { this@MainActivity.video() } }
        /** Listy, ulubione i ustawienia z osobnego programu Cała Twoja Muzyka (od 0.7.3), podpisanego tym samym kluczem. */
        @JavascriptInterface fun moved(): String = try {
            if (packageManager.checkSignatures(packageName, OLD) != android.content.pm.PackageManager.SIGNATURE_MATCH) "" else {
                val o = JSONObject(contentResolver.openInputStream(Uri.parse("content://$OLD.przenies/dane"))!!.use { it.readBytes() }.toString(Charsets.UTF_8))
                MusicService.takePlays(this@MainActivity, o.optString("plays")); o.getJSONObject("page").toString()
            }
        } catch (_: Exception) { "" } // brak starego programu albo jeszcze nie zapisał danych
        @JavascriptInterface fun shared(): String = getSharedPreferences("local", MODE_PRIVATE).let { s -> JSONObject().put("lang", s.getString("lang", "") ?: "").put("theme", if (!s.contains("dark")) "" else if (s.getBoolean("dark", true)) "dark" else "light").toString() }
        @JavascriptInterface fun version(): String = packageManager.getPackageInfo(packageName, 0).versionName ?: ""
        @JavascriptInterface fun allowed() = Library.allowed(this@MainActivity)
        @JavascriptInterface fun load() = this@MainActivity.load()
        @JavascriptInterface fun ask() { ui.post { asked = SystemClock.elapsedRealtime(); requestPermissions(arrayOf(Library.permission), PERM) } }
        @JavascriptInterface fun adblock() = AdFilter.on(this@MainActivity)
        @JavascriptInterface fun setAdblock(on: Boolean) { AdFilter.set(this@MainActivity, on); ui.post { site?.restart() } }
        @JavascriptInterface fun embeds(): String = JSONArray(SiteView.SITES.keys).toString()
        @JavascriptInterface fun svcOpen(id: String): Boolean { if (id !in SiteView.SITES) return false; ui.post { site?.open(id) }; return true }
        @JavascriptInterface fun svcPlace(x: Double, y: Double, w: Double, h: Double) { ui.post { site?.place(x.toInt(), y.toInt(), w.toInt(), h.toInt()) } }
        @JavascriptInterface fun svcFocus() { ui.post { site?.focus() } }
        @JavascriptInterface fun svcNav(a: String) { ui.post { site?.nav(a) } }
        @JavascriptInterface fun svcClear(id: String) { ui.post { site?.clear(id) } }
        @JavascriptInterface fun open(url: String) { ui.post { this@MainActivity.open(url) } }

        private fun list(json: String) = JSONArray(json).let { a -> (0 until a.length()).map { a.getString(it) } }
        private fun items(l: List<String>) = l.map { MediaItem.Builder().setMediaId(it).build() }
        private fun mode(r: Int) = when (r) { 1 -> Player.REPEAT_MODE_ALL; 2 -> Player.REPEAT_MODE_ONE; else -> Player.REPEAT_MODE_OFF }

        /** Opisy utworów z Audius do powiadomienia i ekranu blokady. */
        @JavascriptInterface fun net(json: String) = Library.remember(json)
        @JavascriptInterface fun play(json: String, at: Int, repeat: Int) { val l = list(json); if (at !in l.indices) return
            with { p -> if (ids(p) == l) p.seekToDefaultPosition(at) else p.setMediaItems(items(l), at, 0L); p.repeatMode = mode(repeat); p.prepare(); p.play() } }
        /** Nowa kolejność (losowo) bez przerywania bieżącego utworu. */
        @JavascriptInterface fun queue(json: String, at: Int) { val l = list(json); if (at !in l.indices) return
            with { p ->
                if (p.currentMediaItem?.mediaId != l[at]) return@with
                val i = p.currentMediaItemIndex
                if (i + 1 < p.mediaItemCount) p.removeMediaItems(i + 1, p.mediaItemCount); if (i > 0) p.removeMediaItems(0, i)
                if (at + 1 < l.size) p.addMediaItems(items(l.subList(at + 1, l.size))); if (at > 0) p.addMediaItems(0, items(l.subList(0, at)))
            } }
        @JavascriptInterface fun resume() = with { p -> if (p.playbackState == Player.STATE_ENDED) p.seekToDefaultPosition(0); if (p.playbackState == Player.STATE_IDLE) p.prepare(); p.play() }
        @JavascriptInterface fun pause() = with { it.pause() }
        @JavascriptInterface fun seek(ms: Int) = with { it.seekTo(ms.toLong()) }
        @JavascriptInterface fun repeat(r: Int) = with { it.repeatMode = mode(r) }
        @JavascriptInterface fun eq(json: String) { ui.post { MusicService.equalizer(this@MainActivity, json) } }
        @JavascriptInterface fun fx(rate: Double, keep: Boolean, hall: Double, night: Boolean) { ui.post { MusicService.effects(this@MainActivity, rate.toFloat(), keep, hall.toFloat(), night) } }
        @JavascriptInterface fun plays(): String = MusicService.plays(this@MainActivity)
        @JavascriptInterface fun sleep(min: Int) { ui.post { MusicService.sleep(min) } }
        @JavascriptInterface fun state() { ui.post { this@MainActivity.state(true) } }
        @JavascriptInterface fun save(name: String, text: String) { ui.post {
            saving = text
            @Suppress("DEPRECATION")
            try { startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/x-mpegurl").putExtra(Intent.EXTRA_TITLE, name), SAVE) } catch (_: Exception) { saving = null }
        } }
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, permissions, results)
        if (code != PERM) return
        // system odmówił od razu, bez okna: zgodę można już włączyć tylko w ustawieniach aplikacji
        if (!Library.allowed(this) && SystemClock.elapsedRealtime() - asked < 600 && !shouldShowRequestPermissionRationale(Library.permission))
            try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) } catch (_: Exception) { /* brak ekranu */ }
        load()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(code, result, data)
        val u = data?.data?.takeIf { result == RESULT_OK }
        if (code == PICK) { chooser?.onReceiveValue(if (u == null) null else arrayOf(u)); chooser = null }
        if (code == SAVE) { val t = saving; saving = null; if (u != null && t != null) io.execute { try { contentResolver.openOutputStream(u, "wt")?.use { it.write(t.toByteArray()) } } catch (_: Exception) { /* brak zapisu */ } } }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (site?.leaveFull() == true) return
        web.evaluateJavascript("!!(window.pakerBack&&window.pakerBack())") { if (it != "true") video() } }
}
