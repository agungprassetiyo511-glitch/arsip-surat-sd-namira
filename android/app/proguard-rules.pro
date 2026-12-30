# Keep JavascriptInterface methods for WebView bridge
-keepclassmembers class id.sch.sdnamira.arsipsurat.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
