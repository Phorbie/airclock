package net.airclock.app

import android.app.UiModeManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.Configuration

/** Which screen the app runs on, as the page's ?app= names it (src/lib/app-ids.ts). */
object Platform {
    const val PHONE = "android"
    const val TV = "androidtv"
    const val FIRE_TV = "firetv"

    fun of(context: Context): String {
        val pm = context.packageManager
        if (pm.hasSystemFeature("amazon.hardware.fire_tv")) return FIRE_TV
        val ui = context.getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
        if (ui?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION || pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK)) return TV
        return PHONE
    }

    fun isTv(app: String) = app == TV || app == FIRE_TV

    fun debuggable(context: Context) = context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
}
