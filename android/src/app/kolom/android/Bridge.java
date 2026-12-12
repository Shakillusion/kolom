package app.kolom.android;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** The JavaScript side calls these as window.KolomNative.* */
public class Bridge {
    /** The screen hosting the page: the app, the selection sheet, or the keyboard. */
    public interface Host {
        String initialText();
        boolean readOnly();
        void finishWith(String text);
        void close();
    }

    /** Extra calls only the Kolom keyboard answers. */
    public interface Keys {
        void key(String op, String arg);
        String field();
    }

    private final Context ctx;
    private final WebView web;
    private final Host host;
    private final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());

    public Bridge(Context ctx, WebView web, Host host) {
        this.ctx = ctx;
        this.web = web;
        this.host = host;
        this.prefs = ctx.getSharedPreferences("kolom", Context.MODE_PRIVATE);
    }

    private void ui(Runnable r) { main.post(r); }

    /** Runs on the main thread and waits for the answer (InputConnection calls must happen there). */
    private String uiGet(final java.util.concurrent.Callable<String> c) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            try { return c.call(); } catch (Exception e) { return ""; }
        }
        final String[] out = { "" };
        final CountDownLatch done = new CountDownLatch(1);
        main.post(new Runnable() { public void run() {
            try { out[0] = c.call(); } catch (Exception ignored) { }
            done.countDown();
        }});
        try { done.await(3, TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
        return out[0] == null ? "" : out[0];
    }

    @JavascriptInterface public String getSettings() { return prefs.getString("settings", ""); }
    @JavascriptInterface public void saveSettings(String json) { prefs.edit().putString("settings", json).apply(); }
    @JavascriptInterface public String getJournal() { return prefs.getString("journal", ""); }
    @JavascriptInterface public void setJournal(String json) { prefs.edit().putString("journal", json).apply(); }
    @JavascriptInterface public String version() { return BuildInfo.VERSION; }

    @JavascriptInterface public boolean isDark() {
        int mode = ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    @JavascriptInterface public void copy(final String text) {
        ui(new Runnable() { public void run() {
            ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
            cm.setPrimaryClip(ClipData.newPlainText("Kolom", text));
            if (android.os.Build.VERSION.SDK_INT < 33) Toast.makeText(ctx, "Copied", Toast.LENGTH_SHORT).show();
        }});
    }

    @JavascriptInterface public String paste() {
        return uiGet(new java.util.concurrent.Callable<String>() { public String call() {
            ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
            ClipData clip = cm.getPrimaryClip();
            if (clip == null || clip.getItemCount() == 0) return "";
            CharSequence t = clip.getItemAt(0).coerceToText(ctx);
            return t == null ? "" : t.toString();
        }});
    }

    @JavascriptInterface public void toast(final String msg) {
        ui(new Runnable() { public void run() { Toast.makeText(ctx, msg, Toast.LENGTH_SHORT).show(); }});
    }

    private void start(Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { ctx.startActivity(i); } catch (Exception ignored) { }
    }

    @JavascriptInterface public void openSettings() {
        ui(new Runnable() { public void run() {
            Intent i = new Intent(ctx, MainActivity.class);
            i.putExtra("page", "settings");
            i.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
            start(i);
            if (host != null) host.close();
        }});
    }

    @JavascriptInterface public void openApp(final String page) {
        ui(new Runnable() { public void run() {
            Intent i = new Intent(ctx, MainActivity.class);
            if (page != null && page.length() > 0) i.putExtra("page", page);
            i.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
            start(i);
        }});
    }

    @JavascriptInterface public void openUrl(final String url) {
        if (url == null || !url.startsWith("https://")) return;
        ui(new Runnable() { public void run() { start(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }});
    }

    /* ----- keyboard setup (from the app's Settings page) ----- */
    @JavascriptInterface public boolean keyboardEnabled() {
        InputMethodManager imm = (InputMethodManager) ctx.getSystemService(Context.INPUT_METHOD_SERVICE);
        for (android.view.inputmethod.InputMethodInfo i : imm.getEnabledInputMethodList()) {
            if (i.getPackageName().equals(ctx.getPackageName())) return true;
        }
        return false;
    }

    @JavascriptInterface public boolean keyboardActive() {
        String id = Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
        return id != null && id.startsWith(ctx.getPackageName() + "/");
    }

    @JavascriptInterface public void enableKeyboard() {
        ui(new Runnable() { public void run() { start(new Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)); }});
    }

    @JavascriptInterface public void pickKeyboard() {
        ui(new Runnable() { public void run() {
            InputMethodManager imm = (InputMethodManager) ctx.getSystemService(Context.INPUT_METHOD_SERVICE);
            imm.showInputMethodPicker();
        }});
    }

    /* ----- host ----- */
    @JavascriptInterface public String initialText() {
        return host == null ? "" : uiGet(new java.util.concurrent.Callable<String>() { public String call() { return host.initialText(); }});
    }
    @JavascriptInterface public boolean readOnly() { return host == null || host.readOnly(); }

    @JavascriptInterface public void replace(final String text) {
        ui(new Runnable() { public void run() { if (host != null) host.finishWith(text); }});
    }

    @JavascriptInterface public void close() {
        ui(new Runnable() { public void run() { if (host != null) host.close(); }});
    }

    /* ----- keyboard ----- */
    @JavascriptInterface public boolean isKeyboard() { return host instanceof Keys; }

    @JavascriptInterface public void k(final String op, final String arg) {
        if (!(host instanceof Keys)) return;
        ui(new Runnable() { public void run() { ((Keys) host).key(op, arg); }});
    }

    @JavascriptInterface public String field() {
        if (!(host instanceof Keys)) return "{}";
        return uiGet(new java.util.concurrent.Callable<String>() { public String call() { return ((Keys) host).field(); }});
    }

    /** Async HTTP for the AI engine. Answers through window.__kolomHttpDone(id, status, body, error). */
    @JavascriptInterface public void http(final String id, final String reqJson) {
        new Thread(new Runnable() { public void run() {
            int status = 0;
            String body = "", error = null;
            HttpURLConnection c = null;
            try {
                JSONObject req = new JSONObject(reqJson);
                String url = req.getString("url");
                if (!url.startsWith("https://") && !url.startsWith("http://")) throw new Exception("bad url");
                c = (HttpURLConnection) new URL(url).openConnection();
                int timeout = req.optInt("timeout", 90000);
                c.setConnectTimeout(Math.min(timeout, 20000));
                c.setReadTimeout(timeout);
                c.setRequestMethod(req.optString("method", "GET"));
                c.setRequestProperty("User-Agent", "Kolom/" + BuildInfo.VERSION + " (Android)");
                JSONObject h = req.optJSONObject("headers");
                if (h != null) {
                    Iterator<String> keys = h.keys();
                    while (keys.hasNext()) { String k = keys.next(); c.setRequestProperty(k, h.getString(k)); }
                }
                if (req.has("body") && !req.isNull("body")) {
                    byte[] data = req.getString("body").getBytes("UTF-8");
                    c.setDoOutput(true);
                    c.setFixedLengthStreamingMode(data.length);
                    OutputStream os = c.getOutputStream();
                    os.write(data);
                    os.close();
                }
                status = c.getResponseCode();
                InputStream is = status >= 400 ? c.getErrorStream() : c.getInputStream();
                if (is != null) {
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
                    is.close();
                    body = bo.toString("UTF-8");
                }
            } catch (java.net.SocketTimeoutException e) {
                error = "timeout";
            } catch (Exception e) {
                error = String.valueOf(e.getMessage());
            } finally {
                if (c != null) c.disconnect();
            }
            final String js = "window.__kolomHttpDone(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(body)
                    + "," + (error == null ? "null" : JSONObject.quote(error)) + ")";
            web.post(new Runnable() { public void run() { web.evaluateJavascript(js, null); }});
        }}).start();
    }
}
