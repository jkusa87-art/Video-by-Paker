package io.github.jkusa87art.music

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.audiofx.Equalizer
import android.os.Handler
import android.os.Looper
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import kotlin.math.ln
import kotlin.math.pow

/** Odtwarzacz działający w tle: powiadomienie, ekran blokady, słuchawki i Bluetooth obsługuje sesja multimediów. */
class MusicService : MediaSessionService() {
    companion object {
        private val F = doubleArrayOf(31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0)
        private const val STEP = 2000L
        private var live: MusicService? = null
        private fun prefs(c: Context) = c.getSharedPreferences("music", Context.MODE_PRIVATE)

        fun equalizer(c: Context, gains: String) { prefs(c).edit().putString("eq", gains).apply(); live?.sound() }
        fun effects(c: Context, rate: Float, keep: Boolean, hall: Float, night: Boolean) {
            prefs(c).edit().putFloat("rate", rate).putBoolean("keep", keep).putFloat("hall", hall).putBoolean("night", night).apply(); live?.effects()
        }
        /** Ile razy zagrał utwór, miesiącami. Zostaje na tym urządzeniu. */
        fun plays(c: Context): String = prefs(c).getString("plays", "{}") ?: "{}"
        /** Licznik z osobnego programu, tylko gdy tutaj nic jeszcze nie grało. */
        fun takePlays(c: Context, json: String) { if (plays(c) == "{}" && json.startsWith("{")) prefs(c).edit().putString("plays", json).apply() }
        /** Timer snu działa także przy zamkniętym oknie. */
        fun sleep(minutes: Int) { live?.timer(minutes) }

        fun item(id: String): MediaItem? {
            Library.stream(id)?.let { u ->
                val m = MediaMetadata.Builder().setIsPlayable(true).setIsBrowsable(false)
                Library.web(id)?.let { w -> m.setTitle(w.title).setArtist(w.artist); if (w.cover.isNotEmpty()) m.setArtworkUri(android.net.Uri.parse(w.cover)) }
                return MediaItem.Builder().setMediaId(id).setUri(u).setMediaMetadata(m.build()).build()
            }
            val uri = Library.uri(id) ?: return null; val s = Library.songs[id]
            val m = MediaMetadata.Builder().setIsPlayable(true).setIsBrowsable(false)
            if (s != null) m.setTitle(s.title).setArtist(s.artist).setAlbumTitle(s.album).setArtworkUri(Library.artwork(s.albumId))
            return MediaItem.Builder().setMediaId(id).setUri(uri).setMediaMetadata(m.build()).build()
        }
    }

    private var session: MediaSession? = null
    private var eq: Equalizer? = null
    private var failures = 0
    private val clock = Handler(Looper.getMainLooper())
    private val meter = Handler(Looper.getMainLooper())
    private val fx = SoundFx()
    private var heard = 0L
    private var counted = false

    override fun onCreate() {
        super.onCreate()
        val player = ExoPlayer.Builder(this, object : DefaultRenderersFactory(this) {
            override fun buildAudioSink(c: Context, float: Boolean, params: Boolean): AudioSink =
                DefaultAudioSink.Builder(c).setEnableFloatOutput(float).setEnableAudioTrackPlaybackParams(params).setAudioProcessors(arrayOf(fx)).build()
        })
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
            .setHandleAudioBecomingNoisy(true).setWakeMode(C.WAKE_MODE_LOCAL).build()
        player.addListener(object : Player.Listener {
            override fun onAudioSessionIdChanged(id: Int) { eq?.release(); eq = null; sound() }
            override fun onIsPlayingChanged(on: Boolean) { if (on) { failures = 0; android.util.Log.i("PakerMusic", "Playing " + player.currentMediaItem?.mediaId) } }
            override fun onMediaItemTransition(i: MediaItem?, reason: Int) {
                // przy zgaszonym ekranie utwór z internetu potrzebuje także Wi-Fi
                player.setWakeMode(if (i != null && Library.stream(i.mediaId) != null) C.WAKE_MODE_NETWORK else C.WAKE_MODE_LOCAL)
                if (reason != Player.MEDIA_ITEM_TRANSITION_REASON_PLAYLIST_CHANGED) { heard = 0; counted = false } }
            override fun onPlayerError(e: PlaybackException) { // uszkodzony plik nie zatrzymuje całej listy
                android.util.Log.w("PakerMusic", "Playback error " + e.errorCodeName)
                if (++failures < 5 && player.hasNextMediaItem()) { player.seekToNextMediaItem(); player.prepare() }
            }
        })
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        setMediaNotificationProvider(DefaultMediaNotificationProvider.Builder(this).build().apply { setSmallIcon(R.drawable.ic_note) })
        session = MediaSession.Builder(this, player).setSessionActivity(open).setCallback(object : MediaSession.Callback {
            // Sterownik przekazuje tylko numery utworów; adres i opis dopisujemy tutaj.
            override fun onAddMediaItems(s: MediaSession, c: MediaSession.ControllerInfo, items: MutableList<MediaItem>): ListenableFuture<MutableList<MediaItem>> =
                Futures.immediateFuture(items.mapNotNull { item(it.mediaId) }.toMutableList())
        }).build()
        live = this
        sound(); effects(); meter.postDelayed(tick, STEP)
    }

    /** Tempo zmienia też wysokość dźwięku, jak na płycie; „keep” ją zachowuje. */
    private fun effects() {
        val p = session?.player ?: return; val s = prefs(this); val r = s.getFloat("rate", 1f).coerceIn(0.5f, 1.5f)
        p.playbackParameters = PlaybackParameters(r, if (s.getBoolean("keep", false)) 1f else r)
        fx.hall = s.getFloat("hall", 0f).coerceIn(0f, 1f); fx.night = s.getBoolean("night", false)
    }

    /** Utwór liczy się po 30 sekundach słuchania albo po połowie, także przy zamkniętym oknie. */
    private val tick = object : Runnable {
        override fun run() {
            val p = session?.player ?: return
            if (p.isPlaying && !counted) {
                heard += (STEP * p.playbackParameters.speed).toLong(); val id = p.currentMediaItem?.mediaId
                if (id != null && p.duration > 0 && heard >= minOf(30_000L, p.duration / 2)) { counted = true; add(id) }
            }
            meter.postDelayed(this, STEP)
        }
    }
    private fun add(id: String) {
        val o = try { JSONObject(plays(this)) } catch (_: Exception) { JSONObject() }; val c = Calendar.getInstance()
        val k = "%d-%02d".format(java.util.Locale.ROOT, c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1); val m = o.optJSONObject(k) ?: JSONObject().also { o.put(k, it) }
        m.put(id, m.optInt(id) + 1); prefs(this).edit().putString("plays", o.toString()).apply()
    }

    /** Korektor telefonu ma zwykle 5 pasm: bierzemy wartość z naszych 10 pasm w tym samym miejscu skali. Całość ciszej o największe wzmocnienie. */
    private fun sound() {
        val p = session?.player as? ExoPlayer ?: return
        val g = try { val a = JSONArray(prefs(this).getString("eq", "[]")); DoubleArray(10) { a.optDouble(it, 0.0).coerceIn(-12.0, 12.0) } } catch (_: Exception) { DoubleArray(10) }
        val flat = g.all { it == 0.0 }
        try {
            if (eq == null && !flat && p.audioSessionId != C.AUDIO_SESSION_ID_UNSET) eq = Equalizer(0, p.audioSessionId)
            eq?.let { e ->
                val low = e.bandLevelRange[0].toInt(); val high = e.bandLevelRange[1].toInt()
                for (b in 0 until e.numberOfBands) {
                    val f = (e.getCenterFreq(b.toShort()) / 1000.0).coerceIn(F[0], F[9]); var i = 0
                    while (i < 8 && f > F[i + 1]) i++
                    val x = ln(f / F[i]) / ln(F[i + 1] / F[i]); val db = g[i] + (g[i + 1] - g[i]) * x
                    e.setBandLevel(b.toShort(), (db * 100).toInt().coerceIn(low, high).toShort())
                }
                e.enabled = !flat
            }
        } catch (e: Exception) { android.util.Log.w("PakerMusic", "Equalizer unavailable", e); eq = null }
        p.volume = if (eq == null) 1f else 10.0.pow(-maxOf(0.0, g.max()) / 20).toFloat()
    }

    private fun timer(minutes: Int) {
        clock.removeCallbacksAndMessages(null)
        if (minutes in 1..600) clock.postDelayed({ session?.player?.pause() }, minutes * 60_000L)
    }

    override fun onGetSession(c: MediaSession.ControllerInfo) = session

    override fun onTaskRemoved(rootIntent: Intent?) { val p = session?.player; if (p == null || !p.playWhenReady || p.mediaItemCount == 0) stopSelf() }

    override fun onDestroy() {
        live = null; meter.removeCallbacksAndMessages(null); clock.removeCallbacksAndMessages(null); eq?.release(); eq = null
        session?.run { player.release(); release() }; session = null
        super.onDestroy()
    }
}
