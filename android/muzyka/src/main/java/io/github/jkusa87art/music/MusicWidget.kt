package io.github.jkusa87art.music

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.RemoteViews
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/** Widżet muzyki: okładka, utwór, wykonawca i trzy przyciski. Po zamknięciu programu ▶ wznawia ostatnią kolejkę w tym samym miejscu. */
class MusicWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) { val late = goAsync(); paint(c.applicationContext, m, ids) { late?.finish() } }

    override fun onReceive(context: Context, i: Intent) {
        super.onReceive(context, i)
        val act = i.action?.takeIf { it in listOf(TOGGLE, PREV, NEXT) } ?: return
        val c = context.applicationContext; val late = goAsync(); val f = MediaController.Builder(c, SessionToken(c, ComponentName(c, MusicService::class.java))).buildAsync()
        f.addListener({
            try {
                val p = f.get()
                if (p.mediaItemCount == 0) { p.setMediaItem(MediaItem.Builder().setMediaId(MusicService.LAST).build()); p.prepare(); p.play() }
                else when (act) {
                    NEXT -> p.seekToNext()
                    PREV -> p.seekToPrevious()
                    else -> if (p.playWhenReady && p.playbackState != Player.STATE_ENDED && p.playbackState != Player.STATE_IDLE) p.pause() else { if (p.playbackState == Player.STATE_IDLE) p.prepare() else if (p.playbackState == Player.STATE_ENDED) p.seekToDefaultPosition(); p.play() }
                }
                // chwila na przejęcie polecenia przez usługę, zanim się rozłączymy
                main.postDelayed({ p.release(); done(late) }, 2_000)
            } catch (e: Exception) { Log.w("PakerMusic", "Widget tap failed", e); done(late) }
        }, { main.post(it) })
    }
    private fun done(r: PendingResult?) = try { r?.finish() } catch (_: RuntimeException) { Unit }

    companion object {
        private const val TOGGLE = "paker.music.TOGGLE"; private const val PREV = "paker.music.PREV"; private const val NEXT = "paker.music.NEXT"
        private const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        private val main = Handler(Looper.getMainLooper())
        private val io = Executors.newSingleThreadExecutor { r -> Thread(r, "music-widget").apply { isDaemon = true } }
        private var shown = ""; private var cover: Bitmap? = null

        fun refresh(context: Context) {
            val c = context.applicationContext
            try { val m = AppWidgetManager.getInstance(c) ?: return; val ids = m.getAppWidgetIds(ComponentName(c, MusicWidget::class.java)); if (ids.isNotEmpty()) paint(c, m, ids) {} } // telewizory bez widżetów
            catch (e: RuntimeException) { Log.w("PakerMusic", "Widget update failed", e) }
        }
        private fun paint(c: Context, m: AppWidgetManager, ids: IntArray, done: () -> Unit) = io.execute {
            try {
                val art = MusicService.now(c)?.optString("art").orEmpty()
                if (art != shown) { for (id in ids) m.updateAppWidget(id, views(c, null)); cover = if (art.isEmpty()) null else picture(c, art); shown = art } // napisy od razu, okładka po chwili
                for (id in ids) m.updateAppWidget(id, views(c, cover))
            } catch (e: RuntimeException) { Log.w("PakerMusic", "Widget update failed", e) }
            main.post(done)
        }
        private fun send(c: Context, act: String) = PendingIntent.getBroadcast(c, 0, Intent(c, MusicWidget::class.java).setAction(act), FLAGS)
        private fun views(c: Context, art: Bitmap?): RemoteViews {
            val n = MusicService.now(c); val on = MusicService.playing
            val open = PendingIntent.getActivity(c, 7, Intent(c, MainActivity::class.java).putExtra("open", "mine").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), FLAGS)
            return RemoteViews(c.packageName, R.layout.mw_music).apply {
                setTextViewText(R.id.mw_title, n?.optString("title")?.ifEmpty { null } ?: c.getString(R.string.mw_name))
                setTextViewText(R.id.mw_artist, if (n == null) c.getString(R.string.mw_empty) else n.optString("artist"))
                if (art != null) setImageViewBitmap(R.id.mw_cover, art) else setImageViewResource(R.id.mw_cover, R.drawable.mw_note)
                setImageViewResource(R.id.mw_play, if (on) R.drawable.mw_pause else R.drawable.mw_play); setContentDescription(R.id.mw_play, c.getString(if (on) R.string.mw_do_pause else R.string.mw_do_play))
                setOnClickPendingIntent(R.id.mw_root, open)
                // nic jeszcze nie grało: każdy przycisk otwiera muzykę
                setOnClickPendingIntent(R.id.mw_play, if (n == null) open else send(c, TOGGLE)); setOnClickPendingIntent(R.id.mw_prev, if (n == null) open else send(c, PREV)); setOnClickPendingIntent(R.id.mw_next, if (n == null) open else send(c, NEXT))
            }
        }
        private fun picture(c: Context, art: String): Bitmap? = try {
            val u = Uri.parse(art); val raw = if (u.scheme == "https") download(art) else c.contentResolver.openInputStream(u)?.use { it.readBytes() }
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }; if (raw != null) BitmapFactory.decodeByteArray(raw, 0, raw.size, o)
            val src = if (raw == null || o.outWidth <= 0) null else BitmapFactory.decodeByteArray(raw, 0, raw.size, BitmapFactory.Options().apply { inSampleSize = maxOf(1, minOf(o.outWidth, o.outHeight) / 260) })
            if (src == null) null else Bitmap.createBitmap(260, 260, Bitmap.Config.ARGB_8888).also { out ->
                val s = 260f / minOf(src.width, src.height); val shader = BitmapShader(src, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(Matrix().apply { setScale(s, s); postTranslate((260 - src.width * s) / 2, (260 - src.height * s) / 2) }) }
                Canvas(out).drawRoundRect(RectF(0f, 0f, 260f, 260f), 46f, 46f, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { this.shader = shader })
            }
        } catch (e: Exception) { null } catch (e: OutOfMemoryError) { null }
        private fun download(u: String): ByteArray? {
            val h = URL(u).openConnection() as HttpURLConnection
            try {
                h.connectTimeout = 8000; h.readTimeout = 8000; if (h.responseCode != 200) return null
                val out = ByteArrayOutputStream(); val b = ByteArray(16384); h.inputStream.use { s -> while (true) { val n = s.read(b); if (n < 0) break; out.write(b, 0, n); if (out.size() > 4 * 1024 * 1024) return null } }; return out.toByteArray()
            } finally { h.disconnect() }
        }
    }
}
