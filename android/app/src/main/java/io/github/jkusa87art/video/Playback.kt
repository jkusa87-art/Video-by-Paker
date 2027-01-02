package io.github.jkusa87art.video

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer

/** Odtwarzacz plików z urządzenia, niezależny od okna: przy wygaszonym ekranie gra sam dźwięk, a obraz nie jest dekodowany (oszczędza baterię). */
internal object Playback {
    private const val PAUSE_LIMIT = 10 * 60 * 1000L // wstrzymany w tle nie trzyma usługi bez końca
    private val main = Handler(Looper.getMainLooper())
    private lateinit var app: Context
    private var keys: MediaKeys? = null
    var player: ExoPlayer? = null
        private set
    /** Okno pokazujące ten film; null, gdy gra sam dźwięk. */
    var window: PlayerActivity? = null
        private set
    val token get() = keys?.token

    fun marks(c: Context) = c.getSharedPreferences("positions", Context.MODE_PRIVATE)

    fun open(c: Context, list: List<MediaItem>, index: Int, position: Long, play: Boolean): ExoPlayer {
        stop()
        app = c.applicationContext
        val p = ExoPlayer.Builder(app)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
            .setHandleAudioBecomingNoisy(true).setWakeMode(C.WAKE_MODE_LOCAL).build()
        player = p
        keys = MediaKeys(app) { key(it) }
        Now.attach(this) { key(it) }
        p.addListener(object : Player.Listener {
            override fun onMediaItemTransition(m: MediaItem?, reason: Int) { if (player === p) { single(); told(m) } }
            override fun onPositionDiscontinuity(old: Player.PositionInfo, new: Player.PositionInfo, reason: Int) {
                if (old.mediaItemIndex != new.mediaItemIndex) old.mediaItem?.let { mark(it.mediaId, if (reason == Player.DISCONTINUITY_REASON_AUTO_TRANSITION) 0 else old.positionMs, C.TIME_UNSET) }
            }
            override fun onIsPlayingChanged(on: Boolean) {
                if (player !== p) return
                keys?.state(on); Now.state(app, this@Playback, on)
                if (on) { Log.i("PakerVideo", "Local video playing"); main.removeCallbacks(idle); if (window != null) PlayService.start(app) }
                else if (window == null) { main.removeCallbacks(idle); main.postDelayed(idle, PAUSE_LIMIT) }
                PlayService.refresh()
            }
            override fun onPlaybackStateChanged(state: Int) { if (state == Player.STATE_ENDED && window == null && player === p) main.post { stop() } }
            override fun onPlayerError(error: PlaybackException) {
                Log.w("PakerVideo", "Local video error " + error.errorCodeName)
                val w = window
                if (w != null) w.failed() else main.post { stop() }
            }
        })
        p.setMediaItems(list, index, if (position >= 0) position else marks(app).getLong(list[index].mediaId, 0L))
        p.playWhenReady = play
        p.prepare()
        told(list[index])
        return p
    }

    // ---- powtarzanie fragmentu od A do B, także gdy gra sam dźwięk
    private const val SHORTEST = 500L
    var from = -1L
        private set
    var to = -1L
        private set
    private val watch = object : Runnable {
        override fun run() {
            val p = player ?: return
            if (to < 0) return
            if (p.isPlaying && p.currentPosition >= to) { Log.i("PakerVideo", "Fragment repeats"); p.seekTo(from) }
            main.postDelayed(this, 50)
        }
    }

    /** Kolejne naciśnięcia: początek, koniec, wyłączenie. */
    fun repeat() {
        val p = player ?: return
        if (to >= 0) { single(); return }
        val now = p.currentPosition
        if (from < 0) { from = now; return }
        val a = minOf(from, now)
        // koniec tuż przed końcem filmu, żeby powrót zdążył przed następnym filmem
        val end = if (p.duration != C.TIME_UNSET) p.duration - 250 else Long.MAX_VALUE
        val b = minOf(maxOf(from, now, a + SHORTEST), end)
        if (b - a < SHORTEST) { single(); return }
        from = a; to = b
        main.removeCallbacks(watch); main.post(watch)
    }

    fun single() { from = -1L; to = -1L; main.removeCallbacks(watch) }

    private val idle = Runnable { if (window == null && player?.isPlaying != true) stop() }

    private fun told(m: MediaItem?) {
        val title = m?.mediaMetadata?.title?.toString() ?: ""
        keys?.now(title, ""); PlayService.refresh()
        if (m != null) Now.show(app, this, Now.Item(Now.LOCAL, m.mediaId, title, ""))
    }

    fun key(k: String) { val p = player ?: return; when (k) { "next" -> p.seekToNextMediaItem(); "prev" -> p.seekToPrevious(); "pause" -> p.pause(); else -> p.play() } }

    /** Własne napisy z pliku zastępują te zaszyte w filmie. */
    var ownSubs = false
        private set
    fun ownSubs(on: Boolean) {
        if (ownSubs == on) return
        ownSubs = on
        player?.let { it.trackSelectionParameters = it.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, on).build() }
    }

    private fun picture(on: Boolean) { player?.let { it.trackSelectionParameters = it.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, !on).build() } }

    fun show(w: PlayerActivity) { window = w; main.removeCallbacks(idle); picture(true) }

    /** Okno znika z ekranu. Zwraca true, gdy film gra dalej jako sam dźwięk. */
    fun hide(w: PlayerActivity): Boolean {
        if (window !== w) return false
        val p = player ?: return false
        window = null
        if (!p.playWhenReady || p.playbackState == Player.STATE_ENDED || !PlayService.running || !p.currentTracks.isTypeSelected(C.TRACK_TYPE_AUDIO)) { stop(); return false }
        picture(false)
        Log.i("PakerVideo", "Local video continues as sound only")
        return true
    }

    fun stop() {
        main.removeCallbacks(idle); single(); ownSubs = false
        val p = player ?: return
        p.currentMediaItem?.let { mark(it.mediaId, p.currentPosition, p.duration) }
        player = null; window = null
        keys?.release(); keys = null
        p.release()
        Now.detach(app, this)
        PlayService.stop(app)
    }

    /** Zapamiętuje miejsce; początek i ostatnie sekundy filmu znaczą „od nowa”. */
    private fun mark(id: String, at: Long, length: Long) {
        val m = marks(app); val e = m.edit()
        if (m.all.size > 500) e.clear()
        if (at < 10_000 || length != C.TIME_UNSET && at > length - 15_000) e.remove(id) else e.putLong(id, at)
        e.apply()
    }

    /** Okno odtwarzacza dla pliku [uri]; kolejka zostaje, jeśli program ją jeszcze pamięta. */
    fun screen(c: Context, uri: Uri): Intent {
        val i = Intent(c, PlayerActivity::class.java).setData(uri)
        val at = Local.queue.indexOfFirst { it.uri == uri }
        return if (at >= 0) i.putExtra("index", at) else i
    }
}

/** Utrzymuje odtwarzanie przy wygaszonym ekranie i pokazuje przyciski na ekranie blokady. */
class PlayService : Service() {
    override fun onBind(i: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val n = note()
        if (n == null) { stopSelf(); return }
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(NOTE, n)
            live = this
        } catch (e: RuntimeException) { Log.w("PakerVideo", "Background playback unavailable", e); stopSelf() }
    }

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        val k = i?.getStringExtra("key")
        if (k == "stop") { val w = Playback.window; if (w != null) w.finish() else Playback.stop() } else if (k != null) Playback.key(k)
        if (Playback.player == null) stopSelf()
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(i: Intent?) { if (Playback.window == null) Playback.stop() }

    override fun onDestroy() { if (live === this) live = null; super.onDestroy() }

    private fun note(): Notification? {
        val p = Playback.player ?: return null; val item = p.currentMediaItem ?: return null
        val c = Local.localized(this)
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, c.getString(R.string.play_channel), NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        val once = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        fun act(key: String, icon: Int, text: Int) = Notification.Action.Builder(Icon.createWithResource(this, icon), c.getString(text),
            PendingIntent.getService(this, key.hashCode(), Intent(this, PlayService::class.java).setAction("paker.key.$key").putExtra("key", key), once)).build()
        val open = Playback.screen(this, Uri.parse(item.mediaId)).putExtra("back", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        @Suppress("DEPRECATION")
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this).setPriority(Notification.PRIORITY_LOW)
        return b.setSmallIcon(R.drawable.w_play).setContentTitle(item.mediaMetadata.title ?: c.getString(R.string.app_name))
            .setContentIntent(PendingIntent.getActivity(this, 1, open, once))
            .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(p.isPlaying).setShowWhen(false)
            .addAction(act("prev", R.drawable.w_prev, R.string.play_prev))
            .addAction(if (p.isPlaying) act("pause", R.drawable.w_pause, R.string.play_pause) else act("play", R.drawable.w_play, R.string.play_play))
            .addAction(act("next", R.drawable.w_next, R.string.play_next))
            .addAction(act("stop", R.drawable.w_close, R.string.site_close))
            .setStyle(Notification.MediaStyle().setMediaSession(Playback.token).setShowActionsInCompactView(0, 1, 2)).build()
    }

    companion object {
        private const val NOTE = 7
        private const val CHANNEL = "playback"
        private var live: PlayService? = null
        val running get() = live != null

        /** Wołane tylko z widocznego okna, więc system pozwala na zwykły start. */
        fun start(c: Context) {
            if (running || tv(c)) return
            try { c.startService(Intent(c, PlayService::class.java)) } catch (e: RuntimeException) { Log.w("PakerVideo", "Background playback unavailable", e) }
        }

        fun refresh() { val s = live ?: return; val n = s.note() ?: return; s.getSystemService(NotificationManager::class.java).notify(NOTE, n) }

        fun stop(c: Context) { live = null; c.stopService(Intent(c, PlayService::class.java)) }

        private fun tv(c: Context) = c.packageManager.hasSystemFeature("android.software.leanback")
    }
}
