package net.airclock.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AddressTest {
    private val base = "https://airclock.net/"

    @Test
    fun firstVisitOpensTheSiteMarkedWithTheApp() {
        assertEquals("https://airclock.net/?app=androidtv", Address.start(base, null, "androidtv"))
    }

    @Test
    fun theScreensaverStartsFromALook() {
        assertEquals("https://airclock.net/?p=nightstand&app=android", Address.start(base, null, "android", "p=nightstand"))
    }

    @Test
    fun theLastDesignComesBack() {
        val last = "https://airclock.net/#v2.abc~def|1%20x"
        assertEquals("https://airclock.net/?app=firetv#v2.abc~def|1%20x", Address.start(base, last, "firetv"))
    }

    @Test
    fun aSecondAppMarkReplacesTheFirst() {
        assertEquals("https://airclock.net/?p=desk&app=android#x", Address.withApp("https://airclock.net/?app=firetv&p=desk#x", "android"))
        assertEquals("https://airclock.net/?app=android", Address.withApp("https://airclock.net/?app", "android"))
    }

    @Test
    fun aQuestionMarkInTheHashStaysInTheHash() {
        assertEquals("https://airclock.net/?app=android#a?b=c", Address.withApp("https://airclock.net/#a?b=c", "android"))
    }

    @Test
    fun onlyTheClockIsKept() {
        assertTrue(Address.worthKeeping(base, "https://airclock.net/#design"))
        assertTrue(Address.worthKeeping(base, "https://airclock.net/?p=desk"))
        assertTrue(Address.worthKeeping(base, "https://airclock.net"))
        assertFalse(Address.worthKeeping(base, "https://airclock.net/gallery/"))
        assertFalse(Address.worthKeeping(base, "https://airclock.net/privacy"))
        assertFalse(Address.worthKeeping(base, "https://airclock.net/?remote=ABCD"))
        assertFalse(Address.worthKeeping(base, "https://airclock.net/?screen=ABCD&k=1"))
        assertFalse(Address.worthKeeping(base, "https://airclock.net/?edit#design"))
        assertFalse(Address.worthKeeping(base, "https://example.com/#design"))
    }

    @Test
    fun aKeptAddressFromElsewhereIsIgnored() {
        assertEquals("https://airclock.net/?app=android", Address.start(base, "https://example.com/#x", "android"))
        assertEquals("https://airclock.net/?app=android", Address.start(base, "not a url", "android"))
    }

    @Test
    fun ourSiteIsSchemeHostAndPort() {
        assertTrue(Address.isOurs(base, "https://AirClock.net/stats"))
        assertTrue(Address.isOurs(base, "https://airclock.net:443/"))
        assertTrue(Address.isOurs(base, "https://airclock.net/"))
        assertFalse(Address.isOurs(base, "http://airclock.net/"))
        assertFalse(Address.isOurs(base, "https://airclock.net.example.com/"))
        assertFalse(Address.isOurs(base, "https://open-meteo.com/"))
        assertFalse(Address.isOurs(base, "mailto:hello@airclock.net"))
        assertTrue(Address.isOurs("http://localhost:4321/", "http://localhost:4321/?p=desk"))
        assertFalse(Address.isOurs("http://localhost:4321/", "http://localhost:4322/"))
    }
}
