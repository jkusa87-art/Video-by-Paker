package io.github.jkusa87art.music

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Size
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream

/** Muzyka z pamięci telefonu (systemowy spis multimediów). Identyfikatory: „m” + numer utworu, okładki: „a” + numer albumu. */
internal object Library {
    val permission: String = if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_AUDIO else Manifest.permission.READ_EXTERNAL_STORAGE
    fun allowed(c: Context) = c.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private val base: Uri get() = if (Build.VERSION.SDK_INT >= 29) MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL) else MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
    private val ID = Regex("m[0-9]{1,18}"); private val ART = Regex("a[0-9]{1,18}")
    fun uri(id: String): Uri? = if (ID.matches(id)) ContentUris.withAppendedId(base, id.substring(1).toLong()) else null
    private fun known(s: String?) = if (s == null || s == MediaStore.UNKNOWN_STRING) "" else s

    data class Song(val id: String, val title: String, val artist: String, val album: String, val albumId: Long)
    @Volatile var songs: Map<String, Song> = emptyMap()

    /** Utwory z Audius: „x” + numer. Adres składamy tutaj, a opis i okładkę podaje interfejs. */
    data class Web(val title: String, val artist: String, val cover: String)
    private val NET = Regex("x[A-Za-z0-9]{3,16}"); private val web = java.util.concurrent.ConcurrentHashMap<String, Web>()
    fun stream(id: String): String? = if (NET.matches(id)) "https://api.audius.co/v1/tracks/${id.substring(1)}/stream?app_name=PakerMusic" else null
    fun web(id: String): Web? = web[id]
    fun remember(json: String) {
        val a = try { JSONArray(json) } catch (_: Exception) { return }
        for (i in 0 until a.length()) { val o = a.optJSONObject(i) ?: continue; val id = o.optString("id"); if (NET.matches(id)) web[id] = Web(o.optString("title"), o.optString("artist"), o.optString("cover").takeIf { it.startsWith("https://") } ?: "") }
    }

    /** Odczyt spisu – poza głównym wątkiem. */
    fun read(c: Context): JSONObject {
        val list = JSONArray(); val map = HashMap<String, Song>(); val ok = allowed(c)
        if (ok) try {
            val m = MediaStore.Audio.Media.IS_MUSIC
            val cols = arrayListOf(MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST, MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.ALBUM_ID,
                MediaStore.Audio.Media.TRACK, MediaStore.Audio.Media.YEAR, MediaStore.Audio.Media.DURATION, MediaStore.Audio.Media.DATA)
            if (Build.VERSION.SDK_INT >= 30) cols.add(MediaStore.Audio.Media.ALBUM_ARTIST)
            c.contentResolver.query(base, cols.toTypedArray(), "$m != 0", null, null)?.use { q ->
                while (q.moveToNext()) {
                    val id = "m" + q.getLong(0); val album = q.getLong(4); val no = q.getInt(5)
                    val s = Song(id, q.getString(1) ?: id, known(q.getString(2)), known(q.getString(3)), album)
                    map[id] = s
                    list.put(JSONObject().put("id", id).put("title", s.title).put("artist", s.artist).put("album", s.album)
                        .put("aartist", (if (cols.size > 9) known(q.getString(9)) else "").ifEmpty { s.artist }).put("no", no % 1000).put("disc", no / 1000)
                        .put("year", q.getInt(6)).put("dur", (q.getLong(7) + 500) / 1000).put("cover", "a$album").put("gain", 0).put("path", q.getString(8) ?: s.title))
                }
            }
        } catch (e: Exception) { android.util.Log.w("PakerMusic", "Library unavailable", e) }
        songs = map
        return JSONObject().put("folders", JSONArray()).put("tracks", list).put("scanning", false).put("perm", ok)
    }

    fun artwork(albumId: Long): Uri = ContentUris.withAppendedId(Uri.parse("content://media/external/audio/albumart"), albumId)

    fun cover(c: Context, id: String): InputStream? {
        if (!ART.matches(id)) return null
        val album = id.substring(1).toLong()
        return try {
            if (Build.VERSION.SDK_INT < 29) c.contentResolver.openInputStream(artwork(album)) else {
                val b = c.contentResolver.loadThumbnail(ContentUris.withAppendedId(MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI, album), Size(320, 320), null)
                val out = ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.JPEG, 88, out); ByteArrayInputStream(out.toByteArray())
            }
        } catch (_: Exception) { null } // album bez okładki
    }
}
