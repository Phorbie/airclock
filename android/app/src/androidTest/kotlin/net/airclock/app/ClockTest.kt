package net.airclock.app

import android.content.Intent
import android.view.KeyEvent
import android.view.WindowManager
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * The app around the real page. The site comes from the computer running the
 * tests (the "base" argument, reached through adb reverse), built from this
 * checkout: android.yml serves dist/ and passes it.
 */
@RunWith(AndroidJUnit4::class)
class ClockTest {
    private val base = InstrumentationRegistry.getArguments().getString("base") ?: "http://localhost:4321/"
    private lateinit var scenario: ActivityScenario<MainActivity>

    private fun open(fresh: Boolean = true) {
        val intent = Intent(ApplicationProvider.getApplicationContext(), MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_BASE, base)
            .putExtra(MainActivity.EXTRA_FRESH, fresh)
        scenario = ActivityScenario.launch(intent)
        until("the clock") { js("!!document.querySelector('.stage')") == "true" }
        // A first visit opens on the start screen; Back takes it to the clock.
        if (js("!!document.querySelector('.start')") == "true") {
            back()
            until("the start screen to close") { js("!!document.querySelector('.start')") == "false" }
        }
    }

    @Before
    fun clean() {
        ApplicationProvider.getApplicationContext<android.content.Context>()
            .getSharedPreferences(Clock.PREFS, 0).edit().clear().commit()
    }

    @After
    fun close() {
        if (::scenario.isInitialized) scenario.close()
    }

    /** Runs [code] in the page and returns its JSON result. */
    private fun js(code: String): String {
        val done = CountDownLatch(1)
        var out = ""
        scenario.onActivity { it.clock.web.evaluateJavascript(code) { r -> out = r ?: ""; done.countDown() } }
        done.await(10, TimeUnit.SECONDS)
        return out
    }

    private fun until(what: String, seconds: Int = 30, ok: () -> Boolean) {
        val end = System.currentTimeMillis() + seconds * 1000
        while (System.currentTimeMillis() < end) {
            if (ok()) return
            Thread.sleep(250)
        }
        throw AssertionError("waited $seconds s for $what")
    }

    private fun back() = InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)

    @Test
    fun thePageKnowsItIsInTheApp() {
        open()
        assertEquals("\"android\"", js("document.documentElement.dataset.app"))
        assertTrue(js("document.documentElement.className").contains("app"))
        // ?app= leaves the address once the page has read it.
        until("?app= to leave the address") { !js("location.search").contains("app=") }
    }

    @Test
    fun keepThisScreenOnKeepsItOn() {
        open()
        fun kept(): Boolean {
            var on = false
            scenario.onActivity { on = it.window.attributes.flags and WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0 }
            return on
        }
        js("AirClockApp.post(JSON.stringify({t:'awake',on:true}))")
        until("the screen to stay on") { kept() }
        js("AirClockApp.post(JSON.stringify({t:'awake',on:false}))")
        until("the screen to be let go") { !kept() }
    }

    @Test
    fun backClosesWhatIsOpenThenLeaves() {
        open()
        js("document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'?',bubbles:true}))")
        until("help to open") { js("!!document.querySelector('dialog[open]')") == "true" }
        back()
        until("help to close") { js("!!document.querySelector('dialog[open]')") == "false" }
        assertEquals(Lifecycle.State.RESUMED, scenario.state)
        js("document.activeElement && document.activeElement.blur()")
        Thread.sleep(3500) // the clock's buttons fade
        back()
        until("the app to leave") { scenario.state == Lifecycle.State.DESTROYED }
    }

    @Test
    fun theDesignComesBackNextTime() {
        open()
        js("history.replaceState(null, '', location.pathname + '?p=flip')")
        Thread.sleep(500)
        scenario.close()
        open(fresh = false)
        until("the kept address") { js("location.search").contains("p=flip") }
    }
}
