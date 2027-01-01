package io.github.jkusa87art.video

import android.content.Context
import android.content.Intent
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.util.Log
import android.view.KeyEvent

/** Przyciski na kierownicy, w słuchawkach i na pilocie: system oddaje je programowi, który zgłosił odtwarzanie.
 *  [act] dostaje: play, pause, playpause, next, prev. */
class MediaKeys(context: Context, private val act: (String) -> Unit) {
    private var playing = false
    private var session: MediaSession? = try {
        MediaSession(context, "PakerVideo").apply {
            @Suppress("DEPRECATION")
            setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS or MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS)
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() = hit("play")
                override fun onPause() = hit("pause")
                override fun onStop() = hit("pause")
                override fun onSkipToNext() = hit("next")
                override fun onSkipToPrevious() = hit("prev")
                override fun onMediaButtonEvent(i: Intent): Boolean {
                    @Suppress("DEPRECATION")
                    val e = i.getParcelableExtra<KeyEvent>(Intent.EXTRA_KEY_EVENT) ?: return false
                    val k = of(e.keyCode) ?: return super.onMediaButtonEvent(i)
                    if (e.action == KeyEvent.ACTION_DOWN && e.repeatCount == 0) hit(k)
                    return true
                }
            })
        }
    } catch (e: RuntimeException) { Log.w("PakerVideo", "Media session unavailable", e); null }

    val token get() = session?.sessionToken

    private fun hit(k: String) { Log.i("PakerVideo", "Media key $k"); act(if (k == "playpause") (if (playing) "pause" else "play") else k) }

    /** Film gra albo stoi; sesja zostaje, żeby „odtwarzaj” z kierownicy też działało. */
    fun state(on: Boolean) {
        val s = session ?: return; playing = on
        val can = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS
        s.setPlaybackState(PlaybackState.Builder().setActions(can).setState(if (on) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, if (on) 1f else 0f).build())
        if (on) s.isActive = true
    }

    /** Tytuł i kanał na wyświetlaczu samochodu. */
    fun now(title: String, artist: String) {
        session?.setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title.take(200)).putString(MediaMetadata.METADATA_KEY_ARTIST, artist.take(200)).build())
    }

    fun off() { playing = false; session?.isActive = false }
    fun release() { session?.release(); session = null }

    companion object {
        fun of(code: Int): String? = when (code) {
            KeyEvent.KEYCODE_MEDIA_NEXT -> "next"
            KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "prev"
            KeyEvent.KEYCODE_MEDIA_PLAY -> "play"
            KeyEvent.KEYCODE_MEDIA_PAUSE, KeyEvent.KEYCODE_MEDIA_STOP -> "pause"
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_HEADSETHOOK -> "playpause"
            else -> null
        }
    }
}
