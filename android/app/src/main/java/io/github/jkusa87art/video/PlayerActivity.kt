package io.github.jkusa87art.video

import android.app.Activity
import android.app.PictureInPictureParams
import android.app.UiModeManager
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.text.TextUtils
import android.util.Rational
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView

/** Odtwarzacz filmów z urządzenia. Pamięta miejsce, w którym przerwano film, i gra w małym oknie po wyjściu z programu. */
class PlayerActivity : Activity() {
    private lateinit var view: PlayerView
    private lateinit var name: TextView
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
        root.addView(name, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))
        view.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener { name.visibility = if (it == View.VISIBLE && !pip) View.VISIBLE else View.GONE })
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
        turn(p.videoSize)
        if (p.isPlaying) PlayService.start(this)
    }

    private val seen = object : Player.Listener {
        override fun onMediaItemTransition(m: MediaItem?, reason: Int) { name.text = m?.mediaMetadata?.title ?: "" }
        override fun onVideoSizeChanged(size: VideoSize) = turn(size)
        override fun onIsPlayingChanged(on: Boolean) { view.keepScreenOn = on }
        override fun onRenderedFirstFrame() { if (intent.getBooleanExtra("float", false)) { intent.removeExtra("float"); view.post { if (visible && shrink()) goHome() } } }
    }

    private fun turn(size: VideoSize) {
        if (size.width > 0 && !tv() && !pip && !intent.getBooleanExtra("float", false)) requestedOrientation = if (size.width > size.height) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_FULL_USER
    }

    fun failed() { Toast.makeText(this, R.string.local_error, Toast.LENGTH_LONG).show(); finish() }

    /** Odpina okno od odtwarzacza; sam odtwarzacz zostaje w [Playback]. */
    private fun leave() { val p = player ?: return; p.removeListener(seen); view.player = null; player = null }

    /** Wstecz zawsze kończy film. Android 12 i nowszy, gdy okno jest jedyne (otwarte z widżetu), samo tylko by je schował, a dźwięk grałby dalej. */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = finish()

    override fun dispatchKeyEvent(event: KeyEvent): Boolean = ::view.isInitialized && view.dispatchKeyEvent(event) || super.dispatchKeyEvent(event)

    // ---- mały obraz po wyjściu z programu
    override fun onUserLeaveHint() { super.onUserLeaveHint(); if (!pip && player?.isPlaying == true) shrink() }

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
        if (on) { name.visibility = View.GONE; return }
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
