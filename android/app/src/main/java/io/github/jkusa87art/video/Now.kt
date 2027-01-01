package io.github.jkusa87art.video

import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Log
import android.util.Size
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/** Co teraz (albo ostatnio) gra: wspólne źródło dla widżetu na ekranie głównym i jego przycisków.
 *  Tytuł i miniatura zostają na urządzeniu po zamknięciu programu, żeby widżet mógł wznowić ostatni film. */
internal object Now {
    const val LOCAL = "local"
    const val YOUTUBE = "yt"
    val VIDEO_ID = Regex("[\\w-]{11}")

    data class Item(val kind: String, val id: String, val title: String, val sub: String)

    /** Działający odtwarzacz; null, gdy nic nie jest otwarte. Dostaje: play, pause, next, prev. Zmieniany tylko w wątku okna. */
    var keys: ((String) -> Unit)? = null
        private set
    private var owner: Any? = null
    @Volatile var playing = false
        private set

    private val io = Executors.newSingleThreadExecutor()
    private fun prefs(c: Context) = c.getSharedPreferences("now", Context.MODE_PRIVATE)
    private fun picture(c: Context) = File(c.filesDir, "now.jpg")

    fun item(c: Context): Item? {
        val p = prefs(c); val id = p.getString("id", null) ?: return null
        return Item(p.getString("kind", LOCAL) ?: LOCAL, id, p.getString("title", "") ?: "", p.getString("sub", "") ?: "")
    }

    fun attach(who: Any, act: (String) -> Unit) { owner = who; keys = act }

    fun detach(c: Context, who: Any) {
        if (owner !== who) return
        owner = null; keys = null; playing = false
        PlayerWidget.refresh(c)
    }

    fun state(c: Context, who: Any, on: Boolean) {
        if (owner !== who || playing == on) return
        playing = on; PlayerWidget.refresh(c)
    }

    fun show(context: Context, who: Any, next: Item) {
        val c = context.applicationContext
        if (owner !== who || next.id.isEmpty()) return
        val old = item(c)
        if (old == next) return
        prefs(c).edit().putString("kind", next.kind).putString("id", next.id).putString("title", next.title.take(200)).putString("sub", next.sub.take(200)).apply()
        if (old?.id == next.id) { PlayerWidget.refresh(c); return }
        io.execute {
            val bmp = try { if (next.kind == YOUTUBE) download(next.id) else frame(c, Uri.parse(next.id)) } catch (e: Exception) { Log.w("PakerVideo", "Widget picture unavailable", e); null }
            if (item(c)?.id != next.id) return@execute // w międzyczasie ruszył inny film
            try { if (bmp == null) picture(c).delete() else picture(c).outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 85, it) } } catch (_: Exception) { picture(c).delete() }
            PlayerWidget.refresh(c)
        }
    }

    fun bitmap(c: Context): Bitmap? = try { BitmapFactory.decodeFile(picture(c).path) } catch (_: Exception) { null }

    private fun download(id: String): Bitmap? {
        if (!VIDEO_ID.matches(id)) return null
        val h = URL("https://i.ytimg.com/vi/$id/mqdefault.jpg").openConnection() as HttpURLConnection
        try {
            h.connectTimeout = 10000; h.readTimeout = 10000; h.instanceFollowRedirects = false
            return if (h.responseCode == 200) h.inputStream.use { BitmapFactory.decodeStream(it) } else null
        } finally { h.disconnect() }
    }

    private fun frame(c: Context, uri: Uri): Bitmap? =
        if (Build.VERSION.SDK_INT >= 29) c.contentResolver.loadThumbnail(uri, Size(480, 270), null)
        else if (uri.authority == MediaStore.AUTHORITY) @Suppress("DEPRECATION") MediaStore.Video.Thumbnails.getThumbnail(c.contentResolver, ContentUris.parseId(uri), MediaStore.Video.Thumbnails.MINI_KIND, null)
        else null
}
