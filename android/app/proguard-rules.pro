# The page calls these by name (src/lib/app.ts).
-keepclassmembers class net.airclock.app.** {
    @android.webkit.JavascriptInterface <methods>;
}
