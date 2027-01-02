package io.github.jkusa87art.video

import android.content.Context
import android.util.Log
import java.io.File
import java.security.MessageDigest

/** Napisy dodane do filmów: kopia w pamięci programu, więc działają także po przeniesieniu pliku z napisami. */
internal object OwnSubs {
    private const val KEEP = 200
    private fun folder(c: Context) = File(c.filesDir, "subs")
    private fun key(id: String) = MessageDigest.getInstance("SHA-256").digest(id.toByteArray()).take(12).joinToString("") { "%02x".format(it) }
    private fun file(c: Context, id: String) = File(folder(c), key(id) + ".txt")
    private fun prefs(c: Context) = c.getSharedPreferences("subs", Context.MODE_PRIVATE)

    fun read(c: Context, id: String): String? = try { file(c, id).takeIf { it.isFile }?.readText() } catch (_: Exception) { null }

    fun write(c: Context, id: String, text: String): Boolean = try {
        folder(c).mkdirs(); file(c, id).writeText(text); shift(c, id, 0)
        folder(c).listFiles()?.sortedByDescending { it.lastModified() }?.drop(KEEP)?.forEach { prefs(c).edit().remove(it.nameWithoutExtension).apply(); it.delete() }
        true
    } catch (e: Exception) { Log.w("PakerVideo", "Subtitles not saved", e); false }

    fun remove(c: Context, id: String) { file(c, id).delete(); shift(c, id, 0) }

    fun shift(c: Context, id: String) = prefs(c).getLong(key(id), 0L)
    fun shift(c: Context, id: String, ms: Long) { prefs(c).edit().apply { if (ms == 0L) remove(key(id)) else putLong(key(id), ms) }.apply() }
}
