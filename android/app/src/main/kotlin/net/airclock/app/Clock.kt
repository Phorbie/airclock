package net.airclock.app

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/** What the app, or the screensaver, around a [Clock] does for it. */
interface ClockHost {
    /** Keep the screen on, or let it sleep: the page's Keep this screen on. */
    fun keepAwake(on: Boolean) {}

    /** The page asked where this device is, for the weather. */
    fun askLocation(origin: String, answer: GeolocationPermissions.Callback) = answer.invoke(origin, false, false)

    /** A link to another site, which opens outside the app. */
    fun openOutside(url: String) {}

    /** The page's renderer stopped, out of memory usually: start again. */
    fun restart()
}

/**
 * airclock.net in a WebView, for the app (MainActivity) and the screensaver
 * (ClockDream). The page does everything; this opens it with ?app=, keeps its
 * last address, answers its messages (src/lib/app.ts) and says so when the
 * first visit can't reach the site. After that the site's offline cache keeps
 * the clock running without a connection.
 */
@SuppressLint("SetJavaScriptEnabled")
class Clock(
    context: Context,
    private val base: String,
    private val host: ClockHost,
    interactive: Boolean,
    /** Whether to keep the address for next time; the screensaver only shows it. */
    private val remember: Boolean = interactive,
) {
    val view = FrameLayout(context)
    val web = WebView(context)
    private val notice: View
    private val main = Handler(Looper.getMainLooper())
    private val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private var failed = false
    private var wait = FIRST_RETRY
    private val retry = Runnable { web.reload() }

    init {
        if (Platform.debuggable(context)) WebView.setWebContentsDebuggingEnabled(true)
        view.setBackgroundColor(PAPER)
        web.setBackgroundColor(PAPER)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            // Alarms and sleep sounds start on their own, with no tap first.
            mediaPlaybackRequiresUserGesture = false
            // The clock sizes its own text to fit the screen.
            textZoom = 100
            setGeolocationEnabled(interactive)
            allowFileAccess = false
            allowContentAccess = false
        }
        web.isFocusable = interactive
        web.isFocusableInTouchMode = interactive
        web.addJavascriptInterface(Bridge(), "AirClockApp")
        web.webViewClient = Client()
        web.webChromeClient = Chrome()
        view.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        notice = notice(context)
        notice.visibility = View.GONE
        view.addView(notice, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    /** Opens the clock: its last address, or [fallback] (a query such as "p=desk") on a first visit. */
    fun start(app: String, fresh: Boolean = false, fallback: String? = null) {
        val last = if (fresh) null else saved.getString(LAST, null)
        web.loadUrl(Address.start(base, last, app, fallback))
    }

    /** Back: the page closes what is open, or says nothing was ([done] gets false). */
    fun back(done: (Boolean) -> Unit) {
        if (failed) return done(false)
        web.evaluateJavascript(BACK) { done(it == "true") }
    }

    private var gone = false

    fun resume() {
        if (!gone) web.onResume()
    }

    fun pause() {
        if (gone) return
        keep(web.url)
        web.onPause()
    }

    /** Keeps the clock's address for next time; the design changes it with replaceState. */
    private fun keep(url: String?) {
        if (remember && !failed && url != null && Address.worthKeeping(base, url)) saved.edit().putString(LAST, url).apply()
    }

    fun destroy() {
        if (gone) return
        gone = true
        main.removeCallbacksAndMessages(null)
        (web.parent as? ViewGroup)?.removeView(web)
        web.destroy()
    }

    /** The page's messages arrive here, off the main thread. */
    private inner class Bridge {
        @JavascriptInterface
        fun post(json: String) {
            val msg = try {
                JSONObject(json)
            } catch (e: Exception) {
                return
            }
            when (msg.optString("t")) {
                "awake" -> {
                    val on = msg.optBoolean("on")
                    main.post { host.keepAwake(on) }
                }
            }
        }
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
            request.isForMainFrame && leaves(request.url.toString())

        @Deprecated("Android 6 and older")
        override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean = leaves(url)

        override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
            failed = false
        }

        override fun onPageFinished(view: WebView, url: String) {
            main.removeCallbacks(retry)
            if (failed) {
                notice.visibility = View.VISIBLE
                web.visibility = View.INVISIBLE
                main.postDelayed(retry, wait)
                wait = (wait * 2).coerceAtMost(LAST_RETRY)
            } else {
                notice.visibility = View.GONE
                web.visibility = View.VISIBLE
                wait = FIRST_RETRY
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) failed = true
        }

        @Deprecated("Android 5; called for the page itself only")
        override fun onReceivedError(view: WebView, errorCode: Int, description: String?, failingUrl: String?) {
            failed = true
        }

        override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) = keep(url)

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            main.post { host.restart() }
            return true
        }
    }

    private fun leaves(url: String): Boolean {
        if (Address.isOurs(base, url)) return false
        host.openOutside(url)
        return true
    }

    private inner class Chrome : WebChromeClient() {
        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            if (Address.isOurs(base, origin)) host.askLocation(origin, callback) else callback.invoke(origin, false, false)
        }

        // No grey play button over a video before it starts.
        override fun getDefaultVideoPoster(): Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
    }

    /** What shows when the first visit can't reach the site. */
    private fun notice(context: Context): View {
        val dp = context.resources.displayMetrics.density
        return LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(PAPER)
            val pad = (32 * dp).toInt()
            setPadding(pad, pad, pad, pad)
            addView(
                ImageView(context).apply { setImageResource(R.mipmap.ic_launcher_foreground) },
                LinearLayout.LayoutParams((144 * dp).toInt(), (144 * dp).toInt()),
            )
            addView(text(context, R.string.offline_title, 26f, INK))
            addView(text(context, R.string.offline_body, 18f, DIM))
        }
    }

    private fun text(context: Context, id: Int, sp: Float, color: Int) = TextView(context).apply {
        setText(id)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
        setTextColor(color)
        gravity = Gravity.CENTER
        setPadding(0, (8 * context.resources.displayMetrics.density).toInt(), 0, 0)
    }

    companion object {
        val PAPER = Color.rgb(0x0b, 0x0b, 0x0d)
        val INK = Color.rgb(0xec, 0xec, 0xee)
        val DIM = Color.rgb(0x9a, 0x9a, 0xa2)
        const val PREFS = "clock"
        const val LAST = "last"
        const val FIRST_RETRY = 5_000L
        const val LAST_RETRY = 60_000L

        /** Asks the page to go back (src/lib/spatial.ts back()); false when nothing was open. */
        const val BACK = "(function(){try{return !!(window.AirClock&&AirClock.back())}catch(e){return false}})()"
    }
}
