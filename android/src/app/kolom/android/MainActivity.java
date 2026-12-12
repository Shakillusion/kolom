package app.kolom.android;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.Window;
import android.webkit.WebView;

/** Home screen app: Write, Progress, Practice, Settings. */
public class MainActivity extends Activity {
    private WebView web;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window win = getWindow();
        boolean dark = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        int bg = dark ? 0xFF0C0D10 : 0xFFFFFFFF;
        win.setStatusBarColor(bg);
        win.setNavigationBarColor(bg);
        if (!dark && android.os.Build.VERSION.SDK_INT >= 26) {
            win.getDecorView().setSystemUiVisibility(0x2000 | 0x10); // light status + navigation bars
        }
        web = Web.create(this, null, false);
        web.setBackgroundColor(bg);
        setContentView(web);
        web.loadUrl("file:///android_asset/www/studio.html" + pageFrom(getIntent()));
        askMic(getIntent());
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        askMic(i);
        String p = i.getStringExtra("page");
        if (p != null) web.evaluateJavascript("window.__kolomShow && window.__kolomShow(" + org.json.JSONObject.quote(p) + ")", null);
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("window.__kolomResume && window.__kolomResume()", null);
    }

    /** The keyboard can't ask for the microphone itself, so it opens the app for that. */
    private boolean micAsked = false;
    private void askMic(Intent i) {
        if (i == null || !i.getBooleanExtra("askMic", false)) return;
        i.removeExtra("askMic");
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            android.widget.Toast.makeText(this, "Microphone is already allowed. Go back and tap the mic.", android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        micAsked = true;
        requestPermissions(new String[] { android.Manifest.permission.RECORD_AUDIO }, 7);
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code != 7 || !micAsked) return;
        micAsked = false;
        boolean ok = res.length > 0 && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
        android.widget.Toast.makeText(this, ok ? "Microphone allowed. Tap the mic on Kolom Keyboard to talk." : "Voice typing needs the microphone.", android.widget.Toast.LENGTH_LONG).show();
        if (ok) moveTaskToBack(true);
    }

    private String pageFrom(Intent i) {
        String p = i == null ? null : i.getStringExtra("page");
        return p == null ? "" : "?page=" + p;
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.__kolomBack ? window.__kolomBack() : false", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String value) {
                if (!"true".equals(value)) finish();
            }
        });
    }
}
