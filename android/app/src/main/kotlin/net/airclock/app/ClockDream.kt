package net.airclock.app

import android.service.dreams.DreamService

/**
 * The screensaver: the clock's last design while the screen would otherwise
 * sleep. Phones and tablets offer it while charging or docked (Settings,
 * Display, Screen saver), and so do Android TVs without Google TV. Google TV
 * and Fire TV keep their own screensavers, so there the app keeps the screen
 * on itself instead (Keep this screen on).
 *
 * Any touch or key ends it; its settings open the app, to change the design.
 */
class ClockDream : DreamService(), ClockHost {
    private var clock: Clock? = null

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        isInteractive = false
        isFullscreen = true
        val app = Platform.of(this)
        val c = Clock(this, getString(R.string.base_url), this, interactive = false)
        clock = c
        setContentView(c.view)
        // Before the app has been opened: a calm look for the room it is in.
        c.start(app, fallback = if (Platform.isTv(app)) "p=desk" else "p=nightstand")
    }

    override fun onDreamingStarted() {
        super.onDreamingStarted()
        clock?.resume()
    }

    override fun onDreamingStopped() {
        clock?.pause()
        super.onDreamingStopped()
    }

    override fun onDetachedFromWindow() {
        clock?.destroy()
        clock = null
        super.onDetachedFromWindow()
    }

    override fun restart() {
        finish()
    }
}
