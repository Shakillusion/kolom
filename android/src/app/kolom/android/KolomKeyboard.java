package app.kolom.android;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.ArrayList;
import java.util.Locale;
import android.view.textservice.SentenceSuggestionsInfo;
import android.view.textservice.SpellCheckerSession;
import android.view.textservice.SuggestionsInfo;
import android.view.textservice.TextInfo;
import android.view.textservice.TextServicesManager;
import org.json.JSONArray;
import android.inputmethodservice.InputMethodService;
import android.os.Build;
import android.text.InputType;
import android.text.TextUtils;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.ExtractedText;
import android.view.inputmethod.ExtractedTextRequest;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebView;
import android.widget.FrameLayout;

import org.json.JSONObject;

/** The Kolom keyboard: keys and the Kolom toolbar are drawn by assets/www/keyboard.html. */
public class KolomKeyboard extends InputMethodService implements Bridge.Host, Bridge.Keys {
    private FrameLayout root;
    private WebView web;
    private int heightDp = 276;
    private int heightPx = -1;
    private int navPad = 0;
    /** What Kolom is working on: the selection, or the whole box. */
    private boolean hadSelection = false;
    /** Where Kolom's last replacement sits, so a tone swap can replace it again (-1: the whole box). */
    private int lastStart = -1, lastEnd = -1;

    private SpeechRecognizer speech;

    private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }

    private void voiceEvent(String ev, String text) {
        js("window.__kbVoice && window.__kbVoice(" + JSONObject.quote(ev) + "," + JSONObject.quote(text == null ? "" : text) + ")");
    }

    private void stopVoice() {
        if (speech != null) {
            try { speech.cancel(); speech.destroy(); } catch (Exception ignored) { }
            speech = null;
        }
    }

    /** Voice typing through the phone's speech service; the words go into the box. */
    private void startVoice(String lang) {
        stopVoice();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { voiceEvent("perm", ""); return; }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { voiceEvent("none", ""); return; }
        speech = SpeechRecognizer.createSpeechRecognizer(this);
        speech.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle b) { voiceEvent("ready", ""); }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float rms) { }
            @Override public void onBufferReceived(byte[] buf) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onEvent(int type, Bundle b) { }
            @Override public void onPartialResults(Bundle b) {
                ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (r != null && !r.isEmpty()) voiceEvent("partial", r.get(0));
            }
            @Override public void onResults(Bundle b) {
                ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String text = r != null && !r.isEmpty() ? r.get(0) : "";
                InputConnection ic = getCurrentInputConnection();
                if (ic != null && text.length() > 0) {
                    CharSequence before = ic.getTextBeforeCursor(1, 0);
                    boolean space = before != null && before.length() > 0 && !Character.isWhitespace(before.charAt(0));
                    ic.commitText((space ? " " : "") + text, 1);
                }
                stopVoice();
                voiceEvent("done", "");
            }
            @Override public void onError(int code) {
                stopVoice();
                String msg;
                switch (code) {
                    case SpeechRecognizer.ERROR_NO_MATCH: case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: msg = "Didn't catch that. Tap Try again and speak."; break;
                    case SpeechRecognizer.ERROR_NETWORK: case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: msg = "Voice typing needs internet"; break;
                    case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: voiceEvent("perm", ""); return;
                    case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: msg = "The microphone is busy. Try again."; break;
                    default: msg = "Voice typing stopped (error " + code + ")"; break;
                }
                voiceEvent("error", msg);
            }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        speech.startListening(i);
    }

    private boolean dark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private int px(int dp) { return Math.round(dp * getResources().getDisplayMetrics().density); }

    @Override public View onCreateInputView() {
        if (web != null) { web.destroy(); web = null; }
        root = new FrameLayout(this);
        root.setBackgroundColor(dark() ? 0xFF16171B : 0xFFE8EAEE);
        web = Web.create(this, this, true);
        float density = getResources().getDisplayMetrics().density;
        web.getSettings().setUseWideViewPort(false);
        web.getSettings().setLoadWithOverviewMode(false);
        web.setInitialScale(Math.round(density * 100));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, px(heightDp)));
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                int b = Build.VERSION.SDK_INT >= 30 ? in.getInsets(WindowInsets.Type.navigationBars()).bottom : 0;
                if (b != navPad) { navPad = b; v.setPadding(0, 0, 0, b); }
                return in;
            }
        });
        web.loadUrl("file:///android_asset/www/keyboard.html");
        return root;
    }

    @Override public boolean onEvaluateFullscreenMode() { return false; }

    @Override public void onStartInputView(EditorInfo info, boolean restarting) {
        super.onStartInputView(info, restarting);
        if (web != null) web.evaluateJavascript("window.__kbStart && window.__kbStart(" + field() + ")", null);
    }

    @Override public void onFinishInputView(boolean finishing) {
        super.onFinishInputView(finishing);
        stopVoice();
        if (web != null) web.evaluateJavascript("window.__kbEnd && window.__kbEnd()", null);
    }

    @Override public void onUpdateSelection(int os, int oe, int ns, int ne, int cs, int ce) {
        super.onUpdateSelection(os, oe, ns, ne, cs, ce);
        // Bangla typing keeps the word as "composing" text; if the cursor leaves it, keep the word as it is.
        if (cs != -1 && (ns != ne || ns != ce)) {
            InputConnection ic = getCurrentInputConnection();
            if (ic != null) ic.finishComposingText();
            if (web != null) web.evaluateJavascript("window.__kbBnReset && window.__kbBnReset()", null);
        }
        if (web != null) web.evaluateJavascript("window.__kbCaps && window.__kbCaps(" + caps() + "," + (ns != ne) + "," + sentence() + ","
                + JSONObject.quote(ns == ne ? currentWord() : "") + ")", null);
    }

    /** The letters right before the cursor, if the cursor is at the end of a word. */
    private String currentWord() {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null || !suggestHere()) return "";
        CharSequence after = ic.getTextAfterCursor(1, 0);
        if (after != null && after.length() > 0 && (Character.isLetter(after.charAt(0)) || after.charAt(0) == '\'')) return "";
        CharSequence b = ic.getTextBeforeCursor(48, 0);
        if (b == null) return "";
        int i = b.length();
        while (i > 0 && (Character.isLetter(b.charAt(i - 1)) || b.charAt(i - 1) == '\'')) i--;
        return b.subSequence(i, b.length()).toString();
    }

    /** Suggestions only in ordinary text boxes: never passwords, emails, links or numbers. */
    private boolean suggestHere() {
        EditorInfo ei = getCurrentInputEditorInfo();
        if (ei == null || password(ei)) return false;
        int cls = ei.inputType & InputType.TYPE_MASK_CLASS, v = ei.inputType & InputType.TYPE_MASK_VARIATION;
        if (cls != InputType.TYPE_CLASS_TEXT) return false;
        return v != InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS && v != InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS
                && v != InputType.TYPE_TEXT_VARIATION_URI;
    }

    /* ----- the phone's own spell checker (Settings > Languages & input > Spell checker) ----- */
    private SpellCheckerSession spell;
    private boolean spellTried = false;
    private String spellWord = "";

    private void spellCheck(String word) {
        if (!spellTried) {
            spellTried = true;
            try {
                TextServicesManager tsm = (TextServicesManager) getSystemService(TEXT_SERVICES_MANAGER_SERVICE);
                if (tsm != null) spell = tsm.newSpellCheckerSession(null, Locale.US, new SpellCheckerSession.SpellCheckerSessionListener() {
                    @Override public void onGetSuggestions(SuggestionsInfo[] results) { }
                    @Override public void onGetSentenceSuggestions(SentenceSuggestionsInfo[] results) {
                        if (results == null || results.length == 0 || results[0] == null || results[0].getSuggestionsCount() == 0) return;
                        SuggestionsInfo si = results[0].getSuggestionsInfoAt(0);
                        int attr = si.getSuggestionsAttributes();
                        boolean inDict = (attr & SuggestionsInfo.RESULT_ATTR_IN_THE_DICTIONARY) != 0;
                        boolean typo = (attr & SuggestionsInfo.RESULT_ATTR_LOOKS_LIKE_TYPO) != 0;
                        JSONArray list = new JSONArray();
                        for (int i = 0; i < si.getSuggestionsCount() && i < 5; i++) list.put(si.getSuggestionAt(i));
                        js("window.__kbSpell && window.__kbSpell(" + JSONObject.quote(spellWord) + "," + (inDict && !typo) + "," + list.toString() + ")");
                    }
                }, false);
            } catch (Exception e) {
                spell = null;
            }
        }
        if (spell == null) return;
        spellWord = word;
        try { spell.getSentenceSuggestions(new TextInfo[] { new TextInfo(word) }, 5); } catch (Exception ignored) { }
    }

    /** Replaces the word being typed with the chosen suggestion, then a space. */
    private void pick(String word) {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return;
        CharSequence b = ic.getTextBeforeCursor(48, 0);
        int n = 0;
        if (b != null) {
            int i = b.length();
            while (i > 0 && (Character.isLetter(b.charAt(i - 1)) || b.charAt(i - 1) == '\'')) i--;
            n = b.length() - i;
        }
        CharSequence a = ic.getTextAfterCursor(1, 0);
        boolean spaceAfter = a != null && a.length() > 0 && Character.isWhitespace(a.charAt(0));
        ic.beginBatchEdit();
        if (n > 0) ic.deleteSurroundingText(n, 0);
        ic.commitText(spaceAfter ? word : word + " ", 1);
        ic.endBatchEdit();
    }

    /** Kolom's own sentence rule: capital at the start of the box or after . ? ! / a new line. Off for emails, links, passwords, numbers. */
    private boolean sentence() {
        InputConnection ic = getCurrentInputConnection();
        EditorInfo ei = getCurrentInputEditorInfo();
        if (ic == null || ei == null || password(ei)) return false;
        int cls = ei.inputType & InputType.TYPE_MASK_CLASS, v = ei.inputType & InputType.TYPE_MASK_VARIATION;
        if (cls != InputType.TYPE_CLASS_TEXT) return false;
        if (v == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || v == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS
                || v == InputType.TYPE_TEXT_VARIATION_URI || v == InputType.TYPE_TEXT_VARIATION_FILTER) return false;
        CharSequence before = ic.getTextBeforeCursor(64, 0);
        if (before == null) return false;
        return TextUtils.getCapsMode(before, before.length(), TextUtils.CAP_MODE_SENTENCES) != 0;
    }

    private boolean caps() {
        InputConnection ic = getCurrentInputConnection();
        EditorInfo ei = getCurrentInputEditorInfo();
        if (ic == null || ei == null || ei.inputType == InputType.TYPE_NULL) return false;
        return ic.getCursorCapsMode(ei.inputType) != 0;
    }

    private boolean password(EditorInfo ei) {
        if (ei == null) return false;
        int cls = ei.inputType & InputType.TYPE_MASK_CLASS, v = ei.inputType & InputType.TYPE_MASK_VARIATION;
        if (cls == InputType.TYPE_CLASS_TEXT) {
            return v == InputType.TYPE_TEXT_VARIATION_PASSWORD || v == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                    || v == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD;
        }
        return cls == InputType.TYPE_CLASS_NUMBER && v == InputType.TYPE_NUMBER_VARIATION_PASSWORD;
    }

    /** Field details for the page: enter-key label, number field, password (Kolom's AI is off there). */
    @Override public String field() {
        EditorInfo ei = getCurrentInputEditorInfo();
        JSONObject o = new JSONObject();
        try {
            String action = "enter";
            if (ei != null && (ei.imeOptions & EditorInfo.IME_FLAG_NO_ENTER_ACTION) == 0) {
                switch (ei.imeOptions & EditorInfo.IME_MASK_ACTION) {
                    case EditorInfo.IME_ACTION_GO: action = "go"; break;
                    case EditorInfo.IME_ACTION_SEARCH: action = "search"; break;
                    case EditorInfo.IME_ACTION_SEND: action = "send"; break;
                    case EditorInfo.IME_ACTION_NEXT: action = "next"; break;
                    case EditorInfo.IME_ACTION_DONE: action = "done"; break;
                    default: break;
                }
            }
            int cls = ei == null ? 0 : ei.inputType & InputType.TYPE_MASK_CLASS;
            o.put("action", action);
            o.put("multiline", ei != null && cls == InputType.TYPE_CLASS_TEXT && (ei.inputType & (InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_IME_MULTI_LINE)) != 0);
            o.put("password", password(ei));
            o.put("numbers", cls == InputType.TYPE_CLASS_NUMBER || cls == InputType.TYPE_CLASS_PHONE);
            o.put("caps", caps());
            o.put("sentence", sentence());
            o.put("suggest", suggestHere());
            o.put("word", currentWord());
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            int w = root != null && root.getWidth() > 0 ? root.getWidth() : dm.widthPixels;
            o.put("dp", w / dm.density);
        } catch (Exception ignored) { }
        return o.toString();
    }

    private ExtractedText extracted(InputConnection ic) {
        ExtractedTextRequest r = new ExtractedTextRequest();
        r.hintMaxChars = 100000;
        return ic.getExtractedText(r, 0);
    }

    /** The text Kolom should check: the selection if there is one, otherwise the whole box. */
    @Override public String initialText() {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null || password(getCurrentInputEditorInfo())) return "";
        CharSequence sel = ic.getSelectedText(0);
        hadSelection = !TextUtils.isEmpty(sel);
        if (hadSelection) return sel.toString();
        ExtractedText et = extracted(ic);
        if (et != null && et.text != null) return et.text.toString();
        CharSequence b = ic.getTextBeforeCursor(20000, 0), a = ic.getTextAfterCursor(20000, 0);
        return (b == null ? "" : b.toString()) + (a == null ? "" : a.toString());
    }

    @Override public boolean readOnly() { return false; }

    /** Puts Kolom's text into the box in place of what was checked. */
    @Override public void finishWith(String text) {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return;
        ic.beginBatchEdit();
        if (hadSelection) {
            ic.commitText(text, 1);
            ExtractedText et = extracted(ic);
            if (et != null) { lastEnd = et.startOffset + et.selectionEnd; lastStart = lastEnd - text.length(); }
            else { lastStart = -1; lastEnd = -1; }
        } else {
            replaceAll(ic, text);
            lastStart = -1; lastEnd = -1;
        }
        ic.endBatchEdit();
    }

    private void replaceAll(InputConnection ic, String text) {
        ExtractedText et = extracted(ic);
        if (et != null && et.text != null) {
            ic.setSelection(0, et.text.length());
        } else {
            CharSequence b = ic.getTextBeforeCursor(20000, 0), a = ic.getTextAfterCursor(20000, 0);
            ic.deleteSurroundingText(b == null ? 0 : b.length(), a == null ? 0 : a.length());
        }
        ic.commitText(text, 1);
    }

    /** A tone swap or undo: replaces Kolom's previous text with this one. */
    private void again(String text) {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return;
        ic.beginBatchEdit();
        if (hadSelection && lastStart >= 0) {
            ic.setSelection(lastStart, lastEnd);
            ic.commitText(text, 1);
            lastEnd = lastStart + text.length();
        } else {
            replaceAll(ic, text);
        }
        ic.endBatchEdit();
    }

    @Override public void close() { }

    private void keyCode(InputConnection ic, int code) {
        ic.sendKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
        ic.sendKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
    }

    @Override public void key(String op, String arg) {
        InputConnection ic = getCurrentInputConnection();
        switch (op) {
            case "tap": {
                String mode = arg.contains(":") ? arg.substring(0, arg.indexOf(':')) : "h";
                String kind = arg.contains(":") ? arg.substring(arg.indexOf(':') + 1) : "key";
                if (mode.contains("h") && web != null) web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP, HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING);
                if (mode.contains("s")) {
                    android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
                    int fx = "del".equals(kind) ? android.media.AudioManager.FX_KEYPRESS_DELETE
                            : "space".equals(kind) ? android.media.AudioManager.FX_KEYPRESS_SPACEBAR
                            : "enter".equals(kind) ? android.media.AudioManager.FX_KEYPRESS_RETURN
                            : android.media.AudioManager.FX_KEYPRESS_STANDARD;
                    if (am != null) am.playSoundEffect(fx, -1);
                }
                return;
            }
            case "height": {
                String[] p = arg.split(",");
                float h = Float.parseFloat(p[0]);
                float cssW = p.length > 1 ? Float.parseFloat(p[1]) : 0;
                int viewW = web != null && web.getWidth() > 0 ? web.getWidth() : getResources().getDisplayMetrics().widthPixels;
                int hpx = cssW > 0 ? Math.round(h * viewW / cssW) : px(Math.round(h));
                if (web != null && hpx != heightPx) {
                    heightPx = hpx;
                    ViewGroup.LayoutParams lp = web.getLayoutParams();
                    lp.height = hpx;
                    web.setLayoutParams(lp);
                }
                return;
            }
            case "hide": requestHideSelf(0); return;
            case "switch": {
                if (Build.VERSION.SDK_INT >= 28 && switchToNextInputMethod(false)) return;
                ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showInputMethodPicker();
                return;
            }
            case "picker": ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showInputMethodPicker(); return;
            case "voice": startVoice(arg.length() > 0 ? arg : "en-US"); return;
            case "voiceStop": stopVoice(); return;
            case "askmic": {
                Intent i = new Intent(this, MainActivity.class);
                i.putExtra("askMic", true);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return;
            }
            default: break;
        }
        if (ic == null) return;
        switch (op) {
            case "text": ic.commitText(arg, 1); break;
            case "spell": spellCheck(arg); break;
            case "compose": ic.setComposingText(arg, 1); break;
            case "finish": ic.finishComposingText(); break;
            case "pick": pick(arg); break;
            case "again": again(arg); break;
            case "del": {
                CharSequence sel = ic.getSelectedText(0);
                if (!TextUtils.isEmpty(sel)) ic.commitText("", 1); else keyCode(ic, KeyEvent.KEYCODE_DEL);
                break;
            }
            case "delword": {
                CharSequence b = ic.getTextBeforeCursor(64, 0);
                if (b == null || b.length() == 0) break;
                int i = b.length();
                while (i > 0 && Character.isWhitespace(b.charAt(i - 1))) i--;
                while (i > 0 && !Character.isWhitespace(b.charAt(i - 1))) i--;
                ic.deleteSurroundingText(b.length() - i, 0);
                break;
            }
            case "period": // double space: "word  " -> "word. "
                ic.beginBatchEdit();
                ic.deleteSurroundingText(1, 0);
                ic.commitText(TextUtils.isEmpty(arg) ? ". " : arg, 1);
                ic.endBatchEdit();
                break;
            case "left": keyCode(ic, KeyEvent.KEYCODE_DPAD_LEFT); break;
            case "right": keyCode(ic, KeyEvent.KEYCODE_DPAD_RIGHT); break;
            case "enter": {
                EditorInfo ei = getCurrentInputEditorInfo();
                int action = ei == null ? EditorInfo.IME_ACTION_NONE : ei.imeOptions & EditorInfo.IME_MASK_ACTION;
                boolean noAction = ei == null || (ei.imeOptions & EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0
                        || action == EditorInfo.IME_ACTION_NONE || action == EditorInfo.IME_ACTION_UNSPECIFIED;
                if ("newline".equals(arg)) ic.commitText("\n", 1); // message boxes: Enter = new line, the app's own button sends
                else if (noAction) {
                    // Hold-to-send in a box without a send action: press Enter like a hardware key (Telegram sends on it).
                    keyCode(ic, KeyEvent.KEYCODE_ENTER);
                } else ic.performEditorAction(action);
                break;
            }
            case "paste": {
                String t = new Bridge(this, web, this).paste();
                if (t.length() > 0) ic.commitText(t, 1);
                break;
            }
            default: break;
        }
    }

    @Override public void onDestroy() {
        if (spell != null) { try { spell.close(); } catch (Exception ignored) { } spell = null; }
        stopVoice();
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
