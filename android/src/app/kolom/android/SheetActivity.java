package app.kolom.android;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.Window;
import android.webkit.WebView;

/**
 * Opens from the text-selection menu of any app ("Kolom"), or from Share.
 * Shows fixes and tones as a bottom sheet; Replace sends the text back to that app.
 */
public class SheetActivity extends Activity implements Bridge.Host {
    private String text = "";
    private boolean readOnly = true;
    private WebView web;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        Intent i = getIntent();
        if (Intent.ACTION_PROCESS_TEXT.equals(i.getAction())) {
            CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
            text = t == null ? "" : t.toString();
            readOnly = i.getBooleanExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, false);
        } else if (Intent.ACTION_SEND.equals(i.getAction())) {
            CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            text = t == null ? "" : t.toString();
            readOnly = true;
        }
        Window win = getWindow();
        win.setStatusBarColor(0x00000000);
        win.setNavigationBarColor(0x00000000);
        web = Web.create(this, this, true);
        setContentView(web);
        web.loadUrl("file:///android_asset/www/sheet.html");
    }

    @Override public String initialText() { return text; }
    @Override public boolean readOnly() { return readOnly; }

    @Override public void finishWith(String result) {
        if (!readOnly) {
            Intent out = new Intent();
            out.putExtra(Intent.EXTRA_PROCESS_TEXT, result);
            setResult(RESULT_OK, out);
        }
        finish();
        overridePendingTransition(0, android.R.anim.fade_out);
    }

    @Override public void close() {
        finish();
        overridePendingTransition(0, android.R.anim.fade_out);
    }

    @Override public void onBackPressed() {
        finish();
        overridePendingTransition(0, android.R.anim.fade_out);
    }
}
