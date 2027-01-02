package io.github.jkusa87art.video

import android.app.Activity
import android.app.AlertDialog
import android.app.PictureInPictureParams
import android.app.UiModeManager
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.text.Html
import android.text.TextUtils
import android.util.Log
import android.util.Rational
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionParameters
import androidx.media3.common.VideoSize
import androidx.media3.common.text.Cue
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import androidx.media3.ui.SubtitleView
import java.util.Locale
import kotlin.concurrent.thread

/** Odtwarzacz filmów z urządzenia. Pamięta miejsce, w którym przerwano film, i gra w małym oknie po wyjściu z programu. */
class PlayerActivity : Activity() {
    private lateinit var view: PlayerView
    private lateinit var name: TextView
    private lateinit var bar: LinearLayout
    private lateinit var loop: Button
    private lateinit var words: SubtitleView
    private val clock = Handler(Looper.getMainLooper())
    private var lines: List<SubLine> = emptyList()
    private var shift = 0L
    private var line = ""
    private var resume = false // film grał, zanim otwarto okno wyboru napisów
    private var picking = false
    private var player: ExoPlayer? = null
    private var index = 0
    private var position = -1L // -1: weź zapamiętane miejsce
    private var playing = true
    private var pip = false
    private var visible = false
    private var sound: ExoPlayer? = null // odtwarzacz uruchomiony dla tego okna, także gdy gra już w tle

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Local.localized(base))

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun tv() = (getSystemService(Context.UI_MODE_SERVICE) as UiModeManager).currentModeType == Configuration.UI_MODE_TYPE_TELEVISION

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (intent.data?.scheme != "content") { finish(); return } // tylko pliki udostępnione przez system
        val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        view = PlayerView(this).apply { keepScreenOn = true; setShowSubtitleButton(true) }
        root.addView(view, FrameLayout.LayoutParams(-1, -1))
        name = TextView(this).apply {
            textSize = 16f; setTextColor(Color.WHITE); setPadding(dp(16), dp(14), dp(16), dp(14))
            maxLines = 1; ellipsize = TextUtils.TruncateAt.END; setShadowLayer(4f, 0f, 1f, Color.BLACK)
        }
        bar = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(0, 0, dp(12), 0) }
        bar.addView(name, LinearLayout.LayoutParams(0, -2, 1f))
        loop = button("A–B") { repeat() }.apply { contentDescription = getString(R.string.ab_title) }
        bar.addView(loop, LinearLayout.LayoutParams(-2, dp(40)).apply { marginEnd = dp(8) })
        if (Local.canPick(this, "*/*")) bar.addView(button(getString(R.string.subs_title)) { subtitles() }, LinearLayout.LayoutParams(-2, dp(40)))
        root.addView(bar, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))
        words = SubtitleView(this).apply { setUserDefaultStyle(); setUserDefaultTextSize() }
        view.overlayFrameLayout?.addView(words, FrameLayout.LayoutParams(-1, -1))
        view.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener { bar.visibility = if (it == View.VISIBLE && !pip) View.VISIBLE else View.GONE })
        setContentView(root)
        index = intent.getIntExtra("index", 0)
        savedInstanceState?.let { index = it.getInt("index"); position = it.getLong("position", -1L); playing = it.getBoolean("playing", true) }
        hideBars()
    }

    override fun onNewIntent(next: Intent) {
        super.onNewIntent(next)
        if (next.data?.scheme != "content" || !::view.isInitialized) return
        // powrót z widżetu albo powiadomienia do filmu, który to okno już pokazuje
        if (next.getBooleanExtra("back", false) && mine()) return
        leave(); Playback.stop(); setIntent(next); index = next.getIntExtra("index", 0); position = -1L; playing = true
        start()
    }

    override fun onStart() { super.onStart(); visible = true; if (::view.isInitialized && player == null) start() }

    override fun onStop() {
        super.onStop(); visible = false
        if (player == null) return
        if (!mine()) { leave(); return } // film przejęło już inne okno
        remember()
        // wygaszony ekran albo inny program na wierzchu: gra sam dźwięk; zamknięcie okna zatrzymuje film
        leave()
        if (isFinishing || tv()) Playback.stop() else if (Playback.hide(this)) position = -1L
    }

    override fun onDestroy() { if (isFinishing && mine()) Playback.stop(); super.onDestroy() }

    private fun mine() = sound != null && sound === Playback.player

    private fun remember() { player?.let { index = it.currentMediaItemIndex; position = it.currentPosition; playing = it.playWhenReady } }

    override fun onSaveInstanceState(out: Bundle) {
        super.onSaveInstanceState(out)
        remember()
        out.putInt("index", index); out.putLong("position", position); out.putBoolean("playing", playing)
    }

    private fun item(uri: Uri, title: String) = MediaItem.Builder().setUri(uri).setMediaId(uri.toString())
        .setMediaMetadata(MediaMetadata.Builder().setTitle(title).build()).build()

    private fun title(uri: Uri): String = try {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
    } catch (_: Exception) { null } ?: uri.lastPathSegment ?: ""

    private fun start() {
        val uri = intent.data ?: return
        val queue = Local.queue
        val list = if (intent.hasExtra("index") && queue.getOrNull(intent.getIntExtra("index", 0))?.uri == uri) queue.map { item(it.uri, it.name) }
        else listOf(item(uri, title(uri)))
        val now = Playback.player
        // film gra dalej w tle: okno tylko się do niego dołącza; gdy tło grało i skończyło, wraca zapamiętane miejsce
        val same = now != null && (sound === now || intent.getBooleanExtra("back", false)) && now.mediaItemCount == list.size && (0 until list.size).all { now.getMediaItemAt(it).mediaId == list[it].mediaId }
        index = (if (same) now!!.currentMediaItemIndex else index).coerceIn(0, list.size - 1)
        val p = if (same) now!! else Playback.open(this, list, index, position, playing)
        player = p; sound = p
        Playback.show(this)
        p.addListener(seen)
        view.player = p
        name.text = list[index].mediaMetadata.title
        turn(p.videoSize); paint(); load()
        if (p.isPlaying) PlayService.start(this)
    }

    private val seen = object : Player.Listener {
        override fun onMediaItemTransition(m: MediaItem?, reason: Int) { name.text = m?.mediaMetadata?.title ?: ""; paint(); load() }
        // wybór napisów zaszytych w filmie wyłącza własne do ponownego otwarcia filmu
        override fun onTrackSelectionParametersChanged(t: TrackSelectionParameters) { if (Playback.ownSubs && C.TRACK_TYPE_TEXT !in t.disabledTrackTypes) { Playback.ownSubs(false); drop() } }
        override fun onVideoSizeChanged(size: VideoSize) = turn(size)
        override fun onIsPlayingChanged(on: Boolean) { view.keepScreenOn = on }
        override fun onRenderedFirstFrame() { if (lines.isNotEmpty()) load() /* MicroDVD: teraz znana jest liczba klatek */; if (intent.getBooleanExtra("float", false)) { intent.removeExtra("float"); view.post { if (visible && shrink()) goHome() } } }
    }

    private fun turn(size: VideoSize) {
        if (size.width > 0 && !tv() && !pip && !intent.getBooleanExtra("float", false)) requestedOrientation = if (size.width > size.height) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_FULL_USER
    }

    fun failed() { Toast.makeText(this, R.string.local_error, Toast.LENGTH_LONG).show(); finish() }

    /** Odpina okno od odtwarzacza; sam odtwarzacz zostaje w [Playback]. */
    private fun leave() { val p = player ?: return; p.removeListener(seen); view.player = null; player = null; clock.removeCallbacks(tick) }

    /** Wstecz zawsze kończy film. Android 12 i nowszy, gdy okno jest jedyne (otwarte z widżetu), samo tylko by je schował, a dźwięk grałby dalej. */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = finish()

    override fun dispatchKeyEvent(event: KeyEvent): Boolean = ::view.isInitialized && view.dispatchKeyEvent(event) || super.dispatchKeyEvent(event)

    // ---- przyciski nad filmem
    private fun button(label: String, act: () -> Unit) = Button(this).apply {
        text = label; isAllCaps = false; textSize = 14f; minWidth = dp(52); minimumWidth = dp(52); minHeight = 0; minimumHeight = 0
        setPadding(dp(14), 0, dp(14), 0); stateListAnimator = null
        skin(this, false); setOnFocusChangeListener { _, f -> skin(this, isActivated, f); if (f) view.showController() }
        setOnClickListener { act(); view.showController() }
    }

    private fun skin(b: Button, on: Boolean, focus: Boolean = b.isFocused) {
        b.isActivated = on
        b.background = GradientDrawable().apply { cornerRadius = dp(20).toFloat(); setColor(Color.parseColor(if (on) "#FF7A1A" else "#B3272727")); if (focus) setStroke(dp(3), Color.WHITE) }
        b.setTextColor(Color.parseColor(if (on) "#0F0F0F" else "#FFFFFF"))
    }

    // ---- powtarzanie od A do B
    private fun repeat() {
        if (player == null) return
        Playback.repeat(); paint()
        val a = Local.time(maxOf(0, Playback.from))
        say(if (Playback.to >= 0) getString(R.string.ab_on, a, Local.time(Playback.to)) else if (Playback.from >= 0) getString(R.string.ab_start, a) else getString(R.string.ab_off))
    }

    private fun paint() { loop.text = if (Playback.from >= 0 && Playback.to < 0) "A–…" else "A–B"; skin(loop, Playback.from >= 0) }

    private fun say(s: String) = Toast.makeText(this, s, Toast.LENGTH_SHORT).show()

    // ---- własne napisy z pliku
    private val tick = object : Runnable {
        override fun run() {
            val p = player ?: return
            val now = Subs.at(lines, p.currentPosition - shift)
            if (now != line) { line = now; words.setCues(if (now.isEmpty()) emptyList() else listOf(Cue.Builder().setText(html(now)).build())) }
            clock.postDelayed(this, 80)
        }
    }

    @Suppress("DEPRECATION")
    private fun html(s: String): CharSequence { val t = s.replace("\n", "<br>"); return if (Build.VERSION.SDK_INT >= 24) Html.fromHtml(t, Html.FROM_HTML_MODE_COMPACT) else Html.fromHtml(t) }

    private fun film() = player?.currentMediaItem?.mediaId

    private fun drop() { lines = emptyList(); line = ""; clock.removeCallbacks(tick); words.setCues(emptyList()) }

    /** Wczytuje napisy zapamiętane przy tym filmie. */
    private fun load() {
        val id = film() ?: return
        val kept = OwnSubs.read(this, id)
        drop()
        if (kept != null) { lines = Subs.parse(kept, player?.videoFormat?.frameRate?.toDouble() ?: 0.0); shift = OwnSubs.shift(this, id) }
        Playback.ownSubs(lines.isNotEmpty())
        if (lines.isNotEmpty()) { Log.i("PakerVideo", "Own subtitles " + lines.size); clock.post(tick) }
    }

    private fun subtitles() {
        val id = film() ?: return
        if (OwnSubs.read(this, id) == null) { pick(); return }
        if (lines.isEmpty()) load() // wcześniej zastąpiły je napisy z filmu
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(12), dp(20), dp(4)) }
        val info = TextView(this).apply { textSize = 16f; setTextColor(Color.WHITE); gravity = Gravity.CENTER }
        fun show() { info.text = getString(R.string.subs_shift, String.format(Locale.getDefault(), "%+.1f", shift / 1000.0)) }
        fun move(by: Long) { shift += by; OwnSubs.shift(this, id, shift); show() }
        show()
        val row = LinearLayout(this).apply { gravity = Gravity.CENTER }
        for (by in longArrayOf(-500, 500)) row.addView(button(String.format(Locale.getDefault(), "%+.1f s", by / 1000.0)) { move(by) }, LinearLayout.LayoutParams(dp(104), dp(44)).apply { setMargins(dp(8), dp(12), dp(8), dp(8)) })
        box.addView(info); box.addView(row)
        AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert).setTitle(R.string.subs_title).setView(box)
            .setPositiveButton(android.R.string.ok, null)
            .setNeutralButton(R.string.subs_other) { _, _ -> pick() }
            .setNegativeButton(R.string.subs_remove) { _, _ -> OwnSubs.remove(this, id); load() }
            .setOnDismissListener { hideBars() }.show()
    }

    @Suppress("DEPRECATION")
    private fun pick() {
        val p = player ?: return
        resume = p.playWhenReady; picking = true; p.pause()
        try { startActivityForResult(Local.picker("*/*"), SUBS) }
        catch (_: Exception) { picking = false; p.playWhenReady = resume; Toast.makeText(this, R.string.no_app, Toast.LENGTH_SHORT).show() }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(code, result, data)
        if (code != SUBS) return
        picking = false
        val uri = data?.data; val id = film()
        if (resume) player?.playWhenReady = true
        resume = false
        if (result != RESULT_OK || uri == null || id == null) return
        val lang = resources.configuration.locales[0].language; val app = applicationContext
        thread {
            val text = try {
                app.contentResolver.openInputStream(uri)?.use { s ->
                    val out = java.io.ByteArrayOutputStream(); val part = ByteArray(65536)
                    while (out.size() <= Subs.LIMIT) { val n = s.read(part); if (n < 0) break; out.write(part, 0, n) }
                    if (out.size() > Subs.LIMIT) null else Subs.decode(out.toByteArray(), lang)
                }?.takeIf { Subs.parse(it, 25.0).isNotEmpty() }
            } catch (e: Exception) { Log.w("PakerVideo", "Subtitles unavailable", e); null }
            val saved = text != null && OwnSubs.write(app, id, text)
            runOnUiThread { if (!isDestroyed) { if (!saved) Toast.makeText(this, R.string.subs_bad, Toast.LENGTH_LONG).show() else if (film() == id) load() } }
        }
    }

    private companion object { const val SUBS = 3 }

    // ---- mały obraz po wyjściu z programu
    override fun onUserLeaveHint() { super.onUserLeaveHint(); if (!pip && !picking && player?.isPlaying == true) shrink() }

    private fun shrink(): Boolean {
        val p = player ?: return false
        if (Build.VERSION.SDK_INT < 26 || p.videoSize.width == 0) return false
        val r = (p.videoSize.width.toFloat() / p.videoSize.height).coerceIn(0.42f, 2.38f)
        return try { enterPictureInPictureMode(PictureInPictureParams.Builder().setAspectRatio(Rational((r * 1000).toInt(), 1000)).build()) } catch (_: Exception) { false /* brak obsługi */ }
    }

    /** Film włączony z widżetu: małe okno zostaje nad ekranem głównym, a nie nad programem. */
    private fun goHome() = try { startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { /* brak ekranu głównego */ }

    override fun onPictureInPictureModeChanged(on: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(on, newConfig)
        pip = on; view.useController = !on
        if (on) { bar.visibility = View.GONE; return }
        // okno zamknięte krzyżykiem (a nie powiększone): koniec, także dźwięku
        if (!visible) { if (mine()) Playback.stop(); return }
        hideBars(); player?.let { turn(it.videoSize) }
    }

    override fun onWindowFocusChanged(on: Boolean) { super.onWindowFocusChanged(on); if (on) hideBars() }

    @Suppress("DEPRECATION")
    private fun hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            val c = window.decorView.windowInsetsController ?: return
            c.hide(WindowInsets.Type.systemBars())
            c.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        } else window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
    }
}
