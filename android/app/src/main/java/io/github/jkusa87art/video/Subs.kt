package io.github.jkusa87art.video

import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.Charset

/** Jeden napis: czas w milisekundach i treść (dozwolone znaczniki tylko b, i, u). */
internal data class SubLine(val from: Long, val to: Long, val text: String)

/** Czytanie plików z napisami: SRT, VTT, ASS/SSA, MicroDVD i TMPlayer. Bez zależności od Androida, żeby dało się to sprawdzić zwykłym testem. */
internal object Subs {
    const val LIMIT = 5 * 1024 * 1024
    private const val FILM_FPS = 23.976
    private val frame = Regex("""^\{(\d+)\}\{(\d*)\}(.*)$""")
    private val player = Regex("""^(\d{1,2}):(\d{2}):(\d{2})(?:[.,]\d+)?[:=](.*)$""")
    private val arrow = Regex("""((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})""")
    private val stamp = Regex("""(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})""")

    // ---- kodowanie: UTF-8/UTF-16, a dla starszych plików strona kodowa pasująca do języka
    fun decode(raw: ByteArray, lang: String): String {
        fun at(i: Int) = if (i < raw.size) raw[i].toInt() and 255 else -1
        if (at(0) == 0xEF && at(1) == 0xBB && at(2) == 0xBF) return String(raw, 3, raw.size - 3, Charsets.UTF_8)
        if (at(0) == 0xFF && at(1) == 0xFE) return String(raw, 2, raw.size - 2, Charsets.UTF_16LE)
        if (at(0) == 0xFE && at(1) == 0xFF) return String(raw, 2, raw.size - 2, Charsets.UTF_16BE)
        try { return Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(raw)).toString() } catch (_: CharacterCodingException) { /* starszy plik */ }
        val name = when (val l = guess(raw, lang)) {
            "pl", "cs", "sk" -> if (iso(raw, l)) "ISO-8859-2" else "windows-1250"
            "ru", "uk" -> "windows-1251"
            "tr" -> "windows-1254"
            "zh" -> "GB18030"
            else -> "windows-1252"
        }
        return String(raw, try { Charset.forName(name) } catch (_: Exception) { Charsets.ISO_8859_1 })
    }

    /** Plik bywa w innym języku niż telefon: „ł”, „ą” i „ż” zaraz po zwykłej literze znaczą polski, a przewaga znaków spoza ASCII cyrylicę. */
    private fun guess(raw: ByteArray, lang: String): String {
        if (lang == "cs" || lang == "sk" || lang == "zh") return lang
        var polish = 0; var plain = 0; var high = 0; var before = 0
        for (b in raw) {
            val v = b.toInt() and 255; val letter = before in 65..90 || before in 97..122
            if (v in 65..90 || v in 97..122) plain++ else if (v >= 0xC0) high++
            if (letter && (v == 0xB3 || v == 0xB9 || v == 0xB1 || v == 0xBF)) polish++
            before = v
        }
        return if (high > plain * 2) (if (lang == "uk") "uk" else "ru") else if (polish > 0) "pl" else lang
    }

    /** Polskie „ą”, „ś”, „ź” i czeskie „š”, „ť”, „ž” leżą w ISO-8859-2 gdzie indziej niż w Windows-1250, który używa też zakresu 80–9F. */
    private fun iso(raw: ByteArray, lang: String): Boolean {
        val (yes, no) = if (lang == "pl") intArrayOf(0xB1, 0xB6, 0xBC, 0xA1, 0xA6, 0xAC) to 0xB9 else intArrayOf(0xB9, 0xBB, 0xBE, 0xA9, 0xAB, 0xAE) to -1
        var score = 0
        for (b in raw) { val v = b.toInt() and 255; if (v in 0x80..0x9F) return false; if (v in yes) score++ else if (v == no) score-- }
        return score > 0
    }

    // ---- rozpoznanie i odczyt
    /** Czas w MicroDVD to numery klatek, więc potrzebna jest liczba klatek filmu. */
    fun frames(text: String) = text.lineSequence().firstOrNull { it.isNotBlank() }?.let { frame.matches(it.trim()) } == true

    fun parse(source: String, fps: Double): List<SubLine> {
        val text = source.replace("\r\n", "\n").replace('\r', '\n').removePrefix("\uFEFF")
        val found = when {
            frames(text) -> micro(text, if (fps in 10.0..130.0) fps else FILM_FPS)
            text.contains("-->") -> blocks(text)
            text.lineSequence().any { it.startsWith("Dialogue:") } -> ass(text)
            else -> simple(text)
        }
        return found.filter { it.to > it.from && it.text.isNotBlank() }.sortedBy { it.from }
    }

    fun at(all: List<SubLine>, ms: Long): String {
        // napisy są ułożone według początku, więc po pierwszym późniejszym nie ma już czego szukać
        var out = ""
        for (s in all) { if (s.from > ms) break; if (ms < s.to) out = if (out.isEmpty()) s.text else out + "\n" + s.text }
        return out
    }

    private fun time(s: String): Long {
        val (h, m, sec, part) = stamp.matchEntire(s)!!.destructured
        return ((h.toLongOrNull() ?: 0) * 3600 + m.toLong() * 60 + sec.toLong()) * 1000 + part.padEnd(3, '0').toLong()
    }

    private fun blocks(text: String): List<SubLine> {
        val out = ArrayList<SubLine>(); val rows = text.split('\n'); var i = 0
        while (i < rows.size) {
            val t = arrow.find(rows[i++]) ?: continue
            val body = ArrayList<String>()
            while (i < rows.size && rows[i].isNotBlank() && !arrow.containsMatchIn(rows[i])) body.add(rows[i++])
            // brak pustego wiersza przed następnym napisem: ostatni wiersz to jego numer
            if (i < rows.size && arrow.containsMatchIn(rows[i]) && body.size > 1 && body.last().trim().toIntOrNull() != null) body.removeAt(body.size - 1)
            out.add(SubLine(time(t.groupValues[1]), time(t.groupValues[2]), clean(body.joinToString("\n"))))
        }
        return out
    }

    private fun ass(text: String): List<SubLine> {
        var order = listOf("layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text"); var events = false
        val out = ArrayList<SubLine>()
        for (row in text.lineSequence()) {
            val r = row.trim()
            if (r.startsWith("[")) events = r.equals("[Events]", true)
            else if (events && r.startsWith("Format:")) order = r.substring(7).split(',').map { it.trim().lowercase() }
            else if (r.startsWith("Dialogue:")) {
                val f = r.substring(9).split(",", limit = order.size); val a = order.indexOf("start"); val b = order.indexOf("end")
                if (a < 0 || b < 0 || f.size < order.size) continue
                val from = f[a].trim(); val to = f[b].trim()
                if (!stamp.matches(from) || !stamp.matches(to) || f.last().contains(Regex("""\{[^}]*\\p[1-9]"""))) continue // \p to rysunek, nie tekst
                out.add(SubLine(time(from), time(to), clean(f.last().replace("\\N", "\n").replace("\\n", "\n").replace("\\h", " "))))
            }
        }
        return out
    }

    private fun micro(text: String, film: Double): List<SubLine> {
        var fps = film; val out = ArrayList<SubLine>()
        val rows = text.lineSequence().mapNotNull { frame.matchEntire(it.trim()) }.toList()
        for ((i, r) in rows.withIndex()) {
            val (a, b, body) = r.destructured
            val own = body.trim().replace(',', '.').toDoubleOrNull()
            if (i == 0 && a.toLong() <= 1 && own != null) { if (own in 10.0..130.0) fps = own; continue } // pierwszy wiersz podaje liczbę klatek
            val from = (a.toLong() * 1000 / fps).toLong()
            val to = b.toLongOrNull()?.let { (it * 1000 / fps).toLong() } ?: minOf(from + 4000, rows.getOrNull(i + 1)?.let { (it.groupValues[1].toLong() * 1000 / fps).toLong() } ?: Long.MAX_VALUE)
            out.add(SubLine(from, to, clean(lines(body))))
        }
        return out
    }

    private fun simple(text: String): List<SubLine> {
        val rows = text.lineSequence().mapNotNull { player.matchEntire(it.trim()) }.map { val (h, m, s, body) = it.destructured; ((h.toLong() * 60 + m.toLong()) * 60 + s.toLong()) * 1000 to body }.toList()
        return rows.mapIndexed { i, (from, body) -> SubLine(from, minOf(from + 2000 + 60L * body.length, rows.getOrNull(i + 1)?.first?.takeIf { it > from } ?: Long.MAX_VALUE), clean(lines(body))) }
    }

    /** „|” dzieli wiersze, a „/” na początku wiersza oznacza kursywę. */
    private fun lines(s: String) = s.split('|').joinToString("\n") { val t = it.replace(Regex("""^(\{[^}]*\})+"""), ""); if (t.startsWith("/")) "<i>" + t.substring(1) + "</i>" else t }

    private fun clean(s: String) = s.replace(Regex("""\{[\\a-zA-Z][^}]*\}"""), "")
        .replace(Regex("""</?(?:font|c|v|ruby|rt|lang)\b[^>]*>|<\d[\d:.]*>""", RegexOption.IGNORE_CASE), "")
        .replace(Regex("""<(?!/?[biu]>)""", RegexOption.IGNORE_CASE), "&lt;").trim()
}
