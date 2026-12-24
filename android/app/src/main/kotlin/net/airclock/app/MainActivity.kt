package net.airclock.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.GeolocationPermissions
import android.widget.Toast
import android.window.OnBackInvokedDispatcher

/**
 * The app: the clock, filling the screen, on phones, tablets, Google TV,
 * Android TV and Fire TV. Back closes what is open on the page, then goes back
 * a page, then leaves.
 */
class MainActivity : Activity(), ClockHost {
    internal lateinit var clock: Clock
    private var asking: Pair<String, GeolocationPermissions.Callback>? = null

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        val debug = Platform.debuggable(this)
        // Tests point a debug build at a local copy of the site.
        val base = intent.getStringExtra(EXTRA_BASE)?.takeIf { debug } ?: getString(R.string.base_url)
        clock = Clock(this, base, this, interactive = true)
        setContentView(clock.view)
        fitAround(clock.view)
        hideBars()
        clock.start(Platform.of(this), fresh = debug && intent.getBooleanExtra(EXTRA_FRESH, false))
        clock.web.requestFocus()
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { back() }
        }
    }

    // Android 12 and older only: from 13 on, Back reaches the callback registered in onCreate.
    @SuppressLint("GestureBackNavigation")
    @Deprecated("Android 12 and older; later ones call the callback registered in onCreate")
    override fun onBackPressed() = back()

    private fun back() = clock.back { closed ->
        when {
            closed -> {}
            clock.web.canGoBack() -> clock.web.goBack()
            else -> finish()
        }
    }

    override fun onResume() {
        super.onResume()
        clock.resume()
        hideBars()
    }

    override fun onPause() {
        clock.pause()
        super.onPause()
    }

    override fun onDestroy() {
        clock.destroy()
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideBars()
    }

    override fun keepAwake(on: Boolean) {
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    override fun askLocation(origin: String, answer: GeolocationPermissions.Callback) {
        if (Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
            answer.invoke(origin, true, false)
            return
        }
        asking?.let { (o, a) -> a.invoke(o, false, false) }
        asking = origin to answer
        requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), ASK_LOCATION)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode != ASK_LOCATION) return
        val granted = grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED
        asking?.let { (origin, answer) -> answer.invoke(origin, granted, false) }
        asking = null
    }

    override fun openOutside(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show()
        }
    }

    override fun restart() = recreate()

    /** The clock fills the screen; system bars come back with a swipe. */
    private fun hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            // Android 15 and later draw behind the system bars anyway.
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT < 35) window.setDecorFitsSystemWindows(false)
            window.insetsController?.apply {
                hide(WindowInsets.Type.systemBars())
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        }
    }

    /** Keeps the page clear of a camera cutout and above the on-screen keyboard. */
    private fun fitAround(view: View) {
        view.setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val i = insets.getInsets(WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                v.setPadding(i.left, i.top, i.right, i.bottom)
            } else {
                @Suppress("DEPRECATION")
                val window = listOf(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
                var (l, t, r, b) = window
                if (Build.VERSION.SDK_INT >= 28) {
                    insets.displayCutout?.let {
                        l = maxOf(l, it.safeInsetLeft)
                        t = maxOf(t, it.safeInsetTop)
                        r = maxOf(r, it.safeInsetRight)
                        b = maxOf(b, it.safeInsetBottom)
                    }
                }
                v.setPadding(l, t, r, b)
            }
            insets
        }
    }

    companion object {
        /** Debug builds only: the site to open, in place of airclock.net. */
        const val EXTRA_BASE = "base"

        /** Debug builds only: forget the last address. */
        const val EXTRA_FRESH = "fresh"
        private const val ASK_LOCATION = 1
    }
}
