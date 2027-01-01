package io.github.jkusa87art.video

import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.RemoteViews

/** Widżet na ekranie głównym: miniatura, tytuł i przyciski. Android nie pozwala widżetom wyświetlać ruchomego filmu,
 *  dlatego ▶ włącza film w małym oknie (obraz w obrazie) nad ekranem głównym. */
class PlayerWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) { for (id in ids) m.updateAppWidget(id, views(c)) }

    companion object {
        fun refresh(context: Context) {
            val c = context.applicationContext
            try {
                val m = AppWidgetManager.getInstance(c) ?: return // telewizory bez widżetów
                val ids = m.getAppWidgetIds(ComponentName(c, PlayerWidget::class.java))
                if (ids.isNotEmpty()) m.updateAppWidget(ids, views(c))
            } catch (e: RuntimeException) { Log.w("PakerVideo", "Widget update failed", e) }
        }

        private fun tap(c: Context, act: String): PendingIntent = PendingIntent.getActivity(c, act.hashCode(),
            Intent(c, WidgetActivity::class.java).setAction("paker.widget.$act").putExtra("act", act).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        private fun views(base: Context): RemoteViews {
            val c = Local.localized(base); val item = Now.item(base); val on = Now.playing
            return RemoteViews(base.packageName, R.layout.widget_player).apply {
                val bmp = if (item == null) null else Now.bitmap(base)
                if (bmp != null) setImageViewBitmap(R.id.w_picture, bmp) else setImageViewResource(R.id.w_picture, 0)
                setViewVisibility(R.id.w_logo, if (bmp == null) View.VISIBLE else View.GONE)
                setTextViewText(R.id.w_title, item?.title?.ifEmpty { null } ?: c.getString(if (item == null) R.string.widget_empty else R.string.app_name))
                setImageViewResource(R.id.w_play, if (on) R.drawable.w_pause else R.drawable.w_play)
                setContentDescription(R.id.w_play, c.getString(if (on) R.string.play_pause else R.string.play_play))
                setContentDescription(R.id.w_prev, c.getString(R.string.play_prev))
                setContentDescription(R.id.w_next, c.getString(R.string.play_next))
                // bez otwartego odtwarzacza nie ma kolejki, więc zostaje sam ▶
                val side = if (Now.keys != null) View.VISIBLE else View.GONE
                setViewVisibility(R.id.w_prev, side); setViewVisibility(R.id.w_next, side)
                setOnClickPendingIntent(R.id.w_root, tap(base, "open"))
                setOnClickPendingIntent(R.id.w_play, tap(base, "toggle"))
                setOnClickPendingIntent(R.id.w_prev, tap(base, "prev"))
                setOnClickPendingIntent(R.id.w_next, tap(base, "next"))
            }
        }
    }
}

/** Niewidoczne okno, które odbiera dotknięcia widżetu. Zwykły odbiornik nie może na nowszych Androidach otworzyć odtwarzacza. */
class WidgetActivity : Activity() {
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        val act = intent.getStringExtra("act") ?: "open"
        if (act == "pin" || act == "pinmusic") { pin(if (act == "pin") PlayerWidget::class.java else io.github.jkusa87art.music.MusicWidget::class.java); finish(); return }
        val item = Now.item(this); val live = Now.keys
        Log.i("PakerVideo", "Widget $act, player " + if (live != null) "open" else "closed")
        when {
            item == null -> launch(Intent(this, MainActivity::class.java).setAction(Intent.ACTION_MAIN))
            act == "open" && live != null -> launch(player(item).putExtra("back", true))
            live != null && act == "toggle" -> live(if (Now.playing) "pause" else "play")
            live != null && (act == "next" || act == "prev") -> live(act)
            act == "next" || act == "prev" -> PlayerWidget.refresh(this)
            else -> launch(player(item).putExtra("float", true))
        }
        finish()
        @Suppress("DEPRECATION") overridePendingTransition(0, 0)
    }

    /** Skrót pod ikoną programu (przytrzymanie): system pyta, czy dodać widżet do ekranu głównego. */
    private fun pin(which: Class<out AppWidgetProvider>) {
        if (Build.VERSION.SDK_INT < 26) return
        try { if (!AppWidgetManager.getInstance(this).requestPinAppWidget(ComponentName(this, which), null, null)) Log.w("PakerVideo", "Launcher cannot add widgets") }
        catch (e: RuntimeException) { Log.w("PakerVideo", "Widget could not be added", e) }
    }

    private fun player(item: Now.Item) =
        if (item.kind == Now.YOUTUBE) Intent(this, MainActivity::class.java).putExtra("play", item.id)
        else Playback.screen(this, Uri.parse(item.id))

    private fun launch(i: Intent) = try { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: RuntimeException) { Log.w("PakerVideo", "Widget could not open the player", e); Unit }
}
