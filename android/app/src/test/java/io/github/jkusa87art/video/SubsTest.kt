package io.github.jkusa87art.video

import java.nio.charset.Charset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SubsTest {
    private val pl = "Zażółć gęślą jaźń, ŚWIĄTEK, Źródło"

    @Test fun polishLettersInEveryEncoding() {
        for (c in listOf("UTF-8", "windows-1250", "ISO-8859-2")) assertEquals(c, pl, Subs.decode(pl.toByteArray(Charset.forName(c)), "pl"))
        assertEquals(pl, Subs.decode(byteArrayOf(-1, -2) + pl.toByteArray(Charsets.UTF_16LE), "pl"))
        assertEquals(pl, Subs.decode(byteArrayOf(-17, -69, -65) + pl.toByteArray(), "en"))
        val one = "Są tu"; for (c in listOf("windows-1250", "ISO-8859-2")) assertEquals(c, one, Subs.decode(one.toByteArray(Charset.forName(c)), "pl"))
        val cs = "Příliš žluťoučký kůň"; for (c in listOf("windows-1250", "ISO-8859-2")) assertEquals(c, cs, Subs.decode(cs.toByteArray(Charset.forName(c)), "cs"))
        assertEquals("Привет", Subs.decode("Привет".toByteArray(Charset.forName("windows-1251")), "ru"))
        assertEquals("Çağ", Subs.decode("Çağ".toByteArray(Charset.forName("windows-1254")), "tr"))
    }

    @Test fun fileInAnotherLanguageThanThePhone() {
        for (phone in listOf("en", "de", "uk", "tr")) for (c in listOf("windows-1250", "ISO-8859-2")) assertEquals("$phone $c", pl, Subs.decode(pl.toByteArray(Charset.forName(c)), phone))
        assertEquals("Привет, мир", Subs.decode("Привет, мир".toByteArray(Charset.forName("windows-1251")), "en"))
        for (s in listOf("Schöne Grüße, Übung", "Où est le cœur ? Ça va, très bientôt", "¿Dónde está el niño?")) assertEquals(s, Subs.decode(s.toByteArray(Charset.forName("windows-1252")), "en"))
    }

    @Test fun srt() {
        val s = Subs.parse("1\r\n00:00:01,500 --> 00:00:03,000\r\n<font color=\"red\">Raz</font>\r\n<i>dwa</i>\r\n\r\n2\r\n01:00:00,000 --> 01:00:02,000\r\nA < B\r\n", 0.0)
        assertEquals(listOf(SubLine(1500, 3000, "Raz\n<i>dwa</i>"), SubLine(3600000, 3602000, "A &lt; B")), s)
        assertEquals("", Subs.at(s, 1499)); assertEquals("Raz\n<i>dwa</i>", Subs.at(s, 1500)); assertEquals("", Subs.at(s, 3000))
        val tight = Subs.parse("1\n00:00:01,000 --> 00:00:02,000\nRaz\n2\n00:00:02,000 --> 00:00:03,000\nDwa", 0.0)
        assertEquals(listOf("Raz", "Dwa"), tight.map { it.text })
    }

    @Test fun vtt() = assertEquals(listOf(SubLine(1000, 2500, "Hej & cześć")),
        Subs.parse("WEBVTT\n\nNOTE opis\n\n00:01.000 --> 00:02.500 align:start\n<v Ala>Hej & cześć</v>\n", 0.0))

    @Test fun ass() = assertEquals(listOf(SubLine(1000, 2500, "Raz, dwa\ntrzy")),
        Subs.parse("[Script Info]\nTitle: x\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\an8\\b1}Raz, dwa\\Ntrzy\nDialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\p1}m 0 0 l 1 1", 0.0))

    @Test fun microDvd() {
        assertEquals(listOf(SubLine(1000, 2000, "Raz\n<i>dwa</i>")), Subs.parse("{25}{50}{y:i}Raz|/dwa", 25.0))
        assertEquals(listOf(SubLine(2000, 4000, "Raz")), Subs.parse("{1}{1}25.000\n{50}{100}Raz", 30.0))
        assertEquals(SubLine(1000, 5000, "Bez końca"), Subs.parse("{25}{}Bez końca\n{500}{600}x", 25.0)[0])
        assertEquals(1001L, Subs.parse("{24}{48}x", 0.0)[0].from)
    }

    @Test fun tmPlayer() {
        val s = Subs.parse("00:00:01:Raz|dwa\n00:00:02:Trzy", 0.0)
        assertEquals(SubLine(1000, 2000, "Raz\ndwa"), s[0]); assertEquals(2000L, s[1].from)
    }

    @Test fun otherFiles() { assertTrue(Subs.parse("To nie są napisy\n{}{}\n12:30 spotkanie", 25.0).isEmpty()); assertTrue(Subs.parse("", 25.0).isEmpty()) }
}
