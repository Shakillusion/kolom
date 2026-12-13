package app.kolom.android;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** A locked-down WebView that only shows Kolom's own pages from the app's assets. */
final class Web {
    private Web() { }

    static WebView create(final Context a, Bridge.Host host, boolean transparent) {
        WebView w = new WebView(a);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        // Kolom's pages are local files: never use a cached copy, so an app update always shows the new keyboard.
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setSupportZoom(false);
        if (transparent) w.setBackgroundColor(Color.TRANSPARENT);
        w.setVerticalScrollBarEnabled(false);
        w.addJavascriptInterface(new Bridge(a, w, host), "KolomNative");
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("https".equals(u.getScheme())) {
                    try { a.startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { }
                }
                return true;
            }
        });
        freshAfterUpdate(a, w);
        return w;
    }

    /** After an update, drop everything the WebView kept from the old version (cached scripts and styles). */
    private static void freshAfterUpdate(Context a, WebView w) {
        android.content.SharedPreferences p = a.getSharedPreferences("kolom_web", Context.MODE_PRIVATE);
        if (!BuildInfo.VERSION.equals(p.getString("version", ""))) {
            w.clearCache(true);
            p.edit().putString("version", BuildInfo.VERSION).apply();
        }
    }
}
