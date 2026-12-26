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
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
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
    private var keys: MediaKeys? = null
    private fun mediaKey(k: String) { val p = player ?: return; when (k) { "next" -> p.seekToNextMediaItem(); "prev" -> p.seekToPrevious(); "pause" -> p.pause(); else -> p.play() } }

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Local.localized(base))

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun marks() = getSharedPreferences("positions", Context.MODE_PRIVATE)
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
        release(); setIntent(next); index = next.getIntExtra("index", 0); position = -1L; playing = true
        start()
    }

    override fun onStart() { super.onStart(); if (::view.isInitialized && player == null) start() }
    override fun onStop() { super.onStop(); release() }

    override fun onSaveInstanceState(out: Bundle) {
        super.onSaveInstanceState(out)
        player?.let { index = it.currentMediaItemIndex; position = it.currentPosition; playing = it.playWhenReady }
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
        index = index.coerceIn(0, list.size - 1)
        val p = ExoPlayer.Builder(this)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
            .setHandleAudioBecomingNoisy(true).build()
        player = p
        keys = MediaKeys(this) { mediaKey(it) }
        p.addListener(object : Player.Listener {
            override fun onMediaItemTransition(m: MediaItem?, reason: Int) { name.text = m?.mediaMetadata?.title ?: ""; keys?.now(name.text.toString(), "") }
            override fun onPositionDiscontinuity(old: Player.PositionInfo, new: Player.PositionInfo, reason: Int) {
                if (old.mediaItemIndex != new.mediaItemIndex) old.mediaItem?.let { mark(it.mediaId, if (reason == Player.DISCONTINUITY_REASON_AUTO_TRANSITION) 0 else old.positionMs, C.TIME_UNSET) }
            }
            override fun onVideoSizeChanged(size: VideoSize) {
                if (size.width > 0 && !tv()) requestedOrientation = if (size.width > size.height) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_FULL_USER
            }
            override fun onIsPlayingChanged(on: Boolean) { view.keepScreenOn = on; keys?.state(on); if (on) android.util.Log.i("PakerVideo", "Local video playing") }
            override fun onPlayerError(error: PlaybackException) {
                android.util.Log.w("PakerVideo", "Local video error " + error.errorCodeName)
                Toast.makeText(this@PlayerActivity, R.string.local_error, Toast.LENGTH_LONG).show()
                finish()
            }
        })
        view.player = p
        name.text = list[index].mediaMetadata.title
        p.setMediaItems(list, index, if (position >= 0) position else marks().getLong(list[index].mediaId, 0L))
        p.playWhenReady = playing
        p.prepare()
    }

    /** Zapamiętuje miejsce; początek i ostatnie sekundy filmu znaczą „od nowa”. */
    private fun mark(id: String, at: Long, length: Long) {
        val m = marks(); val e = m.edit()
        if (m.all.size > 500) e.clear()
        if (at < 10_000 || length != C.TIME_UNSET && at > length - 15_000) e.remove(id) else e.putLong(id, at)
        e.apply()
    }

    private fun release() {
        val p = player ?: return; keys?.release(); keys = null
        index = p.currentMediaItemIndex; position = p.currentPosition; playing = p.playWhenReady
        p.currentMediaItem?.let { mark(it.mediaId, p.currentPosition, p.duration) }
        view.player = null; player = null
        p.release()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean = ::view.isInitialized && view.dispatchKeyEvent(event) || super.dispatchKeyEvent(event)

    // ---- mały obraz po wyjściu z programu
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        val p = player ?: return
        if (Build.VERSION.SDK_INT < 26 || !p.isPlaying || p.videoSize.width == 0) return
        val r = (p.videoSize.width.toFloat() / p.videoSize.height).coerceIn(0.42f, 2.38f)
        try { enterPictureInPictureMode(PictureInPictureParams.Builder().setAspectRatio(Rational((r * 1000).toInt(), 1000)).build()) } catch (_: Exception) { /* brak obsługi */ }
    }

    override fun onPictureInPictureModeChanged(on: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(on, newConfig)
        pip = on; view.useController = !on
        if (on) name.visibility = View.GONE else hideBars()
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
