package net.airclock.app

/**
 * The addresses the app opens. The design lives in the clock's address (its
 * #hash, src/lib/link.ts), so the app keeps the clock's last address and opens
 * it again next time. Plain string work, so the tests run without a device.
 */
object Address {
    private val PARTS = Regex("""^([a-zA-Z][a-zA-Z0-9+.-]*)://([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$""")

    /** Query keys of pages that aren't the clock on this screen: a phone editing another screen, a link into the editor. */
    private val PASSING = setOf("remote", "screen", "edit")

    /**
     * What to open: the clock's [last] address if it is worth keeping, or else
     * [base] (with [fallback], a query such as "p=desk", when given), marked with
     * the platform [app] so the page knows it is in an app (src/legacy/loader.ts).
     */
    fun start(base: String, last: String?, app: String, fallback: String? = null): String {
        val from = last?.takeIf { worthKeeping(base, it) }
            ?: if (fallback != null) withQuery(base, fallback) else base
        return withApp(from, app)
    }

    /** [url] with app=[app] in its query, in place of any already there. */
    fun withApp(url: String, app: String): String {
        val hashAt = url.indexOf('#')
        val head = if (hashAt < 0) url else url.substring(0, hashAt)
        val hash = if (hashAt < 0) "" else url.substring(hashAt)
        val q = head.indexOf('?')
        val path = if (q < 0) head else head.substring(0, q)
        val kept = if (q < 0) emptyList() else head.substring(q + 1).split('&').filter { it.isNotEmpty() && key(it) != "app" }
        return path + "?" + (kept + "app=$app").joinToString("&") + hash
    }

    private fun withQuery(url: String, query: String): String {
        val hashAt = url.indexOf('#')
        val head = if (hashAt < 0) url else url.substring(0, hashAt)
        val hash = if (hashAt < 0) "" else url.substring(hashAt)
        return head + (if ('?' in head) "&" else "?") + query + hash
    }

    private fun key(param: String) = param.substringBefore('=')

    private fun parts(url: String) = PARTS.matchEntire(url.trim())?.groupValues

    /** Scheme, host and port, with the default port spelled out. */
    private fun origin(p: List<String>): String {
        val scheme = p[1].lowercase()
        val host = p[2].substringAfterLast('@').lowercase()
        val port = if (':' in host.substringAfterLast(']')) "" else if (scheme == "https") ":443" else if (scheme == "http") ":80" else ""
        return "$scheme://$host$port"
    }

    /** Whether [url] is on the same site as [base]: same scheme, host and port. */
    fun isOurs(base: String, url: String): Boolean {
        val a = parts(base) ?: return false
        val b = parts(url) ?: return false
        return origin(a) == origin(b)
    }

    /** Whether [url] is the clock itself, worth opening again next time. */
    fun worthKeeping(base: String, url: String): Boolean {
        if (!isOurs(base, url)) return false
        val a = parts(base) ?: return false
        val b = parts(url) ?: return false
        if (b[3].ifEmpty { "/" } != a[3].ifEmpty { "/" }) return false
        val keys = b[4].removePrefix("?").split('&').map(::key)
        return keys.none { it in PASSING }
    }
}
